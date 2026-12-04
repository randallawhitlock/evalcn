/**
 * Evaluation types used only by fixtures and demos.
 *
 * These types are never installed by the registry. Each registry component
 * exports its own public types from its own file; for example, `Preference`,
 * `CompareResponse` and `PairwiseDecision` live in
 * `registry/evalcn/ui/pairwise-compare.tsx`.
 */

export type EvaluatorType = "human" | "llm" | "code";

export type ReviewStatus = "pending" | "completed" | "skipped";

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

export interface RubricCriterion {
  id: string;
  label: string;
  description?: string;
  min: number;
  max: number;
  step?: number;
  weight?: number;
  required?: boolean;
}

export interface CriterionScore {
  criterionId: string;
  value: number | null;
  rationale?: string;
}

export interface EvalResult {
  id: string;
  caseId: string;
  responseId: string;
  evaluatorType: EvaluatorType;
  evaluatorId?: string;
  rubricVersion?: string;
  scores: readonly CriterionScore[];
  createdAt: string;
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
