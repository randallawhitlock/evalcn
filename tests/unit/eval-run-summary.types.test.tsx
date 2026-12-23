import { describe, it } from "vitest";

import { EvalRunSummary, type EvalRun } from "../../registry/evalcn/ui/eval-run-summary";

const counts = { passed: 1, failed: 0, errored: 0, skipped: 0 };
const format = (n: number) => String(n);

// Compile-time contract only: `pnpm typecheck` checks it, nothing renders.
describe("EvalRunSummary prop contract", () => {
  it("accepts the valid combinations and rejects the invalid ones", () => {
    const never = () => {
      const run: EvalRun = {
        id: "r",
        label: "R",
        datasetId: "tickets-v2",
        counts,
        metrics: [
          { id: "h", label: "H", kind: "share", value: 0.5, direction: "higher-is-better", methodId: "rubric:h@3" },
          { id: "l", label: "L", kind: "number", value: 5, direction: "lower-is-better", unit: "ms", format },
        ],
      };
      const baseline: EvalRun = { ...run, id: "b", label: "B" };
      <EvalRunSummary label="S" run={run} baseline={baseline} erroredCases="exclude" passRateTolerance={0.01} />;
      <EvalRunSummary label="S" run={run} baseline={null} erroredCases="count-as-failed" />;

      // @ts-expect-error erroredCases is required
      <EvalRunSummary label="S" run={run} />;
      // @ts-expect-error erroredCases is one of two policies
      <EvalRunSummary label="S" run={run} erroredCases="ignore" />;
      // @ts-expect-error no mode: it is a display block
      <EvalRunSummary label="S" run={run} erroredCases="exclude" mode="form" />;

      const bad = (metric: EvalRun["metrics"][number]): EvalRun => ({ ...run, metrics: [metric] });
      // @ts-expect-error a number metric needs format
      bad({ id: "l", label: "L", kind: "number", value: 5, direction: "neutral", unit: "ms" });
      // @ts-expect-error a number metric has no precision
      bad({ id: "l", label: "L", kind: "number", value: 5, direction: "neutral", unit: "ms", format, precision: 1 });
      // @ts-expect-error a number metric needs a unit
      bad({ id: "l", label: "L", kind: "number", value: 5, direction: "neutral", format });
      // @ts-expect-error a share metric has no unit
      bad({ id: "h", label: "H", kind: "share", value: 0.5, direction: "neutral", unit: "ms" });
    };
    void never;
  });
});
