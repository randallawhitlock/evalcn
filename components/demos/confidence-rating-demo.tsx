"use client";

import { useMemo, useState } from "react";

import {
  ConfidenceRating,
  EMPTY_CONFIDENCE_VALUE,
  getConfidenceRatingCompletion,
  getConfidenceRatingDecision,
  type ConfidenceRatingDecision,
  type ConfidenceReasonRule,
  type ConfidenceRatingValue,
} from "@/registry/evalcn/ui/confidence-rating";
import { ReviewQueue, type ReviewStatuses } from "@/registry/evalcn/ui/review-queue";
import { RubricScorer } from "@/registry/evalcn/ui/rubric-scorer";
import {
  getRubricScorerCompletion,
  getRubricScorerDecision,
  type RubricScorerDecision,
  type RubricScorerValue,
} from "@/registry/evalcn/ui/rubric-scorer-scoring";
import { confidenceMetadata, confidenceQueueItems } from "@/fixtures/confidence";
import { createFakeReviewBackend } from "@/fixtures/fake-review-backend";
import type { ConfidenceQueueItem } from "@/fixtures/types";

interface Draft {
  rubric: RubricScorerValue;
  rating: ConfidenceRatingValue;
}

interface SavedItem {
  itemId: string;
  rubric: RubricScorerDecision | null;
  confidence: ConfidenceRatingDecision | null;
}

// One configuration per item, spread into the component and both helpers, so
// the form, the completion and the saved decision can't disagree.
function ratingConfig(item: ConfidenceQueueItem): {
  required: boolean;
  reason: ConfidenceReasonRule;
  scaleId: string;
} {
  return { required: item.ratingRequired, reason: "optional", scaleId: "evalcn-confidence-5" };
}

const backend = createFakeReviewBackend({ delayMs: 40 });

// An item nobody has touched has no draft. It reads as empty in the
// completion and in the save alike, so the two can't disagree.
const EMPTY_DRAFT: Draft = { rubric: {}, rating: EMPTY_CONFIDENCE_VALUE };

export function ConfidenceRatingDemo() {
  const items = confidenceQueueItems;
  const [activeId, setActiveId] = useState<string | null>(items[0]?.id ?? null);
  const [statuses, setStatuses] = useState<ReviewStatuses>({});
  const [drafts, setDrafts] = useState<ReadonlyMap<string, Draft>>(new Map());
  const [saved, setSaved] = useState<readonly SavedItem[]>([]);

  const draftFor = useMemo(
    () =>
      (item: ConfidenceQueueItem): Draft =>
        drafts.get(item.id) ?? EMPTY_DRAFT,
    [drafts]
  );

  function update(item: ConfidenceQueueItem, change: Partial<Draft>) {
    setDrafts((current) => {
      const next = new Map(current);
      next.set(item.id, { ...(next.get(item.id) ?? EMPTY_DRAFT), ...change });
      return next;
    });
  }

  return (
    <div className="space-y-4">
      <p className="max-w-[75ch] text-sm text-muted-foreground">
        <strong className="font-semibold text-foreground">Synthetic data.</strong>{" "}
        {confidenceMetadata.note} The third item&apos;s rating is optional, so it
        can be saved without one.
      </p>

      <ReviewQueue<ConfidenceQueueItem>
        label="Synthetic confidence review"
        items={items}
        activeId={activeId}
        onActiveIdChange={(id) => setActiveId(id)}
        statuses={statuses}
        getCompletion={(item) => {
          const draft = draftFor(item);
          const rubric = getRubricScorerCompletion(item.rubric, draft.rubric);
          if (rubric.status !== "complete") {
            return { complete: false, message: "Answer the required rubric criteria." };
          }
          const rating = getConfidenceRatingCompletion({
            ...ratingConfig(item),
            value: draft.rating,
          });
          if (rating.status !== "complete") {
            return { complete: false, message: "Rate your confidence." };
          }
          return { complete: true };
        }}
        onComplete={async (item) => {
          const draft = draftFor(item);
          await backend.save(item.id);
          setStatuses((current) => ({ ...current, [item.id]: "completed" }));
          setSaved((current) => [
            ...current.filter((entry) => entry.itemId !== item.id),
            {
              itemId: item.id,
              rubric: getRubricScorerDecision(item.rubric, draft.rubric, {
                responseId: item.response.id,
              }),
              confidence: getConfidenceRatingDecision({
                ...ratingConfig(item),
                value: draft.rating,
              }),
            },
          ]);
        }}
        renderItem={(item, context) => {
          const draft = draftFor(item);
          return (
            <div className="flex flex-col gap-4">
              <RubricScorer
                mode="embedded"
                rubric={item.rubric}
                prompt={item.prompt}
                response={{ id: item.response.id, content: item.response.content }}
                value={draft.rubric}
                onValueChange={(rubric) => update(item, { rubric })}
                showValidation={context.showValidation}
                disabled={context.disabled}
              />
              <ConfidenceRating
                mode="embedded"
                label="Confidence in this review"
                value={draft.rating}
                onValueChange={(rating) => update(item, { rating })}
                {...ratingConfig(item)}
                showValidation={context.showValidation}
                disabled={context.disabled}
              />
            </div>
          );
        }}
      />

      <div className="space-y-2">
        <h3 className="text-sm font-semibold">Saved judgments</h3>
        <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-all rounded-md border bg-muted p-3 font-mono text-xs">
          {saved.length === 0 ? "Nothing saved yet." : JSON.stringify(saved, null, 2)}
        </pre>
      </div>
    </div>
  );
}
