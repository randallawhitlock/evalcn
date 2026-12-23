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

export function createDraftKey(): string {
  const uuid = globalThis.crypto?.randomUUID?.();
  if (typeof uuid === "string" && uuid !== "") return uuid;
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
      return {
        ...base,
        kind: "boolean",
        trueLabel: textOf(c.labels?.true),
        falseLabel: textOf(c.labels?.false),
        trueDescription: textOf(c.descriptions?.true),
        falseDescription: textOf(c.descriptions?.false),
        scored: c.scores !== undefined,
        trueScore: c.scores === undefined ? "1" : String(c.scores.true),
        falseScore: c.scores === undefined ? "0" : String(c.scores.false),
      };
    }
    const valueCounts = countBy(c.options.map((o) => o.value));
    return {
      ...base,
      kind: "categorical",
      scored: c.options.length > 0 && c.options.every((o) => o.score !== undefined),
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
  return value.criteria.some((c) => c.key === criterionKey && c.idLocked === true);
}

/** The option's valueLocked flag. */
export function isOptionValueLocked(criterion: CriterionDraft, optionKey: string): boolean {
  return (
    criterion.kind === "categorical" &&
    criterion.options.some((o) => o.key === optionKey && o.valueLocked === true)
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

  const drafts = value.criteria;
  const idCounts = countBy(
    drafts.map((c) => textOf(c.id)).filter((id) => !isBlankText(id)),
  );

  const criteria = drafts.map((draft, at): RubricCriterion => {
    const id = textOf(draft.id);
    const common = {
      id,
      label: textOf(draft.label),
      ...(textOf(draft.description).trim() === ""
        ? {}
        : { description: textOf(draft.description) }),
      weight: parse(at, draft.key, draft.weight, "weight"),
      required: draft.required,
      allowNotApplicable: draft.allowNotApplicable,
    };
    if (!isBlankText(id) && (idCounts.get(id) ?? 0) > 1 && draft.idLocked !== true) {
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
        ...(isBlankText(a.description) ? {} : { description: textOf(a.description) }),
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
      const trueHasText = !isBlankText(trueDescription);
      const falseHasText = !isBlankText(falseDescription);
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
      draft.options.map((o) => textOf(o.value)).filter((v) => v !== ""),
    );
    return {
      ...common,
      kind: "categorical",
      options: draft.options.map((o, index) => {
        const optionValue = textOf(o.value);
        if ((valueCounts.get(optionValue) ?? 0) > 1 && o.valueLocked !== true) {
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
          ...(isBlankText(o.description) ? {} : { description: textOf(o.description) }),
          ...(draft.scored
            ? { score: parse(at, draft.key, o.score, "option-score", { key: o.key, index }) }
            : {}),
        };
      }),
    };
  });

  const rubric: Rubric = {
    id: textOf(value.id),
    ...(isBlankText(value.label) ? {} : { label: textOf(value.label) }),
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
  const weights = new Map<string, number>();
  for (const c of value.criteria) {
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
  for (const c of value.criteria) {
    const w = weights.get(c.key);
    shares.set(c.key, w === undefined || largest === 0 ? null : w / largest / sum);
  }
  return shares;
}
