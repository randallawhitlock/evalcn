// Keep this statement above the license: the shadcn CLI drops a leading comment when no statement precedes it.
export {};

/**
 * Eval Run Summary, from evalcn
 * https://github.com/randallawhitlock/evalcn
 *
 * MIT License
 *
 * Copyright (c) 2026 Randall Whitlock
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

import {
  describeScoreDeltaError,
  getScoreDelta,
  validateScoreDelta,
  type ScoreDeltaDirection,
  type ScoreDeltaError,
} from "./score-delta-state";

export interface EvalRunCounts {
  passed: number;
  failed: number;
  errored: number;
  skipped: number;
}

export type EvalRunMetric = {
  id: string;
  label: string;
  value: number | null;
  direction: ScoreDeltaDirection;
  tolerance?: number | undefined;
  /** Any kind. Non-empty when given, e.g. "rubric:helpfulness@3". */
  methodId?: string | undefined;
} & (
  | { kind: "share"; precision?: number | undefined; format?: ((value: number) => string) | undefined; unit?: undefined }
  | {
      kind: "number";
      format: (value: number) => string;
      precision?: undefined;
      /** Non-empty, e.g. "ms", "s", "USD". Compared exactly as given. */
      unit: string;
    }
);

export interface EvalRun {
  id: string;
  label: string;
  /** Non-empty when given. */
  datasetId?: string | undefined;
  counts: EvalRunCounts | null;
  metrics: readonly EvalRunMetric[];
}

export type ErroredCasePolicy = "count-as-failed" | "exclude";

export type EvalRunConfigError =
  | { type: "invalid-errored-case-policy" }
  | { type: "invalid-run-id"; side: "run" | "baseline" }
  | { type: "same-run-id"; runId: string }
  | { type: "invalid-run-label"; side: "run" | "baseline" }
  | { type: "invalid-counts"; side: "run" | "baseline" }
  | { type: "invalid-dataset-id"; side: "run" | "baseline" }
  | { type: "invalid-count"; side: "run" | "baseline"; field: keyof EvalRunCounts }
  | { type: "unsafe-count-total"; side: "run" | "baseline" }
  | { type: "invalid-metrics"; side: "run" | "baseline" }
  | { type: "invalid-metric-id"; side: "run" | "baseline"; index: number }
  | { type: "duplicate-metric-id"; side: "run" | "baseline"; metricId: string }
  | { type: "invalid-metric-unit"; side: "run" | "baseline"; metricId: string }
  | { type: "invalid-metric-method"; side: "run" | "baseline"; metricId: string }
  | { type: "invalid-metric-format"; side: "run" | "baseline"; metricId: string }
  | { type: "metric-mismatch"; metricId: string; field: "kind" | "direction" }
  | { type: "invalid-metric"; side: "run" | "baseline"; metricId: string; error: ScoreDeltaError }
  | { type: "metric-change-out-of-range"; metricId: string }
  | { type: "invalid-pass-rate-tolerance" };

export interface EvalRunTotals {
  cases: number;
  graded: number;
  passRate: number | null;
}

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
  | {
      status: "ready";
      /** null when counts is null. */
      run: EvalRunTotals | null;
      /** null when there's no baseline or its counts are null. */
      baseline: EvalRunTotals | null;
      hasBaseline: boolean;
      dataset: EvalRunDatasetMatch;
      /** Run order. */
      paired: readonly PairedMetric[];
      onlyInBaseline: readonly EvalRunMetric[];
      /** Both totals known and different. Independent of the dataset match. */
      differentCases: { run: number; baseline: number } | null;
    };

type Side = "run" | "baseline";

function isBlank(value: unknown): boolean {
  return typeof value !== "string" || value.trim() === "";
}

const COUNT_FIELDS: readonly (keyof EvalRunCounts)[] = ["passed", "failed", "errored", "skipped"];

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function getTotals(counts: EvalRunCounts, policy: ErroredCasePolicy): { cases: number; graded: number } {
  const cases = counts.passed + counts.failed + counts.errored + counts.skipped;
  const graded = counts.passed + counts.failed + (policy === "count-as-failed" ? counts.errored : 0);
  return { cases, graded };
}

/** Assumes counts that passed validation. Skipped cases are never graded. */
export function getPassRate(counts: EvalRunCounts, policy: ErroredCasePolicy): number | null {
  const { graded } = getTotals(counts, policy);
  return graded === 0 ? null : counts.passed / graded;
}

function toTotals(counts: EvalRunCounts, policy: ErroredCasePolicy): EvalRunTotals {
  const { cases, graded } = getTotals(counts, policy);
  return { cases, graded, passRate: getPassRate(counts, policy) };
}

function validateCounts(counts: EvalRunCounts | null, side: Side, policy: ErroredCasePolicy, errors: EvalRunConfigError[]): void {
  if (counts === null) return;
  if (typeof counts !== "object" || Array.isArray(counts)) {
    errors.push({ type: "invalid-counts", side });
    return;
  }
  let valid = true;
  for (const field of COUNT_FIELDS) {
    const v: unknown = (counts as unknown as Record<string, unknown>)[field];
    if (!isCount(v)) {
      errors.push({ type: "invalid-count", side, field });
      valid = false;
    }
  }
  if (!valid) return;
  const { cases, graded } = getTotals(counts, policy);
  if (!Number.isSafeInteger(cases) || !Number.isSafeInteger(graded)) errors.push({ type: "unsafe-count-total", side });
}

function asList(metrics: unknown): readonly EvalRunMetric[] | null {
  return Array.isArray(metrics) ? (metrics as readonly EvalRunMetric[]) : null;
}

/** Returns the ids that can't be paired safely: blank ones and ones used more than once on a side. */
function validateMetrics(
  metrics: readonly EvalRunMetric[] | null,
  side: Side,
  ids: EvalRunConfigError[],
  values: EvalRunConfigError[],
  unpairable: Set<string>,
): void {
  if (metrics === null) {
    ids.push({ type: "invalid-metrics", side });
    return;
  }
  const seen = new Map<string, number>();
  metrics.forEach((metric, index) => {
    if (isBlank(metric?.id)) {
      ids.push({ type: "invalid-metric-id", side, index });
      return;
    }
    const count = (seen.get(metric.id) ?? 0) + 1;
    seen.set(metric.id, count);
    if (count === 2) {
      ids.push({ type: "duplicate-metric-id", side, metricId: metric.id });
      unpairable.add(metric.id);
    }
  });
  for (const metric of metrics) {
    if (isBlank(metric?.id)) continue;
    for (const error of validateScoreDelta({
      label: metric.label,
      value: metric.value,
      baseline: null,
      kind: metric.kind,
      direction: metric.direction,
      tolerance: metric.tolerance,
      precision: metric.kind === "share" ? metric.precision : undefined,
    })) {
      values.push({ type: "invalid-metric", side, metricId: metric.id, error });
    }
    if (metric.kind === "number" && isBlank(metric.unit)) {
      values.push({ type: "invalid-metric-unit", side, metricId: metric.id });
    }
    if (metric.methodId !== undefined && isBlank(metric.methodId)) {
      values.push({ type: "invalid-metric-method", side, metricId: metric.id });
    }
    const format: unknown = metric.format;
    if ((metric.kind === "number" && typeof format !== "function") || (format !== undefined && typeof format !== "function")) {
      values.push({ type: "invalid-metric-format", side, metricId: metric.id });
    }
  }
}

function indexMetrics(metrics: readonly EvalRunMetric[]): Map<string, EvalRunMetric> {
  const map = new Map<string, EvalRunMetric>();
  for (const metric of metrics) if (!isBlank(metric?.id) && !map.has(metric.id)) map.set(metric.id, metric);
  return map;
}

export function buildEvalRunSummary(input: {
  run: EvalRun;
  baseline?: EvalRun | null | undefined;
  erroredCases: ErroredCasePolicy;
  passRateTolerance?: number | undefined;
}): EvalRunSummaryModel {
  const { run, erroredCases, passRateTolerance } = input;
  const baseline = input.baseline ?? null;
  const sides: ReadonlyArray<readonly [Side, EvalRun]> =
    baseline === null
      ? [["run", run]]
      : [
          ["run", run],
          ["baseline", baseline],
        ];

  const policyErrors: EvalRunConfigError[] =
    erroredCases === "count-as-failed" || erroredCases === "exclude" ? [] : [{ type: "invalid-errored-case-policy" }];
  const idErrors: EvalRunConfigError[] = [];
  const countErrors: EvalRunConfigError[] = [];
  const metricIdErrors: EvalRunConfigError[] = [];
  const metricValueErrors: EvalRunConfigError[] = [];
  const pairErrors: EvalRunConfigError[] = [];
  const unpairable = new Set<string>();

  for (const [side, r] of sides) if (isBlank(r.id)) idErrors.push({ type: "invalid-run-id", side });
  if (baseline !== null && !isBlank(run.id) && !isBlank(baseline.id) && run.id === baseline.id) {
    idErrors.push({ type: "same-run-id", runId: run.id });
  }
  for (const [side, r] of sides) if (isBlank(r.label)) idErrors.push({ type: "invalid-run-label", side });
  for (const [side, r] of sides) {
    if (r.datasetId !== undefined && isBlank(r.datasetId)) idErrors.push({ type: "invalid-dataset-id", side });
  }
  for (const [side, r] of sides) validateCounts(r.counts, side, erroredCases, countErrors);
  const runList = asList(run.metrics);
  const baselineList = baseline === null ? [] : asList(baseline.metrics);
  validateMetrics(runList, "run", metricIdErrors, metricValueErrors, unpairable);
  if (baseline !== null) validateMetrics(baselineList, "baseline", metricIdErrors, metricValueErrors, unpairable);

  const toleranceErrors: EvalRunConfigError[] =
    passRateTolerance !== undefined &&
    validateScoreDelta({
      label: "Pass rate",
      value: null,
      baseline: null,
      kind: "share",
      direction: "higher-is-better",
      tolerance: passRateTolerance,
    }).some((e) => e.type === "invalid-tolerance")
      ? [{ type: "invalid-pass-rate-tolerance" }]
      : [];

  // A dataset id that is given but blank is already an error, so it counts as not given here.
  const runDataset = typeof run.datasetId === "string" && !isBlank(run.datasetId) ? run.datasetId : undefined;
  const baselineDataset =
    baseline !== null && typeof baseline.datasetId === "string" && !isBlank(baseline.datasetId) ? baseline.datasetId : undefined;
  let dataset: EvalRunDatasetMatch;
  if (baseline === null) dataset = { status: "no-baseline" };
  else if (runDataset !== undefined && baselineDataset !== undefined) {
    dataset =
      runDataset === baselineDataset
        ? { status: "same", datasetId: runDataset }
        : { status: "different", run: runDataset, baseline: baselineDataset };
  } else dataset = { status: "not-confirmed" };

  // Both sides need a metrics list to pair. Ids that are blank or repeated are skipped, so one bad metric
  // doesn't hide a problem in another.
  const canPair = baseline !== null && runList !== null && baselineList !== null;
  const baselineIndex = canPair ? indexMetrics(baselineList) : new Map<string, EvalRunMetric>();
  const reasonsFor = (metric: EvalRunMetric, other: EvalRunMetric): MetricNotComparedReason[] => {
    const reasons: MetricNotComparedReason[] = [];
    if (metric.kind === "number" && other.kind === "number" && metric.unit !== other.unit) {
      reasons.push({ type: "different-units", run: metric.unit, baseline: other.unit });
    }
    if (metric.methodId !== other.methodId) reasons.push({ type: "different-methods" });
    return reasons;
  };
  if (canPair) {
    const pairs: Array<readonly [EvalRunMetric, EvalRunMetric]> = [];
    for (const metric of runList) {
      if (isBlank(metric?.id) || unpairable.has(metric.id)) continue;
      const other = baselineIndex.get(metric.id);
      if (other === undefined) continue;
      let mismatch = false;
      if (other.kind !== metric.kind) {
        pairErrors.push({ type: "metric-mismatch", metricId: metric.id, field: "kind" });
        mismatch = true;
      }
      if (other.direction !== metric.direction) {
        pairErrors.push({ type: "metric-mismatch", metricId: metric.id, field: "direction" });
        mismatch = true;
      }
      if (!mismatch) pairs.push([metric, other]);
    }
    // Only pairs that end up compared can overflow: a different dataset, unit or method is never subtracted.
    if (dataset.status !== "different") {
      for (const [metric, other] of pairs) {
        if (metric.value === null || other.value === null || reasonsFor(metric, other).length > 0) continue;
        const result = getScoreDelta({
          label: "metric",
          value: metric.value,
          baseline: other.value,
          kind: metric.kind,
          direction: "neutral",
        });
        if (result.status === "invalid" && result.errors.some((e) => e.type === "change-out-of-range")) {
          pairErrors.push({ type: "metric-change-out-of-range", metricId: metric.id });
        }
      }
    }
  }

  const errors = [
    ...policyErrors,
    ...idErrors,
    ...countErrors,
    ...metricIdErrors,
    ...metricValueErrors,
    ...pairErrors,
    ...toleranceErrors,
  ];
  if (errors.length > 0 || runList === null) return { status: "invalid", errors };

  const runTotals = run.counts === null ? null : toTotals(run.counts, erroredCases);
  const baselineTotals = baseline === null || baseline.counts === null ? null : toTotals(baseline.counts, erroredCases);

  const paired: PairedMetric[] = runList.map((metric): PairedMetric => {
    if (baseline === null) return { status: "no-baseline", metric };
    if (dataset.status === "different") {
      return { status: "not-compared", metric, reasons: [{ type: "different-datasets" }] };
    }
    const other = baselineIndex.get(metric.id);
    if (other === undefined) return { status: "no-baseline", metric };
    const reasons = reasonsFor(metric, other);
    if (reasons.length > 0) return { status: "not-compared", metric, reasons };
    return { status: "compare", metric, baselineValue: other.value };
  });

  const runIds = new Set(runList.map((m) => m.id));
  const onlyInBaseline = baselineList === null ? [] : baselineList.filter((m) => !runIds.has(m.id));

  const differentCases =
    runTotals !== null && baselineTotals !== null && runTotals.cases !== baselineTotals.cases
      ? { run: runTotals.cases, baseline: baselineTotals.cases }
      : null;

  return {
    status: "ready",
    run: runTotals,
    baseline: baselineTotals,
    hasBaseline: baseline !== null,
    dataset,
    paired,
    onlyInBaseline,
    differentCases,
  };
}

export function describeEvalRunError(
  error: EvalRunConfigError,
  labels: { run: string; baseline: string },
  /** Names a metric by side and id. Falls back to the id when it returns nothing usable. */
  metricLabel?: (side: "run" | "baseline", metricId: string) => string | undefined,
): string {
  const name = (side: Side): string => (side === "run" ? labels.run : labels.baseline);
  const metric = (side: Side, id: string): string => {
    const found = metricLabel?.(side, id);
    return isBlank(found) ? id : (found as string);
  };
  switch (error.type) {
    case "invalid-errored-case-policy":
      return 'Errored cases have to be set to "count-as-failed" or "exclude".';
    case "invalid-run-label":
      return error.side === "run" ? "The run needs a label." : "The baseline needs a label.";
    case "invalid-counts":
      return `The case counts in ${name(error.side)} have to be an object or null.`;
    case "invalid-run-id":
      return `The id of ${name(error.side)} can't be empty.`;
    case "same-run-id":
      return `${labels.run} and ${labels.baseline} have the same id, so they can't be told apart.`;
    case "invalid-dataset-id":
      return `The dataset id of ${name(error.side)} can't be empty.`;
    case "invalid-count":
      return `The ${error.field} count in ${name(error.side)} has to be a whole number of 0 or more.`;
    case "unsafe-count-total":
      return `The case counts in ${name(error.side)} add up to more than can be counted exactly.`;
    case "invalid-metrics":
      return `The metrics in ${name(error.side)} have to be a list.`;
    case "invalid-metric-id":
      return `Metric ${error.index + 1} in ${name(error.side)} has no id.`;
    case "duplicate-metric-id":
      return `${name(error.side)} has more than one metric with the id ${error.metricId}.`;
    case "invalid-metric-unit":
      return `The unit of ${metric(error.side, error.metricId)} in ${name(error.side)} can't be empty.`;
    case "invalid-metric-method":
      return `The method id of ${metric(error.side, error.metricId)} in ${name(error.side)} can't be empty.`;
    case "invalid-metric-format":
      return `${metric(error.side, error.metricId)} in ${name(error.side)} needs a format function.`;
    case "metric-mismatch":
      return `${metric("run", error.metricId)} has a different ${error.field} in ${labels.run} and ${labels.baseline}.`;
    case "invalid-metric": {
      const label = metricLabel?.(error.side, error.metricId);
      const text =
        error.error.type === "empty-label"
          ? `The metric ${error.metricId} has no name.`
          : describeScoreDeltaError(error.error, isBlank(label) ? error.metricId : (label as string));
      return `In ${name(error.side)}: ${text}`;
    }
    case "metric-change-out-of-range":
      return `The change in ${metric("run", error.metricId)} between ${labels.run} and ${labels.baseline} is too large to show.`;
    case "invalid-pass-rate-tolerance":
      return "The pass rate tolerance has to be a finite number of 0 or more.";
  }
}
