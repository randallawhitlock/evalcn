import type {
  LeaderboardEntry,
  LeaderboardMetric,
} from "../registry/evalcn/ui/model-leaderboard";

/**
 * Synthetic standings for the Model Leaderboard demo and end-to-end harness.
 *
 * The ranks, scores, intervals and sample counts below were all invented for
 * this file. None of it is a benchmark result, and the models are not real
 * ones.
 */

export const leaderboardMetadata = {
  source: "synthetic",
  note: "The ranks and scores here are invented for the demo. They are not benchmark results and say nothing about any real model.",
} as const;

export const leaderboardMetrics: readonly LeaderboardMetric[] = [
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

// Ranks use competition ranking: 1, 2, 2, 4, 5. Model D has no win-rate
// interval, Model E has no latency and no sample count, and the previous ranks
// cover up (A), down (B), same (C), new (D) and unknown (E).
export const leaderboardEntries: readonly LeaderboardEntry[] = [
  {
    id: "model-a",
    label: "Model A",
    rank: 1,
    sampleCount: 500,
    previousRank: 2,
    metrics: {
      "win-rate": { value: 78.4, interval: { lower: 75.1, upper: 81.7 } },
      latency: { value: 640, interval: { lower: 590, upper: 700 } },
    },
  },
  {
    id: "model-b",
    label: "Model B",
    rank: 2,
    sampleCount: 500,
    previousRank: 1,
    metrics: {
      "win-rate": { value: 71.2, interval: { lower: 67.0, upper: 75.4 } },
      latency: { value: 520, interval: { lower: 480, upper: 565 } },
    },
  },
  {
    id: "model-c",
    label: "Model C",
    rank: 2,
    sampleCount: 480,
    previousRank: 2,
    metrics: {
      "win-rate": { value: 71.0, interval: { lower: 66.5, upper: 75.5 } },
      latency: { value: 910, interval: null },
    },
  },
  {
    id: "model-d",
    label: "Model D",
    rank: 4,
    sampleCount: 180,
    previousRank: null,
    metrics: {
      "win-rate": { value: 58.3, interval: null },
      latency: { value: 420, interval: null },
    },
  },
  {
    id: "model-e",
    label: "Model E",
    rank: 5,
    sampleCount: null,
    metrics: {
      "win-rate": { value: 49.6, interval: { lower: 41.0, upper: 58.2 } },
    },
  },
];
