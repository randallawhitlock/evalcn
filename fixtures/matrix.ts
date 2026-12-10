import type {
  EvalMatrixCell,
  EvalMatrixColumn,
  EvalMatrixRow,
} from "../registry/evalcn/ui/eval-matrix";

/**
 * Synthetic results for the Eval Matrix demo and end-to-end harness.
 *
 * Every number below was invented for this file. None of it is a benchmark
 * result, and the models are not real ones.
 */

export const matrixMetadata = {
  source: "synthetic",
  note: "These scores are invented for the demo. They are not benchmark results and say nothing about any real model.",
} as const;

export const matrixRows: readonly EvalMatrixRow[] = [
  { id: "model-a", label: "Model A", description: "Synthetic" },
  { id: "model-b", label: "Model B", description: "Synthetic" },
  { id: "model-c", label: "Model C", description: "Synthetic" },
  { id: "model-d", label: "Model D", description: "Synthetic" },
];

export const matrixColumns: readonly EvalMatrixColumn[] = [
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
    threshold: { value: 800, label: "Too slow" },
  },
  {
    id: "refusal-rate",
    label: "Refusal rate",
    direction: "lower-is-better",
    format: (value) => `${(value * 100).toFixed(1)}%`,
  },
];

// Model D has a null latency (a run that timed out), and Model C has no
// refusal-rate cell at all (it was never measured). Both read as "No result".
export const matrixCells: readonly EvalMatrixCell[] = [
  { rowId: "model-a", columnId: "accuracy", value: 0.91 },
  { rowId: "model-a", columnId: "latency", value: 640 },
  { rowId: "model-a", columnId: "refusal-rate", value: 0.03 },
  { rowId: "model-b", columnId: "accuracy", value: 0.84 },
  { rowId: "model-b", columnId: "latency", value: 520 },
  { rowId: "model-b", columnId: "refusal-rate", value: 0.05 },
  { rowId: "model-c", columnId: "accuracy", value: 0.76 },
  { rowId: "model-c", columnId: "latency", value: 910 },
  { rowId: "model-d", columnId: "accuracy", value: 0.69 },
  { rowId: "model-d", columnId: "latency", value: null },
  { rowId: "model-d", columnId: "refusal-rate", value: 0.08 },
];
