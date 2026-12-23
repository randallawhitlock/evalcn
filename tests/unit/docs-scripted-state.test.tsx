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
