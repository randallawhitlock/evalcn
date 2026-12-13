import { describe, it } from "vitest";

import { ScoreDelta } from "../../registry/evalcn/ui/score-delta";

// Compile-time contract only: `pnpm typecheck` checks it, nothing renders.
describe("ScoreDelta prop contract", () => {
  it("accepts the valid combinations and rejects the invalid ones", () => {
    const never = () => {
      <ScoreDelta label="A" kind="share" value={0.5} baseline={0.4} direction="higher-is-better" />;
      <ScoreDelta
        label="A"
        kind="number"
        value={5}
        baseline={null}
        direction="neutral"
        format={String}
        formatChange={(d) => String(d)}
        showRelative
      />;

      // @ts-expect-error kind "number" needs format
      <ScoreDelta label="A" kind="number" value={1} baseline={1} direction="neutral" />;
      // @ts-expect-error kind "share" has no showRelative
      <ScoreDelta label="A" kind="share" value={0.5} baseline={0.4} direction="neutral" showRelative />;
      // @ts-expect-error kind "share" has no formatChange
      <ScoreDelta label="A" kind="share" value={0.5} baseline={0.4} direction="neutral" formatChange={String} />;
      // @ts-expect-error kind "number" has no precision
      <ScoreDelta label="A" kind="number" value={1} baseline={1} direction="neutral" format={String} precision={1} />;
      // @ts-expect-error value is null, never undefined
      <ScoreDelta label="A" kind="share" value={undefined} baseline={0.4} direction="neutral" />;
      // @ts-expect-error no mode
      <ScoreDelta label="A" kind="share" value={0.5} baseline={0.4} direction="neutral" mode="form" />;
      // @ts-expect-error no onValueChange
      <ScoreDelta label="A" kind="share" value={0.5} baseline={0.4} direction="neutral" onValueChange={() => {}} />;
    };
    void never;
  });
});
