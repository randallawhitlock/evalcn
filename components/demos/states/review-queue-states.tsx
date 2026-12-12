"use client";

import { useMemo, useState, type ReactNode } from "react";

import {
  getPairwiseCompletion,
  PairwiseCompare,
  type Preference,
} from "@/registry/evalcn/ui/pairwise-compare";
import {
  ReviewQueue,
  type ReviewStatuses,
} from "@/registry/evalcn/ui/review-queue";
import { createFakeReviewBackend } from "@/fixtures/fake-review-backend";
import {
  reviewQueueFixtures,
  reviewQueueStatusFixtures,
} from "@/fixtures/review-items";
import type { ReviewFixtureItem } from "@/fixtures/types";

interface Draft {
  value: Preference | null;
  rationale: string;
}

const emptyDraft: Draft = { value: null, rationale: "" };

function Narrow({ children }: { children: ReactNode }) {
  return (
    <div
      data-testid="narrow-container"
      style={{ width: "320px", maxWidth: "100%" }}
    >
      {children}
    </div>
  );
}

/**
 * A small controlled host for the states below: it owns the active id, the
 * statuses and the drafts, as a consumer would, and renders each item with
 * Pairwise Compare in embedded mode. Each instance takes its own label and
 * starts on its own item, because the docs page also holds the main demo on
 * the first item and no two regions on a page may share a name.
 */
function QueueHost({
  label,
  items,
  initialStatuses,
  initialDrafts,
  failIds,
  activeId: initialActiveId,
}: {
  label: string;
  items: readonly ReviewFixtureItem[];
  initialStatuses: ReviewStatuses;
  initialDrafts?: Readonly<Record<string, Draft>>;
  failIds?: readonly string[];
  activeId?: string | null;
}) {
  const [activeId, setActiveId] = useState<string | null>(
    initialActiveId === undefined ? (items[0]?.id ?? null) : initialActiveId
  );
  const [statuses, setStatuses] = useState<ReviewStatuses>(initialStatuses);
  const [drafts, setDrafts] = useState<Readonly<Record<string, Draft>>>(
    initialDrafts ?? {}
  );

  const backend = useMemo(
    () =>
      createFakeReviewBackend({
        delayMs: 400,
        failIds: new Set(failIds ?? []),
      }),
    [failIds]
  );

  const draftOf = (id: string): Draft => drafts[id] ?? emptyDraft;

  return (
    <ReviewQueue
      label={label}
      items={items}
      activeId={activeId}
      onActiveIdChange={(id) => setActiveId(id)}
      statuses={statuses}
      getCompletion={(item) =>
        getPairwiseCompletion(draftOf(item.id)).complete
          ? { complete: true }
          : { complete: false, message: "Choose a preference to save." }
      }
      onComplete={async (item) => {
        await backend.save(item.id);
        setStatuses((current) => ({ ...current, [item.id]: "completed" }));
      }}
      renderItem={(item, context) => {
        const draft = draftOf(item.id);
        return (
          <PairwiseCompare
            mode="embedded"
            title={item.title}
            prompt={item.prompt}
            responseA={item.responseA}
            responseB={item.responseB}
            value={draft.value}
            onValueChange={(value) =>
              setDrafts((current) => ({
                ...current,
                [item.id]: { ...draft, value },
              }))
            }
            rationale={draft.rationale}
            onRationaleChange={(rationale) =>
              setDrafts((current) => ({
                ...current,
                [item.id]: { ...draft, rationale },
              }))
            }
            showValidation={context.showValidation}
            disabled={context.disabled}
          />
        );
      }}
    />
  );
}

export function ReviewQueueEmptyState() {
  return (
    <QueueHost
      label="Synthetic review queue, empty"
      items={[]}
      initialStatuses={{}}
    />
  );
}

export function ReviewQueueInvalidState() {
  const first = reviewQueueFixtures[0];
  return (
    <QueueHost
      label="Synthetic review queue, invalid ids"
      items={[first, first]}
      initialStatuses={{}}
    />
  );
}

const [, secondItem, thirdItem] = reviewQueueFixtures;
const lastItem = reviewQueueFixtures[reviewQueueFixtures.length - 1];
const failingId = secondItem.id;
const failingIds = [failingId];

export function ReviewQueueRejectedSaveState() {
  return (
    <div className="space-y-3">
      <p className="max-w-[75ch] text-sm text-muted-foreground">
        Saving this item, the second one, fails on purpose. It already has an
        answer, so you can press Save and continue right away.
      </p>
      <QueueHost
        label="Synthetic review queue, rejected save"
        activeId={failingId}
        items={reviewQueueFixtures}
        initialStatuses={reviewQueueStatusFixtures.fresh}
        initialDrafts={{ [failingId]: { value: "a", rationale: "" } }}
        failIds={failingIds}
      />
    </div>
  );
}

export function ReviewQueueFinishedState() {
  return (
    <QueueHost
      label="Synthetic review queue, finished"
      activeId={lastItem.id}
      items={reviewQueueFixtures}
      initialStatuses={reviewQueueStatusFixtures.finished}
    />
  );
}

export function ReviewQueueNarrowState() {
  return (
    <Narrow>
      <QueueHost
        label="Synthetic review queue, narrow"
        activeId={thirdItem.id}
        items={reviewQueueFixtures}
        initialStatuses={reviewQueueStatusFixtures.fresh}
      />
    </Narrow>
  );
}
