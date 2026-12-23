import { describe, expect, it } from "vitest";

import {
  describeEvalMatrixError,
  getCellValue,
  missesThreshold,
  sortEvalMatrixRows,
  summarizeEvalMatrixColumn,
  validateEvalMatrix,
  type EvalMatrixCell,
  type EvalMatrixColumn,
  type EvalMatrixRow,
} from "@/registry/evalcn/ui/eval-matrix-state";

const row = (id: string): EvalMatrixRow => ({ id, label: `Row ${id}` });
const col = (id: string): EvalMatrixColumn => ({
  id,
  label: `Column ${id}`,
  direction: "higher-is-better",
  format: (value) => String(value),
});
const higher = (value: number): EvalMatrixColumn => ({
  ...col("h"),
  threshold: { value, label: "Target" },
});
const lower = (value: number): EvalMatrixColumn => ({
  ...col("l"),
  direction: "lower-is-better",
  threshold: { value, label: "Budget" },
});
const ids = (list: readonly EvalMatrixRow[]) => list.map((r) => r.id);

const rows = ["a", "b", "c", "d", "e"].map(row);
const columns = [col("c1"), col("c2")];
const cells: EvalMatrixCell[] = [
  { rowId: "a", columnId: "c1", value: 0.5 },
  { rowId: "b", columnId: "c1", value: null },
  { rowId: "c", columnId: "c1", value: 0.9 },
  { rowId: "e", columnId: "c1", value: 0.5 },
];

describe("validateEvalMatrix", () => {
  it("accepts a valid matrix, including null values and missing cells", () => {
    expect(validateEvalMatrix({ rows, columns, cells })).toEqual([]);
  });
  it("rejects blank and duplicate row and column ids", () => {
    expect(
      validateEvalMatrix({
        rows: [{ id: " ", label: "x" }, row("a"), row("a")],
        columns: [col(""), col("c"), col("c")],
        cells: [],
      })
    ).toEqual([
      { type: "invalid-row-id", index: 0 },
      { type: "duplicate-row-id", rowId: "a" },
      { type: "invalid-column-id", index: 0 },
      { type: "duplicate-column-id", columnId: "c" },
    ]);
  });
  it("rejects a non-string id from untyped data", () => {
    const badRows = [{ id: 3, label: "x" }] as unknown as EvalMatrixRow[];
    expect(validateEvalMatrix({ rows: badRows, columns, cells: [] })).toEqual([
      { type: "invalid-row-id", index: 0 },
    ]);
  });
  it("rejects cells at unknown rows or columns, duplicate cells and non-finite values", () => {
    const errors = validateEvalMatrix({
      rows,
      columns,
      cells: [
        { rowId: "zz", columnId: "c1", value: 1 },
        { rowId: "a", columnId: "zz", value: 1 },
        { rowId: "a", columnId: "c1", value: 1 },
        { rowId: "a", columnId: "c1", value: 2 },
        { rowId: "b", columnId: "c1", value: Number.NaN },
        { rowId: "c", columnId: "c1", value: Number.POSITIVE_INFINITY },
        { rowId: "d", columnId: "c1", value: Number.NEGATIVE_INFINITY },
        { rowId: "e", columnId: "c1", value: null },
      ],
    });
    expect(errors).toEqual([
      { type: "unknown-row", rowId: "zz", columnId: "c1" },
      { type: "unknown-column", rowId: "a", columnId: "zz" },
      { type: "duplicate-cell", rowId: "a", columnId: "c1" },
      { type: "non-finite-value", rowId: "b", columnId: "c1" },
      { type: "non-finite-value", rowId: "c", columnId: "c1" },
      { type: "non-finite-value", rowId: "d", columnId: "c1" },
    ]);
  });
  it("rejects a non-finite threshold or an empty threshold label", () => {
    const errors = validateEvalMatrix({
      rows,
      columns: [
        { ...col("nan"), threshold: { value: Number.NaN, label: "T" } },
        { ...col("blank"), threshold: { value: 1, label: "  " } },
        { ...col("ok"), threshold: { value: 1, label: "T" } },
      ],
      cells: [],
    });
    expect(errors).toEqual([
      { type: "invalid-threshold", columnId: "nan" },
      { type: "invalid-threshold", columnId: "blank" },
    ]);
  });
  it("counts a null threshold as absent", () => {
    const column = { ...col("c"), threshold: null } as unknown as EvalMatrixColumn;
    expect(validateEvalMatrix({ rows, columns: [column], cells: [] })).toEqual([]);
    expect(missesThreshold(column, 1)).toBe(false);
  });
  it("rejects an unknown direction", () => {
    const columnsWithBadDirection = [
      { ...col("a"), direction: "sideways" },
      { ...col("b"), direction: undefined },
      col("ok"),
    ] as unknown as EvalMatrixColumn[];
    expect(validateEvalMatrix({ rows, columns: columnsWithBadDirection, cells: [] })).toEqual([
      { type: "invalid-direction", columnId: "a" },
      { type: "invalid-direction", columnId: "b" },
    ]);
    expect(describeEvalMatrixError({ type: "invalid-direction", columnId: "a" })).toBe(
      'The column "a" has to be higher-is-better or lower-is-better.'
    );
  });
  it("rejects a sort by an unknown column", () => {
    expect(
      validateEvalMatrix({ rows, columns, cells, sort: { columnId: "zz", order: "ascending" } })
    ).toEqual([{ type: "unknown-sort-column", columnId: "zz" }]);
    expect(
      validateEvalMatrix({ rows, columns, cells, sort: { columnId: "c1", order: "ascending" } })
    ).toEqual([]);
    expect(validateEvalMatrix({ rows, columns, cells, sort: null })).toEqual([]);
  });
});

describe("getCellValue", () => {
  it("returns the value, null for a null cell and null for a missing cell", () => {
    expect(getCellValue(cells, "a", "c1")).toBe(0.5);
    expect(getCellValue(cells, "b", "c1")).toBeNull();
    expect(getCellValue(cells, "d", "c1")).toBeNull();
  });
});

describe("missesThreshold", () => {
  it("treats a value equal to the threshold as meeting it in both directions", () => {
    expect(missesThreshold(higher(0.8), 0.8)).toBe(false);
    expect(missesThreshold(lower(200), 200)).toBe(false);
  });
  it("misses below when higher is better and above when lower is better", () => {
    expect(missesThreshold(higher(0.8), 0.79)).toBe(true);
    expect(missesThreshold(lower(200), 201)).toBe(true);
  });
  it("never marks a null value or a column without a threshold", () => {
    expect(missesThreshold(higher(0.8), null)).toBe(false);
    expect(missesThreshold(col("c"), 0)).toBe(false);
  });
});

describe("sortEvalMatrixRows", () => {
  it("sorts ascending and descending with nulls and missing cells last both ways", () => {
    expect(ids(sortEvalMatrixRows(rows, cells, { columnId: "c1", order: "ascending" }))).toEqual([
      "a",
      "e",
      "c",
      "b",
      "d",
    ]);
    expect(ids(sortEvalMatrixRows(rows, cells, { columnId: "c1", order: "descending" }))).toEqual([
      "c",
      "a",
      "e",
      "b",
      "d",
    ]);
  });
  it("returns the given order for a null sort and for an all-null column, without mutating", () => {
    const input = [...rows];
    const snapshot = [...input];
    expect(ids(sortEvalMatrixRows(input, cells, null))).toEqual(ids(rows));
    expect(ids(sortEvalMatrixRows(input, cells, { columnId: "c2", order: "descending" }))).toEqual(
      ids(rows)
    );
    expect(input).toEqual(snapshot);
    expect(sortEvalMatrixRows(input, cells, null)).not.toBe(input);
  });
});

describe("summarizeEvalMatrixColumn", () => {
  it("gives min, max and the number of rows with no result", () => {
    expect(summarizeEvalMatrixColumn(rows, cells, "c1")).toEqual({
      columnId: "c1",
      min: 0.5,
      max: 0.9,
      missing: 2,
    });
  });
  it("gives null min and max when every row is missing", () => {
    expect(summarizeEvalMatrixColumn(rows, [], "c1")).toEqual({
      columnId: "c1",
      min: null,
      max: null,
      missing: 5,
    });
  });
});

describe("describeEvalMatrixError", () => {
  it("describes every error in words", () => {
    expect(describeEvalMatrixError({ type: "duplicate-cell", rowId: "r", columnId: "c" })).toBe(
      'Two cells share row "r" and column "c".'
    );
    expect(describeEvalMatrixError({ type: "invalid-row-id", index: 0 })).toBe("Row 1 has no id.");
    expect(describeEvalMatrixError({ type: "duplicate-row-id", rowId: "r" })).toBe(
      'Two rows share the id "r".'
    );
    expect(describeEvalMatrixError({ type: "invalid-column-id", index: 1 })).toBe(
      "Column 2 has no id."
    );
    expect(describeEvalMatrixError({ type: "duplicate-column-id", columnId: "c" })).toBe(
      'Two columns share the id "c".'
    );
    expect(describeEvalMatrixError({ type: "unknown-row", rowId: "r", columnId: "c" })).toBe(
      'A cell points at a row that isn\'t in the matrix: "r".'
    );
    expect(describeEvalMatrixError({ type: "unknown-column", rowId: "r", columnId: "c" })).toBe(
      'A cell points at a column that isn\'t in the matrix: "c".'
    );
    expect(describeEvalMatrixError({ type: "non-finite-value", rowId: "r", columnId: "c" })).toBe(
      'The cell at row "r" and column "c" isn\'t a finite number.'
    );
    expect(describeEvalMatrixError({ type: "invalid-threshold", columnId: "c" })).toBe(
      'The threshold for column "c" isn\'t a finite number, or its label is empty.'
    );
    expect(describeEvalMatrixError({ type: "unknown-sort-column", columnId: "c" })).toBe(
      'The matrix is sorted by a column that isn\'t in it: "c".'
    );
  });
});
