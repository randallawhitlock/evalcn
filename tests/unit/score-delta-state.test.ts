import { describe, expect, it } from "vitest";

import {
  describeScoreDeltaError,
  formatShare,
  getScoreDelta,
  validateScoreDelta,
  type ScoreDeltaInput,
} from "@/registry/evalcn/ui/score-delta-state";

const share = (over: Partial<ScoreDeltaInput> = {}): ScoreDeltaInput => ({
  label: "Accuracy",
  value: 0.8,
  baseline: 0.7,
  kind: "share",
  direction: "higher-is-better",
  ...over,
});
const num = (over: Partial<ScoreDeltaInput> = {}): ScoreDeltaInput => ({
  label: "Accuracy",
  value: 100,
  baseline: 100,
  kind: "number",
  direction: "higher-is-better",
  ...over,
});
const verdict = (input: ScoreDeltaInput) => {
  const r = getScoreDelta(input);
  if (r.status !== "compared") throw new Error(`expected compared, got ${r.status}`);
  return r.verdict;
};
const relative = (input: ScoreDeltaInput) => {
  const r = getScoreDelta(input);
  if (r.status !== "compared") throw new Error(`expected compared, got ${r.status}`);
  return r.relative;
};
const belowPrecision = (input: ScoreDeltaInput) => {
  const r = getScoreDelta(input);
  if (r.status !== "compared") throw new Error(`expected compared, got ${r.status}`);
  return r.belowPrecision;
};

describe("getScoreDelta", () => {
  it("reports no value before no baseline", () => {
    expect(getScoreDelta(share({ value: null, baseline: null }))).toEqual({ status: "no-value" });
    expect(getScoreDelta(share({ value: 0.8, baseline: null }))).toEqual({ status: "no-baseline", value: 0.8 });
  });
  it("calls a rise better when higher is better and worse when lower is better", () => {
    expect(verdict(share({ value: 0.82, baseline: 0.788 }))).toBe("better");
    expect(verdict(num({ value: 120, baseline: 100, direction: "lower-is-better" }))).toBe("worse");
  });
  it("calls a fall better when lower is better", () => {
    expect(verdict(num({ value: 80, baseline: 100, direction: "lower-is-better" }))).toBe("better");
    expect(verdict(num({ value: 80, baseline: 100 }))).toBe("worse");
  });
  it("says higher or lower for a neutral metric", () => {
    expect(verdict(num({ value: 90, baseline: 100, direction: "neutral" }))).toBe("lower");
    expect(verdict(num({ value: 110, baseline: 100, direction: "neutral" }))).toBe("higher");
  });
  it("counts a change within tolerance as unchanged, inclusive", () => {
    expect(verdict(num({ value: 101, baseline: 100, tolerance: 1 }))).toBe("unchanged");
    expect(verdict(num({ value: 101.01, baseline: 100, tolerance: 1 }))).toBe("better");
  });
  it("treats a change exactly equal to the tolerance as unchanged, for every whole-percent pair", () => {
    for (let a = 0; a <= 100; a += 1) {
      for (let b = 0; b <= 100; b += 1) {
        const gap = Math.abs(a - b);
        const at = verdict(share({ value: a / 100, baseline: b / 100, tolerance: gap / 100 }));
        expect(at, `${a}% vs ${b}% at ${gap} points`).toBe("unchanged");
        if (gap >= 1) {
          const under = verdict(share({ value: a / 100, baseline: b / 100, tolerance: (gap - 1) / 100 }));
          expect(under, `${a}% vs ${b}% at ${gap - 1} points`).not.toBe("unchanged");
        }
      }
    }
    expect(verdict(share({ value: 0.8, baseline: 0.75, tolerance: 0.05 }))).toBe("unchanged");
  });
  it("keeps a huge tolerance from overflowing the slack", () => {
    const huge = Number.MAX_VALUE;
    expect(verdict(num({ value: huge, baseline: huge / 2, tolerance: huge / 4 }))).not.toBe("unchanged");
    expect(verdict(num({ value: huge, baseline: huge / 2, tolerance: huge }))).toBe("unchanged");
  });
  it("is exact with no tolerance, so float noise isn't unchanged", () => {
    const r = getScoreDelta(share({ value: 0.3, baseline: 0.1 + 0.2 }));
    expect(r).toMatchObject({ status: "compared" });
    expect(r.status === "compared" && r.delta).toBeLessThan(0);
  });
  it("flags a share change that rounds to zero points but isn't unchanged", () => {
    const r = getScoreDelta(share({ value: 0.3, baseline: 0.1 + 0.2 }));
    expect(r).toMatchObject({ status: "compared", belowPrecision: true });
    expect(r.status === "compared" && r.verdict).not.toBe("unchanged");
  });
  it("doesn't flag a tiny share change that is within tolerance", () => {
    expect(getScoreDelta(share({ value: 0.3, baseline: 0.1 + 0.2, tolerance: 0.001 })))
      .toMatchObject({ status: "compared", verdict: "unchanged", belowPrecision: false });
  });
  it("doesn't flag belowPrecision for an ordinary share change", () => {
    expect(belowPrecision(share({ value: 0.82, baseline: 0.788 }))).toBe(false);
  });
  it("doesn't flag belowPrecision for an unchanged delta", () => {
    expect(belowPrecision(share({ value: 0.5, baseline: 0.5 }))).toBe(false);
  });
  it("never flags belowPrecision for the number kind", () => {
    expect(belowPrecision(num({ value: 1e-9, baseline: 0 }))).toBe(false);
    expect(belowPrecision(num({ value: 120, baseline: 100 }))).toBe(false);
  });
  it("accepts shares of exactly 0 and 1", () => {
    expect(getScoreDelta(share({ value: 1, baseline: 0 })).status).toBe("compared");
  });
});

describe("relative change", () => {
  it("divides by |baseline|, so a negative baseline keeps the delta's sign", () => {
    expect(relative(num({ value: 120, baseline: 100 }))).toEqual({ status: "available", value: 0.2 });
    expect(relative(num({ value: -80, baseline: -100 }))).toEqual({ status: "available", value: 0.2 });
    expect(relative(num({ value: -120, baseline: -100 }))).toEqual({ status: "available", value: -0.2 });
  });
  it("is unavailable for a zero baseline, including -0", () => {
    expect(relative(num({ value: 5, baseline: 0 }))).toEqual({ status: "unavailable", reason: "zero-baseline" });
    expect(relative(num({ value: 5, baseline: -0 }))).toEqual({ status: "unavailable", reason: "zero-baseline" });
  });
  it("is unavailable when the ratio overflows over a tiny baseline", () => {
    expect(relative(num({ value: 1, baseline: Number.MIN_VALUE })))
      .toEqual({ status: "unavailable", reason: "out-of-range" });
  });
  it("is unavailable when the ratio is finite but its percentage isn't", () => {
    expect(relative(num({ value: Number.MAX_VALUE / 10, baseline: 1 })))
      .toEqual({ status: "unavailable", reason: "out-of-range" });
  });
  it("is unavailable when the percentage would print in exponent form", () => {
    expect(relative(num({ value: 1e20, baseline: 1 })))
      .toEqual({ status: "unavailable", reason: "out-of-range" });
  });
  it("doesn't apply to shares", () => {
    expect(relative(share({ value: 0.82, baseline: 0.788 }))).toEqual({ status: "not-applicable" });
  });
});

describe("validateScoreDelta", () => {
  it("rejects every invalid field, in field order", () => {
    expect(validateScoreDelta(share({ label: " ", value: NaN, baseline: 1.2, tolerance: -1, precision: 1.5 }))).toEqual([
      { type: "empty-label" },
      { type: "non-finite", field: "value" },
      { type: "share-out-of-range", field: "baseline" },
      { type: "invalid-tolerance" },
      { type: "invalid-precision" },
    ]);
  });
  it("rejects an untyped undefined value or baseline instead of treating it as missing", () => {
    const missing = undefined as unknown as number;
    const cases: Array<[Partial<ScoreDeltaInput>, "value" | "baseline"]> = [
      [{ value: missing, baseline: 0.7 }, "value"],
      [{ value: 0.8, baseline: missing }, "baseline"],
      [{ value: null, baseline: missing }, "baseline"],
    ];
    for (const [over, field] of cases) {
      expect(validateScoreDelta(share(over))).toEqual([{ type: "non-finite", field }]);
      expect(getScoreDelta(share(over))).toEqual({
        status: "invalid",
        errors: [{ type: "non-finite", field }],
      });
    }
  });
  it("ignores precision for numbers", () => {
    expect(validateScoreDelta(num({ value: 1, baseline: 1, precision: 9 }))).toEqual([]);
  });
  it("treats a non-string label as empty instead of throwing", () => {
    for (const label of [undefined, null, 5]) {
      expect(validateScoreDelta(share({ label: label as unknown as string, value: 0.8, baseline: 0.7 })))
        .toEqual([{ type: "empty-label" }]);
    }
  });
  it("rejects a change too large to represent", () => {
    expect(getScoreDelta(num({ value: Number.MAX_VALUE, baseline: -Number.MAX_VALUE })))
      .toEqual({ status: "invalid", errors: [{ type: "change-out-of-range" }] });
  });
  it("checks the change only when both numbers are finite", () => {
    expect(validateScoreDelta(num({ value: Infinity, baseline: -Number.MAX_VALUE })))
      .toEqual([{ type: "non-finite", field: "value" }]);
  });
  it("rejects +Infinity and -Infinity as non-finite for numbers", () => {
    expect(validateScoreDelta(num({ value: Infinity, baseline: 1 }))).toEqual([{ type: "non-finite", field: "value" }]);
    expect(validateScoreDelta(num({ value: 1, baseline: -Infinity }))).toEqual([{ type: "non-finite", field: "baseline" }]);
  });
  it("rejects an invalid tolerance and precision values", () => {
    expect(validateScoreDelta(num({ tolerance: NaN }))).toEqual([{ type: "invalid-tolerance" }]);
    expect(validateScoreDelta(num({ tolerance: Infinity }))).toEqual([{ type: "invalid-tolerance" }]);
    expect(validateScoreDelta(share({ precision: 5 }))).toEqual([{ type: "invalid-precision" }]);
    expect(validateScoreDelta(share({ precision: -1 }))).toEqual([{ type: "invalid-precision" }]);
  });
  it("rejects an unknown kind or direction from an untyped caller", () => {
    expect(validateScoreDelta(share({ direction: "higher_is_better" as unknown as ScoreDeltaInput["direction"] })))
      .toEqual([{ type: "invalid-direction" }]);
    expect(getScoreDelta(share({ kind: "percent" as unknown as ScoreDeltaInput["kind"] })))
      .toEqual({ status: "invalid", errors: [{ type: "invalid-kind" }] });
  });
  it("returns invalid before any other status, even with null values", () => {
    expect(getScoreDelta(share({ label: "", value: null })))
      .toEqual({ status: "invalid", errors: [{ type: "empty-label" }] });
  });
});

it("describes errors in words", () => {
  expect(describeScoreDeltaError({ type: "share-out-of-range", field: "baseline" }, "Accuracy"))
    .toBe("The baseline for Accuracy is a share, so it has to be between 0 and 1.");
  expect(describeScoreDeltaError({ type: "change-out-of-range" }, "Requests"))
    .toBe("The change between the value and the baseline is too large to show.");
  expect(describeScoreDeltaError({ type: "empty-label" }, "")).toBe("The metric has no name.");
  expect(describeScoreDeltaError({ type: "non-finite", field: "value" }, "Accuracy"))
    .toBe("The value for Accuracy isn't a finite number.");
  expect(describeScoreDeltaError({ type: "invalid-tolerance" }, "Accuracy"))
    .toBe("The tolerance for Accuracy has to be a finite number of 0 or more.");
  expect(describeScoreDeltaError({ type: "invalid-precision" }, "Accuracy"))
    .toBe("The precision for Accuracy has to be a whole number from 0 to 4.");
  expect(describeScoreDeltaError({ type: "invalid-kind" }, "Accuracy"))
    .toBe('The kind for Accuracy has to be "share" or "number".');
  expect(describeScoreDeltaError({ type: "invalid-direction" }, "Accuracy"))
    .toBe('The direction for Accuracy has to be "higher-is-better", "lower-is-better" or "neutral".');
});

it("formats shares as a percent at the given precision", () => {
  expect(formatShare(0.82)).toBe("82.0%");
  expect(formatShare(0.82, 0)).toBe("82%");
  expect(formatShare(1, 2)).toBe("100.00%");
});
