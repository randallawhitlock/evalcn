"use client";

/**
 * Smoke-test usage of Review Queue, copied into a fresh Next.js app by
 * scripts/smoke-install.sh after `shadcn add`.
 *
 * The component import names the registry source so that this file also
 * typechecks in this repository. When the smoke script copies the file, it
 * points that import at the installed copy under the consumer's components
 * alias.
 */

import { useState } from "react";

import {
  ReviewQueue,
  type ReviewStatuses,
} from "@/registry/evalcn/ui/review-queue";

// Synthetic items written for this smoke test. Not a real evaluation.
const items = [
  { id: "smoke-1", text: "A synthetic response about the weather." },
  { id: "smoke-2", text: "A synthetic response about a recipe." },
] as const;

export default function ReviewQueueSmoke() {
  const [activeId, setActiveId] = useState<string | null>(items[0].id);
  const [statuses, setStatuses] = useState<ReviewStatuses>({});
  const [flagged, setFlagged] = useState<readonly string[]>([]);

  return (
    <section aria-label="Review Queue smoke test">
      <ReviewQueue
        label="Smoke queue"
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
        renderItem={(item) => <p>{item.text}</p>}
        getCompletion={() => ({ complete: true })}
        onComplete={(item) =>
          setStatuses((current) => ({ ...current, [item.id]: "completed" }))
        }
      />
    </section>
  );
}
