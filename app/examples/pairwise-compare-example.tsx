"use client";

import { useEffect, useState } from "react";

import {
  PairwiseCompare,
  type CompareResponse,
  type PairwiseCompareProps,
  type PairwiseDecision,
  type Preference,
} from "../../registry/evalcn/ui/pairwise-compare";

export interface ExamplePair {
  id: string;
  prompt: string;
  responseA: CompareResponse;
  responseB: CompareResponse;
}

export interface PairwiseCompareExampleProps {
  pair: ExamplePair;
  layout: NonNullable<PairwiseCompareProps["layout"]>;
  showDiff: boolean;
  blind: boolean;
  /** Container width in pixels, or null to fill the available width. */
  width: number | null;
}

/**
 * Controlled host for Pairwise Compare in the end-to-end test harness. It
 * owns preference and rationale, as a consumer would, and prints the last
 * submitted decision as JSON for tests to read.
 */
export function PairwiseCompareExample({
  pair,
  layout,
  showDiff,
  blind,
  width,
}: PairwiseCompareExampleProps) {
  const [preference, setPreference] = useState<Preference | null>(null);
  const [rationale, setRationale] = useState("");
  const [submitted, setSubmitted] = useState<PairwiseDecision | null>(null);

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
        <PairwiseCompare
          key={pair.id}
          prompt={pair.prompt}
          responseA={pair.responseA}
          responseB={pair.responseB}
          value={preference}
          onValueChange={setPreference}
          rationale={rationale}
          onRationaleChange={setRationale}
          onSubmit={setSubmitted}
          layout={layout}
          showDiff={showDiff}
          blind={blind}
        />
      </div>

      <h2 className="mt-6 text-sm font-medium">Last submitted decision</h2>

      <pre
        data-testid="submitted"
        className="mt-2 whitespace-pre-wrap break-all rounded-md border bg-muted p-3 font-mono text-xs"
      >
        {JSON.stringify(submitted, null, 2)}
      </pre>
    </>
  );
}
