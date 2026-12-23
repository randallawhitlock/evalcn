import { describe, expect, it } from "vitest";

import {
  DEFAULT_CONFIDENCE_SCALE,
  EMPTY_CONFIDENCE_VALUE,
  THREE_LEVEL_CONFIDENCE_SCALE,
  describeConfidenceIssue,
  getConfidenceRatingCompletion,
  getConfidenceRatingDecision,
  isReasonRequired,
  validateConfidenceRating,
  type ConfidenceConfigIssue,
  type ConfidenceLevel,
  type ConfidenceRatingInput,
} from "@/registry/evalcn/ui/confidence-rating-state";

const levels = (...values: string[]): ConfidenceLevel[] =>
  values.map((value) => ({ value, label: value.toUpperCase() }));

describe("scales", () => {
  it("ships a five-level and a three-level scale with exact labels", () => {
    expect(DEFAULT_CONFIDENCE_SCALE.map((l) => l.value)).toEqual([
      "not",
      "slight",
      "fair",
      "very",
      "certain",
    ]);
    expect(DEFAULT_CONFIDENCE_SCALE.map((l) => l.label)).toEqual([
      "Not confident",
      "Slightly confident",
      "Fairly confident",
      "Very confident",
      "Certain",
    ]);
    expect(THREE_LEVEL_CONFIDENCE_SCALE.map((l) => l.value)).toEqual(["low", "medium", "high"]);
    expect(THREE_LEVEL_CONFIDENCE_SCALE.map((l) => l.label)).toEqual(["Low", "Medium", "High"]);
    expect(EMPTY_CONFIDENCE_VALUE).toEqual({ level: null, reason: "" });
  });

  it("accepts both default scales", () => {
    expect(validateConfidenceRating({ value: EMPTY_CONFIDENCE_VALUE })).toEqual([]);
    expect(
      validateConfidenceRating({ scale: THREE_LEVEL_CONFIDENCE_SCALE, value: EMPTY_CONFIDENCE_VALUE }),
    ).toEqual([]);
  });
});

describe("validation", () => {
  it("rejects 1 or 8 levels, blank and duplicate values, blank labels and an unknown threshold", () => {
    const value = EMPTY_CONFIDENCE_VALUE;
    expect(validateConfidenceRating({ scale: levels("a"), value })).toEqual([{ type: "too-few-levels" }]);
    expect(validateConfidenceRating({ scale: [], value })).toEqual([{ type: "too-few-levels" }]);
    expect(
      validateConfidenceRating({ scale: levels("a", "b", "c", "d", "e", "f", "g", "h"), value }),
    ).toEqual([{ type: "too-many-levels" }]);
    expect(
      validateConfidenceRating({ scale: levels("a", "b", "c", "d", "e", "f", "g"), value }),
    ).toEqual([]);
    expect(
      validateConfidenceRating({ scale: [...levels("a", "b"), { value: "  ", label: "C" }], value }),
    ).toEqual([{ type: "empty-level-value", index: 2 }]);
    expect(
      validateConfidenceRating({ scale: [...levels("a", "b"), { value: "c", label: " " }], value }),
    ).toEqual([{ type: "empty-level-label", index: 2 }]);
    // One issue per distinct duplicated value, in order of first appearance.
    expect(
      validateConfidenceRating({ scale: levels("b", "a", "b", "a", "b", "c"), value }),
    ).toEqual([
      { type: "duplicate-level-value", value: "b" },
      { type: "duplicate-level-value", value: "a" },
    ]);
    expect(
      validateConfidenceRating({ value, reason: { requiredAtOrBelow: "sure" } }),
    ).toEqual([{ type: "unknown-reason-level", value: "sure" }]);
  });

  it("reports a blank value as empty only, never also as a duplicate", () => {
    const scale: ConfidenceLevel[] = [
      { value: "", label: "A" },
      { value: " ", label: "B" },
      { value: "c", label: "C" },
    ];
    expect(validateConfidenceRating({ scale, value: EMPTY_CONFIDENCE_VALUE })).toEqual([
      { type: "empty-level-value", index: 0 },
      { type: "empty-level-value", index: 1 },
    ]);
  });

  it("orders issues: scale, scale id, reason level, then level", () => {
    const issues = validateConfidenceRating({
      scale: levels("a"),
      scaleId: "",
      reason: { requiredAtOrBelow: "z" },
      value: { level: "q", reason: "" },
    });
    expect(issues.map((i) => i.type)).toEqual([
      "too-few-levels",
      "empty-scale-id",
      "unknown-reason-level",
      "unknown-level",
    ]);
  });

  it("rejects a level that isn't on the scale instead of treating it as unrated", () => {
    const input: ConfidenceRatingInput = { value: { level: "maybe", reason: "" } };
    expect(validateConfidenceRating(input)).toEqual([{ type: "unknown-level", value: "maybe" }]);
    expect(getConfidenceRatingCompletion(input)).toEqual({
      status: "invalid",
      issues: [{ type: "unknown-level", value: "maybe" }],
    });
    expect(getConfidenceRatingDecision(input)).toBeNull();
    expect(getConfidenceRatingDecision({ ...input, required: false })).toBeNull();
  });

  it("copies scaleId into every decision, and rejects a blank one", () => {
    expect(
      getConfidenceRatingDecision({ scaleId: "confidence-5@1", value: { level: "very", reason: "" } }),
    ).toEqual({ level: "very", position: 4, size: 5, scaleId: "confidence-5@1" });
    expect(
      getConfidenceRatingDecision({ scaleId: "confidence-5@1", required: false, value: EMPTY_CONFIDENCE_VALUE }),
    ).toEqual({ level: null, scaleId: "confidence-5@1" });
    expect(validateConfidenceRating({ scaleId: " ", value: EMPTY_CONFIDENCE_VALUE })).toEqual([
      { type: "empty-scale-id" },
    ]);
    expect(validateConfidenceRating({ scaleId: "", value: EMPTY_CONFIDENCE_VALUE })).toEqual([
      { type: "empty-scale-id" },
    ]);
  });

  it("writes issue copy in words", () => {
    const copy = (issue: ConfidenceConfigIssue) => describeConfidenceIssue(issue);
    expect(copy({ type: "too-few-levels" })).toBe("A confidence scale needs at least 2 levels.");
    expect(copy({ type: "too-many-levels" })).toBe("A confidence scale can have at most 7 levels.");
    expect(copy({ type: "empty-level-value", index: 0 })).toBe("Level 1 has no value.");
    expect(copy({ type: "duplicate-level-value", value: "a" })).toBe(
      'Two or more levels share the value "a".',
    );
    expect(copy({ type: "empty-level-label", index: 2 })).toBe("Level 3 has no label.");
    expect(copy({ type: "empty-scale-id" })).toBe("The scale id can't be empty.");
    expect(copy({ type: "unknown-reason-level", value: "x" })).toBe(
      'The reason rule names "x", which isn\'t a level on this scale.',
    );
    expect(copy({ type: "unknown-level", value: "x" })).toBe(
      'The rating "x" isn\'t a level on this scale.',
    );
  });
});

describe("own-key lookups", () => {
  const odd = levels("constructor", "toString", "__proto__", "hasOwnProperty");

  it("finds levels by own value only", () => {
    expect(
      getConfidenceRatingDecision({ scale: odd, value: { level: "toString", reason: "" } }),
    ).toEqual({ level: "toString", position: 2, size: 4 });
    expect(
      getConfidenceRatingDecision({ scale: odd, value: { level: "__proto__", reason: "" } }),
    ).toEqual({ level: "__proto__", position: 3, size: 4 });
    expect(
      isReasonRequired({
        scale: odd,
        reason: { requiredAtOrBelow: "toString" },
        value: { level: "constructor", reason: "" },
      }),
    ).toBe(true);
    expect(
      validateConfidenceRating({ value: { level: "constructor", reason: "" } }),
    ).toEqual([{ type: "unknown-level", value: "constructor" }]);
    expect(
      validateConfidenceRating({ value: EMPTY_CONFIDENCE_VALUE, reason: { requiredAtOrBelow: "toString" } }),
    ).toEqual([{ type: "unknown-reason-level", value: "toString" }]);
  });
});

describe("untyped callers", () => {
  const cast = (input: unknown) => input as ConfidenceRatingInput;

  it("treats non-string text from untyped callers as blank instead of throwing", () => {
    expect(
      validateConfidenceRating(
        cast({ scale: [{ value: null, label: "A" }, { value: "b", label: 5 }], value: EMPTY_CONFIDENCE_VALUE }),
      ),
    ).toEqual([
      { type: "empty-level-value", index: 0 },
      { type: "empty-level-label", index: 1 },
    ]);
    expect(validateConfidenceRating(cast({ scaleId: null, value: EMPTY_CONFIDENCE_VALUE }))).toEqual([
      { type: "empty-scale-id" },
    ]);
    expect(
      getConfidenceRatingCompletion({
        reason: "required",
        value: cast({ value: { level: "fair", reason: undefined } }).value,
      }),
    ).toEqual({ status: "incomplete", missing: ["reason"] });
  });

  it("reads a missing reason rule as optional and rejects other unknown rules", () => {
    expect(
      getConfidenceRatingCompletion(cast({ reason: undefined, value: { level: "fair", reason: "" } })),
    ).toEqual({ status: "complete" });
    expect(validateConfidenceRating(cast({ reason: "always", value: EMPTY_CONFIDENCE_VALUE }))).toEqual([
      { type: "unknown-reason-level", value: "always" },
    ]);
    expect(validateConfidenceRating(cast({ reason: null, value: EMPTY_CONFIDENCE_VALUE }))).toEqual([
      { type: "unknown-reason-level", value: "null" },
    ]);
    expect(validateConfidenceRating(cast({ reason: {}, value: EMPTY_CONFIDENCE_VALUE }))).toEqual([
      { type: "unknown-reason-level", value: "undefined" },
    ]);
    expect(
      validateConfidenceRating(cast({ reason: { requiredAtOrBelow: 3 }, value: EMPTY_CONFIDENCE_VALUE })),
    ).toEqual([{ type: "unknown-reason-level", value: "3" }]);
  });

  it("rejects a level that is neither null nor a string on the scale", () => {
    expect(validateConfidenceRating(cast({ value: { level: 3, reason: "" } }))).toEqual([
      { type: "unknown-level", value: "3" },
    ]);
    expect(validateConfidenceRating(cast({ value: { level: undefined, reason: "" } }))).toEqual([
      { type: "unknown-level", value: "undefined" },
    ]);
  });

  it("reports a non-object scale entry as an empty value and label at its index", () => {
    for (const entry of [null, "ab", 7, undefined]) {
      expect(
        validateConfidenceRating(
          cast({ scale: [{ value: "a", label: "A" }, entry, { value: "c", label: "C" }], value: EMPTY_CONFIDENCE_VALUE }),
        ),
      ).toEqual([
        { type: "empty-level-value", index: 1 },
        { type: "empty-level-label", index: 1 },
      ]);
    }
  });

  it("reports a scale that is not an array as too few levels, never the default scale", () => {
    for (const scale of [null, "ab", { length: 2 }, 5]) {
      const input = cast({ scale, value: EMPTY_CONFIDENCE_VALUE });
      expect(validateConfidenceRating(input)).toEqual([{ type: "too-few-levels" }]);
      expect(getConfidenceRatingCompletion(input).status).toBe("invalid");
      expect(getConfidenceRatingDecision(input)).toBeNull();
      expect(isReasonRequired(input)).toBe(false);
    }
  });

  it("reads a value that is null, undefined or not an object as an unknown level", () => {
    for (const value of [null, undefined, "x", 3]) {
      const input = cast({ reason: "required", value });
      expect(validateConfidenceRating(input)).toEqual([{ type: "unknown-level", value: "undefined" }]);
      expect(() => getConfidenceRatingCompletion(input)).not.toThrow();
      expect(getConfidenceRatingDecision(input)).toBeNull();
      expect(isReasonRequired(input)).toBe(false);
    }
  });

  it("never throws on a rule or level that can't be turned into a string", () => {
    const bare = Object.create(null) as unknown;
    expect(() =>
      validateConfidenceRating(cast({ value: { level: bare, reason: "" } })),
    ).not.toThrow();
    expect(() =>
      validateConfidenceRating(cast({ reason: { requiredAtOrBelow: bare }, value: EMPTY_CONFIDENCE_VALUE })),
    ).not.toThrow();
  });
});

describe("reason rules", () => {
  it("keeps a typed reason when the level rises above the threshold, and stops requiring it", () => {
    const input = {
      value: { level: "very", reason: " unsure about dates " },
      reason: { requiredAtOrBelow: "fair" },
    } as const;
    expect(isReasonRequired(input)).toBe(false);
    expect(getConfidenceRatingDecision(input)).toEqual({
      level: "very",
      position: 4,
      size: 5,
      reason: "unsure about dates",
    });
    expect(getConfidenceRatingCompletion(input)).toEqual({ status: "complete" });
    // The value is never rewritten.
    expect(input.value.reason).toBe(" unsure about dates ");
  });

  it("requires a reason at or below the threshold only", () => {
    const rule = { requiredAtOrBelow: "fair" } as const;
    const need = (level: string) => isReasonRequired({ reason: rule, value: { level, reason: "" } });
    expect(need("not")).toBe(true);
    expect(need("slight")).toBe(true);
    expect(need("fair")).toBe(true);
    expect(need("very")).toBe(false);
    expect(need("certain")).toBe(false);
  });

  it("applies each named rule once a level is chosen", () => {
    const need = (reason: "off" | "optional" | "required") =>
      isReasonRequired({ reason, value: { level: "not", reason: "" } });
    expect(need("required")).toBe(true);
    expect(need("optional")).toBe(false);
    expect(need("off")).toBe(false);
    expect(isReasonRequired({ value: { level: "not", reason: "" } })).toBe(false);
  });

  it("requires nothing while no level is chosen, and while the configuration is invalid", () => {
    for (const reason of ["off", "optional", "required", { requiredAtOrBelow: "very" }] as const) {
      expect(isReasonRequired({ reason, value: EMPTY_CONFIDENCE_VALUE })).toBe(false);
    }
    expect(isReasonRequired({ scaleId: "", reason: "required", value: { level: "fair", reason: "" } })).toBe(false);
  });

  it("counts only a non-blank string as a reason", () => {
    const base = { reason: "required", value: { level: "fair", reason: "  " } } as const;
    expect(getConfidenceRatingCompletion(base)).toEqual({ status: "incomplete", missing: ["reason"] });
    expect(
      getConfidenceRatingCompletion({ ...base, value: { level: "fair", reason: "because" } }),
    ).toEqual({ status: "complete" });
  });

  it("leaves the reason out of the decision when the rule is off or the reason is blank", () => {
    expect(
      getConfidenceRatingDecision({ reason: "off", value: { level: "fair", reason: "typed" } }),
    ).toEqual({ level: "fair", position: 3, size: 5 });
    expect(getConfidenceRatingDecision({ value: { level: "fair", reason: "   " } })).toEqual({
      level: "fair",
      position: 3,
      size: 5,
    });
    expect(getConfidenceRatingDecision({ value: { level: "fair", reason: " typed " } })).toEqual({
      level: "fair",
      position: 3,
      size: 5,
      reason: "typed",
    });
  });
});

describe("completion", () => {
  it("asks only for the level while none is chosen, even when the rule requires a reason", () => {
    expect(getConfidenceRatingCompletion({ value: EMPTY_CONFIDENCE_VALUE, reason: "required" })).toEqual({
      status: "incomplete",
      missing: ["level"],
    });
    expect(getConfidenceRatingCompletion({ value: { level: "fair", reason: "" }, reason: "required" })).toEqual({
      status: "incomplete",
      missing: ["reason"],
    });
    expect(getConfidenceRatingDecision({ value: EMPTY_CONFIDENCE_VALUE })).toBeNull();
  });

  it("is complete when optional and cleared, whatever the reason rule", () => {
    const input = { required: false, reason: "required", value: { level: null, reason: "" } } as const;
    expect(isReasonRequired(input)).toBe(false);
    expect(getConfidenceRatingCompletion(input)).toEqual({ status: "complete" });
    expect(getConfidenceRatingDecision(input)).toEqual({ level: null });
  });

  it("never puts a reason in a null decision", () => {
    expect(getConfidenceRatingDecision({ required: false, value: { level: null, reason: "typed anyway" } })).toEqual({
      level: null,
    });
  });

  it("reports an invalid scale as invalid with its issues", () => {
    expect(getConfidenceRatingCompletion({ scale: levels("a"), value: EMPTY_CONFIDENCE_VALUE })).toEqual({
      status: "invalid",
      issues: [{ type: "too-few-levels" }],
    });
  });

  it("does not mutate its input", () => {
    const input = Object.freeze({
      scale: Object.freeze(levels("a", "b")),
      value: Object.freeze({ level: "a", reason: " r " }),
      reason: "required" as const,
    });
    expect(() => getConfidenceRatingDecision(input)).not.toThrow();
    expect(input.value).toEqual({ level: "a", reason: " r " });
  });
});

describe("decision and completion agree", () => {
  it("returns a decision exactly when the value is complete", () => {
    const scales = [undefined, THREE_LEVEL_CONFIDENCE_SCALE, levels("a"), levels("a", "a")];
    const rules = [undefined, "off", "optional", "required", { requiredAtOrBelow: "medium" }, { requiredAtOrBelow: "zz" }] as const;
    const levelValues = [null, "slight", "very", "medium", "nope"];
    let checked = 0;
    for (const scale of scales)
      for (const required of [undefined, true, false])
        for (const reason of rules)
          for (const level of levelValues)
            for (const text of ["", "x"])
              for (const scaleId of [undefined, "s", " "]) {
                const input: ConfidenceRatingInput = {
                  ...(scale ? { scale } : {}),
                  ...(required === undefined ? {} : { required }),
                  ...(reason === undefined ? {} : { reason }),
                  ...(scaleId === undefined ? {} : { scaleId }),
                  value: { level, reason: text },
                };
                const complete = getConfidenceRatingCompletion(input).status === "complete";
                expect(getConfidenceRatingDecision(input) !== null, JSON.stringify(input)).toBe(complete);
                checked += 1;
              }
    expect(checked).toBeGreaterThan(1000);
  });
});
