import { describe, it } from "vitest";

import { ExpectedActual } from "../../registry/evalcn/ui/expected-actual";

// Compile-time contract only: `pnpm typecheck` checks it, nothing renders.
describe("ExpectedActual prop contract", () => {
  it("accepts valid props and rejects invalid ones", () => {
    const never = () => {
      <ExpectedActual
        label="x"
        expected={{ a: [1, "b", null, { c: true }] }}
        actual={{ a: [1] }}
        tolerance={0.1}
        defaultShowMatches
        limits={{ maxRows: 10 }}
        className="x"
      />;
      // @ts-expect-error expected can't be undefined
      <ExpectedActual label="x" expected={undefined} actual={1} />;
      // @ts-expect-error actual can't be a Date
      <ExpectedActual label="x" expected={1} actual={new Date()} />;
      // @ts-expect-error actual can't be a function
      <ExpectedActual label="x" expected={1} actual={() => 1} />;
      // @ts-expect-error label is required
      <ExpectedActual expected={1} actual={1} />;
      // @ts-expect-error unknown limit
      <ExpectedActual label="x" expected={1} actual={1} limits={{ maxCells: 1 }} />;
      // @ts-expect-error no mode prop
      <ExpectedActual label="x" expected={1} actual={1} mode="form" />;
    };
    void never;
  });
});
