"use client";

import { useId, useMemo, useState } from "react";

import {
  getPairwiseCompletion,
  getPairwiseDecision,
  PairwiseCompare,
  type PairwiseDecision,
  type Preference,
} from "@/registry/evalcn/ui/pairwise-compare";
import {
  ReviewQueue,
  type ReviewStatuses,
  type ReviewUndoEntry,
} from "@/registry/evalcn/ui/review-queue";
import { createFakeReviewBackend } from "@/fixtures/fake-review-backend";
import {
  reviewQueueFixtures,
  reviewQueueStatusFixtures,
} from "@/fixtures/review-items";

interface Draft {
  value: Preference | null;
  rationale: string;
}

const emptyDraft: Draft = { value: null, rationale: "" };

const startStates = [
  { id: "fresh", label: "Fresh: nothing reviewed yet" },
  { id: "partly-done", label: "Partly done: some completed, one skipped" },
  { id: "finished", label: "Finished: every item completed" },
] as const;

const controlClass =
  "min-h-11 w-full rounded-md border border-input bg-card px-3 text-[0.9375rem]";

const secondaryButtonClass =
  "inline-flex min-h-11 items-center rounded-md border border-input bg-card px-4 text-sm font-semibold hover:bg-muted";

function SyntheticNote() {
  return (
    <p className="max-w-[75ch] text-sm text-muted-foreground">
      <strong className="font-semibold text-foreground">Synthetic data.</strong>{" "}
      The prompts and responses are invented for this demo, and the save is a
      fake backend that waits a moment and always succeeds unless you ask it to
      fail. Nothing here is real model output or a benchmark result.
    </p>
  );
}

/**
 * One review session with its own active item, statuses, flags and drafts.
 * The parent keys it by start state and reset count, so a new key starts it
 * fresh.
 */
function ReviewRun({
  initialStatuses,
  shortcuts,
  failSecondItem,
}: {
  initialStatuses: ReviewStatuses;
  shortcuts: boolean;
  failSecondItem: boolean;
}) {
  const items = reviewQueueFixtures;
  const [activeId, setActiveId] = useState<string | null>(items[0].id);
  const [statuses, setStatuses] = useState<ReviewStatuses>(initialStatuses);
  const [flagged, setFlagged] = useState<readonly string[]>([]);
  const [drafts, setDrafts] = useState<Readonly<Record<string, Draft>>>({});
  const [saved, setSaved] = useState<Readonly<Record<string, Draft>>>({});
  const [decision, setDecision] = useState<PairwiseDecision | null>(null);

  const backend = useMemo(
    () =>
      createFakeReviewBackend({
        delayMs: 400,
        failIds: new Set(failSecondItem ? [items[1].id] : []),
      }),
    [failSecondItem, items]
  );

  const draftOf = (id: string): Draft => drafts[id] ?? emptyDraft;

  function setDraft(id: string, next: Draft) {
    setDrafts((current) => ({ ...current, [id]: next }));
  }

  function setStatus(id: string, status: "completed" | "skipped" | undefined) {
    setStatuses((current) => ({ ...current, [id]: status }));
  }

  function handleUndo(entry: ReviewUndoEntry) {
    // The queue reverts a skip locally. Clearing the status is the app's job.
    if (entry.action === "skip") setStatus(entry.itemId, undefined);
  }

  return (
    <div className="space-y-4">
      <ReviewQueue
        label="Synthetic review queue"
        items={items}
        activeId={activeId}
        onActiveIdChange={(id) => setActiveId(id)}
        statuses={statuses}
        flagged={flagged}
        onFlaggedChange={(id, next) =>
          setFlagged((current) =>
            next
              ? [...current.filter((item) => item !== id), id]
              : current.filter((item) => item !== id)
          )
        }
        onSkip={(id) => setStatus(id, "skipped")}
        onUndo={handleUndo}
        shortcuts={shortcuts}
        isDirty={(item) => {
          const draft = draftOf(item.id);
          const base = saved[item.id] ?? emptyDraft;
          return (
            draft.value !== base.value || draft.rationale !== base.rationale
          );
        }}
        onDraftDiscard={(id) => setDraft(id, saved[id] ?? emptyDraft)}
        getCompletion={(item) => {
          const draft = draftOf(item.id);
          return getPairwiseCompletion({
            value: draft.value,
            rationale: draft.rationale,
          }).complete
            ? { complete: true }
            : { complete: false, message: "Choose a preference to save." };
        }}
        onComplete={async (item) => {
          const draft = draftOf(item.id);
          const next = getPairwiseDecision({
            value: draft.value,
            rationale: draft.rationale,
            responseA: item.responseA,
            responseB: item.responseB,
          });
          await backend.save(item.id);
          setSaved((current) => ({ ...current, [item.id]: draft }));
          setStatus(item.id, "completed");
          setDecision(next);
        }}
        renderItem={(item, context) => {
          const draft = draftOf(item.id);
          return (
            <PairwiseCompare
              mode="embedded"
              title={`${item.title} (Interactive demo)`}
              prompt={item.prompt}
              responseA={item.responseA}
              responseB={item.responseB}
              value={draft.value}
              onValueChange={(value) => setDraft(item.id, { ...draft, value })}
              rationale={draft.rationale}
              onRationaleChange={(rationale) =>
                setDraft(item.id, { ...draft, rationale })
              }
              showValidation={context.showValidation}
              disabled={context.disabled}
            />
          );
        }}
      />

      <div className="space-y-2">
        <h3 className="text-sm font-semibold">Last saved decision</h3>
        <pre className="rounded-lg border bg-muted p-4 font-mono text-[0.8125rem] leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">
          {decision === null ? "Nothing saved yet." : JSON.stringify(decision, null, 2)}
        </pre>
      </div>
    </div>
  );
}

export function ReviewQueueDemo() {
  const selectId = useId();
  const [startId, setStartId] = useState<string>(startStates[0].id);
  const [resetCount, setResetCount] = useState(0);
  const [shortcuts, setShortcuts] = useState(false);
  const [failSecondItem, setFailSecondItem] = useState(false);

  const initialStatuses = reviewQueueStatusFixtures[startId] ?? {};

  return (
    <div className="space-y-6">
      <SyntheticNote />

      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <div className="min-w-60 flex-1 space-y-1.5">
          <label htmlFor={selectId} className="text-sm font-semibold">
            Starting state
          </label>
          <select
            id={selectId}
            className={controlClass}
            value={startId}
            onChange={(event) => {
              setStartId(event.target.value);
              setResetCount((count) => count + 1);
            }}
          >
            {startStates.map((state) => (
              <option key={state.id} value={state.id}>
                {state.label}
              </option>
            ))}
          </select>
        </div>

        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={shortcuts}
            onChange={(event) => setShortcuts(event.target.checked)}
          />
          Keyboard shortcuts (J, K, S, F, Z)
        </label>

        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={failSecondItem}
            onChange={(event) => setFailSecondItem(event.target.checked)}
          />
          Fail the save of item 2
        </label>

        <button
          type="button"
          className={secondaryButtonClass}
          onClick={() => setResetCount((count) => count + 1)}
        >
          Reset
        </button>
      </div>

      <ReviewRun
        key={`${startId}-${resetCount}`}
        initialStatuses={initialStatuses}
        shortcuts={shortcuts}
        failSecondItem={failSecondItem}
      />
    </div>
  );
}
