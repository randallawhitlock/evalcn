"use client";

import { useEffect, useState } from "react";

import {
  EvalMatrix,
  type EvalMatrixCell,
  type EvalMatrixCellRef,
  type EvalMatrixSort,
} from "../../registry/evalcn/ui/eval-matrix";
import {
  matrixCells,
  matrixColumns,
  matrixMetadata,
  matrixRows,
} from "../../fixtures/matrix";

declare global {
  interface Window {
    /** Test hook (recover=1): sets the focused cell's value to null. */
    __evalMatrixClearFocusedCell?: () => void;
  }
}

export interface EvalMatrixExampleProps {
  /** Container width in pixels, or null to fill the available width. */
  width: number | null;
  /** Wire onCellSelect and show the selected cell's ids. */
  select: boolean;
  /** Wire sorting. */
  sort: boolean;
  /** Expose window.__evalMatrixClearFocusedCell. Needs select. */
  recover: boolean;
}

/**
 * Controlled host for Eval Matrix in the end-to-end test harness. It owns
 * the cells, the sort and the selected cell, as a consumer would.
 */
export function EvalMatrixExample({
  width,
  select,
  sort,
  recover,
}: EvalMatrixExampleProps) {
  const [cells, setCells] = useState<readonly EvalMatrixCell[]>(matrixCells);
  const [sortState, setSortState] = useState<EvalMatrixSort | null>(null);
  const [selected, setSelected] = useState<EvalMatrixCellRef | null>(null);

  // Lets tests wait for hydration before they interact with the controls.
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);

  useEffect(() => {
    if (!recover) return;
    window.__evalMatrixClearFocusedCell = () => {
      // Each cell button's label starts with "<row label>, <column label>:".
      const label = document.activeElement?.getAttribute("aria-label") ?? "";
      const row = matrixRows.find((item) =>
        matrixColumns.some((column) =>
          label.startsWith(`${item.label}, ${column.label}:`)
        )
      );
      const column = matrixColumns.find(
        (item) => row && label.startsWith(`${row.label}, ${item.label}:`)
      );
      if (!row || !column) return;
      setCells((current) =>
        current.map((cell) =>
          cell.rowId === row.id && cell.columnId === column.id
            ? { ...cell, value: null }
            : cell
        )
      );
    };
    return () => {
      delete window.__evalMatrixClearFocusedCell;
    };
  }, [recover]);

  const sortProps = sort
    ? { sort: sortState, onSortChange: setSortState }
    : {};
  const selectProps = select
    ? {
        selectedCell: selected,
        onCellSelect: (rowId: string, columnId: string) =>
          setSelected({ rowId, columnId }),
      }
    : {};

  return (
    <>
      <div
        data-testid="example-container"
        data-hydrated={hydrated}
        // max-width keeps a fixed-width container from overflowing a narrower page.
        style={width === null ? undefined : { width: `${width}px`, maxWidth: "100%" }}
      >
        <EvalMatrix
          label="Synthetic results"
          rows={matrixRows}
          columns={matrixColumns}
          cells={cells}
          {...sortProps}
          {...selectProps}
        />
      </div>

      <p className="mt-4 text-xs text-muted-foreground">{matrixMetadata.note}</p>

      {select ? (
        <p className="mt-2 text-sm">
          Selected cell:{" "}
          <span data-testid="selected-cell">
            {selected ? `${selected.rowId} / ${selected.columnId}` : "none"}
          </span>
        </p>
      ) : null}
    </>
  );
}
