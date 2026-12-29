// Keep this statement above the license: the shadcn CLI drops a leading comment when no statement precedes it.
export {};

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
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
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
  description?: string | undefined;
  /** Finite, >= 0. Default DEFAULT_WEIGHT. */
  weight?: number | undefined;
  /** Default true. */
  required?: boolean | undefined;
  /** Default false. */
  allowNotApplicable?: boolean | undefined;
}

export interface NumericAnchor {
  value: number;
  label: string;
  description?: string | undefined;
}

export interface NumericCriterion extends CriterionBase {
  kind: "numeric";
  /** Finite. */
  min: number;
  /** Finite, > min. */
  max: number;
  direction: "higher-is-better" | "lower-is-better";
  /** Finite, > 0, default 1. UI only, never validates an answer. */
  step?: number | undefined;
  /** Each value finite, within [min, max], unique. */
  anchors?: readonly NumericAnchor[] | undefined;
}

export interface BooleanCriterion extends CriterionBase {
  kind: "boolean";
  /** Anchors. Default "Yes" / "No". */
  labels?: { true: string; false: string } | undefined;
  descriptions?: { true?: string | undefined; false?: string | undefined } | undefined;
  /** The mapping to the aggregate. Each in [0, 1]. */
  scores?: { true: number; false: number } | undefined;
}

export interface CategoricalOption {
  /** Unique in the criterion, non-empty. */
  value: string;
  label: string;
  /** The anchor. */
  description?: string | undefined;
  /** The mapping, in [0, 1]. On every option or on none. */
  score?: number | undefined;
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
  label?: string | undefined;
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
  | "range-too-wide"
  | "invalid-step"
  | "invalid-anchor"
  | "invalid-weight"
  | "too-few-options"
  | "empty-option-value"
  | "duplicate-option-value"
  | "partial-mapping"
  | "mapping-out-of-range"
  | "empty-label"
  | "invalid-direction"
  | "invalid-kind";

/** The part of a criterion an issue is about. */
export type RubricIssueField =
  | "id"
  | "label"
  | "weight"
  | "min"
  | "max"
  | "step"
  | "anchor-value"
  | "anchor-label"
  | "option-value"
  | "option-label"
  | "option-score"
  | "true-label"
  | "false-label"
  | "true-score"
  | "false-score"
  | "direction"
  | "kind";

export interface RubricIssue {
  code: RubricIssueCode;
  /** null for rubric-level issues, and for a criterion that isn't an object. */
  criterionId: string | null;
  message: string;
  /** Zero-based position in rubric.criteria. Present on every criterion-level issue. */
  criterionIndex?: number | undefined;
  field?: RubricIssueField | undefined;
  /** Zero-based position of the anchor or option the issue is about. */
  index?: number | undefined;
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
    rationale?: string | undefined;
  }[];
  aggregate: number | null;
}

export interface RubricScorerDecisionOptions {
  responseId?: string | undefined;
}

export const DEFAULT_WEIGHT = 1;

// ── Validation ──────────────────────────────────────────────────────
function isBlank(text: unknown): boolean {
  // Untyped callers can pass null or a number: report them, never throw.
  return typeof text !== "string" || text.trim() === "";
}

function isUnitInterval(n: number): boolean {
  return Number.isFinite(n) && n >= 0 && n <= 1;
}

/** Untyped callers can put null or a plain value where an object belongs. */
function isObject(entry: unknown): boolean {
  return typeof entry === "object" && entry !== null;
}

interface IssueLocation {
  field?: RubricIssueField | undefined;
  index?: number | undefined;
}

type Report = (
  code: RubricIssueCode,
  message: string,
  location?: IssueLocation,
) => void;

/** The criterion's label, else its id, else nothing. Used inside messages. */
function nameOf(criterion: RubricCriterion): string | null {
  if (!isBlank(criterion.label)) return criterion.label;
  if (!isBlank(criterion.id)) return criterion.id;
  return null;
}

function emptyLabelMessage(
  noun: "Anchor" | "Option",
  position: number,
  criterion: RubricCriterion,
): string {
  const name = nameOf(criterion);
  return name === null
    ? `${noun} ${position} has no label.`
    : `${noun} ${position} of "${name}" has no label.`;
}

function validateNumericCriterion(
  criterion: NumericCriterion,
  report: Report,
): void {
  const { id, min, max, step, anchors, direction } = criterion;
  const boundsFinite = Number.isFinite(min) && Number.isFinite(max);
  if (!boundsFinite) {
    report(
      "non-finite-bound",
      `Criterion "${id}": min (${min}) and max (${max}) must both be finite numbers.`,
      { field: Number.isFinite(min) ? "max" : "min" },
    );
  } else if (!(max > min)) {
    report(
      "max-not-above-min",
      `Criterion "${id}": max (${max}) must be greater than min (${min}).`,
      { field: "max" },
    );
  } else if (!Number.isFinite(max - min)) {
    // Normalizing divides by max - min, which would overflow to Infinity.
    report(
      "range-too-wide",
      `Criterion "${id}": the range from min (${min}) to max (${max}) is too wide to score; max - min must be a finite number.`,
      { field: "max" },
    );
  }
  if (direction !== "higher-is-better" && direction !== "lower-is-better") {
    report(
      "invalid-direction",
      `Criterion "${id}": direction (${String(direction)}) must be "higher-is-better" or "lower-is-better".`,
      { field: "direction" },
    );
  }
  if (step !== undefined && !(Number.isFinite(step) && step > 0)) {
    report(
      "invalid-step",
      `Criterion "${id}": step (${step}) must be a finite number above 0.`,
      { field: "step" },
    );
  }
  const anchorList: unknown = anchors ?? [];
  if (!Array.isArray(anchorList)) {
    report("invalid-anchor", `Criterion "${id}": anchors must be a list.`);
    return;
  }
  const seen = new Set<number>();
  (anchors ?? []).forEach((anchor, index) => {
    if (!isObject(anchor)) {
      report(
        "invalid-anchor",
        `Criterion "${id}": anchor ${index + 1} must be an object with a value and a label.`,
        { field: "anchor-value", index },
      );
      return;
    }
    const inRange =
      Number.isFinite(anchor.value) &&
      (!boundsFinite || (anchor.value >= min && anchor.value <= max));
    if (!inRange) {
      report(
        "invalid-anchor",
        `Criterion "${id}": anchor value ${anchor.value} must be finite and within [${min}, ${max}].`,
        { field: "anchor-value", index },
      );
    } else if (seen.has(anchor.value)) {
      report(
        "invalid-anchor",
        `Criterion "${id}": anchor value ${anchor.value} appears more than once.`,
        { field: "anchor-value", index },
      );
    }
    seen.add(anchor.value);
    if (isBlank(anchor.label)) {
      report(
        "empty-label",
        emptyLabelMessage("Anchor", index + 1, criterion),
        { field: "anchor-label", index },
      );
    }
  });
}

function validateBooleanCriterion(
  criterion: BooleanCriterion,
  report: Report,
): void {
  const { id, scores, labels } = criterion;
  if (labels !== undefined && labels !== null) {
    const name = nameOf(criterion);
    const of = name === null ? "" : ` of "${name}"`;
    if (isBlank(labels.true)) {
      report("empty-label", `The yes label${of} is empty.`, {
        field: "true-label",
      });
    }
    if (isBlank(labels.false)) {
      report("empty-label", `The no label${of} is empty.`, {
        field: "false-label",
      });
    }
  }
  // Untyped callers can pass null, which means no mapping, as undefined does.
  if (scores === undefined || scores === null) return;
  const mapped = [scores.true, scores.false];
  if (mapped.some((s) => s === undefined || s === null)) {
    report(
      "partial-mapping",
      `Criterion "${id}": scores must map both true and false, or neither.`,
      {
        field:
          scores.true === undefined || scores.true === null
            ? "true-score"
            : "false-score",
      },
    );
  } else if (!mapped.every(isUnitInterval)) {
    report(
      "mapping-out-of-range",
      `Criterion "${id}": scores must be finite numbers from 0 to 1.`,
      { field: isUnitInterval(scores.true) ? "false-score" : "true-score" },
    );
  }
}

function validateCategoricalCriterion(
  criterion: CategoricalCriterion,
  report: Report,
): void {
  const { id, options } = criterion;
  if (!Array.isArray(options)) {
    report(
      "too-few-options",
      `Criterion "${id}": options must be a list of at least 2 options.`,
    );
    return;
  }
  if (options.length < 2) {
    report(
      "too-few-options",
      `Criterion "${id}": needs at least 2 options, got ${options.length}.`,
    );
  }
  const seen = new Set<string>();
  options.forEach((option, index) => {
    if (!isObject(option)) {
      report(
        "empty-option-value",
        `Criterion "${id}": option ${index + 1} must be an object with a value and a label.`,
        { field: "option-value", index },
      );
      return;
    }
    if (isBlank(option.value)) {
      report(
        "empty-option-value",
        `Criterion "${id}": option "${option.label}" has an empty value.`,
        { field: "option-value", index },
      );
    } else if (seen.has(option.value)) {
      report(
        "duplicate-option-value",
        `Criterion "${id}": option value "${option.value}" appears more than once.`,
        { field: "option-value", index },
      );
    }
    seen.add(option.value);
    if (isBlank(option.label)) {
      report(
        "empty-label",
        emptyLabelMessage("Option", index + 1, criterion),
        { field: "option-label", index },
      );
    }
  });
  // An entry that isn't an object is already reported, so it isn't also
  // reported as an option with no score.
  const isUnscored = (o: CategoricalOption) =>
    isObject(o) && o.score === undefined;
  const mappedCount = options.filter(
    (o) => isObject(o) && o.score !== undefined,
  ).length;
  if (mappedCount > 0 && options.some(isUnscored)) {
    report(
      "partial-mapping",
      `Criterion "${id}": ${mappedCount} of ${options.length} options have a score. Map every option or none.`,
      {
        field: "option-score",
        index: options.findIndex(isUnscored),
      },
    );
  }
  options.forEach((option, index) => {
    if (
      isObject(option) &&
      option.score !== undefined &&
      !isUnitInterval(option.score)
    ) {
      report(
        "mapping-out-of-range",
        `Criterion "${id}": option "${option.value}" score (${option.score}) must be a finite number from 0 to 1.`,
        { field: "option-score", index },
      );
    }
  });
}

/** Reads a criterion's entry by own key, so "constructor" is not inherited. */
function entryOf(
  value: RubricScorerValue,
  criterionId: string,
): RubricScorerValue[string] | undefined {
  return Object.prototype.hasOwnProperty.call(value, criterionId)
    ? value[criterionId]
    : undefined;
}

export function validateRubric(rubric: Rubric): RubricValidation {
  const issues: RubricIssue[] = [];
  if (isBlank(rubric.id)) {
    issues.push({
      code: "empty-rubric-id",
      criterionId: null,
      message: "Rubric id must not be empty.",
    });
  }
  if (rubric.criteria.length === 0) {
    issues.push({
      code: "no-criteria",
      criterionId: null,
      message: "Rubric needs at least 1 criterion.",
    });
  }
  const seenIds = new Set<string>();
  rubric.criteria.forEach((criterion, criterionIndex) => {
    if (!isObject(criterion)) {
      issues.push({
        code: "invalid-kind",
        criterionId: null,
        message: `Criterion ${criterionIndex + 1} must be an object with a kind of "numeric", "boolean" or "categorical".`,
        criterionIndex,
        field: "kind",
      });
      return;
    }
    const report: Report = (code, message, location) =>
      issues.push({
        code,
        criterionId: criterion.id,
        message,
        criterionIndex,
        ...location,
      });
    if (isBlank(criterion.id)) {
      report(
        "empty-criterion-id",
        `Criterion "${criterion.label}" has an empty id.`,
        { field: "id" },
      );
    } else if (seenIds.has(criterion.id)) {
      report(
        "duplicate-criterion-id",
        `Criterion id "${criterion.id}" appears more than once.`,
        { field: "id" },
      );
    }
    seenIds.add(criterion.id);
    if (isBlank(criterion.label)) {
      report(
        "empty-label",
        isBlank(criterion.id)
          ? `Criterion ${criterionIndex + 1} has no label.`
          : `Criterion ${criterionIndex + 1}, "${criterion.id}", has no label.`,
        { field: "label" },
      );
    }
    const { weight } = criterion;
    if (weight !== undefined && !(Number.isFinite(weight) && weight >= 0)) {
      report(
        "invalid-weight",
        `Criterion "${criterion.id}": weight (${weight}) must be a finite number, 0 or above.`,
        { field: "weight" },
      );
    }
    if (criterion.kind === "numeric") {
      validateNumericCriterion(criterion, report);
    } else if (criterion.kind === "boolean") {
      validateBooleanCriterion(criterion, report);
    } else if (criterion.kind === "categorical") {
      validateCategoricalCriterion(criterion, report);
    } else {
      // Only untyped data gets here.
      const { id, kind } = criterion as { id: unknown; kind: unknown };
      report(
        "invalid-kind",
        `Criterion "${String(id)}": kind (${String(kind)}) must be "numeric", "boolean" or "categorical".`,
        { field: "kind" },
      );
    }
  });
  return issues.length === 0 ? { valid: true } : { valid: false, issues };
}

// ── Scoring ─────────────────────────────────────────────────────────
const UNSCORED: CriterionAnswer = { status: "unscored" };

/** The normalized score of one scored answer, or the reason it is invalid. */
function normalizeScoredAnswer(
  criterion: RubricCriterion,
  answered: number | boolean | string,
): { normalized: number | null } | { issue: AnswerIssue } {
  const id = criterion.id;
  const reject = (code: AnswerIssueCode, message: string) => ({
    issue: { code, criterionId: id, message },
  });
  switch (criterion.kind) {
    case "numeric": {
      if (typeof answered !== "number") {
        return reject(
          "wrong-type",
          `Criterion "${id}": expected a number, got ${typeof answered}.`,
        );
      }
      if (
        !Number.isFinite(answered) ||
        answered < criterion.min ||
        answered > criterion.max
      ) {
        return reject(
          "out-of-range",
          `Criterion "${id}": ${answered} is outside [${criterion.min}, ${criterion.max}].`,
        );
      }
      const s = (answered - criterion.min) / (criterion.max - criterion.min);
      return {
        normalized: criterion.direction === "lower-is-better" ? 1 - s : s,
      };
    }
    case "boolean": {
      if (typeof answered !== "boolean") {
        return reject(
          "wrong-type",
          `Criterion "${id}": expected true or false, got ${typeof answered}.`,
        );
      }
      return {
        normalized: criterion.scores
          ? answered
            ? criterion.scores.true
            : criterion.scores.false
          : null,
      };
    }
    case "categorical": {
      if (typeof answered !== "string") {
        return reject(
          "wrong-type",
          `Criterion "${id}": expected an option value, got ${typeof answered}.`,
        );
      }
      const option = criterion.options.find((o) => o.value === answered);
      if (!option) {
        return reject(
          "unknown-option",
          `Criterion "${id}": "${answered}" is not one of the options.`,
        );
      }
      return { normalized: option.score ?? null };
    }
  }
}

export function scoreRubric(
  rubric: Rubric,
  value: RubricScorerValue,
): RubricScore {
  const validation = validateRubric(rubric);
  if (!validation.valid) {
    return { status: "invalid-rubric", issues: validation.issues };
  }

  const issues: AnswerIssue[] = [];
  const knownIds = new Set(rubric.criteria.map((c) => c.id));
  for (const key of Object.keys(value)) {
    if (!knownIds.has(key)) {
      issues.push({
        code: "unknown-criterion",
        criterionId: key,
        message: `Value has an answer for "${key}", which is not a criterion of this rubric.`,
      });
    }
  }

  const criteria: CriterionScore[] = [];
  let provisional = false;
  for (const criterion of rubric.criteria) {
    const answer = entryOf(value, criterion.id)?.answer ?? UNSCORED;
    const weight = criterion.weight ?? DEFAULT_WEIGHT;
    let normalized: number | null = null;
    if (answer.status === "unscored") {
      if (criterion.required ?? true) provisional = true;
    } else if (answer.status === "not-applicable") {
      if (!criterion.allowNotApplicable) {
        issues.push({
          code: "not-applicable-not-allowed",
          criterionId: criterion.id,
          message: `Criterion "${criterion.id}" does not allow "not applicable".`,
        });
      }
    } else {
      const result = normalizeScoredAnswer(criterion, answer.value);
      if ("issue" in result) issues.push(result.issue);
      else normalized = result.normalized;
    }
    criteria.push({
      criterionId: criterion.id,
      answer,
      normalized,
      eligible: normalized !== null && weight > 0,
      weight,
    });
  }
  if (issues.length > 0) return { status: "invalid-answers", issues };

  // Weights are divided by the largest eligible weight first, so summing
  // large finite weights cannot overflow. The ratio is unchanged.
  let maxWeight = 0;
  for (const c of criteria) {
    if (c.eligible && c.weight > maxWeight) maxWeight = c.weight;
  }
  let weightedSum = 0;
  let weightSum = 0;
  for (const c of criteria) {
    if (c.eligible && c.normalized !== null) {
      const w = c.weight / maxWeight;
      weightedSum += w * c.normalized;
      weightSum += w;
    }
  }
  return {
    status: "scored",
    criteria,
    aggregate: weightSum > 0 ? weightedSum / weightSum : null,
    provisional,
  };
}

/**
 * Completion from a score already computed for the same rubric and value.
 * Internal: not re-exported by rubric-scorer.tsx, so it is not public API.
 * Shared by getRubricScorerCompletion and the components, so one render
 * scores once and both use the same logic.
 */
export function completionFromScore(
  rubric: Rubric,
  score: RubricScore,
): RubricScorerCompletion {
  if (score.status !== "scored") return score;
  const unscored = rubric.criteria
    .filter(
      (c, i) =>
        (c.required ?? true) &&
        (score.criteria[i]?.answer.status ?? "unscored") === "unscored",
    )
    .map((c) => c.id);
  return unscored.length > 0
    ? { status: "incomplete", unscored }
    : { status: "complete" };
}

export function getRubricScorerCompletion(
  rubric: Rubric,
  value: RubricScorerValue,
): RubricScorerCompletion {
  return completionFromScore(rubric, scoreRubric(rubric, value));
}

export function getRubricScorerDecision(
  rubric: Rubric,
  value: RubricScorerValue,
  options?: RubricScorerDecisionOptions,
): RubricScorerDecision | null {
  if (getRubricScorerCompletion(rubric, value).status !== "complete") {
    return null;
  }
  const score = scoreRubric(rubric, value);
  if (score.status !== "scored") return null;
  return {
    responseId: options?.responseId ?? null,
    rubricId: rubric.id,
    criteria: score.criteria.map((c) => {
      const rationale = (entryOf(value, c.criterionId)?.rationale ?? "").trim();
      return {
        criterionId: c.criterionId,
        answer: c.answer,
        normalized: c.normalized,
        ...(rationale === "" ? {} : { rationale }),
      };
    }),
    aggregate: score.aggregate,
  };
}
