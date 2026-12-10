import { describe, it } from "vitest";

import {
  ModelLeaderboard,
  type LeaderboardEntry,
  type LeaderboardMetric,
  type ModelLeaderboardProps,
} from "../../registry/evalcn/ui/model-leaderboard";

const metrics: readonly LeaderboardMetric[] = [
  { id: "x", label: "X", direction: "higher-is-better", format: (v) => v.toFixed(2) },
];
const entries: readonly LeaderboardEntry[] = [
  { id: "a", label: "A", rank: 1, sampleCount: 10, metrics: { x: { value: 1, interval: null } } },
];
const noop = () => {};

const base: ModelLeaderboardProps = { label: "m", entries, metrics };

// Compile-time contract only: `pnpm typecheck` checks it, nothing renders.
describe("ModelLeaderboard prop contract", () => {
  it("accepts the valid combinations and rejects the invalid ones", () => {
    const never = () => {
      <ModelLeaderboard {...base} />;
      <ModelLeaderboard {...base} className="x" plotMetricId="x" sort={null} onSortChange={noop} />;
      // @ts-expect-error sort needs onSortChange
      <ModelLeaderboard {...base} sort={null} />;
      // @ts-expect-error onSortChange needs sort
      <ModelLeaderboard {...base} onSortChange={noop} />;
      // @ts-expect-error an entry needs a rank
      <ModelLeaderboard {...base} entries={[{ id: "a", label: "A", sampleCount: 1, metrics: {} }]} />;
      <ModelLeaderboard
        {...base}
        // @ts-expect-error a metric value needs an interval, even if null
        entries={[{ id: "a", label: "A", rank: 1, sampleCount: 1, metrics: { x: { value: 1 } } }]}
      />;
      // @ts-expect-error a metric needs a format
      <ModelLeaderboard {...base} metrics={[{ id: "x", label: "X", direction: "higher-is-better" }]} />;
    };
    void never;
  });
});
