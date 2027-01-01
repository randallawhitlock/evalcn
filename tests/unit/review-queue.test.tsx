import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { Activity, useLayoutEffect, useState, version, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import {
  ReviewQueue,
  type ReviewCompletion,
  type ReviewItemContext,
  type ReviewNavigationReason,
  type ReviewQueueItem,
  type ReviewShortcuts,
  type ReviewStatuses,
  type ReviewUndoEntry,
} from "../../registry/evalcn/ui/review-queue";
import {
  getPairwiseCompletion,
  PairwiseCompare,
  type Preference,
} from "../../registry/evalcn/ui/pairwise-compare";
import { RubricScorer } from "../../registry/evalcn/ui/rubric-scorer";
import {
  getRubricScorerCompletion,
  type Rubric,
  type RubricScorerValue,
} from "../../registry/evalcn/ui/rubric-scorer-scoring";

interface TestItem extends ReviewQueueItem {
  text: string;
}

const defaultItems: readonly TestItem[] = [
  { id: "a", text: "First" },
  { id: "b", text: "Second" },
  { id: "c", text: "Third" },
];

interface HarnessProps {
  items?: readonly TestItem[];
  initialActiveId?: string | null;
  statuses?: ReviewStatuses;
  initialFlagged?: readonly string[];
  withFlags?: boolean;
  withSkip?: boolean;
  recorder?: Recorder;
  getCompletion?: (item: TestItem) => ReviewCompletion;
  onComplete?: (item: TestItem) => void | Promise<void>;
  onError?: (error: unknown, itemId: string) => void;
  submitting?: boolean;
  disabled?: boolean;
  isDirty?: (item: TestItem) => boolean;
  shortcuts?: boolean | ReviewShortcuts;
  onDraftDiscard?: (itemId: string) => void;
  renderItem?: (item: TestItem, ctx: ReviewItemContext) => ReactNode;
  /**
   * Record onActiveIdChange without committing it, as a consumer behind a
   * transition or a router would until its update lands. Commit with
   * setActiveId.
   */
  deferActiveId?: boolean;
}

function deferred() {
  let resolve: () => void = () => {};
  let reject: (reason: unknown) => void = () => {};
  const promise = new Promise<void>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}

interface Recorder {
  calls: [string, ReviewNavigationReason][];
  skips: string[];
  flagChanges: [string, boolean][];
  undos: ReviewUndoEntry[];
  contexts: Map<string, ReviewItemContext>;
  setItems: (items: readonly TestItem[]) => void;
  setActiveId: (id: string | null) => void;
  setStatuses: (statuses: ReviewStatuses) => void;
  /** Called by the harness, to hand over its state setters. */
  connect: (setters: Pick<Recorder, "setItems" | "setActiveId" | "setStatuses">) => void;
}

function createRecorder(): Recorder {
  const recorder: Recorder = {
    calls: [],
    skips: [],
    flagChanges: [],
    undos: [],
    contexts: new Map(),
    setItems: () => undefined,
    setActiveId: () => undefined,
    setStatuses: () => undefined,
    connect: (setters) => void Object.assign(recorder, setters),
  };
  return recorder;
}

function Harness({
  items: initialItems = defaultItems,
  initialActiveId = "a",
  statuses: initialStatuses = {},
  initialFlagged = [],
  withFlags = true,
  withSkip = true,
  recorder = createRecorder(),
  getCompletion = () => ({ complete: true as const }),
  onComplete = () => undefined,
  onError,
  submitting,
  disabled,
  isDirty,
  shortcuts,
  onDraftDiscard,
  renderItem,
  deferActiveId = false,
}: HarnessProps) {
  const [items, setItems] = useState(initialItems);
  const [activeId, setActiveId] = useState(initialActiveId);
  const [statuses, setStatuses] = useState(initialStatuses);
  const [flagged, setFlagged] = useState(initialFlagged);
  useLayoutEffect(() => recorder.connect({ setItems, setActiveId, setStatuses }), [recorder]);

  const common = {
    label: "Review queue",
    items,
    activeId,
    onActiveIdChange: (id: string, reason: ReviewNavigationReason) => {
      recorder.calls.push([id, reason]);
      if (!deferActiveId) setActiveId(id);
    },
    statuses,
    renderItem: (item: TestItem, ctx: ReviewItemContext) => {
      recorder.contexts.set(item.id, ctx);
      if (renderItem) return renderItem(item, ctx);
      return (
        <p>
          {item.text} ({ctx.index + 1} of {ctx.total}, {ctx.status})
        </p>
      );
    },
    getCompletion,
    onComplete,
    onError,
    submitting,
    disabled,
    isDirty,
    shortcuts,
    onDraftDiscard,
    onUndo: (entry: ReviewUndoEntry) => {
      recorder.undos.push(entry);
    },
  };
  const flagProps = withFlags
    ? {
        flagged,
        onFlaggedChange: (id: string, value: boolean) => {
          recorder.flagChanges.push([id, value]);
          setFlagged((current) =>
            value ? [...current, id] : current.filter((entry) => entry !== id),
          );
        },
      }
    : {};
  const skipProps = withSkip
    ? { onSkip: (id: string) => void recorder.skips.push(id) }
    : {};

  return <ReviewQueue {...common} {...flagProps} {...skipProps} />;
}

function renderHarness(props: HarnessProps = {}, options: { legacyRoot?: boolean } = {}) {
  const user = userEvent.setup();
  const recorder = createRecorder();
  const view = render(<Harness {...props} recorder={recorder} />, options);
  const lastContext = (id: string): ReviewItemContext => {
    const ctx = recorder.contexts.get(id);
    if (!ctx) throw new Error(`No context recorded for ${id}`);
    return ctx;
  };
  return {
    user,
    recorder,
    calls: recorder.calls,
    setItems: recorder.setItems,
    setActiveId: recorder.setActiveId,
    setStatuses: recorder.setStatuses,
    lastContext,
    ...view,
  };
}

const PAIR: readonly ReviewQueueItem[] = [{ id: "x" }, { id: "y" }];

/** A minimal queue with the given label, showing the first or second item. */
function labelledQueue(label: string, activeId: "x" | "y" = "x") {
  return (
    <ReviewQueue
      label={label}
      items={PAIR}
      activeId={activeId}
      onActiveIdChange={() => {}}
      statuses={{}}
      getCompletion={() => ({ complete: true })}
      onComplete={() => {}}
      renderItem={() => <p>Body</p>}
    />
  );
}

describe("ReviewQueue rendering and navigation", () => {
  it("renders the active item through renderItem with its context", () => {
    render(<Harness initialActiveId="b" statuses={{ a: "completed" }} />);
    expect(
      screen.getByRole("heading", { level: 2, name: "Review queue" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Second (2 of 3, pending)")).toBeInTheDocument();
    expect(
      screen.getByText("1 of 3 completed, 0 skipped, 0 flagged"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Review queue: Item 2 of 3" }),
    ).toBeInTheDocument();
  });

  it("names the item region with the queue's label, so two queues stay distinguishable", () => {
    render(
      <>
        <div data-testid="first">{labelledQueue("Support replies", "y")}</div>
        <div data-testid="second">{labelledQueue("Safety checks", "y")}</div>
      </>,
    );

    expect(
      within(screen.getByTestId("first")).getByRole("region", {
        name: "Support replies: Item 2 of 2",
      }),
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId("second")).getByRole("region", {
        name: "Safety checks: Item 2 of 2",
      }),
    ).toBeInTheDocument();
    // The old position-only name no longer exists.
    expect(screen.queryByRole("region", { name: "Item 2 of 2" })).toBeNull();
  });

  it("has no axe violations, landmark-unique included, for two queues at the same position", async () => {
    const { container } = render(
      <main>
        {labelledQueue("Support replies")}
        {labelledQueue("Safety checks")}
      </main>,
    );
    expect(await axe(container)).toHaveNoViolations();
  });

  it("omits the flagged count when flagging is not wired", () => {
    render(<Harness initialActiveId="a" withFlags={false} />);
    expect(screen.getByText("0 of 3 completed, 0 skipped")).toBeInTheDocument();
  });

  it("moves with Previous and Next and reports the reason", async () => {
    const { user, calls } = renderHarness({ initialActiveId: "b" });
    await user.click(screen.getByRole("button", { name: "Next item" }));
    await user.click(screen.getByRole("button", { name: "Previous item" }));
    expect(calls).toEqual([
      ["c", "next"],
      ["b", "previous"],
    ]);
  });

  it("disables Previous on the first item and Next on the last", () => {
    const { unmount } = render(<Harness initialActiveId="a" />);
    expect(
      screen.getByRole("button", { name: "Previous item" }),
    ).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next item" })).toBeEnabled();
    unmount();
    render(<Harness initialActiveId="c" />);
    expect(screen.getByRole("button", { name: "Next item" })).toBeDisabled();
  });

  it("revisits any item from the item list, marking the active one", async () => {
    const { user, calls } = renderHarness({
      initialActiveId: "c",
      statuses: { a: "completed" },
    });
    await user.click(screen.getByText("All items (3)"));
    expect(
      screen.getByRole("button", { name: "Item 3: pending" }),
    ).toHaveAttribute("aria-current", "true");
    await user.click(screen.getByRole("button", { name: "Item 1: completed" }));
    expect(calls).toEqual([["a", "select"]]);
  });

  it("names flagged items in the item list", async () => {
    const { user } = renderHarness({
      initialActiveId: "a",
      initialFlagged: ["b"],
      statuses: { b: "skipped" },
    });
    await user.click(screen.getByText("All items (3)"));
    expect(
      screen.getByRole("button", { name: "Item 2: skipped, flagged" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("0 of 3 completed, 1 skipped, 1 flagged"),
    ).toBeInTheDocument();
  });

  it("says so when there are no items, and when nothing is selected", () => {
    const { rerender } = render(<Harness items={[]} initialActiveId={null} />);
    expect(screen.getByText("No items to review.")).toBeInTheDocument();
    rerender(<Harness key="with-items" initialActiveId={null} />);
    expect(screen.getByText("No item selected.")).toBeInTheDocument();
  });

  it("shows configuration errors in an alert and renders no item or controls", () => {
    render(
      <Harness
        items={[
          { id: "a", text: "A" },
          { id: "a", text: "B" },
        ]}
        initialActiveId="a"
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      'Two items share the id "a".',
    );
    expect(
      screen.queryByRole("button", { name: "Save and continue" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("A (1 of 2, pending)")).not.toBeInTheDocument();
  });

  it("describes an unknown active id", () => {
    render(<Harness initialActiveId="zzz" />);
    expect(screen.getByRole("alert")).toHaveTextContent(
      'The active item "zzz" is not in the queue.',
    );
  });

  it("never mutates items or statuses", () => {
    const items = Object.freeze([Object.freeze({ id: "a", text: "A" })]);
    const statuses = Object.freeze({});
    expect(() =>
      render(<Harness items={items} statuses={statuses} initialActiveId="a" />),
    ).not.toThrow();
  });

  it("treats item ids that are Object.prototype keys as ordinary ids", async () => {
    const { user } = renderHarness({
      items: [
        { id: "constructor", text: "First" },
        { id: "__proto__", text: "Second" },
        { id: "toString", text: "Third" },
        { id: "valueOf", text: "Fourth" },
      ],
      initialActiveId: "constructor",
    });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByText("First (1 of 4, pending)")).toBeInTheDocument();
    expect(
      screen.getByText("0 of 4 completed, 0 skipped, 0 flagged"),
    ).toBeInTheDocument();
    await user.click(screen.getByText("All items (4)"));
    for (const name of [
      "Item 1: pending",
      "Item 2: pending",
      "Item 3: pending",
      "Item 4: pending",
    ]) {
      expect(screen.getByRole("button", { name })).toBeInTheDocument();
    }
    await user.click(screen.getByRole("button", { name: "Item 2: pending" }));
    expect(screen.getByText("Second (2 of 4, pending)")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("counts only flagged ids that are items, once each", () => {
    render(<Harness initialActiveId="a" initialFlagged={["b", "b", "gone"]} />);
    expect(
      screen.getByText("0 of 3 completed, 0 skipped, 1 flagged"),
    ).toBeInTheDocument();
  });

  it("has no axe violations", async () => {
    const { container } = render(<Harness initialActiveId="a" />);
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe("ReviewQueue disabled and submitting", () => {
  it.each([
    ["disabled", { disabled: true }],
    ["submitting", { submitting: true }],
  ])("disables every control and flags ctx.disabled when %s", async (_name, flags) => {
    const { user, lastContext } = renderHarness({ initialActiveId: "b", ...flags });
    expect(screen.getByRole("button", { name: "Previous item" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next item" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Save and continue" })).toBeDisabled();
    await user.click(screen.getByText("All items (3)"));
    for (const name of ["Item 1: pending", "Item 2: pending", "Item 3: pending"]) {
      expect(screen.getByRole("button", { name })).toBeDisabled();
    }
    expect(lastContext("b").disabled).toBe(true);
  });
});

describe("ReviewQueue saving", () => {
  it("does not advance when the consumer moved the active item away and back before the save resolved", async () => {
    const pending = deferred();
    const { user, calls, setActiveId } = renderHarness({
      initialActiveId: "a",
      onComplete: () => pending.promise,
    });
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    act(() => setActiveId("c"));
    act(() => setActiveId("a"));
    await act(async () => pending.resolve());
    expect(calls).toEqual([]);
    expect(screen.getByRole("region", { name: "Review queue: Item 1 of 3" })).toBeInTheDocument();
  });

  it("announces the same message again when it repeats", async () => {
    const { user } = renderHarness({ initialActiveId: "c" });
    const save = () => user.click(screen.getByRole("button", { name: "Save and continue" }));
    await save();
    const first = await screen.findByText("Saved item 3.");
    await user.click(screen.getByRole("button", { name: "Undo" }));
    await save();
    await waitFor(() => expect(screen.getByText("Saved item 3.")).not.toBe(first));
  });

  it("blocks an incomplete item, shows why, and turns on showValidation", async () => {
    const onComplete = vi.fn();
    const { user, lastContext } = renderHarness({
      initialActiveId: "a",
      getCompletion: () => ({ complete: false, message: "Choose a preference." }),
      onComplete,
    });
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    expect(onComplete).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Item 1 is not complete: Choose a preference.",
    );
    expect(lastContext("a").showValidation).toBe(true);
  });

  it("runs its own completion check when an item holds an empty native required control", async () => {
    const onComplete = vi.fn();
    const getCompletion = vi.fn(
      (): ReviewCompletion => ({ complete: false, message: "Fill in the answer." }),
    );
    const { user, container } = renderHarness({
      initialActiveId: "a",
      getCompletion,
      onComplete,
      renderItem: () => <input aria-label="Answer" required defaultValue="" />,
    });
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    expect(getCompletion).toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Item 1 is not complete: Fill in the answer.",
    );
    expect(onComplete).not.toHaveBeenCalled();
    expect(container.querySelector("form")).toHaveAttribute("novalidate");
  });

  it("saves once however many times submit fires while pending", async () => {
    const pending = deferred();
    const onComplete = vi.fn(() => pending.promise);
    const { user } = renderHarness({ initialActiveId: "a", onComplete });
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    await user.keyboard("{Control>}{Enter}{/Control}");
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled();
    await act(async () => pending.resolve());
  });

  it("advances to the item after the saved one when the save resolves", async () => {
    const pending = deferred();
    const { user, calls } = renderHarness({
      initialActiveId: "a",
      onComplete: () => pending.promise,
    });
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    await act(async () => pending.resolve());
    expect(calls).toEqual([["b", "advance"]]);
  });

  it("does not move when the reviewer navigated away before the save resolved", async () => {
    const pending = deferred();
    const { user, calls } = renderHarness({
      initialActiveId: "a",
      onComplete: () => pending.promise,
    });
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    await user.click(screen.getByRole("button", { name: "Next item" }));
    await user.click(screen.getByRole("button", { name: "Next item" }));
    await act(async () => pending.resolve());
    expect(calls).toEqual([
      ["b", "next"],
      ["c", "next"],
    ]);
  });

  it("does not advance when the reviewer asked to move before the save resolved, even before that move commits", async () => {
    const pending = deferred();
    const { user, calls, setActiveId } = renderHarness({
      initialActiveId: "a",
      onComplete: () => pending.promise,
      deferActiveId: true,
    });
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    await user.click(screen.getByRole("button", { name: "Next item" }));
    // The consumer has not committed "b" yet, so "a" is still active.
    expect(screen.getByRole("region", { name: "Review queue: Item 1 of 3" })).toBeInTheDocument();
    await act(async () => pending.resolve());
    expect(calls).toEqual([["b", "next"]]);
    act(() => setActiveId("b"));
    expect(screen.getByRole("region", { name: "Review queue: Item 2 of 3" })).toBeInTheDocument();
  });

  it("does not advance when the reviewer left and came back before the save resolved", async () => {
    const pending = deferred();
    const { user, calls } = renderHarness({
      initialActiveId: "a",
      onComplete: () => pending.promise,
    });
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    await user.click(screen.getByRole("button", { name: "Next item" }));
    await user.click(screen.getByRole("button", { name: "Previous item" }));
    await act(async () => pending.resolve());
    expect(calls).toEqual([
      ["b", "next"],
      ["a", "previous"],
    ]);
    expect(screen.getByRole("region", { name: "Review queue: Item 1 of 3" })).toBeInTheDocument();
  });

  it("allows a second item to save while the first is still pending", async () => {
    const first = deferred();
    const second = deferred();
    const onComplete = vi
      .fn<(item: TestItem) => Promise<void>>()
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    const { user } = renderHarness({ initialActiveId: "a", onComplete });
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    await user.click(screen.getByRole("button", { name: "Next item" }));
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    expect(onComplete.mock.calls.map(([item]) => item.id)).toEqual(["a", "b"]);
    await act(async () => {
      first.resolve();
      second.resolve();
    });
  });

  it("keeps the active item and reports a rejected save", async () => {
    const pending = deferred();
    const onError = vi.fn();
    const { user, calls } = renderHarness({
      initialActiveId: "a",
      onComplete: () => pending.promise,
      onError,
    });
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    await act(async () => pending.reject(new Error("offline")));
    expect(calls).toEqual([]);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Item 1 was not saved. Your answers are kept, so you can try again.",
    );
    expect(onError).toHaveBeenCalledWith(new Error("offline"), "a");
    expect(screen.getByRole("button", { name: "Save and continue" })).toBeEnabled();
  });

  it("treats a synchronous throw from onComplete as a failed save", async () => {
    const onError = vi.fn();
    const { user, calls } = renderHarness({
      initialActiveId: "a",
      onComplete: () => {
        throw new Error("boom");
      },
      onError,
    });
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    expect(calls).toEqual([]);
    expect(onError).toHaveBeenCalledWith(new Error("boom"), "a");
    expect(screen.getByRole("alert")).toHaveTextContent("Item 1 was not saved.");
  });

  it("does not let a throwing onError break recovery", async () => {
    const reportError = vi.fn();
    vi.stubGlobal("reportError", reportError);
    try {
      const { user } = renderHarness({
        initialActiveId: "a",
        onComplete: () => Promise.reject(new Error("offline")),
        onError: () => {
          throw new Error("handler broke");
        },
      });
      await user.click(screen.getByRole("button", { name: "Save and continue" }));
      await waitFor(() => expect(reportError).toHaveBeenCalledWith(new Error("handler broke")));
      expect(screen.getByRole("button", { name: "Save and continue" })).toBeEnabled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("does not move when the saved item left the list before the save resolved", async () => {
    const pending = deferred();
    const { user, calls, setItems } = renderHarness({
      initialActiveId: "a",
      onComplete: () => pending.promise,
    });
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    act(() =>
      setItems([
        { id: "b", text: "Second" },
        { id: "c", text: "Third" },
      ]),
    );
    await act(async () => pending.resolve());
    expect(calls.filter(([, reason]) => reason === "advance")).toEqual([]);
  });

  it("makes no call and no state update after unmount", async () => {
    const pending = deferred();
    const consoleError = vi.spyOn(console, "error");
    const { user, calls, unmount } = renderHarness({
      initialActiveId: "a",
      onComplete: () => pending.promise,
    });
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    unmount();
    await act(async () => pending.resolve());
    expect(calls).toEqual([]);
    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it("stays on the last item after saving it and announces the queue is done only when every item is completed", async () => {
    const { user, calls, setStatuses } = renderHarness({
      initialActiveId: "c",
      statuses: { a: "completed", b: "completed" },
      onComplete: async () =>
        setStatuses({ a: "completed", b: "completed", c: "completed" }),
    });
    expect(screen.queryByText("All items reviewed.")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    expect(calls).toEqual([]);
    expect(await screen.findByText("All items reviewed.")).toBeInTheDocument();
    expect(screen.getByText("3 of 3 completed, 0 skipped, 0 flagged")).toBeInTheDocument();
  });

  it("does not announce completion when the last item saves but others are pending", async () => {
    const { user } = renderHarness({ initialActiveId: "c", onComplete: async () => undefined });
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    await screen.findByText("Saved item 3.");
    expect(screen.queryByText("All items reviewed.")).not.toBeInTheDocument();
  });

  it("disables saving while submitting is true", () => {
    render(<Harness initialActiveId="a" submitting />);
    expect(screen.getByRole("button", { name: "Save and continue" })).toBeDisabled();
  });

  it("moves focus to the new item when focus was inside the item that was saved", async () => {
    const { user } = renderHarness({
      initialActiveId: "a",
      onComplete: async () => {},
      renderItem: (item) => (
        <label>
          Note for {item.id}
          <input />
        </label>
      ),
    });
    screen.getByRole("textbox", { name: "Note for a" }).focus();
    await user.keyboard("{Control>}{Enter}{/Control}");
    await waitFor(() =>
      expect(screen.getByRole("region", { name: "Review queue: Item 2 of 3" })).toHaveFocus(),
    );
  });

  it("leaves focus on the submit button when the save started there", async () => {
    const { user } = renderHarness({ initialActiveId: "a", onComplete: async () => {} });
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Save and continue" })).toHaveFocus(),
    );
  });
});

describe("ReviewQueue focus recovery", () => {
  const disabledField = (item: TestItem, ctx: ReviewItemContext) => (
    <label>
      Note for {item.id}
      <textarea disabled={ctx.disabled} />
    </label>
  );
  const loseFocus = () => {
    // Browsers drop focus when the focused control is disabled; jsdom does not.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  };

  it("moves focus to the next item when a field that disables itself while saving had focus", async () => {
    const pending = deferred();
    const { user } = renderHarness({
      initialActiveId: "a",
      onComplete: () => pending.promise,
      renderItem: disabledField,
    });
    screen.getByRole("textbox", { name: "Note for a" }).focus();
    await user.keyboard("{Control>}{Enter}{/Control}");
    loseFocus();
    await act(async () => pending.resolve());
    await waitFor(() =>
      expect(screen.getByRole("region", { name: "Review queue: Item 2 of 3" })).toHaveFocus(),
    );
  });

  it("returns focus to Save and continue after a rejected save started there", async () => {
    const pending = deferred();
    const { user } = renderHarness({
      initialActiveId: "a",
      onComplete: () => pending.promise,
      onError: () => undefined,
    });
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    loseFocus();
    await act(async () => pending.reject(new Error("offline")));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Save and continue" })).toHaveFocus(),
    );
  });

  it("returns focus to Save and continue when the last item saves and nothing advances", async () => {
    const pending = deferred();
    const { user } = renderHarness({
      initialActiveId: "c",
      onComplete: () => pending.promise,
    });
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    loseFocus();
    await act(async () => pending.resolve());
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Save and continue" })).toHaveFocus(),
    );
  });

  // React 18 still has ReactDOM.render, which commits each update after an
  // await by itself. React 19 removed it.
  it.skipIf(!version.startsWith("18.")).each(["rejects", "saves the last item"])(
    "returns focus to Save and continue in an app that uses ReactDOM.render, when a save %s",
    async (outcome) => {
      const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
      const pending = deferred();
      const { user } = renderHarness(
        { initialActiveId: "c", onComplete: () => pending.promise, onError: () => undefined },
        { legacyRoot: true },
      );
      await user.click(screen.getByRole("button", { name: "Save and continue" }));
      loseFocus();
      if (outcome === "rejects") pending.reject(new Error("offline"));
      else pending.resolve();
      await waitFor(() =>
        expect(screen.getByRole("button", { name: "Save and continue" })).toHaveFocus(),
      );
      consoleError.mockRestore();
    },
  );

  it.skipIf(!version.startsWith("18."))(
    "doesn't advance over a move the app makes as the save finishes, in an app that uses ReactDOM.render",
    async () => {
      const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
      const pending = deferred();
      let move: (id: string) => void = () => {};
      function Item({ id, saving }: { id: string; saving: boolean }) {
        const [wasSaving, setWasSaving] = useState(false);
        if (saving && !wasSaving) setWasSaving(true);
        useLayoutEffect(() => {
          if (id === "a" && wasSaving && !saving) move("c");
        }, [id, saving, wasSaving]);
        return <p>{id}</p>;
      }
      const { user, setActiveId } = renderHarness(
        {
          initialActiveId: "a",
          onComplete: () => pending.promise,
          renderItem: (item, ctx) => <Item key={item.id} id={item.id} saving={ctx.saving} />,
        },
        { legacyRoot: true },
      );
      move = setActiveId;
      await user.click(screen.getByRole("button", { name: "Save and continue" }));
      pending.resolve();
      await waitFor(() =>
        expect(screen.getByRole("button", { name: "Save and continue" })).toBeEnabled(),
      );
      expect(screen.getByRole("region", { name: "Review queue: Item 3 of 3" })).toBeInTheDocument();
      consoleError.mockRestore();
    },
  );

  it("moves focus to the new item when the consumer changes activeId from outside", () => {
    const { setActiveId } = renderHarness({
      initialActiveId: "a",
      renderItem: (item) => (
        <label>
          Note for {item.id}
          <input />
        </label>
      ),
    });
    screen.getByRole("textbox", { name: "Note for a" }).focus();
    act(() => setActiveId("c"));
    expect(screen.getByRole("region", { name: "Review queue: Item 3 of 3" })).toHaveFocus();
  });

  it("does not take focus from the toolbar when activeId changes", async () => {
    const { user } = renderHarness({ initialActiveId: "a" });
    await user.click(screen.getByRole("button", { name: "Next item" }));
    expect(screen.getByRole("button", { name: "Next item" })).toHaveFocus();
  });
});

describe("ReviewQueue list changes during a save", () => {
  it("keeps a rejected save's error with its item id, and numbers it at render time", async () => {
    const pending = deferred();
    const onError = vi.fn();
    const { user, setItems, setActiveId } = renderHarness({
      initialActiveId: "a",
      onComplete: () => pending.promise,
      onError,
    });
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    act(() => {
      setItems([{ id: "b", text: "Second" }, { id: "c", text: "Third" }]);
      setActiveId("b");
    });
    await act(async () => pending.reject(new Error("offline")));
    expect(onError).toHaveBeenCalledWith(new Error("offline"), "a");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    act(() =>
      setItems([
        { id: "b", text: "Second" },
        { id: "c", text: "Third" },
        { id: "a", text: "First" },
      ]),
    );
    await user.click(screen.getByText("All items (3)"));
    await user.click(
      screen.getByRole("button", { name: "Item 3: pending, not saved" }),
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Item 3 was not saved. Your answers are kept, so you can try again.",
    );
  });

  it("announces a rejected save for an item that is no longer active, numbered where the item is now", async () => {
    const pending = deferred();
    const { user, setItems } = renderHarness({
      initialActiveId: "a",
      onComplete: () => pending.promise,
      onError: () => undefined,
    });
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    await user.click(screen.getByRole("button", { name: "Next item" }));
    act(() =>
      setItems([
        { id: "b", text: "Second" },
        { id: "c", text: "Third" },
        { id: "a", text: "First" },
      ]),
    );
    await act(async () => pending.reject(new Error("offline")));
    const announcement = screen.getByText("Item 3 was not saved.");
    expect(announcement.closest("[aria-live]")).not.toBeNull();
    // The reviewer is on another item, so there is no alert for this one.
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("marks a failed save in the item list until the item saves", async () => {
    const first = deferred();
    const onComplete = vi
      .fn<(item: TestItem) => Promise<void>>()
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce(undefined);
    const { user, calls } = renderHarness({
      initialActiveId: "a",
      initialFlagged: ["a"],
      onComplete,
      onError: () => undefined,
    });
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    await user.click(screen.getByRole("button", { name: "Next item" }));
    await act(async () => first.reject(new Error("offline")));
    await user.click(screen.getByText("All items (3)"));
    await user.click(
      screen.getByRole("button", { name: "Item 1: pending, flagged, not saved" }),
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Item 1 was not saved.");
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    await waitFor(() => expect(calls.at(-1)).toEqual(["b", "advance"]));
    expect(
      screen.getByRole("button", { name: "Item 1: pending, flagged" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Item 1 was not saved.")).not.toBeInTheDocument();
  });

  it("does not advance after a reorder unless the saved item is still active", async () => {
    const pending = deferred();
    const { user, calls, setItems } = renderHarness({
      initialActiveId: "a",
      onComplete: () => pending.promise,
    });
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    act(() =>
      setItems([
        { id: "c", text: "Third" },
        { id: "a", text: "First" },
        { id: "b", text: "Second" },
      ]),
    );
    await act(async () => pending.resolve());
    // "a" is still active, so it advances to the item now after it.
    expect(calls).toEqual([["b", "advance"]]);
  });
});

describe("ReviewQueue skip, flag and undo", () => {
  it("never asks the consumer to move to the item that is already active when undoing", async () => {
    // Save a, leave for b while it is in flight, let it finish, then undo twice:
    // the first undo returns to a ("complete"), the second consumes the
    // navigation record whose target is a, which is already active.
    const pending = deferred();
    const { user, calls, recorder } = renderHarness({
      initialActiveId: "a",
      onComplete: () => pending.promise,
    });
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    await user.click(screen.getByRole("button", { name: "Next item" }));
    await act(async () => pending.resolve());
    await user.click(screen.getByRole("button", { name: "Undo" }));
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(calls).toEqual([
      ["b", "next"],
      ["a", "undo"],
    ]);
    expect(recorder.undos).toEqual([
      { itemId: "a", action: "complete" },
      { itemId: "a", action: "navigate" },
    ]);
  });

  it("hides Skip without onSkip and Flag without onFlaggedChange", () => {
    render(<Harness initialActiveId="a" withSkip={false} withFlags={false} />);
    expect(screen.queryByRole("button", { name: "Skip item" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Flag item" })).not.toBeInTheDocument();
  });

  it("groups the actions without claiming the toolbar pattern", () => {
    render(<Harness initialActiveId="a" />);
    expect(screen.getByRole("group", { name: "Queue actions" })).toBeInTheDocument();
    expect(screen.queryByRole("toolbar")).not.toBeInTheDocument();
  });

  it("skips the active item and moves to the next one", async () => {
    const { user, calls, recorder } = renderHarness({ initialActiveId: "a" });
    await user.click(screen.getByRole("button", { name: "Skip item" }));
    expect(recorder.skips).toEqual(["a"]);
    expect(calls).toEqual([["b", "skip"]]);
  });

  it("skips the last item without moving", async () => {
    const { user, calls, recorder } = renderHarness({ initialActiveId: "c" });
    await user.click(screen.getByRole("button", { name: "Skip item" }));
    expect(recorder.skips).toEqual(["c"]);
    expect(calls).toEqual([]);
    expect(screen.getByRole("button", { name: "Undo" })).toBeEnabled();
  });

  it("toggles a flag without touching the status", async () => {
    const { user, recorder } = renderHarness({
      initialActiveId: "a",
      statuses: { a: "completed" },
    });
    const flag = screen.getByRole("button", { name: "Flag item" });
    expect(flag).toHaveAttribute("aria-pressed", "false");
    await user.click(flag);
    expect(recorder.flagChanges).toEqual([["a", true]]);
    expect(screen.getByRole("button", { name: "Flag item" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByText(/1 flagged/)).toBeInTheDocument();
    expect(screen.getByText(/1 of 3 completed/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Flag item" }));
    expect(recorder.flagChanges.at(-1)).toEqual(["a", false]);
  });

  it("disables Skip, Flag and Undo like Previous and Next", () => {
    render(<Harness initialActiveId="a" disabled />);
    for (const name of ["Skip item", "Flag item", "Undo"]) {
      expect(screen.getByRole("button", { name })).toBeDisabled();
    }
  });

  it("starts with Undo disabled", () => {
    render(<Harness initialActiveId="a" />);
    expect(screen.getByRole("button", { name: "Undo" })).toBeDisabled();
  });

  it("undoes navigation, flag, skip and completion in reverse order", async () => {
    const pending = deferred();
    const { user, calls, recorder } = renderHarness({
      initialActiveId: "a",
      onComplete: () => pending.promise,
    });
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    await act(async () => pending.resolve());
    await user.click(screen.getByRole("button", { name: "Flag item" }));
    await user.click(screen.getByRole("button", { name: "Skip item" }));
    await user.click(screen.getByRole("button", { name: "Previous item" }));
    const undo = screen.getByRole("button", { name: "Undo" });
    await user.click(undo);
    await user.click(undo);
    await user.click(undo);
    await user.click(undo);
    expect(recorder.undos).toEqual([
      { itemId: "c", action: "navigate" },
      { itemId: "b", action: "skip" },
      { itemId: "b", action: "flag" },
      { itemId: "a", action: "complete" },
    ]);
    expect(recorder.flagChanges.at(-1)).toEqual(["b", false]);
    expect(calls.at(-1)).toEqual(["a", "undo"]);
    expect(undo).toBeDisabled();
  });

  it("drops undo records whose item has left the queue", async () => {
    const { user, recorder } = renderHarness({ initialActiveId: "a" });
    await user.click(screen.getByRole("button", { name: "Flag item" }));
    await user.click(screen.getByRole("button", { name: "Next item" }));
    await user.click(screen.getByRole("button", { name: "Flag item" }));
    act(() => {
      recorder.setItems([{ id: "a", text: "First" }, { id: "c", text: "Third" }]);
      recorder.setActiveId("c");
    });
    await user.click(screen.getByRole("button", { name: "Undo" }));
    // The flag on removed "b" is dropped; the navigation record is "a"'s move.
    expect(recorder.undos).toEqual([{ itemId: "a", action: "navigate" }]);
    expect(recorder.flagChanges.at(-1)).toEqual(["b", true]);
  });

  it("disables Undo when every record belongs to an item that left the queue", async () => {
    const { user, recorder } = renderHarness({
      initialActiveId: "b",
      shortcuts: true,
    });
    await user.click(screen.getByRole("button", { name: "Flag item" }));
    expect(screen.getByRole("button", { name: "Undo" })).toBeEnabled();
    act(() => {
      recorder.setItems([{ id: "a", text: "First" }, { id: "c", text: "Third" }]);
      recorder.setActiveId("a");
    });
    const undo = screen.getByRole("button", { name: "Undo" });
    expect(undo).toBeDisabled();
    screen.getByRole("button", { name: "Next item" }).focus();
    await user.keyboard("z");
    expect(recorder.undos).toEqual([]);
  });

  it("disables Skip and its shortcut while the active item is saving", async () => {
    const pending = deferred();
    const { user, recorder } = renderHarness({
      initialActiveId: "a",
      shortcuts: true,
      onComplete: () => pending.promise,
    });
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    expect(screen.getByRole("button", { name: /^Skip item/ })).toBeDisabled();
    screen.getByRole("button", { name: /^Flag item/ }).focus();
    await user.keyboard("s");
    expect(recorder.skips).toEqual([]);
    await act(async () => pending.resolve());
    expect(screen.getByRole("button", { name: /^Skip item/ })).toBeEnabled();
  });

  it("caps the undo stack at 50 records", async () => {
    const { user, recorder } = renderHarness({ initialActiveId: "a" });
    const flag = screen.getByRole("button", { name: "Flag item" });
    for (let i = 0; i < 55; i += 1) await user.click(flag);
    const undo = screen.getByRole("button", { name: "Undo" });
    for (let i = 0; i < 50; i += 1) await user.click(undo);
    expect(undo).toBeDisabled();
    expect(recorder.undos).toHaveLength(50);
  });
});

describe("ReviewQueue draft protection", () => {
  /** The message for a move that resolved to nowhere, in the visible polite live region. */
  function expectDraftKeptMessage() {
    const message = screen.getByText(
      "That move is no longer available, so your draft was kept.",
    );
    expect(message).toBeVisible();
    expect(message.closest('[aria-live="polite"]')).not.toBeNull();
  }

  it("keeps the draft when a list change leaves undo nowhere to go by the time the reviewer discards", async () => {
    // Undo would return to b. While the confirmation is open the consumer
    // removes b, so the newest record left is the move from a, whose target
    // is a, the item already active. Discard must not throw the draft away.
    const onDraftDiscard = vi.fn();
    let dirtyA = false;
    const { user, calls, setItems, recorder } = renderHarness({
      initialActiveId: "a",
      isDirty: (item) => item.id === "a" && dirtyA,
      onDraftDiscard,
    });
    await user.click(screen.getByRole("button", { name: "Next item" }));
    await user.click(screen.getByRole("button", { name: "Previous item" }));
    dirtyA = true;
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    act(() =>
      setItems([
        { id: "a", text: "First" },
        { id: "c", text: "Third" },
      ]),
    );
    await user.click(screen.getByRole("button", { name: "Discard changes" }));
    expect(onDraftDiscard).not.toHaveBeenCalled();
    expect(calls).toEqual([
      ["b", "next"],
      ["a", "previous"],
    ]);
    expect(recorder.undos).toEqual([]);
    expectDraftKeptMessage();
  });

  it("Discard undoes the move the reviewer asked to undo, not a save that finished while the confirmation was open", async () => {
    // A's save is in flight, and the reviewer moves to b, which never asks
    // because a's draft is the one being saved. On b they make a draft and
    // press Undo, which would return to a, so the confirmation opens. While it
    // is open, a's save finishes and adds a completion record. Discard must
    // undo the move the reviewer saw, and leave the completion alone.
    const pending = deferred();
    const onDraftDiscard = vi.fn();
    const { user, calls, recorder } = renderHarness({
      initialActiveId: "a",
      isDirty: (item) => item.id === "b",
      onDraftDiscard,
      onComplete: () => pending.promise,
    });
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    await user.click(screen.getByRole("button", { name: "Next item" }));
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    await act(async () => pending.resolve());
    expect(screen.getByText("Saved item 1.")).toBeInTheDocument();
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Discard changes" }));
    expect(onDraftDiscard).toHaveBeenCalledWith("b");
    expect(calls).toEqual([
      ["b", "next"],
      ["a", "undo"],
    ]);
    expect(recorder.undos).toEqual([{ itemId: "a", action: "navigate" }]);

    // The completion is still the consumer's to undo, as the next record.
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(recorder.undos).toEqual([
      { itemId: "a", action: "navigate" },
      { itemId: "a", action: "complete" },
    ]);
    expect(calls).toEqual([
      ["b", "next"],
      ["a", "undo"],
    ]);
  });

  it("Discard returns to the item the reviewer asked to undo back to, even when a save for another item finished meanwhile", async () => {
    // Undo would return to b. While the confirmation is open, a's save
    // finishes. Discard must still go to b, not to a.
    const pending = deferred();
    const { user, calls, recorder } = renderHarness({
      initialActiveId: "a",
      isDirty: (item) => item.id === "c",
      onComplete: () => pending.promise,
    });
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    await user.click(screen.getByRole("button", { name: "Next item" }));
    await user.click(screen.getByRole("button", { name: "Next item" }));
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    await act(async () => pending.resolve());

    await user.click(screen.getByRole("button", { name: "Discard changes" }));
    expect(calls).toEqual([
      ["b", "next"],
      ["c", "next"],
      ["b", "undo"],
    ]);
    expect(recorder.undos).toEqual([{ itemId: "b", action: "navigate" }]);
    expect(screen.getByRole("region", { name: "Review queue: Item 2 of 3" })).toBeInTheDocument();
  });

  it("falls back to the next older record the reviewer could have undone when the one they asked about leaves, and keeps a save that finished meanwhile on top", async () => {
    // Undo would return to c. While the confirmation is open, a's save
    // finishes, and then the consumer removes c. Discard skips the completion,
    // which came after the reviewer asked, drops the move from c, and undoes
    // the move from b. The completion is then the next record to undo.
    const pending = deferred();
    const onDraftDiscard = vi.fn();
    const { user, calls, recorder, setItems } = renderHarness({
      items: [
        { id: "a", text: "First" },
        { id: "b", text: "Second" },
        { id: "c", text: "Third" },
        { id: "d", text: "Fourth" },
      ],
      initialActiveId: "a",
      isDirty: (item) => item.id === "d",
      onDraftDiscard,
      onComplete: () => pending.promise,
    });
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    await user.click(screen.getByRole("button", { name: "Next item" }));
    await user.click(screen.getByRole("button", { name: "Next item" }));
    await user.click(screen.getByRole("button", { name: "Next item" }));
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    await act(async () => pending.resolve());
    act(() =>
      setItems([
        { id: "a", text: "First" },
        { id: "b", text: "Second" },
        { id: "d", text: "Fourth" },
      ]),
    );
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Discard changes" }));
    expect(onDraftDiscard).toHaveBeenCalledWith("d");
    expect(calls).toEqual([
      ["b", "next"],
      ["c", "next"],
      ["d", "next"],
      ["b", "undo"],
    ]);
    expect(recorder.undos).toEqual([{ itemId: "b", action: "navigate" }]);
    expect(screen.getByRole("region", { name: "Review queue: Item 2 of 3" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(recorder.undos).toEqual([
      { itemId: "b", action: "navigate" },
      { itemId: "a", action: "complete" },
    ]);
    expect(calls.at(-1)).toEqual(["a", "undo"]);
  });

  it("does not let a save that finished during the confirmation enable Undo once its item has left", async () => {
    // Undo would return to b. While the confirmation is open, a's save
    // finishes, and then the consumer removes a. Discard undoes the move from
    // b. What is left on the stack belongs to a, which has left, so Undo has
    // nothing to undo.
    const pending = deferred();
    const { user, recorder, setItems } = renderHarness({
      initialActiveId: "a",
      isDirty: (item) => item.id === "c",
      onComplete: () => pending.promise,
    });
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    await user.click(screen.getByRole("button", { name: "Next item" }));
    await user.click(screen.getByRole("button", { name: "Next item" }));
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    await act(async () => pending.resolve());
    act(() =>
      setItems([
        { id: "b", text: "Second" },
        { id: "c", text: "Third" },
      ]),
    );

    await user.click(screen.getByRole("button", { name: "Discard changes" }));
    expect(recorder.undos).toEqual([{ itemId: "b", action: "navigate" }]);
    expect(screen.getByRole("region", { name: "Review queue: Item 1 of 2" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Undo" })).toBeDisabled();
  });

  it("undo on the item it would return to makes no move call", async () => {
    // Undo would return to a; while the confirmation is open the consumer
    // moves to a, so the pending confirmation is dropped. Pressing Undo again
    // on a with a clean target runs without asking and without a move call.
    const onDraftDiscard = vi.fn();
    const { user, calls, setActiveId } = renderHarness({
      initialActiveId: "a",
      isDirty: (item) => item.id === "b",
      onDraftDiscard,
    });
    await user.click(screen.getByRole("button", { name: "Next item" }));
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    act(() => setActiveId("a"));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(onDraftDiscard).not.toHaveBeenCalled();
    expect(calls).toEqual([["b", "next"]]);
  });

  it("asks before leaving an item with unsaved changes, and Keep editing stays", async () => {
    const { user, calls } = renderHarness({
      initialActiveId: "a",
      isDirty: (item) => item.id === "a",
    });
    await user.click(screen.getByRole("button", { name: "Next item" }));
    const dialog = screen.getByRole("alertdialog", { name: "Unsaved changes" });
    expect(dialog).toHaveTextContent("Item 1 has unsaved changes.");
    expect(
      within(dialog).getByRole("button", { name: "Keep editing" }),
    ).toHaveFocus();
    expect(screen.getByRole("button", { name: "Save and continue" })).toBeDisabled();
    await user.click(within(dialog).getByRole("button", { name: "Keep editing" }));
    expect(calls).toEqual([]);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next item" })).toHaveFocus();
  });

  it("Discard changes reports the discard, then moves", async () => {
    const onDraftDiscard = vi.fn();
    const { user, calls } = renderHarness({
      initialActiveId: "a",
      isDirty: () => true,
      onDraftDiscard,
    });
    await user.click(screen.getByRole("button", { name: "Skip item" }));
    await user.click(screen.getByRole("button", { name: "Discard changes" }));
    expect(onDraftDiscard).toHaveBeenCalledWith("a");
    expect(calls).toEqual([["b", "skip"]]);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Skip item" })).toHaveFocus();
  });

  it("Escape in the confirmation keeps editing", async () => {
    const { user, calls } = renderHarness({
      initialActiveId: "a",
      isDirty: () => true,
    });
    await user.click(screen.getByRole("button", { name: "Next item" }));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(calls).toEqual([]);
    expect(screen.getByRole("button", { name: "Next item" })).toHaveFocus();
  });

  it("never asks when advancing after a save", async () => {
    const { user, calls } = renderHarness({
      initialActiveId: "a",
      isDirty: () => true,
      onComplete: async () => {},
    });
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    await waitFor(() => expect(calls).toEqual([["b", "advance"]]));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("guards previous, select and undo, but not flagging or a clean item", async () => {
    const dirty = { current: false };
    const { user, calls } = renderHarness({
      initialActiveId: "b",
      isDirty: () => dirty.current,
    });
    await user.click(screen.getByRole("button", { name: "Next item" }));
    expect(calls).toEqual([["c", "next"]]);
    dirty.current = true;

    await user.click(screen.getByRole("button", { name: "Flag item" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Previous item" }));
    await user.click(screen.getByRole("button", { name: "Keep editing" }));
    await user.click(screen.getByText("All items (3)"));
    await user.click(screen.getByRole("button", { name: "Item 1: pending" }));
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(calls).toEqual([["c", "next"]]);

    // Undoing the flag stays on the item, so it does not ask.
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    // Undoing the navigation leaves the item, so it asks.
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Discard changes" }));
    expect(calls).toEqual([
      ["c", "next"],
      ["b", "undo"],
    ]);
  });

  it("does not ask when leaving an item whose save is in flight, and never discards it", async () => {
    const pending = deferred();
    const onDraftDiscard = vi.fn();
    const { user, calls } = renderHarness({
      initialActiveId: "a",
      isDirty: () => true,
      onDraftDiscard,
      onComplete: () => pending.promise,
    });
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    await user.click(screen.getByRole("button", { name: "Next item" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(calls).toEqual([["b", "next"]]);
    await act(async () => pending.resolve());
    expect(onDraftDiscard).not.toHaveBeenCalled();
    expect(calls).toEqual([["b", "next"]]);
  });

  it("drops a confirmation when the active item changes under it, and never shows it again", async () => {
    const onDraftDiscard = vi.fn();
    const { user, calls, setActiveId } = renderHarness({
      initialActiveId: "a",
      isDirty: () => true,
      onDraftDiscard,
    });
    await user.click(screen.getByRole("button", { name: "Next item" }));
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    act(() => setActiveId("b"));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    // Focus goes back to the control that opened it, not to the page.
    expect(screen.getByRole("button", { name: "Next item" })).toHaveFocus();
    act(() => setActiveId("a"));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(onDraftDiscard).not.toHaveBeenCalled();
    expect(calls).toEqual([]);
  });

  // Next.js keeps a visited page hidden, and React runs its effects again when it is shown again.
  // React 18 has no Activity, so there this can't happen.
  it.skipIf(Activity === undefined)("doesn't take focus again when its page is hidden and shown after a confirmation was dropped", async () => {
    const user = userEvent.setup();
    const recorder = createRecorder();
    const page = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>
        <Harness initialActiveId="a" isDirty={() => true} recorder={recorder} />
      </Activity>
    );
    const { rerender } = render(page("visible"));
    await user.click(screen.getByRole("button", { name: "Next item" }));
    act(() => recorder.setActiveId("b"));
    expect(screen.getByRole("button", { name: "Next item" })).toHaveFocus();
    act(() => (document.activeElement as HTMLElement).blur());
    rerender(page("hidden"));
    rerender(page("visible"));
    expect(document.body).toHaveFocus();
  });

  it("leaves focus alone when a confirmation is dropped while focus is outside the queue", async () => {
    const { user, setActiveId } = renderHarness({ initialActiveId: "a", isDirty: () => true });
    const outside = document.createElement("button");
    document.body.append(outside);
    await user.click(screen.getByRole("button", { name: "Next item" }));
    act(() => outside.focus());
    act(() => setActiveId("b"));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(outside).toHaveFocus();
    outside.remove();
  });

  it("works out where to go when the reviewer decides, so a list change while asking is respected", async () => {
    const onDraftDiscard = vi.fn();
    const { user, calls, setItems } = renderHarness({
      initialActiveId: "a",
      isDirty: () => true,
      onDraftDiscard,
    });
    await user.click(screen.getByRole("button", { name: "Next item" }));
    act(() => setItems([{ id: "a", text: "First" }, { id: "c", text: "Third" }]));
    await user.click(screen.getByRole("button", { name: "Discard changes" }));
    expect(onDraftDiscard).toHaveBeenCalledWith("a");
    expect(calls).toEqual([["c", "next"]]);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Review queue: Item 2 of 2" })).toBeInTheDocument();
  });

  it("keeps the draft when the chosen item left the list while asking", async () => {
    const onDraftDiscard = vi.fn();
    const { user, calls, setItems } = renderHarness({
      initialActiveId: "a",
      isDirty: () => true,
      onDraftDiscard,
    });
    await user.click(screen.getByText("All items (3)"));
    await user.click(screen.getByRole("button", { name: "Item 3: pending" }));
    act(() => setItems([{ id: "a", text: "First" }, { id: "b", text: "Second" }]));
    await user.click(screen.getByRole("button", { name: "Discard changes" }));
    expect(onDraftDiscard).not.toHaveBeenCalled();
    expect(calls).toEqual([]);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Review queue: Item 1 of 2" })).toBeInTheDocument();
    expectDraftKeptMessage();
  });

  it("says the draft was kept when the next item left the list while asking", async () => {
    const onDraftDiscard = vi.fn();
    const { user, calls, recorder, setItems } = renderHarness({
      initialActiveId: "b",
      isDirty: () => true,
      onDraftDiscard,
    });
    await user.click(screen.getByRole("button", { name: "Next item" }));
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    // c was the target. Without it, b is last and there is no next item.
    act(() => setItems([{ id: "a", text: "First" }, { id: "b", text: "Second" }]));
    await user.click(screen.getByRole("button", { name: "Discard changes" }));
    expect(onDraftDiscard).not.toHaveBeenCalled();
    expect(calls).toEqual([]);
    expect(recorder.skips).toEqual([]);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Review queue: Item 2 of 2" })).toBeInTheDocument();
    expectDraftKeptMessage();
  });

  it("can't start a save while the confirmation for a skip is open, so Discard still skips", async () => {
    // The reported sequence: a dirty draft, Skip, the confirmation opens, a
    // save starts for the active item, then Discard. The confirmation turns
    // the queue's saving off, so every way the form offers to start a save
    // does nothing, and Discard skips as usual.
    const onComplete = vi.fn();
    const onDraftDiscard = vi.fn();
    const { user, calls, recorder, lastContext } = renderHarness({
      initialActiveId: "a",
      isDirty: () => true,
      onDraftDiscard,
      onComplete,
      renderItem: (item) => (
        <label>
          {item.text} notes
          <input type="text" />
        </label>
      ),
    });
    await user.click(screen.getByRole("button", { name: "Skip item" }));
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();

    expect(screen.getByRole("button", { name: "Save and continue" })).toBeDisabled();
    fireEvent.submit(screen.getByRole("form", { name: "Review queue" }));
    fireEvent.keyDown(screen.getByRole("textbox", { name: "First notes" }), {
      key: "Enter",
      ctrlKey: true,
    });
    expect(onComplete).not.toHaveBeenCalled();
    expect(lastContext("a").saving).toBe(false);

    await user.click(screen.getByRole("button", { name: "Discard changes" }));
    expect(onDraftDiscard).toHaveBeenCalledWith("a");
    expect(recorder.skips).toEqual(["a"]);
    expect(calls).toEqual([["b", "skip"]]);
    expect(
      screen.queryByText("That move is no longer available, so your draft was kept."),
    ).not.toBeInTheDocument();
  });

  it("selecting the active item does nothing: no callback, no undo, no prompt", async () => {
    const { user, calls } = renderHarness({
      initialActiveId: "a",
      isDirty: () => true,
    });
    await user.click(screen.getByText("All items (3)"));
    await user.click(screen.getByRole("button", { name: "Item 1: pending" }));
    expect(calls).toEqual([]);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Undo" })).toBeDisabled();
  });
});

describe("ReviewQueue key guards", () => {
  function saveButton() {
    return screen.getByRole("button", { name: "Save and continue" });
  }

  it("saves exactly once on a plain Ctrl+Enter", () => {
    const onComplete = vi.fn();
    renderHarness({ initialActiveId: "a", onComplete });
    fireEvent.keyDown(saveButton(), { key: "Enter", ctrlKey: true });
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it("ignores a repeated Ctrl+Enter, so a held key saves nothing more", async () => {
    const onComplete = vi.fn();
    renderHarness({ initialActiveId: "a", onComplete });
    fireEvent.keyDown(saveButton(), { key: "Enter", ctrlKey: true });
    // Let the save settle and the queue advance, as it does while a key is held.
    await act(async () => {});
    for (let i = 0; i < 4; i += 1) {
      fireEvent.keyDown(saveButton(), { key: "Enter", ctrlKey: true, repeat: true });
      await act(async () => {});
    }
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["Ctrl+Alt+Enter", { ctrlKey: true, altKey: true }],
    ["Ctrl+Shift+Enter", { ctrlKey: true, shiftKey: true }],
    ["Cmd+Alt+Enter", { metaKey: true, altKey: true }],
    ["Ctrl+Enter ending IME composition", { ctrlKey: true, keyCode: 229 }],
    ["Ctrl+Enter during composition", { ctrlKey: true, isComposing: true }],
  ])("does not save on %s", (_name, modifiers) => {
    const onComplete = vi.fn();
    renderHarness({ initialActiveId: "a", onComplete });
    fireEvent.keyDown(saveButton(), { key: "Enter", ...modifiers });
    expect(onComplete).not.toHaveBeenCalled();
  });

  it("toggles the flag once for one press and four repeats of f", () => {
    const { recorder } = renderHarness({ initialActiveId: "a", shortcuts: true });
    const target = screen.getByRole("button", { name: "Next item" });
    target.focus();
    fireEvent.keyDown(target, { key: "f" });
    for (let i = 0; i < 4; i += 1) fireEvent.keyDown(target, { key: "f", repeat: true });
    expect(recorder.flagChanges).toEqual([["a", true]]);
  });

  it("skips once for one press and four repeats of s", () => {
    const { recorder } = renderHarness({ initialActiveId: "a", shortcuts: true });
    const target = screen.getByRole("button", { name: "Next item" });
    target.focus();
    fireEvent.keyDown(target, { key: "s" });
    for (let i = 0; i < 4; i += 1) fireEvent.keyDown(target, { key: "s", repeat: true });
    expect(recorder.skips).toEqual(["a"]);
  });

  it("undoes once for one press and four repeats of z", async () => {
    const { user, recorder } = renderHarness({ initialActiveId: "a", shortcuts: true });
    const flag = screen.getByRole("button", { name: "Flag item" });
    await user.click(flag);
    await user.click(screen.getByRole("button", { name: /^(Flag|Unflag) item/ }));
    const target = screen.getByRole("button", { name: "Next item" });
    target.focus();
    fireEvent.keyDown(target, { key: "z" });
    for (let i = 0; i < 4; i += 1) fireEvent.keyDown(target, { key: "z", repeat: true });
    expect(recorder.undos).toHaveLength(1);
  });

  describe("All items disclosure while the unsaved-changes dialog is open", () => {
    async function openDialog() {
      const view = renderHarness({ initialActiveId: "a", isDirty: () => true });
      await view.user.click(screen.getByRole("button", { name: "Next item" }));
      expect(screen.getByRole("alertdialog")).toBeInTheDocument();
      const summary = screen.getByText(/^All items/);
      const details = summary.closest("details");
      if (details === null) throw new Error("Missing details");
      return { ...view, summary, details };
    }

    it("ignores a click and Enter on the summary", async () => {
      const { user, summary, details } = await openDialog();
      expect(summary).toHaveAttribute("aria-disabled", "true");
      await user.click(summary);
      expect(details.open).toBe(false);
      summary.focus();
      await user.keyboard("{Enter}");
      await user.keyboard(" ");
      expect(details.open).toBe(false);
    });

    it("works again once the dialog closes", async () => {
      const { user, summary, details } = await openDialog();
      await user.click(screen.getByRole("button", { name: "Keep editing" }));
      expect(summary).not.toHaveAttribute("aria-disabled", "true");
      await user.click(summary);
      expect(details.open).toBe(true);
    });
  });
});

describe("ReviewQueue shortcuts", () => {
  it("ignores letters while shortcuts are off, which is the default", async () => {
    const { user, calls } = renderHarness({ initialActiveId: "a" });
    screen.getByRole("button", { name: "Next item" }).focus();
    await user.keyboard("j");
    expect(calls).toEqual([]);
    expect(screen.getByRole("button", { name: "Next item" })).not.toHaveAttribute(
      "aria-keyshortcuts",
    );
  });

  it("runs mapped actions only while focus is inside the queue", async () => {
    const { user, calls } = renderHarness({ initialActiveId: "a", shortcuts: true });
    const next = screen.getByRole("button", { name: "Next item" });
    next.focus();
    await user.keyboard("j");
    expect(calls).toEqual([["b", "next"]]);
    // body.focus() does not move focus, so blur the button to leave the queue.
    next.blur();
    expect(document.body).toHaveFocus();
    await user.keyboard("j");
    expect(calls).toHaveLength(1);
  });

  it("runs every default action and matches case-insensitively", async () => {
    const { user, calls, recorder } = renderHarness({
      initialActiveId: "b",
      shortcuts: true,
    });
    screen.getByRole("button", { name: "Next item" }).focus();
    await user.keyboard("k");
    await user.keyboard("{Shift>}F{/Shift}");
    await user.keyboard("s");
    await user.keyboard("z");
    expect(calls).toEqual([
      ["a", "previous"],
      ["b", "skip"],
      ["a", "undo"],
    ]);
    expect(recorder.flagChanges).toEqual([["a", true]]);
    expect(recorder.skips).toEqual(["a"]);
    expect(recorder.undos).toEqual([{ itemId: "a", action: "skip" }]);
  });

  it("lets letters reach text fields inside items", async () => {
    const { user, calls } = renderHarness({
      initialActiveId: "a",
      shortcuts: true,
      renderItem: () => (
        <label>
          Rationale
          <textarea />
        </label>
      ),
    });
    await user.type(screen.getByRole("textbox", { name: "Rationale" }), "jfks");
    expect(screen.getByRole("textbox", { name: "Rationale" })).toHaveValue("jfks");
    expect(calls).toEqual([]);
  });

  it("does not act on a key during IME composition", () => {
    const { calls } = renderHarness({ initialActiveId: "a", shortcuts: true });
    const next = screen.getByRole("button", { name: "Next item" });
    next.focus();
    fireEvent.keyDown(next, { key: "j", isComposing: true });
    expect(calls).toEqual([]);
  });

  it.each([
    ["Control", "ctrlKey"],
    ["Alt", "altKey"],
    ["Meta", "metaKey"],
  ])("leaves %s combinations to the browser", (_name, modifier) => {
    const { calls } = renderHarness({ initialActiveId: "a", shortcuts: true });
    const next = screen.getByRole("button", { name: "Next item" });
    next.focus();
    const notPrevented = fireEvent.keyDown(next, { key: "j", [modifier]: true });
    expect(notPrevented).toBe(true);
    expect(calls).toEqual([]);
  });

  it("respects remapping and turned-off actions, and shows the keys", async () => {
    const { user, calls } = renderHarness({
      initialActiveId: "b",
      shortcuts: { next: "n", previous: null },
    });
    const next = screen.getByRole("button", { name: "Next item" });
    expect(next).toHaveAttribute("aria-keyshortcuts", "N");
    expect(next).toHaveTextContent("N");
    expect(
      screen.getByRole("button", { name: "Previous item" }),
    ).not.toHaveAttribute("aria-keyshortcuts");
    expect(screen.getByRole("button", { name: "Skip item" })).toHaveAttribute(
      "aria-keyshortcuts",
      "S",
    );
    next.focus();
    await user.keyboard("j");
    await user.keyboard("k");
    await user.keyboard("n");
    expect(calls).toEqual([["c", "next"]]);
  });

  it("does nothing for an action whose button is disabled", async () => {
    const { user, calls, recorder } = renderHarness({
      initialActiveId: "a",
      shortcuts: true,
    });
    screen.getByRole("button", { name: "Save and continue" }).focus();
    await user.keyboard("k");
    await user.keyboard("z");
    expect(calls).toEqual([]);
    expect(recorder.undos).toEqual([]);
  });

  it.each([
    ["disabled", { disabled: true }],
    ["submitting", { submitting: true }],
  ])("does nothing while the queue is %s, even with focus inside it", async (_name, flags) => {
    const { user, calls } = renderHarness({
      initialActiveId: "a",
      shortcuts: true,
      renderItem: () => <input type="checkbox" aria-label="Looks right" />,
      ...flags,
    });
    const checkbox = screen.getByRole("checkbox", { name: "Looks right" });
    checkbox.focus();
    expect(checkbox).toHaveFocus();
    await user.keyboard("j");
    expect(calls).toEqual([]);
  });

  it("goes through draft protection and is ignored while the confirmation is open", async () => {
    const { user, calls } = renderHarness({
      initialActiveId: "a",
      shortcuts: true,
      isDirty: () => true,
    });
    screen.getByRole("button", { name: "Next item" }).focus();
    await user.keyboard("j");
    expect(calls).toEqual([]);
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    await user.keyboard("j");
    expect(calls).toEqual([]);
    await user.click(screen.getByRole("button", { name: "Discard changes" }));
    expect(calls).toEqual([["b", "next"]]);
  });

  it("does not offer shortcuts for invalid mappings and reports the error", () => {
    renderHarness({ initialActiveId: "a", shortcuts: { next: "k" } });
    expect(screen.getByRole("alert")).toHaveTextContent(
      '"k" is assigned to more than one action.',
    );
  });

  // "ß" becomes "SS", "µ" a Greek letter that looks like M, and "ı" a plain I.
  it.each(["ß", "µ", "ı"])("shows %s as it is, since its capital is another key", (key) => {
    renderHarness({ initialActiveId: "a", shortcuts: { next: key } });
    expect(screen.getByRole("button", { name: "Next item" })).toHaveAttribute("aria-keyshortcuts", key);
  });

  it("says why it rejects a key that isn't one character", () => {
    renderHarness({ initialActiveId: "a", shortcuts: { next: "ArrowDown" } });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "The next shortcut has to be one character, and not a space.",
    );
  });
});

describe("ReviewQueue with embedded judgment components", () => {
  const items: readonly ReviewQueueItem[] = [{ id: "one" }, { id: "two" }];

  function PairQueue({ onComplete }: { onComplete: () => void }) {
    const [activeId, setActiveId] = useState("one");
    const [value, setValue] = useState<Preference | null>(null);
    const [rationale, setRationale] = useState("");
    return (
      <ReviewQueue
        label="Pairs"
        items={items}
        activeId={activeId}
        onActiveIdChange={(id) => setActiveId(id)}
        statuses={{}}
        getCompletion={() => {
          const completion = getPairwiseCompletion({ value });
          return completion.complete
            ? { complete: true }
            : { complete: false, message: "The overall preference still needs an answer." };
        }}
        onComplete={onComplete}
        renderItem={(_item, ctx) => (
          <PairwiseCompare
            mode="embedded"
            responseA={{ id: "a", content: "Alpha text" }}
            responseB={{ id: "b", content: "Bravo text" }}
            value={value}
            onValueChange={setValue}
            rationale={rationale}
            onRationaleChange={setRationale}
            showValidation={ctx.showValidation}
            disabled={ctx.disabled}
          />
        )}
      />
    );
  }

  const rubric: Rubric = {
    id: "quality",
    criteria: [
      { id: "clarity", kind: "numeric", label: "Clarity", min: 1, max: 5, direction: "higher-is-better" },
    ],
  };

  function RubricQueue({ onComplete }: { onComplete: () => void }) {
    const [activeId, setActiveId] = useState("one");
    const [value, setValue] = useState<RubricScorerValue>({});
    return (
      <ReviewQueue
        label="Rubrics"
        items={items}
        activeId={activeId}
        onActiveIdChange={(id) => setActiveId(id)}
        statuses={{}}
        getCompletion={() =>
          getRubricScorerCompletion(rubric, value).status === "complete"
            ? { complete: true }
            : { complete: false, message: "Clarity still needs an answer." }
        }
        onComplete={onComplete}
        renderItem={(_item, ctx) => (
          <RubricScorer
            mode="embedded"
            rubric={rubric}
            response={{ id: "x", content: "Rubric response" }}
            value={value}
            onValueChange={setValue}
            showValidation={ctx.showValidation}
            disabled={ctx.disabled}
          />
        )}
      />
    );
  }

  it("shows the queue's own message for an embedded Pairwise Compare with no preference, then saves once one is chosen", async () => {
    const user = userEvent.setup();
    const onComplete = vi.fn();
    render(<PairQueue onComplete={onComplete} />);
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Item 1 is not complete: The overall preference still needs an answer.",
    );
    expect(onComplete).not.toHaveBeenCalled();
    await user.click(screen.getAllByRole("radio")[0]);
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1));
  });

  it("shows the queue's own message for an embedded Rubric Scorer with a required criterion unscored, then saves once it is scored", async () => {
    const user = userEvent.setup();
    const onComplete = vi.fn();
    render(<RubricQueue onComplete={onComplete} />);
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Item 1 is not complete: Clarity still needs an answer.",
    );
    expect(onComplete).not.toHaveBeenCalled();
    await user.click(screen.getAllByRole("radio")[0]);
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1));
  });
});

describe("ReviewQueue focus after a control disables itself", () => {
  const next = () => screen.getByRole("button", { name: /^Next item/ });

  it("focuses the item once a deferred move disables Next", async () => {
    const user = userEvent.setup();
    const recorder = createRecorder();
    render(<Harness recorder={recorder} initialActiveId="b" deferActiveId />);
    next().focus();
    await user.keyboard("{Enter}");
    expect(next()).toHaveFocus();
    act(() => recorder.setActiveId("c"));
    expect(screen.getByRole("region", { name: /Item 3 of 3$/ })).toHaveFocus();
  });

  it("leaves focus alone when the reviewer had already left the queue", async () => {
    const user = userEvent.setup();
    const recorder = createRecorder();
    render(
      <>
        <Harness recorder={recorder} initialActiveId="a" />
        <button type="button">Outside</button>
      </>,
    );
    next().focus();
    await user.keyboard("{Enter}");
    // Left for nothing in particular, as a click on the page does.
    act(() => next().blur());
    act(() => recorder.setActiveId("c"));
    expect(next()).toBeDisabled();
    expect(document.body).toHaveFocus();

    act(() => recorder.setActiveId("b"));
    next().focus();
    act(() => screen.getByRole("button", { name: "Outside" }).focus());
    act(() => recorder.setActiveId("c"));
    expect(screen.getByRole("button", { name: "Outside" })).toHaveFocus();
  });
});

describe("ReviewQueue not-complete alert", () => {
  function Drafted() {
    const [answers, setAnswers] = useState<readonly string[]>([]);
    const needed = ["Tone", "Clarity"].filter((name) => !answers.includes(name));
    return (
      <Harness
        getCompletion={() =>
          needed.length === 0
            ? { complete: true }
            : { complete: false, message: `${needed.join(" and ")} missing.` }
        }
        renderItem={() =>
          ["Tone", "Clarity"].map((name) => (
            <button
              key={name}
              type="button"
              onClick={() =>
                setAnswers((current) =>
                  current.includes(name)
                    ? current.filter((entry) => entry !== name)
                    : [...current, name],
                )
              }
            >
              {name}
            </button>
          ))
        }
      />
    );
  }

  it("follows the answers, and goes once the item is complete", async () => {
    const user = userEvent.setup();
    render(<Drafted />);
    await user.click(screen.getByRole("button", { name: "Save and continue" }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Item 1 is not complete: Tone and Clarity missing.",
    );
    await user.click(screen.getByRole("button", { name: "Tone" }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Item 1 is not complete: Clarity missing.",
    );
    await user.click(screen.getByRole("button", { name: "Clarity" }));
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
