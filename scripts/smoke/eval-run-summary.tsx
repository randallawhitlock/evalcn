"use client";

/**
 * Smoke-test usage of Eval Run Summary, copied into a fresh Next.js app by
 * scripts/smoke-install.sh after `shadcn add`.
 *
 * The component import names the registry source so that this file also
 * typechecks in this repository. When the smoke script copies the file, it
 * points that import at the installed copy under the consumer's components
 * alias.
 */

import { EvalRunSummary, type EvalRun } from "@/registry/evalcn/ui/eval-run-summary";

// Synthetic data written for this smoke test. Not a real evaluation.
const run: EvalRun = {
  id: "run-2",
  label: "Run 2",
  datasetId: "smoke-set",
  counts: { passed: 82, failed: 10, errored: 3, skipped: 5 },
  metrics: [
    { id: "accuracy", label: "Accuracy", kind: "share", value: 0.82, direction: "higher-is-better" },
    {
      id: "latency",
      label: "Latency",
      kind: "number",
      value: 640,
      unit: "ms",
      direction: "lower-is-better",
      format: (value) => `${value} ms`,
    },
  ],
};

const baseline: EvalRun = {
  id: "run-1",
  label: "Run 1",
  datasetId: "smoke-set",
  counts: { passed: 78, failed: 14, errored: 3, skipped: 5 },
  metrics: [
    { id: "accuracy", label: "Accuracy", kind: "share", value: 0.78, direction: "higher-is-better" },
    {
      id: "latency",
      label: "Latency",
      kind: "number",
      value: 720,
      unit: "ms",
      direction: "lower-is-better",
      format: (value) => `${value} ms`,
    },
  ],
};

export default function EvalRunSummarySmoke() {
  return <EvalRunSummary label="Eval Run Summary smoke" run={run} baseline={baseline} erroredCases="count-as-failed" />;
}
