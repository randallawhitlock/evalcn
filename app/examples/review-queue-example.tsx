"use client";

import { useEffect, useMemo, useState } from "react";

import {
  getPairwiseCompletion,
  getPairwiseDecision,
  PairwiseCompare,
  type Preference,
  type PairwiseDecision,
} from "../../registry/evalcn/ui/pairwise-compare";
import {
  ReviewQueue,
  type ReviewStatuses,
  type ReviewUndoEntry,
} from "../../registry/evalcn/ui/review-queue";
import { createFakeReviewBackend } from "../../fixtures/fake-review-backend";
import type { ReviewFixtureItem } from "../../fixtures/types";

export interface ReviewQueueExampleProps {
  items: readonly ReviewFixtureItem[];
  initialStatuses: ReviewStatuses;
  /** Container width in pixels, or null to fill the available width. */
  width: number | null;
  /** Turn the focus-scoped shortcuts on. */
  shortcuts: boolean;
  /** Item ids whose save the fake backend rejects. */
  failIds: readonly string[];
  /** Pass `isDirty`, so leaving an item with an unsaved draft asks first. */
  trackDirty: boolean;
  /** Use a label and a not-complete message with no place to break. */
  longText: boolean;
  /** Add a control of the consumer's own to each item. */
  plusButton: boolean;
}

interface Draft {
  value: Preference | null;
  rationale: string;
}

const emptyDraft: Draft = { value: null, rationale: "" };

/** Short enough for fast tests, long enough to see the saving state. */
const backendDelayMs = 80;

/**
 * Controlled host for Review Queue in the end-to-end test harness. It owns
 * the active id, statuses, flags and per-item drafts, as a consumer would,
 * renders each item with Pairwise Compare in embedded mode, and prints the
 * decisions the fake backend saved as JSON for tests to read.
 */
export function ReviewQueueExample({
  items,
  initialStatuses,
  width,
  shortcuts,
  failIds,
  trackDirty,
  longText,
  plusButton,
}: ReviewQueueExampleProps) {
  const [activeId, setActiveId] = useState<string | null>(items[0]?.id ?? null);
  const [statuses, setStatuses] = useState<ReviewStatuses>(initialStatuses);
  const [flagged, setFlagged] = useState<readonly string[]>([]);
  const [drafts, setDrafts] = useState<Readonly<Record<string, Draft>>>({});
  const [saved, setSaved] = useState<Readonly<Record<string, Draft>>>({});
  const [decisions, setDecisions] = useState<readonly PairwiseDecision[]>([]);

  const [presses, setPresses] = useState(0);

  // Lets tests wait for hydration before they interact with the controls.
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);

  const backend = useMemo(
    () =>
      createFakeReviewBackend({
        delayMs: backendDelayMs,
        failIds: new Set(failIds),
      }),
    [failIds]
  );

  const draftOf = (id: string): Draft => drafts[id] ?? emptyDraft;

  function setDraft(id: string, next: Draft) {
    setDrafts((current) => ({ ...current, [id]: next }));
  }

  function setStatus(id: string, status: "completed" | "skipped" | undefined) {
    setStatuses((current) => ({ ...current, [id]: status }));
  }

  function handleUndo(entry: ReviewUndoEntry) {
    // The queue reverts the skip locally. Clearing the status is ours.
    if (entry.action === "skip") setStatus(entry.itemId, undefined);
  }

  return (
    <>
      <div
        data-testid="example-container"
        data-hydrated={hydrated}
        // max-width keeps a fixed-width container from overflowing a narrower page.
        style={width === null ? undefined : { width: `${width}px`, maxWidth: "100%" }}
      >
        <ReviewQueue
          label={longText ? "Synthetic_review_queue_".repeat(5) : "Synthetic review queue"}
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
          isDirty={
            trackDirty
              ? (item) => {
                  const draft = draftOf(item.id);
                  const base = saved[item.id] ?? emptyDraft;
                  return (
                    draft.value !== base.value ||
                    draft.rationale !== base.rationale
                  );
                }
              : undefined
          }
          onDraftDiscard={(id) => setDraft(id, saved[id] ?? emptyDraft)}
          getCompletion={(item) => {
            const draft = draftOf(item.id);
            return getPairwiseCompletion({
              value: draft.value,
              rationale: draft.rationale,
            }).complete
              ? { complete: true }
              : {
                  complete: false,
                  message: longText
                    ? "Choose_a_preference_".repeat(5)
                    : "Choose a preference to save.",
                };
          }}
          onComplete={async (item) => {
            const draft = draftOf(item.id);
            const decision = getPairwiseDecision({
              value: draft.value,
              rationale: draft.rationale,
              responseA: item.responseA,
              responseB: item.responseB,
            });
            await backend.save(item.id);
            setSaved((current) => ({ ...current, [item.id]: draft }));
            setStatus(item.id, "completed");
            if (decision !== null) {
              setDecisions((current) => [...current, decision]);
            }
          }}
          renderItem={(item, context) => {
            const draft = draftOf(item.id);
            return (
              <>
                <PairwiseCompare
                  mode="embedded"
                  title={item.title}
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
                {plusButton && (
                  <button
                    type="button"
                    className="mt-2 min-h-11 rounded-md border border-input px-3"
                    onClick={() => setPresses((current) => current + 1)}
                  >
                    Plus {presses}
                  </button>
                )}
              </>
            );
          }}
        />
      </div>

      <h2 className="mt-6 text-sm font-medium">Saved decisions</h2>

      <pre
        data-testid="submitted"
        className="mt-2 whitespace-pre-wrap break-all rounded-md border bg-muted p-3 font-mono text-xs"
      >
        {JSON.stringify(decisions, null, 2)}
      </pre>
    </>
  );
}
