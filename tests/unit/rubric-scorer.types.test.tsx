import { describe, it } from "vitest";

import {
  RubricScorer,
  RubricScorerResult,
  type AnswerIssue,
  type AnswerIssueCode,
  type CriterionScore,
  type Rubric,
  type RubricIssue,
  type RubricIssueCode,
  type RubricIssueField,
  type RubricScore,
  type RubricScorerValue,
} from "../../registry/evalcn/ui/rubric-scorer";

const rubric: Rubric = {
  id: "r",
  criteria: [
    { id: "a", kind: "numeric", label: "A", min: 0, max: 1, direction: "higher-is-better" },
  ],
};
const value: RubricScorerValue = {};
const noop = () => {};

// Compile-time contract only: `pnpm typecheck` checks it, nothing renders.
describe("RubricScorer prop contract", () => {
  it("accepts the valid combinations and rejects the invalid ones", () => {
    const never = () => {
      <RubricScorer rubric={rubric} value={value} onValueChange={noop} onSubmit={noop} />;
      <RubricScorer mode="embedded" rubric={rubric} value={value} onValueChange={noop} showValidation />;
      <RubricScorerResult rubric={rubric} value={value} />;

      // @ts-expect-error embedded mode has no onSubmit
      <RubricScorer mode="embedded" rubric={rubric} value={value} onValueChange={noop} onSubmit={noop} />;
      // @ts-expect-error embedded mode has no onError
      <RubricScorer mode="embedded" rubric={rubric} value={value} onValueChange={noop} onError={noop} />;
      // @ts-expect-error embedded mode has no submitting
      <RubricScorer mode="embedded" rubric={rubric} value={value} onValueChange={noop} submitting />;
      // @ts-expect-error form mode has no showValidation
      <RubricScorer rubric={rubric} value={value} onValueChange={noop} onSubmit={noop} showValidation />;
      // @ts-expect-error form mode needs onSubmit
      <RubricScorer rubric={rubric} value={value} onValueChange={noop} />;
      // @ts-expect-error value needs onValueChange
      <RubricScorer rubric={rubric} value={value} onSubmit={noop} />;
      // @ts-expect-error the result is read-only
      <RubricScorerResult rubric={rubric} value={value} onValueChange={noop} />;
    };
    void never;
  });
});

// The component file re-exports every type its public types are built from,
// so consumers can import them from one place.
describe("RubricScorer type exports", () => {
  it("re-exports the issue and score types", () => {
    const never = () => {
      const code: RubricIssueCode = "empty-label";
      const field: RubricIssueField = "true-score";
      const directionCode: RubricIssueCode = "invalid-direction";
      const directionField: RubricIssueField = "direction";
      const kindCode: RubricIssueCode = "invalid-kind";
      const kindField: RubricIssueField = "kind";
      const issue: RubricIssue = { code, criterionId: "a", message: "", criterionIndex: 0, field };
      const answerCode: AnswerIssueCode = "out-of-range";
      const answerIssue: AnswerIssue = { code: answerCode, criterionId: "a", message: "" };
      const criterion: CriterionScore = {
        criterionId: "a",
        answer: { status: "unscored" },
        normalized: null,
        eligible: false,
        weight: 1,
      };
      const score: RubricScore = { status: "scored", criteria: [criterion], aggregate: null, provisional: true };
      // @ts-expect-error not a field a rubric issue can point at
      const badField: RubricIssueField = "rationale";
      void [issue, answerIssue, score, badField, directionCode, directionField, kindCode, kindField];
    };
    void never;
  });
});
