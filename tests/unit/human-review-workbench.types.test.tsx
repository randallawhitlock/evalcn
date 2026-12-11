import { describe, it } from "vitest";

import {
  HumanReviewWorkbench,
  type HumanReviewWorkbenchProps,
  type WorkbenchItem,
} from "../../registry/evalcn/ui/human-review-workbench";

const items: readonly WorkbenchItem[] = [
  {
    kind: "pairwise",
    id: "p",
    revision: "r1",
    responseA: { id: "a", content: "A" },
    responseB: { id: "b", content: "B" },
  },
];
const noop = () => {};

const base: HumanReviewWorkbenchProps = {
  items,
  activeId: "p",
  onActiveIdChange: noop,
  statuses: {},
  onSaveJudgment: noop,
};

// Compile-time contract only: `pnpm typecheck` checks it, nothing renders.
describe("HumanReviewWorkbench prop contract", () => {
  it("accepts the valid combinations and rejects the invalid ones", () => {
    const never = () => {
      <HumanReviewWorkbench {...base} flagged={[]} onFlaggedChange={noop} onSkip={noop} />;
      <HumanReviewWorkbench {...base} />;
      // @ts-expect-error flagged without onFlaggedChange
      <HumanReviewWorkbench {...base} flagged={[]} />;
      // @ts-expect-error onFlaggedChange without flagged
      <HumanReviewWorkbench {...base} onFlaggedChange={() => {}} />;
      // @ts-expect-error mode is not a Workbench prop
      <HumanReviewWorkbench {...base} mode="embedded" />;
      // @ts-expect-error value is not a Workbench prop: drafts are internal
      <HumanReviewWorkbench {...base} value={null} />;
      // @ts-expect-error onValueChange is not a Workbench prop: drafts are internal
      <HumanReviewWorkbench {...base} onValueChange={noop} />;
      // @ts-expect-error a pair item needs responseB
      const badPair: WorkbenchItem = { kind: "pairwise", id: "p", revision: "r1", responseA: { id: "a", content: "" } };
      // @ts-expect-error a rubric item needs its rubric
      const badRubric: WorkbenchItem = { kind: "rubric", id: "r", revision: "r1", response: { id: "x", content: "" } };
      // @ts-expect-error a pair item needs its revision
      const unrevisedPair: WorkbenchItem = {
        kind: "pairwise",
        id: "p",
        responseA: { id: "a", content: "" },
        responseB: { id: "b", content: "" },
      };
      // @ts-expect-error a rubric item needs its revision
      const unrevisedRubric: WorkbenchItem = {
        kind: "rubric",
        id: "r",
        response: { id: "x", content: "" },
        rubric: { id: "q", criteria: [] },
      };
      void badPair;
      void badRubric;
      void unrevisedPair;
      void unrevisedRubric;
    };
    void never;
  });
});
