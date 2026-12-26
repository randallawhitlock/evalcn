import { describe, it } from "vitest";

import {
  ResponseFeedback,
  type FeedbackReason,
  type ResponseFeedbackValue,
} from "../../registry/evalcn/ui/response-feedback";

const value: ResponseFeedbackValue = { verdict: null, reasonIds: [], comment: "" };
const reasons: readonly FeedbackReason[] = [{ id: "incorrect", label: "Incorrect" }];
const noop = () => {};

// Compile-time contract only: `pnpm typecheck` checks it, nothing renders.
describe("ResponseFeedback prop contract", () => {
  it("accepts the valid combinations and rejects the invalid ones", () => {
    const never = () => {
      <ResponseFeedback responseId="r" value={value} onValueChange={noop} onSubmit={noop} />;
      <ResponseFeedback responseId="r" value={value} onValueChange={noop} onSubmit={noop} reasonRule="off" />;
      <ResponseFeedback
        mode="embedded"
        responseId="r"
        value={value}
        onValueChange={noop}
        reasons={reasons}
        reasonRule="required"
        showValidation
      />;

      // @ts-expect-error a response id is needed
      <ResponseFeedback value={value} onValueChange={noop} onSubmit={noop} />;
      // @ts-expect-error value needs onValueChange
      <ResponseFeedback responseId="r" value={value} onSubmit={noop} />;
      // @ts-expect-error form mode needs onSubmit
      <ResponseFeedback responseId="r" value={value} onValueChange={noop} />;
      // @ts-expect-error form mode has no showValidation
      <ResponseFeedback responseId="r" value={value} onValueChange={noop} onSubmit={noop} showValidation />;
      // @ts-expect-error embedded mode has no onSubmit
      <ResponseFeedback mode="embedded" responseId="r" value={value} onValueChange={noop} onSubmit={noop} />;
      // @ts-expect-error embedded mode has no onError
      <ResponseFeedback mode="embedded" responseId="r" value={value} onValueChange={noop} onError={noop} />;
      // @ts-expect-error embedded mode has no submitting
      <ResponseFeedback mode="embedded" responseId="r" value={value} onValueChange={noop} submitting />;
      // @ts-expect-error a required reason needs a list of reasons
      <ResponseFeedback mode="embedded" responseId="r" value={value} onValueChange={noop} reasonRule="required" />;
      // @ts-expect-error the verdict is "good", "bad" or null
      <ResponseFeedback responseId="r" value={{ ...value, verdict: "up" }} onValueChange={noop} onSubmit={noop} />;
    };
    void never;
  });
});
