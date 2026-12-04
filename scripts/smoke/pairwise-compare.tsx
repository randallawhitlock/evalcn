"use client";

/**
 * Smoke-test usage of Pairwise Compare, copied into a fresh Next.js app by
 * scripts/smoke-install.sh after `shadcn add`.
 *
 * The component import names the registry source so that this file also
 * typechecks in this repository. When the smoke script copies the file, it
 * points that import at the installed copy under the consumer's components
 * alias.
 */

import { useState } from "react";

import {
  PairwiseCompare,
  type CompareResponse,
  type PairwiseDecision,
  type Preference,
} from "@/registry/evalcn/ui/pairwise-compare";

interface SmokePair {
  id: string;
  prompt: string;
  responseA: CompareResponse;
  responseB: CompareResponse;
}

// Synthetic responses written for this smoke test. Not real model output.
const pair: SmokePair = {
  id: "smoke-pair-001",
  prompt: "What is the capital of France?",
  responseA: {
    id: "smoke-response-a",
    label: "Synthetic model A",
    content: "The capital of France is Paris.",
  },
  responseB: {
    id: "smoke-response-b",
    label: "Synthetic model B",
    content: "Paris is the capital city of France.",
  },
};

export default function PairwiseCompareSmoke() {
  const [preference, setPreference] = useState<Preference | null>(null);
  const [rationale, setRationale] = useState("");
  const [decision, setDecision] = useState<PairwiseDecision | null>(null);

  return (
    <section aria-label="Pairwise Compare smoke test">
      <PairwiseCompare
        key={pair.id}
        prompt={pair.prompt}
        responseA={pair.responseA}
        responseB={pair.responseB}
        value={preference}
        onValueChange={setPreference}
        rationale={rationale}
        onRationaleChange={setRationale}
        onSubmit={setDecision}
        blind
        showDiff
      />

      <pre>{JSON.stringify(decision, null, 2)}</pre>
    </section>
  );
}
