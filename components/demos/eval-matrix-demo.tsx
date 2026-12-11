"use client";

import { useState } from "react";

import {
  EvalMatrix,
  getCellValue,
  missesThreshold,
  type EvalMatrixCellRef,
  type EvalMatrixSort,
} from "@/registry/evalcn/ui/eval-matrix";
import {
  matrixCells,
  matrixColumns,
  matrixMetadata,
  matrixRows,
} from "@/fixtures/matrix";

function describeSelection(selected: EvalMatrixCellRef | null): string {
  if (selected === null) return "Nothing selected yet. Choose a cell.";
  const row = matrixRows.find((item) => item.id === selected.rowId);
  const column = matrixColumns.find((item) => item.id === selected.columnId);
  if (!row || !column) return "Nothing selected yet. Choose a cell.";
  const value = getCellValue(matrixCells, row.id, column.id);
  const text = value === null ? "No result" : column.format(value);
  const missed = missesThreshold(column, value);
  const threshold = missed && column.threshold ? `, ${column.threshold.label}` : "";
  return `${row.label}, ${column.label}: ${text}${threshold}`;
}

export function EvalMatrixDemo() {
  const [sort, setSort] = useState<EvalMatrixSort | null>(null);
  const [selected, setSelected] = useState<EvalMatrixCellRef | null>(null);

  return (
    <div className="space-y-4">
      <p className="max-w-[75ch] text-sm text-muted-foreground">
        <strong className="font-semibold text-foreground">Synthetic data.</strong>{" "}
        {matrixMetadata.note} The models are made up too. Use the column
        headers to sort, and choose a cell to see it below.
      </p>

      <EvalMatrix
        label="Synthetic results"
        rows={matrixRows}
        columns={matrixColumns}
        cells={matrixCells}
        sort={sort}
        onSortChange={setSort}
        selectedCell={selected}
        onCellSelect={(rowId, columnId) => setSelected({ rowId, columnId })}
      />

      <div className="space-y-1">
        <h3 className="text-sm font-semibold">Selected cell</h3>
        <p data-testid="matrix-selection" className="text-sm">
          {describeSelection(selected)}
        </p>
      </div>
    </div>
  );
}
