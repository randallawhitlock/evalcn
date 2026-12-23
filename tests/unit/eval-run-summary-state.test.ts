import { describe, expect, it } from "vitest";

import {
  buildEvalRunSummary,
  describeEvalRunError,
  getPassRate,
  type EvalRun,
  type EvalRunMetric,
} from "../../registry/evalcn/ui/eval-run-summary-state";

const COUNTS = { passed: 80, failed: 10, errored: 10, skipped: 5 };

function runWith(overrides: Partial<EvalRun> = {}): EvalRun {
  return { id: "run-42", label: "Run 42", counts: { ...COUNTS }, metrics: [], ...overrides };
}
function baseWith(overrides: Partial<EvalRun> = {}): EvalRun {
  return runWith({ id: "run-41", label: "Run 41", ...overrides });
}
const share = (id: string, value: number | null, extra: Partial<EvalRunMetric> = {}): EvalRunMetric =>
  ({ id, label: id, kind: "share", value, direction: "higher-is-better", ...extra }) as EvalRunMetric;
const num = (id: string, value: number | null, unit = "ms", extra: Partial<EvalRunMetric> = {}): EvalRunMetric =>
  ({ id, label: id, kind: "number", value, unit, format: (n: number) => `${n} ${unit}`, direction: "lower-is-better", ...extra }) as EvalRunMetric;

const labels = { run: "Run 42", baseline: "Run 41" };
const build = (run: EvalRun, baseline?: EvalRun | null, extra: { passRateTolerance?: number } = {}) =>
  buildEvalRunSummary({ run, baseline, erroredCases: "exclude", ...extra });
const errorsOf = (m: ReturnType<typeof build>) => (m.status === "invalid" ? m.errors : []);
function ready(m: ReturnType<typeof build>) {
  if (m.status !== "ready") throw new Error(`expected ready, got ${JSON.stringify(m)}`);
  return m;
}

describe("getPassRate", () => {
  it("computes the pass rate with errored cases counted as failed or excluded, never counting skipped", () => {
    const counts = { passed: 80, failed: 10, errored: 10, skipped: 5 };
    expect(getPassRate(counts, "count-as-failed")).toBe(0.8);
    expect(getPassRate(counts, "exclude")).toBeCloseTo(80 / 90, 12);
  });
  it("gives no pass rate when nothing was graded", () => {
    expect(getPassRate({ passed: 0, failed: 0, errored: 7, skipped: 0 }, "exclude")).toBeNull();
    const m = ready(buildEvalRunSummary({ run: runWith({ counts: { passed: 0, failed: 0, errored: 7, skipped: 0 } }), erroredCases: "exclude" }));
    expect(m.run).toEqual({ cases: 7, graded: 0, passRate: null });
  });
});

describe("buildEvalRunSummary", () => {
  it("rejects fractional and negative counts by field, without rounding", () => {
    const m = build(runWith({ counts: { passed: 3.5, failed: -1, errored: 0, skipped: 0 } }));
    expect(errorsOf(m)).toEqual([
      { type: "invalid-count", side: "run", field: "passed" },
      { type: "invalid-count", side: "run", field: "failed" },
    ]);
    expect(describeEvalRunError({ type: "invalid-count", side: "run", field: "failed" }, labels)).toBe(
      "The failed count in Run 42 has to be a whole number of 0 or more.",
    );
  });

  it("rejects case counts whose total isn't a safe integer", () => {
    const run = runWith({ counts: { passed: Number.MAX_SAFE_INTEGER, failed: 2, errored: 0, skipped: 0 } });
    expect(buildEvalRunSummary({ run, erroredCases: "exclude" })).toEqual({
      status: "invalid",
      errors: [{ type: "unsafe-count-total", side: "run" }],
    });
    expect(describeEvalRunError({ type: "unsafe-count-total", side: "run" }, labels)).toBe(
      "The case counts in Run 42 add up to more than can be counted exactly.",
    );
  });

  it("pairs metrics by id in run order and lists baseline-only metrics", () => {
    const m = ready(
      build(
        runWith({ metrics: [share("b", 0.5), share("a", 0.6), share("c", 0.1)] }),
        baseWith({ metrics: [share("a", 0.4), share("z", 0.9), share("c", null)] }),
      ),
    );
    expect(m.paired.map((p) => [p.metric.id, p.status])).toEqual([
      ["b", "no-baseline"],
      ["a", "compare"],
      ["c", "compare"],
    ]);
    const a = m.paired[1];
    expect(a.status === "compare" && a.baselineValue).toBe(0.4);
    const c = m.paired[2];
    expect(c.status === "compare" && c.baselineValue).toBeNull();
    expect(m.onlyInBaseline.map((x) => x.id)).toEqual(["z"]);
  });

  it("rejects a metric whose kind or direction differs from its baseline counterpart", () => {
    const kind = build(
      runWith({ metrics: [share("m", 0.5)] }),
      baseWith({ metrics: [num("m", 5, "ms", { direction: "higher-is-better" })] }),
    );
    expect(errorsOf(kind)).toEqual([{ type: "metric-mismatch", metricId: "m", field: "kind" }]);
    const dir = build(
      runWith({ metrics: [share("m", 0.5)] }),
      baseWith({ metrics: [share("m", 0.5, { direction: "lower-is-better" })] }),
    );
    expect(errorsOf(dir)).toEqual([{ type: "metric-mismatch", metricId: "m", field: "direction" }]);
  });

  it("shows but doesn't compare a metric measured in different units", () => {
    const m = ready(build(runWith({ metrics: [num("latency", 120, "ms")] }), baseWith({ metrics: [num("latency", 0.1, "s")] })));
    expect(m.paired[0]).toMatchObject({
      status: "not-compared",
      reasons: [{ type: "different-units", run: "ms", baseline: "s" }],
    });
  });

  it("compares units exactly as given", () => {
    const m = ready(build(runWith({ metrics: [num("l", 1, "ms")] }), baseWith({ metrics: [num("l", 1, "MS")] })));
    expect(m.paired[0].status).toBe("not-compared");
  });

  it("doesn't compare a metric whose methodId differs or is given on one side only", () => {
    const h3 = { methodId: "rubric:helpfulness@3" };
    const h2 = { methodId: "rubric:helpfulness@2" };
    const status = (a: Partial<EvalRunMetric>, b: Partial<EvalRunMetric>) => {
      const m = ready(build(runWith({ metrics: [share("h", 0.5, a)] }), baseWith({ metrics: [share("h", 0.5, b)] })));
      return m.paired[0];
    };
    expect(status(h3, h2)).toMatchObject({ status: "not-compared", reasons: [{ type: "different-methods" }] });
    expect(status(h3, {})).toMatchObject({ status: "not-compared", reasons: [{ type: "different-methods" }] });
    expect(status({}, h3).status).toBe("not-compared");
    expect(status({}, {}).status).toBe("compare");
    expect(status(h3, h3).status).toBe("compare");
  });

  it("puts the unit reason before the method reason", () => {
    const m = ready(
      build(
        runWith({ metrics: [num("l", 1, "ms", { methodId: "a" })] }),
        baseWith({ metrics: [num("l", 1, "s", { methodId: "b" })] }),
      ),
    );
    expect(m.paired[0]).toMatchObject({
      reasons: [{ type: "different-units", run: "ms", baseline: "s" }, { type: "different-methods" }],
    });
  });

  it("reports the dataset match in three states, and compares nothing across different datasets", () => {
    const metrics = [share("a", 0.5), share("only-run", 0.2)];
    const base = [share("a", 0.4)];
    const same = ready(build(runWith({ datasetId: "tickets-v2", metrics }), baseWith({ datasetId: "tickets-v2", metrics: base })));
    expect(same.dataset).toEqual({ status: "same", datasetId: "tickets-v2" });
    expect(same.paired.map((p) => p.status)).toEqual(["compare", "no-baseline"]);

    const diff = ready(build(runWith({ datasetId: "tickets-v2", metrics }), baseWith({ datasetId: "tickets-v3", metrics: base })));
    expect(diff.dataset).toEqual({ status: "different", run: "tickets-v2", baseline: "tickets-v3" });
    for (const p of diff.paired) {
      expect(p).toMatchObject({ status: "not-compared", reasons: [{ type: "different-datasets" }] });
    }

    for (const [r, b] of [
      ["tickets-v2", undefined],
      [undefined, "tickets-v2"],
      [undefined, undefined],
    ] as const) {
      const m = ready(build(runWith({ datasetId: r, metrics }), baseWith({ datasetId: b, metrics: base })));
      expect(m.dataset).toEqual({ status: "not-confirmed" });
      expect(m.paired[0].status).toBe("compare");
    }
    expect(ready(build(runWith())).dataset).toEqual({ status: "no-baseline" });
  });

  it("keeps the differing-cases note independent of the dataset match", () => {
    const m = ready(
      build(
        runWith({ datasetId: "a", counts: { passed: 100, failed: 40, errored: 20, skipped: 20 } }),
        baseWith({ datasetId: "b", counts: { passed: 100, failed: 60, errored: 20, skipped: 20 } }),
      ),
    );
    expect(m.differentCases).toEqual({ run: 180, baseline: 200 });
  });

  it("reports different case totals only when both are known and differ", () => {
    expect(ready(build(runWith(), baseWith())).differentCases).toBeNull();
    expect(ready(build(runWith(), baseWith({ counts: null }))).differentCases).toBeNull();
    expect(ready(build(runWith({ counts: null }), baseWith())).differentCases).toBeNull();
    expect(ready(build(runWith())).differentCases).toBeNull();
    expect(ready(build(runWith(), baseWith({ counts: { ...COUNTS, passed: 81 } }))).differentCases).toEqual({ run: 105, baseline: 106 });
  });

  it("rejects blank units, method ids and dataset ids", () => {
    const m = build(
      runWith({ datasetId: "  ", metrics: [num("l", 1, " "), share("h", 0.5, { methodId: "" })] }),
    );
    expect(errorsOf(m)).toEqual([
      { type: "invalid-dataset-id", side: "run" },
      { type: "invalid-metric-unit", side: "run", metricId: "l" },
      { type: "invalid-metric-method", side: "run", metricId: "h" },
    ]);
    expect(describeEvalRunError({ type: "invalid-metric-unit", side: "run", metricId: "Latency" }, labels)).toBe(
      "The unit of Latency in Run 42 can't be empty.",
    );
    expect(describeEvalRunError({ type: "invalid-metric-method", side: "run", metricId: "Helpfulness" }, labels)).toBe(
      "The method id of Helpfulness in Run 42 can't be empty.",
    );
    expect(describeEvalRunError({ type: "invalid-dataset-id", side: "run" }, labels)).toBe(
      "The dataset id of Run 42 can't be empty.",
    );
  });

  it("rejects a compared pair whose change isn't finite", () => {
    const m = build(
      runWith({ metrics: [num("requests", Number.MAX_VALUE, "n")] }),
      baseWith({ metrics: [num("requests", -Number.MAX_VALUE, "n")] }),
    );
    expect(errorsOf(m)).toContainEqual({ type: "metric-change-out-of-range", metricId: "requests" });
    expect(describeEvalRunError({ type: "metric-change-out-of-range", metricId: "Requests" }, labels)).toBe(
      "The change in Requests between Run 42 and Run 41 is too large to show.",
    );
  });

  it("rejects invalid metric values through Score Delta's checks", () => {
    const m = build(runWith({ metrics: [share("s", 1.5)] }));
    expect(errorsOf(m)).toEqual([
      { type: "invalid-metric", side: "run", metricId: "s", error: { type: "share-out-of-range", field: "value" } },
    ]);
  });

  it("rejects a run and baseline that share an id, and duplicate metric ids per side", () => {
    expect(errorsOf(build(runWith(), baseWith({ id: "run-42" })))).toEqual([{ type: "same-run-id", runId: "run-42" }]);
    const dup = build(runWith({ metrics: [share("a", 0.1), share("a", 0.2)] }), baseWith({ metrics: [share("b", 0.1), share("b", 0.1), share("b", 0.1)] }));
    expect(errorsOf(dup)).toEqual([
      { type: "duplicate-metric-id", side: "run", metricId: "a" },
      { type: "duplicate-metric-id", side: "baseline", metricId: "b" },
    ]);
  });

  it("pairs metric ids that name Object.prototype members by own keys only", () => {
    const proto = JSON.parse('{"id":"__proto__"}').id as string;
    const m = ready(
      build(
        runWith({ metrics: [share("constructor", 0.1), share("toString", 0.2), share(proto, 0.3), share("hasOwnProperty", 0.4)] }),
        baseWith({ metrics: [share("toString", 0.1)] }),
      ),
    );
    expect(m.paired.map((p) => p.status)).toEqual(["no-baseline", "compare", "no-baseline", "no-baseline"]);
    expect(m.onlyInBaseline).toEqual([]);
    const dup = build(runWith({ metrics: [share("constructor", 0.1), share("constructor", 0.2)] }));
    expect(errorsOf(dup)).toEqual([{ type: "duplicate-metric-id", side: "run", metricId: "constructor" }]);
    const dupProto = build(runWith({ metrics: [share(proto, 0.1), share(proto, 0.2)] }));
    expect(errorsOf(dupProto)).toEqual([{ type: "duplicate-metric-id", side: "run", metricId: "__proto__" }]);
  });

  it("rejects non-string ids and units from untyped callers instead of throwing", () => {
    const cast = <T,>(v: unknown) => v as T;
    expect(errorsOf(build(runWith({ id: cast<string>(null) })))).toEqual([{ type: "invalid-run-id", side: "run" }]);
    expect(errorsOf(build(runWith({ metrics: [share(cast<string>(5), 0.5)] })))).toEqual([
      { type: "invalid-metric-id", side: "run", index: 0 },
    ]);
    const noUnit = num("l", 1);
    expect(errorsOf(build(runWith({ metrics: [{ ...noUnit, unit: cast<string>(undefined) } as EvalRunMetric] })))).toEqual([
      { type: "invalid-metric-unit", side: "run", metricId: "l" },
    ]);
    expect(errorsOf(build(runWith({ metrics: [share("h", 0.5, { methodId: cast<string>(null) })] })))).toEqual([
      { type: "invalid-metric-method", side: "run", metricId: "h" },
    ]);
    expect(errorsOf(build(runWith({ datasetId: cast<string>(null) })))).toEqual([{ type: "invalid-dataset-id", side: "run" }]);
  });

  it("treats a null and a missing baseline the same", () => {
    const run = runWith({ metrics: [share("a", 0.5)] });
    const a = build(run, null);
    const b = build(run, undefined);
    expect(a).toEqual(b);
    const m = ready(a);
    expect(m.hasBaseline).toBe(false);
    expect(m.baseline).toBeNull();
    expect(m.paired[0].status).toBe("no-baseline");
  });

  it("rejects a bad pass rate tolerance", () => {
    expect(errorsOf(build(runWith(), null, { passRateTolerance: -1 }))).toEqual([{ type: "invalid-pass-rate-tolerance" }]);
    expect(errorsOf(build(runWith(), null, { passRateTolerance: Number.NaN }))).toEqual([{ type: "invalid-pass-rate-tolerance" }]);
    expect(build(runWith(), null, { passRateTolerance: 0.01 }).status).toBe("ready");
  });

  it("reports every error in the stated order and doesn't mutate its input", () => {
    const run = runWith({ id: "", counts: { ...COUNTS, passed: -1 }, metrics: [share("a", 2)] });
    const snapshot = JSON.stringify(run);
    const m = build(run, null, { passRateTolerance: -1 });
    expect(errorsOf(m).map((e) => e.type)).toEqual([
      "invalid-run-id",
      "invalid-count",
      "invalid-metric",
      "invalid-pass-rate-tolerance",
    ]);
    expect(JSON.stringify(run)).toBe(snapshot);
  });

  it("describes every remaining error in words", () => {
    expect(describeEvalRunError({ type: "same-run-id", runId: "x" }, labels)).toMatch(/same id/);
    expect(describeEvalRunError({ type: "metric-mismatch", metricId: "m", field: "kind" }, labels)).toMatch(/different kind/);
    expect(describeEvalRunError({ type: "invalid-pass-rate-tolerance" }, labels)).toMatch(/tolerance/);
  });
});
