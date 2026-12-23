"use client";

import type { ReactNode } from "react";

import { EvalRunSummary, type EvalRun, type EvalRunMetric } from "@/registry/evalcn/ui/eval-run-summary";
import { evalBaselineFixture, evalRunFixture } from "@/fixtures/eval-runs";

function Narrow({ children }: { children: ReactNode }) {
  return (
    <div data-testid="narrow-container" style={{ width: "320px", maxWidth: "100%" }}>
      {children}
    </div>
  );
}

function metric(run: EvalRun, id: string): EvalRunMetric {
  const found = run.metrics.find((m) => m.id === id);
  if (!found) throw new Error(`No metric "${id}" in the Eval Run Summary fixtures`);
  return found;
}

const accuracy = (run: EvalRun) => metric(run, "accuracy");

export function EvalRunNoBaselineState() {
  return <EvalRunSummary label="Run summary, no baseline" run={evalRunFixture} erroredCases="count-as-failed" />;
}

export function EvalRunDifferentCasesState() {
  // 900 of 1,000 against 1,800 of 2,000: the same pass rate over different case counts.
  const run: EvalRun = { ...evalRunFixture, counts: { passed: 900, failed: 100, errored: 0, skipped: 0 }, metrics: [] };
  const baseline: EvalRun = {
    ...evalBaselineFixture,
    counts: { passed: 1800, failed: 200, errored: 0, skipped: 0 },
    metrics: [],
  };
  return <EvalRunSummary label="Run summary, different cases" run={run} baseline={baseline} erroredCases="count-as-failed" />;
}

export function EvalRunErroredExcludedState() {
  return (
    <EvalRunSummary
      label="Run summary, errored cases left out"
      run={{ ...evalRunFixture, metrics: [accuracy(evalRunFixture)] }}
      baseline={{ ...evalBaselineFixture, metrics: [accuracy(evalBaselineFixture)] }}
      erroredCases="exclude"
    />
  );
}

export function EvalRunNoCountsState() {
  return (
    <EvalRunSummary
      label="Run summary, no case counts"
      run={{ ...evalRunFixture, counts: null, metrics: [accuracy(evalRunFixture)] }}
      baseline={{ ...evalBaselineFixture, metrics: [accuracy(evalBaselineFixture)] }}
      erroredCases="count-as-failed"
    />
  );
}

export function EvalRunMissingMetricState() {
  // The run has Cost and the baseline doesn't. The baseline has Toxicity flags and the run doesn't.
  return (
    <EvalRunSummary
      label="Run summary, metrics on one side only"
      run={{ ...evalRunFixture, metrics: [accuracy(evalRunFixture), metric(evalRunFixture, "cost")] }}
      baseline={{ ...evalBaselineFixture, metrics: [accuracy(evalBaselineFixture), metric(evalBaselineFixture, "toxicity")] }}
      erroredCases="count-as-failed"
    />
  );
}

export function EvalRunMismatchState() {
  // Accuracy is a share in the run and a number in the baseline: a contradiction in your own definition.
  const asNumber: EvalRunMetric = {
    id: "accuracy",
    label: "Accuracy",
    kind: "number",
    value: 79,
    unit: "points",
    direction: "higher-is-better",
    format: (value) => `${value} points`,
  };
  return (
    <EvalRunSummary
      label="Run summary, kind mismatch"
      run={{ ...evalRunFixture, metrics: [accuracy(evalRunFixture)] }}
      baseline={{ ...evalBaselineFixture, metrics: [asNumber] }}
      erroredCases="count-as-failed"
    />
  );
}

export function EvalRunUnitMismatchState() {
  const run: EvalRunMetric = {
    id: "latency",
    label: "Latency",
    kind: "number",
    value: 120,
    unit: "ms",
    direction: "lower-is-better",
    format: (value) => `${value} ms`,
  };
  const baseline: EvalRunMetric = {
    id: "latency",
    label: "Latency",
    kind: "number",
    value: 0.1,
    unit: "s",
    direction: "lower-is-better",
    format: (value) => `${value} s`,
  };
  return (
    <EvalRunSummary
      label="Run summary, different units"
      run={{ ...evalRunFixture, metrics: [run] }}
      baseline={{ ...evalBaselineFixture, metrics: [baseline] }}
      erroredCases="count-as-failed"
    />
  );
}

export function EvalRunDifferentDatasetsState() {
  return (
    <EvalRunSummary
      label="Run summary, different datasets"
      run={{ ...evalRunFixture, metrics: [accuracy(evalRunFixture), metric(evalRunFixture, "duration")] }}
      baseline={{
        ...evalBaselineFixture,
        datasetId: "synthetic-support-tickets-v3",
        metrics: [accuracy(evalBaselineFixture), metric(evalBaselineFixture, "duration")],
      }}
      erroredCases="count-as-failed"
    />
  );
}

export function EvalRunEmptyState() {
  return (
    <EvalRunSummary
      label="Run summary, no cases ran"
      run={{ ...evalRunFixture, counts: { passed: 0, failed: 0, errored: 0, skipped: 0 }, metrics: [] }}
      erroredCases="exclude"
    />
  );
}

export function EvalRunNarrowState() {
  return (
    <Narrow>
      <EvalRunSummary
        label="Run summary, narrow"
        run={{ ...evalRunFixture, metrics: [accuracy(evalRunFixture), metric(evalRunFixture, "first-token")] }}
        baseline={{ ...evalBaselineFixture, metrics: [accuracy(evalBaselineFixture), metric(evalBaselineFixture, "first-token")] }}
        erroredCases="count-as-failed"
      />
    </Narrow>
  );
}
