import { describe, it } from "vitest";

import { ReviewQueue, type ReviewQueueProps } from "../../registry/evalcn/ui/review-queue";

interface Item {
  id: string;
  prompt: string;
}

const items: readonly Item[] = [{ id: "a", prompt: "A" }];
const noop = () => {};

const base: ReviewQueueProps<Item> = {
  label: "q",
  items,
  activeId: "a",
  onActiveIdChange: noop,
  statuses: {},
  renderItem: (item) => item.prompt,
  getCompletion: () => ({ complete: true }),
  onComplete: noop,
};
const { onActiveIdChange, ...withoutOnActiveIdChange } = base;
void onActiveIdChange;

// Compile-time contract only: `pnpm typecheck` checks it, nothing renders.
describe("ReviewQueue prop contract", () => {
  it("accepts the valid combinations and rejects the invalid ones", () => {
    const never = () => {
      <ReviewQueue label="q" items={items} activeId="a" onActiveIdChange={noop} statuses={{}}
        renderItem={(item) => item.prompt} getCompletion={() => ({ complete: true })} onComplete={noop} />;
      <ReviewQueue {...base} shortcuts={{ next: undefined }} flagged={undefined} onSkip={undefined} />;
      // @ts-expect-error renderItem gets the item type, which has no "nope"
      <ReviewQueue {...base} renderItem={(item) => item.nope} />;
      // @ts-expect-error flagged needs onFlaggedChange
      <ReviewQueue {...base} flagged={[]} />;
      // @ts-expect-error onFlaggedChange needs flagged
      <ReviewQueue {...base} onFlaggedChange={noop} />;
      // @ts-expect-error the queue owns its form and has no mode
      <ReviewQueue {...base} mode="embedded" />;
      // @ts-expect-error activeId needs onActiveIdChange
      <ReviewQueue {...withoutOnActiveIdChange} />;
      // @ts-expect-error unknown shortcut action
      <ReviewQueue {...base} shortcuts={{ approve: "a" }} />;
      // @ts-expect-error an incomplete completion needs a message
      <ReviewQueue {...base} getCompletion={() => ({ complete: false })} />;
    };
    void never;
  });
});
