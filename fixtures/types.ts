/**
 * Evaluation types used only by fixtures and demos.
 *
 * These types are never installed by the registry. Each registry component
 * exports its own public types from its own file; for example, `Preference`,
 * `CompareResponse` and `PairwiseDecision` live in
 * `registry/evalcn/ui/pairwise-compare.tsx`.
 */

import type { JsonValue } from "../registry/evalcn/ui/expected-actual";
import type { CompareResponse } from "../registry/evalcn/ui/pairwise-compare";
import type { Rubric } from "../registry/evalcn/ui/rubric-scorer-scoring";
import type { ScoreDeltaProps } from "../registry/evalcn/ui/score-delta";

export type EvaluatorType = "human" | "llm" | "code";

export type ReviewStatus = "pending" | "completed" | "skipped";

/**
 * One synthetic pair in the Review Queue fixtures. The queue itself is
 * generic over its item; this shape exists only for the demo and the
 * end-to-end harness.
 */
export interface ReviewFixtureItem {
  id: string;
  title: string;
  prompt: string;
  responseA: CompareResponse;
  responseB: CompareResponse;
  source: "synthetic";
}

export interface EvalCase {
  id: string;
  prompt: string;
  reference?: string;
  category?: string;
  tags?: readonly string[];
  metadata?: Readonly<Record<string, unknown>>;
}

export interface ModelResponse {
  id: string;
  caseId: string;
  modelId: string;
  content: string;
  revision?: string;
  latencyMs?: number;
  inputTokens?: number;
  outputTokens?: number;
  costUsd?: number;
}

export interface ReviewItem<T = unknown> {
  id: string;
  status: ReviewStatus;
  flagged?: boolean;
  data: T;
}

export interface AnnotationLabel {
  id: string;
  label: string;
  description?: string;
  color?: string;
}

/**
 * Ranges use UTF-16 code unit offsets.
 * The start is inclusive; the end is exclusive.
 * Offsets refer to the exact response revision.
 */
export interface SpanAnnotation {
  id: string;
  responseId: string;
  responseRevision?: string;
  start: number;
  end: number;
  quote: string;
  label: string;
  comment?: string;
}

export interface EvalMatrixCell {
  modelId: string;
  testId: string;
  score: number | null;
  sampleSize?: number;
}

export interface LeaderboardEntry {
  modelId: string;
  label: string;
  sampleSize?: number;
  metrics: Readonly<Record<string, number | null>>;
}

/** One entry in the Score Delta fixtures: a stable id and the component's props. */
export interface ScoreDeltaFixture {
  id: string;
  props: ScoreDeltaProps;
}

/**
 * One synthetic case in the Expected / Actual fixtures. The component takes
 * `expected` and `actual` directly; this shape exists only for the demo and
 * the end-to-end harness.
 */
export interface ExpectedActualFixture {
  id: string;
  label: string;
  expected: JsonValue;
  actual: JsonValue;
  tolerance?: number;
}

/** A review item for a queue that pairs a rubric with a confidence rating. */
export interface ConfidenceQueueItem {
  id: string;
  title: string;
  prompt: string;
  response: { id: string; content: string };
  rubric: Rubric;
  /** False for an item whose rating can be left empty. */
  ratingRequired: boolean;
}
