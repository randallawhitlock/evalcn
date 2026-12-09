import { describe, it } from "vitest";

import {
  RubricScorer,
  RubricScorerResult,
  type Rubric,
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
