# v0.8 Eval Run Summary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the Eval Run Summary block (WP-13). It summarizes one evaluation run against an optional baseline: case counts, a pass rate computed only with the formula the consumer picks, and the consumer's own metrics, each shown with a Score Delta when it can be compared.

**Architecture:** One `registry:block` that installs `eval-run-summary.tsx` and `eval-run-summary-state.ts`, plus Score Delta's two files unchanged at their own paths, and repeats Score Delta's `cssVars`. The state module validates the runs, pairs metrics with the baseline by id, decides which pairs can be compared (same unit, same method, same dataset), and computes the pass rate. Every comparison is rendered by `ScoreDelta`, so delta rules live in one place. A tile that isn't compared shows the run's value and the reason in words, with no delta.

**Tech Stack:** React 19, strict TypeScript, Next.js 15 App Router, Tailwind CSS v4 with shadcn tokens, Vitest with Testing Library and jest-axe, Playwright with @axe-core/playwright, shadcn CLI 4.24, pnpm.

**Spec:** `docs/superpowers/specs/2026-12-12-backlog-wave-design.md`, section 5, including the parts marked "(revised 2026-12-13)". AGENTS.md (after WP-8) wins any disagreement.

**Revised 2026-12-13.** This plan follows the owner's rulings on the first external review. Tasks 1, 2 and 4 gained units and methods, dataset identity and safe totals. Task 3 gained the fixtures and spec lines that exercise them. Task numbering is unchanged.

## Global Constraints

- Everything in the v0.6 plan's Global Constraints applies here too (`docs/superpowers/plans/2026-12-13-v06-score-delta-expected-actual.md`).
- Starts after WP-9 (Score Delta) has merged. The state module imports `validateScoreDelta`, `getScoreDelta`, `describeScoreDeltaError` and the `ScoreDelta*` types from `./score-delta-state`. The component imports `ScoreDelta` and `formatShare` from `./score-delta`. The block changes nothing in those files.
- Display block: no `mode`, no completion or decision helper. The docs say so.
- The block computes exactly one figure, the pass rate. It never computes or guesses duration, cost, a mean or any other metric.
- `erroredCases` is required. The formula is stated in text under the pass rate.
- Verdict words describe direction only. No text implies significance.
- Docs navigation (if PR #25 has merged): Measure group, after Expected / Actual. Blurb: "A run's counts and metrics against a baseline."

**Lessons from the 2026-12-13 review of shipped components.** That review found these bugs in components that have already shipped. Their fixes are on separate PRs, and this block must not repeat them.

- Records keyed by a consumer-supplied id are read through own keys only, with `Object.prototype.hasOwnProperty.call` or a `Map`, never a bare `obj[id]`. This covers metric pairing and the duplicate-id check (Task 1). Tests use the metric ids "constructor", "toString", "__proto__" and "hasOwnProperty".
- No library API that a consumer on `lib` ES2021 can't typecheck, without a documented requirement: for example no `Object.hasOwn`, `Array.prototype.at`, `Array.prototype.findLast`, `toSorted`, `Object.groupBy` or `Intl.Segmenter`.
- A blank-text check treats any non-string as blank: `typeof v !== "string" || v.trim() === ""`. An untyped caller gets the explicit error, never a TypeError. This covers run ids, metric ids, units, method ids and dataset ids (Task 1). Metric labels go through Score Delta's `empty-label` check, which follows the same rule.
- Every landmark across a docs page's example and its states has a unique role and name. PR #27's `docs-landmarks.test.tsx` checks this for every slug. Give each state's component its own label. The block is a `<section>` named by its `label`, and its tiles, Score Delta's and its own not-compared tiles, are `role="group"`, not landmarks, so the "Pass rate" tile in every state doesn't repeat a landmark name (Tasks 2 and 4).

## Review Focus

1. A run where every case errored, with `erroredCases: "exclude"`. Expected: the denominator is 0, the pass rate reads "No pass rate", and its Score Delta shows "No result", never 0% or `NaN`. Pinned in Task 1.
2. Baseline and run with different total case counts but the same pass rate. Expected: the pass rate delta reads unchanged, and the differing-cases note still shows. Pinned in Task 2.
3. A metric with the same id in both runs but `kind` "share" in one and "number" in the other. Expected: a configuration error naming the metric, and no tile. It's never compared. Pinned in Task 1.
4. A baseline that is `null` against one that is `undefined`. Expected: identical rendering. One summary line, "No baseline run to compare with.", sits above the tiles, and each tile still shows Score Delta's own "No baseline". Pinned in Tasks 1 and 2.
5. Counts that are floats or negative (`passed: 3.5`, `failed: -1`). Expected: rejected with the field named, never rounded. Pinned in Task 1.
6. A latency metric in "ms" against the baseline's "s", and a metric whose `methodId` is given on one side only. Expected: no configuration error. Each tile shows the run's value and "Not compared: this run measures Latency in ms, the baseline in s." or "Not compared: this run uses a different method.", with no delta or verdict. Pinned in Tasks 1 and 2.
7. Runs with different `datasetId`s. Expected: "Different datasets: this run used A, the baseline B.", and every metric tile and the pass rate say "Not compared: the runs used different datasets." The differing-cases note still shows when the totals differ. Pinned in Tasks 1 and 2.
8. `passed: Number.MAX_SAFE_INTEGER, failed: 2`. Expected: rejected with "The case counts in {label} add up to more than can be counted exactly.", never a rounded total. Pinned in Task 1.

---

# WP-13: Eval Run Summary block

**Branch:** `claude/eval-run-summary-<suffix>`, off `main` after WP-9 merges.

## File structure

| File | Responsibility |
| --- | --- |
| `registry/evalcn/ui/eval-run-summary-state.ts` (create) | Run types, validation, pass rate, metric pairing, unit, method and dataset matching, case-total comparison, error copy. |
| `registry/evalcn/ui/eval-run-summary.tsx` (create) | `EvalRunSummary`. Re-exports the state module. |
| `tests/unit/eval-run-summary-state.test.ts`, `tests/unit/eval-run-summary.test.tsx`, `tests/unit/eval-run-summary.types.test.tsx` (create) | Tests. |
| `fixtures/eval-runs.ts` (create) | A synthetic run and baseline with differing case totals, an errored count, a metric only in the baseline, a duration and a cost given as metrics, and a shared `datasetId`. |
| `app/examples/eval-run-summary-example.tsx`, `tests/e2e/eval-run-summary.spec.ts` (create), `app/examples/[slug]/page.tsx` (modify) | Harness and spec. |
| `components/demos/eval-run-summary-demo.tsx`, `components/demos/states/eval-run-summary-states.tsx` (create) | Docs. |
| `registry.json`, `scripts/smoke/eval-run-summary.tsx`, `tests/unit/registry-items.test.ts`, `app/docs/content.tsx`, docs nav, `README.md`, `tests/unit/docs-states.test.tsx` | As usual. `meta.since` is "0.8.0". |

### Task 1: Eval Run Summary state module

**Files:**
- Create: `registry/evalcn/ui/eval-run-summary-state.ts`
- Test: `tests/unit/eval-run-summary-state.test.ts`

**Interfaces:**
- Consumes, from `./score-delta-state` (v0.6 Task 2): `validateScoreDelta`, `getScoreDelta`, `describeScoreDeltaError` (for `invalid-metric` copy), and the `ScoreDeltaKind`, `ScoreDeltaDirection`, `ScoreDeltaError` and `ScoreDeltaResult` types. Their shapes are v0.6 Task 2's:
  - `ScoreDeltaError` includes `{ type: "change-out-of-range" }` for a finite value and baseline whose difference isn't finite.
  - `ScoreDeltaResult` is `{ status: "invalid"; errors }`, `{ status: "no-value" }`, `{ status: "no-baseline"; value }`, or `{ status: "compared"; value; baseline; delta; relative: ScoreDeltaRelative; verdict; belowPrecision }`, where `ScoreDeltaRelative` is `available` with a `value`, `unavailable` with reason `zero-baseline` or `out-of-range`, or `not-applicable`.
- Produces:

```ts
export interface EvalRunCounts { passed: number; failed: number; errored: number; skipped: number }
export type EvalRunMetric = {
  id: string; label: string; value: number | null;
  direction: ScoreDeltaDirection; tolerance?: number;
  /** Any kind. Non-empty when given, e.g. "rubric:helpfulness@3". */
  methodId?: string;
} & (
  | { kind: "share"; precision?: number; format?: (value: number) => string; unit?: never }
  | { kind: "number"; format: (value: number) => string; precision?: never;
      /** Non-empty, e.g. "ms", "s", "USD". Compared exactly as given. */
      unit: string }
);
export interface EvalRun {
  id: string; label: string;
  /** Non-empty when given. */
  datasetId?: string;
  counts: EvalRunCounts | null; metrics: readonly EvalRunMetric[];
}
export type ErroredCasePolicy = "count-as-failed" | "exclude";
export type EvalRunConfigError =
  | { type: "invalid-run-id"; side: "run" | "baseline" }
  | { type: "same-run-id"; runId: string }
  | { type: "invalid-dataset-id"; side: "run" | "baseline" }
  | { type: "invalid-count"; side: "run" | "baseline"; field: keyof EvalRunCounts }
  | { type: "unsafe-count-total"; side: "run" | "baseline" }
  | { type: "invalid-metric-id"; side: "run" | "baseline"; index: number }
  | { type: "duplicate-metric-id"; side: "run" | "baseline"; metricId: string }
  | { type: "invalid-metric-unit"; side: "run" | "baseline"; metricId: string }
  | { type: "invalid-metric-method"; side: "run" | "baseline"; metricId: string }
  | { type: "metric-mismatch"; metricId: string; field: "kind" | "direction" }
  | { type: "invalid-metric"; side: "run" | "baseline"; metricId: string; error: ScoreDeltaError }
  | { type: "metric-change-out-of-range"; metricId: string }
  | { type: "invalid-pass-rate-tolerance" };
export interface EvalRunTotals { cases: number; graded: number; passRate: number | null }
export type EvalRunDatasetMatch =
  | { status: "no-baseline" }
  | { status: "same"; datasetId: string }
  | { status: "different"; run: string; baseline: string }
  | { status: "not-confirmed" };
export type MetricNotComparedReason =
  | { type: "different-datasets" }
  | { type: "different-units"; run: string; baseline: string }
  | { type: "different-methods" };
export type PairedMetric =
  /** Render with ScoreDelta. baselineValue is null when the baseline's value is null. */
  | { status: "compare"; metric: EvalRunMetric; baselineValue: number | null }
  /** No baseline run, or the baseline lacks this metric. Render with ScoreDelta and baseline={null}. */
  | { status: "no-baseline"; metric: EvalRunMetric }
  /** Show the run's value and the reasons, with no delta. */
  | { status: "not-compared"; metric: EvalRunMetric; reasons: readonly MetricNotComparedReason[] };
export type EvalRunSummaryModel =
  | { status: "invalid"; errors: readonly EvalRunConfigError[] }
  | { status: "ready";
      run: EvalRunTotals | null;          // null when counts is null
      baseline: EvalRunTotals | null;     // null when there's no baseline or its counts are null
      hasBaseline: boolean;
      dataset: EvalRunDatasetMatch;
      paired: readonly PairedMetric[];    // run order
      onlyInBaseline: readonly EvalRunMetric[];
      /** Both totals known and different. Independent of the dataset match. */
      differentCases: { run: number; baseline: number } | null };
export function getPassRate(counts: EvalRunCounts, policy: ErroredCasePolicy): number | null;
export function buildEvalRunSummary(input: {
  run: EvalRun; baseline?: EvalRun | null; erroredCases: ErroredCasePolicy; passRateTolerance?: number;
}): EvalRunSummaryModel;
export function describeEvalRunError(error: EvalRunConfigError, labels: { run: string; baseline: string }): string;
```

Rules:
- `cases = passed + failed + errored + skipped`.
- `graded` is `passed + failed + errored` for `"count-as-failed"` and `passed + failed` for `"exclude"`. Skipped cases are never in it.
- `passRate = passed / graded`, or `null` when `graded` is 0.
- A count must be a non-negative safe integer (`Number.isSafeInteger(n) && n >= 0`).
- Safe totals: when a side's four counts are each valid, `cases` and that side's `graded` must each be `Number.isSafeInteger`. Otherwise the error is `unsafe-count-total` for that side. (Because counts are nonnegative, `graded` can't fail once `cases` passes. The check stays as a guard.) `getPassRate` assumes counts that passed these checks.
- A metric is validated by calling `validateScoreDelta` with its own label, value, kind, direction, tolerance and precision, and `baseline: null`. Its baseline counterpart is validated the same way.
- Blank means not a string, or `trim() === ""`. Run ids and metric ids must not be blank (`invalid-run-id`, `invalid-metric-id`). A `number` metric's `unit` must not be blank, or the error is `invalid-metric-unit`. A `methodId` that is given (anything but `undefined`) must not be blank, or it is `invalid-metric-method`. A `datasetId` that is given must not be blank, or it is `invalid-dataset-id`. A `unit` on a share metric doesn't compile, and from untyped JavaScript it is ignored.
- Pairing:
  - Baseline metrics are looked up by id in a `Map`, and duplicate ids are counted in one too, never in a plain object keyed by id.
  - No baseline run: every metric is `no-baseline`, and `dataset` is `{ status: "no-baseline" }`.
  - With a baseline, `dataset` is `same` when both `datasetId`s are given and equal, `different` when both are given and differ, and `not-confirmed` otherwise.
  - A `kind` or `direction` mismatch is a configuration error (`metric-mismatch`), as before.
  - When `dataset.status` is `"different"`, every run metric is `not-compared` with the single reason `different-datasets`, including one the baseline lacks.
  - Otherwise a metric the baseline lacks is `no-baseline`. A paired metric whose units differ (both `number`, `unit !==`) gets `different-units`. One whose `methodId`s differ (both given and unequal, or only one given) gets `different-methods`. A pair with either reason is `not-compared`, with the unit reason first. Any other pair is `compare`.
- A `compare` pair whose two values are both non-null is checked once more with `getScoreDelta` and both values. When that result is `invalid` with `change-out-of-range`, the error is `metric-change-out-of-range` for that metric. This is the "anything Score Delta rejects" rule applied to the pair, not just to each side.
- Units, method ids and dataset ids compare exactly as given: "ms" and "MS" differ.
- Error copy names the run by label. For example:
  - "The failed count in Run 42 has to be a whole number of 0 or more."
  - "The case counts in Run 42 add up to more than can be counted exactly."
  - "The unit of Latency in Run 42 can't be empty."
  - "The method id of Helpfulness in Run 42 can't be empty."
  - "The dataset id of Run 42 can't be empty."
  - "The change in Requests between Run 42 and Run 41 is too large to show."

- [ ] **Step 1: Write the failing tests**

```ts
it("computes the pass rate with errored cases counted as failed or excluded, never counting skipped", () => {
  const counts = { passed: 80, failed: 10, errored: 10, skipped: 5 };
  expect(getPassRate(counts, "count-as-failed")).toBe(0.8);
  expect(getPassRate(counts, "exclude")).toBeCloseTo(80 / 90, 12);
});
it("gives no pass rate when nothing was graded", () => {
  expect(getPassRate({ passed: 0, failed: 0, errored: 7, skipped: 0 }, "exclude")).toBeNull();
});
it("rejects fractional and negative counts by field, without rounding", () => {});
it("rejects case counts whose total isn't a safe integer", () => {
  const run = runWith({ counts: { passed: Number.MAX_SAFE_INTEGER, failed: 2, errored: 0, skipped: 0 } });
  expect(buildEvalRunSummary({ run, erroredCases: "exclude" }))
    .toEqual({ status: "invalid", errors: [{ type: "unsafe-count-total", side: "run" }] });
  expect(describeEvalRunError({ type: "unsafe-count-total", side: "run" }, { run: "Run 42", baseline: "Run 41" }))
    .toBe("The case counts in Run 42 add up to more than can be counted exactly.");
});
it("pairs metrics by id in run order and lists baseline-only metrics", () => {});
it("rejects a metric whose kind or direction differs from its baseline counterpart", () => {});
it("shows but doesn't compare a metric measured in different units", () => {
  // run latency { kind: "number", unit: "ms" } vs baseline { unit: "s" }: status "ready",
  // paired[0] is { status: "not-compared", reasons: [{ type: "different-units", run: "ms", baseline: "s" }] }.
});
it("doesn't compare a metric whose methodId differs or is given on one side only", () => {
  // "rubric:helpfulness@3" vs "rubric:helpfulness@2" → different-methods; "rubric:helpfulness@3" vs none → different-methods.
  // Both missing, or both equal → compare.
});
it("reports the dataset match in three states, and compares nothing across different datasets", () => {
  // both "tickets-v2" → { status: "same", datasetId: "tickets-v2" }, metrics compare.
  // "tickets-v2" vs "tickets-v3" → { status: "different", run: "tickets-v2", baseline: "tickets-v3" }, and every
  // paired metric, including one the baseline lacks, is not-compared with [{ type: "different-datasets" }].
  // one or both missing → { status: "not-confirmed" }, metrics compare.
});
it("keeps the differing-cases note independent of the dataset match", () => {
  // totals 180 vs 200 with different datasets: differentCases is { run: 180, baseline: 200 }.
});
it("rejects blank units, method ids and dataset ids", () => {});
it("rejects a compared pair whose change isn't finite", () => {
  // number metric "requests", value Number.MAX_VALUE in the run, -Number.MAX_VALUE in the baseline, same unit:
  // errors include { type: "metric-change-out-of-range", metricId: "requests" }.
});
it("rejects a run and baseline that share an id, and duplicate metric ids per side", () => {});
it("pairs metric ids that name Object.prototype members by own keys only", () => {
  // run metrics "constructor", "toString", "__proto__" and "hasOwnProperty"; a baseline with only "toString":
  // toString compares, the other three are no-baseline, and onlyInBaseline is empty.
  // two run metrics both "constructor" → duplicate-metric-id with metricId "constructor".
});
it("rejects non-string ids and units from untyped callers instead of throwing", () => {
  // casts through unknown: run id null → invalid-run-id; a metric id 5 → invalid-metric-id;
  // a number metric's unit undefined → invalid-metric-unit; methodId null → invalid-metric-method;
  // datasetId null → invalid-dataset-id.
});
it("reports different case totals only when both are known and differ", () => {});
it("treats a null and a missing baseline the same", () => {});
```

  `runWith(...)` is a local helper that fills a valid run around the given fields.
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement.** Validation reports every error, in this order: ids (run ids, then dataset ids), counts (fields, then totals), metric ids, metric values (Score Delta's checks, then units and method ids), pairing (kind and direction mismatches, then pair changes), tolerance.
- [ ] **Step 4: Run the tests.** Expect PASS.
- [ ] **Step 5: Commit.** `feat(eval-run-summary): add run validation, pass rate by stated policy, and unit, method and dataset-aware pairing`

### Task 2: Eval Run Summary component

**Files:**
- Create: `registry/evalcn/ui/eval-run-summary.tsx`
- Test: `tests/unit/eval-run-summary.test.tsx`, `tests/unit/eval-run-summary.types.test.tsx`

**Interfaces:**
- Consumes: Task 1, and `ScoreDelta` and `formatShare` from `./score-delta`. The block never sets `showRelative`, so no tile shows a relative change.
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
- Dataset line, with a baseline only, above the tiles:
  - `same`: "Same dataset: {datasetId}."
  - `different`: "Different datasets: this run used {run}, the baseline {baseline}."
  - `not-confirmed`: "Dataset match not confirmed."
- Pass rate: with a `different` dataset, a not-compared tile (below) labelled "Pass rate", showing the run's pass rate through `formatShare` (or "No result" when it is `null`) and "Not compared: the runs used different datasets.". Otherwise a `ScoreDelta` with `layout="tile"`, label "Pass rate", `kind="share"`, `direction="higher-is-better"`, the baseline's pass rate and `passRateTolerance`. Under either, the formula line reads "Errored cases count as failed." or "Errored cases are left out.", then " {n} skipped cases are not counted." when skipped > 0 ("1 skipped case is").
- Differing cases: a note above the tiles, "{run.label} has {a} cases and {baseline.label} has {b}, so the figures cover different cases." It shows whatever the dataset line says.
- No baseline: one line, "No baseline run to compare with." The tiles then get `baseline={null}`, and each still says "No baseline", which is Score Delta's own behavior.
- Metric tiles, one per paired metric, in a list (`<ul role="list">`) that reflows by container width (1, 2 or 3 columns at `@sm` and `@2xl`):
  - `compare`: `ScoreDelta layout="tile"` with `baseline={baselineValue}`.
  - `no-baseline`: `ScoreDelta layout="tile"` with `baseline={null}`.
  - `not-compared`: the block's own tile. It is a `<div role="group" aria-labelledby>`, the same element as Score Delta's tile, with the metric's label as its heading, then the run's value, formatted as Score Delta would (for a share, `metric.format ? metric.format(value) : formatShare(value, metric.precision)`, and for a number, `metric.format(value)`) or "No result" when it is `null`. Under it is one line per reason, and there is no glyph, no verdict and no tint:
    - `different-datasets`: "Not compared: the runs used different datasets."
    - `different-units`: "Not compared: this run measures {label} in {run unit}, the baseline in {baseline unit}." The label goes in as given, never re-cased.
    - `different-methods`: "Not compared: this run uses a different method."
- "Only in baseline": a heading and a list of those metrics' labels and baseline values, formatted the same way as the not-compared tile's, shown only when any exist.

- [ ] **Step 1: Write the failing behavior tests**

```tsx
it("states the pass-rate formula in words", () => {
  // erroredCases "exclude", skipped 2: "Errored cases are left out. 2 skipped cases are not counted."
});
it("shows a delta tile for the pass rate and for each metric", () => {
  // getAllByRole("group") names include "Pass rate" and each metric label. The only region is the block itself.
});
it("notes different case totals even when the pass rate is unchanged", () => {});
it("says once that there's no baseline", () => {});
it("shows no case counts and no bar when counts is null", () => {});
it("lists metrics only the baseline has", () => {});
it("shows a metric in different units without a delta or verdict", () => {
  // label "Latency", run unit "ms", baseline unit "s", format (n) => `${n} ms`, value 120:
  // the Latency group shows "120 ms" and "Not compared: this run measures Latency in ms, the baseline in s.",
  // and no "better", "worse", "higher", "lower" or "unchanged" inside it.
});
it("says a different method stops the comparison", () => {
  // "Not compared: this run uses a different method."
});
it("states the dataset match, and compares nothing across different datasets", () => {
  // same: "Same dataset: tickets-v2." and verdict words in the tiles.
  // different: "Different datasets: this run used tickets-v2, the baseline tickets-v3.", and the pass rate and every
  // metric group say "Not compared: the runs used different datasets." with no verdict words.
  // not confirmed: "Dataset match not confirmed." and verdict words in the tiles.
});
it("formats a share with its own format when it isn't compared", () => {
  // share metric "Refusals", value 0.82, format (n) => n.toFixed(2), different datasets: its group shows "0.82",
  // not "82.0%". The same metric only in the baseline lists "0.82" too.
});
it("shows configuration errors in an alert and nothing else", () => {});
it("never renders NaN, Infinity or 0% for a run with nothing graded", () => {});
it("has no axe violations with and without a baseline, and with not-compared tiles", async () => {});
```

- [ ] **Step 2: Write the type contract.** Use `@ts-expect-error` for a missing `erroredCases`, `erroredCases="ignore"`, a `number` metric without `format`, a `number` metric with `precision`, a `number` metric without `unit`, and a `share` metric with `unit`. Add a valid render with `methodId` on a share metric and `datasetId` on both runs.
- [ ] **Step 3: Run both and see them fail.**
- [ ] **Step 4: Implement `EvalRunSummary`.**
- [ ] **Step 5: Run the tests and `pnpm check`.** Expect PASS.
- [ ] **Step 6: Commit.** `feat(eval-run-summary): add run summary with stated pass-rate formula, Score Delta tiles and not-compared reasons`

### Task 3: Eval Run Summary registry block, fixtures, harness and Playwright spec

**Files:** the registry, fixture, harness and spec rows of the file structure.

**Interfaces:**
- Produces: `evalRunMetadata`, `evalRunFixture`, `evalBaselineFixture` and `evalRunNoBaselineFixture`. The run and the baseline share `datasetId: "synthetic-support-tickets-v2"`, and the duration and cost metrics carry `unit: "s"` and `unit: "USD"`. Route `/examples/eval-run-summary` with `baseline=0|1`, `errored=fail|exclude`, `dataset=same|different|unconfirmed` (the harness changes the baseline's `datasetId`, or removes it), `width` and `theme`.

- [ ] **Step 1: Add the registry block.** It lists four files (its own two, plus `score-delta.tsx` and `score-delta-state.ts` at their existing targets) and the same `cssVars` as the `score-delta` item, copied exactly. Add a test in `tests/unit/registry-items.test.ts` that the block's `cssVars` deep-equal Score Delta's, so the two can't drift.
- [ ] **Step 2: Write the smoke template, fixtures and harness.**
- [ ] **Step 3: Write the spec**

```ts
test("reads the summary at 320px with no sideways scroll, and tabs past it without stopping", async ({ page }) => {
  // baseline=1, width=320: the formula line, "Same dataset: synthetic-support-tickets-v2.", the differing-cases note
  // and every tile's verdict word are visible; Tab moves from a button before the block to one after it with no
  // focus inside the block.
});
test("switching the errored policy changes the pass rate and its formula line", async ({ page }) => {
  // errored=exclude vs errored=fail: different pass-rate text, the matching formula sentence.
});
test("compares nothing across different datasets", async ({ page }) => {
  // dataset=different: the "Different datasets: …" line, and every tile says "Not compared: the runs used different
  // datasets."; dataset=unconfirmed: "Dataset match not confirmed." and verdict words again.
});
test("has no axe violations in light and dark themes", async ({ page }) => {});
```

- [ ] **Step 4: Run** the registry test, `pnpm registry:build`, this spec and the Score Delta spec, and `pnpm smoke`. Expect PASS. Score Delta's files are installed twice with identical content.
- [ ] **Step 5: Commit.** `feat(eval-run-summary): publish block with smoke template, fixtures, harness and spec`

### Task 4: Eval Run Summary docs page

**Files:** the docs rows of the file structure, plus the docs-page block in `tests/e2e/eval-run-summary.spec.ts`.

**Interfaces:**
- Produces: `EvalRunSummaryDemo`, `EvalRunNoBaselineState`, `EvalRunDifferentCasesState`, `EvalRunErroredExcludedState`, `EvalRunNoCountsState`, `EvalRunMissingMetricState`, `EvalRunMismatchState`, `EvalRunUnitMismatchState`, `EvalRunDifferentDatasetsState`, `EvalRunEmptyState`, `EvalRunNarrowState`, and an `"eval-run-summary"` entry in `componentDocs`.

- [ ] **Step 1: Write the failing state tests.** Each asserts its promise inside its own container, plus axe, and each has a unique label. The unit-mismatch state shows "Not compared: this run measures Latency in ms, the baseline in s.". The different-datasets state shows the "Different datasets" line and no verdict word.
  Also add a `test.describe("Eval Run Summary docs page")` block to `tests/e2e/eval-run-summary.spec.ts`. It visits `/docs/eval-run-summary` and runs axe in light and dark (`page.emulateMedia`), like the "Rubric Scorer docs page" block in `tests/e2e/rubric-scorer.spec.ts`. It fails until this task adds the page, and passes once it does.
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Write the demo** (a radio pair to switch the errored policy, so the reader sees the formula change) **and the states.**
- [ ] **Step 4: Add the docs entry.**
  - Props: `label`, `run`, `baseline`, `erroredCases`, `passRateTolerance`, `className`. The `types` block shows `EvalRun` with `datasetId`, and `EvalRunMetric` with `unit` (required for numbers) and `methodId`.
  - Install note: the block installs Score Delta's files and colors.
  - Usage notes:
    - The only computed figure is the pass rate, and why `erroredCases` is required. Skipped cases are never in the denominator.
    - Pass duration and cost as metrics, each `number` metric with its `unit`.
    - Tolerance per metric.
    - A kind or direction mismatch is a configuration error, because it contradicts your own metric definition. A unit or method change can be real history, so that metric is shown but not compared.
    - `datasetId` and its three states. When both runs give one and they differ, nothing is compared. To see deltas across datasets anyway, leave `datasetId` out, and the summary says "Dataset match not confirmed."
  - Keyboard: "It has no controls."
  - Motion: "This component doesn't animate."
  - What your app still has to do: make sure the two runs are comparable (same cases, same grader), set `datasetId` and `methodId` so the block can tell when they aren't, and don't present a synthetic run as a benchmark.
  - Known limitations:
    - No per-case improved or regressed split, no live progress, no history.
    - No unit conversion. Units and method ids compare exactly as given, so "ms" and "MS" differ.
    - No deltas across different datasets.
- [ ] **Step 5: Docs navigation and README.**
- [ ] **Step 6: Run `pnpm check`, `tests/unit/docs-page.test.tsx`, and the "Eval Run Summary docs page" block of `tests/e2e/eval-run-summary.spec.ts`, by name.** Commit `docs(eval-run-summary): add docs page, demo, states and navigation entry`, push, and open the PR.
