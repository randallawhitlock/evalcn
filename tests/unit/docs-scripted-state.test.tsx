import { act, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { RubricBuilderConfirmState } from "../../components/demos/states/rubric-builder-states";

afterEach(() => {
  vi.restoreAllMocks();
});

it("leaves the page alone when a scripted state goes away mid-step", async () => {
  const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  const { unmount } = render(<RubricBuilderConfirmState />);
  unmount();
  scrollTo.mockClear();

  // The reader is on another page now, and scrolls it.
  window.dispatchEvent(new Event("scroll"));
  await act(() => new Promise((resolve) => setTimeout(resolve, 100)));

  expect(scrollTo).not.toHaveBeenCalled();
});

it("cleans up when a scripted state goes away, not when its step ends", async () => {
  const added = vi.spyOn(window, "addEventListener");
  const removed = vi.spyOn(window, "removeEventListener");
  const scrollListeners = (calls: readonly (readonly unknown[])[]) =>
    calls.filter(([type]) => type === "scroll").map(([, listener]) => listener);

  const { unmount } = render(<RubricBuilderConfirmState />);
  expect(scrollListeners(added.mock.calls)).toHaveLength(1);
  unmount();
  expect(scrollListeners(removed.mock.calls)).toEqual(scrollListeners(added.mock.calls));

  // A test's window can be torn down before the step's 50 ms are up, so
  // nothing may still use it.
  removed.mockClear();
  await new Promise((resolve) => setTimeout(resolve, 100));
  expect(scrollListeners(removed.mock.calls)).toEqual([]);
});
