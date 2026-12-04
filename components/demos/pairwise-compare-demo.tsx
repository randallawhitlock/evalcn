"use client";

import { useId, useState, type ReactNode } from "react";

import {
  PairwiseCompare,
  type CompareResponse,
  type PairwiseCompareProps,
  type PairwiseDecision,
  type Preference,
} from "@/registry/evalcn/ui/pairwise-compare";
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

const exampleCases: readonly DemoCase[] = pairwiseFixtures.map(
  (fixture) => ({
    id: fixture.id,
    label: `${fixture.testCase.category} (${fixture.testCase.id})`,
    prompt: fixture.testCase.prompt,
    responseA: fixture.responseA,
    responseB: fixture.responseB,
  })
);

const edgeCases: readonly DemoCase[] = edgeCasePairs.map((pair) => ({
  id: pair.id,
  label: pair.label,
  prompt: pair.prompt,
  responseA: pair.responseA,
  responseB: pair.responseB,
}));

const allCases: readonly DemoCase[] = [...exampleCases, ...edgeCases];

const layouts: ReadonlyArray<{ value: Layout; label: string }> = [
  { value: "auto", label: "Auto (follows container width)" },
  { value: "side-by-side", label: "Side by side" },
  { value: "stacked", label: "Stacked" },
];

const controlClass =
  "min-h-11 w-full rounded-md border border-input bg-card px-3 text-[0.9375rem]";

const secondaryButtonClass =
  "inline-flex min-h-11 items-center rounded-md border border-input bg-card px-4 text-sm font-semibold hover:bg-muted";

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

/**
 * One comparison with its own preference, rationale and submitted decision.
 * Parents key it by case and reset count, so a new key starts it fresh,
 * including the component's internal pending and error state.
 */
function ComparisonRun({
  demoCase,
  blind,
  showDiff,
  requireRationale,
  layout,
}: {
  demoCase: DemoCase;
  blind: boolean;
  showDiff: boolean;
  requireRationale: boolean;
  layout: Layout;
}) {
  const [preference, setPreference] = useState<Preference | null>(null);
  const [rationale, setRationale] = useState("");
  const [decision, setDecision] = useState<PairwiseDecision | null>(null);

  return (
    <div className="space-y-4">
      <PairwiseCompare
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

      <div className="space-y-2">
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
          <pre className="rounded-lg border bg-muted p-4 font-mono text-[0.8125rem] leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere] motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-150">
            {JSON.stringify(decision, null, 2)}
          </pre>
        )}
      </div>
    </div>
  );
}

/** The landing page demo: one synthetic case, blind, with differences. */
export function PairwiseCompareHeroDemo() {
  const [runCount, setRunCount] = useState(0);
  const demoCase = exampleCases[0];

  return (
    <div className="space-y-4">
      <SyntheticNote>
        Both responses were written for this site. Neither is real model
        output.
      </SyntheticNote>

      <ComparisonRun
        key={runCount}
        demoCase={demoCase}
        blind
        showDiff
        requireRationale={false}
        layout="auto"
      />

      <button
        type="button"
        onClick={() => setRunCount((count) => count + 1)}
        className={secondaryButtonClass}
      >
        Reset comparison
      </button>
    </div>
  );
}

/**
 * The documentation example: every synthetic case, with settings for the
 * props that change presentation.
 */
export function PairwiseCompareDemo() {
  const id = useId();
  const caseSelectId = `${id}-case`;
  const layoutSelectId = `${id}-layout`;

  const [caseId, setCaseId] = useState(exampleCases[0].id);
  const [blind, setBlind] = useState(true);
  const [showDiff, setShowDiff] = useState(true);
  const [requireRationale, setRequireRationale] = useState(false);
  const [layout, setLayout] = useState<Layout>("auto");
  const [runCount, setRunCount] = useState(0);

  const demoCase =
    allCases.find((item) => item.id === caseId) ?? exampleCases[0];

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
    <div className="@container/demo space-y-5">
      <SyntheticNote>
        Every example and edge case was written for this site. None is real
        model output or a benchmark result.
      </SyntheticNote>

      <fieldset className="space-y-4 rounded-lg border px-4 pt-2 pb-4">
        <legend className="px-1 text-[0.9375rem] font-semibold">
          Example settings
        </legend>

        <div className="grid gap-4 @2xl/demo:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor={caseSelectId} className="block text-sm font-semibold">
              Example
            </label>
            <select
              id={caseSelectId}
              value={demoCase.id}
              onChange={(event) => setCaseId(event.target.value)}
              className={controlClass}
            >
              <optgroup label="Evaluation examples">
                {exampleCases.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Edge cases">
                {edgeCases.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          <div className="space-y-1.5">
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
            Reset example
          </button>
        </div>
      </fieldset>

      <ComparisonRun
        key={`${demoCase.id}:${runCount}`}
        demoCase={demoCase}
        blind={blind}
        showDiff={showDiff}
        requireRationale={requireRationale}
        layout={layout}
      />
    </div>
  );
}
