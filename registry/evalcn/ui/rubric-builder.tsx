"use client";

/**
 * Rubric Builder, from evalcn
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
 *
 * Keep this notice below "use client": the shadcn CLI drops comments above it.
 */


import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from "react";

import { cn } from "@/lib/utils";

import {
  compareRubricRevisions,
  getRubricBuilderCompletion,
  getRubricBuilderDecision,
  getWeightShares,
  isIdLocked,
  isOptionValueLocked,
  newAnchorDraft,
  newCriterionDraft,
  newOptionDraft,
  parseDraftNumber,
  slugFromLabel,
  type CriterionDraft,
  type RubricBuilderIssue,
  type RubricBuilderValue,
  type RubricRevisionComparison,
} from "./rubric-builder-state";
import { RubricScorerResult } from "./rubric-scorer";
import {
  scoreRubric,
  type CriterionAnswer,
  type CriterionValue,
  type Rubric,
  type RubricScorerValue,
} from "./rubric-scorer-scoring";

export * from "./rubric-builder-state";
// The scorer types the builder's public types are built from, so one import is enough.
export type {
  AnswerIssue,
  AnswerIssueCode,
  BooleanCriterion,
  CategoricalCriterion,
  CategoricalOption,
  CriterionAnswer,
  CriterionValue,
  NumericAnchor,
  NumericCriterion,
  Rubric,
  RubricCriterion,
  RubricIssue,
  RubricIssueCode,
  RubricIssueField,
} from "./rubric-scorer-scoring";

export interface RubricTestSample {
  id: string;
  label: string;
  content: string;
}

export interface RubricTestResult {
  criteria: readonly {
    criterionId: string;
    answer: CriterionAnswer;
    rationale?: string | undefined;
  }[];
}

interface RubricBuilderBaseProps {
  value: RubricBuilderValue;
  onValueChange: (value: RubricBuilderValue) => void;
  /** Heading. Default "Rubric". */
  label?: string | undefined;
  /** The version saved scores were made against. */
  publishedRubric?: Rubric | undefined;
  disabled?: boolean | undefined;
  className?: string | undefined;
}

type RubricBuilderTestProps =
  | {
      onTest: (
        rubric: Rubric,
        sample: RubricTestSample,
      ) => Promise<RubricTestResult>;
      testSamples: readonly RubricTestSample[];
    }
  | { onTest?: undefined; testSamples?: undefined };

export type RubricBuilderFormProps = RubricBuilderBaseProps &
  RubricBuilderTestProps & {
    mode?: "form" | undefined;
    /** revision is compareRubricRevisions(publishedRubric, rubric), or null without a publishedRubric. */
    onSubmit: (
      rubric: Rubric,
      revision: RubricRevisionComparison | null,
    ) => void | Promise<void>;
    /**
     * Called with the rejection when onSubmit throws or rejects. The component
     * settles its own submit state before calling it, so onError cannot block
     * recovery. If onError throws, the exception is reported with
     * `globalThis.reportError`, or `console.error` where that is unavailable.
     */
    onError?: ((error: unknown) => void) | undefined;
    submitting?: boolean | undefined;
    showValidation?: undefined;
  };

export type RubricBuilderEmbeddedProps = RubricBuilderBaseProps &
  RubricBuilderTestProps & {
    mode: "embedded";
    showValidation?: boolean | undefined;
    onSubmit?: undefined;
    onError?: undefined;
    submitting?: undefined;
  };

export type RubricBuilderProps =
  RubricBuilderFormProps | RubricBuilderEmbeddedProps;

type CriterionKind = CriterionDraft["kind"];

const KINDS: readonly { kind: CriterionKind; name: string }[] = [
  { kind: "numeric", name: "Number scale" },
  { kind: "boolean", name: "Yes / No" },
  { kind: "categorical", name: "Choice" },
];

const DIRECTIONS = [
  { direction: "higher-is-better", name: "Higher" },
  { direction: "lower-is-better", name: "Lower" },
] as const;

// ── Styles ──────────────────────────────────────────────────────────
const focusRing =
  "focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card";

const controlClass = cn(
  "min-h-11 w-full min-w-0 rounded-md border border-input bg-background px-3 py-2 text-sm aria-invalid:border-destructive disabled:cursor-not-allowed disabled:opacity-50",
  focusRing,
);

const addButtonClass = cn(
  "min-h-11 rounded-md border border-input bg-background px-3 py-2 text-sm font-medium hover:bg-accent hover:text-accent-foreground disabled:cursor-not-allowed disabled:opacity-50",
  focusRing,
);

/** Move and remove: there are many of them, so they stay quiet until hovered or focused. */
const quietButtonClass = cn(
  "min-h-11 rounded-md px-2 py-2 text-sm whitespace-nowrap text-muted-foreground hover:bg-accent hover:text-accent-foreground disabled:cursor-not-allowed disabled:opacity-50",
  focusRing,
);

/** Two sizes of column, so criteria line up with each other. One column in a narrow container. */
const fieldGridClass =
  "grid grid-cols-1 items-start gap-x-4 gap-y-3 @min-[40rem]:grid-cols-6";
const narrowCell = "@min-[40rem]:col-span-2";
const wideCell = "@min-[40rem]:col-span-4";
const halfCell = "@min-[40rem]:col-span-3";

// ── Small helpers ───────────────────────────────────────────────────
function notifyError(
  onError: ((error: unknown) => void) | undefined,
  error: unknown,
) {
  if (!onError) return;

  try {
    onError(error);
  } catch (callbackError) {
    if (typeof globalThis.reportError === "function") {
      globalThis.reportError(callbackError);
    } else {
      console.error(callbackError);
    }
  }
}

function isBlank(text: unknown): boolean {
  return typeof text !== "string" || text.trim() === "";
}

function labelOr(label: string, fallback: string): string {
  return isBlank(label) ? fallback : label;
}

function countOf(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** The list with one entry moved by one place. The entries keep their references. */
function moveEntry<T>(list: readonly T[], from: number, to: number): T[] {
  const next = list.slice();
  const moved = next.splice(from, 1);
  next.splice(to, 0, ...moved);
  return next;
}

function replaceByKey<T extends { key: string }>(
  list: readonly T[],
  entry: T,
): T[] {
  return list.map((current) => (current.key === entry.key ? entry : current));
}

/** The anchors or options of a criterion. A Yes / No criterion has none. */
function itemsOf(
  criterion: CriterionDraft,
): readonly { key: string; label: string }[] {
  if (criterion.kind === "numeric") return criterion.anchors;
  if (criterion.kind === "categorical") return criterion.options;
  return [];
}

function isBlankItem(
  item:
    | Extract<CriterionDraft, { kind: "numeric" }>["anchors"][number]
    | Extract<CriterionDraft, { kind: "categorical" }>["options"][number],
): boolean {
  return (
    isBlank(item.value) &&
    isBlank(item.label) &&
    isBlank(item.description) &&
    (!("score" in item) || isBlank(item.score))
  );
}

/** Whether removing the criterion, or changing its type, would lose nothing. */
function isBlankCriterion(criterion: CriterionDraft): boolean {
  if (
    !isBlank(criterion.id) ||
    !isBlank(criterion.label) ||
    !isBlank(criterion.description)
  ) {
    return false;
  }
  const fresh = newCriterionDraft(criterion.kind);
  if (criterion.kind === "numeric" && fresh.kind === "numeric") {
    return (
      criterion.min === fresh.min &&
      criterion.max === fresh.max &&
      criterion.step === fresh.step &&
      criterion.direction === fresh.direction &&
      criterion.anchors.length === 0
    );
  }
  if (criterion.kind === "boolean" && fresh.kind === "boolean") {
    return (
      criterion.scored === fresh.scored &&
      criterion.trueLabel === fresh.trueLabel &&
      criterion.falseLabel === fresh.falseLabel &&
      criterion.trueDescription === fresh.trueDescription &&
      criterion.falseDescription === fresh.falseDescription &&
      criterion.trueScore === fresh.trueScore &&
      criterion.falseScore === fresh.falseScore
    );
  }
  if (criterion.kind === "categorical" && fresh.kind === "categorical") {
    return (
      criterion.scored === fresh.scored &&
      criterion.options.length === fresh.options.length &&
      criterion.options.every(isBlankItem)
    );
  }
  return false;
}

/**
 * Whether removing the criterion would lose nothing: it is blank, and its
 * weight, Required and Allow not applicable are what a new criterion starts with.
 */
function isUntouchedCriterion(criterion: CriterionDraft): boolean {
  const fresh = newCriterionDraft(criterion.kind);
  return (
    isBlankCriterion(criterion) &&
    criterion.weight === fresh.weight &&
    criterion.required === fresh.required &&
    criterion.allowNotApplicable === fresh.allowNotApplicable
  );
}

/** An anchor or option in a sentence: its label, or its position. */
function itemName(criterion: CriterionDraft, index: number): string {
  const noun = criterion.kind === "numeric" ? "anchor" : "option";
  return labelOr(itemsOf(criterion)[index]?.label ?? "", `${noun} ${index + 1}`);
}

/** The criterion with its anchors or options rearranged or filtered. */
function withItems(
  criterion: CriterionDraft,
  arrange: <T extends { key: string }>(items: readonly T[]) => readonly T[],
): CriterionDraft {
  if (criterion.kind === "numeric") {
    return { ...criterion, anchors: arrange(criterion.anchors) };
  }
  if (criterion.kind === "categorical") {
    return { ...criterion, options: arrange(criterion.options) };
  }
  return criterion;
}

/** The criterion as another kind: the common fields stay, the rest starts fresh. */
function withKind(criterion: CriterionDraft, kind: CriterionKind): CriterionDraft {
  return {
    ...newCriterionDraft(kind),
    key: criterion.key,
    origin: criterion.origin,
    id: criterion.id,
    label: criterion.label,
    description: criterion.description,
    weight: criterion.weight,
    required: criterion.required,
    allowNotApplicable: criterion.allowNotApplicable,
    idLocked: criterion.idLocked,
  };
}

/** As long as slugFromLabel lets an id be. */
const MAX_SLUG_LENGTH = 64;

/**
 * The criterion with a blank, unlocked id filled from its label, or the same
 * object. An id another criterion has gets a number: "tone-2", "tone-3".
 */
function withIdFromLabel(
  criterion: CriterionDraft,
  criteria: readonly CriterionDraft[],
): CriterionDraft {
  if (criterion.idLocked || !isBlank(criterion.id)) return criterion;
  const slug = slugFromLabel(criterion.label);
  if (slug === "") return criterion;

  const taken = new Set(
    criteria.filter((c) => c.key !== criterion.key).map((c) => c.id),
  );
  let id = slug;
  for (let n = 2; taken.has(id); n += 1) {
    const ending = `-${n}`;
    const start = slug
      .slice(0, MAX_SLUG_LENGTH - ending.length)
      .replace(/-+$/, "");
    id = `${start}${ending}`;
  }
  return { ...criterion, id };
}

/** Whether the criterion's weight is part of the total, as getWeightShares counts it. */
function isCounted(criterion: CriterionDraft): boolean {
  return criterion.kind === "numeric" || criterion.scored;
}

function describeShare(
  criterion: CriterionDraft,
  share: number | null | undefined,
): string {
  if (!isCounted(criterion)) return "Doesn't count toward the score";
  if (share === null || share === undefined) return "No share yet";
  return `${Number((share * 100).toFixed(1))}% of the total`;
}

/** DOM ids go by position: a draft's keys may hold characters an id reference can't. */
const criterionDomId = (base: string, index: number) => `${base}-c${index}`;
const itemDomId = (criterionId: string, index: number) =>
  `${criterionId}-i${index}`;

/** The first that can take focus: enabled, and not in a closed criterion. */
function firstEnabled(
  doc: Document,
  ids: readonly string[],
): HTMLElement | null {
  for (const id of ids) {
    const element = doc.getElementById(id);
    if (element && !element.matches(":disabled, [hidden] *")) return element;
  }
  return null;
}

// ── Fields ──────────────────────────────────────────────────────────
function describedBy(
  id: string,
  hint: string | undefined,
  issues: readonly RubricBuilderIssue[],
  extra?: string,
): string | undefined {
  const ids = [
    ...(extra === undefined ? [] : [extra]),
    ...(hint === undefined ? [] : [`${id}-hint`]),
    ...(issues.length === 0 ? [] : [`${id}-issues`]),
  ];
  return ids.length === 0 ? undefined : ids.join(" ");
}

function FieldNotes({
  id,
  hint,
  issues,
}: {
  id: string;
  hint?: string | undefined;
  issues: readonly RubricBuilderIssue[];
}) {
  return (
    <>
      {hint !== undefined && (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      {issues.length > 0 && (
        <div
          id={`${id}-issues`}
          className="space-y-1 text-sm text-destructive [overflow-wrap:anywhere]"
        >
          {issues.map((issue, index) => (
            <p key={index}>{issue.message}</p>
          ))}
        </div>
      )}
    </>
  );
}

interface TextFieldProps {
  id: string;
  /** The visible label. */
  text: string;
  /** Names the criterion, anchor or option, such as ", criterion 2". */
  suffix?: string | undefined;
  value: string;
  onChange: (text: string) => void;
  onBlur?: ((event: FocusEvent<HTMLElement>) => void) | undefined;
  onFocus?: ((event: FocusEvent<HTMLInputElement>) => void) | undefined;
  onClick?: ((event: MouseEvent<HTMLInputElement>) => void) | undefined;
  hint?: string | undefined;
  /** The id of a note elsewhere that describes this field too. */
  describedById?: string | undefined;
  issues?: readonly RubricBuilderIssue[] | undefined;
  readOnly?: boolean | undefined;
  /** Ids and numbers: no spell checking. */
  code?: boolean | undefined;
  multiline?: boolean | undefined;
  disabled?: boolean | undefined;
  className?: string | undefined;
}

/**
 * Always type="text", numbers included and with no inputMode: the browser
 * never rewrites what was typed, and every keyboard can type "-", "." and "e".
 *
 * The full name is an aria-label that starts with the visible text. A visually
 * hidden suffix inside the label would be read as "Weight , criterion 2",
 * because browsers put a space before out-of-flow text.
 */
function TextField({
  id,
  text,
  suffix = "",
  value,
  onChange,
  onBlur,
  onFocus,
  onClick,
  hint,
  describedById,
  issues = [],
  readOnly = false,
  code = false,
  multiline = false,
  disabled,
  className,
}: TextFieldProps) {
  const shared = {
    id,
    value: typeof value === "string" ? value : "",
    onBlur,
    readOnly,
    disabled,
    autoComplete: "off",
    spellCheck: code ? false : undefined,
    "aria-label": suffix === "" ? undefined : `${text}${suffix}`,
    "aria-invalid": issues.length > 0 ? true : undefined,
    "aria-describedby": describedBy(id, hint, issues, describedById),
    className: cn(controlClass, readOnly && "bg-muted"),
  };

  return (
    <div className={cn("min-w-0 space-y-1", className)}>
      <label htmlFor={id} className="block text-sm font-medium">
        {text}
      </label>
      {multiline ? (
        <textarea
          {...shared}
          rows={2}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <input
          {...shared}
          type="text"
          onFocus={onFocus}
          onClick={onClick}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
      <FieldNotes id={id} hint={hint} issues={issues} />
    </div>
  );
}

function KindSelect({
  id,
  text,
  suffix = "",
  value,
  onChange,
  issues = [],
  disabled,
  className,
}: {
  id: string;
  text: string;
  suffix?: string | undefined;
  value: CriterionKind;
  onChange: (kind: CriterionKind) => void;
  issues?: readonly RubricBuilderIssue[] | undefined;
  disabled?: boolean | undefined;
  className?: string | undefined;
}) {
  return (
    <div className={cn("min-w-0 space-y-1", className)}>
      <label htmlFor={id} className="block text-sm font-medium">
        {text}
      </label>
      <select
        id={id}
        value={value}
        disabled={disabled}
        aria-label={suffix === "" ? undefined : `${text}${suffix}`}
        aria-invalid={issues.length > 0 ? true : undefined}
        aria-describedby={describedBy(id, undefined, issues)}
        onChange={(event) => {
          const picked = KINDS.find(({ kind }) => kind === event.target.value);
          if (picked) onChange(picked.kind);
        }}
        className={controlClass}
      >
        {KINDS.map(({ kind, name }) => (
          <option key={kind} value={kind}>
            {name}
          </option>
        ))}
      </select>
      <FieldNotes id={id} issues={issues} />
    </div>
  );
}

function CheckboxField({
  text,
  suffix,
  checked,
  onChange,
}: {
  text: string;
  suffix: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50">
      <input
        type="checkbox"
        checked={checked}
        aria-label={`${text}${suffix}`}
        onChange={(event) => onChange(event.target.checked)}
        className={cn("size-4 shrink-0 rounded-sm accent-primary", focusRing)}
      />
      {text}
    </label>
  );
}

function MoveAndRemove({
  id,
  noun,
  which,
  index,
  total,
  onMove,
  onRemove,
}: {
  id: string;
  noun: "criterion" | "anchor" | "option";
  /** Which one it is, such as "criterion 2, Accuracy". Visually hidden. */
  which: string;
  index: number;
  total: number;
  onMove: (step: -1 | 1) => void;
  onRemove: () => void;
}) {
  // "Remove criterion" already says the noun, so the hidden part drops it.
  const rest = which.slice(noun.length + 1);

  return (
    <div className="-mx-2 flex shrink-0">
      <button
        id={`${id}-up`}
        type="button"
        disabled={index === 0}
        onClick={() => onMove(-1)}
        className={quietButtonClass}
      >
        Move up <span className="sr-only">{which}</span>
      </button>
      <button
        id={`${id}-down`}
        type="button"
        disabled={index === total - 1}
        onClick={() => onMove(1)}
        className={quietButtonClass}
      >
        Move down <span className="sr-only">{which}</span>
      </button>
      <button
        id={`${id}-remove`}
        type="button"
        onClick={onRemove}
        className={quietButtonClass}
      >
        {/* The noun is still read out in a narrow container, where it isn't drawn. */}
        Remove <span className="@max-[40rem]:sr-only">{noun}</span>{" "}
        <span className="sr-only">{rest}</span>
      </button>
    </div>
  );
}

// ── Confirmations ───────────────────────────────────────────────────
/** A destructive edit waiting for an answer. The item's key is null for the criterion itself. */
interface PendingEdit {
  criterionKey: string;
  itemKey: string | null;
  action: "remove" | { changeKind: CriterionKind };
}

const KIND_FIELDS: Readonly<Record<CriterionKind, string>> = {
  numeric: "range and anchors",
  boolean: "Yes / No labels and scores",
  categorical: "options",
};

/** What to ask, or null when the edit no longer applies to this criterion. */
function describePendingEdit(
  pending: PendingEdit,
  criterion: CriterionDraft,
  index: number,
): { question: string; detail: string; confirm: string } | null {
  const name = labelOr(criterion.label, `criterion ${index + 1}`);
  const saved = (origin: string, noun: string) =>
    origin === "existing" ? `Saved scores reference this ${noun}.` : "";

  if (pending.action !== "remove") {
    const { changeKind } = pending.action;
    if (changeKind === criterion.kind) return null;
    const kindName = KINDS.find(({ kind }) => kind === changeKind)?.name;
    return {
      question: `Change ${name} to ${kindName}?`,
      detail:
        `Its ${KIND_FIELDS[criterion.kind]} will be removed. ${saved(criterion.origin, "criterion")}`.trim(),
      confirm: "Change type",
    };
  }
  if (pending.itemKey === null) {
    return {
      question: `Remove ${name}?`,
      detail: saved(criterion.origin, "criterion"),
      confirm: "Remove",
    };
  }
  const itemAt = itemsOf(criterion).findIndex((i) => i.key === pending.itemKey);
  if (itemAt === -1) return null;
  const option = criterion.kind === "categorical" ? criterion.options[itemAt] : undefined;
  return {
    question: `Remove ${itemName(criterion, itemAt)}?`,
    detail: option === undefined ? "" : saved(option.origin, "option"),
    confirm: "Remove",
  };
}

/** Not modal: the rest of the builder stays usable while it waits. */
function Confirmation({
  id,
  question,
  detail,
  confirm,
  onKeep,
  onConfirm,
}: {
  id: string;
  question: string;
  detail: string;
  confirm: string;
  onKeep: () => void;
  onConfirm: () => void;
}) {
  return (
    <div
      role="alertdialog"
      aria-labelledby={`${id}-question`}
      aria-describedby={detail === "" ? undefined : `${id}-detail`}
      data-slot="rubric-builder-confirm"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          onKeep();
        }
      }}
      className="space-y-3 rounded-md border-2 border-primary p-4 text-sm [overflow-wrap:anywhere]"
    >
      <p id={`${id}-question`} className="font-semibold">
        {question}
      </p>
      {detail !== "" && <p id={`${id}-detail`}>{detail}</p>}
      <div className="flex flex-wrap gap-2">
        <button
          id={`${id}-keep`}
          type="button"
          onClick={onKeep}
          className={addButtonClass}
        >
          Keep
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className={cn(
            addButtonClass,
            "border-destructive font-semibold text-destructive hover:bg-destructive/10 hover:text-destructive",
          )}
        >
          {confirm}
        </button>
      </div>
    </div>
  );
}

// ── One criterion ───────────────────────────────────────────────────
interface CriterionEditorProps {
  id: string;
  /** The builder's own id, which changes when hydration finds a mismatch. */
  builderId: string;
  criterion: CriterionDraft;
  index: number;
  total: number;
  idLocked: boolean;
  share: number | null | undefined;
  /** This criterion's issues, or none while they aren't shown yet. */
  issues: readonly RubricBuilderIssue[];
  disabled: boolean;
  open: boolean;
  /** Moves focus to the title first, so closing never hides the focused field. */
  onToggle: (title: HTMLElement) => void;
  /** The open confirmation, when it is about this criterion, and where it goes. */
  confirmation: { at: "criterion" | { itemKey: string }; element: ReactNode } | null;
  onChange: (next: CriterionDraft) => void;
  /** The person left the Label field. Returns whether that fills a blank id. */
  onLabelLeft: () => boolean;
  onKindChange: (kind: CriterionKind) => void;
  onMove: (step: -1 | 1) => void;
  onRemove: () => void;
  onAddItem: () => void;
  onMoveItem: (itemKey: string, step: -1 | 1) => void;
  onRemoveItem: (itemKey: string) => void;
}

function CriterionEditor({
  id,
  builderId,
  criterion,
  index,
  total,
  idLocked,
  share,
  issues,
  disabled,
  open,
  onToggle,
  confirmation,
  onChange,
  onLabelLeft,
  onKindChange,
  onMove,
  onRemove,
  onAddItem,
  onMoveItem,
  onRemoveItem,
}: CriterionEditorProps) {
  // Stays with the criterion through a move. React 18 loses the checked radio
  // when two groups swap names, as names by index would.
  const radioName = `${builderId}-direction-${useId()}`;
  const n = index + 1;
  const suffix = `, criterion ${n}`;
  const name = labelOr(criterion.label, "Untitled");
  // Whether focus is going to an id that was just filled. Its text is then
  // selected, so typing an id replaces the filled one, not extends it.
  const selectId = useRef(false);

  // Every field asks for its own issues, by name. What no rendered field asked
  // for is listed at the top of the criterion, so no issue can go missing,
  // including one on a field this version doesn't know.
  const placed = new Set<RubricBuilderIssue>();
  const issuesAt = (field: string, itemKey: string | null = null) => {
    const found = issues.filter(
      (issue) => issue.field === field && issue.itemKey === itemKey,
    );
    found.forEach((issue) => placed.add(issue));
    return found;
  };

  const idIssues = issuesAt("id").map((issue) =>
    issue.code === "empty-criterion-id"
      ? { ...issue, message: "Add an id." }
      : issue,
  );
  const idIsMissing = idIssues.some((i) => i.code === "empty-criterion-id");

  const common = (
    <div className={fieldGridClass}>
      <KindSelect
        id={`${id}-type`}
        text="Type"
        suffix={suffix}
        value={criterion.kind}
        onChange={onKindChange}
        issues={issuesAt("kind")}
        className={narrowCell}
      />
      <TextField
        id={`${id}-label`}
        text="Label"
        suffix={suffix}
        value={criterion.label}
        onChange={(label) => onChange({ ...criterion, label })}
        onBlur={(event) => {
          // Switching tab or window blurs the field but leaves it the active
          // element. The label may be half typed, so its id has to wait.
          const field = event.currentTarget;
          if (field.ownerDocument.activeElement === field) return;
          const filled = onLabelLeft();
          selectId.current = filled && event.relatedTarget?.id === `${id}-id`;
        }}
        issues={issuesAt("label")}
        className={wideCell}
      />
      <TextField
        id={`${id}-id`}
        text="Id"
        suffix={suffix}
        code
        value={criterion.id}
        onChange={(next) => {
          selectId.current = false;
          onChange({ ...criterion, id: next });
        }}
        onFocus={(event) => {
          if (selectId.current) event.currentTarget.select();
        }}
        onClick={(event) => {
          // Pressing the mouse places the caret after focus, so select again.
          if (selectId.current) event.currentTarget.select();
          selectId.current = false;
        }}
        onBlur={() => {
          selectId.current = false;
        }}
        readOnly={idLocked}
        hint={
          idLocked
            ? "Saved scores use this id, so it can't change."
            : idIsMissing
              ? undefined
              : "Leave it blank to fill it from the label."
        }
        issues={idIssues}
        className={narrowCell}
      />
      <TextField
        id={`${id}-description`}
        text="Description (optional)"
        suffix={suffix}
        multiline
        value={criterion.description}
        onChange={(description) => onChange({ ...criterion, description })}
        issues={issuesAt("description")}
        className={wideCell}
      />
      <TextField
        id={`${id}-weight`}
        text="Weight"
        suffix={suffix}
        code
        value={criterion.weight}
        onChange={(weight) => onChange({ ...criterion, weight })}
        hint={describeShare(criterion, share)}
        issues={issuesAt("weight")}
        className={narrowCell}
      />
      <div
        className={cn(
          "flex flex-wrap gap-x-6 @min-[40rem]:pt-6",
          wideCell,
        )}
      >
        <CheckboxField
          text="Required"
          suffix={suffix}
          checked={criterion.required}
          onChange={(required) => onChange({ ...criterion, required })}
        />
        <CheckboxField
          text="Allow not applicable"
          suffix={suffix}
          checked={criterion.allowNotApplicable}
          onChange={(allowNotApplicable) =>
            onChange({ ...criterion, allowNotApplicable })
          }
        />
        {(criterion.kind === "boolean" || criterion.kind === "categorical") && (
          <CheckboxField
            text="Counts toward the score"
            suffix={suffix}
            checked={criterion.scored}
            onChange={(scored) => onChange({ ...criterion, scored })}
          />
        )}
      </div>
    </div>
  );

  const itemRow = (
    noun: "anchor" | "option",
    item: { key: string },
    itemIndex: number,
    fields: ReactNode,
  ) => (
    <li
      key={item.key}
      className="space-y-2 border-t pt-2 first:border-t-0 first:pt-0"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <p className="text-sm font-medium">
          {noun === "anchor" ? "Anchor" : "Option"} {itemIndex + 1}
        </p>
        <MoveAndRemove
          id={itemDomId(id, itemIndex)}
          noun={noun}
          which={`${noun} ${itemIndex + 1} of criterion ${n}`}
          index={itemIndex}
          total={itemsOf(criterion).length}
          onMove={(step) => onMoveItem(item.key, step)}
          onRemove={() => onRemoveItem(item.key)}
        />
      </div>
      {typeof confirmation?.at === "object" &&
        confirmation.at.itemKey === item.key &&
        confirmation.element}
      {fields}
    </li>
  );

  const scoreRange = (
    <p id={`${id}-score-note`} className="text-xs text-muted-foreground">
      Each score is a number from 0 to 1.
    </p>
  );

  const addItem = (noun: "anchor" | "option") => (
    <button
      id={`${id}-add-item`}
      type="button"
      onClick={onAddItem}
      className={addButtonClass}
    >
      Add {noun} <span className="sr-only">to criterion {n}</span>
    </button>
  );

  let details: ReactNode = null;

  if (criterion.kind === "numeric") {
    const directionIssues = issuesAt("direction");
    details = (
      <>
        <div className={fieldGridClass}>
          <TextField
            id={`${id}-min`}
            text="Lowest"
            suffix={suffix}
            code
            value={criterion.min}
            onChange={(min) => onChange({ ...criterion, min })}
            issues={issuesAt("min")}
            className={narrowCell}
          />
          <TextField
            id={`${id}-max`}
            text="Highest"
            suffix={suffix}
            code
            value={criterion.max}
            onChange={(max) => onChange({ ...criterion, max })}
            issues={issuesAt("max")}
            className={narrowCell}
          />
          <TextField
            id={`${id}-step`}
            text="Step (optional)"
            suffix={suffix}
            code
            value={criterion.step}
            onChange={(step) => onChange({ ...criterion, step })}
            issues={issuesAt("step")}
            className={narrowCell}
          />
        </div>

        <div
          id={`${id}-direction`}
          role="radiogroup"
          aria-label={`Better is${suffix}`}
          aria-invalid={directionIssues.length > 0 ? true : undefined}
          aria-describedby={describedBy(
            `${id}-direction`,
            undefined,
            directionIssues,
          )}
          className="space-y-1"
        >
          <div className="flex flex-wrap items-center gap-x-6">
            <span aria-hidden="true" className="text-sm font-medium">
              Better is
            </span>
            {DIRECTIONS.map(({ direction, name: text }) => (
              <label
                key={direction}
                className="flex min-h-11 cursor-pointer items-center gap-2 text-sm has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50"
              >
                <input
                  type="radio"
                  name={radioName}
                  checked={criterion.direction === direction}
                  aria-label={`${text}${suffix}`}
                  onChange={() => onChange({ ...criterion, direction })}
                  className={cn(
                    "size-4 shrink-0 rounded-full accent-primary",
                    focusRing,
                  )}
                />
                {text}
              </label>
            ))}
          </div>
          <FieldNotes id={`${id}-direction`} issues={directionIssues} />
        </div>

        {criterion.anchors.length > 0 && (
          <ol className="space-y-3">
            {criterion.anchors.map((anchor, itemIndex) => {
              const itemId = itemDomId(id, itemIndex);
              const itemSuffix = `, anchor ${itemIndex + 1} of criterion ${n}`;
              const setAnchor = (patch: Partial<typeof anchor>) =>
                onChange({
                  ...criterion,
                  anchors: replaceByKey(criterion.anchors, {
                    ...anchor,
                    ...patch,
                  }),
                });

              return itemRow(
                "anchor",
                anchor,
                itemIndex,
                <div className={fieldGridClass}>
                  <TextField
                    id={`${itemId}-value`}
                    text="Value"
                    suffix={itemSuffix}
                    code
                    value={anchor.value}
                    onChange={(value) => setAnchor({ value })}
                    issues={issuesAt("anchor-value", anchor.key)}
                    className="@min-[40rem]:col-span-1"
                  />
                  <TextField
                    id={`${itemId}-label`}
                    text="Label"
                    suffix={itemSuffix}
                    value={anchor.label}
                    onChange={(label) => setAnchor({ label })}
                    issues={issuesAt("anchor-label", anchor.key)}
                    className="@min-[40rem]:col-span-2"
                  />
                  <TextField
                    id={`${itemId}-description`}
                    text="Description (optional)"
                    suffix={itemSuffix}
                    value={anchor.description}
                    onChange={(description) => setAnchor({ description })}
                    className="@min-[40rem]:col-span-3"
                  />
                </div>,
              );
            })}
          </ol>
        )}
        {addItem("anchor")}
      </>
    );
  } else if (criterion.kind === "boolean") {
    details = (
      <>
        <div className={fieldGridClass}>
          <TextField
            id={`${id}-true-label`}
            text="Yes label"
            suffix={suffix}
            value={criterion.trueLabel}
            onChange={(trueLabel) => onChange({ ...criterion, trueLabel })}
            issues={issuesAt("true-label")}
            describedById={`${id}-label-note`}
            className={halfCell}
          />
          <TextField
            id={`${id}-false-label`}
            text="No label"
            suffix={suffix}
            value={criterion.falseLabel}
            onChange={(falseLabel) => onChange({ ...criterion, falseLabel })}
            issues={issuesAt("false-label")}
            describedById={`${id}-label-note`}
            className={halfCell}
          />
        </div>
        <p id={`${id}-label-note`} className="text-xs text-muted-foreground">
          Leave both labels blank to use Yes and No.
        </p>
        <div className={fieldGridClass}>
          <TextField
            id={`${id}-true-description`}
            text="Yes description (optional)"
            suffix={suffix}
            value={criterion.trueDescription}
            onChange={(trueDescription) =>
              onChange({ ...criterion, trueDescription })
            }
            className={halfCell}
          />
          <TextField
            id={`${id}-false-description`}
            text="No description (optional)"
            suffix={suffix}
            value={criterion.falseDescription}
            onChange={(falseDescription) =>
              onChange({ ...criterion, falseDescription })
            }
            className={halfCell}
          />
        </div>
        {criterion.scored && (
          <div className={fieldGridClass}>
            <TextField
              id={`${id}-true-score`}
              text="Score for yes"
              suffix={suffix}
              code
              value={criterion.trueScore}
              onChange={(trueScore) => onChange({ ...criterion, trueScore })}
              issues={issuesAt("true-score")}
              describedById={`${id}-score-note`}
              className={narrowCell}
            />
            <TextField
              id={`${id}-false-score`}
              text="Score for no"
              suffix={suffix}
              code
              value={criterion.falseScore}
              onChange={(falseScore) => onChange({ ...criterion, falseScore })}
              issues={issuesAt("false-score")}
              describedById={`${id}-score-note`}
              className={narrowCell}
            />
          </div>
        )}
        {criterion.scored && scoreRange}
      </>
    );
  } else if (criterion.kind === "categorical") {
    details = (
      <>
        {criterion.scored && scoreRange}
        {criterion.options.length > 0 && (
          <ol className="space-y-3">
            {criterion.options.map((option, itemIndex) => {
              const itemId = itemDomId(id, itemIndex);
              const itemSuffix = `, option ${itemIndex + 1} of criterion ${n}`;
              const valueLocked = isOptionValueLocked(criterion, option.key);
              const setOption = (patch: Partial<typeof option>) =>
                onChange({
                  ...criterion,
                  options: replaceByKey(criterion.options, {
                    ...option,
                    ...patch,
                  }),
                });

              return itemRow(
                "option",
                option,
                itemIndex,
                <div className={fieldGridClass}>
                  <TextField
                    id={`${itemId}-value`}
                    text="Value"
                    suffix={itemSuffix}
                    code
                    value={option.value}
                    onChange={(value) => setOption({ value })}
                    readOnly={valueLocked}
                    hint={
                      valueLocked
                        ? "Saved scores use this value, so it can't change."
                        : undefined
                    }
                    issues={issuesAt("option-value", option.key)}
                    className={narrowCell}
                  />
                  <TextField
                    id={`${itemId}-label`}
                    text="Label"
                    suffix={itemSuffix}
                    value={option.label}
                    onChange={(label) => setOption({ label })}
                    issues={issuesAt("option-label", option.key)}
                    className={criterion.scored ? narrowCell : wideCell}
                  />
                  {criterion.scored && (
                    <TextField
                      id={`${itemId}-score`}
                      text="Score"
                      suffix={itemSuffix}
                      code
                      value={option.score}
                      onChange={(score) => setOption({ score })}
                      issues={issuesAt("option-score", option.key)}
                      describedById={`${id}-score-note`}
                      className={narrowCell}
                    />
                  )}
                  <TextField
                    id={`${itemId}-description`}
                    text="Description (optional)"
                    suffix={itemSuffix}
                    value={option.description}
                    onChange={(description) => setOption({ description })}
                    className="@min-[40rem]:col-span-6"
                  />
                </div>,
              );
            })}
          </ol>
        )}
        {addItem("option")}
      </>
    );
  }

  // Last: every rendered field has asked for its issues by now.
  const unplaced = issues.filter((issue) => !placed.has(issue));

  return (
    <fieldset
      id={id}
      data-slot="rubric-builder-criterion"
      disabled={disabled}
      aria-describedby={unplaced.length > 0 ? `${id}-general` : undefined}
      className="min-w-0 rounded-lg border p-4"
    >
      {/* Floated, a legend is laid out like any other block, so the actions
          can sit beside it. A long label pushes them below. */}
      <legend className="float-left max-w-full pr-4 text-sm font-semibold [overflow-wrap:anywhere]">
        {/* In the legend, so it works while the fieldset is disabled: it only
            changes what is shown. */}
        <button
          id={`${id}-title`}
          type="button"
          aria-expanded={open}
          aria-controls={`${id}-body`}
          aria-describedby={open ? undefined : `${id}-summary`}
          onClick={(event) => onToggle(event.currentTarget)}
          className={cn(
            "-ml-2 flex min-h-11 items-center gap-2 rounded-md px-2 py-2 text-left hover:bg-accent hover:text-accent-foreground",
            focusRing,
          )}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={cn("size-4 shrink-0", open && "rotate-90")}
          >
            <path d="m6 3 5 5-5 5" />
          </svg>
          <span className="min-w-0">
            Criterion {n}: {name}
          </span>
        </button>
      </legend>
      <div className="float-left clear-both @min-[40rem]:float-right @min-[40rem]:clear-none">
        <MoveAndRemove
          id={id}
          noun="criterion"
          which={`criterion ${n}, ${name}`}
          index={index}
          total={total}
          onMove={onMove}
          onRemove={onRemove}
        />
      </div>
      <div className={cn("clear-both flex flex-col gap-4", open && "pt-2")}>
        {!open && (
          <p
            id={`${id}-summary`}
            data-slot="rubric-builder-criterion-summary"
            className="text-sm text-muted-foreground"
          >
            {[
              KINDS.find(({ kind }) => kind === criterion.kind)?.name ??
                "Unknown type",
              describeShare(criterion, share),
              criterion.required ? "Required" : "Optional",
            ].join(" · ")}
            {issues.length > 0 && (
              <>
                {" · "}
                <span className="font-medium text-destructive">
                  {countOf(issues.length, "problem", "problems")}
                </span>
              </>
            )}
          </p>
        )}
        {/* Outside the part that closes: a closed criterion can be removed. */}
        {confirmation?.at === "criterion" && confirmation.element}
        <div id={`${id}-body`} hidden={!open} className="space-y-4">
          {unplaced.length > 0 && (
            <div
              id={`${id}-general`}
              tabIndex={-1}
              className={cn(
                "space-y-1 rounded-md text-sm text-destructive [overflow-wrap:anywhere]",
                focusRing,
              )}
            >
              {unplaced.map((issue, issueIndex) => (
                <p key={issueIndex}>{issue.message}</p>
              ))}
            </div>
          )}
          {common}
          {details !== null && (
            <div className="space-y-4 border-t pt-4">{details}</div>
          )}
        </div>
      </div>
    </fieldset>
  );
}

// ── Test run ────────────────────────────────────────────────────────
const ANSWER_STATUSES: readonly unknown[] = [
  "unscored",
  "not-applicable",
  "scored",
];

function isRecord(input: unknown): input is Record<string, unknown> {
  return typeof input === "object" && input !== null;
}

function isAnswer(input: unknown): input is CriterionAnswer {
  return isRecord(input) && ANSWER_STATUSES.includes(input.status);
}

/**
 * The test's response as a scorer value, or what is wrong with it. The
 * response comes from the consumer's judge, so its type can't be trusted.
 */
function readTestResponse(
  response: unknown,
): { value: RubricScorerValue } | { problems: readonly string[] } {
  const listed = isRecord(response) ? response.criteria : undefined;
  if (!Array.isArray(listed)) {
    return { problems: ["The test didn't return a list of answers."] };
  }

  const problems: string[] = [];
  const entries: [string, CriterionValue][] = [];
  const seen = new Set<string>();
  const repeated = new Set<string>();
  // Array.from, because forEach would skip a hole in the list.
  Array.from(listed as readonly unknown[]).forEach((entry, index) => {
    if (!isRecord(entry) || typeof entry.criterionId !== "string") {
      problems.push(`Answer ${index + 1} from the test has no criterion id.`);
      return;
    }
    const { criterionId, answer, rationale } = entry;
    if (seen.has(criterionId)) {
      if (!repeated.has(criterionId)) {
        problems.push(`The test returned two answers for "${criterionId}".`);
      }
      repeated.add(criterionId);
      return;
    }
    seen.add(criterionId);
    if (!isAnswer(answer)) {
      problems.push(`The test's answer for "${criterionId}" can't be read.`);
      return;
    }
    const text = rationale ?? "";
    if (typeof text !== "string") {
      problems.push(`The test's rationale for "${criterionId}" isn't text.`);
      return;
    }
    entries.push([criterionId, { answer, rationale: text }]);
  });

  return problems.length > 0
    ? { problems }
    : // fromEntries keeps an id such as "__proto__" as an own key.
      { value: Object.fromEntries(entries) };
}

/** A finished test, tied to the rubric and the sample it ran on. */
interface TestRecord {
  rubric: Rubric;
  sample: RubricTestSample;
  outcome: { value: RubricScorerValue } | { problems: readonly string[] };
}

type TestState =
  | { status: "idle" }
  | { status: "running" }
  | { status: "failed"; reason: string }
  | { status: "finished"; record: TestRecord };

function reasonOf(error: unknown): string {
  if (typeof error === "string" && error.trim() !== "") return error;
  return isRecord(error) &&
    typeof error.message === "string" &&
    error.message.trim() !== ""
    ? error.message
    : "no reason given";
}

const EARLIER_RUBRIC = "This result is for an earlier version of the rubric.";

/** The same format the scorer shows its aggregate in. */
function formatPercent(fraction: number): string {
  return `${Number((fraction * 100).toFixed(1))}%`;
}

/** Decisions come from one function, so equal rubrics have equal JSON. Drafts hold keys and don't. */
function sameRubric(a: Rubric | null, b: Rubric): boolean {
  return a !== null && JSON.stringify(a) === JSON.stringify(b);
}

function RubricTest({
  id,
  value,
  onTest,
  samples,
  disabled,
  announce,
  issuesShown,
}: {
  id: string;
  value: RubricBuilderValue;
  /** Whether the problems are marked yet, so the hint can point at them. */
  issuesShown: boolean;
  onTest: (
    rubric: Rubric,
    sample: RubricTestSample,
  ) => Promise<RubricTestResult>;
  samples: readonly RubricTestSample[];
  disabled: boolean;
  /** Replaces the builder's live message. */
  announce: (text: string) => void;
}) {
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [test, setTest] = useState<TestState>({ status: "idle" });
  const buttonRef = useRef<HTMLButtonElement>(null);
  const sampleRef = useRef<HTMLSelectElement>(null);
  const mounted = useRef(false);
  // A ref, so a second activation before React renders again starts nothing.
  const pending = useRef(false);
  const latestRequest = useRef(0);
  const focusWasOnButton = useRef(false);

  const decision = useMemo(() => getRubricBuilderDecision(value), [value]);
  const picked = samples.find((s) => s.id === pickedId) ?? samples[0];
  /** The latest committed decision, for a test that resolves later to check. */
  const latestDecision = useRef<Rubric | null>(null);
  const isRunning = test.status === "running";

  // A layout effect, so there is no gap after a commit in which a resolving
  // test could still read the previous decision.
  useLayoutEffect(() => {
    latestDecision.current = decision;
  }, [decision]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Running disables the button, which drops focus to the body.
  useEffect(() => {
    if (isRunning || !focusWasOnButton.current) return;
    focusWasOnButton.current = false;
    const button = buttonRef.current;
    if (!button) return;
    const { body, activeElement: active } = button.ownerDocument;
    // The draft can have become incomplete while the test ran: the button is
    // disabled then, so the sample picker takes focus instead.
    if (active === null || active === body) {
      (button.disabled ? sampleRef.current ?? button : button).focus();
    }
  }, [isRunning]);

  async function run() {
    // Built again for each use: onTest is free to change what it is given.
    const rubric = getRubricBuilderDecision(value);
    const given = getRubricBuilderDecision(value);
    if (pending.current || disabled || !picked || !rubric || !given) return;

    const { id: sampleId, label, content } = picked;
    const sample: RubricTestSample = { id: sampleId, label, content };
    pending.current = true;
    latestRequest.current += 1;
    const requestId = latestRequest.current;
    const button = buttonRef.current;
    focusWasOnButton.current =
      button !== null && button.ownerDocument.activeElement === button;
    setTest({ status: "running" });
    announce("");

    // The pending ref already stops a second request while one is in flight,
    // so no test can reach the id check. It guards against a later change that
    // lets requests overlap.
    const isCurrent = () =>
      mounted.current && requestId === latestRequest.current;

    let response: unknown;
    try {
      response = await onTest(given, { ...sample });
    } catch (error) {
      if (!isCurrent()) return;
      pending.current = false;
      setTest({ status: "failed", reason: reasonOf(error) });
      announce("");
      return;
    }
    if (!isCurrent()) return;
    pending.current = false;

    const read = readTestResponse(response);
    const score = "value" in read ? scoreRubric(rubric, read.value) : null;
    const outcome =
      score === null || score.status === "scored"
        ? read
        : { problems: score.issues.map((issue) => issue.message) };
    setTest({ status: "finished", record: { rubric, sample, outcome } });
    if (score?.status !== "scored") {
      // The alert says it.
      announce("");
      return;
    }
    const result =
      score.aggregate === null
        ? "No score"
        : `Score ${formatPercent(score.aggregate)}`;
    // The draft may have changed while the test ran.
    const late = sameRubric(latestDecision.current, rubric)
      ? ""
      : ` ${EARLIER_RUBRIC}`;
    announce(
      `Test finished. ${result}${score.provisional ? ", provisional" : ""}.${late}`,
    );
  }

  const record = test.status === "finished" ? test.record : null;
  const notes: string[] = [];
  if (record !== null) {
    if (!sameRubric(decision, record.rubric)) {
      notes.push(EARLIER_RUBRIC);
    }
    const now = samples.find((s) => s.id === record.sample.id);
    if (now !== undefined && now.content !== record.sample.content) {
      notes.push("This result is for an earlier version of this sample.");
    }
    if (picked !== undefined && picked.id !== record.sample.id) {
      notes.push(
        `This result is for ${record.sample.label}, not the sample now selected.`,
      );
    }
  }

  return (
    <div
      role="group"
      aria-labelledby={`${id}-heading`}
      data-slot="rubric-builder-test"
      className="space-y-4 border-t pt-4 text-sm [overflow-wrap:anywhere]"
    >
      <h3 id={`${id}-heading`} className="font-semibold">
        Test the rubric
      </h3>

      <div className="flex flex-wrap items-end gap-3">
        {samples.length === 0 ? (
          <p className="flex min-h-11 items-center">Add a sample to test with.</p>
        ) : (
          <div className="min-w-0 max-w-full space-y-1">
            <label htmlFor={`${id}-sample`} className="block font-medium">
              Sample
            </label>
            <select
              ref={sampleRef}
              id={`${id}-sample`}
              value={picked?.id}
              disabled={disabled}
              onChange={(event) => setPickedId(event.target.value)}
              className={controlClass}
            >
              {samples.map((sample) => (
                <option key={sample.id} value={sample.id}>
                  {sample.label}
                </option>
              ))}
            </select>
          </div>
        )}
        <button
          ref={buttonRef}
          type="button"
          disabled={
            disabled || isRunning || decision === null || samples.length === 0
          }
          aria-describedby={decision === null ? `${id}-hint` : undefined}
          onClick={run}
          className={addButtonClass}
        >
          {isRunning ? "Testing…" : "Run test"}
        </button>
      </div>
      {decision === null && (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {issuesShown
            ? "Fix the problems above to run a test."
            : "Finish the rubric to run a test."}
        </p>
      )}

      {test.status === "failed" && (
        <p role="alert" className="text-destructive">
          The test failed: {test.reason}
        </p>
      )}

      {record !== null && (
        <div className="space-y-3">
          {notes.length > 0 && (
            <div className="space-y-1 font-medium">
              {notes.map((note) => (
                <p key={note}>{note}</p>
              ))}
            </div>
          )}
          <p>Tested on: {record.sample.label}</p>
          <details>
            <summary
              className={cn(
                "min-h-11 cursor-pointer rounded-md py-3 font-medium",
                focusRing,
              )}
            >
              Tested content
            </summary>
            <div
              dir="auto"
              className="max-w-[75ch] whitespace-pre-wrap rounded-lg border p-3"
            >
              {record.sample.content}
            </div>
          </details>
          {"value" in record.outcome ? (
            <RubricScorerResult
              rubric={record.rubric}
              value={record.outcome.value}
            />
          ) : (
            <div
              role="alert"
              className="space-y-1 rounded-lg border border-destructive p-3 text-destructive"
            >
              <p className="font-medium">
                The test answers don&apos;t fit the rubric.
              </p>
              <ul className="list-disc space-y-1 pl-5">
                {record.outcome.problems.map((problem, index) => (
                  <li key={index}>{problem}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Changes from the published rubric ───────────────────────────────
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/** The summary sentence, then the parts that go outside the live region. */
function describeRevision(
  comparison: RubricRevisionComparison | null,
  issuesShown: boolean,
): {
  summary: string;
  list: readonly string[];
  others?: string | undefined;
} {
  if (comparison === null) {
    return {
      summary: issuesShown
        ? "Fix the problems above to compare with the published rubric."
        : "Finish the rubric to compare it with the published one.",
      list: [],
    };
  }
  if (comparison.status === "invalid") {
    // Always the published side: only a complete draft is compared.
    return {
      summary:
        "The published rubric isn't valid, so the changes can't be listed.",
      list: comparison.issues.map((issue) => issue.message),
    };
  }

  const breaking = comparison.breakingChanges;
  const rest = comparison.nonBreakingChanges.length;
  if (breaking.length > 0) {
    const verb = plural(breaking.length, "affects", "affect");
    return {
      summary: `${countOf(breaking.length, "change", "changes")} ${verb} scores saved against the published rubric:`,
      list: breaking.map((change) => change.message),
      others:
        rest === 0
          ? undefined
          : `${countOf(rest, "other change", "other changes")} ${plural(rest, "doesn't", "don't")} affect saved scores.`,
    };
  }
  return {
    summary:
      rest === 0
        ? "No changes from the published rubric."
        : `${countOf(rest, "change", "changes")} ${plural(rest, "doesn't", "don't")} affect scores saved against the published rubric.`,
    list: [],
  };
}

function PublishedChanges({
  id,
  comparison,
  issuesShown,
}: {
  id: string;
  /** null while the draft isn't complete. */
  comparison: RubricRevisionComparison | null;
  issuesShown: boolean;
}) {
  const { summary, list, others } = describeRevision(comparison, issuesShown);

  return (
    <section
      aria-labelledby={id}
      data-slot="rubric-builder-changes"
      className="space-y-2 border-t pt-4 text-sm [overflow-wrap:anywhere]"
    >
      <h3 id={id} className="font-semibold">
        Changes from the published rubric
      </h3>
      {/* Only the sentence is live, so typing never re-reads the whole list. */}
      <p role="status">{summary}</p>
      {list.length > 0 && (
        <ul className="list-disc space-y-1 pl-5">
          {list.map((message, index) => (
            <li key={index}>{message}</li>
          ))}
        </ul>
      )}
      {others !== undefined && (
        <p className="text-muted-foreground">{others}</p>
      )}
    </section>
  );
}

// ── The builder ─────────────────────────────────────────────────────
export function RubricBuilder(props: RubricBuilderProps): React.JSX.Element {
  const {
    value,
    onValueChange,
    label = "Rubric",
    publishedRubric,
    disabled = false,
    className,
  } = props;
  const isForm = props.mode !== "embedded";
  const externalSubmitting =
    props.mode === "embedded" ? false : (props.submitting ?? false);

  const generatedId = useId();
  const [idsDiffer, setIdsDiffer] = useState(false);
  const id = idsDiffer ? `${generatedId}-client` : generatedId;
  const headingId = `${id}-heading`;
  const confirmId = `${id}-confirm`;
  const saveNoteId = `${id}-save-note`;
  const announcementsId = `${id}-announcements`;

  /** Submit attempts since the last successful save. Issues show from the first. */
  const [attempts, setAttempts] = useState(0);
  const [status, setStatus] = useState<"idle" | "pending" | "error">("idle");
  const [announcement, setAnnouncement] = useState({ text: "", key: 0 });
  const [kindToAdd, setKindToAdd] = useState<CriterionKind>("numeric");

  /** How many problems the last attempt to save met, until the next edit. */
  const [alarm, setAlarm] = useState({ count: 0, key: 0 });
  // Only for a render that nothing else would cause.
  const [, renderAgain] = useState(0);
  const [pendingEdit, setPendingEdit] = useState<PendingEdit | null>(null);
  /** How many questions were dropped because they no longer applied. */
  const [droppedQuestions, setDroppedQuestions] = useState(0);
  /** The keys of the closed criteria. A new criterion starts open. */
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());

  const regionRef = useRef<HTMLDivElement>(null);
  // Whether focus was last inside a question. A question that vanishes takes focus with it, silently.
  const focusInQuestion = useRef(false);
  // The dropped questions whose focus has been dealt with.
  const droppedHandled = useRef(0);
  const submitRef = useRef<HTMLButtonElement>(null);
  const submitLock = useRef(false);
  // Where focus was when the submit started, and whether its end has been dealt with.
  const submitFocus = useRef<Element | null>(null);
  const focusHandled = useRef(true);
  // Finds the control to focus once an add, a move or a removal has rendered.
  const pendingFocus = useRef<
    ((doc: Document, criteria: readonly CriterionDraft[]) => HTMLElement | null) | null
  >(null);

  const completion = useMemo(() => getRubricBuilderCompletion(value), [value]);
  const comparison = useMemo(() => {
    // From the decision, never the draft: a draft holds keys and typed text.
    const next =
      publishedRubric === undefined ? null : getRubricBuilderDecision(value);
    return publishedRubric === undefined || next === null
      ? null
      : compareRubricRevisions(publishedRubric, next);
  }, [publishedRubric, value]);
  const shares = useMemo(() => getWeightShares(value), [value]);

  const isPending = status === "pending";
  const isSaving = isPending || externalSubmitting;
  const isDisabled = disabled || isSaving;
  const showIssues =
    props.mode === "embedded" ? (props.showValidation ?? false) : attempts > 0;
  const issues: readonly RubricBuilderIssue[] =
    showIssues && completion.status === "invalid" ? completion.issues : [];

  // The alert speaks once per attempt to save: here when embedded validation
  // turns on, and in handleSubmit for a form. The next edit takes it away, and
  // the visible summary keeps the count.
  const [validationWasOn, setValidationWasOn] = useState(false);
  const validationIsOn = !isForm && showIssues;
  if (validationIsOn !== validationWasOn) {
    setValidationWasOn(validationIsOn);
    soundAlarm(validationIsOn ? issues.length : 0);
  }

  // React can hydrate with a different useId than the server rendered, and it
  // leaves the server's ids in the page (react/react#38049). Changing the id
  // makes React write every id and every reference to one again, together.
  // A layout effect, because focus goes by id: when a click is what hydrates
  // the builder, this has to land before the click's focus move.
  useLayoutEffect(() => {
    const region = regionRef.current;
    if (region && region.id !== announcementsId) setIdsDiffer(true);
  }, [announcementsId]);

  const { criteria } = value;
  const counted = criteria.filter(isCounted);
  const nothingWeighs = counted.every((c) => parseDraftNumber(c.weight) === 0);

  // Browsers drop focus from a control that is disabled or moved in the page,
  // so it is always set again here. It never relies on focus staying put.
  useEffect(() => {
    const find = pendingFocus.current;
    const doc = regionRef.current?.ownerDocument;
    if (find === null || !doc) return;
    const target = find(doc, criteria);
    if (target === null) return;
    pendingFocus.current = null;
    target.focus();
  });

  // The app can remove the criterion a question is about, or change it so the
  // question no longer applies. The question goes, and so does the request:
  // it must not come back if the criterion is restored later.
  if (pendingEdit !== null) {
    const criterion = criteria.find((c) => c.key === pendingEdit.criterionKey);
    const stillAsks =
      criterion !== undefined &&
      describePendingEdit(pendingEdit, criterion, criteria.indexOf(criterion)) !== null;
    if (!stillAsks) {
      setPendingEdit(null);
      setDroppedQuestions((count) => count + 1);
    }
  }

  // A dropped question takes focus with it if focus was inside.
  useEffect(() => {
    if (droppedHandled.current === droppedQuestions) return;
    droppedHandled.current = droppedQuestions;
    const doc = regionRef.current?.ownerDocument;
    if (!doc || !focusInQuestion.current) return;
    focusInQuestion.current = false;
    const { body, activeElement: active } = doc;
    if (active !== null && active !== body) return;
    // Something that survives: the first criterion, or Add criterion.
    const first = criterionDomId(id, 0);
    firstEnabled(doc, [`${first}-type`, `${first}-title`, `${id}-add`])?.focus();
  }, [droppedQuestions, id]);

  // Saving disables every control, which drops focus to the body. Once the
  // controls are enabled again, after a save that worked or one that didn't,
  // return it to Save, but only if saving took it away.
  useEffect(() => {
    if (isDisabled || focusHandled.current) return;
    focusHandled.current = true;

    const button = submitRef.current;
    const previous = submitFocus.current;
    submitFocus.current = null;
    if (!button || !previous) return;

    const { body, activeElement: active } = button.ownerDocument;
    if (previous === body) return;
    if (active === null || active === body) button.focus();
  }, [status, isDisabled]);

  // ── Edits ─────────────────────────────────────────────────────────
  /** Replaces the last message. An empty one clears it, so none goes stale. */
  function announce(text: string) {
    // A new key makes a repeated message a new node, so it is read out again.
    setAnnouncement((current) =>
      text === "" && current.text === ""
        ? current
        : { text, key: current.key + 1 },
    );
  }

  function soundAlarm(count: number) {
    setAlarm((current) =>
      count === 0 && current.count === 0
        ? current
        : { count, key: current.key + 1 },
    );
  }

  /** An edit without a message of its own, that leaves the last message alone. */
  function commitQuietly(next: RubricBuilderValue) {
    setStatus((latest) => (latest === "error" ? "idle" : latest));
    soundAlarm(0);
    onValueChange(next);
  }

  function commit(next: RubricBuilderValue, message = "") {
    announce(message);
    commitQuietly(next);
  }

  function fillIdFromLabel(criterion: CriterionDraft): boolean {
    if (isDisabled) return false;
    const filled = withIdFromLabel(criterion, criteria);
    if (filled === criterion) return false;
    // Quietly: a move or a removal can be what took focus from the field, and
    // its announcement has to stay.
    commitQuietly({ ...value, criteria: replaceByKey(criteria, filled) });
    return true;
  }

  function setCriteria(next: readonly CriterionDraft[], message?: string) {
    commit({ ...value, criteria: next }, message);
  }

  function setCriterion(next: CriterionDraft, message?: string) {
    setCriteria(replaceByKey(criteria, next), message);
  }

  /** Focus the same move button of the moved entry, or the other one at an end. */
  function focusMoved(
    criterionKey: string,
    itemKey: string | null,
    step: -1 | 1,
  ) {
    pendingFocus.current = (doc, current) => {
      const at = current.findIndex((c) => c.key === criterionKey);
      const criterion = current[at];
      if (criterion === undefined) return null;
      let base = criterionDomId(id, at);
      if (itemKey !== null) {
        const itemAt = itemsOf(criterion).findIndex((i) => i.key === itemKey);
        if (itemAt === -1) return null;
        base = itemDomId(base, itemAt);
      }
      const ids = [`${base}-up`, `${base}-down`];
      return firstEnabled(doc, step === -1 ? ids : ids.reverse());
    };
  }

  function movedMessage(entryLabel: string, to: number, total: number) {
    return `Moved ${labelOr(entryLabel, "Untitled")} to position ${to + 1} of ${total}.`;
  }

  function addCriterion() {
    const added = newCriterionDraft(kindToAdd);
    pendingFocus.current = (doc, current) => {
      const at = current.findIndex((c) => c.key === added.key);
      return at === -1
        ? null
        : doc.getElementById(`${criterionDomId(id, at)}-label`);
    };
    setCriteria([...criteria, added]);
  }

  function moveCriterion(index: number, step: -1 | 1) {
    const to = index + step;
    const moved = criteria[index];
    if (moved === undefined || to < 0 || to >= criteria.length) return;
    focusMoved(moved.key, null, step);
    setCriteria(
      moveEntry(criteria, index, to),
      movedMessage(moved.label, to, criteria.length),
    );
  }

  function removeCriterion(removed: CriterionDraft) {
    const index = criteria.indexOf(removed);
    // The next criterion takes its place. Without one, the previous, then Add.
    const base = criterionDomId(id, Math.min(index, criteria.length - 2));
    pendingFocus.current = (doc, current) =>
      current.some((c) => c.key === removed.key)
        ? null
        : firstEnabled(doc, [`${base}-type`, `${base}-title`, `${id}-add`]);
    setCriteria(
      criteria.filter((c) => c.key !== removed.key),
      `Removed ${labelOr(removed.label, `criterion ${index + 1}`)}.`,
    );
  }

  function addItem(criterion: CriterionDraft) {
    let next: CriterionDraft;
    if (criterion.kind === "numeric") {
      next = { ...criterion, anchors: [...criterion.anchors, newAnchorDraft()] };
    } else if (criterion.kind === "categorical") {
      next = { ...criterion, options: [...criterion.options, newOptionDraft()] };
    } else {
      return;
    }
    const itemAt = itemsOf(next).length - 1;
    pendingFocus.current = (doc, current) => {
      const at = current.findIndex((c) => c.key === criterion.key);
      return doc.getElementById(
        `${itemDomId(criterionDomId(id, at), itemAt)}-value`,
      );
    };
    setCriterion(next);
  }

  function moveItem(criterion: CriterionDraft, itemKey: string, step: -1 | 1) {
    const items = itemsOf(criterion);
    const from = items.findIndex((item) => item.key === itemKey);
    const to = from + step;
    const moved = items[from];
    if (moved === undefined || to < 0 || to >= items.length) return;
    focusMoved(criterion.key, itemKey, step);
    setCriterion(
      withItems(criterion, (list) => moveEntry(list, from, to)),
      movedMessage(moved.label, to, items.length),
    );
  }

  function removeItem(criterion: CriterionDraft, itemKey: string) {
    const items = itemsOf(criterion);
    const from = items.findIndex((item) => item.key === itemKey);
    if (from === -1) return;
    const itemAt = Math.min(from, items.length - 2);
    pendingFocus.current = (doc, current) => {
      const at = current.findIndex((c) => c.key === criterion.key);
      const kept = current[at];
      if (kept === undefined || itemsOf(kept).some((i) => i.key === itemKey)) {
        return null;
      }
      const base = criterionDomId(id, at);
      return firstEnabled(doc, [
        `${itemDomId(base, itemAt)}-value`,
        `${base}-add-item`,
      ]);
    };
    setCriterion(
      withItems(criterion, (list) => list.filter((i) => i.key !== itemKey)),
      `Removed ${itemName(criterion, from)}.`,
    );
  }

  // ── Destructive edits ─────────────────────────────────────────────
  function applyEdit(edit: PendingEdit) {
    setPendingEdit(null);
    const criterion = criteria.find((c) => c.key === edit.criterionKey);
    if (criterion === undefined) return;
    if (edit.action !== "remove") {
      focusOpener(edit);
      setCriterion(withKind(criterion, edit.action.changeKind));
    } else if (edit.itemKey === null) {
      removeCriterion(criterion);
    } else {
      removeItem(criterion, edit.itemKey);
    }
  }

  /** Asks first, unless the thing is blank. Asking replaces an earlier question. */
  function requestEdit(edit: PendingEdit, isBlankThing: boolean) {
    if (isBlankThing) {
      applyEdit(edit);
      return;
    }
    setPendingEdit(edit);
    pendingFocus.current = (doc) => doc.getElementById(`${confirmId}-keep`);
  }

  function requestRemoveItem(criterion: CriterionDraft, itemKey: string) {
    const blank =
      criterion.kind === "numeric"
        ? criterion.anchors.some((a) => a.key === itemKey && isBlankItem(a))
        : criterion.kind === "categorical" &&
          criterion.options.some((o) => o.key === itemKey && isBlankItem(o));
    requestEdit(
      { criterionKey: criterion.key, itemKey, action: "remove" },
      blank,
    );
  }

  /** Focus the control that asked. Found by position, as it may have moved since. */
  function focusOpener(edit: PendingEdit) {
    pendingFocus.current = (doc, current) => {
      const at = current.findIndex((c) => c.key === edit.criterionKey);
      const criterion = current[at];
      if (criterion === undefined) return null;
      const base = criterionDomId(id, at);
      if (edit.action !== "remove") {
        return firstEnabled(doc, [`${base}-type`, `${base}-title`]);
      }
      if (edit.itemKey === null) return doc.getElementById(`${base}-remove`);
      const itemAt = itemsOf(criterion).findIndex(
        (item) => item.key === edit.itemKey,
      );
      return doc.getElementById(`${itemDomId(base, itemAt)}-remove`);
    };
  }

  function confirmationFor(criterion: CriterionDraft, index: number) {
    if (pendingEdit?.criterionKey !== criterion.key) return null;
    const words = describePendingEdit(pendingEdit, criterion, index);
    if (words === null) return null;
    const { itemKey } = pendingEdit;
    const at: "criterion" | { itemKey: string } = itemKey === null ? "criterion" : { itemKey };
    return {
      at,
      element: (
        <Confirmation
          id={confirmId}
          {...words}
          onKeep={() => {
            setPendingEdit(null);
            focusOpener(pendingEdit);
          }}
          onConfirm={() => applyEdit(pendingEdit)}
        />
      ),
    };
  }

  // ── Opening and closing ───────────────────────────────────────────
  function closeOnly(keys: ReadonlySet<string>) {
    setClosed(keys);
    // A question about an anchor or option would be hidden with it, unanswered.
    if (pendingEdit?.itemKey != null && keys.has(pendingEdit.criterionKey)) {
      setPendingEdit(null);
    }
  }

  function toggleCriterion(key: string, title: HTMLElement) {
    // Leaving the Label field fills a blank id, as it does anywhere else.
    title.focus();
    const next = new Set(closed);
    if (!next.delete(key)) next.add(key);
    closeOnly(next);
  }

  function toggleAll(open: boolean, pressed: HTMLElement) {
    pressed.focus();
    closeOnly(new Set(open ? [] : criteria.map((c) => c.key)));
    announce(`${open ? "Expanded" : "Collapsed"} all ${criteria.length} criteria.`);
  }

  function openFirstIssue(index: number) {
    const next = new Set(closed);
    const criterion = criteria[index];
    if (criterion !== undefined && next.delete(criterion.key)) {
      setClosed(next);
      // Its fields can't take focus until they show.
      pendingFocus.current = (doc) => firstIssueField(doc, index);
      return;
    }
    const doc = regionRef.current?.ownerDocument;
    if (doc) firstIssueField(doc, index)?.focus();
  }

  function firstIssueField(doc: Document, index: number): HTMLElement | null {
    const base = criterionDomId(id, index);
    const invalid = doc
      .getElementById(base)
      ?.querySelector<HTMLElement>('[aria-invalid="true"]');
    // A radio group can't take focus itself. Its first radio can.
    const field = invalid?.matches("[role=radiogroup]")
      ? invalid.querySelector<HTMLElement>("input")
      : invalid;
    return field ?? doc.getElementById(`${base}-general`);
  }

  // ── Submit ────────────────────────────────────────────────────────
  /** The draft with the id filled that leaving the focused Label field would fill. */
  function withPendingId(active: Element | null): RubricBuilderValue {
    const at = criteria.findIndex(
      (_, index) => active?.id === `${criterionDomId(id, index)}-label`,
    );
    const criterion = criteria[at];
    if (criterion === undefined) return value;
    const filled = withIdFromLabel(criterion, criteria);
    return filled === criterion
      ? value
      : { ...value, criteria: replaceByKey(criteria, filled) };
  }

  /**
   * Pressing the mouse on a button would blur the Label field and fill its id.
   * That can settle the last problem, so the summary goes, the page shifts
   * under the pointer and the click misses. Keep focus where it is instead:
   * the id is filled by the submit, or once focus does move (handleClick).
   */
  function handleMouseDown(event: MouseEvent<HTMLElement>) {
    const { target, currentTarget } = event;
    if (
      !isDisabled &&
      target instanceof Element &&
      target.closest("button:enabled, label, [type=checkbox], [type=radio]") &&
      withPendingId(currentTarget.ownerDocument.activeElement) !== value
    ) {
      event.preventDefault();
    }
  }

  /** A clicked checkbox or radio still takes focus, once its own change has rendered. */
  function handleClick(event: MouseEvent<HTMLElement>) {
    const { target, currentTarget } = event;
    if (
      target instanceof HTMLInputElement &&
      target.matches("[type=checkbox], [type=radio]") &&
      withPendingId(currentTarget.ownerDocument.activeElement) !== value
    ) {
      pendingFocus.current = () => target;
      // Clicking the radio that is already on changes nothing by itself.
      renderAgain((count) => count + 1);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (props.mode === "embedded" || isDisabled || submitLock.current) return;

    const active = event.currentTarget.ownerDocument.activeElement;
    // Submitting from inside a Label field never blurs it.
    const draft = withPendingId(active);
    if (draft !== value) commit(draft);

    setAttempts((count) => count + 1);
    const rubric = getRubricBuilderDecision(draft);
    if (rubric === null) {
      const result = getRubricBuilderCompletion(draft);
      soundAlarm(result.status === "invalid" ? result.issues.length : 0);
      return;
    }

    submitLock.current = true;
    submitFocus.current = active;
    focusHandled.current = false;
    setStatus("pending");
    try {
      await props.onSubmit(
        rubric,
        publishedRubric === undefined
          ? null
          : compareRubricRevisions(publishedRubric, rubric),
      );
      submitLock.current = false;
      setAttempts(0);
      setStatus("idle");
    } catch (error) {
      // Settle first, so an onError that throws cannot leave the form stuck.
      submitLock.current = false;
      setStatus("error");
      notifyError(props.onError, error);
    }
  }

  /**
   * Holding Enter would press a button, or submit the form, over and over. It
   * does what it does once. In a textarea it still types new lines.
   */
  function stopHeldEnter(event: KeyboardEvent<HTMLElement>): boolean {
    if (
      !event.repeat ||
      event.key !== "Enter" ||
      event.target instanceof HTMLTextAreaElement
    ) {
      return false;
    }
    event.preventDefault();
    return true;
  }

  function handleKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    if (stopHeldEnter(event)) return;
    if (
      event.nativeEvent.isComposing ||
      // Safari reports the keydown that ends IME composition as 229.
      event.keyCode === 229 ||
      event.repeat ||
      event.defaultPrevented
    ) {
      return;
    }

    if (
      (event.metaKey || event.ctrlKey) &&
      !event.altKey &&
      !event.shiftKey &&
      event.key === "Enter" &&
      !isDisabled
    ) {
      event.preventDefault();
      event.currentTarget.requestSubmit();
    }
  }

  // ── Render ────────────────────────────────────────────────────────
  const problemsId = `${id}-problems`;
  const problemsToFix = `${countOf(issues.length, "problem", "problems")} to fix before saving`;
  const rubricIssues = issues.filter((issue) => issue.criterionKey === null);

  const body = (
    <>
      <h2
        id={headingId}
        className="text-lg font-semibold [overflow-wrap:anywhere]"
      >
        {label}
      </h2>

      {alarm.count > 0 && alarm.count === issues.length && (
        // Keyed, so saving again with the same problems says so again.
        <p key={alarm.key} role="alert" className="sr-only">
          {problemsToFix}
        </p>
      )}

      {issues.length > 0 && (
        <div
          id={problemsId}
          role="group"
          aria-labelledby={`${problemsId}-count`}
          tabIndex={-1}
          data-slot="rubric-builder-issues"
          className={cn(
            "space-y-1 rounded-lg border border-destructive p-3 text-sm",
            focusRing,
          )}
        >
          <p
            id={`${problemsId}-count`}
            className="font-medium text-destructive"
          >
            {problemsToFix}
          </p>
          <ul className="space-y-1">
            {rubricIssues.map((issue, index) => (
              <li key={`rubric-${index}`} className="[overflow-wrap:anywhere]">
                {issue.message}
              </li>
            ))}
            {criteria.map((criterion, index) => {
              const count = issues.filter(
                (issue) => issue.criterionKey === criterion.key,
              ).length;
              if (count === 0) return null;
              return (
                <li key={criterion.key}>
                  <button
                    type="button"
                    disabled={isDisabled}
                    onClick={() => openFirstIssue(index)}
                    className={cn(
                      "min-h-11 rounded-md py-2 text-left underline underline-offset-4 disabled:cursor-not-allowed disabled:opacity-50",
                      focusRing,
                    )}
                  >
                    Criterion {index + 1}:{" "}
                    {countOf(count, "problem", "problems")}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className={fieldGridClass}>
        <TextField
          id={`${id}-rubric-id`}
          text="Rubric id"
          code
          value={value.id}
          onChange={(next) => commit({ ...value, id: next })}
          issues={rubricIssues.filter((issue) => issue.field === "rubric-id")}
          disabled={isDisabled}
          className={narrowCell}
        />
        <TextField
          id={`${id}-rubric-label`}
          text="Rubric name (optional)"
          value={value.label}
          onChange={(next) => commit({ ...value, label: next })}
          issues={rubricIssues.filter((issue) => issue.field === "rubric-label")}
          disabled={isDisabled}
          className={wideCell}
        />
      </div>

      {nothingWeighs && (
        <p data-slot="rubric-builder-no-weight" className="text-sm">
          No criterion has weight, so the score will be empty.
        </p>
      )}

      {criteria.length > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-x-4">
          <p className="text-sm text-muted-foreground">
            {criteria.length} criteria
          </p>
          <div className="-mx-2 flex">
            {[true, false].map((open) => (
              <button
                key={String(open)}
                type="button"
                onClick={(event) => toggleAll(open, event.currentTarget)}
                className={quietButtonClass}
              >
                {open ? "Expand all" : "Collapse all"}{" "}
                <span className="sr-only">criteria</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {criteria.map((criterion, index) => (
        <CriterionEditor
          key={criterion.key}
          id={criterionDomId(id, index)}
          builderId={id}
          criterion={criterion}
          index={index}
          total={criteria.length}
          idLocked={isIdLocked(value, criterion.key)}
          share={shares.get(criterion.key)}
          issues={issues.filter((i) => i.criterionKey === criterion.key)}
          disabled={isDisabled}
          open={!closed.has(criterion.key)}
          onToggle={(title) => toggleCriterion(criterion.key, title)}
          confirmation={confirmationFor(criterion, index)}
          onChange={setCriterion}
          onLabelLeft={() => fillIdFromLabel(criterion)}
          onKindChange={(kind) => {
            if (kind === criterion.kind) return;
            requestEdit(
              {
                criterionKey: criterion.key,
                itemKey: null,
                action: { changeKind: kind },
              },
              isBlankCriterion(criterion),
            );
          }}
          onMove={(step) => moveCriterion(index, step)}
          onRemove={() =>
            requestEdit(
              { criterionKey: criterion.key, itemKey: null, action: "remove" },
              isUntouchedCriterion(criterion),
            )
          }
          onAddItem={() => addItem(criterion)}
          onMoveItem={(itemKey, step) => moveItem(criterion, itemKey, step)}
          onRemoveItem={(itemKey) => requestRemoveItem(criterion, itemKey)}
        />
      ))}

      <div className="flex flex-wrap items-end gap-3">
        <KindSelect
          id={`${id}-add-type`}
          text="Type of the new criterion"
          value={kindToAdd}
          onChange={setKindToAdd}
          disabled={isDisabled}
        />
        <button
          id={`${id}-add`}
          type="button"
          disabled={isDisabled}
          onClick={addCriterion}
          className={addButtonClass}
        >
          Add criterion
        </button>
      </div>

      {props.onTest !== undefined && (
        <RubricTest
          id={`${id}-test`}
          value={value}
          onTest={props.onTest}
          samples={props.testSamples}
          disabled={isDisabled}
          announce={announce}
          issuesShown={showIssues}
        />
      )}

      {publishedRubric !== undefined && (
        <PublishedChanges
          id={`${id}-changes`}
          comparison={comparison}
          issuesShown={showIssues}
        />
      )}

      <div ref={regionRef} id={announcementsId} aria-live="polite" className="sr-only">
        {announcement.text !== "" && (
          <p key={announcement.key}>{announcement.text}</p>
        )}
      </div>
    </>
  );

  const rootProps = {
    "data-slot": "rubric-builder",
    "aria-labelledby": headingId,
    onMouseDown: handleMouseDown,
    onClick: handleClick,
    onFocus: (event: FocusEvent<HTMLElement>) => {
      focusInQuestion.current =
        event.target.closest('[data-slot="rubric-builder-confirm"]') !== null;
    },
    className: cn(
      "@container rounded-xl border bg-card text-card-foreground",
      className,
    ),
  };
  const innerClass = "space-y-5 p-4 @min-[40rem]:p-6";

  if (!isForm) {
    return (
      <section {...rootProps} onKeyDown={stopHeldEnter}>
        <div className={innerClass}>{body}</div>
      </section>
    );
  }

  return (
    <form
      // Before React has loaded, the browser would send the answers in the
      // page's address. Outside a dialog, this makes its submit do nothing.
      method="dialog"
      {...rootProps}
      noValidate
      onSubmit={handleSubmit}
      onKeyDown={handleKeyDown}
    >
      <div className={innerClass}>
        {body}

        {status === "error" && !externalSubmitting && (
          <p role="alert" className="text-sm text-destructive">
            Couldn&apos;t save the rubric. Your changes are still here.
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
          <div className="space-y-1">
            {issues.length > 0 && (
              // The list is at the top, which can be a long way from here.
              <button
                id={saveNoteId}
                type="button"
                onClick={(event) =>
                  event.currentTarget.ownerDocument
                    .getElementById(problemsId)
                    ?.focus()
                }
                className={cn(
                  "min-h-11 rounded-md py-2 text-left text-sm text-destructive underline underline-offset-4",
                  focusRing,
                )}
              >
                Not saved. See the problems at the top.
              </button>
            )}
            <p className="text-xs text-muted-foreground">
              Ctrl / Cmd + Enter to save
            </p>
          </div>
          <button
            ref={submitRef}
            type="submit"
            disabled={isDisabled}
            aria-describedby={issues.length > 0 ? saveNoteId : undefined}
            className={cn(
              "min-h-11 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50",
              focusRing,
            )}
          >
            {isSaving ? "Saving…" : "Save rubric"}
          </button>
        </div>
      </div>
    </form>
  );
}
