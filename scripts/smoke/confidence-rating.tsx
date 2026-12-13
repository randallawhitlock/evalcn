"use client";

/**
 * Smoke-test usage of Confidence Rating, copied into a fresh Next.js app by
 * scripts/smoke-install.sh after `shadcn add`.
 *
 * The component import names the registry source so that this file also
 * typechecks in this repository. When the smoke script copies the file, it
 * points that import at the installed copy under the consumer's components
 * alias.
 */

import { useState } from "react";

import {
  ConfidenceRating,
  EMPTY_CONFIDENCE_VALUE,
  getConfidenceRatingDecision,
  type ConfidenceRatingValue,
} from "@/registry/evalcn/ui/confidence-rating";

// Synthetic data written for this smoke test. Not a real evaluation.
export default function ConfidenceRatingSmoke() {
  const [value, setValue] = useState<ConfidenceRatingValue>(EMPTY_CONFIDENCE_VALUE);
  const [saved, setSaved] = useState("");

  return (
    <section aria-label="Confidence Rating smoke">
      <ConfidenceRating
        value={value}
        onValueChange={setValue}
        reason={{ requiredAtOrBelow: "fair" }}
        scaleId="smoke-confidence-5"
        onSubmit={(decision) => setSaved(JSON.stringify(decision))}
      />
      <p>{saved}</p>
      <p>{JSON.stringify(getConfidenceRatingDecision({ value }))}</p>
    </section>
  );
}
