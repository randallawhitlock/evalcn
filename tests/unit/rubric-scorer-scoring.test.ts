import { describe, expect, it } from "vitest";

import {
  getRubricScorerCompletion,
  getRubricScorerDecision,
  scoreRubric,
  validateRubric,
  type Rubric,
  type RubricCriterion,
  type RubricIssue,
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
    // A blank id still gets a real label, so only the id is under test.
    label: typeof id === "string" && id !== "" ? id : "Unnamed",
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

function invalidIssues(rubric: Rubric): readonly RubricIssue[] {
  const result = validateRubric(rubric);
  return result.valid ? [] : result.issues;
}

const catOf = (options: object[], extra: object = {}): Rubric =>
  rubricOf({
    kind: "categorical",
    id: "c",
    label: "Tone",
    options,
    ...extra,
  } as RubricCriterion);

describe("issue locations and empty labels", () => {
  it("locates every criterion-level issue by position", () => {
    const issues = invalidIssues(
      rubricOf(numeric("", { min: 0, max: 0 }), numeric("")),
    );
    expect(
      issues
        .filter((i) => i.code === "empty-criterion-id")
        .map((i) => [i.criterionIndex, i.field]),
    ).toEqual([
      [0, "id"],
      [1, "id"],
    ]);
    expect(issues.find((i) => i.code === "max-not-above-min")).toMatchObject({
      criterionIndex: 0,
      field: "max",
    });
    const dup = invalidIssues(rubricOf(numeric("a"), numeric("a")));
    expect(dup[0]).toMatchObject({
      code: "duplicate-criterion-id",
      criterionIndex: 1,
      field: "id",
    });
  });

  it("gives rubric-level issues no location", () => {
    const [empty] = invalidIssues({ id: "", criteria: [numeric("a")] });
    const [none] = invalidIssues({ id: "r", criteria: [] });
    for (const issue of [empty, none]) {
      expect(issue.criterionIndex).toBeUndefined();
      expect(issue.field).toBeUndefined();
      expect(issue.index).toBeUndefined();
    }
  });

  it("locates bounds, step and weight", () => {
    const at = (c: RubricCriterion) => invalidIssues(rubricOf(numeric("z"), c))[0];
    expect(at(numeric("a", { min: Number.NaN }))).toMatchObject({
      code: "non-finite-bound",
      criterionIndex: 1,
      field: "min",
    });
    expect(at(numeric("a", { max: Number.POSITIVE_INFINITY }))).toMatchObject({
      code: "non-finite-bound",
      field: "max",
    });
    expect(
      at(numeric("a", { min: -Number.MAX_VALUE, max: Number.MAX_VALUE })),
    ).toMatchObject({ code: "range-too-wide", field: "max" });
    expect(at(numeric("a", { step: 0 }))).toMatchObject({
      code: "invalid-step",
      field: "step",
      criterionIndex: 1,
    });
    expect(at(numeric("a", { weight: -1 }))).toMatchObject({
      code: "invalid-weight",
      field: "weight",
      criterionIndex: 1,
    });
  });

  it("points option and anchor issues at their index", () => {
    const dup = invalidIssues(
      catOf([
        { value: "a", label: "A" },
        { value: "a", label: "B" },
      ]),
    );
    expect(dup).toMatchObject([
      { code: "duplicate-option-value", field: "option-value", index: 1, criterionIndex: 0 },
    ]);
    const empty = invalidIssues(
      catOf([
        { value: "a", label: "A" },
        { value: "", label: "B" },
      ]),
    );
    expect(empty).toMatchObject([
      { code: "empty-option-value", field: "option-value", index: 1 },
    ]);
    const anchors = invalidIssues(
      rubricOf(
        numeric("a", {
          anchors: [
            { value: 2, label: "x" },
            { value: 11, label: "y" },
            { value: 2, label: "z" },
          ],
        }),
      ),
    );
    expect(anchors).toMatchObject([
      { code: "invalid-anchor", field: "anchor-value", index: 1 },
      { code: "invalid-anchor", field: "anchor-value", index: 2 },
    ]);
    const [few] = invalidIssues(catOf([{ value: "a", label: "A" }]));
    expect(few).toMatchObject({ code: "too-few-options", criterionIndex: 0 });
    expect(few.field).toBeUndefined();
    expect(few.index).toBeUndefined();
  });

  it("points mapping issues at the option or the Yes / No score", () => {
    const partial = invalidIssues(
      catOf([
        { value: "a", label: "A", score: 1 },
        { value: "b", label: "B" },
        { value: "c", label: "C" },
      ]),
    );
    expect(partial).toMatchObject([
      { code: "partial-mapping", field: "option-score", index: 1 },
      { code: "partial-mapping", field: "option-score", index: 2 },
    ]);
    const out = invalidIssues(
      catOf([
        { value: "a", label: "A", score: 0 },
        { value: "b", label: "B", score: 2 },
      ]),
    );
    expect(out).toMatchObject([
      { code: "mapping-out-of-range", field: "option-score", index: 1 },
    ]);
    const bool = (scores: object) =>
      invalidIssues(
        rubricOf({ kind: "boolean", id: "b", label: "B", scores } as RubricCriterion),
      );
    expect(bool({ true: 1.5, false: 0 })).toMatchObject([
      { code: "mapping-out-of-range", field: "true-score", criterionIndex: 0 },
    ]);
    expect(bool({ true: 1, false: -1 })).toMatchObject([
      { code: "mapping-out-of-range", field: "false-score" },
    ]);
    expect(bool({ true: 1 })).toMatchObject([
      { code: "partial-mapping", criterionIndex: 0, field: "false-score" },
    ]);
    expect(bool({ false: 0 })).toMatchObject([
      { code: "partial-mapping", criterionIndex: 0, field: "true-score" },
    ]);
  });

  it("reports every field with the same problem, each with its own reason", () => {
    const found = (criterion: object) =>
      invalidIssues(rubricOf(criterion as RubricCriterion)).map(
        ({ code, field, index, message }) => [code, field, index, message],
      );
    expect(found(numeric("a", { min: Number.NaN, max: Number.POSITIVE_INFINITY }))).toEqual([
      ["non-finite-bound", "min", undefined, 'Criterion "a": min (NaN) must be a finite number.'],
      ["non-finite-bound", "max", undefined, 'Criterion "a": max (Infinity) must be a finite number.'],
    ]);

    const bool = (scores: object) => found({ kind: "boolean", id: "b", label: "B", scores });
    const range = "must be a finite number from 0 to 1.";
    const missing = "is missing. Map both yes and no, or neither.";
    expect(bool({ true: 1.5, false: -1 })).toEqual([
      ["mapping-out-of-range", "true-score", undefined, `Criterion "b": the score for yes (1.5) ${range}`],
      ["mapping-out-of-range", "false-score", undefined, `Criterion "b": the score for no (-1) ${range}`],
    ]);
    // Different problems on the two fields: one doesn't hide the other.
    expect(bool({ false: 9 })).toEqual([
      ["partial-mapping", "true-score", undefined, `Criterion "b": the score for yes ${missing}`],
      ["mapping-out-of-range", "false-score", undefined, `Criterion "b": the score for no (9) ${range}`],
    ]);

    const options = [
      { value: "a", label: "A", score: 1 },
      { value: "b", label: "B" },
      { value: "c", label: "C" },
    ];
    expect(found({ kind: "categorical", id: "c", label: "C", options })).toEqual([
      ["partial-mapping", "option-score", 1, 'Criterion "c": option "b" has no score. Map every option or none.'],
      ["partial-mapping", "option-score", 2, 'Criterion "c": option "c" has no score. Map every option or none.'],
    ]);

    // A value that can't name the option gives way to its position.
    const unnamed = ["", Symbol("x"), undefined].map((value) => ({ value, label: "X" }));
    expect(
      found({ kind: "categorical", id: "c", label: "C", options: [options[0], ...unnamed] })
        .filter(([code]) => code === "partial-mapping")
        .map(([, , , message]) => message),
    ).toEqual(
      [2, 3, 4].map((n) => `Criterion "c": option ${n} has no score. Map every option or none.`),
    );
  });

  it("rejects empty labels on criteria, anchors, options and boolean labels", () => {
    expect(invalidIssues(rubricOf(numeric("a", { label: " " })))).toEqual([
      {
        code: "empty-label",
        criterionId: "a",
        criterionIndex: 0,
        field: "label",
        message: 'Criterion 1, "a", has no label.',
      },
    ]);
    expect(
      invalidIssues(
        rubricOf(
          numeric("a", {
            label: "Accuracy",
            anchors: [
              { value: 1, label: "Low" },
              { value: 5, label: "" },
            ],
          }),
        ),
      ),
    ).toEqual([
      {
        code: "empty-label",
        criterionId: "a",
        criterionIndex: 0,
        field: "anchor-label",
        index: 1,
        message: 'Anchor 2 of "Accuracy" has no label.',
      },
    ]);
    expect(
      invalidIssues(
        catOf([
          { value: "a", label: "A" },
          { value: "b", label: "  " },
        ]),
      ),
    ).toEqual([
      {
        code: "empty-label",
        criterionId: "c",
        criterionIndex: 0,
        field: "option-label",
        index: 1,
        message: 'Option 2 of "Tone" has no label.',
      },
    ]);
    const yesNo = (labels: object) =>
      invalidIssues(
        rubricOf({
          kind: "boolean",
          id: "b",
          label: "Cites sources",
          labels,
        } as RubricCriterion),
      );
    expect(yesNo({ true: "", false: "No" })).toEqual([
      {
        code: "empty-label",
        criterionId: "b",
        criterionIndex: 0,
        field: "true-label",
        message: 'The yes label of "Cites sources" is empty.',
      },
    ]);
    expect(yesNo({ true: "Yes", false: " " })).toMatchObject([
      {
        field: "false-label",
        message: 'The no label of "Cites sources" is empty.',
      },
    ]);
  });

  it("names a criterion by id when it has no label, and drops the name when both are blank", () => {
    const idOnly = invalidIssues(
      catOf([{ value: "a", label: "A" }, { value: "b", label: "" }], { label: "" }),
    ).find((i) => i.field === "option-label");
    expect(idOnly?.message).toBe('Option 2 of "c" has no label.');
    const [neither] = invalidIssues(
      rubricOf({
        kind: "categorical",
        id: "",
        label: "",
        options: [
          { value: "a", label: "A" },
          { value: "b", label: "" },
        ],
      }),
    ).filter((i) => i.field === "option-label");
    expect(neither.message).toBe("Option 2 has no label.");
    const own = invalidIssues(rubricOf(numeric("", { label: "" })));
    expect(own.map((i) => i.message)).toEqual([
      'Criterion "" has an empty id.',
      "Criterion 1 has no label.",
    ]);
  });

  it("treats a non-string label as empty instead of throwing", () => {
    for (const bad of [undefined, null, 5]) {
      const rubric = rubricOf(numeric("a", { label: bad as unknown as string }));
      expect(invalidIssues(rubric)).toMatchObject([
        { code: "empty-label", field: "label", criterionIndex: 0 },
      ]);
      expect(scoreRubric(rubric, {}).status).toBe("invalid-rubric");
      const opt = catOf([
        { value: "a", label: bad },
        { value: "b", label: "B" },
      ]);
      expect(invalidIssues(opt)).toMatchObject([
        { code: "empty-label", field: "option-label", index: 0 },
      ]);
    }
  });

  it("does not check labels on a boolean criterion that leaves labels out", () => {
    const rubric = rubricOf({ kind: "boolean", id: "b", label: "B" });
    expect(validateRubric(rubric)).toEqual({ valid: true });
  });

  it("treats labels: null as absent, as before the label checks", () => {
    const rubric = rubricOf({
      kind: "boolean",
      id: "b",
      label: "B",
      labels: null,
    } as unknown as RubricCriterion);
    expect(validateRubric(rubric)).toEqual({ valid: true });
    expect(scoreRubric(rubric, {}).status).toBe("scored");
    expect(getRubricScorerCompletion(rubric, {}).status).toBe("incomplete");
  });

  it("reports non-string Yes / No labels without throwing", () => {
    const rubric = rubricOf({
      kind: "boolean",
      id: "b",
      label: "B",
      labels: { true: 5, false: null },
    } as unknown as RubricCriterion);
    expect(invalidIssues(rubric).map((i) => [i.code, i.field])).toEqual([
      ["empty-label", "true-label"],
      ["empty-label", "false-label"],
    ]);
  });

  it("reports a null anchor label at its index", () => {
    const rubric = rubricOf(
      numeric("a", {
        anchors: [
          { value: 1, label: "Low" },
          { value: 5, label: null as unknown as string },
        ],
      }),
    );
    expect(invalidIssues(rubric)).toMatchObject([
      { code: "empty-label", field: "anchor-label", index: 1 },
    ]);
  });

  it("still accepts a rubric with no label of its own", () => {
    expect(validateRubric({ id: "r", criteria: [numeric("a")] })).toEqual({
      valid: true,
    });
  });

  it("emits the same number of issues per existing code as before", () => {
    const cat = (options: object[]) => catOf(options);
    const cats = (a?: number, b?: number) =>
      cat([
        { value: "a", label: "A", score: a },
        { value: "b", label: "B", score: b },
      ]);
    const bool = (scores: object) =>
      rubricOf({ kind: "boolean", id: "b", label: "b", scores } as RubricCriterion);
    const cases: Rubric[] = [
      { id: "", criteria: [numeric("a")] },
      { id: "r", criteria: [] },
      rubricOf(numeric("")),
      rubricOf(numeric("a"), numeric("a")),
      rubricOf(numeric("a", { min: Number.NaN })),
      rubricOf(numeric("a", { max: Number.POSITIVE_INFINITY })),
      rubricOf(numeric("tone", { min: 5, max: 1 })),
      rubricOf(numeric("a", { min: 2, max: 2 })),
      rubricOf(numeric("a", { step: 0 })),
      rubricOf(numeric("a", { step: Number.NaN })),
      rubricOf(numeric("a", { anchors: [{ value: 9, label: "x" }] })),
      rubricOf(
        numeric("a", {
          anchors: [
            { value: 2, label: "x" },
            { value: 2, label: "y" },
          ],
        }),
      ),
      rubricOf(numeric("a", { weight: -1 })),
      rubricOf(numeric("a", { weight: Number.POSITIVE_INFINITY })),
      cat([{ value: "a", label: "A" }]),
      cat([
        { value: "", label: "A" },
        { value: "b", label: "B" },
      ]),
      cat([
        { value: "a", label: "A" },
        { value: "a", label: "B" },
      ]),
      cats(1, undefined),
      cats(0, 2),
      bool({ true: 1.5, false: 0 }),
      bool({ true: 1 }),
      {
        id: "",
        criteria: [numeric("a", { weight: -1 }), numeric("a", { min: 3, max: 3 })],
      },
      rubricOf(numeric("a", { min: -Number.MAX_VALUE, max: Number.MAX_VALUE })),
    ];
    const counts: Record<string, number> = {};
    for (const rubric of cases) {
      for (const issue of invalidIssues(rubric)) {
        counts[issue.code] = (counts[issue.code] ?? 0) + 1;
        // The location contract: criterion-level issues carry their position,
        // and anchor / option fields carry the index.
        const rubricLevel =
          issue.code === "empty-rubric-id" || issue.code === "no-criteria";
        expect(typeof issue.criterionIndex === "number").toBe(!rubricLevel);
        const indexed =
          issue.field?.startsWith("anchor-") === true ||
          issue.field?.startsWith("option-") === true;
        expect(issue.index !== undefined).toBe(indexed);
      }
    }
    // Captured by running these same cases against validateRubric before this change.
    expect(counts).toEqual({
      "empty-rubric-id": 2,
      "no-criteria": 1,
      "empty-criterion-id": 1,
      "duplicate-criterion-id": 2,
      "non-finite-bound": 2,
      "max-not-above-min": 3,
      "invalid-step": 2,
      "invalid-anchor": 2,
      "invalid-weight": 3,
      "too-few-options": 1,
      "empty-option-value": 1,
      "duplicate-option-value": 1,
      "partial-mapping": 2,
      "mapping-out-of-range": 2,
      "range-too-wide": 1,
    });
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

describe("untyped rubric shapes", () => {
  const issuesOf = (criterion: unknown) => {
    const result = validateRubric({ id: "r", criteria: [criterion] } as unknown as Rubric);
    return result.valid ? [] : result.issues;
  };

  it.each([undefined, null, "higher", "Lower-is-better"])(
    "rejects the numeric direction %s instead of scoring it higher-is-better",
    (direction) => {
      const criterion = { id: "a", kind: "numeric", label: "A", min: 0, max: 1, direction };
      expect(issuesOf(criterion)).toEqual([
        expect.objectContaining({
          code: "invalid-direction",
          criterionId: "a",
          criterionIndex: 0,
          field: "direction",
          message: expect.stringContaining(String(direction)),
        }),
      ]);
      const rubric = { id: "r", criteria: [criterion] } as unknown as Rubric;
      expect(
        scoreRubric(rubric, { a: { answer: { status: "scored", value: 1 }, rationale: "" } }).status,
      ).toBe("invalid-rubric");
    },
  );

  it.each([undefined, null, "text", "toString"])("rejects the kind %s", (kind) => {
    expect(issuesOf({ id: "a", kind, label: "A", options: [] })).toEqual([
      expect.objectContaining({
        code: "invalid-kind",
        criterionId: "a",
        criterionIndex: 0,
        field: "kind",
      }),
    ]);
  });

  it.each([undefined, null, "ab", { length: 2 }])(
    "rejects categorical options that are not a list: %s",
    (options) => {
      expect(issuesOf({ id: "a", kind: "categorical", label: "A", options })).toEqual([
        expect.objectContaining({ code: "too-few-options", criterionIndex: 0 }),
      ]);
    },
  );

  it("treats null boolean scores as no mapping", () => {
    const rubric = {
      id: "r",
      criteria: [{ id: "a", kind: "boolean", label: "A", scores: null }],
    } as unknown as Rubric;
    expect(validateRubric(rubric)).toEqual({ valid: true });
    expect(
      scoreRubric(rubric, { a: { answer: { status: "scored", value: true }, rationale: "" } }),
    ).toMatchObject({ status: "scored", aggregate: null });
  });

  it.each([" ", "\t\n", null, 3])("rejects the blank option value %j", (value) => {
    expect(
      issuesOf({
        id: "a",
        kind: "categorical",
        label: "A",
        options: [
          { value: "x", label: "X" },
          { value, label: "Y" },
        ],
      }),
    ).toEqual([
      expect.objectContaining({
        code: "empty-option-value",
        criterionIndex: 0,
        field: "option-value",
        index: 1,
      }),
    ]);
  });
});

describe("untyped rubric entries that aren't objects", () => {
  const issuesOf = (...criteria: unknown[]) => {
    const result = validateRubric({ id: "r", criteria } as unknown as Rubric);
    return result.valid ? [] : result.issues;
  };
  const number = { id: "a", kind: "numeric", label: "A", min: 0, max: 1, direction: "higher-is-better" };

  it.each([null, "low", { length: 1 }])("rejects anchors that are not a list: %s", (anchors) => {
    const issues = issuesOf({ ...number, anchors });
    if (anchors === null) {
      // null means no anchors, as it did before.
      expect(issues).toEqual([]);
      return;
    }
    expect(issues).toEqual([
      {
        code: "invalid-anchor",
        criterionId: "a",
        criterionIndex: 0,
        message: expect.stringContaining("anchors must be a list"),
      },
    ]);
  });

  it.each([null, undefined, 3])("rejects the anchor %s at its position", (anchor) => {
    expect(issuesOf({ ...number, anchors: [{ value: 0, label: "Low" }, anchor] })).toEqual([
      expect.objectContaining({
        code: "invalid-anchor",
        criterionId: "a",
        criterionIndex: 0,
        field: "anchor-value",
        index: 1,
      }),
    ]);
  });

  it.each([null, undefined, "b"])("rejects the option %s once, at its position", (option) => {
    expect(
      issuesOf({
        id: "a",
        kind: "categorical",
        label: "A",
        options: [{ value: "x", label: "X", score: 1 }, option],
      }),
    ).toEqual([
      expect.objectContaining({
        code: "empty-option-value",
        criterionId: "a",
        criterionIndex: 0,
        field: "option-value",
        index: 1,
      }),
    ]);
  });

  it.each([null, undefined, "tone"])("rejects the criterion %s and still checks the rest", (criterion) => {
    expect(issuesOf(criterion, { ...number, max: 0 })).toEqual([
      expect.objectContaining({
        code: "invalid-kind",
        criterionId: null,
        criterionIndex: 0,
        field: "kind",
      }),
      expect.objectContaining({ code: "max-not-above-min", criterionIndex: 1 }),
    ]);
  });
});
