"use client";

/**
 * Smoke-test usage of Human Review Workbench, copied into a fresh Next.js app
 * by scripts/smoke-install.sh after `shadcn add`.
 *
 * The component import names the registry source so that this file also
 * typechecks in this repository. When the smoke script copies the file, it
 * points that import at the installed copy under the consumer's components
 * alias.
 */

import { useState } from "react";

import {
  HumanReviewWorkbench,
  type WorkbenchItem,
  type WorkbenchJudgment,
} from "@/registry/evalcn/ui/human-review-workbench";
import type { ReviewStatuses } from "@/registry/evalcn/ui/review-queue";

// Synthetic items written for this smoke test. Not a real evaluation.
const items: readonly WorkbenchItem[] = [
  {
    kind: "pairwise",
    id: "smoke-pair",
    revision: "r1",
    prompt: "Say something about the weather.",
    responseA: { id: "smoke-pair-a", content: "A synthetic response about rain." },
    responseB: { id: "smoke-pair-b", content: "A synthetic response about sun." },
  },
  {
    kind: "rubric",
    id: "smoke-rubric",
    revision: "r1",
    prompt: "Say something about a recipe.",
    response: { id: "smoke-rubric-a", content: "A synthetic response about soup." },
    rubric: {
      id: "smoke-rubric-v1",
      criteria: [
        {
          id: "clarity",
          label: "Clarity",
          kind: "numeric",
          min: 1,
          max: 5,
          direction: "higher-is-better",
        },
      ],
    },
  },
];

export default function HumanReviewWorkbenchSmoke() {
  const [activeId, setActiveId] = useState<string | null>(items[0].id);
  const [statuses, setStatuses] = useState<ReviewStatuses>({});
  const [flagged, setFlagged] = useState<readonly string[]>([]);
  const [judgments, setJudgments] = useState<readonly WorkbenchJudgment[]>([]);

  return (
    <section aria-label="Human Review Workbench smoke test">
      <HumanReviewWorkbench
        label="Smoke workbench"
        items={items}
        activeId={activeId}
        onActiveIdChange={(id) => setActiveId(id)}
        statuses={statuses}
        flagged={flagged}
        onFlaggedChange={(id, next) =>
          setFlagged((current) =>
            next ? [...current, id] : current.filter((item) => item !== id)
          )
        }
        onSkip={(id) => setStatuses((current) => ({ ...current, [id]: "skipped" }))}
        onSaveJudgment={(judgment) => {
          setJudgments((current) => [...current, judgment]);
          setStatuses((current) => ({ ...current, [judgment.itemId]: "completed" }));
        }}
      />
      <p>Saved judgments: {judgments.length}</p>
    </section>
  );
}
