import { describe, it } from "vitest";

import {
  EvalMatrix,
  type EvalMatrixCell,
  type EvalMatrixColumn,
  type EvalMatrixProps,
  type EvalMatrixRow,
} from "../../registry/evalcn/ui/eval-matrix";

const rows: readonly EvalMatrixRow[] = [{ id: "a", label: "A" }];
const columns: readonly EvalMatrixColumn[] = [
  { id: "x", label: "X", direction: "higher-is-better", format: (v) => v.toFixed(2) },
];
const cells: readonly EvalMatrixCell[] = [{ rowId: "a", columnId: "x", value: 1 }];
const noop = () => {};

const base: EvalMatrixProps = { label: "m", rows, columns, cells };

// Compile-time contract only: `pnpm typecheck` checks it, nothing renders.
describe("EvalMatrix prop contract", () => {
  it("accepts the valid combinations and rejects the invalid ones", () => {
    const never = () => {
      <EvalMatrix {...base} />;
      <EvalMatrix
        {...base}
        rowHeader="Model"
        className="x"
        sort={null}
        onSortChange={noop}
        onCellSelect={noop}
        selectedCell={{ rowId: "a", columnId: "x" }}
        selectEmpty
      />;
      // @ts-expect-error sort needs onSortChange
      <EvalMatrix {...base} sort={null} />;
      // @ts-expect-error onSortChange needs sort
      <EvalMatrix {...base} onSortChange={noop} />;
      // @ts-expect-error selectedCell needs onCellSelect
      <EvalMatrix {...base} selectedCell={null} />;
      // @ts-expect-error selectEmpty needs onCellSelect
      <EvalMatrix {...base} selectEmpty />;
      // @ts-expect-error a column needs a format
      <EvalMatrix {...base} columns={[{ id: "x", label: "X", direction: "higher-is-better" }]} />;
      // @ts-expect-error a missing value is null, never undefined
      <EvalMatrix {...base} cells={[{ rowId: "a", columnId: "x", value: undefined }]} />;
    };
    void never;
  });
});
