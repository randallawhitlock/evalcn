import { act, fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Suspense, useId, useState, type ReactElement } from "react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi, type MockInstance } from "vitest";

import { ConfidenceRating } from "../../registry/evalcn/ui/confidence-rating";
import { EvalMatrix, type EvalMatrixProps } from "../../registry/evalcn/ui/eval-matrix";
import { EvalRunSummary } from "../../registry/evalcn/ui/eval-run-summary";
import { ExpectedActual } from "../../registry/evalcn/ui/expected-actual";
import { ModelLeaderboard } from "../../registry/evalcn/ui/model-leaderboard";
import { PairwiseCompare } from "../../registry/evalcn/ui/pairwise-compare";
import { ReviewQueue } from "../../registry/evalcn/ui/review-queue";
import { RubricBuilder } from "../../registry/evalcn/ui/rubric-builder";
import {
  newCriterionDraft,
  type RubricBuilderValue,
} from "../../registry/evalcn/ui/rubric-builder-state";
import { RubricScorer, RubricScorerResult } from "../../registry/evalcn/ui/rubric-scorer";
import type { Rubric } from "../../registry/evalcn/ui/rubric-scorer-scoring";
import { PairwiseCompareListExample } from "../../app/examples/pairwise-compare-list-example";
import { ScoreDelta } from "../../registry/evalcn/ui/score-delta";
import {
  SpanAnnotator,
  createSpan,
  type SpanSource,
  type SpanTag,
} from "../../registry/evalcn/ui/span-annotator";

// React can give a hydrated component a different useId than the server did
// (react/react#38049), and it leaves the server's ids in the page. These tests
// make that happen every time, in two ways:
//
// - "prefix": the server and the browser use different id prefixes, so an id
//   that only one of them knows is missing from the page.
// - "shift": the browser has one more component before the others, as when a
//   sibling suspends. The first instance's browser id is then the second
//   instance's server id, so a stale reference finds the wrong instance.

type Mismatch = "none" | "prefix" | "shift";

/** Renders nothing, but takes a place in the tree. */
function Extra() {
  useId();
  return null;
}

let root: Root | null = null;
let container: HTMLElement | null = null;
let consoleError: MockInstance<typeof console.error> | null = null;

function page(render: (name: string) => ReactElement, shifted: boolean): ReactElement {
  const instances = ["First", "Second"].map((name) => (
    <div key={name} data-instance={name}>
      {render(name)}
    </div>
  ));
  return <>{shifted ? [<Extra key="extra" />, ...instances] : instances}</>;
}

async function hydrate(
  render: (name: string) => ReactElement,
  mismatch: Mismatch,
  beforeHydration?: (target: HTMLElement) => void,
) {
  consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
  const target = document.createElement("div");
  container = target;
  const prefixed = mismatch === "prefix";
  target.innerHTML = renderToString(page(render, false), {
    identifierPrefix: prefixed ? "server" : "",
  });
  document.body.append(target);
  beforeHydration?.(target);
  const shifted = mismatch === "shift";
  await act(async () => {
    root = hydrateRoot(target, page(render, shifted), {
      identifierPrefix: prefixed ? "client" : "",
    });
  });
  return {
    target,
    update: (next: (name: string) => ReactElement) =>
      act(async () => root?.render(page(next, shifted))),
  };
}

afterEach(async () => {
  await act(async () => root?.unmount());
  // The mismatch itself is the only thing React may complain about. React 18
  // words it differently, and also warns about any useLayoutEffect on the server.
  const expected = [
    "A tree hydrated but some attributes",
    "Warning: Prop `%s` did not match.",
    "Warning: useLayoutEffect does nothing on the server",
  ];
  const unexpected = (consoleError?.mock.calls ?? [])
    .map(([message]) => String(message))
    .filter((message) => !expected.some((text) => message.includes(text)));
  container?.remove();
  root = null;
  container = null;
  vi.restoreAllMocks();
  consoleError = null;
  expect(unexpected).toEqual([]);
});

const REFERENCES = ["aria-labelledby", "aria-describedby", "aria-controls", "for"];

/** Every reference to an id that is missing, repeated or in the other instance. */
function brokenReferences(target: HTMLElement): string[] {
  const broken: string[] = [];
  for (const element of target.querySelectorAll(REFERENCES.map((name) => `[${name}]`).join())) {
    for (const name of REFERENCES) {
      for (const id of (element.getAttribute(name) ?? "").split(/\s+/).filter(Boolean)) {
        const found = [...target.querySelectorAll("[id]")].filter((one) => one.id === id);
        const home = element.closest("[data-instance]");
        if (found.length !== 1 || found[0]?.closest("[data-instance]") !== home) {
          broken.push(`${element.tagName.toLowerCase()} ${name}=${id}: ${found.length} found`);
        }
      }
    }
  }
  return broken;
}

/** The checked radios, by instance. */
function checkedRadios(target: HTMLElement): number[] {
  return [...target.querySelectorAll("[data-instance]")].map(
    (instance) =>
      [...instance.querySelectorAll<HTMLInputElement>("input[type=radio]")].filter(
        (radio) => radio.checked,
      ).length,
  );
}

const noop = () => {};

// Invented data: every name, score and response is made up for these tests.
const matrix = (name: string, props: Partial<EvalMatrixProps> = {}) => (
  <EvalMatrix
    {...({
      label: name,
      rows: [{ id: "m1", label: "Model one" }],
      columns: [
        { id: "acc", label: "Accuracy", direction: "higher-is-better", format: String },
      ],
      cells: [{ rowId: "m1", columnId: "acc", value: 0.5 }],
      ...props,
    } as EvalMatrixProps)}
  />
);

const boards = {
  empty: (name: string) => <ModelLeaderboard label={name} entries={[]} metrics={[]} />,
  full: (name: string) => (
    <ModelLeaderboard
      label={name}
      metrics={[{ id: "acc", label: "Accuracy", direction: "higher-is-better", format: String }]}
      entries={[
        {
          id: "m1",
          label: "Model one",
          rank: 1,
          sampleCount: 10,
          metrics: { acc: { value: 0.5, interval: null } },
        },
      ]}
    />
  ),
};

const summary = (runLabel: string) =>
  function Summary(name: string) {
    return (
      <EvalRunSummary
        label={name}
        run={{
          id: "run-1",
          label: runLabel,
          counts: { passed: 8, failed: 2, errored: 0, skipped: 0 },
          metrics: [],
        }}
        erroredCases="exclude"
      />
    );
  };

const queue = (items: readonly { id: string }[]) =>
  function Queue(name: string) {
    return (
      <ReviewQueue
        label={name}
        items={items}
        activeId={items[0]?.id ?? null}
        onActiveIdChange={noop}
        statuses={{}}
        renderItem={(item) => <p>{item.id}</p>}
        getCompletion={() => ({ complete: true })}
        onComplete={noop}
      />
    );
  };

const numericRubric: Rubric = {
  id: "quality",
  criteria: [
    { id: "clarity", kind: "numeric", label: "Clarity", min: 0, max: 1000, direction: "higher-is-better" },
  ],
};
const yesNoRubric: Rubric = {
  id: "quality",
  criteria: [
    { id: "clarity", kind: "boolean", label: "Clarity", scores: { true: 1, false: 0 } },
  ],
};
const scorer = (rubric: Rubric, answer?: boolean) =>
  function Scorer(name: string) {
    return (
      <RubricScorer
        mode="embedded"
        rubric={{ ...rubric, label: name }}
        value={
          answer === undefined
            ? {}
            : { clarity: { answer: { status: "scored", value: answer }, rationale: "" } }
        }
        onValueChange={noop}
      />
    );
  };

const delta = (value: number) =>
  function Delta(name: string) {
    return (
      <ScoreDelta
        label={name}
        kind="share"
        layout="tile"
        direction="higher-is-better"
        value={value}
        baseline={0.5}
      />
    );
  };

const confidence = (showValidation: boolean, level: string | null = null) =>
  function Confidence(name: string) {
    return (
      <ConfidenceRating
        mode="embedded"
        label={name}
        value={{ level, reason: "" }}
        onValueChange={noop}
        required
        reason="required"
        showValidation={showValidation}
      />
    );
  };

const pairwise = (showDiff: boolean, answered: boolean) =>
  function Pairwise(name: string) {
    return (
      <PairwiseCompare
        mode="embedded"
        title={name}
        responseA={{ id: "a", label: "Model A", content: "The museum opened in 1990." }}
        responseB={{ id: "b", label: "Model B", content: "The museum opened in 1991." }}
        value={answered ? "a" : null}
        onValueChange={noop}
        rationale=""
        onRationaleChange={noop}
        showDiff={showDiff}
        showValidation
        criteria={[{ id: "acc", label: "Accuracy", description: "Which is correct?" }]}
        criteriaValues={{ acc: answered ? "tie" : null }}
        onCriteriaValuesChange={noop}
      />
    );
  };

const pairwiseForm = (showDiff: boolean) =>
  function PairwiseForm(name: string) {
    return (
      <PairwiseCompare
        title={name}
        responseA={{ id: "a", label: "Model A", content: "The museum opened in 1990." }}
        responseB={{ id: "b", label: "Model B", content: "The museum opened in 1991." }}
        value={null}
        onValueChange={noop}
        rationale=""
        onRationaleChange={noop}
        showDiff={showDiff}
        onSubmit={noop}
      />
    );
  };

const scorerForm = (rubric: Rubric) =>
  function ScorerForm(name: string) {
    return (
      <RubricScorer
        rubric={{ ...rubric, label: name }}
        value={{}}
        onValueChange={noop}
        onSubmit={noop}
      />
    );
  };

const result = (name: string) => (
  <RubricScorerResult rubric={{ ...yesNoRubric, label: name }} value={{}} />
);

const source: SpanSource = { id: "s", revision: "1", text: "The museum opened in 1990." };
const tags: readonly SpanTag[] = [
  { id: "error", label: "Factual error", code: "ERR", marker: "dashed" },
];
const spans = (tagged: boolean, usedTags: readonly SpanTag[] = tags) =>
  function Spans(name: string) {
    return (
      <SpanAnnotator
        mode="embedded"
        source={{ ...source, label: name }}
        tags={usedTags}
        value={tagged ? [createSpan(source, { start: 4, end: 10 }, "error")] : []}
        onValueChange={noop}
      />
    );
  };

const expectedActual = (expected: number | undefined, maxNodes?: number) =>
  function Compare(name: string) {
    return (
      <ExpectedActual
        label={name}
        // undefined isn't JSON, so it shows the invalid view.
        expected={expected as number}
        actual={1}
        limits={maxNodes === undefined ? undefined : { maxNodes }}
      />
    );
  };

const builderValue = (...ids: string[]): RubricBuilderValue => ({
  id: "quality",
  label: "Quality",
  criteria: ids.map((id) => ({ ...newCriterionDraft("numeric"), key: id, id, label: id })),
});
const builder = (value: RubricBuilderValue) =>
  function Builder() {
    return <RubricBuilder mode="embedded" value={value} onValueChange={noop} showValidation />;
  };

type Case = [string, (name: string) => ReactElement, (name: string) => ReactElement];

/** Only the first instance starts out in its other state. */
const firstOnly =
  (first: Case[1], second: Case[1]): Case[1] =>
  (name) =>
    name === "First" ? first(name) : second(name);

const cases: Case[] = [
  ["Pairwise Compare, answered", pairwise(true, false), pairwise(true, true)],
  ["Pairwise Compare, differences turned on", pairwise(false, true), pairwise(true, true)],
  ["Pairwise Compare form, differences turned on", pairwiseForm(false), pairwiseForm(true)],
  ["Rubric Scorer form, number to choices", scorerForm(numericRubric), scorerForm(yesNoRubric)],
  [
    "Eval Run Summary turns valid beside a rubric result",
    firstOnly(summary(""), result),
    firstOnly(summary("Run one"), result),
  ],
  ["Span Annotator, first span", spans(false), spans(true)],
  ["Span Annotator, tags arrive", spans(false, []), spans(true)],
  ["Review Queue, items load", queue([]), queue([{ id: "one" }])],
  [
    "Eval Matrix, cells stop being selectable",
    (name) => matrix(name, { onCellSelect: noop }),
    (name) => matrix(name),
  ],
  ["Eval Matrix, rows go away", (name) => matrix(name), (name) => matrix(name, { rows: [], cells: [] })],
  ["Eval Matrix, rows arrive", (name) => matrix(name, { rows: [], cells: [] }), (name) => matrix(name)],
  ["Expected / Actual, turns invalid", expectedActual(2), expectedActual(undefined)],
  ["Expected / Actual, turns too large", expectedActual(2), expectedActual(2, 1)],
  ["Expected / Actual, stops matching", expectedActual(1), expectedActual(2)],
  ["Expected / Actual, matching turns invalid", expectedActual(1), expectedActual(undefined)],
  ["Model Leaderboard, entries arrive", boards.empty, boards.full],
  ["Model Leaderboard, entries go away", boards.full, boards.empty],
  ["Rubric Scorer, turns valid", scorer({ id: "", criteria: [] }), scorer(numericRubric)],
  ["Rubric Scorer, number to choices", scorer(numericRubric), scorer(yesNoRubric)],
  ["Confidence Rating, validation shown", confidence(false), confidence(true)],
  ["Eval Run Summary, turns valid", summary(""), summary("Run one")],
  ["Score Delta, turns valid", delta(Number.NaN), delta(0.6)],
  [
    "Model Leaderboard, first one's entries arrive",
    firstOnly(boards.empty, boards.full),
    boards.full,
  ],
  [
    "Eval Run Summary, first one turns valid",
    firstOnly(summary(""), summary("Run one")),
    summary("Run one"),
  ],
  ["Score Delta, first one turns valid", firstOnly(delta(Number.NaN), delta(0.6)), delta(0.6)],
  ["Rubric Builder, criterion added", builder(builderValue("one")), builder(builderValue("one", "", "two"))],
];

describe.each<Mismatch>(["none", "prefix", "shift"])("ids after hydration, mismatch: %s", (mismatch) => {
  it.each(cases)("%s", async (_, before, after) => {
    const { target, update } = await hydrate(before, mismatch);
    expect(brokenReferences(target)).toEqual([]);
    // One instance first, while the other still has what it was hydrated with.
    await update((name) => (name === "First" ? after(name) : before(name)));
    expect(brokenReferences(target)).toEqual([]);
    await update(after);
    expect(brokenReferences(target)).toEqual([]);
    expect(target.querySelectorAll(REFERENCES.map((name) => `[${name}]`).join()).length).toBeGreaterThan(0);
  });

  it.each<[string, (name: string) => ReactElement, number]>([
    ["Pairwise Compare", pairwise(false, true), 2],
    ["Rubric Scorer", scorer(yesNoRubric, true), 1],
    ["Confidence Rating", confidence(false, "very"), 1],
  ])("%s keeps each saved answer selected", async (_, render, answers) => {
    const { target } = await hydrate(render, mismatch);
    expect(checkedRadios(target)).toEqual([answers, answers]);
  });

  // React 18 leaves the server's names in the page. A choice drawn again gets
  // the browser's name, which must not be one the other builder still has.
  it("Rubric Builder keeps each choice in a group of its own", async () => {
    // Without showValidation, whose first render on the server shifts the ids
    // again, so that the two builders' names would no longer meet.
    const withSecond = (kind: "numeric" | "boolean") => {
      const value = builderValue("one", "two", "three");
      const criteria = value.criteria.map((criterion) =>
        criterion.id === "two"
          ? { ...newCriterionDraft(kind), key: "two", id: "two", label: "two" }
          : criterion,
      );
      return <RubricBuilder mode="embedded" value={{ ...value, criteria }} onValueChange={noop} />;
    };
    const { target, update } = await hydrate(() => withSecond("numeric"), mismatch);
    await update((name) => withSecond(name === "First" ? "boolean" : "numeric"));
    await update(() => withSecond("numeric"));
    const sizes = new Map<string, number>();
    for (const { name } of target.querySelectorAll<HTMLInputElement>("input[type=radio]")) {
      sizes.set(name, (sizes.get(name) ?? 0) + 1);
    }
    expect([...sizes.values()]).toEqual([2, 2, 2, 2, 2, 2]);
  });
});

describe("ids changed by a script before hydration", () => {
  it.each<[string, (name: string) => ReactElement]>([
    ["Pairwise Compare", pairwise(false, true)],
    ["Span Annotator", spans(true)],
    ["Rubric Scorer", scorer(yesNoRubric, true)],
    ["Review Queue", queue([{ id: "one" }])],
  ])("%s leaves the script's heading ids alone", async (_, render) => {
    const { target } = await hydrate(render, "none", (page) => {
      page.querySelectorAll("h2").forEach((heading, index) => {
        heading.id = `toc-${index}`;
      });
    });
    expect([...target.querySelectorAll("h2")].map((heading) => heading.id)).toEqual(["toc-0", "toc-1"]);
    const ids = [...target.querySelectorAll("[id]")].map((element) => element.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("keeps two Pairwise Compare answers apart", async () => {
    const { target } = await hydrate(pairwise(false, true), "none", (page) => {
      page.querySelectorAll("h2").forEach((heading, index) => {
        heading.id = `toc-${index}`;
      });
    });
    expect(checkedRadios(target)).toEqual([2, 2]);
  });
});

describe("Span Annotator tagging after a mismatch", () => {
  function Tagger({ name }: { name: string }) {
    const [value, setValue] = useState<ReturnType<typeof createSpan>[]>([]);
    return (
      <SpanAnnotator
        source={{ ...source, label: name }}
        tags={tags}
        value={value}
        onValueChange={(next) => setValue([...next])}
        onSubmit={noop}
        required
      />
    );
  }

  it("describes Submit after a failed submit", async () => {
    const user = userEvent.setup();
    const { target } = await hydrate((name) => <Tagger name={name} />, "shift");
    const [, second] = target.querySelectorAll<HTMLElement>("[data-instance]");
    if (!second) throw new Error("no second instance");
    const submit = within(second).getByRole("button", { name: "Submit annotations" });

    await user.click(submit);

    expect(submit).toHaveAccessibleDescription("No spans tagged Tag at least one span.");
    expect(screen.getAllByText("Tag at least one span.")).toHaveLength(1);
    expect(brokenReferences(target)).toEqual([]);
  });
});

describe("Rubric Builder, when a click is what hydrates it", () => {
  function Editor() {
    const [value, setValue] = useState(builderValue("one", "two"));
    return <RubricBuilder mode="embedded" value={value} onValueChange={setValue} />;
  }

  // The click runs before the browser's ids are corrected, and focus goes by id.
  it.each<[string, RegExp, () => HTMLElement]>([
    ["Move", /^Move down criterion 1/, () => screen.getByRole("button", { name: /^Move up criterion 2/ })],
    ["Remove", /^Remove criterion 1/, () => screen.getByRole("button", { name: "Keep" })],
    ["Add criterion", /^Add criterion$/, () => screen.getByRole("textbox", { name: "Label, criterion 3" })],
  ])("%s puts focus where it should", async (_, name, expected) => {
    consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    const tree = (
      <Suspense fallback={null}>
        <Editor />
      </Suspense>
    );
    const target = document.createElement("div");
    container = target;
    target.innerHTML = renderToString(tree, { identifierPrefix: "server" });
    document.body.append(target);
    const button = screen.getByRole("button", { name });

    await act(async () => {
      root = hydrateRoot(target, tree, { identifierPrefix: "client" });
      button.focus();
      fireEvent.click(button);
    });

    expect(expected()).toHaveFocus();
  });
});

describe("the comparison list example after a mismatch", () => {
  it("links each unfinished comparison to its place in the list", async () => {
    const { target } = await hydrate(
      (name) => (
        <PairwiseCompareListExample
          width={null}
          pairs={[
            {
              id: name,
              title: name,
              prompt: "Which is correct?",
              responseA: { id: "a", label: "Model A", content: "1990" },
              responseB: { id: "b", label: "Model B", content: "1991" },
              criteria: [],
            },
          ]}
        />
      ),
      "prefix",
    );
    const [first] = target.querySelectorAll<HTMLElement>("[data-instance]");
    if (!first) throw new Error("no instance");
    await act(async () => within(first).getByRole("button", { name: "Submit all" }).click());

    const link = within(first).getByRole("link", { name: "First" });
    const place = document.getElementById(link.getAttribute("href")?.slice(1) ?? "");
    expect(place).toBe(within(first).getAllByRole("listitem")[0]);
  });
});
