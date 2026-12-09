"use client";

import { useEffect, useState } from "react";

import {
  RubricScorer,
  RubricScorerResult,
  type RubricScorerDecision,
  type RubricScorerValue,
} from "../../registry/evalcn/ui/rubric-scorer";
import type { RubricFixture } from "../../fixtures/rubrics";

export interface RubricScorerExampleProps {
  fixture: RubricFixture;
  /** Container width in pixels, or null to fill the available width. */
  width: number | null;
  /** Show the read-only result of the fixture's partial value instead. */
  readOnly: boolean;
}

/**
 * Controlled host for Rubric Scorer in the end-to-end test harness. It owns
 * the value, as a consumer would, and prints the last submitted decision as
 * JSON for tests to read.
 */
export function RubricScorerExample({
  fixture,
  width,
  readOnly,
}: RubricScorerExampleProps) {
  const [value, setValue] = useState<RubricScorerValue>({});
  const [submitted, setSubmitted] = useState<RubricScorerDecision | null>(null);

  // Lets tests wait for hydration before they interact with the controls.
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);

  const response = {
    id: fixture.response.id,
    label: fixture.response.label,
    content: fixture.response.content,
  };

  return (
    <>
      <div
        data-testid="example-container"
        data-hydrated={hydrated}
        // max-width keeps a fixed-width container from overflowing a narrower page.
        style={width === null ? undefined : { width: `${width}px`, maxWidth: "100%" }}
      >
        {readOnly ? (
          <RubricScorerResult
            rubric={fixture.rubric}
            value={fixture.partialValue}
            prompt={fixture.response.prompt}
            response={response}
          />
        ) : (
          <RubricScorer
            key={fixture.id}
            rubric={fixture.rubric}
            prompt={fixture.response.prompt}
            response={response}
            value={value}
            onValueChange={setValue}
            onSubmit={setSubmitted}
          />
        )}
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
