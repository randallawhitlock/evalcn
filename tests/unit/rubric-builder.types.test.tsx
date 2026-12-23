import { describe, it } from "vitest";

import {
  RubricBuilder,
  emptyRubricBuilderValue,
  type RubricTestResult,
  type RubricTestSample,
} from "../../registry/evalcn/ui/rubric-builder";
import type { Rubric } from "../../registry/evalcn/ui/rubric-scorer-scoring";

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
});
