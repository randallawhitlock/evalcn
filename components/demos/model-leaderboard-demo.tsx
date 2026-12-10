"use client";

import { useState } from "react";

import {
  ModelLeaderboard,
  type LeaderboardSort,
} from "@/registry/evalcn/ui/model-leaderboard";
import {
  leaderboardEntries,
  leaderboardMetadata,
  leaderboardMetrics,
} from "@/fixtures/leaderboard";

export function ModelLeaderboardDemo() {
  const [sort, setSort] = useState<LeaderboardSort | null>(null);

  return (
    <div className="space-y-4">
      <p className="max-w-[75ch] text-sm text-muted-foreground">
        <strong className="font-semibold text-foreground">Synthetic data.</strong>{" "}
        {leaderboardMetadata.note} The models are made up too. Use the column
        headers to sort the rows. The rank numbers stay as they are, and the
        Rank button puts the rows back in rank order.
      </p>

      <ModelLeaderboard
        label="Synthetic standings"
        entries={leaderboardEntries}
        metrics={leaderboardMetrics}
        plotMetricId="win-rate"
        sort={sort}
        onSortChange={setSort}
      />
    </div>
  );
}
