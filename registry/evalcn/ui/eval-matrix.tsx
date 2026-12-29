"use client";

/**
 * Eval Matrix, from evalcn
 * https://github.com/randallawhitlock/evalcn
 *
 * MIT License
 *
 * Copyright (c) 2026 Randall Whitlock
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 *
 * Keep this notice below "use client": the shadcn CLI drops comments above it.
 */


import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";

import { cn } from "@/lib/utils";

import {
  describeEvalMatrixError,
  missesThreshold,
  sortEvalMatrixRows,
  validateEvalMatrix,
  type EvalMatrixCell,
  type EvalMatrixColumn,
  type EvalMatrixRow,
  type EvalMatrixSort,
} from "./eval-matrix-state";

export * from "./eval-matrix-state";

export interface EvalMatrixCellRef {
  rowId: string;
  columnId: string;
}

export type EvalMatrixProps = {
  /** Table caption; also names the scroll region. */
  label: string;
  rows: readonly EvalMatrixRow[];
  columns: readonly EvalMatrixColumn[];
  cells: readonly EvalMatrixCell[];
  /** Header of the row-label column. Default "Model". */
  rowHeader?: string | undefined;
  className?: string | undefined;
} & (
  | { sort: EvalMatrixSort | null; onSortChange: (sort: EvalMatrixSort | null) => void }
  | { sort?: undefined; onSortChange?: undefined }
) &
  (
    | {
        onCellSelect: (rowId: string, columnId: string) => void;
        selectedCell?: EvalMatrixCellRef | null | undefined;
        /** Let null cells be selected too. Default false. */
        selectEmpty?: boolean | undefined;
      }
    | { onCellSelect?: undefined; selectedCell?: undefined; selectEmpty?: undefined }
  );

// Inset, so the scroll wrapper never clips the ring and the sticky row header never covers it.
const focusRing =
  "focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";

// The sticky row-header column has a fixed width; the scroll wrapper's scroll-pl matches it.
const rowHeaderWidth = "w-32 min-w-32 max-w-32 break-words";

function cellKey(rowId: string, columnId: string): string {
  return JSON.stringify([rowId, columnId]);
}

export function EvalMatrix({
  label,
  rows,
  columns,
  cells,
  rowHeader = "Model",
  className,
  sort,
  onSortChange,
  onCellSelect,
  selectedCell,
  selectEmpty = false,
}: EvalMatrixProps): React.JSX.Element {
  const generatedId = useId();
  const [idsDiffer, setIdsDiffer] = useState(false);
  const id = idsDiffer ? `${generatedId}-client` : generatedId;
  const headingId = `${id}-heading`;
  const captionId = `${id}-caption`;
  const labelledRef = useRef<HTMLElement | null>(null);
  const captionRef = useRef<HTMLTableCaptionElement>(null);

  // React can hydrate with a different useId than the server rendered, and it
  // leaves the server's ids in the page (react/react#38049). Changing the id
  // makes React write every id and every reference to one again, together.
  useEffect(() => {
    const shown =
      labelledRef.current?.getAttribute("aria-labelledby") ?? captionRef.current?.id;
    if (shown !== undefined && shown !== headingId && shown !== captionId) setIdsDiffer(true);
  }, [headingId, captionId]);

  const buttonRefs = useRef(new Map<string, HTMLButtonElement>());
  // The cell button that last had focus. Transient: it only decides the tab stop.
  const [activeCell, setActiveCell] = useState<EvalMatrixCellRef | null>(null);
  const focusedKeyRef = useRef<string | null>(null);

  const errors = useMemo(
    () => validateEvalMatrix({ rows, columns, cells, sort }),
    [rows, columns, cells, sort],
  );
  // First cell wins for a repeated pair, as getCellValue does. Read the grid and summaries from this.
  const cellMap = useMemo(() => {
    const byRow = new Map<string, Map<string, number | null>>();
    for (const cell of cells) {
      let byColumn = byRow.get(cell.rowId);
      if (!byColumn) {
        byColumn = new Map();
        byRow.set(cell.rowId, byColumn);
      }
      if (!byColumn.has(cell.columnId)) byColumn.set(cell.columnId, cell.value);
    }
    return byRow;
  }, [cells]);
  const sortedRows = useMemo(
    () => sortEvalMatrixRows(rows, cells, sort ?? null),
    [rows, cells, sort],
  );
  const sortWired = onSortChange !== undefined;
  const selectWired = onCellSelect !== undefined;

  // Display order: rows as sorted, columns as given.
  const grid = useMemo(
    () =>
      sortedRows.map((row) => {
        const byColumn = cellMap.get(row.id);
        return columns.map((column) => {
          const value = byColumn?.get(column.id) ?? null;
          return { row, column, value, selectable: selectWired && (value !== null || selectEmpty) };
        });
      }),
    [sortedRows, columns, cellMap, selectWired, selectEmpty],
  );
  const summaries = useMemo(
    () =>
      columns.map((column) => {
        let min: number | null = null;
        let max: number | null = null;
        let missing = 0;
        for (const row of rows) {
          const value = cellMap.get(row.id)?.get(column.id) ?? null;
          if (value === null) {
            missing += 1;
            continue;
          }
          if (min === null || value < min) min = value;
          if (max === null || value > max) max = value;
        }
        return { min, max, missing };
      }),
    [rows, columns, cellMap],
  );
  const flat = useMemo(() => grid.flat(), [grid]);
  const selectableCount = flat.filter((entry) => entry.selectable).length;
  const matches = (
    entry: (typeof flat)[number],
    ref: EvalMatrixCellRef | null | undefined,
  ) => entry.selectable && ref != null && entry.row.id === ref.rowId && entry.column.id === ref.columnId;
  const tabStop =
    flat.find((entry) => matches(entry, activeCell)) ??
    flat.find((entry) => matches(entry, selectedCell)) ??
    flat.find((entry) => entry.selectable);
  const tabStopKey = tabStop ? cellKey(tabStop.row.id, tabStop.column.id) : null;

  // When the focused cell's button unmounts, move focus to the new tab stop instead of <body>.
  useLayoutEffect(() => {
    const focusedKey = focusedKeyRef.current;
    if (focusedKey === null || buttonRefs.current.has(focusedKey)) return;
    const next = tabStopKey ? buttonRefs.current.get(tabStopKey) : undefined;
    if (next) {
      next.focus();
      next.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    } else focusedKeyRef.current = null;
  });

  const rootClass = cn("@container rounded-xl border bg-card text-card-foreground", className);
  const heading = (
    <h2 id={headingId} className="text-base font-semibold">
      {label}
    </h2>
  );

  if (errors.length > 0) {
    return (
      <section ref={labelledRef} data-slot="eval-matrix" aria-labelledby={headingId} className={rootClass}>
        <div className="space-y-3 p-4 @min-[32rem]:p-6">
          {heading}
          <div role="alert" className="space-y-1 text-sm text-destructive">
            {errors.map((error, index) => (
              <p key={index}>{describeEvalMatrixError(error)}</p>
            ))}
          </div>
        </div>
      </section>
    );
  }

  if (rows.length === 0 || columns.length === 0) {
    return (
      <section ref={labelledRef} data-slot="eval-matrix" aria-labelledby={headingId} className={rootClass}>
        <div className="space-y-3 p-4 @min-[32rem]:p-6">
          {heading}
          <p className="text-sm text-muted-foreground">No results to show yet.</p>
        </div>
      </section>
    );
  }

  function onCellKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    rowIndex: number,
    columnIndex: number,
  ) {
    if (event.altKey || event.metaKey) return;
    const isSelectable = (r: number, c: number) => grid[r]?.[c]?.selectable === true;
    const step = (dr: number, dc: number) => {
      let r = rowIndex + dr;
      let c = columnIndex + dc;
      while (r >= 0 && r < grid.length && c >= 0 && c < columns.length) {
        if (isSelectable(r, c)) return { r, c };
        r += dr;
        c += dc;
      }
      return null;
    };
    const inRow = (r: number, fromEnd: boolean) => {
      const order = columns.map((_, c) => c);
      if (fromEnd) order.reverse();
      const c = order.find((index) => isSelectable(r, index));
      return c === undefined ? null : { r, c };
    };
    const inTable = (fromEnd: boolean) => {
      const order = grid.map((_, r) => r);
      if (fromEnd) order.reverse();
      for (const r of order) {
        const found = inRow(r, fromEnd);
        if (found) return found;
      }
      return null;
    };
    let target: { r: number; c: number } | null;
    switch (event.key) {
      case "ArrowRight":
        target = step(0, 1);
        break;
      case "ArrowLeft":
        target = step(0, -1);
        break;
      case "ArrowDown":
        target = step(1, 0);
        break;
      case "ArrowUp":
        target = step(-1, 0);
        break;
      case "Home":
        target = event.ctrlKey ? inTable(false) : inRow(rowIndex, false);
        break;
      case "End":
        target = event.ctrlKey ? inTable(true) : inRow(rowIndex, true);
        break;
      default:
        return;
    }
    const entry = target ? grid[target.r]?.[target.c] : undefined;
    const button = entry
      ? buttonRefs.current.get(cellKey(entry.row.id, entry.column.id))
      : undefined;
    // With nowhere to go, let the key fall through to native scrolling.
    if (button && button !== event.currentTarget) {
      event.preventDefault();
      button.focus();
      // Focus alone doesn't always scroll a partly clipped cell into the wrapper.
      button.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    }
  }

  // none, best first, the other order, none.
  function nextSort(column: EvalMatrixColumn): EvalMatrixSort | null {
    const best = column.direction === "higher-is-better" ? "descending" : "ascending";
    const other = best === "descending" ? "ascending" : "descending";
    if (!sort || sort.columnId !== column.id) return { columnId: column.id, order: best };
    if (sort.order === best) return { columnId: column.id, order: other };
    return null;
  }

  const scrollable = selectableCount === 0;

  return (
    <section data-slot="eval-matrix" className={rootClass}>
      <div
        // relative keeps each cell's visually hidden name inside the scroll
        // container. Positioned against the page instead, the names in the far
        // columns widened the page even though the table scrolled.
        className={cn("relative scroll-pl-32 overflow-x-auto", scrollable && focusRing)}
        // With no cell buttons, the wrapper is the tab stop, so keyboard users
        // can scroll it. With them, the cells are the tab stop and scroll
        // themselves into view, and tabIndex -1 keeps the wrapper out of the
        // Tab order: Firefox puts a scrollable container in it otherwise.
        {...(scrollable
          ? { role: "region", "aria-labelledby": captionId, tabIndex: 0 }
          : { tabIndex: -1 })}
      >
        <table className="w-full border-collapse text-sm">
          <caption
            ref={captionRef}
            id={captionId}
            className="px-4 py-3 text-left text-base font-semibold @min-[32rem]:px-6"
          >
            {label}
          </caption>
          <thead>
            <tr>
              <th
                scope="col"
                className={cn(
                  "sticky left-0 z-10 bg-card px-3 py-2 text-left font-medium text-muted-foreground",
                  rowHeaderWidth,
                )}
              >
                {rowHeader}
              </th>
              {columns.map((column) => {
                const active = sort && sort.columnId === column.id ? sort.order : null;
                return (
                  <th
                    key={column.id}
                    scope="col"
                    aria-sort={sortWired ? (active ?? "none") : undefined}
                    className="px-3 py-2 text-left font-medium text-muted-foreground"
                  >
                    {sortWired ? (
                      <button
                        type="button"
                        onClick={() => onSortChange(nextSort(column))}
                        onFocus={(event) =>
                          event.currentTarget.scrollIntoView?.({ block: "nearest", inline: "nearest" })
                        }
                        className={cn(
                          "min-h-11 rounded-md px-2 text-left font-medium hover:bg-accent hover:text-accent-foreground",
                          focusRing,
                        )}
                      >
                        {column.label}
                        <span aria-hidden="true">
                          {active === "ascending" ? " ▲" : active === "descending" ? " ▼" : ""}
                        </span>
                      </button>
                    ) : (
                      column.label
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {grid.map((line, rowIndex) => {
              const row = sortedRows[rowIndex];
              if (!row) return null;
              return (
                <tr key={row.id} className="border-t">
                  <th
                    scope="row"
                    className={cn("sticky left-0 z-10 bg-card px-3 py-2 text-left font-medium", rowHeaderWidth)}
                  >
                    {row.label}
                    {row.description ? (
                      <span className="block text-xs font-normal text-muted-foreground">
                        {row.description}
                      </span>
                    ) : null}
                  </th>
                  {line.map(({ column, value, selectable }, columnIndex) => {
                    const missed = missesThreshold(column, value);
                    const thresholdLabel = missed ? column.threshold?.label : undefined;
                    const text = value === null ? "No result" : column.format(value);
                    const visible = (
                      <>
                        <span className="block">{text}</span>
                        {thresholdLabel ? (
                          <span className="block text-xs">{thresholdLabel}</span>
                        ) : null}
                      </>
                    );
                    // One sr-only name, so the accessible name doesn't depend on layout.
                    const cellName = `${row.label}, ${column.label}: ${text}${
                      thresholdLabel ? `, ${thresholdLabel}` : ""
                    }`;
                    const selected =
                      selectedCell?.rowId === row.id && selectedCell.columnId === column.id;
                    const isTabStop =
                      tabStop?.row.id === row.id && tabStop.column.id === column.id;
                    return (
                      <td
                        key={column.id}
                        className={cn("p-0 align-top", missed && "bg-destructive/10")}
                      >
                        {selectable ? (
                          <button
                            type="button"
                            ref={(element) => {
                              const key = cellKey(row.id, column.id);
                              if (element) buttonRefs.current.set(key, element);
                              else buttonRefs.current.delete(key);
                            }}
                            aria-current={selected ? "true" : undefined}
                            tabIndex={isTabStop ? 0 : -1}
                            onFocus={() => {
                              focusedKeyRef.current = cellKey(row.id, column.id);
                              setActiveCell({ rowId: row.id, columnId: column.id });
                            }}
                            onBlur={() => {
                              focusedKeyRef.current = null;
                            }}
                            onClick={() => onCellSelect?.(row.id, column.id)}
                            onKeyDown={(event) => onCellKeyDown(event, rowIndex, columnIndex)}
                            className={cn(
                              "min-h-11 w-full border-2 px-3 py-2 text-left hover:bg-accent/50",
                              selected ? "border-foreground" : "border-transparent",
                              focusRing,
                            )}
                          >
                            <span className="sr-only">{cellName}</span>
                            <span aria-hidden="true">{visible}</span>
                          </button>
                        ) : (
                          <div className="px-3 py-2">{visible}</div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <ul className="space-y-1 border-t p-4 text-sm text-muted-foreground @min-[32rem]:px-6">
        {columns.map((column, columnIndex) => {
          const summary = summaries[columnIndex] ?? { min: null, max: null, missing: rows.length };
          return (
            <li key={column.id}>
              {summary.min === null || summary.max === null
                ? `${column.label}: no results`
                : `${column.label}: from ${column.format(summary.min)} to ${column.format(summary.max)}${
                    summary.missing > 0 ? `, ${summary.missing} with no result` : ""
                  }`}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
