import { afterEach, describe, expect, it, vi } from "vitest";

import {
  createDraftKey,
  emptyRubricBuilderValue,
  getRubricBuilderCompletion,
  getRubricBuilderDecision,
  getWeightShares,
  isIdLocked,
  isOptionValueLocked,
  newAnchorDraft,
  newCriterionDraft,
  newOptionDraft,
  parseDraftNumber,
  rubricToBuilderValue,
  slugFromLabel,
  type CriterionDraft,
  type RubricBuilderCompletion,
  type RubricBuilderValue,
} from "@/registry/evalcn/ui/rubric-builder-state";
import { validateRubric, type Rubric } from "@/registry/evalcn/ui/rubric-scorer-scoring";
import {
  decimalRubric,
  invalidRubric,
  supportReplyRubric,
  unmappedRubric,
} from "@/fixtures/rubrics";

const NUMBER_MESSAGE = "Enter a decimal number, such as 4, -1 or 0.5.";

type Numeric = Extract<CriterionDraft, { kind: "numeric" }>;
type Boolean = Extract<CriterionDraft, { kind: "boolean" }>;
type Categorical = Extract<CriterionDraft, { kind: "categorical" }>;

function numericDraft(patch: Partial<Numeric> = {}): Numeric {
  return {
    ...(newCriterionDraft("numeric") as Numeric),
    id: "accuracy",
    label: "Accuracy",
    ...patch,
  };
}
function booleanDraft(patch: Partial<Boolean> = {}): Boolean {
  return {
    ...(newCriterionDraft("boolean") as Boolean),
    id: "polite",
    label: "Polite",
    ...patch,
  };
}
function categoricalDraft(patch: Partial<Categorical> = {}): Categorical {
  const base = newCriterionDraft("categorical") as Categorical;
  return {
    ...base,
    id: "tone",
    label: "Tone",
    options: [
      { ...base.options[0], value: "warm", label: "Warm" },
      { ...base.options[1], value: "flat", label: "Flat" },
    ],
    ...patch,
  };
}
function withCriteria(criteria: readonly CriterionDraft[]): RubricBuilderValue {
  return { id: "rubric-1", label: "", criteria };
}
function withCriterion(criterion: CriterionDraft): RubricBuilderValue {
  return withCriteria([criterion]);
}
function withWeights(weights: readonly string[]): RubricBuilderValue {
  return withCriteria(
    weights.map((weight, i) =>
      numericDraft({ id: `c${i}`, label: `C${i}`, weight }),
    ),
  );
}
function invalid(completion: RubricBuilderCompletion) {
  if (completion.status !== "invalid") throw new Error("expected invalid");
  return completion.issues;
}

const validFixtures: readonly [string, Rubric][] = [
  ["support reply", supportReplyRubric],
  ["unmapped", unmappedRubric],
  ["decimal", decimalRubric],
];

/** Spells out the defaults the draft always writes, so a rubric that left them out compares equal. */
function withDefaults(rubric: Rubric) {
  return {
    ...rubric,
    criteria: rubric.criteria.map((c) => ({
      ...c,
      weight: c.weight ?? 1,
      required: c.required ?? true,
      allowNotApplicable: c.allowNotApplicable ?? false,
    })),
  };
}

function lockedPair() {
  const base = categoricalDraft();
  return [
    { ...base.options[0], value: "x", valueLocked: true },
    { ...base.options[1], value: "x", valueLocked: true },
  ];
}
/** Shapes an untyped caller could pass. Each must be rejected or handled, never throw. */
function untypedDrafts(): RubricBuilderValue[] {
  const cast = (v: unknown) => v as RubricBuilderValue;
  const crit = numericDraft();
  return [
    cast({ id: "r", label: "", criteria: undefined }),
    cast({ id: "r", label: "", criteria: "nope" }),
    cast({ id: "r", label: "", criteria: [null] }),
    cast({ id: "r", label: "", criteria: [undefined, 5, crit] }),
    cast({ id: "r", label: "", criteria: [{ ...crit, kind: "sparkly" }] }),
    cast({ id: "r", label: "", criteria: [{ ...crit, anchors: [null, 7] }] }),
    cast({ id: "r", label: "", criteria: [{ ...categoricalDraft(), options: undefined }] }),
    cast({ id: "r", label: "", criteria: [{ ...categoricalDraft(), options: [null, "x"] }] }),
  ];
}

describe("newCriterionDraft", () => {
  it("gives every criterion the common defaults", () => {
    for (const kind of ["numeric", "boolean", "categorical"] as const) {
      expect(newCriterionDraft(kind)).toMatchObject({
        kind,
        id: "",
        label: "",
        description: "",
        weight: "1",
        required: true,
        allowNotApplicable: false,
        origin: "new",
        idLocked: false,
      });
    }
  });
  it("defaults a numeric criterion to 1 to 5, higher is better, no step or anchors", () => {
    expect(newCriterionDraft("numeric")).toMatchObject({
      min: "1",
      max: "5",
      step: "",
      direction: "higher-is-better",
      anchors: [],
    });
  });
  it("defaults a boolean criterion to blank labels, unscored, with 1 and 0 ready", () => {
    expect(newCriterionDraft("boolean")).toMatchObject({
      trueLabel: "",
      falseLabel: "",
      trueDescription: "",
      falseDescription: "",
      scored: false,
      trueScore: "1",
      falseScore: "0",
    });
  });
  it("defaults a categorical criterion to two blank new unlocked options, unscored", () => {
    const draft = newCriterionDraft("categorical") as Categorical;
    expect(draft.scored).toBe(false);
    expect(draft.options).toHaveLength(2);
    for (const option of draft.options) {
      expect(option).toMatchObject({
        origin: "new",
        value: "",
        label: "",
        description: "",
        score: "",
        valueLocked: false,
      });
    }
    expect(draft.options[0].key).not.toBe(draft.options[1].key);
  });
  it("gives each draft its own key", () => {
    expect(createDraftKey()).not.toBe(createDraftKey());
    expect(newCriterionDraft("numeric").key).not.toBe(newCriterionDraft("numeric").key);
    expect(newAnchorDraft().key).not.toBe(newAnchorDraft().key);
    expect(newOptionDraft().key).not.toBe(newOptionDraft().key);
  });
  it("starts an empty builder with a blank id, a blank label and one new numeric criterion", () => {
    const value = emptyRubricBuilderValue();
    expect(value).toMatchObject({ id: "", label: "" });
    expect(value.criteria).toHaveLength(1);
    expect(value.criteria[0]).toMatchObject({ kind: "numeric", origin: "new" });
  });
});

describe("parseDraftNumber", () => {
  it("accepts only decimal numbers", () => {
    for (const [text, n] of [
      ["4", 4],
      ["-1", -1],
      ["+2", 2],
      ["0.5", 0.5],
      [".5", 0.5],
      ["5.", 5],
      ["1e3", 1000],
      [" 4 ", 4],
    ] as const) {
      expect(parseDraftNumber(text)).toBe(n);
    }
    for (const text of [
      "0x10",
      "0b1",
      "0o7",
      "Infinity",
      "-Infinity",
      "NaN",
      "",
      " ",
      "-",
      ".",
      "1e",
      "1,000",
      "1_000",
      "1e999",
    ]) {
      expect(parseDraftNumber(text)).toBeNull();
    }
  });
  it("treats a non-string as not a number instead of throwing", () => {
    for (const text of [undefined, null, 5]) {
      expect(parseDraftNumber(text as unknown as string)).toBeNull();
    }
  });
});

describe("getRubricBuilderCompletion", () => {
  it("is complete for a valid draft, and the decision is the rubric", () => {
    const value = withCriterion(numericDraft({ description: "How right it is", step: "0.5" }));
    expect(getRubricBuilderCompletion(value)).toEqual({ status: "complete" });
    expect(getRubricBuilderDecision(value)).toEqual({
      id: "rubric-1",
      criteria: [
        {
          id: "accuracy",
          kind: "numeric",
          label: "Accuracy",
          description: "How right it is",
          min: 1,
          max: 5,
          step: 0.5,
          direction: "higher-is-better",
          weight: 1,
          required: true,
          allowNotApplicable: false,
        },
      ],
    });
  });

  it("reports a blank min once, as not-a-number, and no non-finite-bound", () => {
    const value = withCriterion(numericDraft({ min: "" }));
    const issues = invalid(getRubricBuilderCompletion(value));
    expect(
      issues
        .filter((i) => i.criterionKey === value.criteria[0].key)
        .map((i) => [i.code, i.field, i.message]),
    ).toEqual([["not-a-number", "min", NUMBER_MESSAGE]]);
    expect(getRubricBuilderDecision(value)).toBeNull();
  });

  it("reports a min of '-' once while the other fields stay valid", () => {
    const value = withCriterion(numericDraft({ min: "-" }));
    expect(invalid(getRubricBuilderCompletion(value)).map((i) => [i.code, i.field])).toEqual([
      ["not-a-number", "min"],
    ]);
  });

  it("reports both bounds when both are blank, each as not-a-number only", () => {
    const value = withCriterion(numericDraft({ min: "", max: "" }));
    expect(
      invalid(getRubricBuilderCompletion(value)).map((i) => [i.code, i.field]),
    ).toEqual([
      ["not-a-number", "min"],
      ["not-a-number", "max"],
    ]);
  });

  it("reports the Yes and No scores apart, whatever is wrong with each", () => {
    const reported = (trueScore: string, falseScore: string) =>
      invalid(
        getRubricBuilderCompletion(
          withCriterion(booleanDraft({ scored: true, trueScore, falseScore })),
        ),
      ).map((i) => [i.code, i.field]);
    expect(reported("5", "-1")).toEqual([
      ["mapping-out-of-range", "true-score"],
      ["mapping-out-of-range", "false-score"],
    ]);
    // A blank score used to hide the other one.
    expect(reported("", "9")).toEqual([
      ["not-a-number", "true-score"],
      ["mapping-out-of-range", "false-score"],
    ]);
  });

  it("reports a hex weight as not-a-number and keeps the typed text", () => {
    const value = withCriterion(numericDraft({ weight: "0x10" }));
    expect(invalid(getRubricBuilderCompletion(value)).map((i) => [i.code, i.field])).toEqual([
      ["not-a-number", "weight"],
    ]);
    expect(value.criteria[0].weight).toBe("0x10");
  });

  it("reports '1,000' and '1e999' as not-a-number, and accepts ' 4 ' as 4", () => {
    for (const bad of ["1,000", "1e999"]) {
      const value = withCriterion(numericDraft({ max: bad }));
      expect(invalid(getRubricBuilderCompletion(value)).map((i) => [i.code, i.field])).toEqual([
        ["not-a-number", "max"],
      ]);
    }
    const spaced = withCriterion(numericDraft({ max: " 4 " }));
    expect(getRubricBuilderCompletion(spaced)).toEqual({ status: "complete" });
    expect(getRubricBuilderDecision(spaced)?.criteria[0]).toMatchObject({ max: 4 });
    expect(spaced.criteria[0]).toMatchObject({ max: " 4 " });
  });

  it("passes a scorer rejection through with the criterion, field and item", () => {
    const base = numericDraft();
    const value = withCriterion({
      ...base,
      max: "1",
      anchors: [
        { ...newAnchorDraft(), value: "9", label: "High" },
        { ...newAnchorDraft(), value: "1", label: "" },
      ],
    });
    const issues = invalid(getRubricBuilderCompletion(value));
    expect(issues.map((i) => [i.code, i.field, i.itemKey])).toEqual([
      ["max-not-above-min", "max", null],
      ["invalid-anchor", "anchor-value", (value.criteria[0] as Numeric).anchors[0].key],
      ["empty-label", "anchor-label", (value.criteria[0] as Numeric).anchors[1].key],
    ]);
    expect(issues.every((i) => i.criterionKey === base.key)).toBe(true);
  });

  it("marks each blank id on its own criterion", () => {
    const a = numericDraft({ id: "", label: "A" });
    const b = numericDraft({ id: "", label: "B" });
    const issues = invalid(getRubricBuilderCompletion(withCriteria([a, b])));
    expect(issues.map((i) => [i.code, i.criterionKey, i.field])).toEqual([
      ["empty-criterion-id", a.key, "id"],
      ["empty-criterion-id", b.key, "id"],
    ]);
  });

  it("maps rubric-level issues with no criterion", () => {
    const issues = invalid(
      getRubricBuilderCompletion({ id: "  ", label: "", criteria: [] }),
    );
    expect(issues.map((i) => [i.code, i.criterionKey, i.field])).toEqual([
      ["empty-rubric-id", null, "rubric-id"],
      ["no-criteria", null, null],
    ]);
  });

  it("needs a typed rubric id", () => {
    const issues = invalid(
      getRubricBuilderCompletion({ ...withCriterion(numericDraft()), id: "" }),
    );
    expect(issues.map((i) => i.code)).toEqual(["empty-rubric-id"]);
  });

  it("marks both criteria when two share an id", () => {
    const a = numericDraft({ id: "dup", label: "A" });
    const b = numericDraft({ id: "dup", label: "B" });
    const issues = invalid(getRubricBuilderCompletion(withCriteria([a, b])));
    expect(issues.map((i) => [i.code, i.criterionKey, i.field])).toEqual([
      ["duplicate-criterion-id", a.key, "id"],
      ["duplicate-criterion-id", b.key, "id"],
    ]);
  });

  it("marks both options when two share a value, and not a blank value as a duplicate", () => {
    const base = categoricalDraft();
    const options = [
      { ...base.options[0], value: "x" },
      { ...base.options[1], value: "x" },
      { ...newOptionDraft(), value: "", label: "Third" },
    ];
    const issues = invalid(
      getRubricBuilderCompletion(withCriterion({ ...base, options })),
    );
    expect(issues.map((i) => [i.code, i.itemKey])).toEqual([
      ["duplicate-option-value", options[0].key],
      ["duplicate-option-value", options[1].key],
      ["empty-option-value", options[2].key],
    ]);
  });

  it("converts a boolean with blank labels to one with no labels or scores", () => {
    const value = withCriterion(booleanDraft({ trueScore: "x" }));
    expect(getRubricBuilderCompletion(value)).toEqual({ status: "complete" });
    const criterion = getRubricBuilderDecision(value)?.criteria[0];
    expect(criterion).toBeDefined();
    expect(criterion).not.toHaveProperty("labels");
    expect(criterion).not.toHaveProperty("descriptions");
    expect(criterion).not.toHaveProperty("scores");
  });

  it("passes both boolean labels when one is typed, so the blank one is reported", () => {
    const value = withCriterion(booleanDraft({ trueLabel: "Yes, polite" }));
    expect(invalid(getRubricBuilderCompletion(value)).map((i) => [i.code, i.field])).toEqual([
      ["empty-label", "false-label"],
    ]);
  });

  it("keeps per-side boolean descriptions and scores", () => {
    const value = withCriterion(
      booleanDraft({
        trueLabel: "Polite",
        falseLabel: "Rude",
        trueDescription: "Says please.",
        scored: true,
        trueScore: "1",
        falseScore: "0.25",
      }),
    );
    expect(getRubricBuilderDecision(value)?.criteria[0]).toMatchObject({
      labels: { true: "Polite", false: "Rude" },
      descriptions: { true: "Says please." },
      scores: { true: 1, false: 0.25 },
    });
  });

  it("reports both boolean scores that fail to parse, each on its own field", () => {
    const value = withCriterion(
      booleanDraft({ scored: true, trueScore: "", falseScore: "abc" }),
    );
    expect(invalid(getRubricBuilderCompletion(value)).map((i) => [i.code, i.field])).toEqual([
      ["not-a-number", "true-score"],
      ["not-a-number", "false-score"],
    ]);
  });

  it("puts a score on every categorical option when scored, and on none otherwise", () => {
    const base = categoricalDraft();
    const options = [
      { ...base.options[0], score: "1" },
      { ...base.options[1], score: "0" },
    ];
    const scored = getRubricBuilderDecision(withCriterion({ ...base, options, scored: true }));
    expect(scored?.criteria[0]).toMatchObject({
      options: [
        { value: "warm", label: "Warm", score: 1 },
        { value: "flat", label: "Flat", score: 0 },
      ],
    });
    const unscored = getRubricBuilderDecision(withCriterion({ ...base, options, scored: false }));
    for (const option of (unscored?.criteria[0] as unknown as { options: object[] }).options) {
      expect(option).not.toHaveProperty("score");
    }
  });

  it("reports an unparseable option score on that option", () => {
    const base = categoricalDraft();
    const options = [
      { ...base.options[0], score: "1" },
      { ...base.options[1], score: "" },
    ];
    const issues = invalid(
      getRubricBuilderCompletion(withCriterion({ ...base, options, scored: true })),
    );
    expect(issues.map((i) => [i.code, i.field, i.itemKey])).toEqual([
      ["not-a-number", "option-score", options[1].key],
    ]);
  });

  it("omits an empty description, a blank step and a blank rubric label", () => {
    const value = withCriterion(numericDraft());
    const rubric = getRubricBuilderDecision(value);
    expect(rubric).not.toHaveProperty("label");
    expect(rubric?.criteria[0]).not.toHaveProperty("description");
    expect(rubric?.criteria[0]).not.toHaveProperty("step");
    expect(rubric?.criteria[0]).not.toHaveProperty("anchors");
    const labelled = getRubricBuilderDecision({ ...value, label: "Helpfulness" });
    expect(labelled).toMatchObject({ label: "Helpfulness" });
  });

  it("reports a step that doesn't parse, and one that isn't above 0", () => {
    expect(
      invalid(getRubricBuilderCompletion(withCriterion(numericDraft({ step: "abc" })))).map(
        (i) => [i.code, i.field],
      ),
    ).toEqual([["not-a-number", "step"]]);
    expect(
      invalid(getRubricBuilderCompletion(withCriterion(numericDraft({ step: "0" })))).map(
        (i) => [i.code, i.field],
      ),
    ).toEqual([["invalid-step", "step"]]);
  });

  it("reports an anchor value that doesn't parse once", () => {
    const anchor = { ...newAnchorDraft(), value: "x", label: "Low" };
    const issues = invalid(
      getRubricBuilderCompletion(withCriterion(numericDraft({ anchors: [anchor] }))),
    );
    expect(issues.map((i) => [i.code, i.field, i.itemKey])).toEqual([
      ["not-a-number", "anchor-value", anchor.key],
    ]);
  });

  it("treats ids that name Object.prototype members as ordinary ids", () => {
    const ids = ["constructor", "toString", "__proto__", "hasOwnProperty"];
    const rubric: Rubric = {
      id: "proto-ids",
      criteria: ids.map((id) => ({
        id,
        kind: "numeric",
        label: id,
        min: 0,
        max: 1,
        direction: "higher-is-better",
      })),
    };
    const value = rubricToBuilderValue(rubric);
    for (const criterion of value.criteria) expect(isIdLocked(value, criterion.key)).toBe(true);
    expect(getRubricBuilderCompletion(value)).toEqual({ status: "complete" });
    expect(getRubricBuilderDecision(value)?.criteria.map((c) => c.id)).toEqual(ids);

    const twice: Rubric = {
      id: "twice",
      criteria: [rubric.criteria[0], rubric.criteria[0]],
    };
    const dup = rubricToBuilderValue(twice);
    for (const criterion of dup.criteria) expect(isIdLocked(dup, criterion.key)).toBe(false);
    expect(
      invalid(getRubricBuilderCompletion(dup)).map((i) => [i.code, i.criterionKey]),
    ).toEqual([
      ["duplicate-criterion-id", dup.criteria[0].key],
      ["duplicate-criterion-id", dup.criteria[1].key],
    ]);
  });

  it("treats option values that name Object.prototype members as ordinary values", () => {
    const rubric: Rubric = {
      id: "proto-options",
      criteria: [
        {
          id: "pick",
          kind: "categorical",
          label: "Pick",
          options: ["constructor", "toString", "hasOwnProperty"].map((value) => ({
            value,
            label: value,
          })),
        },
      ],
    };
    const value = rubricToBuilderValue(rubric);
    const criterion = value.criteria[0] as Categorical;
    for (const option of criterion.options) {
      expect(isOptionValueLocked(criterion, option.key)).toBe(true);
    }
    expect(getRubricBuilderCompletion(value)).toEqual({ status: "complete" });
  });

  it("treats a non-string draft field as blank instead of throwing", () => {
    const noWeight = withCriterion({
      ...numericDraft(),
      weight: undefined as unknown as string,
    });
    expect(invalid(getRubricBuilderCompletion(noWeight)).map((i) => [i.code, i.field])).toEqual([
      ["not-a-number", "weight"],
    ]);
    const noLabel = withCriterion({ ...numericDraft(), label: null as unknown as string });
    expect(invalid(getRubricBuilderCompletion(noLabel)).map((i) => [i.code, i.field])).toEqual([
      ["empty-label", "label"],
    ]);
    const noDescription = withCriterion({
      ...numericDraft(),
      description: 5 as unknown as string,
      step: undefined as unknown as string,
    });
    expect(getRubricBuilderCompletion(noDescription)).toEqual({ status: "complete" });
    const noRubricId = { ...withCriterion(numericDraft()), id: undefined as unknown as string };
    expect(invalid(getRubricBuilderCompletion(noRubricId)).map((i) => i.code)).toEqual([
      "empty-rubric-id",
    ]);
  });

  it("returns a decision exactly when the draft is complete", () => {
    const drafts: RubricBuilderValue[] = [
      emptyRubricBuilderValue(),
      {
        id: "r",
        label: "",
        criteria: [
          newCriterionDraft("numeric"),
          newCriterionDraft("boolean"),
          newCriterionDraft("categorical"),
        ],
      },
      ...validFixtures.map(([, rubric]) => rubricToBuilderValue(rubric)),
      rubricToBuilderValue(invalidRubric),
      withCriterion(numericDraft({ min: "" })),
      withCriterion(numericDraft({ weight: "0x10" })),
      withCriterion(numericDraft({ weight: "-1" })),
      withCriteria([numericDraft({ id: "a" }), numericDraft({ id: "a" })]),
      withCriteria([]),
      withCriterion(booleanDraft({ trueLabel: "Yes" })),
      withCriterion(booleanDraft({ scored: true, trueScore: "2" })),
      withCriterion(categoricalDraft({ scored: true })),
      withCriterion(categoricalDraft()),
      withCriteria([numericDraft({ id: "a", idLocked: true }), numericDraft({ id: "a", idLocked: true })]),
      withCriterion({ ...categoricalDraft(), options: lockedPair() }),
      ...untypedDrafts(),
    ];
    for (const draft of drafts) {
      const decision = getRubricBuilderDecision(draft);
      expect(decision !== null).toBe(getRubricBuilderCompletion(draft).status === "complete");
      if (decision !== null) expect(validateRubric(decision)).toEqual({ valid: true });
    }
  });
});

describe("getWeightShares", () => {
  it("computes weight shares without overflow", () => {
    const max = String(Number.MAX_VALUE);
    expect([...getWeightShares(withWeights([max, max])).values()]).toEqual([0.5, 0.5]);
    expect([...getWeightShares(withWeights([max, "0"])).values()]).toEqual([1, 0]);
    expect([...getWeightShares(withWeights(["1", "1", "2"])).values()]).toEqual([0.25, 0.25, 0.5]);
    expect([...getWeightShares(withWeights(["0", "0"])).values()]).toEqual([null, null]);
    expect([...getWeightShares(withWeights(["2", "-1"])).values()]).toEqual([1, null]);
  });

  it("leaves an unscored boolean criterion out of the shares", () => {
    expect(
      [
        ...getWeightShares(
          withCriteria([numericDraft({ weight: "2" }), booleanDraft({ weight: "3" })]),
        ).values(),
      ],
    ).toEqual([1, null]);
  });

  it("counts a scored boolean and a scored categorical criterion", () => {
    const shares = [
      ...getWeightShares(
        withCriteria([
          numericDraft({ weight: "2" }),
          booleanDraft({ weight: "1", scored: true }),
          categoricalDraft({ weight: "1", scored: true }),
          categoricalDraft({ weight: "5", scored: false }),
        ]),
      ).values(),
    ];
    expect(shares).toEqual([0.5, 0.25, 0.25, null]);
  });

  it("keys the shares by criterion key and gives a counted zero weight a share of 0", () => {
    const value = withWeights(["0", "3", "abc"]);
    const shares = getWeightShares(value);
    expect(value.criteria.map((c) => shares.get(c.key))).toEqual([0, 1, null]);
  });
});

describe("locking", () => {
  it("leaves duplicate incoming ids unlocked and unique ones locked", () => {
    const rubric: Rubric = {
      id: "r",
      criteria: [
        { id: "dup", kind: "numeric", label: "A", min: 0, max: 1, direction: "higher-is-better" },
        { id: "dup", kind: "numeric", label: "B", min: 0, max: 1, direction: "higher-is-better" },
        { id: "unique", kind: "numeric", label: "C", min: 0, max: 1, direction: "higher-is-better" },
        { id: "", kind: "numeric", label: "D", min: 0, max: 1, direction: "higher-is-better" },
      ],
    };
    const value = rubricToBuilderValue(rubric);
    expect(value.criteria.map((c) => isIdLocked(value, c.key))).toEqual([false, false, true, false]);
    expect(value.criteria.every((c) => c.origin === "existing")).toBe(true);
  });

  it("leaves a duplicate or blank incoming option value unlocked", () => {
    const rubric: Rubric = {
      id: "r",
      criteria: [
        {
          id: "c",
          kind: "categorical",
          label: "C",
          options: [
            { value: "a", label: "A" },
            { value: "a", label: "A again" },
            { value: "b", label: "B" },
            { value: "", label: "Blank" },
          ],
        },
      ],
    };
    const criterion = rubricToBuilderValue(rubric).criteria[0] as Categorical;
    expect(criterion.options.map((o) => isOptionValueLocked(criterion, o.key))).toEqual([
      false,
      false,
      true,
      false,
    ]);
  });

  it("keeps an existing id locked when a new criterion copies it", () => {
    const loaded = rubricToBuilderValue({
      id: "r",
      criteria: [
        { id: "accuracy", kind: "numeric", label: "Accuracy", min: 1, max: 5, direction: "higher-is-better" },
      ],
    });
    const copy = numericDraft({ id: "accuracy", label: "Copy" });
    const value: RubricBuilderValue = { ...loaded, criteria: [...loaded.criteria, copy] };
    expect(isIdLocked(value, loaded.criteria[0].key)).toBe(true);
    expect(isIdLocked(value, copy.key)).toBe(false);
    expect(
      invalid(getRubricBuilderCompletion(value)).map((i) => [i.code, i.criterionKey, i.field]),
    ).toEqual([["duplicate-criterion-id", copy.key, "id"]]);
  });

  it("marks the new one when the new criterion comes first", () => {
    const loaded = rubricToBuilderValue({
      id: "r",
      criteria: [
        { id: "accuracy", kind: "numeric", label: "Accuracy", min: 1, max: 5, direction: "higher-is-better" },
      ],
    });
    const copy = numericDraft({ id: "accuracy", label: "Copy" });
    const value: RubricBuilderValue = { ...loaded, criteria: [copy, ...loaded.criteria] };
    expect(
      invalid(getRubricBuilderCompletion(value)).map((i) => [i.code, i.criterionKey]),
    ).toEqual([["duplicate-criterion-id", copy.key]]);
  });

  it("keeps an existing option value locked when a new option copies it", () => {
    const loaded = rubricToBuilderValue(supportReplyRubric);
    const tone = loaded.criteria.find((c) => c.id === "tone") as Categorical;
    const copy = { ...newOptionDraft(), value: "warm", label: "Warm again" };
    const edited: Categorical = { ...tone, options: [...tone.options, copy] };
    const value: RubricBuilderValue = {
      ...loaded,
      criteria: loaded.criteria.map((c) => (c.key === tone.key ? edited : c)),
    };
    const warm = tone.options.find((o) => o.value === "warm");
    expect(isOptionValueLocked(edited, warm?.key ?? "")).toBe(true);
    expect(isOptionValueLocked(edited, copy.key)).toBe(false);
    expect(
      invalid(getRubricBuilderCompletion(value))
        .filter((i) => i.code === "duplicate-option-value")
        .map((i) => i.itemKey),
    ).toEqual([copy.key]);
  });

  it("doesn't count whitespace-only option values as duplicates of each other", () => {
    const options = [
      { ...newOptionDraft(), value: " ", label: "A" },
      { ...newOptionDraft(), value: "  ", label: "B" },
      { ...newOptionDraft(), value: " ", label: "C" },
    ];
    const value: RubricBuilderValue = {
      id: "r",
      label: "",
      criteria: [{ ...newCriterionDraft("categorical"), id: "tone", label: "Tone", options } as CriterionDraft],
    };
    // Blank values are the scorer's to judge. They are not "the same value twice".
    const completion = getRubricBuilderCompletion(value);
    const codes = completion.status === "invalid" ? completion.issues.map((i) => i.code) : [];
    expect(codes).not.toContain("duplicate-option-value");
  });

  it("never unlocks from the current draft: changing a locked criterion's id leaves it locked", () => {
    const loaded = rubricToBuilderValue(decimalRubric);
    const key = loaded.criteria[0].key;
    const edited: RubricBuilderValue = {
      ...loaded,
      criteria: [{ ...loaded.criteria[0], id: "something-else" }],
    };
    expect(edited.criteria[0].id).toBe("something-else");
    expect(isIdLocked(edited, key)).toBe(true);
    expect(isIdLocked(edited, "no-such-key")).toBe(false);
  });

  it("marks every carrier of a duplicate id when all of them are locked", () => {
    const a = numericDraft({ id: "a", label: "A", idLocked: true });
    const b = numericDraft({ id: "a", label: "B", idLocked: true });
    expect(
      invalid(getRubricBuilderCompletion(withCriteria([a, b]))).map((i) => [i.code, i.criterionKey]),
    ).toEqual([
      ["duplicate-criterion-id", a.key],
      ["duplicate-criterion-id", b.key],
    ]);
    expect(getRubricBuilderDecision(withCriteria([a, b]))).toBeNull();
  });

  it("marks every carrier of a duplicate option value when all of them are locked", () => {
    const options = lockedPair();
    const value = withCriterion({ ...categoricalDraft(), options });
    expect(invalid(getRubricBuilderCompletion(value)).map((i) => [i.code, i.itemKey])).toEqual([
      ["duplicate-option-value", options[0].key],
      ["duplicate-option-value", options[1].key],
    ]);
    expect(getRubricBuilderDecision(value)).toBeNull();
  });
});

describe("untyped drafts", () => {
  it("never throws, and never completes for a shape the scorer rejects", () => {
    for (const draft of untypedDrafts()) {
      expect(getRubricBuilderCompletion(draft).status).toBe("invalid");
      expect(getRubricBuilderDecision(draft)).toBeNull();
      expect(() => getWeightShares(draft)).not.toThrow();
    }
  });
  it("gives an unknown kind and a null entry an explicit issue", () => {
    const unknown = getRubricBuilderCompletion({
      id: "r",
      label: "",
      criteria: [{ ...numericDraft(), kind: "sparkly" }] as unknown as readonly CriterionDraft[],
    });
    // On the Type field, not as a choice with too few options.
    expect(invalid(unknown).map(({ code, field }) => ({ code, field }))).toEqual([
      { code: "invalid-kind", field: "kind" },
    ]);
    const nulled = getRubricBuilderCompletion({
      id: "r",
      label: "",
      criteria: [null] as unknown as readonly CriterionDraft[],
    });
    expect(invalid(nulled).map((i) => i.code)).toEqual(["empty-criterion-id", "empty-label"]);
  });
  it("reads a non-array anchors or options as empty", () => {
    const crit = numericDraft({ anchors: undefined as unknown as readonly [] });
    expect(getRubricBuilderCompletion(withCriterion(crit))).toEqual({ status: "complete" });
    const cat = categoricalDraft({ options: undefined as unknown as readonly [] });
    expect(invalid(getRubricBuilderCompletion(withCriterion(cat))).map((i) => i.code)).toEqual([
      "too-few-options",
    ]);
  });
  it("isIdLocked and isOptionValueLocked don't throw on bad containers", () => {
    expect(isIdLocked({ id: "", label: "", criteria: undefined as unknown as readonly [] }, "k")).toBe(false);
    expect(
      isOptionValueLocked({ ...categoricalDraft(), options: undefined as unknown as readonly [] }, "k"),
    ).toBe(false);
  });
});

describe("loading edge cases", () => {
  it("reports a value that isn't an object as an incomplete rubric", () => {
    for (const nothing of [null, undefined, 5] as unknown as RubricBuilderValue[]) {
      expect(invalid(getRubricBuilderCompletion(nothing)).map((i) => i.code)).toEqual(["empty-rubric-id", "no-criteria"]);
      expect(getRubricBuilderDecision(nothing)).toBeNull();
    }
  });

  it("treats boolean scores: null as absent", () => {
    const rubric = {
      id: "r",
      criteria: [{ id: "b", kind: "boolean", label: "B", scores: null }],
    } as unknown as Rubric;
    const criterion = rubricToBuilderValue(rubric).criteria[0] as Boolean;
    expect(criterion).toMatchObject({ scored: false, trueScore: "1", falseScore: "0" });
  });
  it("loads a partly mapped categorical as scored, so the blank score shows as not-a-number", () => {
    const rubric: Rubric = {
      id: "r",
      criteria: [
        {
          id: "c",
          kind: "categorical",
          label: "C",
          options: [
            { value: "a", label: "A", score: 1 },
            { value: "b", label: "B" },
          ],
        },
      ],
    };
    const value = rubricToBuilderValue(rubric);
    const criterion = value.criteria[0] as Categorical;
    expect(criterion.scored).toBe(true);
    expect(invalid(getRubricBuilderCompletion(value)).map((i) => [i.code, i.field, i.itemKey])).toEqual([
      ["not-a-number", "option-score", criterion.options[1].key],
    ]);
  });
  it("treats an option value '__proto__' as an ordinary value", () => {
    const rubric: Rubric = {
      id: "r",
      criteria: [
        {
          id: "c",
          kind: "categorical",
          label: "C",
          options: [
            { value: "__proto__", label: "Proto" },
            { value: "other", label: "Other" },
          ],
        },
      ],
    };
    const value = rubricToBuilderValue(rubric);
    const criterion = value.criteria[0] as Categorical;
    expect(criterion.options.map((o) => isOptionValueLocked(criterion, o.key))).toEqual([true, true]);
    expect(getRubricBuilderDecision(value)).toEqual(withDefaults(rubric));
  });
});

describe("createDraftKey", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("falls back to a counter when crypto.randomUUID is missing", () => {
    vi.stubGlobal("crypto", undefined);
    const a = createDraftKey();
    const b = createDraftKey();
    expect(a).toMatch(/^draft-\d+$/);
    expect(b).toMatch(/^draft-\d+$/);
    expect(a).not.toBe(b);
  });
  // Next.js fails a build that reads a random value while it prerenders a page.
  it("never asks for a random value on the server, and marks the keys it makes there", () => {
    const randomUUID = vi.fn(() => "fixed-uuid");
    vi.stubGlobal("crypto", { randomUUID });
    vi.stubGlobal("window", undefined);
    const keys = [createDraftKey(), createDraftKey()];
    emptyRubricBuilderValue();
    expect(randomUUID).not.toHaveBeenCalled();
    expect(new Set(keys).size).toBe(2);
    // A browser without randomUUID counts too, so the two can't share a prefix.
    for (const key of keys) expect(key).toMatch(/^server-draft-\d+$/);
  });

  it("uses randomUUID when there is one", () => {
    vi.stubGlobal("crypto", { randomUUID: () => "fixed-uuid" });
    expect(createDraftKey()).toBe("fixed-uuid");
  });
});

describe("rubricToBuilderValue", () => {
  it("round-trips every valid fixture rubric", () => {
    for (const [, rubric] of validFixtures) {
      const decision = getRubricBuilderDecision(rubricToBuilderValue(rubric));
      expect(decision).toEqual(withDefaults(rubric));
    }
  });

  it("writes every number with String(n), including exponent forms", () => {
    const rubric: Rubric = {
      id: "r",
      criteria: [
        {
          id: "big",
          kind: "numeric",
          label: "Big",
          min: 0,
          max: 1e21,
          direction: "lower-is-better",
          step: 0.5,
          weight: 2,
        },
      ],
    };
    const value = rubricToBuilderValue(rubric);
    expect(value.criteria[0]).toMatchObject({ min: "0", max: "1e+21", step: "0.5", weight: "2" });
    expect(getRubricBuilderDecision(value)?.criteria[0]).toMatchObject({ max: 1e21, step: 0.5 });
  });

  it("sets scored from the mapping", () => {
    const value = rubricToBuilderValue(supportReplyRubric);
    const byId = (id: string) => value.criteria.find((c) => c.id === id);
    expect(byId("greeting")).toMatchObject({ kind: "boolean", scored: true });
    expect(byId("tone")).toMatchObject({ kind: "categorical", scored: true });
    const unmapped = rubricToBuilderValue(unmappedRubric);
    expect(unmapped.criteria[1]).toMatchObject({ kind: "categorical", scored: false });
    expect(unmapped.criteria[2]).toMatchObject({ kind: "boolean", scored: false });
  });

  it("marks existing options and anchors as such, with locked values", () => {
    const value = rubricToBuilderValue(supportReplyRubric);
    const tone = value.criteria.find((c) => c.id === "tone") as Categorical;
    expect(tone.options.map((o) => [o.origin, o.valueLocked])).toEqual([
      ["existing", true],
      ["existing", true],
      ["existing", true],
    ]);
    expect(tone.options[1]).toMatchObject({ value: "neutral", score: "0.6" });
  });
});

describe("slugFromLabel", () => {
  it("lowercases, joins runs with a hyphen and trims", () => {
    expect(slugFromLabel("Factual accuracy (strict)")).toBe("factual-accuracy-strict");
    expect(slugFromLabel("  --Hello,   World!!  ")).toBe("hello-world");
    expect(slugFromLabel("")).toBe("");
    expect(slugFromLabel("日本語")).toBe("");
  });
  it("cuts to 64 characters", () => {
    expect(slugFromLabel("a".repeat(100))).toBe("a".repeat(64));
  });
  it("trims a hyphen the cut leaves at the end", () => {
    expect(slugFromLabel(`${"a".repeat(63)} b`)).toBe("a".repeat(63));
  });
});
