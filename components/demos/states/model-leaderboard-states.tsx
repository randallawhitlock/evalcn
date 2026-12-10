"use client";

import type { ReactNode } from "react";

import { ModelLeaderboard } from "@/registry/evalcn/ui/model-leaderboard";
import { leaderboardEntries, leaderboardMetrics } from "@/fixtures/leaderboard";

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

export function LeaderboardEmptyState() {
  return (
    <ModelLeaderboard
      label="Synthetic standings, empty"
      entries={[]}
      metrics={leaderboardMetrics}
    />
  );
}

// Model B claims rank 3 straight after rank 1, which competition ranking
// doesn't allow. The component reports it and never fixes it.
const invalidRankEntries = leaderboardEntries.map((entry) =>
  entry.id === "model-b" ? { ...entry, rank: 3 } : entry
);

export function LeaderboardInvalidRanksState() {
  return (
    <ModelLeaderboard
      label="Synthetic standings, invalid ranks"
      entries={invalidRankEntries}
      metrics={leaderboardMetrics}
    />
  );
}

export function LeaderboardMissingDataState() {
  return (
    <ModelLeaderboard
      label="Synthetic standings, with gaps"
      entries={leaderboardEntries}
      metrics={leaderboardMetrics}
    />
  );
}

export function LeaderboardNarrowState() {
  return (
    <Narrow>
      <ModelLeaderboard
        label="Synthetic standings, narrow"
        entries={leaderboardEntries}
        metrics={leaderboardMetrics}
        plotMetricId="win-rate"
      />
    </Narrow>
  );
}
