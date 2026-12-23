import { describe, expect, it } from "vitest";

import {
  compareRubricRevisions,
  getRubricBuilderDecision,
  rubricToBuilderValue,
} from "@/registry/evalcn/ui/rubric-builder-state";
import {
  validateRubric,
  type Rubric,
  type RubricCriterion,
  type RubricIssue,
} from "@/registry/evalcn/ui/rubric-scorer-scoring";
import { supportReplyRubric } from "@/fixtures/rubrics";

const accuracy = {
  id: "accuracy",
  label: "Accuracy",
  kind: "numeric",
  min: 1,
  max: 5,
  direction: "higher-is-better",
} as const;
const tone = {
  id: "tone",
  label: "Tone",
  kind: "categorical",
  options: [
    { value: "warm", label: "Warm", score: 1 },
    { value: "flat", label: "Flat", score: 0 },
    { value: "neutral", label: "Neutral", score: 0.5 },
  ],
} as const;
const previous: Rubric = { id: "helpfulness-v1", criteria: [accuracy, tone] };
const revise = (criteria: Rubric["criteria"]): Rubric => ({ ...previous, criteria });

function compared(result: ReturnType<typeof compareRubricRevisions>) {
  if (result.status !== "compared") throw new Error("expected compared");
  return result;
}
const breaking = (r: ReturnType<typeof compareRubricRevisions>) => compared(r).breakingChanges;
const nonBreaking = (r: ReturnType<typeof compareRubricRevisions>) => compared(r).nonBreakingChanges;
const codes = (r: ReturnType<typeof compareRubricRevisions>) =>
  [...breaking(r), ...nonBreaking(r)].map((c) => c.code);
const same = {
  status: "compared",
  comparable: true,
  breakingChanges: [],
  nonBreakingChanges: [],
};

function invalidIssues(validation: ReturnType<typeof validateRubric>): readonly RubricIssue[] {
  if (validation.valid) throw new Error("expected invalid");
  return validation.issues;
}

describe("compareRubricRevisions", () => {
  it("calls a widened range a breaking criterion-score change", () => {
    expect(compareRubricRevisions(previous, revise([{ ...accuracy, max: 10 }, tone]))).toEqual({
      status: "compared",
      comparable: false,
      breakingChanges: [
        {
          code: "range-changed",
          criterionId: "accuracy",
          scope: "criterion-score",
          message: "Accuracy's range changed from 1-5 to 1-10.",
        },
      ],
      nonBreakingChanges: [],
    });
  });

  it("writes a range with a negative bound with words, not a hyphen", () => {
    expect(
      breaking(compareRubricRevisions(previous, revise([{ ...accuracy, min: -5, max: 5 }, tone]))),
    ).toEqual([
      {
        code: "range-changed",
        criterionId: "accuracy",
        scope: "criterion-score",
        message: "Accuracy's range changed from 1 to 5, and is now -5 to 5.",
      },
    ]);
  });

  it("calls a direction flip breaking", () => {
    expect(
      breaking(
        compareRubricRevisions(previous, revise([{ ...accuracy, direction: "lower-is-better" }, tone])),
      ),
    ).toEqual([
      {
        code: "direction-changed",
        criterionId: "accuracy",
        scope: "criterion-score",
        message: "Accuracy's direction changed: lower is now better.",
      },
    ]);
  });

  it("scopes a weight change to the aggregate, with the default weight applied", () => {
    expect(breaking(compareRubricRevisions(previous, revise([{ ...accuracy, weight: 2 }, tone])))).toEqual([
      {
        code: "weight-changed",
        criterionId: "accuracy",
        scope: "aggregate",
        message: "Accuracy's weight changed from 1 to 2.",
      },
    ]);
    expect(compareRubricRevisions(previous, revise([{ ...accuracy, weight: 1 }, tone]))).toEqual(same);
    expect(compareRubricRevisions(previous, revise([{ ...accuracy, weight: undefined }, tone]))).toEqual(same);
  });

  it("keeps a label-only change comparable", () => {
    expect(
      compareRubricRevisions(previous, revise([{ ...accuracy, label: "Factual accuracy" }, tone])),
    ).toEqual({
      status: "compared",
      comparable: true,
      breakingChanges: [],
      nonBreakingChanges: [
        {
          code: "wording-changed",
          criterionId: "accuracy",
          scope: "presentation",
          message: "Factual accuracy's wording changed.",
        },
      ],
    });
  });

  it("reports the invalid side, previous first", () => {
    const blank: Rubric = { ...previous, id: "" };
    expect(compareRubricRevisions(blank, previous)).toMatchObject({ status: "invalid", side: "previous" });
    expect(compareRubricRevisions(blank, blank)).toMatchObject({ status: "invalid", side: "previous" });
    expect(compareRubricRevisions(previous, blank)).toEqual({
      status: "invalid",
      side: "next",
      issues: invalidIssues(validateRubric(blank)),
    });
  });

  it("doesn't break on a step change, because the scorer never checks the step", () => {
    const r = compareRubricRevisions(previous, revise([{ ...accuracy, step: 0.5 }, tone]));
    expect(r).toMatchObject({ comparable: true });
    expect(nonBreaking(r)).toEqual([
      {
        code: "step-changed",
        criterionId: "accuracy",
        scope: "presentation",
        message: "Accuracy's step changed from 1 to 0.5.",
      },
    ]);
  });

  it("doesn't break on an added option, because each option's score stands alone", () => {
    const withCurt = {
      ...tone,
      options: [...tone.options, { value: "curt", label: "Curt", score: 0.25 }],
    };
    expect(nonBreaking(compareRubricRevisions(previous, revise([accuracy, withCurt])))).toEqual([
      {
        code: "option-added",
        criterionId: "tone",
        optionValue: "curt",
        scope: "presentation",
        message: "Tone has a new option, Curt.",
      },
    ]);
    expect(compareRubricRevisions(previous, revise([accuracy, withCurt]))).toMatchObject({
      comparable: true,
    });
  });

  it("breaks on a removed option, a changed option score and a disallowed not-applicable", () => {
    const withoutFlat = { ...tone, options: [tone.options[0], tone.options[2]] };
    expect(breaking(compareRubricRevisions(previous, revise([accuracy, withoutFlat])))).toEqual([
      {
        code: "option-removed",
        criterionId: "tone",
        optionValue: "flat",
        scope: "criterion-score",
        message: "Tone's option Flat was removed.",
      },
    ]);
    const flatMoved = {
      ...tone,
      options: [tone.options[0], { ...tone.options[1], score: 0.25 }, tone.options[2]],
    };
    expect(breaking(compareRubricRevisions(previous, revise([accuracy, flatMoved])))).toEqual([
      {
        code: "score-changed",
        criterionId: "tone",
        optionValue: "flat",
        scope: "criterion-score",
        message: "Tone's score for Flat changed from 0 to 0.25.",
      },
    ]);
    const na = revise([{ ...accuracy, allowNotApplicable: true }, tone]);
    expect(breaking(compareRubricRevisions(na, previous))).toEqual([
      {
        code: "not-applicable-removed",
        criterionId: "accuracy",
        scope: "criterion-score",
        message: "Accuracy no longer allows not applicable.",
      },
    ]);
    expect(nonBreaking(compareRubricRevisions(previous, na))).toEqual([
      {
        code: "not-applicable-added",
        criterionId: "accuracy",
        scope: "presentation",
        message: "Accuracy now allows not applicable.",
      },
    ]);
    expect(compareRubricRevisions(previous, na)).toMatchObject({ comparable: true });
  });

  it("classifies added criteria by whether they can join the aggregate", () => {
    const wordCount = { ...accuracy, id: "words", label: "Words" };
    expect(breaking(compareRubricRevisions(previous, revise([accuracy, tone, wordCount])))).toEqual([
      {
        code: "scored-criterion-added",
        criterionId: "words",
        scope: "aggregate",
        message: "Words was added, and it counts toward the score.",
      },
    ]);
    const unscoredBool = { id: "polite", label: "Polite", kind: "boolean" } as const;
    const zeroWeight = { ...wordCount, weight: 0 };
    const unmapped = {
      id: "topic",
      label: "Topic",
      kind: "categorical",
      options: [
        { value: "a", label: "A" },
        { value: "b", label: "B" },
      ],
    } as const;
    for (const [added, label] of [
      [unscoredBool, "Polite"],
      [zeroWeight, "Words"],
      [unmapped, "Topic"],
    ] as const) {
      const r = compareRubricRevisions(previous, revise([accuracy, tone, added]));
      expect(r).toMatchObject({ comparable: true });
      expect(nonBreaking(r)).toEqual([
        {
          code: "criterion-added",
          criterionId: added.id,
          scope: "presentation",
          message: `${label} was added. It doesn't count toward the score.`,
        },
      ]);
    }
    const scoredBool = { ...unscoredBool, scores: { true: 1, false: 0 } };
    expect(codes(compareRubricRevisions(previous, revise([accuracy, tone, scoredBool])))).toEqual([
      "scored-criterion-added",
    ]);
  });

  it("reports a removed criterion as breaking", () => {
    expect(breaking(compareRubricRevisions(previous, revise([accuracy])))).toEqual([
      {
        code: "criterion-removed",
        criterionId: "tone",
        scope: "criterion-score",
        message: "Tone was removed.",
      },
    ]);
  });

  it("treats required and order changes as presentation", () => {
    const optional = compareRubricRevisions(previous, revise([{ ...accuracy, required: false }, tone]));
    expect(nonBreaking(optional)).toEqual([
      {
        code: "required-changed",
        criterionId: "accuracy",
        scope: "presentation",
        message: "Accuracy is now optional.",
      },
    ]);
    const required = compareRubricRevisions(revise([{ ...accuracy, required: false }, tone]), previous);
    expect(nonBreaking(required).map((c) => c.message)).toEqual(["Accuracy is now required."]);
    const reordered = compareRubricRevisions(previous, revise([tone, accuracy]));
    expect(reordered).toEqual({
      status: "compared",
      comparable: true,
      breakingChanges: [],
      nonBreakingChanges: [
        { code: "criteria-reordered", scope: "presentation", message: "The criteria are in a new order." },
      ],
    });
    const optionsReordered = compareRubricRevisions(
      previous,
      revise([accuracy, { ...tone, options: [tone.options[2], tone.options[0], tone.options[1]] }]),
    );
    expect(nonBreaking(optionsReordered)).toEqual([
      {
        code: "options-reordered",
        criterionId: "tone",
        scope: "presentation",
        message: "Tone's options are in a new order.",
      },
    ]);
  });

  it("doesn't call a removal or an addition a reorder", () => {
    const three = revise([accuracy, tone, { ...accuracy, id: "extra", label: "Extra", weight: 0 }]);
    expect(codes(compareRubricRevisions(previous, three))).toEqual(["criterion-added"]);
    expect(codes(compareRubricRevisions(three, previous))).toEqual(["criterion-removed"]);
  });

  it("reports rubric id and label changes first", () => {
    const r = compareRubricRevisions(previous, {
      ...previous,
      id: "helpfulness-v2",
      label: "Helpfulness",
    });
    expect(compared(r).nonBreakingChanges).toEqual([
      {
        code: "rubric-id-changed",
        scope: "presentation",
        message: "The rubric id changed from helpfulness-v1 to helpfulness-v2.",
      },
      {
        code: "rubric-label-changed",
        scope: "presentation",
        message: "The rubric's name changed.",
      },
    ]);
    expect(r).toMatchObject({ comparable: true });
  });

  it("reports a kind change with the common-field changes and no kind-specific ones", () => {
    const asBoolean = {
      id: "accuracy",
      label: "Accuracy",
      kind: "boolean",
      weight: 2,
      scores: { true: 1, false: 0 },
    } as const;
    const r = compareRubricRevisions(previous, revise([asBoolean, tone]));
    expect(breaking(r)).toEqual([
      {
        code: "kind-changed",
        criterionId: "accuracy",
        scope: "criterion-score",
        message: "Accuracy's type changed from Number scale to Yes / No.",
      },
      {
        code: "weight-changed",
        criterionId: "accuracy",
        scope: "aggregate",
        message: "Accuracy's weight changed from 1 to 2.",
      },
    ]);
    const asChoice = { ...tone, id: "accuracy", label: "Accuracy" };
    const toChoice = compareRubricRevisions(revise([asBoolean, tone]), revise([asChoice, tone]));
    expect(breaking(toChoice)[0].message).toBe("Accuracy's type changed from Yes / No to Choice.");
  });

  it("flags a boolean that gains or loses scores", () => {
    const flag = { id: "polite", label: "Polite", kind: "boolean" } as const;
    const scored = { ...flag, scores: { true: 1, false: 0 } };
    expect(breaking(compareRubricRevisions(revise([flag]), revise([scored])))).toEqual([
      {
        code: "mapping-added",
        criterionId: "polite",
        scope: "criterion-score",
        message: "Polite now counts toward the score.",
      },
    ]);
    expect(breaking(compareRubricRevisions(revise([scored]), revise([flag])))).toEqual([
      {
        code: "mapping-removed",
        criterionId: "polite",
        scope: "criterion-score",
        message: "Polite no longer counts toward the score.",
      },
    ]);
    const swapped = { ...flag, scores: { true: 0.5, false: 0 } };
    expect(breaking(compareRubricRevisions(revise([scored]), revise([swapped])))).toEqual([
      {
        code: "score-changed",
        criterionId: "polite",
        optionValue: "true",
        scope: "criterion-score",
        message: "Polite's score for Yes changed from 1 to 0.5.",
      },
    ]);
  });

  it("flags categorical options that gain or lose scores", () => {
    const bare = { ...tone, options: tone.options.map(({ value, label }) => ({ value, label })) };
    expect(codes(compareRubricRevisions(revise([tone]), revise([bare])))).toEqual(["mapping-removed"]);
    expect(codes(compareRubricRevisions(revise([bare]), revise([tone])))).toEqual(["mapping-added"]);
  });

  it("reports option wording, anchors and boolean labels as presentation", () => {
    const relabelled = {
      ...tone,
      options: [{ ...tone.options[0], label: "Friendly" }, tone.options[1], tone.options[2]],
    };
    expect(nonBreaking(compareRubricRevisions(previous, revise([accuracy, relabelled])))).toEqual([
      {
        code: "wording-changed",
        criterionId: "tone",
        optionValue: "warm",
        scope: "presentation",
        message: "The wording of Tone's option Friendly changed.",
      },
    ]);
    const anchored = {
      ...accuracy,
      anchors: [{ value: 1, label: "Poor" }],
    };
    expect(nonBreaking(compareRubricRevisions(previous, revise([anchored, tone])))).toEqual([
      {
        code: "anchors-changed",
        criterionId: "accuracy",
        scope: "presentation",
        message: "Accuracy's anchors changed.",
      },
    ]);
    const flag = { id: "polite", label: "Polite", kind: "boolean" } as const;
    expect(
      codes(
        compareRubricRevisions(revise([flag]), revise([{ ...flag, labels: { true: "Polite", false: "Rude" } }])),
      ),
    ).toEqual(["wording-changed"]);
    expect(
      compareRubricRevisions(
        revise([flag]),
        revise([{ ...flag, labels: { true: "Yes", false: "No" } }]),
      ),
    ).toEqual(same);
  });

  it("orders changes by the previous criteria, then the added ones, then the order change", () => {
    const next = revise([
      { ...accuracy, id: "brand-new", label: "Brand new" },
      { ...tone, options: [tone.options[0], { ...tone.options[1], score: 0.2 }, tone.options[2]] },
      { ...accuracy, max: 10, weight: 3 },
    ]);
    expect(codes(compareRubricRevisions(previous, next))).toEqual([
      "range-changed",
      "weight-changed",
      "score-changed",
      "scored-criterion-added",
      "criteria-reordered",
    ]);
  });

  it("orders option-level changes by the previous options, then the added ones", () => {
    const next = revise([
      accuracy,
      {
        ...tone,
        options: [
          { value: "z", label: "Z", score: 0.1 },
          { ...tone.options[2], score: 0.9 },
          { ...tone.options[0], score: 0.8 },
          { value: "y", label: "Y", score: 0.2 },
        ],
      },
    ]);
    const r = compareRubricRevisions(previous, next);
    expect(breaking(r).map((c) => [c.code, c.optionValue])).toEqual([
      ["score-changed", "warm"],
      ["score-changed", "neutral"],
      ["option-removed", "flat"],
    ]);
    expect(nonBreaking(r).map((c) => [c.code, c.optionValue])).toEqual([
      ["option-added", "z"],
      ["option-added", "y"],
      ["options-reordered", undefined],
    ]);
  });

  it("matches ids and option values that name Object.prototype members as ordinary ids", () => {
    const ids = ["constructor", "toString", "__proto__", "hasOwnProperty"];
    const make = (id: string): RubricCriterion =>
      id === "toString"
        ? {
            id,
            label: id,
            kind: "categorical",
            options: [
              { value: "toString", label: "toString", score: 1 },
              { value: "constructor", label: "constructor", score: 0 },
            ],
          }
        : { id, label: id, kind: "numeric", min: 0, max: 1, direction: "higher-is-better" };
    const all: Rubric = { id: "protos", criteria: ids.map(make) };
    expect(compareRubricRevisions(all, all)).toEqual(same);
    const noToString: Rubric = { id: "protos", criteria: ids.filter((id) => id !== "toString").map(make) };
    expect(breaking(compareRubricRevisions(all, noToString))).toEqual([
      {
        code: "criterion-removed",
        criterionId: "toString",
        scope: "criterion-score",
        message: "toString was removed.",
      },
    ]);
    const noConstructor: Rubric = { id: "protos", criteria: ids.filter((id) => id !== "constructor").map(make) };
    expect(breaking(compareRubricRevisions(noConstructor, all))).toEqual([
      {
        code: "scored-criterion-added",
        criterionId: "constructor",
        scope: "aggregate",
        message: "constructor was added, and it counts toward the score.",
      },
    ]);
    const trimmedOption: Rubric = {
      id: "protos",
      criteria: ids.map((id) =>
        id === "toString"
          ? {
              id,
              label: id,
              kind: "categorical" as const,
              options: [
                { value: "toString", label: "toString", score: 1 },
                { value: "valueOf", label: "valueOf", score: 0 },
              ],
            }
          : make(id),
      ),
    };
    expect(codes(compareRubricRevisions(all, trimmedOption))).toEqual(["option-removed", "option-added"]);
  });

  it("compares the shipped support-reply rubric with itself without changes", () => {
    expect(compareRubricRevisions(supportReplyRubric, supportReplyRubric)).toEqual(same);
  });

  it("compares a rubric with itself through conversion, whitespace-only optional text included", () => {
    const padded: Rubric = {
      id: "padded",
      label: "  ",
      criteria: [
        { ...accuracy, description: " ", anchors: [{ value: 1, label: "Low", description: "  " }] },
        {
          id: "polite",
          label: "Polite",
          kind: "boolean",
          labels: { true: "Yes", false: "No" },
          descriptions: { true: " ", false: "\t" },
        },
        {
          id: "tone",
          label: "Tone",
          kind: "categorical",
          options: [
            { value: "warm", label: "Warm", description: " " },
            { value: "flat", label: "Flat" },
          ],
        },
      ],
    };
    const loaded = rubricToBuilderValue(padded);
    const back = getRubricBuilderDecision(loaded) as Rubric;
    // Nothing the person didn't type is dropped, so an untouched save lists no changes.
    expect(back.label).toBe("  ");
    expect(back.criteria[0]).toMatchObject({ description: " ", anchors: [{ description: "  " }] });
    expect(back.criteria[1]).toMatchObject({ descriptions: { true: " ", false: "\t" } });
    expect(back.criteria[2]).toMatchObject({ options: [{ description: " " }, { label: "Flat" }] });
    expect(compareRubricRevisions(padded, back)).toEqual(same);
  });

  // The scorer's validator reads `scores.true` and throws on null before the
  // comparison runs, so only the conversion half can be tested until it doesn't.
  it("converts a null boolean mapping, from an untyped caller, to no mapping", () => {
    const untyped = {
      id: "nulled",
      criteria: [{ id: "polite", label: "Polite", kind: "boolean", scores: null }],
    } as unknown as Rubric;
    const back = getRubricBuilderDecision(rubricToBuilderValue(untyped)) as Rubric;
    expect(back.criteria[0]).not.toHaveProperty("scores");
    expect(compareRubricRevisions(back, getRubricBuilderDecision(rubricToBuilderValue(back)) as Rubric)).toEqual(same);
  });
});
