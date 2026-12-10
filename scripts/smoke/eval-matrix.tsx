"use client";

/**
 * Smoke-test usage of Eval Matrix, copied into a fresh Next.js app by
 * scripts/smoke-install.sh after `shadcn add`.
 *
 * The component import names the registry source so that this file also
 * typechecks in this repository. When the smoke script copies the file, it
 * points that import at the installed copy under the consumer's components
 * alias.
 */

import { useState } from "react";

import {
  EvalMatrix,
  type EvalMatrixCell,
  type EvalMatrixColumn,
  type EvalMatrixRow,
  type EvalMatrixSort,
} from "@/registry/evalcn/ui/eval-matrix";

// Synthetic data written for this smoke test. Not a real evaluation.
const rows: readonly EvalMatrixRow[] = [
  { id: "model-a", label: "Model A" },
  { id: "model-b", label: "Model B" },
];

const columns: readonly EvalMatrixColumn[] = [
  {
    id: "accuracy",
    label: "Accuracy",
    direction: "higher-is-better",
    format: (value) => value.toFixed(2),
    threshold: { value: 0.8, label: "Below target" },
  },
  {
    id: "latency",
    label: "Latency",
    direction: "lower-is-better",
    format: (value) => `${value} ms`,
  },
];

const cells: readonly EvalMatrixCell[] = [
  { rowId: "model-a", columnId: "accuracy", value: 0.9 },
  { rowId: "model-a", columnId: "latency", value: 600 },
  { rowId: "model-b", columnId: "accuracy", value: 0.7 },
  { rowId: "model-b", columnId: "latency", value: null },
];

export default function EvalMatrixSmoke() {
  const [sort, setSort] = useState<EvalMatrixSort | null>(null);
  const [selected, setSelected] = useState<{
    rowId: string;
    columnId: string;
  } | null>(null);

  return (
    <section aria-label="Eval Matrix smoke test">
      <EvalMatrix
        label="Smoke matrix"
        rows={rows}
        columns={columns}
        cells={cells}
        sort={sort}
        onSortChange={setSort}
        selectedCell={selected}
        onCellSelect={(rowId, columnId) => setSelected({ rowId, columnId })}
      />
    </section>
  );
}
