import { describe, expect, it } from "vitest";

import {
  getRubricScorerCompletion,
  getRubricScorerDecision,
  scoreRubric,
  validateRubric,
  type Rubric,
  type RubricCriterion,
  type RubricIssueCode,
  type RubricScorerValue,
} from "@/registry/evalcn/ui/rubric-scorer-scoring";

const scored = (value: number | boolean | string) => ({
  answer: { status: "scored" as const, value },
  rationale: "",
});
const notApplicable = { answer: { status: "not-applicable" as const }, rationale: "" };

function numeric(
  id: string,
  extra: Partial<Extract<RubricCriterion, { kind: "numeric" }>> = {},
): RubricCriterion {
  return {
    kind: "numeric",
    id,
    label: id,
    min: 1,
    max: 5,
    direction: "higher-is-better",
    ...extra,
  };
}

function rubricOf(...criteria: RubricCriterion[]): Rubric {
  return { id: "r1", criteria };
}

function issueCodes(rubric: Rubric): RubricIssueCode[] {
  const result = validateRubric(rubric);
  return result.valid ? [] : result.issues.map((i) => i.code);
}

describe("validateRubric", () => {
  it("accepts a well-formed rubric", () => {
    expect(validateRubric(rubricOf(numeric("a")))).toEqual({ valid: true });
  });

  it("rejects each rubric-level problem with a reason", () => {
    expect(issueCodes({ id: "", criteria: [numeric("a")] })).toEqual([
      "empty-rubric-id",
    ]);
    expect(issueCodes({ id: "r", criteria: [] })).toEqual(["no-criteria"]);
  });

  it("rejects empty and duplicate criterion ids", () => {
    expect(issueCodes(rubricOf(numeric("")))).toEqual(["empty-criterion-id"]);
    const dup = validateRubric(rubricOf(numeric("a"), numeric("a")));
    expect(dup).toMatchObject({
      valid: false,
      issues: [{ code: "duplicate-criterion-id", criterionId: "a" }],
    });
  });

  it("rejects bad numeric bounds, naming the criterion", () => {
    expect(issueCodes(rubricOf(numeric("a", { min: Number.NaN })))).toEqual([
      "non-finite-bound",
    ]);
    expect(
      issueCodes(rubricOf(numeric("a", { max: Number.POSITIVE_INFINITY }))),
    ).toEqual(["non-finite-bound"]);
    const result = validateRubric(rubricOf(numeric("tone", { min: 5, max: 1 })));
    expect(result).toMatchObject({
      valid: false,
      issues: [
        {
          code: "max-not-above-min",
          message: 'Criterion "tone": max (1) must be greater than min (5).',
        },
      ],
    });
    expect(issueCodes(rubricOf(numeric("a", { min: 2, max: 2 })))).toEqual([
      "max-not-above-min",
    ]);
  });

  it("rejects bad steps and anchors", () => {
    expect(issueCodes(rubricOf(numeric("a", { step: 0 })))).toEqual([
      "invalid-step",
    ]);
    expect(issueCodes(rubricOf(numeric("a", { step: Number.NaN })))).toEqual([
      "invalid-step",
    ]);
    expect(
      issueCodes(rubricOf(numeric("a", { anchors: [{ value: 9, label: "x" }] }))),
    ).toEqual(["invalid-anchor"]);
    expect(
      issueCodes(
        rubricOf(
          numeric("a", {
            anchors: [
              { value: 2, label: "x" },
              { value: 2, label: "y" },
            ],
          }),
        ),
      ),
    ).toEqual(["invalid-anchor"]);
  });

  it("rejects negative and non-finite weights, allows 0", () => {
    expect(issueCodes(rubricOf(numeric("a", { weight: -1 })))).toEqual([
      "invalid-weight",
    ]);
    expect(
      issueCodes(rubricOf(numeric("a", { weight: Number.POSITIVE_INFINITY }))),
    ).toEqual(["invalid-weight"]);
    expect(issueCodes(rubricOf(numeric("a", { weight: 0 })))).toEqual([]);
  });

  it("rejects categorical option problems", () => {
    const cat = (options: { value: string; label: string; score?: number }[]) =>
      rubricOf({ kind: "categorical", id: "c", label: "c", options });
    expect(issueCodes(cat([{ value: "a", label: "A" }]))).toEqual([
      "too-few-options",
    ]);
    expect(
      issueCodes(
        cat([
          { value: "", label: "A" },
          { value: "b", label: "B" },
        ]),
      ),
    ).toEqual(["empty-option-value"]);
    expect(
      issueCodes(
        cat([
          { value: "a", label: "A" },
          { value: "a", label: "B" },
        ]),
      ),
    ).toEqual(["duplicate-option-value"]);
  });

  it("rejects a partial mapping and out-of-range mapping", () => {
    const cat = (a?: number, b?: number) =>
      rubricOf({
        kind: "categorical",
        id: "c",
        label: "c",
        options: [
          { value: "a", label: "A", score: a },
          { value: "b", label: "B", score: b },
        ],
      });
    expect(issueCodes(cat(1, undefined))).toEqual(["partial-mapping"]);
    expect(issueCodes(cat(0, 2))).toEqual(["mapping-out-of-range"]);
    expect(issueCodes(cat(0, 1))).toEqual([]);
    expect(issueCodes(cat())).toEqual([]);
    const bool = (scores: { true: number; false: number }) =>
      rubricOf({ kind: "boolean", id: "b", label: "b", scores });
    expect(issueCodes(bool({ true: 1.5, false: 0 }))).toEqual([
      "mapping-out-of-range",
    ]);
    expect(
      issueCodes(
        rubricOf({
          kind: "boolean",
          id: "b",
          label: "b",
          // @ts-expect-error a half mapping must be caught at runtime too
          scores: { true: 1 },
        }),
      ),
    ).toEqual(["partial-mapping"]);
  });

  it("reports every issue, not the first", () => {
    const codes = issueCodes({
      id: "",
      criteria: [
        numeric("a", { weight: -1 }),
        numeric("a", { min: 3, max: 3 }),
      ],
    });
    expect(codes).toEqual([
      "empty-rubric-id",
      "invalid-weight",
      "duplicate-criterion-id",
      "max-not-above-min",
    ]);
  });
});

describe("scoreRubric", () => {
  it("returns invalid-rubric with the issues", () => {
    const result = scoreRubric({ id: "r", criteria: [] }, {});
    expect(result).toMatchObject({ status: "invalid-rubric" });
  });

  it("normalizes numeric answers and applies direction", () => {
    const rubric = rubricOf(
      numeric("hi"),
      numeric("lo", { direction: "lower-is-better" }),
    );
    const at = (hi: number, lo: number) => {
      const r = scoreRubric(rubric, { hi: scored(hi), lo: scored(lo) });
      if (r.status !== "scored") throw new Error(r.status);
      return r.criteria.map((c) => c.normalized);
    };
    expect(at(1, 1)).toEqual([0, 1]);
    expect(at(5, 5)).toEqual([1, 0]);
    expect(at(3, 2)).toEqual([0.5, 0.75]);
  });

  it("handles a tiny max - min without clamping or rounding", () => {
    const rubric = rubricOf(numeric("a", { min: 0, max: 1e-9 }));
    const r = scoreRubric(rubric, { a: scored(5e-10) });
    expect(r).toMatchObject({ status: "scored", aggregate: 0.5 });
  });

  it("computes a weighted aggregate by hand: 2*0.5 + 1*1 over 3", () => {
    // a: (3-1)/(5-1) = 0.5, weight 2. b: (5-1)/4 = 1, weight 1.
    // (2*0.5 + 1*1) / (2 + 1) = 2/3
    const rubric = rubricOf(numeric("a", { weight: 2 }), numeric("b"));
    const r = scoreRubric(rubric, { a: scored(3), b: scored(5) });
    expect(r).toMatchObject({ status: "scored", provisional: false });
    if (r.status === "scored") expect(r.aggregate).toBeCloseTo(2 / 3, 12);
  });

  it("computes a mixed aggregate by hand with lower-is-better and a mapping", () => {
    // a: lower-is-better, x=2 on [0,10]: s = 1 - 0.2 = 0.8, weight 1.
    // b: boolean true -> 0.5, weight 3.
    // c: categorical "m" -> 1, weight 0.5.
    // (1*0.8 + 3*0.5 + 0.5*1) / (1 + 3 + 0.5) = 2.8 / 4.5
    const rubric = rubricOf(
      numeric("a", { min: 0, max: 10, direction: "lower-is-better" }),
      {
        kind: "boolean",
        id: "b",
        label: "b",
        weight: 3,
        scores: { true: 0.5, false: 0 },
      },
      {
        kind: "categorical",
        id: "c",
        label: "c",
        weight: 0.5,
        options: [
          { value: "m", label: "M", score: 1 },
          { value: "n", label: "N", score: 0 },
        ],
      },
    );
    const r = scoreRubric(rubric, {
      a: scored(2),
      b: scored(true),
      c: scored("m"),
    });
    if (r.status !== "scored") throw new Error(r.status);
    expect(r.aggregate).toBeCloseTo(2.8 / 4.5, 12);
  });

  it("excludes weight 0 from the aggregate and marks it ineligible", () => {
    const rubric = rubricOf(numeric("a", { weight: 0 }), numeric("b"));
    const r = scoreRubric(rubric, { a: scored(1), b: scored(5) });
    if (r.status !== "scored") throw new Error(r.status);
    expect(r.aggregate).toBe(1);
    expect(r.criteria[0]).toMatchObject({ eligible: false, weight: 0 });
    expect(r.criteria[1]).toMatchObject({ eligible: true, weight: 1 });
  });

  it("gives a null aggregate when nothing is eligible", () => {
    const rubric = rubricOf(
      numeric("a", { allowNotApplicable: true }),
      numeric("b", { allowNotApplicable: true }),
    );
    const r = scoreRubric(rubric, { a: notApplicable, b: notApplicable });
    expect(r).toMatchObject({ status: "scored", aggregate: null });
    const none = scoreRubric(rubric, {});
    expect(none).toMatchObject({ status: "scored", aggregate: null });
  });

  it("leaves an unmapped boolean or categorical out of the aggregate", () => {
    const rubric = rubricOf(
      { kind: "boolean", id: "b", label: "b" },
      {
        kind: "categorical",
        id: "c",
        label: "c",
        options: [
          { value: "x", label: "X" },
          { value: "y", label: "Y" },
        ],
      },
      numeric("n"),
    );
    const r = scoreRubric(rubric, {
      b: scored(true),
      c: scored("x"),
      n: scored(5),
    });
    if (r.status !== "scored") throw new Error(r.status);
    expect(r.criteria[0]).toMatchObject({ normalized: null, eligible: false });
    expect(r.criteria[1]).toMatchObject({ normalized: null, eligible: false });
    expect(r.aggregate).toBe(1);
  });

  it("never clamps: out-of-range and non-finite numbers invalidate the answers", () => {
    const rubric = rubricOf(numeric("a"));
    for (const bad of [0, 6, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(scoreRubric(rubric, { a: scored(bad) })).toMatchObject({
        status: "invalid-answers",
        issues: [{ code: "out-of-range", criterionId: "a" }],
      });
    }
  });

  it("reports wrong types, unknown options, disallowed N/A and unknown keys together", () => {
    const rubric = rubricOf(
      numeric("n"),
      { kind: "boolean", id: "b", label: "b" },
      {
        kind: "categorical",
        id: "c",
        label: "c",
        options: [
          { value: "x", label: "X" },
          { value: "y", label: "Y" },
        ],
      },
      numeric("na"),
    );
    const r = scoreRubric(rubric, {
      n: scored("high"),
      b: scored(1),
      c: scored("z"),
      na: notApplicable,
      ghost: scored(1),
    });
    if (r.status !== "invalid-answers") throw new Error(r.status);
    expect(r.issues.map((i) => i.code)).toEqual([
      "unknown-criterion",
      "wrong-type",
      "wrong-type",
      "unknown-option",
      "not-applicable-not-allowed",
    ]);
  });

  it("is provisional while a required criterion is unscored", () => {
    const rubric = rubricOf(numeric("a"), numeric("b", { required: false }));
    expect(scoreRubric(rubric, { b: scored(3) })).toMatchObject({
      status: "scored",
      provisional: true,
    });
    expect(scoreRubric(rubric, { a: scored(3) })).toMatchObject({
      status: "scored",
      provisional: false,
    });
  });

  it("does not mutate frozen inputs", () => {
    const rubric = Object.freeze(
      rubricOf(Object.freeze(numeric("a")) as RubricCriterion),
    );
    const value: RubricScorerValue = Object.freeze({
      a: Object.freeze(scored(3)),
    });
    expect(() => scoreRubric(rubric, value)).not.toThrow();
    expect(() => getRubricScorerDecision(rubric, value)).not.toThrow();
  });
});

describe("getRubricScorerCompletion", () => {
  const rubric = rubricOf(
    numeric("a"),
    numeric("b", { required: false }),
    numeric("c", { allowNotApplicable: true }),
  );

  it("lists unscored required criteria in rubric order", () => {
    expect(getRubricScorerCompletion(rubric, {})).toEqual({
      status: "incomplete",
      unscored: ["a", "c"],
    });
  });

  it("counts N/A as answered and ignores optional criteria", () => {
    expect(
      getRubricScorerCompletion(rubric, { a: scored(2), c: notApplicable }),
    ).toEqual({ status: "complete" });
  });

  it("passes invalid rubric and invalid answers through, in that precedence", () => {
    expect(
      getRubricScorerCompletion({ id: "", criteria: [] }, { x: scored(1) }),
    ).toMatchObject({ status: "invalid-rubric" });
    expect(
      getRubricScorerCompletion(rubric, { a: scored(99) }),
    ).toMatchObject({ status: "invalid-answers" });
  });
});

describe("getRubricScorerDecision", () => {
  const rubric = rubricOf(numeric("a"), numeric("b", { required: false }));

  it("is null unless complete", () => {
    expect(getRubricScorerDecision(rubric, {})).toBeNull();
    expect(getRubricScorerDecision(rubric, { a: scored(99) })).toBeNull();
  });

  it("carries ids, trims rationale and omits blank rationale", () => {
    const decision = getRubricScorerDecision(
      rubric,
      {
        a: { answer: { status: "scored", value: 5 }, rationale: "  clear  " },
        b: { answer: { status: "unscored" }, rationale: "   " },
      },
      { responseId: "resp-7" },
    );
    expect(decision).toEqual({
      responseId: "resp-7",
      rubricId: "r1",
      criteria: [
        {
          criterionId: "a",
          answer: { status: "scored", value: 5 },
          normalized: 1,
          rationale: "clear",
        },
        {
          criterionId: "b",
          answer: { status: "unscored" },
          normalized: null,
        },
      ],
      aggregate: 1,
    });
    expect(decision?.criteria[1]).not.toHaveProperty("rationale");
  });

  it("has a null responseId when none is given", () => {
    expect(getRubricScorerDecision(rubric, { a: scored(3) })).toMatchObject({
      responseId: null,
    });
  });
});

describe("numeric overflow", () => {
  it("rejects a range whose width overflows instead of scoring NaN", () => {
    expect(
      issueCodes(
        rubricOf(numeric("a", { min: -Number.MAX_VALUE, max: Number.MAX_VALUE })),
      ),
    ).toEqual(["range-too-wide"]);
  });

  it("keeps the weighted mean when the weights would overflow if summed", () => {
    const rubric = rubricOf(
      numeric("a", { weight: Number.MAX_VALUE }),
      numeric("b", { weight: Number.MAX_VALUE }),
    );
    expect(scoreRubric(rubric, { a: scored(3), b: scored(3) })).toMatchObject({
      status: "scored",
      aggregate: 0.5,
    });
    const mixed = rubricOf(
      numeric("a", { weight: Number.MAX_VALUE }),
      numeric("b", { weight: Number.MAX_VALUE / 2 }),
    );
    // (1 * 1 + 0.5 * 0) / 1.5
    const result = scoreRubric(mixed, { a: scored(5), b: scored(1) });
    expect(result.status === "scored" && result.aggregate).toBeCloseTo(2 / 3, 12);
  });
});

describe("prototype-named criterion ids", () => {
  for (const id of ["constructor", "toString", "__proto__", "hasOwnProperty"]) {
    it(`reads "${id}" from own keys only`, () => {
      const rubric = rubricOf(numeric(id));
      expect(getRubricScorerCompletion(rubric, {})).toEqual({
        status: "incomplete",
        unscored: [id],
      });
      expect(getRubricScorerDecision(rubric, {})).toBeNull();
      const own: RubricScorerValue = Object.fromEntries([
        [id, { answer: { status: "scored", value: 5 }, rationale: " why " }],
      ]);
      expect(getRubricScorerCompletion(rubric, own)).toEqual({ status: "complete" });
      expect(getRubricScorerDecision(rubric, own)?.criteria[0]).toMatchObject({
        criterionId: id,
        normalized: 1,
        rationale: "why",
      });
    });
  }
});

describe("untyped ids", () => {
  it("reports null and undefined ids as empty, without throwing", () => {
    for (const bad of [null, undefined, 5]) {
      const rubric = { id: "r", criteria: [numeric(bad as unknown as string)] };
      expect(issueCodes(rubric)).toContain("empty-criterion-id");
      const noId = { id: bad as unknown as string, criteria: [numeric("a")] };
      expect(issueCodes(noId)).toContain("empty-rubric-id");
      expect(scoreRubric(rubric, {}).status).toBe("invalid-rubric");
    }
  });
});
