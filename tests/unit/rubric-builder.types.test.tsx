import { describe, it } from "vitest";

import {
  RubricBuilder,
  emptyRubricBuilderValue,
  type RubricBuilderEmbeddedProps,
  type RubricBuilderFormProps,
  type RubricTestResult,
  type RubricTestSample,
} from "../../registry/evalcn/ui/rubric-builder";
import type { Rubric } from "../../registry/evalcn/ui/rubric-scorer-scoring";
import type {
  CriterionAnswer as ScorerAnswer,
  Rubric as ScorerRubric,
} from "../../registry/evalcn/ui/rubric-scorer-scoring";
import type {
  CriterionAnswer,
  Rubric as BuilderRubric,
  RubricCriterion,
  RubricIssue,
  RubricIssueCode,
  RubricIssueField,
} from "../../registry/evalcn/ui/rubric-builder";

const value = emptyRubricBuilderValue();
const noop = () => {};
const samples: readonly RubricTestSample[] = [];
const runTest = async (
  rubric: Rubric,
  sample: RubricTestSample,
): Promise<RubricTestResult> => ({
  criteria: rubric.criteria.map((c) => ({
    criterionId: c.id,
    answer: { status: "unscored" },
    rationale: sample.content,
  })),
});
const runTestById = async (
  rubric: Rubric,
  sampleId: string,
): Promise<RubricTestResult> => ({
  criteria: [{ criterionId: rubric.id + sampleId, answer: { status: "unscored" } }],
});

// Compile-time contract only: `pnpm typecheck` checks it, nothing renders.
describe("RubricBuilder prop contract", () => {
  it("accepts the valid combinations and rejects the invalid ones", () => {
    const never = () => {
      <RubricBuilder value={value} onValueChange={noop} onSubmit={noop} />;
      <RubricBuilder
        value={value}
        onValueChange={noop}
        onSubmit={(rubric: Rubric) => void rubric.id}
      />;
      <RubricBuilder
        mode="embedded"
        value={value}
        onValueChange={noop}
        showValidation
        onTest={runTest}
        testSamples={samples}
      />;

      // @ts-expect-error onTest needs testSamples
      <RubricBuilder value={value} onValueChange={noop} onSubmit={noop} onTest={runTest} />;
      // @ts-expect-error testSamples needs onTest
      <RubricBuilder value={value} onValueChange={noop} onSubmit={noop} testSamples={samples} />;
      // @ts-expect-error onTest gets the whole sample, not its id
      <RubricBuilder value={value} onValueChange={noop} onSubmit={noop} testSamples={samples} onTest={runTestById} />;
      // @ts-expect-error form mode has no showValidation
      <RubricBuilder value={value} onValueChange={noop} onSubmit={noop} showValidation />;
      // @ts-expect-error embedded mode has no onSubmit
      <RubricBuilder mode="embedded" value={value} onValueChange={noop} onSubmit={noop} />;
      // @ts-expect-error embedded mode has no onError
      <RubricBuilder mode="embedded" value={value} onValueChange={noop} onError={noop} />;
      // @ts-expect-error embedded mode has no submitting
      <RubricBuilder mode="embedded" value={value} onValueChange={noop} submitting />;
      // @ts-expect-error value needs onValueChange
      <RubricBuilder value={value} onSubmit={noop} />;
      // @ts-expect-error form mode needs onSubmit
      <RubricBuilder value={value} onValueChange={noop} />;
    };
    void never;
  });

  it("rejects another mode's props on top of props that already have a type", () => {
    // With exactOptionalPropertyTypes on, `?: never` lets these through. Only a
    // typed base shows it: the same props written inline are refused either way.
    const never = (
      form: RubricBuilderFormProps,
      embedded: RubricBuilderEmbeddedProps,
    ) => {
      // @ts-expect-error form mode has no showValidation
      <RubricBuilder {...form} showValidation />;
      // @ts-expect-error onTest needs testSamples
      <RubricBuilder {...form} onTest={runTest} />;
      // @ts-expect-error testSamples needs onTest
      <RubricBuilder {...form} testSamples={samples} />;
      // @ts-expect-error embedded mode has no onSubmit
      <RubricBuilder {...embedded} onSubmit={noop} />;
      // @ts-expect-error onTest needs testSamples
      <RubricBuilder {...embedded} onTest={runTest} />;
      // @ts-expect-error testSamples needs onTest
      <RubricBuilder {...embedded} testSamples={samples} />;
    };
    void never;
  });
});

// The builder re-exports the scorer types its public types are built from.
describe("RubricBuilder type exports", () => {
  it("re-exports the same types the scorer file defines", () => {
    const never = () => {
      const rubric: BuilderRubric = { id: "a", criteria: [] };
      const asScorer: ScorerRubric = rubric;
      const back: BuilderRubric = asScorer;
      const answer: CriterionAnswer = { status: "unscored" };
      const asScorerAnswer: ScorerAnswer = answer;
      const criterion: RubricCriterion | undefined = rubric.criteria[0];
      const code: RubricIssueCode = "empty-label";
      const field: RubricIssueField = "true-score";
      const issue: RubricIssue = { code, criterionId: "a", message: "", criterionIndex: 0, field };
      // @ts-expect-error not a field a rubric issue can point at
      const badField: RubricIssueField = "rationale";
      void [back, asScorerAnswer, criterion, issue, badField];
    };
    void never;
  });
});
