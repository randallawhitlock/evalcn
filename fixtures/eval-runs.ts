import type { EvalRun } from "../registry/evalcn/ui/eval-run-summary";

/**
 * Synthetic runs for the Eval Run Summary demo and end-to-end harness.
 *
 * Every number below was invented for this file. None of it is a benchmark
 * result, and none of it describes a real model.
 */

export const evalRunMetadata = {
  source: "synthetic",
  note: "These numbers are invented for the demo. They are not benchmark results and say nothing about any real model.",
} as const;

const seconds = (value: number) => `${value.toFixed(1)} s`;
const dollars = (value: number) => `$${value.toFixed(2)}`;
const milliseconds = (value: number) => `${value} ms`;

export const evalRunFixture: EvalRun = {
  id: "run-2026-12-12",
  label: "Run 2026-12-12",
  datasetId: "synthetic-support-tickets-v2",
  counts: { passed: 1012, failed: 150, errored: 48, skipped: 30 },
  metrics: [
    { id: "accuracy", label: "Accuracy", kind: "share", value: 0.83, direction: "higher-is-better" },
    {
      id: "helpfulness",
      label: "Helpfulness",
      kind: "share",
      value: 0.74,
      direction: "higher-is-better",
      methodId: "rubric:helpfulness@3",
      tolerance: 0.01,
    },
    { id: "refusals", label: "Refusal rate", kind: "share", value: 0.06, direction: "lower-is-better" },
    {
      id: "duration",
      label: "Duration per case",
      kind: "number",
      value: 4.2,
      unit: "s",
      direction: "lower-is-better",
      format: seconds,
    },
    {
      id: "cost",
      label: "Cost per 1,000 cases",
      kind: "number",
      value: 12.4,
      unit: "USD",
      direction: "lower-is-better",
      format: dollars,
    },
    {
      id: "first-token",
      label: "Median time to first token across long multi-turn support conversations",
      kind: "number",
      value: 310,
      unit: "milliseconds-per-request",
      direction: "lower-is-better",
      format: milliseconds,
    },
  ],
};

export const evalBaselineFixture: EvalRun = {
  id: "run-2026-11-28",
  label: "Run 2026-11-28",
  datasetId: "synthetic-support-tickets-v2",
  counts: { passed: 940, failed: 180, errored: 50, skipped: 30 },
  metrics: [
    { id: "accuracy", label: "Accuracy", kind: "share", value: 0.79, direction: "higher-is-better" },
    {
      id: "helpfulness",
      label: "Helpfulness",
      kind: "share",
      value: 0.74,
      direction: "higher-is-better",
      methodId: "rubric:helpfulness@3",
      tolerance: 0.01,
    },
    { id: "refusals", label: "Refusal rate", kind: "share", value: 0.09, direction: "lower-is-better" },
    {
      id: "duration",
      label: "Duration per case",
      kind: "number",
      value: 5.1,
      unit: "s",
      direction: "lower-is-better",
      format: seconds,
    },
    {
      id: "cost",
      label: "Cost per 1,000 cases",
      kind: "number",
      value: 11.8,
      unit: "USD",
      direction: "lower-is-better",
      format: dollars,
    },
    {
      id: "first-token",
      label: "Median time to first token across long multi-turn support conversations",
      kind: "number",
      value: 290,
      unit: "milliseconds-per-request",
      direction: "lower-is-better",
      format: milliseconds,
    },
    { id: "toxicity", label: "Toxicity flags", kind: "share", value: 0.02, direction: "lower-is-better" },
  ],
};

/** The same run with nothing to compare against. */
export const evalRunNoBaselineFixture: EvalRun = evalRunFixture;
