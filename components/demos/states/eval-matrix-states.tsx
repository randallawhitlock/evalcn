"use client";

import type { ReactNode } from "react";

import { EvalMatrix } from "@/registry/evalcn/ui/eval-matrix";
import { matrixCells, matrixColumns, matrixRows } from "@/fixtures/matrix";

function Narrow({ children }: { children: ReactNode }) {
  return (
    <div
      data-testid="narrow-container"
      style={{ width: "320px", maxWidth: "100%" }}
    >
      {children}
    </div>
  );
}

export function EvalMatrixEmptyState() {
  return (
    <EvalMatrix
      label="Synthetic results, empty"
      rows={[]}
      columns={matrixColumns}
      cells={[]}
    />
  );
}

export function EvalMatrixInvalidState() {
  const first = matrixRows[0];
  return (
    <EvalMatrix
      label="Synthetic results, invalid"
      rows={[first, first]}
      columns={matrixColumns}
      cells={[]}
    />
  );
}

export function EvalMatrixMissingValuesState() {
  return (
    <EvalMatrix
      label="Synthetic results, with gaps"
      rows={matrixRows}
      columns={matrixColumns}
      cells={matrixCells}
    />
  );
}

export function EvalMatrixNarrowState() {
  return (
    <Narrow>
      <EvalMatrix
        label="Synthetic results, narrow"
        rows={matrixRows}
        columns={matrixColumns}
        cells={matrixCells}
      />
    </Narrow>
  );
}
