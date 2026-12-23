import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { describe, expect, it, vi } from "vitest";

import {
  EvalMatrix,
  type EvalMatrixCell,
  type EvalMatrixCellRef,
  type EvalMatrixColumn,
  type EvalMatrixRow,
  type EvalMatrixSort,
} from "../../registry/evalcn/ui/eval-matrix";

const rows: readonly EvalMatrixRow[] = [
  { id: "model-a", label: "Model A" },
  { id: "model-b", label: "Model B" },
  { id: "model-c", label: "Model C" },
];

const columns: readonly EvalMatrixColumn[] = [
  {
    id: "accuracy",
    label: "Accuracy",
    direction: "higher-is-better",
    format: (v) => v.toFixed(2),
    threshold: { value: 0.6, label: "Below 0.60 target" },
  },
  { id: "latency", label: "Latency", direction: "lower-is-better", format: (v) => `${v} ms` },
  { id: "cost", label: "Cost", direction: "lower-is-better", format: (v) => `$${v.toFixed(2)}` },
];

// Model A: all present. Model B: accuracy 0.5 (misses), latency null. Model C: accuracy missing, latency 90, cost 0.30.
const cells: readonly EvalMatrixCell[] = [
  { rowId: "model-a", columnId: "accuracy", value: 0.9 },
  { rowId: "model-a", columnId: "latency", value: 120 },
  { rowId: "model-a", columnId: "cost", value: 0.2 },
  { rowId: "model-b", columnId: "accuracy", value: 0.5 },
  { rowId: "model-b", columnId: "latency", value: null },
  { rowId: "model-b", columnId: "cost", value: 0.1 },
  { rowId: "model-c", columnId: "latency", value: 90 },
  { rowId: "model-c", columnId: "cost", value: 0.3 },
];

const label = "Model comparison";
const base = { label, rows, columns, cells };

function rowLabels(): string[] {
  return screen.getAllByRole("rowheader").map((th) => th.textContent ?? "");
}

describe("EvalMatrix", () => {
  it("renders a native table with a caption, column headers and row headers", () => {
    render(<EvalMatrix {...base} />);
    expect(screen.getByRole("table", { name: label })).toBeInTheDocument();
    expect(screen.getAllByRole("columnheader").map((th) => th.textContent)).toEqual([
      "Model",
      "Accuracy",
      "Latency",
      "Cost",
    ]);
    expect(rowLabels()).toEqual(["Model A", "Model B", "Model C"]);
  });

  it("uses a custom row header", () => {
    render(<EvalMatrix {...base} rowHeader="System" />);
    expect(screen.getByRole("columnheader", { name: "System" })).toBeInTheDocument();
  });

  it("shows null and missing cells as No result, never 0 or NaN", () => {
    const { container } = render(<EvalMatrix {...base} />);
    // Model B latency is an explicit null; Model C accuracy has no cell at all.
    const rowB = screen.getByRole("row", { name: /Model B/ });
    const rowC = screen.getByRole("row", { name: /Model C/ });
    expect(within(rowB).getAllByRole("cell")[1]).toHaveTextContent("No result");
    expect(within(rowC).getAllByRole("cell")[0]).toHaveTextContent("No result");
    expect(container.textContent).not.toContain("NaN");
    expect(within(rowC).getAllByRole("cell")[0]).not.toHaveTextContent("0");
  });

  it("shows the threshold label as text on cells that miss it", () => {
    render(<EvalMatrix {...base} />);
    const rowA = screen.getByRole("row", { name: /^Model A / });
    const rowB = screen.getByRole("row", { name: /Model B/ });
    expect(within(rowB).getAllByRole("cell")[0]).toHaveTextContent("0.50");
    expect(within(rowB).getAllByRole("cell")[0]).toHaveTextContent("Below 0.60 target");
    expect(within(rowA).queryByText("Below 0.60 target")).not.toBeInTheDocument();
    expect(screen.getAllByText("Below 0.60 target")).toHaveLength(1);
  });

  it("gives the focusable scroll region a visible focus ring", () => {
    render(<EvalMatrix {...base} />);
    expect(screen.getByRole("region")).toHaveClass("focus-visible:ring-2", "focus-visible:ring-ring");
  });

  it("alerts on an unknown direction instead of guessing", () => {
    const columns = base.columns.map((c, i) => (i === 0 ? { ...c, direction: "sideways" } : c)) as unknown as typeof base.columns;
    render(<EvalMatrix {...base} columns={columns} />);
    expect(screen.getByRole("alert")).toHaveTextContent(/has to be higher-is-better or lower-is-better/);
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("shows configuration errors in an alert and renders no table", () => {
    render(<EvalMatrix {...base} rows={[...rows, { id: "model-a", label: "Again" }]} />);
    expect(screen.getByRole("alert")).toHaveTextContent('Two rows share the id "model-a".');
    expect(screen.getByRole("heading", { name: label })).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("says so when there are no rows or columns", () => {
    const { rerender } = render(<EvalMatrix {...base} rows={[]} cells={[]} />);
    expect(screen.getByRole("heading", { name: label })).toBeInTheDocument();
    expect(screen.getByText("No results to show yet.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    rerender(<EvalMatrix {...base} columns={[]} cells={[]} />);
    expect(screen.getByText("No results to show yet.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("summarizes each column's range and missing count in text", () => {
    render(<EvalMatrix {...base} />);
    // Accuracy: values 0.9 and 0.5, one missing. Use a column with two missing below.
    expect(screen.getByText("Accuracy: from 0.50 to 0.90, 1 with no result")).toBeInTheDocument();
    expect(screen.getByText("Cost: from $0.10 to $0.30")).toBeInTheDocument();
  });

  it("summarizes a column with two missing values and one with none", () => {
    const sparse = cells.filter((c) => c.columnId !== "latency" || c.rowId === "model-a");
    render(<EvalMatrix {...base} cells={sparse} />);
    expect(screen.getByText("Latency: from 120 ms to 120 ms, 2 with no result")).toBeInTheDocument();
    const none = cells.filter((c) => c.columnId !== "latency");
    render(<EvalMatrix {...base} label="Other" cells={none} />);
    expect(screen.getByText("Latency: no results")).toBeInTheDocument();
  });

  it("sorts through header buttons with aria-sort, best first, and keeps nulls last", async () => {
    const user = userEvent.setup();
    const onSortChange = vi.fn();
    // Input, ascending and descending orders all differ: input A B C D, ascending A D B C, descending B D A C.
    const sortRows: readonly EvalMatrixRow[] = [
      ...rows,
      { id: "model-d", label: "Model D" },
    ];
    const sortCells: readonly EvalMatrixCell[] = [
      { rowId: "model-a", columnId: "accuracy", value: 0.5 },
      { rowId: "model-b", columnId: "accuracy", value: 0.9 },
      { rowId: "model-c", columnId: "accuracy", value: null },
      { rowId: "model-d", columnId: "accuracy", value: 0.7 },
    ];
    const sortBase = { label, rows: sortRows, columns, cells: sortCells };
    const { rerender } = render(<EvalMatrix {...sortBase} sort={null} onSortChange={onSortChange} />);
    expect(rowLabels()).toEqual(["Model A", "Model B", "Model C", "Model D"]);
    const header = () => screen.getByRole("columnheader", { name: /Accuracy/ });
    expect(header()).toHaveAttribute("aria-sort", "none");

    await user.click(within(header()).getByRole("button", { name: "Accuracy" }));
    expect(onSortChange).toHaveBeenLastCalledWith({ columnId: "accuracy", order: "descending" });

    const descending: EvalMatrixSort = { columnId: "accuracy", order: "descending" };
    rerender(<EvalMatrix {...sortBase} sort={descending} onSortChange={onSortChange} />);
    expect(header()).toHaveAttribute("aria-sort", "descending");
    expect(rowLabels()).toEqual(["Model B", "Model D", "Model A", "Model C"]);

    await user.click(within(header()).getByRole("button", { name: /Accuracy/ }));
    expect(onSortChange).toHaveBeenLastCalledWith({ columnId: "accuracy", order: "ascending" });

    const ascending: EvalMatrixSort = { columnId: "accuracy", order: "ascending" };
    rerender(<EvalMatrix {...sortBase} sort={ascending} onSortChange={onSortChange} />);
    expect(header()).toHaveAttribute("aria-sort", "ascending");
    expect(rowLabels()).toEqual(["Model A", "Model D", "Model B", "Model C"]);

    await user.click(within(header()).getByRole("button", { name: /Accuracy/ }));
    expect(onSortChange).toHaveBeenLastCalledWith(null);
  });

  it("starts a lower-is-better column ascending, and a different column starts over", async () => {
    const user = userEvent.setup();
    const onSortChange = vi.fn();
    render(
      <EvalMatrix
        {...base}
        sort={{ columnId: "accuracy", order: "ascending" }}
        onSortChange={onSortChange}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Latency" }));
    expect(onSortChange).toHaveBeenLastCalledWith({ columnId: "latency", order: "ascending" });
  });

  it("makes the scroll region focusable only when there are no cell buttons", () => {
    const { rerender } = render(<EvalMatrix {...base} />);
    const region = screen.getByRole("region", { name: label });
    expect(region).toHaveAttribute("tabindex", "0");
    expect(region).toHaveClass("overflow-x-auto");
    rerender(<EvalMatrix {...base} onCellSelect={() => {}} />);
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
  });

  it("keeps the scroll wrapper out of the Tab order when the cells are the tab stop", async () => {
    const user = userEvent.setup();
    render(<EvalMatrix {...base} onCellSelect={() => {}} />);
    const wrapper = screen.getByRole("table", { name: label }).parentElement;
    expect(wrapper).toHaveClass("overflow-x-auto");
    // Firefox puts a scrollable container in the Tab order unless it says otherwise.
    expect(wrapper).toHaveAttribute("tabindex", "-1");
    expect(wrapper).not.toHaveAttribute("role");
    await user.tab();
    expect(screen.getByRole("button", { name: "Model A, Accuracy: 0.90" })).toHaveFocus();
  });

  it("selects a cell with a button whose name includes the row, column and value", async () => {
    const user = userEvent.setup();
    const onCellSelect = vi.fn();
    render(<EvalMatrix {...base} onCellSelect={onCellSelect} />);
    await user.click(screen.getByRole("button", { name: "Model A, Accuracy: 0.90" }));
    expect(onCellSelect).toHaveBeenCalledWith("model-a", "accuracy");
    // The threshold label is part of the name when a cell misses it.
    expect(
      screen.getByRole("button", { name: "Model B, Accuracy: 0.50, Below 0.60 target" }),
    ).toBeInTheDocument();
  });

  it("does not offer a button for a null cell unless selectEmpty is set", async () => {
    const user = userEvent.setup();
    const onCellSelect = vi.fn();
    const { rerender } = render(<EvalMatrix {...base} onCellSelect={onCellSelect} />);
    expect(screen.queryByRole("button", { name: "Model B, Latency: No result" })).not.toBeInTheDocument();
    expect(screen.getAllByRole("button")).toHaveLength(7);
    rerender(<EvalMatrix {...base} onCellSelect={onCellSelect} selectEmpty />);
    expect(screen.getAllByRole("button")).toHaveLength(9);
    await user.click(screen.getByRole("button", { name: "Model C, Accuracy: No result" }));
    expect(onCellSelect).toHaveBeenCalledWith("model-c", "accuracy");
  });

  it("is one tab stop and moves with arrow keys, Home and End, skipping cells without buttons", async () => {
    const user = userEvent.setup();
    render(<EvalMatrix {...base} onCellSelect={() => {}} />);
    const button = (name: string) => screen.getByRole("button", { name });
    const buttons = screen.getAllByRole("button");
    expect(buttons.filter((b) => b.getAttribute("tabindex") === "0")).toHaveLength(1);

    await user.tab();
    expect(button("Model A, Accuracy: 0.90")).toHaveFocus();
    // Model A: accuracy, latency, cost. Model B latency is null; arrows skip it.
    await user.keyboard("{ArrowDown}");
    expect(button("Model B, Accuracy: 0.50, Below 0.60 target")).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(button("Model B, Cost: $0.10")).toHaveFocus();
    await user.keyboard("{ArrowUp}{ArrowLeft}");
    expect(button("Model A, Latency: 120 ms")).toHaveFocus();
    // ArrowDown from Model A latency skips Model B (null) to Model C.
    await user.keyboard("{ArrowDown}");
    expect(button("Model C, Latency: 90 ms")).toHaveFocus();
    // Model C accuracy has no button, so ArrowLeft stays put.
    await user.keyboard("{ArrowLeft}");
    expect(button("Model C, Latency: 90 ms")).toHaveFocus();
    await user.keyboard("{End}");
    expect(button("Model C, Cost: $0.30")).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(button("Model C, Cost: $0.30")).toHaveFocus();
    await user.keyboard("{Home}");
    expect(button("Model C, Latency: 90 ms")).toHaveFocus();
    await user.keyboard("{Control>}{Home}{/Control}");
    expect(button("Model A, Accuracy: 0.90")).toHaveFocus();
    await user.keyboard("{Control>}{End}{/Control}");
    expect(button("Model C, Cost: $0.30")).toHaveFocus();
  });

  it.each([
    ["without a selected cell", undefined],
    ["with a selected cell", { rowId: "model-b", columnId: "cost" }],
  ])("leaves the table with Tab and Shift+Tab from an arrowed cell, %s", async (_name, selectedCell) => {
    const user = userEvent.setup();
    render(
      <>
        <button type="button">Before</button>
        <EvalMatrix {...base} onCellSelect={() => {}} selectedCell={selectedCell} />
        <button type="button">After</button>
      </>,
    );
    await user.tab();
    await user.tab();
    await user.keyboard("{ArrowRight}{ArrowRight}");
    const focused = document.activeElement as HTMLElement;
    expect(focused).toHaveAccessibleName(/Cost/);
    expect(focused).toHaveAttribute("tabindex", "0");
    await user.tab({ shift: true });
    expect(screen.getByRole("button", { name: "Before" })).toHaveFocus();
    await user.tab();
    expect(focused).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("button", { name: "After" })).toHaveFocus();
  });

  it("moves focus to the new tab stop when the focused cell's button goes away", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<EvalMatrix {...base} onCellSelect={() => {}} />);
    await user.tab();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("button", { name: "Model A, Latency: 120 ms" })).toHaveFocus();
    const withoutLatency = cells.map((c) =>
      c.rowId === "model-a" && c.columnId === "latency" ? { ...c, value: null } : c,
    );
    rerender(<EvalMatrix {...base} cells={withoutLatency} onCellSelect={() => {}} />);
    expect(document.body).not.toHaveFocus();
    const stop = screen.getAllByRole("button").find((b) => b.getAttribute("tabindex") === "0");
    expect(stop).toBeDefined();
    expect(stop).toHaveFocus();
  });

  it("leaves arrows with Alt or Meta alone", async () => {
    const user = userEvent.setup();
    render(<EvalMatrix {...base} onCellSelect={() => {}} />);
    await user.tab();
    await user.keyboard("{Alt>}{ArrowRight}{/Alt}{Meta>}{ArrowDown}{/Meta}");
    const first = screen.getByRole("button", { name: "Model A, Accuracy: 0.90" });
    expect(first).toHaveFocus();
    // fireEvent returns false when the default was prevented.
    expect(fireEvent.keyDown(first, { key: "ArrowRight", altKey: true })).toBe(true);
    expect(fireEvent.keyDown(first, { key: "ArrowRight", metaKey: true })).toBe(true);
    expect(fireEvent.keyDown(first, { key: "a" })).toBe(true);
    expect(fireEvent.keyDown(first, { key: "ArrowRight" })).toBe(false);
  });

  it("selects with Enter and Space", async () => {
    const user = userEvent.setup();
    const onCellSelect = vi.fn();
    render(<EvalMatrix {...base} onCellSelect={onCellSelect} />);
    await user.tab();
    await user.keyboard("{Enter}");
    await user.keyboard(" ");
    expect(onCellSelect).toHaveBeenCalledTimes(2);
  });

  it("marks the selected cell with aria-current and makes it the tab stop", () => {
    const selectedCell: EvalMatrixCellRef = { rowId: "model-b", columnId: "cost" };
    render(<EvalMatrix {...base} onCellSelect={() => {}} selectedCell={selectedCell} />);
    const selected = screen.getByRole("button", { name: "Model B, Cost: $0.10" });
    expect(selected).toHaveAttribute("aria-current", "true");
    expect(selected).toHaveAttribute("tabindex", "0");
    const others = screen.getAllByRole("button").filter((b) => b !== selected);
    expect(others.every((b) => b.getAttribute("tabindex") === "-1")).toBe(true);
    expect(others.every((b) => !b.hasAttribute("aria-current"))).toBe(true);
  });

  it("scrolls a cell into view when it moves focus there", async () => {
    const original = Element.prototype.scrollIntoView;
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    try {
      const user = userEvent.setup();
      render(<EvalMatrix {...base} onCellSelect={() => {}} />);
      await user.tab();
      scrollIntoView.mockClear();
      await user.keyboard("{End}");
      const target = screen.getByRole("button", { name: "Model A, Cost: $0.20" });
      expect(target).toHaveFocus();
      expect(scrollIntoView).toHaveBeenCalledTimes(1);
      expect(scrollIntoView.mock.contexts[0]).toBe(target);
      expect(scrollIntoView).toHaveBeenCalledWith({ block: "nearest", inline: "nearest" });
    } finally {
      Element.prototype.scrollIntoView = original;
    }
  });

  it("does not prevent an arrow key that has nowhere to go", async () => {
    const user = userEvent.setup();
    render(<EvalMatrix {...base} onCellSelect={() => {}} />);
    await user.tab();
    await user.keyboard("{End}");
    const last = screen.getByRole("button", { name: "Model A, Cost: $0.20" });
    expect(last).toHaveFocus();
    // fireEvent returns true when the default was not prevented.
    expect(fireEvent.keyDown(last, { key: "ArrowRight" })).toBe(true);
    expect(fireEvent.keyDown(last, { key: "End" })).toBe(true);
    expect(fireEvent.keyDown(last, { key: "ArrowUp" })).toBe(true);
    expect(fireEvent.keyDown(last, { key: "ArrowLeft" })).toBe(false);
  });

  it("scrolls a sort button into view when it takes focus", async () => {
    const original = Element.prototype.scrollIntoView;
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    try {
      const user = userEvent.setup();
      render(<EvalMatrix {...base} sort={null} onSortChange={() => {}} />);
      for (const button of screen.getAllByRole("button")) {
        scrollIntoView.mockClear();
        await user.click(button);
        expect(button).toHaveFocus();
        expect(scrollIntoView).toHaveBeenCalledTimes(1);
        expect(scrollIntoView.mock.contexts[0]).toBe(button);
        expect(scrollIntoView).toHaveBeenCalledWith({ block: "nearest", inline: "nearest" });
      }
    } finally {
      Element.prototype.scrollIntoView = original;
    }
  });

  it("shows the right value in every cell of a wide, tall matrix", () => {
    const wideRows: EvalMatrixRow[] = Array.from({ length: 20 }, (_, r) => ({ id: `r${r}`, label: `Row ${r}` }));
    const wideColumns: EvalMatrixColumn[] = Array.from({ length: 250 }, (_, c) => ({
      id: `c${c}`,
      label: `Col ${c}`,
      direction: "higher-is-better",
      format: (v) => `v${v}`,
    }));
    const wideCells: EvalMatrixCell[] = [];
    wideRows.forEach((row, r) =>
      wideColumns.forEach((column, c) => {
        wideCells.push({ rowId: row.id, columnId: column.id, value: c % 7 === 0 && r % 2 === 1 ? null : r * 1000 + c });
      }),
    );
    render(<EvalMatrix label="Wide" rows={wideRows} columns={wideColumns} cells={wideCells} />);
    const table = screen.getByRole("table", { name: "Wide" });
    const bodyRows = within(table).getAllByRole("row").slice(1);
    expect(bodyRows).toHaveLength(20);
    for (const r of [0, 9, 19]) {
      const tds = within(bodyRows[r]).getAllByRole("cell");
      expect(tds).toHaveLength(250);
      for (const c of [0, 1, 124, 125, 249]) {
        const expected = c % 7 === 0 && r % 2 === 1 ? "No result" : `v${r * 1000 + c}`;
        expect(tds[c].textContent).toBe(expected);
      }
    }
  });

  it("has no axe violations with selectable cells, one missing its threshold", async () => {
    // Model B's accuracy (0.5) misses the 0.60 target.
    const { container } = render(<EvalMatrix {...base} onCellSelect={() => {}} />);
    const missed = screen.getByRole("button", {
      name: "Model B, Accuracy: 0.50, Below 0.60 target",
    });
    expect(missed).not.toHaveAttribute("aria-label");
    expect(await axe(container)).toHaveNoViolations();
  });

  it("has no axe violations with and without selection and sorting", async () => {
    const { container, unmount } = render(<EvalMatrix {...base} />);
    expect(await axe(container)).toHaveNoViolations();
    unmount();
    const second = render(
      <EvalMatrix
        {...base}
        sort={{ columnId: "accuracy", order: "descending" }}
        onSortChange={() => {}}
        onCellSelect={() => {}}
        selectedCell={{ rowId: "model-a", columnId: "accuracy" }}
      />,
    );
    expect(await axe(second.container)).toHaveNoViolations();
  });
});
