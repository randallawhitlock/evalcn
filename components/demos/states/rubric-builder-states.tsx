"use client";

import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

import {
  RubricBuilder,
  rubricToBuilderValue,
  emptyRubricBuilderValue,
  type CriterionDraft,
  type RubricBuilderValue,
  type RubricTestSample,
} from "@/registry/evalcn/ui/rubric-builder";
import type { Rubric } from "@/registry/evalcn/ui/rubric-scorer";
import {
  existingRubricFixture,
  rubricTestAnswers,
  rubricTestSamples,
} from "@/fixtures/rubric-builder";

// Every state names its own builder, and every rubric a state scores has its
// own label, because a test result is a region named by its rubric's label and
// a docs page shows all of these at once.
//
// A builder is tall, so a state that isn't about the whole rubric shows only
// its first criteria: `criteria` of them.
function smallRubric(label: string, criteria: number): Rubric {
  return {
    ...existingRubricFixture,
    label,
    criteria: existingRubricFixture.criteria.slice(0, criteria),
  };
}

function existing(label: string, criteria = existingRubricFixture.criteria.length): RubricBuilderValue {
  return rubricToBuilderValue(smallRubric(label, criteria));
}

function Narrow({ children }: { children: ReactNode }) {
  return (
    <div data-testid="narrow-container" style={{ width: "320px", maxWidth: "100%" }}>
      {children}
    </div>
  );
}

const noop = () => undefined;

/** Instant, so a state doesn't wait. The demo and the harness use the 300 ms one. */
const instantTest = (rubric: Rubric, sample: RubricTestSample) =>
  Promise.resolve(rubricTestAnswers(rubric, sample));

const offlineTest = () => Promise.reject(new Error("The synthetic judge is offline."));

const testing = { onTest: instantTest, testSamples: rubricTestSamples } as const;

// ── Scripted states ─────────────────────────────────────────────────
// The builder keeps its confirmation, its test and its save error to itself,
// so a state that shows one has to ask for it, the way a reader would: with a
// click. A script runs once, on mount, and puts the page back as it found it,
// because the builder moves focus into a confirmation and a docs page must
// not scroll or take focus on load.
interface Script {
  root: HTMLElement;
  /** False once the state has unmounted. */
  alive: () => boolean;
  /** Runs a step, and gives back the focus and the scroll position the step took. */
  step: (action: () => void) => Promise<void>;
  /** Resolves when the condition holds, or after about two seconds. */
  until: (condition: () => boolean) => Promise<void>;
}

function Scripted({ script, children }: { script: (script: Script) => Promise<void>; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const alive = useRef(false);
  const stepping = useRef(false);
  const started = useRef(false);
  const scrollStart = useRef({ x: 0, y: 0 });

  // Everything the script adds to the page goes when the state does, not when
  // a step ends: a step can outlast the page, and a test's window with it.
  useEffect(() => {
    const root = ref.current;
    if (root === null) return;
    alive.current = true;
    if (!started.current) scrollStart.current = { x: window.scrollX, y: window.scrollY };

    // The builder moves focus into a confirmation, and focus() scrolls it
    // into view. Give both back as they happen, before anything is painted.
    const drop = (event: FocusEvent) => {
      if (stepping.current && event.target instanceof HTMLElement) event.target.blur();
    };
    const restore = () => {
      if (stepping.current) window.scrollTo(scrollStart.current.x, scrollStart.current.y);
    };
    root.addEventListener("focusin", drop);
    window.addEventListener("scroll", restore);
    return () => {
      alive.current = false;
      root.removeEventListener("focusin", drop);
      window.removeEventListener("scroll", restore);
    };
  }, []);

  useEffect(() => {
    const root = ref.current;
    if (root === null || started.current) return;
    started.current = true;

    // Once the state is gone, the scroll position belongs to the next page.
    const restore = () => {
      if (alive.current) window.scrollTo(scrollStart.current.x, scrollStart.current.y);
    };
    const step = async (action: () => void) => {
      if (!alive.current || !root.isConnected) return;
      stepping.current = true;
      try {
        action();
        // At once, before the next state on the page notes where it was.
        restore();
        await new Promise((resolve) => setTimeout(resolve, 50));
      } finally {
        stepping.current = false;
        restore();
      }
    };
    const until = async (condition: () => boolean) => {
      for (let waited = 0; waited < 2000 && alive.current && !condition(); waited += 20) {
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
    };
    void script({ root, alive: () => alive.current, step, until });
  }, [script]);

  return <div ref={ref}>{children}</div>;
}

function buttonNamed(root: HTMLElement, text: string): HTMLButtonElement | undefined {
  return Array.from(root.querySelectorAll("button")).find((b) => b.textContent === text);
}

function sees(root: HTMLElement, text: string): boolean {
  return (root.textContent ?? "").includes(text);
}

// ── States ──────────────────────────────────────────────────────────
export function RubricBuilderEmptyState() {
  const [value, setValue] = useState(emptyRubricBuilderValue);
  return (
    <RubricBuilder
      label="Rubric builder, empty"
      value={value}
      onValueChange={setValue}
      onSubmit={noop}
    />
  );
}

export function RubricBuilderExistingState() {
  const [value, setValue] = useState(() => existing("Rubric builder, existing rubric"));
  return (
    <RubricBuilder
      label="Rubric builder, existing rubric"
      value={value}
      onValueChange={setValue}
      onSubmit={noop}
    />
  );
}

async function collapseAll({ root, step }: Script) {
  await step(() =>
    Array.from(root.querySelectorAll("button"))
      .find((b) => b.textContent?.startsWith("Collapse all"))
      ?.click(),
  );
}

export function RubricBuilderCollapsedState() {
  const [value, setValue] = useState(() => existing("Rubric builder, criteria collapsed"));
  return (
    <Scripted script={collapseAll}>
      <RubricBuilder
        label="Rubric builder, criteria collapsed"
        value={value}
        onValueChange={setValue}
        onSubmit={noop}
      />
    </Scripted>
  );
}

/** The existing rubric with five things wrong, each on its own field. It keeps all three criteria, one of each kind. */
function withProblems(): RubricBuilderValue {
  const loaded = existing("Rubric builder, with problems");
  const criteria = loaded.criteria.map((criterion, index): CriterionDraft => {
    if (index === 0 && criterion.kind === "numeric") {
      // A hex weight and a blank Highest.
      return { ...criterion, weight: "0x10", max: "" };
    }
    if (index === 1 && criterion.kind === "boolean") {
      // No label, and a score out of range.
      return { ...criterion, label: "", trueScore: "2" };
    }
    if (index === 2 && criterion.kind === "categorical") {
      // Only some options have a score.
      return {
        ...criterion,
        options: criterion.options.map((option, at) => (at === 1 ? { ...option, score: "" } : option)),
      };
    }
    return criterion;
  });
  return { ...loaded, criteria };
}

export function RubricBuilderInvalidState() {
  const [value, setValue] = useState(withProblems);
  return (
    <RubricBuilder
      mode="embedded"
      showValidation
      label="Rubric builder, with problems"
      value={value}
      onValueChange={setValue}
    />
  );
}

async function openRemovalConfirmation({ root, step }: Script) {
  await step(() => root.querySelector<HTMLButtonElement>('button[id$="-c0-remove"]')?.click());
}

export function RubricBuilderConfirmState() {
  const [value, setValue] = useState(() => existing("Rubric builder, confirming a removal", 1));
  return (
    <Scripted script={openRemovalConfirmation}>
      <RubricBuilder
        label="Rubric builder, confirming a removal"
        value={value}
        onValueChange={setValue}
        onSubmit={noop}
      />
    </Scripted>
  );
}

/** Accuracy now runs to 10, which changes saved scores, and the rubric has a new name, which doesn't. */
function withChanges(): RubricBuilderValue {
  const loaded = existing("Rubric builder, changes from the published rubric", 2);
  return {
    ...loaded,
    criteria: loaded.criteria.map((criterion) =>
      criterion.kind === "numeric" ? { ...criterion, max: "10" } : criterion,
    ),
  };
}

export function RubricBuilderPublishedChangesState() {
  const [value, setValue] = useState(withChanges);
  return (
    <RubricBuilder
      label="Rubric builder, changes from the published rubric"
      value={value}
      onValueChange={setValue}
      publishedRubric={smallRubric(existingRubricFixture.label ?? "", 2)}
      onSubmit={noop}
    />
  );
}

async function runTest({ root, step, until }: Script) {
  await step(() => buttonNamed(root, "Run test")?.click());
  await until(() => sees(root, "Tested on:") || sees(root, "The test failed"));
}

export function RubricBuilderTestResultState() {
  const [value, setValue] = useState(() => existing("Support reply rubric, tested", 2));
  return (
    <Scripted script={runTest}>
      <RubricBuilder
        label="Rubric builder, test result"
        value={value}
        onValueChange={setValue}
        onSubmit={noop}
        {...testing}
      />
    </Scripted>
  );
}

export function RubricBuilderStaleTestState() {
  const [value, setValue] = useState(() => existing("Support reply rubric, stale test", 2));
  const [samples, setSamples] = useState<readonly RubricTestSample[]>(rubricTestSamples);

  // Run the test, then do all three things that make its result out of date.
  const [script] = useState(() => async ({ root, step, until, alive }: Script) => {
    await step(() => buttonNamed(root, "Run test")?.click());
    await until(() => sees(root, "Tested on: Refund reply"));
    if (!alive()) return;
    await step(() => {
      setValue((current) => ({
        ...current,
        criteria: current.criteria.map((criterion, index) =>
          index === 0 ? { ...criterion, label: "Accuracy of the facts" } : criterion,
        ),
      }));
      setSamples((current) =>
        current.map((sample, index) =>
          index === 0 ? { ...sample, content: `${sample.content} (This sample was edited.)` } : sample,
        ),
      );
    });
    await until(() => sees(root, "This result is for an earlier version of the rubric."));
    await step(() => {
      const picker = root.querySelector<HTMLSelectElement>("select[id$='-sample']");
      if (picker === null) return;
      picker.value = "terse-reply";
      picker.dispatchEvent(new Event("change", { bubbles: true }));
    });
  });

  return (
    <Scripted script={script}>
      <RubricBuilder
        label="Rubric builder, stale test result"
        value={value}
        onValueChange={setValue}
        onSubmit={noop}
        onTest={instantTest}
        testSamples={samples}
      />
    </Scripted>
  );
}

export function RubricBuilderRejectedTestState() {
  const [value, setValue] = useState(() => existing("Support reply rubric, rejected test", 2));
  return (
    <Scripted script={runTest}>
      <RubricBuilder
        label="Rubric builder, rejected test"
        value={value}
        onValueChange={setValue}
        onSubmit={noop}
        onTest={offlineTest}
        testSamples={rubricTestSamples}
      />
    </Scripted>
  );
}

async function trySaving({ root, step, until }: Script) {
  await step(() => buttonNamed(root, "Save rubric")?.click());
  await until(() => sees(root, "Couldn't save the rubric."));
}

export function RubricBuilderRejectedSaveState() {
  const [value, setValue] = useState(() => existing("Rubric builder, rejected save", 1));
  return (
    <Scripted script={trySaving}>
      <RubricBuilder
        label="Rubric builder, rejected save"
        value={value}
        onValueChange={setValue}
        onSubmit={() => Promise.reject(new Error("The synthetic store is offline."))}
        onError={noop}
      />
    </Scripted>
  );
}

export function RubricBuilderNarrowState() {
  const [value, setValue] = useState(() => existing("Rubric builder, narrow", 2));
  return (
    <Narrow>
      <RubricBuilder
        label="Rubric builder, narrow"
        value={value}
        onValueChange={setValue}
        onSubmit={noop}
      />
    </Narrow>
  );
}
