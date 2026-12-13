import type { ScoreDeltaProps } from "../registry/evalcn/ui/score-delta";

/**
 * Synthetic deltas for the Score Delta demo and end-to-end harness.
 *
 * Every number below was invented for this file. None of it is a benchmark
 * result, and none of it describes a real model.
 */

export const scoreDeltaMetadata = {
  source: "synthetic",
  note: "These numbers are invented for the demo. They are not benchmark results and say nothing about any real model.",
} as const;

export interface ScoreDeltaFixture {
  id: string;
  props: ScoreDeltaProps;
}

export const scoreDeltaFixtures: readonly ScoreDeltaFixture[] = [
  {
    id: "accuracy-up",
    props: {
      label: "Accuracy",
      kind: "share",
      value: 0.82,
      baseline: 0.78,
      direction: "higher-is-better",
    },
  },
  {
    id: "latency-down",
    props: {
      label: "Latency",
      kind: "number",
      value: 640,
      baseline: 720,
      direction: "lower-is-better",
      format: (value) => `${value} ms`,
      showRelative: true,
    },
  },
  {
    id: "refusal-flat",
    props: {
      label: "Refusal rate",
      kind: "share",
      value: 0.051,
      baseline: 0.05,
      direction: "lower-is-better",
      tolerance: 0.005,
    },
  },
  {
    id: "length",
    props: {
      label: "Answer length",
      kind: "number",
      value: 312,
      baseline: 280,
      direction: "neutral",
      format: (value) => `${value} tokens`,
    },
  },
  {
    id: "requests-from-zero",
    props: {
      label: "Retries",
      kind: "number",
      value: 14,
      baseline: 0,
      direction: "lower-is-better",
      format: (value) => String(value),
      showRelative: true,
    },
  },
  {
    id: "no-baseline",
    props: {
      label: "Coverage",
      kind: "share",
      value: 0.9,
      baseline: null,
      direction: "higher-is-better",
    },
  },
  {
    id: "no-value",
    props: {
      label: "Helpfulness",
      kind: "share",
      value: null,
      baseline: 0.7,
      direction: "higher-is-better",
    },
  },
];
