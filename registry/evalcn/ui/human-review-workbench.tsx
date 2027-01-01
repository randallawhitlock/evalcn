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

import { useEffect, useLayoutEffect, useRef, useState } from "react";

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
  type RubricCriterion,
  type RubricScorerDecision,
  type RubricScorerValue,
} from "./rubric-scorer-scoring";

export interface WorkbenchPairItem extends ReviewQueueItem {
  kind: "pairwise";
  id: string;
  /**
   * Identifies this version of the item's content: its prompt, responses and
   * criteria. Change it whenever any of them change. A draft belongs to one
   * revision.
   */
  revision: string;
  title?: string | undefined;
  prompt?: string | undefined;
  responseA: CompareResponse;
  responseB: CompareResponse;
  criteria?: readonly PairwiseCriterion[] | undefined;
  requireRationale?: boolean | undefined;
}

export interface WorkbenchRubricItem extends ReviewQueueItem {
  kind: "rubric";
  id: string;
  /**
   * Identifies this version of the item's content: its prompt, response and
   * rubric. Change it whenever any of them change. A draft belongs to one
   * revision.
   */
  revision: string;
  prompt?: string | undefined;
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

/**
 * `revision` is the saved item's, so a backend can reject a judgment made
 * against content it has since replaced.
 */
export type WorkbenchJudgment =
  | {
      itemId: string;
      revision: string;
      kind: "pairwise";
      decision: PairwiseDecision;
    }
  | {
      itemId: string;
      revision: string;
      kind: "rubric";
      decision: RubricScorerDecision;
    };

const UNSUPPORTED_KIND =
  "This item's kind isn't supported, so it can't be saved.";
const NO_REVISION = "This item has no revision, so it can't be saved.";
const NO_RESPONSE =
  "A response in this item is missing, or has no valid id or text, so the item can't be saved.";
const SAME_RESPONSE =
  "Both responses in this pair have the same id, so it can't be saved.";
const NO_RUBRIC = "This item has no rubric, so it can't be saved.";

/** Untyped data can carry any revision, so this checks the type too. */
function hasRevision(item: WorkbenchItem): boolean {
  const revision: unknown = item.revision;
  return typeof revision === "string" && revision.trim() !== "";
}

/** Untyped data can leave out a part of an item that the types require. */
function isMissing(part: object | null | undefined): boolean {
  return typeof part !== "object" || part === null;
}

/**
 * Whether a judgment can be tied to this response, and its text shown. Empty
 * text is fine: the components say that the response is empty.
 */
function isUsableResponse(response: WorkbenchRubricItem["response"]): boolean {
  if (isMissing(response)) return false;
  const { id, content }: { id: unknown; content: unknown } = response;
  return typeof id === "string" && id.trim() !== "" && typeof content === "string";
}

/**
 * Why the workbench can't take a judgment for this item at all, or null when
 * it can. An unsupported kind comes first: such an item has no revision to
 * speak of.
 */
function itemProblem(item: WorkbenchItem): string | null {
  // Untyped data can carry any other kind.
  if (item.kind !== "pairwise" && item.kind !== "rubric") return UNSUPPORTED_KIND;
  if (!hasRevision(item)) return NO_REVISION;
  if (item.kind === "pairwise") {
    const { responseA, responseB } = item;
    if (!isUsableResponse(responseA) || !isUsableResponse(responseB)) {
      return NO_RESPONSE;
    }
    return responseA.id === responseB.id ? SAME_RESPONSE : null;
  }
  if (!isUsableResponse(item.response)) return NO_RESPONSE;
  if (isMissing(item.rubric) || !Array.isArray(item.rubric.criteria)) {
    return NO_RUBRIC;
  }
  return null;
}

export function emptyWorkbenchDraft(item: WorkbenchItem): WorkbenchDraft {
  return item.kind === "pairwise"
    ? { kind: "pairwise", value: null, rationale: "", criteriaValues: {} }
    : { kind: "rubric", value: {} };
}

/** "A", "A and B", "A, B and C", with the first letter capitalized. */
function stillNeedsAnAnswer(parts: readonly string[]): string {
  const last = parts.slice(-1).join("");
  const list =
    parts.length === 1 ? last : `${parts.slice(0, -1).join(", ")} and ${last}`;
  const sentence = `${list.charAt(0).toUpperCase()}${list.slice(1)}`;
  return `${sentence} still ${parts.length === 1 ? "needs" : "need"} an answer.`;
}

/**
 * A draft of the other kind counts as no draft. An item the workbench can't
 * take a judgment for, such as one without a revision, is never complete.
 */
export function getWorkbenchCompletion(
  item: WorkbenchItem,
  draft: WorkbenchDraft | undefined,
): ReviewCompletion {
  const problem = itemProblem(item);
  if (problem !== null) return { complete: false, message: problem };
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
  // itemProblem has already caught any other kind; this satisfies the types.
  return { complete: false, message: UNSUPPORTED_KIND };
}

/**
 * null while incomplete or invalid, or when the workbench can't take a
 * judgment for the item, such as one without a revision. A draft
 * of the other kind counts as no draft, as in getWorkbenchCompletion.
 */
export function getWorkbenchJudgment(
  item: WorkbenchItem,
  draft: WorkbenchDraft | undefined,
): WorkbenchJudgment | null {
  if (itemProblem(item) !== null) return null;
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
      : { itemId: item.id, revision: item.revision, kind: "pairwise", decision };
  }
  if (item.kind === "rubric") {
    // The same fallback as getWorkbenchCompletion: no draft is no answers.
    const own = draft?.kind === "rubric" ? draft.value : {};
    const decision = getRubricScorerDecision(item.rubric, own, {
      responseId: item.response.id,
    });
    return decision === null
      ? null
      : { itemId: item.id, revision: item.revision, kind: "rubric", decision };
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
 * What a draft belongs to: the item's kind and revision, and, as an extra
 * guard, its response ids, its rubric id and its criterion ids in order. null
 * for an item the workbench can't take a judgment for.
 */
function draftIdentity(item: WorkbenchItem): string | null {
  if (itemProblem(item) !== null) return null;
  if (item.kind === "pairwise") {
    return JSON.stringify([
      item.kind,
      item.revision,
      item.responseA.id,
      item.responseB.id,
      // Untyped data can hold criteria that aren't a list, or a missing
      // criterion, which the comparison reports. null keeps an answer given
      // while that shows from counting once the criteria are fixed.
      item.criteria === undefined || Array.isArray(item.criteria)
        ? (item.criteria ?? []).map(
            (criterion: PairwiseCriterion | null) => criterion?.id ?? null,
          )
        : null,
    ]);
  }
  if (item.kind === "rubric") {
    return JSON.stringify([
      item.kind,
      item.revision,
      item.rubric.id,
      item.response.id,
      // Untyped data can hold a missing criterion, which the scorer reports.
      item.rubric.criteria.map(
        (criterion: RubricCriterion | null) => criterion?.id ?? null,
      ),
    ]);
  }
  return null;
}

/** Each item's id, with the identity a draft for it must have. */
function identitiesOf(
  items: readonly WorkbenchItem[],
): ReadonlyMap<string, string | null> {
  return new Map(items.map((item) => [item.id, draftIdentity(item)] as const));
}

/**
 * The entries whose item is still in `identities` with the same identity, or
 * the same map when every entry is current.
 */
function keepCurrent<V>(
  entries: ReadonlyMap<string, V>,
  identities: ReadonlyMap<string, string | null>,
  identityOf: (entry: V) => string,
): ReadonlyMap<string, V> {
  let next: Map<string, V> | null = null;
  for (const [id, entry] of entries) {
    if (identities.get(id) === identityOf(entry)) continue;
    next ??= new Map(entries);
    next.delete(id);
  }
  return next ?? entries;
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
  label?: string | undefined;
  items: readonly WorkbenchItem[];
  activeId: string | null;
  onActiveIdChange: (id: string, reason: ReviewNavigationReason) => void;
  statuses: ReviewStatuses;
  /** Receives the judgment for the item that was saved. A rejection keeps the draft. */
  onSaveJudgment: (judgment: WorkbenchJudgment) => void | Promise<void>;
  onError?: ((error: unknown, itemId: string) => void) | undefined;
  onUndo?: ((entry: ReviewUndoEntry) => void) | undefined;
  blind?: boolean | undefined;
  showDiff?: boolean | undefined;
  shortcuts?: boolean | ReviewShortcuts | undefined;
  disabled?: boolean | undefined;
  submitting?: boolean | undefined;
  className?: string | undefined;
} & (
  | {
      flagged: readonly string[];
      onFlaggedChange: (id: string, flagged: boolean) => void;
    }
  | { flagged?: undefined; onFlaggedChange?: undefined }
) &
  ({ onSkip: (id: string) => void } | { onSkip?: undefined });

/**
 * Review Queue as the one form, with Pairwise Compare or Rubric Scorer in
 * embedded mode for each item. Drafts live here, keyed by item id, and each
 * belongs to the item's id and revision when it was started.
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

  // Maps, never plain objects, so an id such as "constructor" is safe.
  const [drafts, setDrafts] = useState<ReadonlyMap<string, DraftRecord>>(
    () => new Map(),
  );
  /** Ids edited since their last successful save, with the identity edited. */
  const [changed, setChanged] = useState<ReadonlyMap<string, string>>(
    () => new Map(),
  );
  /**
   * The draft each item was last saved from, for Discard to go back to. It is
   * read and written only in event handlers and effects, never during render.
   */
  const savedRef = useRef<Map<string, DraftRecord>>(new Map());
  /**
   * The record each in-flight save started from. The cleanup below drops it
   * with the item's other records, so a save that outlives its item's place
   * in `items`, or its identity, can tell, even if the item has come back.
   */
  const savingRef = useRef<Map<string, DraftRecord>>(new Map());
  /** The latest committed items, for a save that resolves later to check. */
  const itemsRef = useRef(items);

  // A layout effect, so there is no gap after a commit in which a resolving
  // save could still read the previous items.
  useLayoutEffect(() => {
    itemsRef.current = items;
  }, [items]);

  // A draft lasts only while its item stays in `items` with the same identity.
  // Whenever `items` changes, every record of an item that left or changed
  // identity is dropped for good, so it can't come back with the old revision
  // or the item. State is dropped here, during the render that brings the new
  // items, and the refs in the effect below, once that render is committed. If
  // `items` goes from A to B and back to A within one render batch, this never
  // sees B, and the draft made for A stays.
  const [checkedItems, setCheckedItems] = useState(items);
  if (items !== checkedItems) {
    setCheckedItems(items);
    const identities = identitiesOf(items);
    setDrafts((current) =>
      keepCurrent(current, identities, (record) => record.identity),
    );
    setChanged((current) =>
      keepCurrent(current, identities, (identity) => identity),
    );
  }

  useEffect(() => {
    const identities = identitiesOf(items);
    for (const records of [savedRef.current, savingRef.current]) {
      for (const [id, record] of records) {
        if (identities.get(id) !== record.identity) records.delete(id);
      }
    }
  }, [items]);

  /**
   * A stale draft, one started for another revision, other responses, another
   * rubric, other criteria or another kind, is ignored: the item starts over,
   * and the stale draft is never sent.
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
    setChanged((current) => new Map(current).set(item.id, identity));
  }

  /** Ends an in-flight save, and says whether its item stayed current throughout. */
  function finishSaving(id: string, record: DraftRecord): boolean {
    const stayed = savingRef.current.get(id) === record;
    if (stayed) savingRef.current.delete(id);
    return stayed;
  }

  /**
   * Forgets the item's unsaved mark. With `identity`, only if the mark is for
   * that identity, so a save never clears an edit made for other content.
   */
  function clearChanged(id: string, identity?: string) {
    setChanged((current) => {
      if (!current.has(id)) return current;
      if (identity !== undefined && current.get(id) !== identity) return current;
      const next = new Map(current);
      next.delete(id);
      return next;
    });
  }

  /**
   * Goes back to the answers last saved for the item's current revision, or
   * to no answers when there are none.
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
        // An item the reviewer never touched has no record: it saves as no
        // answers, which is complete when nothing in it is required.
        const identity = draftIdentity(item);
        const record =
          matchingRecord(drafts, item) ??
          (identity === null
            ? undefined
            : { draft: emptyWorkbenchDraft(item), identity });
        const judgment = getWorkbenchJudgment(item, record?.draft);
        if (record === undefined || judgment === null) {
          throw new Error(`Item "${item.id}" has no complete judgment to save.`);
        }
        // One save per item can be in flight, so the id is enough of a key.
        savingRef.current.set(item.id, record);
        try {
          await onSaveJudgment(judgment);
        } catch (error) {
          finishSaving(item.id, record);
          throw error;
        }
        // Keep the record for Discard only if the item stayed in `items` with
        // the identity the save started from, and is still there now.
        const stayed = finishSaving(item.id, record);
        const latest = itemsRef.current.find(
          (candidate) => candidate.id === item.id,
        );
        if (
          stayed &&
          latest !== undefined &&
          draftIdentity(latest) === record.identity
        ) {
          savedRef.current.set(item.id, record);
        }
        clearChanged(item.id, record.identity);
      }}
      isDirty={(item) => draftFor(item) !== undefined && changed.has(item.id)}
      onDraftDiscard={discard}
      renderItem={(item, context) => {
        const problem = itemProblem(item);
        if (problem !== null) return <p role="alert">{problem}</p>;
        const draft = draftFor(item) ?? emptyWorkbenchDraft(item);
        // A fresh component per item and revision, so nothing it holds itself,
        // such as text typed into a number input, shows on the next item.
        const itemKey = JSON.stringify([item.id, item.revision]);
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
            <PairwiseCompare key={itemKey} {...shared} />
          ) : (
            <PairwiseCompare
              key={itemKey}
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
              key={itemKey}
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
        return <p role="alert">{UNSUPPORTED_KIND}</p>;
      }}
    />
  );
}
