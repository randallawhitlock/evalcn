# v0.8 Eval Run Summary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the Eval Run Summary block (WP-13). It summarizes one evaluation run against an optional baseline: case counts, a pass rate computed only with the formula the consumer picks, and the consumer's own metrics, each shown with a Score Delta.

**Architecture:** One `registry:block` that installs `eval-run-summary.tsx` and `eval-run-summary-state.ts`, plus Score Delta's two files unchanged at their own paths, and repeats Score Delta's `cssVars`. The state module validates the runs, pairs metrics with the baseline by id, and computes the pass rate. Every comparison is rendered by `ScoreDelta`, so delta rules live in one place.

**Tech Stack:** React 19, strict TypeScript, Next.js 15 App Router, Tailwind CSS v4 with shadcn tokens, Vitest with Testing Library and jest-axe, Playwright with @axe-core/playwright, shadcn CLI 4.24, pnpm.

**Spec:** `docs/superpowers/specs/2026-12-12-backlog-wave-design.md`, section 5. AGENTS.md (after WP-8) wins any disagreement.

## Global Constraints

- Everything in the v0.6 plan's Global Constraints applies here too (`docs/superpowers/plans/2026-12-13-v06-score-delta-expected-actual.md`).
- Starts after WP-9 (Score Delta) has merged. The block imports `ScoreDelta`, `validateScoreDelta`, `describeScoreDeltaError` and the `ScoreDelta*` types from `./score-delta`, and changes nothing in those files.
- Display block: no `mode`, no completion or decision helper. The docs say so.
- The block computes exactly one figure, the pass rate. It never computes or guesses duration, cost, a mean or any other metric.
- `erroredCases` is required. The formula is stated in text under the pass rate.
- Verdict words describe direction only. No text implies significance.
- Docs navigation (if PR #25 has merged): Measure group, after Expected / Actual. Blurb: "A run's counts and metrics against a baseline."

## Review Focus

1. A run where every case errored, with `erroredCases: "exclude"`. Expected: the denominator is 0, the pass rate reads "No pass rate", and its Score Delta shows "No result", never 0% or `NaN`. Pinned in Task 1.
2. Baseline and run with different total case counts but the same pass rate. Expected: the pass rate delta reads unchanged, and the differing-cases note still shows. Pinned in Task 2.
3. A metric with the same id in both runs but `kind` "share" in one and "number" in the other. Expected: a configuration error naming the metric, and no tile. It's never compared. Pinned in Task 1.
4. A baseline that is `null` against one that is `undefined`. Expected: identical rendering. One summary line, "No baseline run to compare with.", sits above the tiles, and each tile still shows Score Delta's own "No baseline". Pinned in Tasks 1 and 2.
5. Counts that are floats or negative (`passed: 3.5`, `failed: -1`). Expected: rejected with the field named, never rounded. Pinned in Task 1.

---

# WP-13: Eval Run Summary block

**Branch:** `claude/eval-run-summary-<suffix>`, off `main` after WP-9 merges.

## File structure

| File | Responsibility |
| --- | --- |
| `registry/evalcn/ui/eval-run-summary-state.ts` (create) | Run types, validation, pass rate, metric pairing, case-total comparison, error copy. |
| `registry/evalcn/ui/eval-run-summary.tsx` (create) | `EvalRunSummary`. Re-exports the state module. |
| `tests/unit/eval-run-summary-state.test.ts`, `tests/unit/eval-run-summary.test.tsx`, `tests/unit/eval-run-summary.types.test.tsx` (create) | Tests. |
| `fixtures/eval-runs.ts` (create) | A synthetic run and baseline with differing case totals, an errored count, a metric only in the baseline, and a duration and a cost given as metrics. |
| `app/examples/eval-run-summary-example.tsx`, `tests/e2e/eval-run-summary.spec.ts` (create), `app/examples/[slug]/page.tsx` (modify) | Harness and spec. |
| `components/demos/eval-run-summary-demo.tsx`, `components/demos/states/eval-run-summary-states.tsx` (create) | Docs. |
| `registry.json`, `scripts/smoke/eval-run-summary.tsx`, `tests/unit/registry-items.test.ts`, `app/docs/content.tsx`, docs nav, `README.md`, `tests/unit/docs-states.test.tsx` | As usual. `meta.since` is "0.8.0". |

### Task 1: Eval Run Summary state module

**Files:**
- Create: `registry/evalcn/ui/eval-run-summary-state.ts`
- Test: `tests/unit/eval-run-summary-state.test.ts`

**Interfaces:**
- Consumes: `validateScoreDelta` and the `ScoreDeltaKind`, `ScoreDeltaDirection` and `ScoreDeltaError` types from `./score-delta-state`.
- Produces:

```ts
export interface EvalRunCounts { passed: number; failed: number; errored: number; skipped: number }
export type EvalRunMetric = {
  id: string; label: string; value: number | null;
  direction: ScoreDeltaDirection; tolerance?: number;
} & (
  | { kind: "share"; precision?: number; format?: (value: number) => string }
  | { kind: "number"; format: (value: number) => string; precision?: never }
);
export interface EvalRun { id: string; label: string; counts: EvalRunCounts | null; metrics: readonly EvalRunMetric[] }
export type ErroredCasePolicy = "count-as-failed" | "exclude";
export type EvalRunConfigError =
  | { type: "invalid-run-id"; side: "run" | "baseline" }
  | { type: "same-run-id"; runId: string }
  | { type: "invalid-count"; side: "run" | "baseline"; field: keyof EvalRunCounts }
  | { type: "invalid-metric-id"; side: "run" | "baseline"; index: number }
  | { type: "duplicate-metric-id"; side: "run" | "baseline"; metricId: string }
  | { type: "metric-mismatch"; metricId: string; field: "kind" | "direction" }
  | { type: "invalid-metric"; side: "run" | "baseline"; metricId: string; error: ScoreDeltaError }
  | { type: "invalid-pass-rate-tolerance" };
export interface EvalRunTotals { cases: number; graded: number; passRate: number | null }
export interface PairedMetric { metric: EvalRunMetric; baselineValue: number | null; inBaseline: boolean }
export type EvalRunSummaryModel =
  | { status: "invalid"; errors: readonly EvalRunConfigError[] }
  | { status: "ready";
      run: EvalRunTotals | null;          // null when counts is null
      baseline: EvalRunTotals | null;     // null when there's no baseline or its counts are null
      hasBaseline: boolean;
      paired: readonly PairedMetric[];    // run order
      onlyInBaseline: readonly EvalRunMetric[];
      /** Both totals known and different. */
      differentCases: { run: number; baseline: number } | null };
export function getPassRate(counts: EvalRunCounts, policy: ErroredCasePolicy): number | null;
export function buildEvalRunSummary(input: {
  run: EvalRun; baseline?: EvalRun | null; erroredCases: ErroredCasePolicy; passRateTolerance?: number;
}): EvalRunSummaryModel;
export function describeEvalRunError(error: EvalRunConfigError, labels: { run: string; baseline: string }): string;
```

Rules:
- `cases = passed + failed + errored + skipped`.
- `graded` is `passed + failed + errored` for `"count-as-failed"` and `passed + failed` for `"exclude"`.
- `passRate = passed / graded`, or `null` when `graded` is 0.
- A count must be a non-negative safe integer (`Number.isSafeInteger(n) && n >= 0`).
- A metric is validated by calling `validateScoreDelta` with its own label, value, kind, direction, tolerance and precision, and `baseline: null`. Its baseline counterpart is validated the same way.
- Error copy names the run by label, e.g. "The failed count in Run 42 has to be a whole number of 0 or more."

- [ ] **Step 1: Write the failing tests**

```ts
it("computes the pass rate with errored cases counted as failed or excluded", () => {
  const counts = { passed: 80, failed: 10, errored: 10, skipped: 5 };
  expect(getPassRate(counts, "count-as-failed")).toBe(0.8);
  expect(getPassRate(counts, "exclude")).toBeCloseTo(80 / 90, 12);
});
it("gives no pass rate when nothing was graded", () => {
  expect(getPassRate({ passed: 0, failed: 0, errored: 7, skipped: 0 }, "exclude")).toBeNull();
});
it("rejects fractional and negative counts by field, without rounding", () => {});
it("pairs metrics by id in run order and lists baseline-only metrics", () => {});
it("rejects a metric whose kind or direction differs from its baseline counterpart", () => {});
it("rejects a run and baseline that share an id, and duplicate metric ids per side", () => {});
it("reports different case totals only when both are known and differ", () => {});
it("treats a null and a missing baseline the same", () => {});
```

- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement.** Validation reports every error, in this order: ids, counts, metric ids, metric values, pairing, tolerance.
- [ ] **Step 4: Run the tests.** Expect PASS.
- [ ] **Step 5: Commit.** `feat(eval-run-summary): add run validation, pass rate by stated policy, and metric pairing`

### Task 2: Eval Run Summary component

**Files:**
- Create: `registry/evalcn/ui/eval-run-summary.tsx`
- Test: `tests/unit/eval-run-summary.test.tsx`, `tests/unit/eval-run-summary.types.test.tsx`

**Interfaces:**
- Consumes: Task 1 and `ScoreDelta` from `./score-delta`.
- Produces:

```ts
export * from "./eval-run-summary-state";
export interface EvalRunSummaryProps {
  label: string;
  run: EvalRun;
  baseline?: EvalRun | null;
  erroredCases: ErroredCasePolicy;
  passRateTolerance?: number;
  className?: string;
}
export function EvalRunSummary(props: EvalRunSummaryProps): React.JSX.Element;
```

Rendering (exact copy):
- A `<section aria-labelledby>` with an `<h2>` holding `label`, and a sub-line "{run.label}" or "{run.label} against {baseline.label}".
- Invalid: an alert with each error's text, and nothing else.
- Counts: a `<dl>` with "Cases", "Passed", "Failed", "Errored" and "Skipped". `counts: null` gives the text "No case counts" in its place, and no bar.
- The bar is `aria-hidden`. Its segments are widths in percent of `cases`. Passed is a solid `primary` fill, failed uses a `foreground` diagonal hatch, errored a `foreground` dot pattern, and skipped a `muted` fill. Patterns are CSS `repeating-linear-gradient` and `radial-gradient`, with no images. It isn't drawn when `cases` is 0, and the text "No cases ran" shows instead.
- Pass rate: a `ScoreDelta` with `layout="tile"`, label "Pass rate", `kind="share"`, `direction="higher-is-better"`, the baseline's pass rate and `passRateTolerance`. Under it, the formula line reads "Errored cases count as failed." or "Errored cases are left out.", then " {n} skipped cases are not counted." when skipped > 0 ("1 skipped case is").
- Differing cases: a note above the tiles, "{run.label} has {a} cases and {baseline.label} has {b}, so the figures cover different cases."
- No baseline: one line, "No baseline run to compare with." The tiles then get `baseline={null}`, and each still says "No baseline", which is Score Delta's own behavior.
- Metric tiles: one `ScoreDelta layout="tile"` per paired metric, in a list (`<ul role="list">`) that reflows by container width (1, 2 or 3 columns at `@sm` and `@2xl`). A metric that isn't in the baseline gets `baseline={null}`.
- "Only in baseline": a heading and a list of those metrics' labels and formatted baseline values, shown only when any exist.

- [ ] **Step 1: Write the failing behavior tests**

```tsx
it("states the pass-rate formula in words", () => {
  // erroredCases "exclude", skipped 2: "Errored cases are left out. 2 skipped cases are not counted."
});
it("shows a delta tile for the pass rate and for each metric", () => {
  // getAllByRole("region") names include "Pass rate" and each metric label.
});
it("notes different case totals even when the pass rate is unchanged", () => {});
it("says once that there's no baseline", () => {});
it("shows no case counts and no bar when counts is null", () => {});
it("lists metrics only the baseline has", () => {});
it("shows configuration errors in an alert and nothing else", () => {});
it("never renders NaN, Infinity or 0% for a run with nothing graded", () => {});
it("has no axe violations with and without a baseline", async () => {});
```

- [ ] **Step 2: Write the type contract.** Use `@ts-expect-error` for a missing `erroredCases`, `erroredCases="ignore"`, a `number` metric without `format`, and a `number` metric with `precision`.
- [ ] **Step 3: Run both and see them fail.**
- [ ] **Step 4: Implement `EvalRunSummary`.**
- [ ] **Step 5: Run the tests and `pnpm check`.** Expect PASS.
- [ ] **Step 6: Commit.** `feat(eval-run-summary): add run summary with stated pass-rate formula and Score Delta tiles`

### Task 3: Eval Run Summary registry block, fixtures, harness and Playwright spec

**Files:** the registry, fixture, harness and spec rows of the file structure.

**Interfaces:**
- Produces: `evalRunMetadata`, `evalRunFixture`, `evalBaselineFixture` and `evalRunNoBaselineFixture`. Route `/examples/eval-run-summary` with `baseline=0|1`, `errored=fail|exclude`, `width` and `theme`.

- [ ] **Step 1: Add the registry block.** It lists four files (its own two, plus `score-delta.tsx` and `score-delta-state.ts` at their existing targets) and the same `cssVars` as the `score-delta` item, copied exactly. Add a test in `tests/unit/registry-items.test.ts` that the block's `cssVars` deep-equal Score Delta's, so the two can't drift.
- [ ] **Step 2: Write the smoke template, fixtures and harness.**
- [ ] **Step 3: Write the spec**

```ts
test("reads the summary at 320px with no sideways scroll, and tabs past it without stopping", async ({ page }) => {
  // baseline=1, width=320: the formula line, the differing-cases note and every tile's verdict word are visible;
  // Tab moves from a button before the block to one after it with no focus inside the block.
});
test("switching the errored policy changes the pass rate and its formula line", async ({ page }) => {
  // errored=exclude vs errored=fail: different pass-rate text, the matching formula sentence.
});
test("has no axe violations in light and dark themes", async ({ page }) => {});
```

- [ ] **Step 4: Run** the registry test, `pnpm registry:build`, this spec and the Score Delta spec, and `pnpm smoke`. Expect PASS. Score Delta's files are installed twice with identical content.
- [ ] **Step 5: Commit.** `feat(eval-run-summary): publish block with smoke template, fixtures, harness and spec`

### Task 4: Eval Run Summary docs page

**Files:** the docs rows of the file structure.

**Interfaces:**
- Produces: `EvalRunSummaryDemo`, `EvalRunNoBaselineState`, `EvalRunDifferentCasesState`, `EvalRunErroredExcludedState`, `EvalRunNoCountsState`, `EvalRunMissingMetricState`, `EvalRunMismatchState`, `EvalRunEmptyState`, `EvalRunNarrowState`, and an `"eval-run-summary"` entry in `componentDocs`.

- [ ] **Step 1: Write the failing state tests.** Each asserts its promise inside its own container, plus axe, and each has a unique label.
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Write the demo** (a radio pair to switch the errored policy, so the reader sees the formula change) **and the states.**
- [ ] **Step 4: Add the docs entry.**
  - Install note: the block installs Score Delta's files and colors.
  - Usage notes: the only computed figure is the pass rate; why `erroredCases` is required; pass duration and cost as metrics; tolerance per metric.
  - Keyboard: "It has no controls."
  - Motion: "This component doesn't animate."
  - What your app still has to do: make sure the two runs are comparable (same cases, same grader), and don't present a synthetic run as a benchmark.
  - Known limitations: no per-case improved or regressed split, no live progress, no history.
- [ ] **Step 5: Docs navigation and README.**
- [ ] **Step 6: Run `pnpm check`, the docs-page unit test and the docs-page e2e.** Commit `docs(eval-run-summary): add docs page, demo, states and navigation entry`, push, and open the PR.
