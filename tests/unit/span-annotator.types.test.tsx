import { describe, it } from "vitest";

import {
  SpanAnnotator,
  type SpanAnnotatorValue,
  type SpanSource,
  type SpanTag,
} from "../../registry/evalcn/ui/span-annotator";

const source: SpanSource = { id: "s", text: "Some text.", revision: "1" };
const tags: readonly SpanTag[] = [{ id: "t", label: "Tag", code: "T", marker: "solid" }];
const value: SpanAnnotatorValue = [];
const noop = () => {};

// Compile-time contract only: `pnpm typecheck` checks it, nothing renders.
describe("SpanAnnotator prop contract", () => {
  it("accepts the valid combinations and rejects the invalid ones", () => {
    const never = () => {
      <SpanAnnotator source={source} tags={tags} value={value} onValueChange={noop} onSubmit={noop} />;
      <SpanAnnotator mode="form" source={source} tags={tags} value={value} onValueChange={noop} onSubmit={noop} onError={noop} submitting required />;
      <SpanAnnotator mode="embedded" source={source} tags={tags} value={value} onValueChange={noop} showValidation required disabled />;

      // @ts-expect-error embedded mode has no onSubmit
      <SpanAnnotator mode="embedded" source={source} tags={tags} value={value} onValueChange={noop} onSubmit={noop} />;
      // @ts-expect-error embedded mode has no submitting
      <SpanAnnotator mode="embedded" source={source} tags={tags} value={value} onValueChange={noop} submitting />;
      // @ts-expect-error embedded mode has no onError
      <SpanAnnotator mode="embedded" source={source} tags={tags} value={value} onValueChange={noop} onError={noop} />;
      // @ts-expect-error form mode has no showValidation
      <SpanAnnotator source={source} tags={tags} value={value} onValueChange={noop} onSubmit={noop} showValidation />;
      // @ts-expect-error form mode needs onSubmit
      <SpanAnnotator source={source} tags={tags} value={value} onValueChange={noop} />;
      // @ts-expect-error the value is controlled, so it can't be left out
      <SpanAnnotator source={source} tags={tags} onValueChange={noop} onSubmit={noop} />;
      // @ts-expect-error value needs onValueChange
      <SpanAnnotator source={source} tags={tags} value={value} onSubmit={noop} />;
    };
    void never;
  });
});
