"use client";

import { useEffect, useMemo, useState } from "react";

import {
  ConfidenceRating,
  EMPTY_CONFIDENCE_VALUE,
  getConfidenceRatingCompletion,
  getConfidenceRatingDecision,
  type ConfidenceRatingDecision,
  type ConfidenceReasonRule,
  type ConfidenceRatingValue,
} from "../../registry/evalcn/ui/confidence-rating";
import { ReviewQueue, type ReviewStatuses } from "../../registry/evalcn/ui/review-queue";
import { RubricScorer } from "../../registry/evalcn/ui/rubric-scorer";
import {
  getRubricScorerCompletion,
  getRubricScorerDecision,
  type RubricScorerDecision,
  type RubricScorerValue,
} from "../../registry/evalcn/ui/rubric-scorer-scoring";
import {
  confidenceMetadata,
  confidenceQueueItems,
  describedConfidenceScale,
  longLabelConfidenceScale,
} from "../../fixtures/confidence";
import type { ConfidenceQueueItem } from "../../fixtures/types";
import { createFakeReviewBackend } from "../../fixtures/fake-review-backend";

/**
 * "described" has levels with descriptions, "long" has long unbroken labels,
 * and "invalid" is a one-level scale, which the component rejects.
 */
type ConfidenceScaleName = "default" | "described" | "long" | "invalid";

const longLabel = "Confidence_in_this_review_".repeat(4);

const scales = {
  default: undefined,
  described: describedConfidenceScale,
  long: longLabelConfidenceScale,
  // The rule names a level that isn't there, so the reason is long too.
  invalid: longLabelConfidenceScale.slice(0, 1),
} as const;

export interface ConfidenceRatingExampleProps {
  layout: "alone" | "queue";
  scale: ConfidenceScaleName;
  /** Container width in pixels, or null to fill the available width. */
  width: number | null;
  /** Make saving take a moment, when alone. */
  slow: boolean;
}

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

/** Hosts Confidence Rating alone, or beside Rubric Scorer in a Review Queue. */
export function ConfidenceRatingExample({
  layout,
  scale,
  width,
  slow,
}: ConfidenceRatingExampleProps) {
  // Lets tests wait for hydration before they interact with the controls.
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);

  return (
    <>
      <div
        data-testid="example-container"
        data-hydrated={hydrated}
        // max-width keeps a fixed-width container from overflowing a narrower page.
        style={width === null ? undefined : { width: `${width}px`, maxWidth: "100%" }}
      >
        {layout === "alone" ? <Alone scale={scale} slow={slow} /> : <Queue />}
      </div>

      <p className="mt-4 text-xs text-muted-foreground">{confidenceMetadata.note}</p>
    </>
  );
}

function Alone({ scale, slow }: { scale: ConfidenceScaleName; slow: boolean }) {
  const [value, setValue] = useState<ConfidenceRatingValue>(EMPTY_CONFIDENCE_VALUE);
  const [saved, setSaved] = useState<ConfidenceRatingDecision | null>(null);
  /** How many times onSubmit was called. */
  const [submits, setSubmits] = useState(0);
  const described = scale === "described";
  const long = scale === "long" || scale === "invalid";

  return (
    <>
      <ConfidenceRating
        label={long ? longLabel : "Confidence in this review"}
        value={value}
        onValueChange={setValue}
        scale={scales[scale]}
        reason={{ requiredAtOrBelow: scale === "invalid" ? longLabel : long ? "low" : "fair" }}
        // The default scale keeps its own id. A scale with other levels gets another.
        scaleId={described ? "evalcn-confidence-5-described" : "evalcn-confidence-5"}
        onSubmit={async (decision) => {
          setSubmits((current) => current + 1);
          if (slow) await new Promise((resolve) => setTimeout(resolve, 60));
          setSaved(decision);
        }}
      />

      <h2 className="mt-6 text-sm font-medium">Saved decision</h2>
      <pre
        data-testid="saved"
        data-submits={submits}
        className="mt-2 whitespace-pre-wrap break-all rounded-md border bg-muted p-3 font-mono text-xs"
      >
        {saved === null ? "null" : JSON.stringify(saved, null, 2)}
      </pre>
    </>
  );
}

function Queue() {
  const items = confidenceQueueItems;
  const [activeId, setActiveId] = useState<string | null>(items[0]?.id ?? null);
  const [statuses, setStatuses] = useState<ReviewStatuses>({});
  const [drafts, setDrafts] = useState<ReadonlyMap<string, Draft>>(new Map());
  const [saved, setSaved] = useState<readonly SavedItem[]>([]);

  // An item with no draft reads as empty, in completion and in the save alike.
  const draftFor = useMemo(
    () => (item: ConfidenceQueueItem): Draft =>
      drafts.get(item.id) ?? { rubric: {}, rating: EMPTY_CONFIDENCE_VALUE },
    [drafts]
  );

  function update(item: ConfidenceQueueItem, change: Partial<Draft>) {
    setDrafts((current) => {
      const next = new Map(current);
      const base = next.get(item.id) ?? { rubric: {}, rating: EMPTY_CONFIDENCE_VALUE };
      next.set(item.id, { ...base, ...change });
      return next;
    });
  }

  return (
    <>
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

      <h2 className="mt-6 text-sm font-medium">Saved judgments</h2>
      <pre
        data-testid="saved"
        className="mt-2 whitespace-pre-wrap break-all rounded-md border bg-muted p-3 font-mono text-xs"
      >
        {JSON.stringify(saved, null, 2)}
      </pre>
    </>
  );
}
