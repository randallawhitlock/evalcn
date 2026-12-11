"use client";

import { useMemo, useState } from "react";

import {
  HumanReviewWorkbench,
  type WorkbenchJudgment,
} from "@/registry/evalcn/ui/human-review-workbench";
import type {
  ReviewStatuses,
  ReviewUndoEntry,
} from "@/registry/evalcn/ui/review-queue";
import { createFakeReviewBackend } from "@/fixtures/fake-review-backend";
import { workbenchItems, workbenchMetadata } from "@/fixtures/workbench-items";

function SyntheticNote() {
  return (
    <p className="max-w-[75ch] text-sm text-muted-foreground">
      <strong className="font-semibold text-foreground">Synthetic data.</strong>{" "}
      {workbenchMetadata.note} The save is a fake backend that waits a moment
      and then succeeds.
    </p>
  );
}

export function HumanReviewWorkbenchDemo() {
  const items = workbenchItems;
  const [activeId, setActiveId] = useState<string | null>(items[0]?.id ?? null);
  const [statuses, setStatuses] = useState<ReviewStatuses>({});
  const [flagged, setFlagged] = useState<readonly string[]>([]);
  const [judgments, setJudgments] = useState<readonly WorkbenchJudgment[]>([]);

  const backend = useMemo(() => createFakeReviewBackend({ delayMs: 300 }), []);

  function setStatus(id: string, status: "completed" | "skipped" | undefined) {
    setStatuses((current) => ({ ...current, [id]: status }));
  }

  function handleUndo(entry: ReviewUndoEntry) {
    // The queue reverts a skip locally. Clearing the status is the app's job.
    if (entry.action === "skip") setStatus(entry.itemId, undefined);
  }

  return (
    <div className="space-y-6">
      <SyntheticNote />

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
          await backend.save(judgment.itemId);
          setStatus(judgment.itemId, "completed");
          setJudgments((current) => [
            ...current.filter((item) => item.itemId !== judgment.itemId),
            judgment,
          ]);
        }}
      />

      <div className="space-y-2">
        <h3 className="text-sm font-semibold">Saved judgments</h3>
        {judgments.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing saved yet.</p>
        ) : (
          <ul className="space-y-3">
            {judgments.map((judgment) => (
              <li key={judgment.itemId}>
                <pre
                  data-testid={`judgment-${judgment.itemId}`}
                  className="rounded-lg border bg-muted p-4 font-mono text-[0.8125rem] leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]"
                >
                  {JSON.stringify(judgment, null, 2)}
                </pre>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
