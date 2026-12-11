"use client";

/**
 * Smoke-test usage of Model Leaderboard, copied into a fresh Next.js app by
 * scripts/smoke-install.sh after `shadcn add`.
 *
 * The component import names the registry source so that this file also
 * typechecks in this repository. When the smoke script copies the file, it
 * points that import at the installed copy under the consumer's components
 * alias.
 */

import { useState } from "react";

import {
  ModelLeaderboard,
  type LeaderboardEntry,
  type LeaderboardMetric,
  type LeaderboardSort,
} from "@/registry/evalcn/ui/model-leaderboard";

// Synthetic data written for this smoke test. Not a real evaluation.
const metrics: readonly LeaderboardMetric[] = [
  {
    id: "win-rate",
    label: "Win rate",
    direction: "higher-is-better",
    format: (value) => `${value.toFixed(1)}%`,
  },
  {
    id: "latency",
    label: "Latency",
    direction: "lower-is-better",
    format: (value) => `${value} ms`,
  },
];

const entries: readonly LeaderboardEntry[] = [
  {
    id: "model-a",
    label: "Model A",
    rank: 1,
    sampleCount: 200,
    previousRank: 2,
    metrics: {
      "win-rate": { value: 61.5, interval: { lower: 55.2, upper: 67.8 } },
      latency: { value: 600, interval: null },
    },
  },
  {
    id: "model-b",
    label: "Model B",
    rank: 2,
    sampleCount: null,
    previousRank: null,
    metrics: {
      "win-rate": { value: 48.0, interval: null },
    },
  },
];

export default function ModelLeaderboardSmoke() {
  const [sort, setSort] = useState<LeaderboardSort | null>(null);

  return (
    <section aria-label="Model Leaderboard smoke test">
      <ModelLeaderboard
        label="Smoke leaderboard"
        entries={entries}
        metrics={metrics}
        plotMetricId="win-rate"
        sort={sort}
        onSortChange={setSort}
      />
    </section>
  );
}
