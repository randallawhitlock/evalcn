"use client";

import { useEffect, useMemo, useState } from "react";

import {
  HumanReviewWorkbench,
  type WorkbenchItem,
  type WorkbenchJudgment,
} from "../../registry/evalcn/ui/human-review-workbench";
import type {
  ReviewStatuses,
  ReviewUndoEntry,
} from "../../registry/evalcn/ui/review-queue";
import { createFakeReviewBackend } from "../../fixtures/fake-review-backend";

export interface HumanReviewWorkbenchExampleProps {
  items: readonly WorkbenchItem[];
  initialStatuses: ReviewStatuses;
  /** Container width in pixels, or null to fill the available width. */
  width: number | null;
  /** Item ids whose save the fake backend rejects. */
  failIds: readonly string[];
  /** Save at once instead of after a moment. */
  instant: boolean;
}

/** Short enough for fast tests, long enough to see the saving state. */
const backendDelayMs = 80;

/**
 * Controlled host for Human Review Workbench in the end-to-end test harness.
 * It owns the active id, statuses and flags, as a consumer would, and prints
 * the judgments the fake backend saved as JSON for tests to read.
 */
export function HumanReviewWorkbenchExample({
  items,
  initialStatuses,
  width,
  failIds,
  instant,
}: HumanReviewWorkbenchExampleProps) {
  const [activeId, setActiveId] = useState<string | null>(items[0]?.id ?? null);
  const [statuses, setStatuses] = useState<ReviewStatuses>(initialStatuses);
  const [flagged, setFlagged] = useState<readonly string[]>([]);
  const [judgments, setJudgments] = useState<readonly WorkbenchJudgment[]>([]);

  /** How many times onSaveJudgment was called. */
  const [saves, setSaves] = useState(0);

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
        <HumanReviewWorkbench
          label="Synthetic human review"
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
          onSaveJudgment={async (judgment) => {
            setSaves((current) => current + 1);
            if (!instant) await backend.save(judgment.itemId);
            setStatus(judgment.itemId, "completed");
            setJudgments((current) => [
              ...current.filter((item) => item.itemId !== judgment.itemId),
              judgment,
            ]);
          }}
        />
      </div>

      <h2 className="mt-6 text-sm font-medium">Saved judgments</h2>

      <pre
        data-testid="saved-judgments"
        data-saves={saves}
        className="mt-2 whitespace-pre-wrap break-all rounded-md border bg-muted p-3 font-mono text-xs"
      >
        {JSON.stringify(judgments, null, 2)}
      </pre>
    </>
  );
}
