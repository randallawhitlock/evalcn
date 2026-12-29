// Keep this statement above the license: the shadcn CLI drops a leading comment when no statement precedes it.
export {};

/**
 * Rubric Builder state, from evalcn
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

import {
  DEFAULT_WEIGHT,
  validateRubric,
  type Rubric,
  type RubricCriterion,
  type RubricIssue,
  type RubricIssueCode,
  type RubricIssueField,
} from "./rubric-scorer-scoring";

// ── Draft types ─────────────────────────────────────────────────────
export type DraftOrigin = "existing" | "new";

export interface AnchorDraft {
  key: string;
  value: string;
  label: string;
  description: string;
}

export interface OptionDraft {
  key: string;
  origin: DraftOrigin;
  value: string;
  label: string;
  description: string;
  score: string;
  /** Set by rubricToBuilderValue when the value was non-blank and unique at load time. Edits never change it. */
  valueLocked: boolean;
}

interface CriterionDraftBase {
  key: string;
  origin: DraftOrigin;
  id: string;
  label: string;
  description: string;
  weight: string;
  required: boolean;
  allowNotApplicable: boolean;
  /** Set by rubricToBuilderValue when the id was non-blank and unique at load time. Edits never change it. */
  idLocked: boolean;
}

export type CriterionDraft = CriterionDraftBase &
  (
    | {
        kind: "numeric";
        min: string;
        max: string;
        step: string;
        direction: "higher-is-better" | "lower-is-better";
        anchors: readonly AnchorDraft[];
      }
    | {
        kind: "boolean";
        trueLabel: string;
        falseLabel: string;
        trueDescription: string;
        falseDescription: string;
        scored: boolean;
        trueScore: string;
        falseScore: string;
      }
    | { kind: "categorical"; scored: boolean; options: readonly OptionDraft[] }
  );

export interface RubricBuilderValue {
  id: string;
  label: string;
  criteria: readonly CriterionDraft[];
}

export type RubricBuilderField =
  | RubricIssueField
  | "rubric-id"
  | "rubric-label"
  | "description";

export interface RubricBuilderIssue {
  code: RubricIssueCode | "not-a-number";
  /** null for rubric-level issues. */
  criterionKey: string | null;
  field: RubricBuilderField | null;
  /** The anchor's or option's key, when the issue is about one. */
  itemKey: string | null;
  message: string;
}

export type RubricBuilderCompletion =
  | { status: "complete" }
  | { status: "invalid"; issues: readonly RubricBuilderIssue[] };

// ── Keys and new drafts ─────────────────────────────────────────────
let draftCounter = 0;

/**
 * A key for a new part of a draft. In the browser it is random. On the server
 * it is a count, because Next.js fails a build that reads a random value while
 * it prerenders a page. The count starts over in each server process, so don't
 * combine parts made in different processes into one draft.
 */
export function createDraftKey(): string {
  if (typeof window === "undefined") {
    draftCounter += 1;
    return `server-draft-${draftCounter}`;
  }
  const uuid = globalThis.crypto?.randomUUID?.();
  if (typeof uuid === "string" && uuid.length > 0) return uuid;
  draftCounter += 1;
  return `draft-${draftCounter}`;
}

export function newAnchorDraft(): AnchorDraft {
  return { key: createDraftKey(), value: "", label: "", description: "" };
}

export function newOptionDraft(): OptionDraft {
  return {
    key: createDraftKey(),
    origin: "new",
    value: "",
    label: "",
    description: "",
    score: "",
    valueLocked: false,
  };
}

export function newCriterionDraft(kind: CriterionDraft["kind"]): CriterionDraft {
  const base: CriterionDraftBase = {
    key: createDraftKey(),
    origin: "new",
    id: "",
    label: "",
    description: "",
    weight: "1",
    required: true,
    allowNotApplicable: false,
    idLocked: false,
  };
  switch (kind) {
    case "numeric":
      return {
        ...base,
        kind,
        min: "1",
        max: "5",
        step: "",
        direction: "higher-is-better",
        anchors: [],
      };
    case "boolean":
      return {
        ...base,
        kind,
        trueLabel: "",
        falseLabel: "",
        trueDescription: "",
        falseDescription: "",
        scored: false,
        trueScore: "1",
        falseScore: "0",
      };
    case "categorical":
      return {
        ...base,
        kind,
        scored: false,
        options: [newOptionDraft(), newOptionDraft()],
      };
  }
}

export function emptyRubricBuilderValue(): RubricBuilderValue {
  return { id: "", label: "", criteria: [newCriterionDraft("numeric")] };
}

// ── Text and numbers ────────────────────────────────────────────────
/** A draft field from an untyped caller may not be a string. It reads as blank. */
function textOf(text: unknown): string {
  return typeof text === "string" ? text : "";
}

function isBlankText(text: unknown): boolean {
  return typeof text !== "string" || text.trim() === "";
}

const DECIMAL = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;

/** The number a draft field holds, or null when it doesn't match the decimal syntax or isn't finite. */
export function parseDraftNumber(text: string): number | null {
  if (typeof text !== "string") return null;
  const trimmed = text.trim();
  if (!DECIMAL.test(trimmed)) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

export function slugFromLabel(label: string): string {
  return textOf(label)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64)
    .replace(/-+$/g, "");
}

const NOT_A_NUMBER_MESSAGE = "Enter a decimal number, such as 4, -1 or 0.5.";

// ── Loading an existing rubric ──────────────────────────────────────
function countBy(values: readonly string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return counts;
}

function numberText(n: number | undefined): string {
  return n === undefined ? "" : String(n);
}

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null;
}

/** An untyped caller may pass a non-array where a list belongs. It reads as empty. */
function listOf(x: unknown): readonly unknown[] {
  return Array.isArray(x) ? x : [];
}

/**
 * Reads a value from an untyped caller as a well-formed draft, without throwing. A non-array container reads
 * as empty. A null entry, or an anchor or option that isn't an object, becomes a blank one, which the scorer
 * then reports. An unknown kind stays as it is, with no options, and the scorer reports it.
 * The casts are the point: the input is not trusted to match its type.
 */
function sanitizeValue(value: RubricBuilderValue): RubricBuilderValue {
  const source: Record<string, unknown> = isRecord(value) ? value : {};
  const criteria = listOf(source.criteria).map((entry): CriterionDraft => {
    if (!isRecord(entry)) return newCriterionDraft("numeric");
    const criterion = entry as unknown as CriterionDraft;
    if (criterion.kind === "numeric") {
      const anchors = listOf(entry.anchors).map((a) =>
        isRecord(a) ? (a as unknown as AnchorDraft) : newAnchorDraft(),
      );
      return { ...criterion, anchors };
    }
    if (criterion.kind === "boolean") return criterion;
    if (criterion.kind !== "categorical") {
      return { ...(entry as unknown as Extract<CriterionDraft, { kind: "categorical" }>), scored: false, options: [] };
    }
    const options = listOf(entry.options).map((o) =>
      isRecord(o) ? (o as unknown as OptionDraft) : newOptionDraft(),
    );
    return { ...criterion, options };
  });
  return {
    id: textOf(source.id),
    label: textOf(source.label),
    criteria,
  };
}

export function rubricToBuilderValue(rubric: Rubric): RubricBuilderValue {
  const idCounts = countBy(rubric.criteria.map((c) => c.id));
  const criteria = rubric.criteria.map((c): CriterionDraft => {
    const base: CriterionDraftBase = {
      key: createDraftKey(),
      origin: "existing",
      id: textOf(c.id),
      label: textOf(c.label),
      description: textOf(c.description),
      weight: String(c.weight ?? DEFAULT_WEIGHT),
      required: c.required ?? true,
      allowNotApplicable: c.allowNotApplicable ?? false,
      idLocked: !isBlankText(c.id) && idCounts.get(c.id) === 1,
    };
    if (c.kind === "numeric") {
      return {
        ...base,
        kind: "numeric",
        min: String(c.min),
        max: String(c.max),
        step: numberText(c.step),
        direction: c.direction,
        anchors: (c.anchors ?? []).map((a) => ({
          key: createDraftKey(),
          value: String(a.value),
          label: textOf(a.label),
          description: textOf(a.description),
        })),
      };
    }
    if (c.kind === "boolean") {
      // A null mapping, from an untyped caller, counts as absent.
      const scores = c.scores ?? undefined;
      return {
        ...base,
        kind: "boolean",
        trueLabel: textOf(c.labels?.true),
        falseLabel: textOf(c.labels?.false),
        trueDescription: textOf(c.descriptions?.true),
        falseDescription: textOf(c.descriptions?.false),
        scored: scores !== undefined,
        trueScore: scores === undefined ? "1" : String(scores.true),
        falseScore: scores === undefined ? "0" : String(scores.false),
      };
    }
    const valueCounts = countBy(c.options.map((o) => o.value));
    return {
      ...base,
      kind: "categorical",
      scored: c.options.some((o) => o.score !== undefined),
      options: c.options.map((o) => ({
        key: createDraftKey(),
        origin: "existing",
        value: textOf(o.value),
        label: textOf(o.label),
        description: textOf(o.description),
        score: numberText(o.score),
        valueLocked: !isBlankText(o.value) && valueCounts.get(o.value) === 1,
      })),
    };
  });
  return {
    id: textOf(rubric.id),
    label: textOf(rubric.label),
    criteria,
  };
}

/** The criterion's idLocked flag. */
export function isIdLocked(value: RubricBuilderValue, criterionKey: string): boolean {
  return listOf(value?.criteria).some(
    (c) => isRecord(c) && c.key === criterionKey && c.idLocked === true,
  );
}

/** The option's valueLocked flag. */
export function isOptionValueLocked(criterion: CriterionDraft, optionKey: string): boolean {
  return (
    isRecord(criterion) &&
    criterion.kind === "categorical" &&
    listOf(criterion.options).some(
      (o) => isRecord(o) && o.key === optionKey && o.valueLocked === true,
    )
  );
}

// ── Draft to rubric ─────────────────────────────────────────────────
interface Built {
  rubric: Rubric;
  issues: readonly RubricBuilderIssue[];
}

interface Located extends RubricBuilderIssue {
  /** Position of the criterion, -1 for rubric-level issues. */
  at: number;
  /** Position of the anchor or option the issue is about, -1 for none. */
  pos: number;
}

function buildRubric(value: RubricBuilderValue): Built {
  const notNumbers: Located[] = [];
  const duplicates: Located[] = [];
  /** criterionIndex, field and index of every field that failed to parse. */
  const failed = new Set<string>();
  const failedKey = (at: number, field: string, index: number | null) =>
    `${at}|${field}|${index ?? ""}`;

  const parse = (
    at: number,
    criterionKey: string,
    text: string,
    field: RubricIssueField,
    item: { key: string; index: number } | null = null,
  ): number => {
    const n = parseDraftNumber(text);
    if (n !== null) return n;
    failed.add(failedKey(at, field, item?.index ?? null));
    notNumbers.push({
      code: "not-a-number",
      criterionKey,
      field,
      itemKey: item?.key ?? null,
      message: NOT_A_NUMBER_MESSAGE,
      at,
      pos: item?.index ?? -1,
    });
    return Number.NaN;
  };

  const source = sanitizeValue(value);
  const drafts = source.criteria;
  const idCarriers = drafts.map((c) => textOf(c.id)).filter((id) => !isBlankText(id));
  const idCounts = countBy(idCarriers);
  const unlockedIdCounts = countBy(
    drafts.filter((c) => c.idLocked !== true).map((c) => textOf(c.id)),
  );

  const criteria = drafts.map((draft, at): RubricCriterion => {
    const id = textOf(draft.id);
    const common = {
      id,
      label: textOf(draft.label),
      ...(textOf(draft.description) === ""
        ? {}
        : { description: textOf(draft.description) }),
      weight: parse(at, draft.key, draft.weight, "weight"),
      required: draft.required,
      allowNotApplicable: draft.allowNotApplicable,
    };
    // A locked carrier is skipped only while another carrier is unlocked and gets the issue instead.
    if (
      !isBlankText(id) &&
      (idCounts.get(id) ?? 0) > 1 &&
      (draft.idLocked !== true || (unlockedIdCounts.get(id) ?? 0) === 0)
    ) {
      duplicates.push({
        code: "duplicate-criterion-id",
        criterionKey: draft.key,
        field: "id",
        itemKey: null,
        message: `Criterion id "${id}" appears more than once.`,
        at,
        pos: -1,
      });
    }

    if (draft.kind === "numeric") {
      const min = parse(at, draft.key, draft.min, "min");
      const max = parse(at, draft.key, draft.max, "max");
      const stepBlank = isBlankText(draft.step);
      const step = stepBlank ? undefined : parse(at, draft.key, draft.step, "step");
      const anchors = draft.anchors.map((a, index) => ({
        value: parse(at, draft.key, a.value, "anchor-value", { key: a.key, index }),
        label: textOf(a.label),
        ...(textOf(a.description) === "" ? {} : { description: textOf(a.description) }),
      }));
      return {
        ...common,
        kind: "numeric",
        min,
        max,
        direction: draft.direction,
        ...(step === undefined ? {} : { step }),
        ...(anchors.length === 0 ? {} : { anchors }),
      };
    }

    if (draft.kind === "boolean") {
      const trueLabel = textOf(draft.trueLabel);
      const falseLabel = textOf(draft.falseLabel);
      const trueDescription = textOf(draft.trueDescription);
      const falseDescription = textOf(draft.falseDescription);
      const trueHasText = trueDescription !== "";
      const falseHasText = falseDescription !== "";
      return {
        ...common,
        kind: "boolean",
        ...(isBlankText(trueLabel) && isBlankText(falseLabel)
          ? {}
          : { labels: { true: trueLabel, false: falseLabel } }),
        ...(trueHasText || falseHasText
          ? {
              descriptions: {
                ...(trueHasText ? { true: trueDescription } : {}),
                ...(falseHasText ? { false: falseDescription } : {}),
              },
            }
          : {}),
        ...(draft.scored
          ? {
              scores: {
                true: parse(at, draft.key, draft.trueScore, "true-score"),
                false: parse(at, draft.key, draft.falseScore, "false-score"),
              },
            }
          : {}),
      };
    }

    const valueCounts = countBy(
      draft.options.map((o) => textOf(o.value)).filter((v) => !isBlankText(v)),
    );
    const unlockedValueCounts = countBy(
      draft.options.filter((o) => o.valueLocked !== true).map((o) => textOf(o.value)),
    );
    return {
      ...common,
      // Not the literal: an untyped caller's unknown kind reaches the scorer, which rejects it.
      kind: draft.kind,
      options: draft.options.map((o, index) => {
        const optionValue = textOf(o.value);
        if (
          (valueCounts.get(optionValue) ?? 0) > 1 &&
          (o.valueLocked !== true || (unlockedValueCounts.get(optionValue) ?? 0) === 0)
        ) {
          duplicates.push({
            code: "duplicate-option-value",
            criterionKey: draft.key,
            field: "option-value",
            itemKey: o.key,
            message: `Criterion "${id}": option value "${optionValue}" appears more than once.`,
            at,
            pos: index,
          });
        }
        return {
          value: optionValue,
          label: textOf(o.label),
          ...(textOf(o.description) === "" ? {} : { description: textOf(o.description) }),
          ...(draft.scored
            ? { score: parse(at, draft.key, o.score, "option-score", { key: o.key, index }) }
            : {}),
        };
      }),
    };
  });

  const rubric: Rubric = {
    id: source.id,
    ...(source.label === "" ? {} : { label: source.label }),
    criteria,
  };

  const mapped: Located[] = [];
  const validation = validateRubric(rubric);
  if (!validation.valid) {
    for (const issue of validation.issues) {
      const mappedIssue = mapIssue(issue, drafts);
      if (mappedIssue === null) continue;
      if (
        issue.criterionIndex !== undefined &&
        issue.field !== undefined &&
        failed.has(failedKey(issue.criterionIndex, issue.field, issue.index ?? null))
      ) {
        continue;
      }
      // Duplicates are marked from the draft's own counts, which know about locks.
      if (
        issue.code === "duplicate-criterion-id" ||
        issue.code === "duplicate-option-value"
      ) {
        continue;
      }
      mapped.push(mappedIssue);
    }
  }

  const all = [...notNumbers, ...mapped, ...duplicates]
    .map((issue, order) => ({ issue, order }))
    .sort((a, b) => a.issue.at - b.issue.at || a.issue.pos - b.issue.pos || a.order - b.order)
    .map(({ issue }): RubricBuilderIssue => ({
      code: issue.code,
      criterionKey: issue.criterionKey,
      field: issue.field,
      itemKey: issue.itemKey,
      message: issue.message,
    }));
  return { rubric, issues: all };
}

function mapIssue(
  issue: RubricIssue,
  drafts: readonly CriterionDraft[],
): Located | null {
  if (issue.criterionIndex === undefined) {
    return {
      code: issue.code,
      criterionKey: null,
      field: issue.code === "empty-rubric-id" ? "rubric-id" : null,
      itemKey: null,
      message: issue.message,
      at: -1,
      pos: -1,
    };
  }
  const draft = drafts[issue.criterionIndex];
  if (draft === undefined) return null;
  let itemKey: string | null = null;
  if (issue.index !== undefined) {
    if (draft.kind === "numeric") itemKey = draft.anchors[issue.index]?.key ?? null;
    else if (draft.kind === "categorical") itemKey = draft.options[issue.index]?.key ?? null;
  }
  return {
    code: issue.code,
    criterionKey: draft.key,
    field: issue.field ?? null,
    itemKey,
    message: issue.message,
    at: issue.criterionIndex,
    pos: issue.index ?? -1,
  };
}

export function getRubricBuilderCompletion(value: RubricBuilderValue): RubricBuilderCompletion {
  const { issues } = buildRubric(value);
  return issues.length === 0 ? { status: "complete" } : { status: "invalid", issues };
}

export function getRubricBuilderDecision(value: RubricBuilderValue): Rubric | null {
  const { rubric, issues } = buildRubric(value);
  return issues.length === 0 ? rubric : null;
}

// ── Weight shares ───────────────────────────────────────────────────
/** Per criterion key, the weight's share of the total over the numeric criteria and the scored boolean or
 *  categorical ones, whatever their weight, or null when the criterion isn't counted, its weight doesn't parse,
 *  or the total is 0. */
export function getWeightShares(value: RubricBuilderValue): ReadonlyMap<string, number | null> {
  const criteria = sanitizeValue(value).criteria;
  const weights = new Map<string, number>();
  for (const c of criteria) {
    const counted = c.kind === "numeric" || c.scored === true;
    if (!counted) continue;
    const w = parseDraftNumber(c.weight);
    if (w !== null && w >= 0) weights.set(c.key, w);
  }
  let largest = 0;
  for (const w of weights.values()) if (w > largest) largest = w;
  let sum = 0;
  if (largest > 0) for (const w of weights.values()) sum += w / largest;
  const shares = new Map<string, number | null>();
  for (const c of criteria) {
    const w = weights.get(c.key);
    shares.set(c.key, w === undefined || largest === 0 ? null : w / largest / sum);
  }
  return shares;
}

// ── Revision comparison ─────────────────────────────────────────────
export type RubricRevisionScope = "criterion-score" | "aggregate" | "presentation";

export type RubricRevisionChangeCode =
  // scope "criterion-score"
  | "criterion-removed"
  | "kind-changed"
  | "range-changed"
  | "direction-changed"
  | "mapping-added"
  | "mapping-removed"
  | "score-changed"
  | "option-removed"
  | "not-applicable-removed"
  // scope "aggregate"
  | "weight-changed"
  | "scored-criterion-added"
  // scope "presentation"
  | "criterion-added"
  | "option-added"
  | "not-applicable-added"
  | "required-changed"
  | "step-changed"
  | "anchors-changed"
  | "wording-changed"
  | "criteria-reordered"
  | "options-reordered"
  | "rubric-label-changed"
  | "rubric-id-changed";

export interface RubricRevisionChange {
  code: RubricRevisionChangeCode;
  /** Absent for rubric-level changes and for criteria-reordered. */
  criterionId?: string | undefined;
  /** The categorical option's value, or "true" / "false" for a boolean criterion's side. */
  optionValue?: string | undefined;
  scope: RubricRevisionScope;
  message: string;
}

export type RubricRevisionComparison =
  | { status: "invalid"; side: "previous" | "next"; issues: readonly RubricIssue[] }
  | {
      status: "compared";
      comparable: boolean;
      /** Scope criterion-score or aggregate. */
      breakingChanges: readonly RubricRevisionChange[];
      /** Scope presentation. */
      nonBreakingChanges: readonly RubricRevisionChange[];
    };

const REVISION_SCOPES: Readonly<Record<RubricRevisionChangeCode, RubricRevisionScope>> = {
  "criterion-removed": "criterion-score",
  "kind-changed": "criterion-score",
  "range-changed": "criterion-score",
  "direction-changed": "criterion-score",
  "mapping-added": "criterion-score",
  "mapping-removed": "criterion-score",
  "score-changed": "criterion-score",
  "option-removed": "criterion-score",
  "not-applicable-removed": "criterion-score",
  "weight-changed": "aggregate",
  "scored-criterion-added": "aggregate",
  "criterion-added": "presentation",
  "option-added": "presentation",
  "not-applicable-added": "presentation",
  "required-changed": "presentation",
  "step-changed": "presentation",
  "anchors-changed": "presentation",
  "wording-changed": "presentation",
  "criteria-reordered": "presentation",
  "options-reordered": "presentation",
  "rubric-label-changed": "presentation",
  "rubric-id-changed": "presentation",
};

const KIND_NAMES: Readonly<Record<RubricCriterion["kind"], string>> = {
  numeric: "Number scale",
  boolean: "Yes / No",
  categorical: "Choice",
};

function change(
  code: RubricRevisionChangeCode,
  message: string,
  criterionId?: string,
  optionValue?: string,
): RubricRevisionChange {
  return {
    code,
    ...(criterionId === undefined ? {} : { criterionId }),
    ...(optionValue === undefined ? {} : { optionValue }),
    scope: REVISION_SCOPES[code],
    message,
  };
}

function effectiveWeight(c: RubricCriterion): number {
  return c.weight ?? DEFAULT_WEIGHT;
}

function isMapped(c: RubricCriterion): boolean {
  if (c.kind === "numeric") return true;
  // A null mapping, from an untyped caller, is no mapping.
  if (c.kind === "boolean") return (c.scores ?? undefined) !== undefined;
  return c.options.length > 0 && c.options.every((o) => o.score !== undefined);
}

/** Whether the criterion can join the aggregate: weight above 0, and a number or a mapping. */
function canJoinAggregate(c: RubricCriterion): boolean {
  return effectiveWeight(c) > 0 && isMapped(c);
}

function sameSequence(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

/** Whether the values present in both lists come in the same order in each. */
function sameCommonOrder(previous: readonly string[], next: readonly string[]): boolean {
  const inNext = new Set(next);
  const inPrevious = new Set(previous);
  return sameSequence(
    previous.filter((v) => inNext.has(v)),
    next.filter((v) => inPrevious.has(v)),
  );
}

function sideLabel(c: RubricCriterion, side: "true" | "false"): string {
  if (c.kind !== "boolean") return "";
  return (side === "true" ? c.labels?.true : c.labels?.false) ?? (side === "true" ? "Yes" : "No");
}

function sideDescription(c: RubricCriterion, side: "true" | "false"): string {
  if (c.kind !== "boolean") return "";
  return (side === "true" ? c.descriptions?.true : c.descriptions?.false) ?? "";
}

function compareCriterion(p: RubricCriterion, n: RubricCriterion): RubricRevisionChange[] {
  const out: RubricRevisionChange[] = [];
  const label = n.label;
  const add = (code: RubricRevisionChangeCode, message: string, optionValue?: string) =>
    out.push(change(code, message, n.id, optionValue));

  if (p.kind !== n.kind) {
    add(
      "kind-changed",
      `${label}'s type changed from ${KIND_NAMES[p.kind]} to ${KIND_NAMES[n.kind]}.`,
    );
  }

  // Kind-specific checks that make an answer invalid or change its score.
  if (p.kind === "numeric" && n.kind === "numeric") {
    if (p.min !== n.min || p.max !== n.max) {
      const negative = [p.min, p.max, n.min, n.max].some((b) => b < 0);
      add(
        "range-changed",
        negative
          ? `${label}'s range changed from ${p.min} to ${p.max}, and is now ${n.min} to ${n.max}.`
          : `${label}'s range changed from ${p.min}-${p.max} to ${n.min}-${n.max}.`,
      );
    }
    if (p.direction !== n.direction) {
      add(
        "direction-changed",
        `${label}'s direction changed: ${n.direction === "higher-is-better" ? "higher" : "lower"} is now better.`,
      );
    }
  } else if (p.kind === "boolean" && n.kind === "boolean") {
    const before = p.scores ?? undefined;
    const after = n.scores ?? undefined;
    if (before === undefined && after !== undefined) {
      add("mapping-added", `${label} now counts toward the score.`);
    } else if (before !== undefined && after === undefined) {
      add("mapping-removed", `${label} no longer counts toward the score.`);
    } else if (before !== undefined && after !== undefined) {
      for (const side of ["true", "false"] as const) {
        if (before[side] !== after[side]) {
          add(
            "score-changed",
            `${label}'s score for ${sideLabel(n, side)} changed from ${before[side]} to ${after[side]}.`,
            side,
          );
        }
      }
    }
  } else if (p.kind === "categorical" && n.kind === "categorical") {
    const nextOptions = new Map(n.options.map((o) => [o.value, o]));
    const wasMapped = isMapped(p);
    const nowMapped = isMapped(n);
    if (!wasMapped && nowMapped) {
      add("mapping-added", `${label} now counts toward the score.`);
    } else if (wasMapped && !nowMapped) {
      add("mapping-removed", `${label} no longer counts toward the score.`);
    } else if (wasMapped && nowMapped) {
      for (const option of p.options) {
        const after = nextOptions.get(option.value);
        if (after !== undefined && after.score !== option.score) {
          add(
            "score-changed",
            `${label}'s score for ${after.label} changed from ${option.score} to ${after.score}.`,
            option.value,
          );
        }
      }
    }
    for (const option of p.options) {
      if (!nextOptions.has(option.value)) {
        add("option-removed", `${label}'s option ${option.label} was removed.`, option.value);
      }
    }
  }

  const wasNotApplicable = p.allowNotApplicable ?? false;
  const nowNotApplicable = n.allowNotApplicable ?? false;
  if (wasNotApplicable && !nowNotApplicable) {
    add("not-applicable-removed", `${label} no longer allows not applicable.`);
  }
  if (effectiveWeight(p) !== effectiveWeight(n)) {
    add(
      "weight-changed",
      `${label}'s weight changed from ${effectiveWeight(p)} to ${effectiveWeight(n)}.`,
    );
  }

  if (p.kind === "categorical" && n.kind === "categorical") {
    const previousOptions = new Set(p.options.map((o) => o.value));
    for (const option of n.options) {
      if (!previousOptions.has(option.value)) {
        add("option-added", `${label} has a new option, ${option.label}.`, option.value);
      }
    }
  }
  if (!wasNotApplicable && nowNotApplicable) {
    add("not-applicable-added", `${label} now allows not applicable.`);
  }
  if ((p.required ?? true) !== (n.required ?? true)) {
    add("required-changed", `${label} is now ${(n.required ?? true) ? "required" : "optional"}.`);
  }
  if (p.kind === "numeric" && n.kind === "numeric") {
    const before = p.step ?? 1;
    const after = n.step ?? 1;
    if (before !== after) add("step-changed", `${label}'s step changed from ${before} to ${after}.`);
    const a = p.anchors ?? [];
    const b = n.anchors ?? [];
    const anchorsDiffer =
      a.length !== b.length ||
      a.some((anchor, i) => {
        const other = b[i];
        return (
          other === undefined ||
          anchor.value !== other.value ||
          anchor.label !== other.label ||
          (anchor.description ?? "") !== (other.description ?? "")
        );
      });
    if (anchorsDiffer) add("anchors-changed", `${label}'s anchors changed.`);
  }

  let wording = p.label !== n.label || (p.description ?? "") !== (n.description ?? "");
  if (p.kind === "boolean" && n.kind === "boolean") {
    wording =
      wording ||
      (["true", "false"] as const).some(
        (side) =>
          sideLabel(p, side) !== sideLabel(n, side) ||
          sideDescription(p, side) !== sideDescription(n, side),
      );
  }
  if (wording) add("wording-changed", `${label}'s wording changed.`);
  if (p.kind === "categorical" && n.kind === "categorical") {
    const nextOptions = new Map(n.options.map((o) => [o.value, o]));
    for (const option of p.options) {
      const after = nextOptions.get(option.value);
      if (
        after !== undefined &&
        (after.label !== option.label || (after.description ?? "") !== (option.description ?? ""))
      ) {
        add(
          "wording-changed",
          `The wording of ${label}'s option ${after.label} changed.`,
          option.value,
        );
      }
    }
    if (!sameCommonOrder(p.options.map((o) => o.value), n.options.map((o) => o.value))) {
      add("options-reordered", `${label}'s options are in a new order.`);
    }
  }
  return out;
}

/**
 * Compares a revised rubric with the published one, using the scorer's own rules to say which changes
 * affect saved scores. Pure: reads only the two rubrics.
 */
export function compareRubricRevisions(previous: Rubric, next: Rubric): RubricRevisionComparison {
  const before = validateRubric(previous);
  if (!before.valid) return { status: "invalid", side: "previous", issues: before.issues };
  const after = validateRubric(next);
  if (!after.valid) return { status: "invalid", side: "next", issues: after.issues };

  const changes: RubricRevisionChange[] = [];
  if (previous.id !== next.id) {
    changes.push(
      change("rubric-id-changed", `The rubric id changed from ${previous.id} to ${next.id}.`),
    );
  }
  if ((previous.label ?? "") !== (next.label ?? "")) {
    changes.push(change("rubric-label-changed", "The rubric's name changed."));
  }

  const nextById = new Map(next.criteria.map((c) => [c.id, c]));
  const previousById = new Map(previous.criteria.map((c) => [c.id, c]));
  for (const was of previous.criteria) {
    const now = nextById.get(was.id);
    if (now === undefined) {
      changes.push(change("criterion-removed", `${was.label} was removed.`, was.id));
    } else {
      changes.push(...compareCriterion(was, now));
    }
  }
  for (const now of next.criteria) {
    if (previousById.has(now.id)) continue;
    changes.push(
      canJoinAggregate(now)
        ? change(
            "scored-criterion-added",
            `${now.label} was added, and it counts toward the score.`,
            now.id,
          )
        : change(
            "criterion-added",
            `${now.label} was added. It doesn't count toward the score.`,
            now.id,
          ),
    );
  }
  if (
    !sameCommonOrder(
      previous.criteria.map((c) => c.id),
      next.criteria.map((c) => c.id),
    )
  ) {
    changes.push(change("criteria-reordered", "The criteria are in a new order."));
  }

  const breakingChanges = changes.filter((c) => c.scope !== "presentation");
  const nonBreakingChanges = changes.filter((c) => c.scope === "presentation");
  return {
    status: "compared",
    comparable: breakingChanges.length === 0,
    breakingChanges,
    nonBreakingChanges,
  };
}
