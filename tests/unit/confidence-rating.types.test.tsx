import { describe, it } from "vitest";

import {
  ConfidenceRating,
  type ConfidenceRatingValue,
} from "../../registry/evalcn/ui/confidence-rating";

const value: ConfidenceRatingValue = { level: null, reason: "" };
const noop = () => {};

// Compile-time contract only: `pnpm typecheck` checks it, nothing renders.
describe("ConfidenceRating prop contract", () => {
  it("accepts the valid combinations and rejects the invalid ones", () => {
    const never = () => {
      <ConfidenceRating value={value} onValueChange={noop} onSubmit={noop} />;
      <ConfidenceRating
        mode="embedded"
        value={value}
        onValueChange={noop}
        showValidation
        reason={{ requiredAtOrBelow: "fair" }}
        scaleId="confidence-5@1"
      />;

      <ConfidenceRating mode="embedded" value={value} onValueChange={noop} onSubmit={undefined} />;
      // @ts-expect-error embedded mode has no onSubmit
      <ConfidenceRating mode="embedded" value={value} onValueChange={noop} onSubmit={noop} />;
      // @ts-expect-error embedded mode has no onError
      <ConfidenceRating mode="embedded" value={value} onValueChange={noop} onError={noop} />;
      // @ts-expect-error embedded mode has no submitting
      <ConfidenceRating mode="embedded" value={value} onValueChange={noop} submitting />;
      // @ts-expect-error form mode has no showValidation
      <ConfidenceRating value={value} onValueChange={noop} onSubmit={noop} showValidation />;
      // @ts-expect-error form mode needs onSubmit
      <ConfidenceRating value={value} onValueChange={noop} />;
      // @ts-expect-error value needs onValueChange
      <ConfidenceRating value={value} onSubmit={noop} />;
      // @ts-expect-error the value needs a reason
      <ConfidenceRating value={{ level: null }} onValueChange={noop} onSubmit={noop} />;
      // @ts-expect-error requiredAtOrBelow names a level value, not a number
      <ConfidenceRating value={value} onValueChange={noop} onSubmit={noop} reason={{ requiredAtOrBelow: 3 }} />;
      // @ts-expect-error scaleId is a string
      <ConfidenceRating value={value} onValueChange={noop} onSubmit={noop} scaleId={1} />;
    };
    void never;
  });
});
