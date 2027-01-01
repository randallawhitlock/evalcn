// Keep this statement above the license: the shadcn CLI drops a leading comment when no statement precedes it.
export {};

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
 */

export type MetricDirection = "higher-is-better" | "lower-is-better";

export type SortOrder = "ascending" | "descending";

export interface EvalMatrixRow {
  id: string;
  label: string;
  description?: string | undefined;
}

export interface EvalMatrixColumn {
  id: string;
  label: string;
  direction: MetricDirection;
  format: (value: number) => string;
  threshold?: { value: number; label: string } | null | undefined;
}

/** A missing value is null, never 0. */
export interface EvalMatrixCell {
  rowId: string;
  columnId: string;
  value: number | null;
}

export interface EvalMatrixSort {
  columnId: string;
  order: SortOrder;
}

export type EvalMatrixConfigError =
  | { type: "invalid-row-id"; index: number }
  | { type: "duplicate-row-id"; rowId: string }
  | { type: "invalid-column-id"; index: number }
  | { type: "duplicate-column-id"; columnId: string }
  | { type: "unknown-row"; rowId: string; columnId: string }
  | { type: "unknown-column"; rowId: string; columnId: string }
  | { type: "duplicate-cell"; rowId: string; columnId: string }
  | { type: "non-finite-value"; rowId: string; columnId: string }
  | { type: "invalid-threshold"; columnId: string }
  | { type: "invalid-direction"; columnId: string }
  | { type: "unknown-sort-column"; columnId: string };

function isValidId(id: unknown): id is string {
  return typeof id === "string" && id.trim() !== "";
}

/** Reports every error, in this order: rows, columns, cells (input order), sort. */
export function validateEvalMatrix(input: {
  rows: readonly EvalMatrixRow[];
  columns: readonly EvalMatrixColumn[];
  cells: readonly EvalMatrixCell[];
  sort?: EvalMatrixSort | null | undefined;
}): readonly EvalMatrixConfigError[] {
  const errors: EvalMatrixConfigError[] = [];
  const rowIds = new Set<string>();
  const columnIds = new Set<string>();

  input.rows.forEach((row, index) => {
    if (!isValidId(row.id)) {
      errors.push({ type: "invalid-row-id", index });
    } else if (rowIds.has(row.id)) {
      errors.push({ type: "duplicate-row-id", rowId: row.id });
    } else {
      rowIds.add(row.id);
    }
  });

  input.columns.forEach((column, index) => {
    if (!isValidId(column.id)) {
      errors.push({ type: "invalid-column-id", index });
    } else if (columnIds.has(column.id)) {
      errors.push({ type: "duplicate-column-id", columnId: column.id });
    } else {
      columnIds.add(column.id);
    }
    if (column.direction !== "higher-is-better" && column.direction !== "lower-is-better") {
      errors.push({ type: "invalid-direction", columnId: String(column.id) });
    }
    const threshold = column.threshold;
    if (
      threshold !== undefined &&
      threshold !== null &&
      (!Number.isFinite(threshold.value) ||
        typeof threshold.label !== "string" ||
        threshold.label.trim() === "")
    ) {
      errors.push({ type: "invalid-threshold", columnId: String(column.id) });
    }
  });

  const seen = new Set<string>();
  for (const cell of input.cells) {
    const { rowId, columnId } = cell;
    let known = true;
    if (!rowIds.has(rowId)) {
      errors.push({ type: "unknown-row", rowId, columnId });
      known = false;
    }
    if (!columnIds.has(columnId)) {
      errors.push({ type: "unknown-column", rowId, columnId });
      known = false;
    }
    if (known) {
      const key = JSON.stringify([rowId, columnId]);
      if (seen.has(key)) {
        errors.push({ type: "duplicate-cell", rowId, columnId });
      }
      seen.add(key);
    }
    if (cell.value !== null && !Number.isFinite(cell.value)) {
      errors.push({ type: "non-finite-value", rowId, columnId });
    }
  }

  if (input.sort && !columnIds.has(input.sort.columnId)) {
    errors.push({ type: "unknown-sort-column", columnId: input.sort.columnId });
  }

  return errors;
}

export function describeEvalMatrixError(error: EvalMatrixConfigError): string {
  switch (error.type) {
    case "invalid-row-id":
      return `Row ${error.index + 1} has no id.`;
    case "duplicate-row-id":
      return `Two rows share the id "${error.rowId}".`;
    case "invalid-column-id":
      return `Column ${error.index + 1} has no id.`;
    case "duplicate-column-id":
      return `Two columns share the id "${error.columnId}".`;
    case "unknown-row":
      return `A cell points at a row that isn't in the matrix: "${error.rowId}".`;
    case "unknown-column":
      return `A cell points at a column that isn't in the matrix: "${error.columnId}".`;
    case "duplicate-cell":
      return `Two cells share row "${error.rowId}" and column "${error.columnId}".`;
    case "non-finite-value":
      return `The cell at row "${error.rowId}" and column "${error.columnId}" isn't a finite number.`;
    case "invalid-threshold":
      return `The threshold for column "${error.columnId}" isn't a finite number, or its label is empty.`;
    case "invalid-direction":
      return `The column "${error.columnId}" has to be higher-is-better or lower-is-better.`;
    case "unknown-sort-column":
      return `The matrix is sorted by a column that isn't in it: "${error.columnId}".`;
  }
}

/** A missing cell is null. */
export function getCellValue(
  cells: readonly EvalMatrixCell[],
  rowId: string,
  columnId: string
): number | null {
  for (const cell of cells) {
    if (cell.rowId === rowId && cell.columnId === columnId) return cell.value;
  }
  return null;
}

/** A value equal to the threshold meets it. A null value never misses. */
export function missesThreshold(column: EvalMatrixColumn, value: number | null): boolean {
  if (value === null || !column.threshold) return false;
  return column.direction === "higher-is-better"
    ? value < column.threshold.value
    : value > column.threshold.value;
}

function valuesByRow(cells: readonly EvalMatrixCell[], columnId: string): Map<string, number | null> {
  const values = new Map<string, number | null>();
  for (const cell of cells) {
    if (cell.columnId === columnId && !values.has(cell.rowId)) values.set(cell.rowId, cell.value);
  }
  return values;
}

/** Stable; nulls last in both orders; does not mutate its input. */
export function sortEvalMatrixRows(
  rows: readonly EvalMatrixRow[],
  cells: readonly EvalMatrixCell[],
  sort: EvalMatrixSort | null
): readonly EvalMatrixRow[] {
  if (!sort) return [...rows];
  const values = valuesByRow(cells, sort.columnId);
  const direction = sort.order === "ascending" ? 1 : -1;
  return rows
    .map((row, index) => ({ row, index, value: values.get(row.id) ?? null }))
    .sort((a, b) => {
      if (a.value === null && b.value === null) return a.index - b.index;
      if (a.value === null) return 1;
      if (b.value === null) return -1;
      return (a.value - b.value) * direction || a.index - b.index;
    })
    .map((entry) => entry.row);
}

export interface EvalMatrixColumnSummary {
  columnId: string;
  min: number | null;
  max: number | null;
  missing: number;
}

export function summarizeEvalMatrixColumn(
  rows: readonly EvalMatrixRow[],
  cells: readonly EvalMatrixCell[],
  columnId: string
): EvalMatrixColumnSummary {
  const values = valuesByRow(cells, columnId);
  let min: number | null = null;
  let max: number | null = null;
  let missing = 0;
  for (const row of rows) {
    const value = values.get(row.id) ?? null;
    if (value === null) {
      missing += 1;
      continue;
    }
    if (min === null || value < min) min = value;
    if (max === null || value > max) max = value;
  }
  return { columnId, min, max, missing };
}
