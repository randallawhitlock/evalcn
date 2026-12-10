"use client";

import { useEffect, useState } from "react";

import {
  ModelLeaderboard,
  type LeaderboardSort,
} from "../../registry/evalcn/ui/model-leaderboard";
import {
  leaderboardEntries,
  leaderboardMetadata,
  leaderboardMetrics,
} from "../../fixtures/leaderboard";

export interface ModelLeaderboardExampleProps {
  /** Container width in pixels, or null to fill the available width. */
  width: number | null;
  /** Wire sorting. */
  sort: boolean;
  /** Show the interval plot for the win rate. */
  plot: boolean;
}

/**
 * Controlled host for Model Leaderboard in the end-to-end test harness. It
 * owns the sort, as a consumer would.
 */
export function ModelLeaderboardExample({
  width,
  sort,
  plot,
}: ModelLeaderboardExampleProps) {
  const [sortState, setSortState] = useState<LeaderboardSort | null>(null);

  // Lets tests wait for hydration before they interact with the controls.
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);

  const sortProps = sort
    ? { sort: sortState, onSortChange: setSortState }
    : {};

  return (
    <>
      <div
        data-testid="example-container"
        data-hydrated={hydrated}
        // max-width keeps a fixed-width container from overflowing a narrower page.
        style={width === null ? undefined : { width: `${width}px`, maxWidth: "100%" }}
      >
        <ModelLeaderboard
          label="Synthetic standings"
          entries={leaderboardEntries}
          metrics={leaderboardMetrics}
          plotMetricId={plot ? "win-rate" : undefined}
          {...sortProps}
        />
      </div>

      <p className="mt-4 text-xs text-muted-foreground">
        {leaderboardMetadata.note}
      </p>
    </>
  );
}
