"use client";

import {
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";

import {
  PairwiseCompare,
  getPairwiseCompletion,
  getPairwiseDecision,
  type CompareResponse,
  type PairwiseCompareProps,
  type PairwiseCriterion,
  type PairwiseDecision,
  type PairwiseMissingField,
  type Preference,
} from "@/registry/evalcn/ui/pairwise-compare";
import { criteriaPairFixtures } from "@/fixtures/criteria-pairs";
import { edgeCasePairs } from "@/fixtures/edge-cases";
import { pairwiseFixtures } from "@/fixtures/evaluations";

type Layout = NonNullable<PairwiseCompareProps["layout"]>;

interface DemoCase {
  id: string;
  label: string;
  prompt: string;
  responseA: CompareResponse;
  responseB: CompareResponse;
}

/** Settings from the docs example that every example on the page follows. */
interface DemoSettings {
  blind: boolean;
  showDiff: boolean;
  requireRationale: boolean;
  layout: Layout;
}

const exampleCases: readonly DemoCase[] = pairwiseFixtures.map(
  (fixture) => ({
    id: fixture.id,
    label: `${fixture.testCase.category} (${fixture.testCase.id})`,
    prompt: fixture.testCase.prompt,
    responseA: fixture.responseA,
    responseB: fixture.responseB,
  })
);

const edgeCases: ReadonlyArray<DemoCase & { description: string }> =
  edgeCasePairs.map((pair) => ({
    id: pair.id,
    label: pair.label,
    description: pair.description,
    prompt: pair.prompt,
    responseA: pair.responseA,
    responseB: pair.responseB,
  }));

const layouts: ReadonlyArray<{ value: Layout; label: string }> = [
  { value: "auto", label: "Auto (follows container width)" },
  { value: "side-by-side", label: "Side by side" },
  { value: "stacked", label: "Stacked" },
];

const controlClass =
  "min-h-11 w-full rounded-md border border-input bg-card px-3 text-[0.9375rem]";

const secondaryButtonClass =
  "inline-flex min-h-11 items-center rounded-md border border-input bg-card px-4 text-sm font-semibold hover:bg-muted";

const primaryButtonClass =
  "inline-flex min-h-11 items-center rounded-md bg-primary px-5 text-sm font-semibold text-primary-foreground hover:opacity-90";

const resultClass =
  "rounded-lg border bg-muted p-4 font-mono text-[0.8125rem] leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere] motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-150";

function SyntheticNote({ children }: { children: ReactNode }) {
  return (
    <p className="max-w-[75ch] text-sm text-muted-foreground">
      <strong className="font-semibold text-foreground">
        Synthetic data.
      </strong>{" "}
      {children}
    </p>
  );
}

/** A short lead-in for one example on the docs page. */
function ExampleIntro({
  lead,
  children,
}: {
  lead: string;
  children: ReactNode;
}) {
  return (
    <p className="max-w-[75ch] leading-relaxed">
      <strong className="font-semibold">{lead}</strong> {children}
    </p>
  );
}

/**
 * One comparison with its own preference, rationale and submitted decision.
 * Parents key it by case and reset count, so a new key starts it fresh,
 * including the component's internal pending and error state.
 */
function ComparisonRun({
  demoCase,
  title,
  blind,
  showDiff,
  requireRationale,
  layout,
  flush = false,
}: {
  demoCase: DemoCase;
  title?: string;
  /**
   * Drops the component's own border and background, for a parent that
   * draws the frame, and pads the submitted decision to match.
   */
  flush?: boolean;
} & DemoSettings) {
  const [preference, setPreference] = useState<Preference | null>(null);
  const [rationale, setRationale] = useState("");
  const [decision, setDecision] = useState<PairwiseDecision | null>(null);

  return (
    <div className="space-y-4">
      <PairwiseCompare
        className={flush ? "rounded-none border-0 bg-transparent" : undefined}
        title={title}
        prompt={demoCase.prompt}
        responseA={demoCase.responseA}
        responseB={demoCase.responseB}
        value={preference}
        onValueChange={(nextValue) => {
          setPreference(nextValue);
          setDecision(null);
        }}
        rationale={rationale}
        onRationaleChange={(nextValue) => {
          setRationale(nextValue);
          setDecision(null);
        }}
        onSubmit={setDecision}
        blind={blind}
        showDiff={showDiff}
        requireRationale={requireRationale}
        layout={layout}
      />

      {/* Flush, the frame ends here: pad the submitted decision off its
          bottom edge. */}
      <div
        className={
          flush
            ? "space-y-2 px-4 has-[pre]:pb-5 @3xl/page:px-6"
            : "space-y-2"
        }
      >
        {/* Always rendered, so screen readers announce the change. */}
        <p role="status" className="text-sm font-semibold">
          {decision && (
            <>
              Submitted. Your <code>onSubmit</code> handler received this
              decision:
            </>
          )}
        </p>

        {decision && (
          <pre className={resultClass}>
            {JSON.stringify(decision, null, 2)}
          </pre>
        )}
      </div>
    </div>
  );
}

/**
 * The landing page demo: one synthetic case, blind, with differences, in one
 * frame. The header says the data is synthetic and holds the reset.
 */
export function PairwiseCompareHeroDemo() {
  const [runCount, setRunCount] = useState(0);
  const demoCase = exampleCases[0];

  return (
    <div className="min-w-0 overflow-hidden rounded-xl border bg-card shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b bg-muted/40 px-4 py-2 @3xl/page:px-6">
        <p className="text-xs text-muted-foreground">
          <strong className="font-semibold text-foreground">Synthetic data.</strong>{" "}
          Live interactive demo. Pick an answer and submit to inspect the decision payload.
        </p>
        <button
          type="button"
          onClick={() => setRunCount((count) => count + 1)}
          className="-mr-2 inline-flex min-h-9 items-center rounded-md px-2.5 text-xs font-semibold text-primary underline-offset-[0.2em] hover:underline"
        >
          Reset comparison
        </button>
      </div>

      <ComparisonRun
        key={runCount}
        demoCase={demoCase}
        blind
        showDiff
        requireRationale={false}
        layout="auto"
        flush
      />
    </div>
  );
}

interface ListedPair {
  id: string;
  title: string;
  prompt: string;
  responseA: CompareResponse;
  responseB: CompareResponse;
  criteria: readonly PairwiseCriterion[];
}

const listedPairs: readonly ListedPair[] = criteriaPairFixtures.map(
  (fixture, index, all) => ({
    id: fixture.id,
    title: `Comparison ${index + 1} of ${all.length}: ${fixture.testCase.category}`,
    prompt: fixture.testCase.prompt,
    responseA: fixture.responseA,
    responseB: fixture.responseB,
    criteria: fixture.criteria,
  })
);

/** What the application owns for each listed pair. */
interface PairAnswers {
  value: Preference | null;
  rationale: string;
  criteriaValues: Readonly<Record<string, Preference | null>>;
}

const noAnswers: PairAnswers = {
  value: null,
  rationale: "",
  criteriaValues: {},
};

function describeMissing(
  pair: ListedPair,
  field: PairwiseMissingField
): string {
  if (field === "overall") return "Overall";
  if (field === "rationale") return "Rationale";

  const criterionId = field.slice("criterion:".length);
  return (
    pair.criteria.find((criterion) => criterion.id === criterionId)?.label ??
    criterionId
  );
}

/**
 * Focuses the first control that still needs an answer inside one listed
 * pair: the first radio of the first group marked invalid, or the
 * rationale. Falls back to the item itself.
 */
function focusFirstMissing(item: HTMLElement | undefined) {
  if (!item) return;

  const invalid = item.querySelector('[aria-invalid="true"]');
  const target =
    invalid instanceof HTMLTextAreaElement
      ? invalid
      : invalid?.querySelector<HTMLInputElement>("input:not(:disabled)");

  (target ?? item).focus();
}

/**
 * Several pairs listed down the page in embedded mode, answered in any
 * order and sent together with one Submit all button.
 */
function PairList(settings: DemoSettings) {
  const id = useId();
  const summaryId = `${id}-summary`;
  const [answers, setAnswers] = useState<
    Readonly<Record<string, PairAnswers>>
  >({});
  const [showValidation, setShowValidation] = useState(false);
  // Failed Submit all attempts since the last successful one. The summary
  // shows from the first, and each attempt announces it again.
  const [attempt, setAttempt] = useState(0);
  const [submitted, setSubmitted] = useState<
    readonly PairwiseDecision[] | null
  >(null);
  const items = useRef(new Map<string, HTMLElement>());

  const answersFor = (pair: ListedPair) => answers[pair.id] ?? noAnswers;

  function update(pair: ListedPair, change: Partial<PairAnswers>) {
    setAnswers((latest) => ({
      ...latest,
      [pair.id]: { ...(latest[pair.id] ?? noAnswers), ...change },
    }));
    // A submitted result no longer matches the answers once they change.
    setSubmitted(null);
  }

  const completions = listedPairs.map((pair) => {
    const current = answersFor(pair);

    return {
      pair,
      completion: getPairwiseCompletion({
        value: current.value,
        rationale: current.rationale,
        requireRationale: settings.requireRationale,
        criteria: pair.criteria,
        criteriaValues: current.criteriaValues,
      }),
    };
  });

  // Derived from the current answers on every render, so the summary never
  // lists an answer the reviewer has since given.
  const incomplete = completions.filter(
    ({ completion }) => !completion.complete
  );
  const completeCount = completions.length - incomplete.length;
  const showSummary = attempt > 0 && incomplete.length > 0;

  function handleSubmitAll(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (incomplete.length > 0) {
      // Render the invalid markers first, so focus lands on a control that
      // already says what it is missing.
      flushSync(() => {
        setShowValidation(true);
        setAttempt((count) => count + 1);
        setSubmitted(null);
      });

      focusFirstMissing(items.current.get(incomplete[0].pair.id));
      return;
    }

    const decisions = listedPairs
      .map((pair) => {
        const current = answersFor(pair);

        return getPairwiseDecision({
          responseA: pair.responseA,
          responseB: pair.responseB,
          value: current.value,
          rationale: current.rationale,
          requireRationale: settings.requireRationale,
          criteria: pair.criteria,
          criteriaValues: current.criteriaValues,
        });
      })
      .filter((decision) => decision !== null);

    setShowValidation(false);
    setAttempt(0);
    setSubmitted(decisions);
  }

  return (
    // noValidate: the list validates itself with getPairwiseCompletion
    // instead of the browser's bubbles.
    <form
      method="dialog"
      noValidate
      aria-label="Synthetic comparisons"
      onSubmit={handleSubmitAll}
      className="space-y-6"
    >
      <ol className="space-y-6">
        {listedPairs.map((pair) => {
          const current = answersFor(pair);

          return (
            <li
              key={pair.id}
              // Not from useId: links find it by id, and React can change a useId
              // between the server and the browser (react/react#38049).
              id={`comparison-${pair.id}`}
              tabIndex={-1}
              ref={(node) => {
                if (node) items.current.set(pair.id, node);
                else items.current.delete(pair.id);
              }}
              className="rounded-xl"
            >
              <PairwiseCompare
                mode="embedded"
                title={pair.title}
                prompt={pair.prompt}
                responseA={pair.responseA}
                responseB={pair.responseB}
                criteria={pair.criteria}
                criteriaValues={current.criteriaValues}
                onCriteriaValuesChange={(criteriaValues) =>
                  update(pair, { criteriaValues })
                }
                value={current.value}
                onValueChange={(value) => update(pair, { value })}
                rationale={current.rationale}
                onRationaleChange={(rationale) => update(pair, { rationale })}
                showValidation={showValidation}
                {...settings}
              />
            </li>
          );
        })}
      </ol>

      {showSummary && (
        <div
          role="group"
          aria-labelledby={summaryId}
          className="space-y-2 rounded-lg border-2 border-destructive bg-card p-4"
        >
          {/* Only the count is a live region, keyed by attempt so every
              failed attempt is announced again. The list follows the
              answers silently, rather than interrupting each choice. */}
          <p
            key={attempt}
            id={summaryId}
            role="alert"
            className="font-semibold"
          >
            {incomplete.length === 1
              ? "1 comparison still needs answers."
              : `${incomplete.length} comparisons still need answers.`}
          </p>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {incomplete.map(({ pair, completion }) => (
              <li key={pair.id}>
                <a
                  href={`#comparison-${pair.id}`}
                  className="font-semibold underline underline-offset-[0.2em]"
                >
                  {pair.title}
                </a>
                :{" "}
                {completion.missing
                  .map((field) => describeMissing(pair, field))
                  .join(", ")}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <button type="submit" className={primaryButtonClass}>
          Submit all
        </button>
        <p className="text-sm text-muted-foreground">
          {completeCount} of {listedPairs.length} complete
        </p>
      </div>

      <div className="space-y-2">
        {/* Always rendered, so screen readers announce the change. */}
        <p role="status" className="text-sm font-semibold">
          {submitted && (
            <>
              Submitted {submitted.length} decisions. Your handler would
              receive this array:
            </>
          )}
        </p>

        {submitted && (
          <pre className={resultClass}>
            {JSON.stringify(submitted, null, 2)}
          </pre>
        )}
      </div>
    </form>
  );
}

/** Edge-case fixtures, chosen with a radio group, in a form-mode compare. */
function EdgeCases(settings: DemoSettings & { runCount: number }) {
  const id = useId();
  const [caseId, setCaseId] = useState(edgeCases[0].id);
  const { runCount, ...compareSettings } = settings;

  const edgeCase =
    edgeCases.find((item) => item.id === caseId) ?? edgeCases[0];

  return (
    <div className="space-y-5">
      <fieldset
        aria-describedby={`${id}-description`}
        className="space-y-3 rounded-lg border px-4 pt-2 pb-4"
      >
        <legend className="px-1 text-[0.9375rem] font-semibold">
          Edge case
        </legend>

        <div className="grid gap-x-6 @xl/demo:grid-cols-2">
          {edgeCases.map((item) => (
            <label
              key={item.id}
              className="flex min-h-11 cursor-pointer items-center gap-2.5 text-[0.9375rem]"
            >
              <input
                type="radio"
                name={`${id}-edge-case`}
                value={item.id}
                checked={item.id === edgeCase.id}
                onChange={() => setCaseId(item.id)}
                className="size-5 shrink-0 accent-primary"
              />
              {item.label}
            </label>
          ))}
        </div>

        <p
          id={`${id}-description`}
          className="text-sm text-muted-foreground"
        >
          {edgeCase.description}
        </p>
      </fieldset>

      <ComparisonRun
        key={`${edgeCase.id}:${runCount}`}
        demoCase={edgeCase}
        title={`Edge case: ${edgeCase.label}`}
        {...compareSettings}
      />
    </div>
  );
}

/**
 * The documentation example: several pairs with criteria listed under one
 * Submit all button, a single pair in form mode, and the edge cases, with
 * settings for the props that change presentation.
 */
export function PairwiseCompareDemo() {
  const id = useId();
  const layoutSelectId = `${id}-layout`;

  const [blind, setBlind] = useState(true);
  const [showDiff, setShowDiff] = useState(true);
  const [requireRationale, setRequireRationale] = useState(false);
  const [layout, setLayout] = useState<Layout>("auto");
  const [runCount, setRunCount] = useState(0);

  const settings: DemoSettings = { blind, showDiff, requireRationale, layout };

  const toggles = [
    { label: "Blind comparison", checked: blind, onChange: setBlind },
    { label: "Show differences", checked: showDiff, onChange: setShowDiff },
    {
      label: "Require rationale",
      checked: requireRationale,
      onChange: setRequireRationale,
    },
  ] as const;

  return (
    <div className="@container/demo space-y-12">
      <div className="space-y-5">
        <SyntheticNote>
          Every pair, question and edge case was written for this site. None
          is real model output or a benchmark result.
        </SyntheticNote>

        <fieldset className="space-y-4 rounded-lg border px-4 pt-2 pb-4">
          <legend className="px-1 text-[0.9375rem] font-semibold">
            Example settings
          </legend>

          <div className="max-w-md space-y-1.5">
            <label
              htmlFor={layoutSelectId}
              className="block text-sm font-semibold"
            >
              Layout
            </label>
            <select
              id={layoutSelectId}
              value={layout}
              onChange={(event) =>
                setLayout(
                  layouts.find((item) => item.value === event.target.value)
                    ?.value ?? "auto"
                )
              }
              className={controlClass}
            >
              {layouts.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <div className="flex flex-wrap gap-x-6">
              {toggles.map((toggle) => (
                <label
                  key={toggle.label}
                  className="flex min-h-11 cursor-pointer items-center gap-2.5 text-[0.9375rem]"
                >
                  <input
                    type="checkbox"
                    checked={toggle.checked}
                    onChange={(event) => toggle.onChange(event.target.checked)}
                    className="size-5 shrink-0 accent-primary"
                  />
                  {toggle.label}
                </label>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setRunCount((count) => count + 1)}
              className={secondaryButtonClass}
            >
              Reset examples
            </button>
          </div>
        </fieldset>
      </div>

      <div className="space-y-5">
        <ExampleIntro lead="Several pairs, one submit.">
          Three pairs in embedded mode, each with its own questions, listed
          down the page. Answer them in any order, then submit them together.
          Submitting with answers missing marks them and moves focus to the
          first one.
        </ExampleIntro>

        <PairList key={runCount} {...settings} />
      </div>

      <div className="space-y-5">
        <ExampleIntro lead="One pair, its own submit button.">
          Form mode, the default: the component renders the form and calls{" "}
          <code>onSubmit</code> with the decision.
        </ExampleIntro>

        <ComparisonRun
          key={runCount}
          demoCase={exampleCases[1]}
          title="Single pair"
          {...settings}
        />
      </div>

      <div className="space-y-5">
        <ExampleIntro lead="Edge cases.">
          Empty, identical, very long, hostile and multilingual responses.
        </ExampleIntro>

        <EdgeCases runCount={runCount} {...settings} />
      </div>
    </div>
  );
}
