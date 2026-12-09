/**
 * Rubric Scorer scoring, from evalcn
 * https://github.com/randallawhitlock/evalcn
 *
 * MIT License
 *
 * Copyright (c) 2026 Randall Whitlock
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 */

// ── Answers ─────────────────────────────────────────────────────────
export type CriterionAnswer =
  | { status: "unscored" }
  | { status: "not-applicable" }
  | { status: "scored"; value: number | boolean | string };

// ── The rubric ──────────────────────────────────────────────────────
interface CriterionBase {
  /** Unique in the rubric, non-empty. */
  id: string;
  label: string;
  description?: string;
  /** Finite, >= 0. Default DEFAULT_WEIGHT. */
  weight?: number;
  /** Default true. */
  required?: boolean;
  /** Default false. */
  allowNotApplicable?: boolean;
}

export interface NumericAnchor {
  value: number;
  label: string;
  description?: string;
}

export interface NumericCriterion extends CriterionBase {
  kind: "numeric";
  /** Finite. */
  min: number;
  /** Finite, > min. */
  max: number;
  direction: "higher-is-better" | "lower-is-better";
  /** Finite, > 0, default 1. UI only, never validates an answer. */
  step?: number;
  /** Each value finite, within [min, max], unique. */
  anchors?: readonly NumericAnchor[];
}

export interface BooleanCriterion extends CriterionBase {
  kind: "boolean";
  /** Anchors. Default "Yes" / "No". */
  labels?: { true: string; false: string };
  descriptions?: { true?: string; false?: string };
  /** The mapping to the aggregate. Each in [0, 1]. */
  scores?: { true: number; false: number };
}

export interface CategoricalOption {
  /** Unique in the criterion, non-empty. */
  value: string;
  label: string;
  /** The anchor. */
  description?: string;
  /** The mapping, in [0, 1]. On every option or on none. */
  score?: number;
}

export interface CategoricalCriterion extends CriterionBase {
  kind: "categorical";
  /** At least 2. */
  options: readonly CategoricalOption[];
}

export type RubricCriterion =
  | NumericCriterion
  | BooleanCriterion
  | CategoricalCriterion;

export interface Rubric {
  /** Non-empty. Carried into the decision. */
  id: string;
  label?: string;
  /** At least 1. */
  criteria: readonly RubricCriterion[];
}

// ── The value (controlled state) ────────────────────────────────────
export interface CriterionValue {
  answer: CriterionAnswer;
  rationale: string;
}

/** Keyed by criterion id. A missing key is `{ answer: { status: "unscored" }, rationale: "" }`. */
export type RubricScorerValue = Readonly<
  Record<string, CriterionValue | undefined>
>;

// ── Rejections, each with a reason in words ─────────────────────────
export type RubricIssueCode =
  | "empty-rubric-id"
  | "no-criteria"
  | "empty-criterion-id"
  | "duplicate-criterion-id"
  | "non-finite-bound"
  | "max-not-above-min"
  | "invalid-step"
  | "invalid-anchor"
  | "invalid-weight"
  | "too-few-options"
  | "empty-option-value"
  | "duplicate-option-value"
  | "partial-mapping"
  | "mapping-out-of-range";

export interface RubricIssue {
  code: RubricIssueCode;
  /** null for rubric-level issues. */
  criterionId: string | null;
  message: string;
}

export type AnswerIssueCode =
  | "unknown-criterion"
  | "wrong-type"
  | "out-of-range"
  | "unknown-option"
  | "not-applicable-not-allowed";

export interface AnswerIssue {
  code: AnswerIssueCode;
  criterionId: string;
  message: string;
}

export type RubricValidation =
  | { valid: true }
  | { valid: false; issues: readonly RubricIssue[] };

// ── The score ───────────────────────────────────────────────────────
export interface CriterionScore {
  criterionId: string;
  answer: CriterionAnswer;
  /** s in [0, 1], direction applied; null when unscored, N/A, or unmapped. */
  normalized: number | null;
  /** Scored, applicable, mapped, weight > 0. */
  eligible: boolean;
  /** The default applied. */
  weight: number;
}

export type RubricScore =
  | { status: "invalid-rubric"; issues: readonly RubricIssue[] }
  | { status: "invalid-answers"; issues: readonly AnswerIssue[] }
  | {
      status: "scored";
      criteria: readonly CriterionScore[];
      aggregate: number | null;
      provisional: boolean;
    };

export type RubricScorerCompletion =
  | { status: "complete" }
  | { status: "incomplete"; unscored: readonly string[] }
  | { status: "invalid-answers"; issues: readonly AnswerIssue[] }
  | { status: "invalid-rubric"; issues: readonly RubricIssue[] };

export interface RubricScorerDecision {
  responseId: string | null;
  rubricId: string;
  criteria: readonly {
    criterionId: string;
    answer: CriterionAnswer;
    normalized: number | null;
    rationale?: string;
  }[];
  aggregate: number | null;
}

export interface RubricScorerDecisionOptions {
  responseId?: string;
}

export const DEFAULT_WEIGHT = 1;

/* eslint-disable @typescript-eslint/no-unused-vars -- stubs until the logic merge */
export function validateRubric(rubric: Rubric): RubricValidation {
  throw new Error("not implemented");
}

export function scoreRubric(
  rubric: Rubric,
  value: RubricScorerValue,
): RubricScore {
  throw new Error("not implemented");
}

export function getRubricScorerCompletion(
  rubric: Rubric,
  value: RubricScorerValue,
): RubricScorerCompletion {
  throw new Error("not implemented");
}

export function getRubricScorerDecision(
  rubric: Rubric,
  value: RubricScorerValue,
  options?: RubricScorerDecisionOptions,
): RubricScorerDecision | null {
  throw new Error("not implemented");
}
