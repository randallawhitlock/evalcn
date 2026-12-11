"use client";

import { useMemo, useState, type ReactNode } from "react";

import { HumanReviewWorkbench } from "@/registry/evalcn/ui/human-review-workbench";
import type { ReviewStatuses } from "@/registry/evalcn/ui/review-queue";
import { createFakeReviewBackend } from "@/fixtures/fake-review-backend";
import { workbenchItems } from "@/fixtures/workbench-items";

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
 * A small controlled host for the states below. It owns the active id, the
 * statuses and the flags, as a consumer would. Each instance takes its own
 * label and starts on its own item, because the docs page also holds the main
 * demo on the first item and no two regions on a page may share a name.
 */
function WorkbenchHost({
  label,
  startId,
  initialStatuses,
  failIds,
}: {
  label: string;
  startId: string;
  initialStatuses: ReviewStatuses;
  failIds?: readonly string[];
}) {
  const [activeId, setActiveId] = useState<string | null>(startId);
  const [statuses, setStatuses] = useState<ReviewStatuses>(initialStatuses);
  const [flagged, setFlagged] = useState<readonly string[]>([]);

  const backend = useMemo(
    () =>
      createFakeReviewBackend({
        delayMs: 400,
        failIds: new Set(failIds ?? []),
      }),
    [failIds]
  );

  return (
    <HumanReviewWorkbench
      label={label}
      items={workbenchItems}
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
      onSaveJudgment={async (judgment) => {
        await backend.save(judgment.itemId);
        setStatuses((current) => ({
          ...current,
          [judgment.itemId]: "completed",
        }));
      }}
    />
  );
}

const [, secondPair, thirdPair, , lastItem] = workbenchItems;
const failingIds = [secondPair.id];

const finishedStatuses: ReviewStatuses = Object.fromEntries(
  workbenchItems.map((item) => [item.id, "completed" as const])
);

export function WorkbenchRejectedSaveState() {
  return (
    <div className="space-y-3">
      <p className="max-w-[75ch] text-sm text-muted-foreground">
        Synthetic data. Saving this item, the second one, fails on purpose.
        Answer both questions, press Save and continue, and watch your answers
        stay where they are.
      </p>
      <WorkbenchHost
        label="Synthetic workbench, rejected save"
        startId={secondPair.id}
        initialStatuses={{}}
        failIds={failingIds}
      />
    </div>
  );
}

export function WorkbenchFinishedState() {
  return (
    <WorkbenchHost
      label="Synthetic workbench, finished"
      startId={lastItem.id}
      initialStatuses={finishedStatuses}
    />
  );
}

export function WorkbenchNarrowState() {
  return (
    <Narrow>
      <WorkbenchHost
        label="Synthetic workbench, narrow"
        startId={thirdPair.id}
        initialStatuses={{}}
      />
    </Narrow>
  );
}
