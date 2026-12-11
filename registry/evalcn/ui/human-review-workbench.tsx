"use client";

/**
 * Human Review Workbench, from evalcn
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

import { useRef, useState } from "react";

import {
  getPairwiseCompletion,
  getPairwiseDecision,
  PairwiseCompare,
  type CompareResponse,
  type PairwiseCriteriaValues,
  type PairwiseCriterion,
  type PairwiseDecision,
  type Preference,
} from "./pairwise-compare";
import {
  ReviewQueue,
  type ReviewCompletion,
  type ReviewNavigationReason,
  type ReviewQueueItem,
  type ReviewShortcuts,
  type ReviewStatuses,
  type ReviewUndoEntry,
} from "./review-queue";
import { RubricScorer, type RubricResponse } from "./rubric-scorer";
import {
  getRubricScorerCompletion,
  getRubricScorerDecision,
  type Rubric,
  type RubricScorerDecision,
  type RubricScorerValue,
} from "./rubric-scorer-scoring";

export interface WorkbenchPairItem extends ReviewQueueItem {
  kind: "pairwise";
  id: string;
  title?: string;
  prompt?: string;
  responseA: CompareResponse;
  responseB: CompareResponse;
  criteria?: readonly PairwiseCriterion[];
  requireRationale?: boolean;
}

export interface WorkbenchRubricItem extends ReviewQueueItem {
  kind: "rubric";
  id: string;
  prompt?: string;
  response: RubricResponse;
  rubric: Rubric;
}

export type WorkbenchItem = WorkbenchPairItem | WorkbenchRubricItem;

export type WorkbenchDraft =
  | {
      kind: "pairwise";
      value: Preference | null;
      rationale: string;
      criteriaValues: PairwiseCriteriaValues;
    }
  | { kind: "rubric"; value: RubricScorerValue };

export type WorkbenchJudgment =
  | { itemId: string; kind: "pairwise"; decision: PairwiseDecision }
  | { itemId: string; kind: "rubric"; decision: RubricScorerDecision };

export function emptyWorkbenchDraft(item: WorkbenchItem): WorkbenchDraft {
  return item.kind === "pairwise"
    ? { kind: "pairwise", value: null, rationale: "", criteriaValues: {} }
    : { kind: "rubric", value: {} };
}

/** "A", "A and B", "A, B and C", with the first letter capitalized. */
function stillNeedsAnAnswer(parts: readonly string[]): string {
  const list =
    parts.length === 1
      ? parts[0]
      : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
  const sentence = `${list.charAt(0).toUpperCase()}${list.slice(1)}`;
  return `${sentence} still ${parts.length === 1 ? "needs" : "need"} an answer.`;
}

/** A draft of the other kind counts as no draft. */
export function getWorkbenchCompletion(
  item: WorkbenchItem,
  draft: WorkbenchDraft | undefined,
): ReviewCompletion {
  if (item.kind === "pairwise") {
    const own = draft?.kind === "pairwise" ? draft : undefined;
    const completion = getPairwiseCompletion({
      value: own?.value ?? null,
      rationale: own?.rationale ?? "",
      requireRationale: item.requireRationale,
      criteria: item.criteria,
      criteriaValues: own?.criteriaValues,
    });
    if (completion.errors.length > 0) {
      return {
        complete: false,
        message: "This pair's criteria are invalid, so it can't be saved.",
      };
    }
    if (completion.complete) return { complete: true };
    const parts = completion.missing.map((field) => {
      if (field === "overall") return "the overall preference";
      if (field === "rationale") return "the rationale";
      const id = field.slice("criterion:".length);
      return item.criteria?.find((criterion) => criterion.id === id)?.label ?? id;
    });
    return { complete: false, message: stillNeedsAnAnswer(parts) };
  }
  if (item.kind === "rubric") {
    const own = draft?.kind === "rubric" ? draft.value : {};
    const completion = getRubricScorerCompletion(item.rubric, own);
    switch (completion.status) {
      case "complete":
        return { complete: true };
      case "invalid-rubric":
        return {
          complete: false,
          message: "This rubric is invalid, so it can't be saved.",
        };
      case "invalid-answers":
        return {
          complete: false,
          message: "Some answers don't fit this rubric. Change them to save.",
        };
      case "incomplete": {
        const parts = completion.unscored.map(
          (id) =>
            item.rubric.criteria.find((criterion) => criterion.id === id)
              ?.label ?? id,
        );
        return { complete: false, message: stillNeedsAnAnswer(parts) };
      }
      default: {
        // A new completion status must be handled above before this compiles.
        const unhandled: never = completion;
        throw new Error(`Unhandled rubric completion: ${JSON.stringify(unhandled)}`);
      }
    }
  }
  // Untyped data can carry any other kind.
  return {
    complete: false,
    message: "This item's kind isn't supported, so it can't be saved.",
  };
}

/** null while incomplete or invalid, or when the draft's kind doesn't match. */
export function getWorkbenchJudgment(
  item: WorkbenchItem,
  draft: WorkbenchDraft | undefined,
): WorkbenchJudgment | null {
  if (item.kind === "pairwise" && draft?.kind === "pairwise") {
    const decision = getPairwiseDecision({
      value: draft.value,
      rationale: draft.rationale,
      requireRationale: item.requireRationale,
      criteria: item.criteria,
      criteriaValues: draft.criteriaValues,
      responseA: item.responseA,
      responseB: item.responseB,
    });
    return decision === null
      ? null
      : { itemId: item.id, kind: "pairwise", decision };
  }
  if (item.kind === "rubric" && draft?.kind === "rubric") {
    const decision = getRubricScorerDecision(item.rubric, draft.value, {
      responseId: item.response.id,
    });
    return decision === null
      ? null
      : { itemId: item.id, kind: "rubric", decision };
  }
  return null;
}

type PairDraft = Extract<WorkbenchDraft, { kind: "pairwise" }>;

/** A draft and the item content it was started for. */
interface DraftRecord {
  draft: WorkbenchDraft;
  identity: string;
}

/**
 * What a draft belongs to: the item's kind, its response ids, its rubric id
 * and its criterion ids in order. null for a kind the workbench can't show.
 */
function draftIdentity(item: WorkbenchItem): string | null {
  if (item.kind === "pairwise") {
    return JSON.stringify([
      item.kind,
      item.responseA.id,
      item.responseB.id,
      (item.criteria ?? []).map((criterion) => criterion.id),
    ]);
  }
  if (item.kind === "rubric") {
    return JSON.stringify([
      item.kind,
      item.rubric.id,
      item.response.id,
      item.rubric.criteria.map((criterion) => criterion.id),
    ]);
  }
  return null;
}

/** The item's record, unless it was started for other content and is stale. */
function matchingRecord(
  records: ReadonlyMap<string, DraftRecord>,
  item: WorkbenchItem,
): DraftRecord | undefined {
  const record = records.get(item.id);
  return record !== undefined && record.identity === draftIdentity(item)
    ? record
    : undefined;
}

export type HumanReviewWorkbenchProps = {
  /** Names the queue. Defaults to "Human review". */
  label?: string;
  items: readonly WorkbenchItem[];
  activeId: string | null;
  onActiveIdChange: (id: string, reason: ReviewNavigationReason) => void;
  statuses: ReviewStatuses;
  /** Receives the judgment for the item that was saved. A rejection keeps the draft. */
  onSaveJudgment: (judgment: WorkbenchJudgment) => void | Promise<void>;
  onError?: (error: unknown, itemId: string) => void;
  onUndo?: (entry: ReviewUndoEntry) => void;
  blind?: boolean;
  showDiff?: boolean;
  shortcuts?: boolean | ReviewShortcuts;
  disabled?: boolean;
  submitting?: boolean;
  className?: string;
} & (
  | {
      flagged: readonly string[];
      onFlaggedChange: (id: string, flagged: boolean) => void;
    }
  | { flagged?: never; onFlaggedChange?: never }
) &
  ({ onSkip: (id: string) => void } | { onSkip?: never });

/**
 * Review Queue as the one form, with Pairwise Compare or Rubric Scorer in
 * embedded mode for each item. Drafts live here, keyed by item id, and each
 * belongs to the responses and rubric its item showed when it was started.
 */
export function HumanReviewWorkbench(props: HumanReviewWorkbenchProps) {
  const {
    label = "Human review",
    items,
    onSaveJudgment,
    blind,
    showDiff,
    ...rest
  } = props;

  // Maps and a Set, never plain objects, so an id such as "constructor" is safe.
  const [drafts, setDrafts] = useState<ReadonlyMap<string, DraftRecord>>(
    () => new Map(),
  );
  /** Ids edited since their last successful save. */
  const [changed, setChanged] = useState<ReadonlySet<string>>(() => new Set());
  /**
   * The draft each item was last saved from, for Discard to go back to. It is
   * read and written only in event handlers, never during render.
   */
  const savedRef = useRef<Map<string, DraftRecord>>(new Map());

  /**
   * A stale draft, one started for other responses, another rubric, other
   * criteria or another kind, is ignored: the item starts over, and the
   * stale draft is never sent.
   */
  function draftFor(item: WorkbenchItem): WorkbenchDraft | undefined {
    return matchingRecord(drafts, item)?.draft;
  }

  /** Changes the latest draft, never a copy taken at render time. */
  function updateDraft(
    item: WorkbenchItem,
    change: (draft: WorkbenchDraft) => WorkbenchDraft,
  ) {
    const identity = draftIdentity(item);
    if (identity === null) return;
    setDrafts((current) => {
      const draft =
        matchingRecord(current, item)?.draft ?? emptyWorkbenchDraft(item);
      return new Map(current).set(item.id, { draft: change(draft), identity });
    });
    setChanged((current) => new Set(current).add(item.id));
  }

  function clearChanged(id: string) {
    setChanged((current) => {
      if (!current.has(id)) return current;
      const next = new Set(current);
      next.delete(id);
      return next;
    });
  }

  /**
   * Goes back to the answers last saved for what the item shows now, or to
   * no answers when there are none.
   */
  function discard(id: string) {
    const item = items.find((candidate) => candidate.id === id);
    const saved =
      item === undefined ? undefined : matchingRecord(savedRef.current, item);
    setDrafts((current) => {
      if (saved === undefined && !current.has(id)) return current;
      const next = new Map(current);
      if (saved === undefined) next.delete(id);
      else next.set(id, saved);
      return next;
    });
    clearChanged(id);
  }

  return (
    <ReviewQueue<WorkbenchItem>
      {...rest}
      label={label}
      items={items}
      getCompletion={(item) => getWorkbenchCompletion(item, draftFor(item))}
      onComplete={async (item) => {
        const record = matchingRecord(drafts, item);
        const judgment = getWorkbenchJudgment(item, record?.draft);
        if (record === undefined || judgment === null) {
          throw new Error(`Item "${item.id}" has no complete judgment to save.`);
        }
        await onSaveJudgment(judgment);
        savedRef.current.set(item.id, record);
        clearChanged(item.id);
      }}
      isDirty={(item) => draftFor(item) !== undefined && changed.has(item.id)}
      onDraftDiscard={discard}
      renderItem={(item, context) => {
        const draft = draftFor(item) ?? emptyWorkbenchDraft(item);
        if (item.kind === "pairwise" && draft.kind === "pairwise") {
          // The latest draft of a pair is always a pair draft; the check narrows the type.
          const updatePair = (change: (current: PairDraft) => PairDraft) =>
            updateDraft(item, (current) =>
              current.kind === "pairwise" ? change(current) : current,
            );
          const shared = {
            mode: "embedded",
            title: item.title,
            prompt: item.prompt,
            responseA: item.responseA,
            responseB: item.responseB,
            value: draft.value,
            onValueChange: (value: Preference | null) =>
              updatePair((current) => ({ ...current, value })),
            rationale: draft.rationale,
            onRationaleChange: (rationale: string) =>
              updatePair((current) => ({ ...current, rationale })),
            blind,
            showDiff,
            requireRationale: item.requireRationale,
            showValidation: context.showValidation,
            disabled: context.disabled,
          } as const;
          return item.criteria === undefined ? (
            <PairwiseCompare {...shared} />
          ) : (
            <PairwiseCompare
              {...shared}
              criteria={item.criteria}
              criteriaValues={draft.criteriaValues}
              onCriteriaValuesChange={(criteriaValues) =>
                updatePair((current) => ({ ...current, criteriaValues }))
              }
            />
          );
        }
        if (item.kind === "rubric" && draft.kind === "rubric") {
          return (
            <RubricScorer
              mode="embedded"
              rubric={item.rubric}
              prompt={item.prompt}
              // A copy, so the item is never changed. The heading falls back to "Response".
              response={blind ? { ...item.response, label: undefined } : item.response}
              value={draft.value}
              onValueChange={(value) =>
                updateDraft(item, () => ({ kind: "rubric", value }))
              }
              showValidation={context.showValidation}
              disabled={context.disabled}
            />
          );
        }
        return (
          <p role="alert">
            This item&apos;s kind isn&apos;t supported, so it can&apos;t be saved.
          </p>
        );
      }}
    />
  );
}
