"use client";

/**
 * Smoke-test usage of Rubric Scorer, copied into a fresh Next.js app by
 * scripts/smoke-install.sh after `shadcn add`.
 *
 * The component import names the registry source so that this file also
 * typechecks in this repository. When the smoke script copies the file, it
 * points that import at the installed copy under the consumer's components
 * alias.
 */

import { useState } from "react";

import {
  RubricScorer,
  type Rubric,
  type RubricScorerDecision,
  type RubricScorerValue,
} from "@/registry/evalcn/ui/rubric-scorer";

// A synthetic rubric written for this smoke test. Not a real evaluation.
const rubric: Rubric = {
  id: "smoke-rubric-001",
  criteria: [
    {
      id: "accuracy",
      kind: "numeric",
      label: "Accuracy",
      min: 1,
      max: 5,
      direction: "higher-is-better",
    },
    {
      id: "polite",
      kind: "boolean",
      label: "Polite",
      scores: { true: 1, false: 0 },
    },
  ],
};

export default function RubricScorerSmoke() {
  const [value, setValue] = useState<RubricScorerValue>({});
  const [decision, setDecision] = useState<RubricScorerDecision | null>(null);

  return (
    <section aria-label="Rubric Scorer smoke test">
      <RubricScorer
        rubric={rubric}
        prompt="What is the capital of France?"
        response={{ id: "smoke-response", content: "The capital of France is Paris." }}
        value={value}
        onValueChange={setValue}
        onSubmit={setDecision}
      />

      <pre>{JSON.stringify(decision, null, 2)}</pre>
    </section>
  );
}
