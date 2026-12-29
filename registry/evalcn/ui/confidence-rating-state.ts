// Keep this statement above the license: the shadcn CLI drops a leading comment when no statement precedes it.
export {};

/**
 * Confidence Rating state, from evalcn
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
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

// ── Scales ──────────────────────────────────────────────────────────
export interface ConfidenceLevel {
  /** Unique in the scale, non-empty. Stored in the value. */
  value: string;
  /** Non-empty. */
  label: string;
  description?: string | undefined;
}

export interface ConfidenceRatingValue {
  /** The chosen level's value, or null while nothing is chosen. */
  level: string | null;
  reason: string;
}

/**
 * When a reason is needed. It only applies once a level is chosen.
 * `{ requiredAtOrBelow: v }` needs one when the chosen level sits at or below
 * level `v` on the scale. Default "optional".
 */
export type ConfidenceReasonRule =
  | "off"
  | "optional"
  | "required"
  | { requiredAtOrBelow: string };

export const DEFAULT_CONFIDENCE_SCALE: readonly ConfidenceLevel[] = [
  { value: "not", label: "Not confident" },
  { value: "slight", label: "Slightly confident" },
  { value: "fair", label: "Fairly confident" },
  { value: "very", label: "Very confident" },
  { value: "certain", label: "Certain" },
];

export const THREE_LEVEL_CONFIDENCE_SCALE: readonly ConfidenceLevel[] = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
];

export const EMPTY_CONFIDENCE_VALUE: ConfidenceRatingValue = { level: null, reason: "" };

const MIN_LEVELS = 2;
const MAX_LEVELS = 7;

// ── Input, issues, results ──────────────────────────────────────────
export interface ConfidenceRatingInput {
  /** 2 to 7 levels, lowest confidence first. Default DEFAULT_CONFIDENCE_SCALE. */
  scale?: readonly ConfidenceLevel[] | undefined;
  value: ConfidenceRatingValue;
  /** Default true. */
  required?: boolean | undefined;
  /** Default "optional". */
  reason?: ConfidenceReasonRule | undefined;
  /** Names the scale's configuration. Non-empty when given. Copied into every decision. */
  scaleId?: string | undefined;
}

export type ConfidenceConfigIssue =
  | { type: "too-few-levels" }
  | { type: "too-many-levels" }
  | { type: "empty-level-value"; index: number }
  | { type: "duplicate-level-value"; value: string }
  | { type: "empty-level-label"; index: number }
  | { type: "empty-scale-id" }
  | { type: "unknown-reason-level"; value: string }
  | { type: "unknown-level"; value: string };

export type ConfidenceRatingCompletion =
  | { status: "complete" }
  | { status: "incomplete"; missing: readonly ("level" | "reason")[] }
  | { status: "invalid"; issues: readonly ConfidenceConfigIssue[] };

export type ConfidenceRatingDecision =
  | { level: string; position: number; size: number; scaleId?: string | undefined; reason?: string | undefined }
  | { level: null; scaleId?: string | undefined };

// ── Helpers ─────────────────────────────────────────────────────────
/** Any non-string counts as blank, so an untyped caller gets an issue, not a TypeError. */
function isBlank(text: unknown): boolean {
  return typeof text !== "string" || text.trim() === "";
}

function safeString(input: unknown): string {
  try {
    return String(input);
  } catch {
    return Object.prototype.toString.call(input);
  }
}

/** A field of a scale entry as an untyped caller may have passed it. Undefined when the entry isn't an object. */
function readField(entry: unknown, key: "value" | "label"): unknown {
  if (typeof entry !== "object" || entry === null) return undefined;
  const field: unknown = Reflect.get(entry, key);
  return field;
}

/** The chosen level as an untyped caller may have passed it. Undefined when value isn't an object. */
function chosenLevel(input: ConfidenceRatingInput): unknown {
  const value: unknown = input.value;
  if (typeof value !== "object" || value === null) return undefined;
  const level: unknown = Reflect.get(value, "level");
  return level;
}

/** Zero-based position of a level by its value, or -1. An array search, never a keyed object. */
function indexOfLevel(scale: readonly unknown[], value: unknown): number {
  if (typeof value !== "string") return -1;
  for (let i = 0; i < scale.length; i += 1) {
    if (readField(scale[i], "value") === value) return i;
  }
  return -1;
}

function isReasonGiven(reason: unknown): boolean {
  return typeof reason === "string" && reason.trim() !== "";
}

/** The rule as an untyped caller may have passed it. Undefined means the default. */
function ruleOf(input: ConfidenceRatingInput): unknown {
  const rule: unknown = input.reason;
  return rule === undefined ? "optional" : rule;
}

function isNamedRule(rule: unknown): rule is "off" | "optional" | "required" {
  return rule === "off" || rule === "optional" || rule === "required";
}

// ── Validation ──────────────────────────────────────────────────────
export function validateConfidenceRating(
  input: ConfidenceRatingInput,
): readonly ConfidenceConfigIssue[] {
  const rawScale: unknown = input.scale;
  // Only undefined means the default. Anything else that isn't an array has no levels.
  const candidate: unknown = rawScale === undefined ? DEFAULT_CONFIDENCE_SCALE : rawScale;
  const scale: readonly unknown[] = Array.isArray(candidate) ? candidate : [];
  const issues: ConfidenceConfigIssue[] = [];

  if (scale.length < MIN_LEVELS) issues.push({ type: "too-few-levels" });
  if (scale.length > MAX_LEVELS) issues.push({ type: "too-many-levels" });

  const seen = new Set<string>();
  const reportedDuplicates = new Set<string>();
  scale.forEach((entry, index) => {
    const levelValue = readField(entry, "value");
    if (typeof levelValue !== "string" || isBlank(levelValue)) {
      issues.push({ type: "empty-level-value", index });
    } else if (seen.has(levelValue)) {
      if (!reportedDuplicates.has(levelValue)) {
        reportedDuplicates.add(levelValue);
        issues.push({ type: "duplicate-level-value", value: levelValue });
      }
    } else {
      seen.add(levelValue);
    }
    if (isBlank(readField(entry, "label"))) issues.push({ type: "empty-level-label", index });
  });

  const scaleId: unknown = input.scaleId;
  if (scaleId !== undefined && isBlank(scaleId)) issues.push({ type: "empty-scale-id" });

  const rule = ruleOf(input);
  if (!isNamedRule(rule)) {
    if (typeof rule === "object" && rule !== null) {
      const threshold: unknown = (rule as { requiredAtOrBelow?: unknown }).requiredAtOrBelow;
      if (indexOfLevel(scale, threshold) < 0) {
        issues.push({ type: "unknown-reason-level", value: safeString(threshold) });
      }
    } else {
      issues.push({ type: "unknown-reason-level", value: safeString(rule) });
    }
  }

  const level = chosenLevel(input);
  if (level !== null && indexOfLevel(scale, level) < 0) {
    issues.push({ type: "unknown-level", value: safeString(level) });
  }

  return issues;
}

export function describeConfidenceIssue(issue: ConfidenceConfigIssue): string {
  switch (issue.type) {
    case "too-few-levels":
      return `A confidence scale needs at least ${MIN_LEVELS} levels.`;
    case "too-many-levels":
      return `A confidence scale can have at most ${MAX_LEVELS} levels.`;
    case "empty-level-value":
      return `Level ${issue.index + 1} has no value.`;
    case "duplicate-level-value":
      return `Two or more levels share the value "${issue.value}".`;
    case "empty-level-label":
      return `Level ${issue.index + 1} has no label.`;
    case "empty-scale-id":
      return "The scale id can't be empty.";
    case "unknown-reason-level":
      return `The reason rule names "${issue.value}", which isn't a level on this scale.`;
    case "unknown-level":
      return `The rating "${issue.value}" isn't a level on this scale.`;
  }
}

// ── Reason rule, completion, decision ───────────────────────────────
/** False while the configuration is invalid or no level is chosen. */
export function isReasonRequired(input: ConfidenceRatingInput): boolean {
  if (validateConfidenceRating(input).length > 0) return false;
  const level = input.value.level;
  if (level === null) return false;
  const rule = ruleOf(input);
  if (rule === "required") return true;
  if (typeof rule === "object" && rule !== null) {
    const scale = input.scale ?? DEFAULT_CONFIDENCE_SCALE;
    const threshold = indexOfLevel(scale, (rule as { requiredAtOrBelow?: unknown }).requiredAtOrBelow);
    return indexOfLevel(scale, level) <= threshold;
  }
  return false;
}

export function getConfidenceRatingCompletion(
  input: ConfidenceRatingInput,
): ConfidenceRatingCompletion {
  const issues = validateConfidenceRating(input);
  if (issues.length > 0) return { status: "invalid", issues };

  if (input.value.level === null) {
    return (input.required ?? true)
      ? { status: "incomplete", missing: ["level"] }
      : { status: "complete" };
  }
  if (isReasonRequired(input) && !isReasonGiven(input.value.reason)) {
    return { status: "incomplete", missing: ["reason"] };
  }
  return { status: "complete" };
}

/** The payload, or null while the value isn't complete. Same logic as completion. */
export function getConfidenceRatingDecision(
  input: ConfidenceRatingInput,
): ConfidenceRatingDecision | null {
  if (getConfidenceRatingCompletion(input).status !== "complete") return null;

  const { level } = input.value;
  if (level === null) {
    return input.scaleId === undefined ? { level: null } : { level: null, scaleId: input.scaleId };
  }

  const scale = input.scale ?? DEFAULT_CONFIDENCE_SCALE;
  const decision: ConfidenceRatingDecision = {
    level,
    position: indexOfLevel(scale, level) + 1,
    size: scale.length,
  };
  if (input.scaleId !== undefined) decision.scaleId = input.scaleId;
  if (ruleOf(input) !== "off" && isReasonGiven(input.value.reason)) {
    decision.reason = input.value.reason.trim();
  }
  return decision;
}
