import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { useState } from "react";
import { describe, expect, it } from "vitest";

import {
  ReviewQueue,
  type ReviewItemContext,
  type ReviewNavigationReason,
  type ReviewQueueItem,
  type ReviewStatuses,
  type ReviewUndoEntry,
} from "../../registry/evalcn/ui/review-queue";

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
}

interface Recorder {
  calls: [string, ReviewNavigationReason][];
  skips: string[];
  flagChanges: [string, boolean][];
  undos: ReviewUndoEntry[];
  contexts: Map<string, ReviewItemContext>;
  setItems: (items: readonly TestItem[]) => void;
  setStatuses: (statuses: ReviewStatuses) => void;
}

function createRecorder(): Recorder {
  return {
    calls: [],
    skips: [],
    flagChanges: [],
    undos: [],
    contexts: new Map(),
    setItems: () => undefined,
    setStatuses: () => undefined,
  };
}

function Harness({
  items: initialItems = defaultItems,
  initialActiveId = "a",
  statuses: initialStatuses = {},
  initialFlagged = [],
  withFlags = true,
  withSkip = true,
  recorder = createRecorder(),
}: HarnessProps) {
  const [items, setItems] = useState(initialItems);
  const [activeId, setActiveId] = useState(initialActiveId);
  const [statuses, setStatuses] = useState(initialStatuses);
  const [flagged, setFlagged] = useState(initialFlagged);
  recorder.setItems = setItems;
  recorder.setStatuses = setStatuses;

  const common = {
    label: "Review queue",
    items,
    activeId,
    onActiveIdChange: (id: string, reason: ReviewNavigationReason) => {
      recorder.calls.push([id, reason]);
      setActiveId(id);
    },
    statuses,
    renderItem: (item: TestItem, ctx: ReviewItemContext) => {
      recorder.contexts.set(item.id, ctx);
      return (
        <p>
          {item.text} ({ctx.index + 1} of {ctx.total}, {ctx.status})
        </p>
      );
    },
    getCompletion: () => ({ complete: true as const }),
    onComplete: () => undefined,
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

function renderHarness(props: HarnessProps = {}) {
  const user = userEvent.setup();
  const recorder = createRecorder();
  const view = render(<Harness {...props} recorder={recorder} />);
  return { user, recorder, calls: recorder.calls, ...view };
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
      screen.getByRole("region", { name: "Item 2 of 3" }),
    ).toBeInTheDocument();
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

  it("has no axe violations", async () => {
    const { container } = render(<Harness initialActiveId="a" />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
