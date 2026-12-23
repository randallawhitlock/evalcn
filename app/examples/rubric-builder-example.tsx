"use client";

import { useEffect, useState } from "react";

import {
  RubricBuilder,
  emptyRubricBuilderValue,
  rubricToBuilderValue,
  type RubricBuilderValue,
  type RubricRevisionComparison,
  type RubricTestResult,
  type RubricTestSample,
} from "../../registry/evalcn/ui/rubric-builder";
import type { Rubric } from "../../registry/evalcn/ui/rubric-scorer-scoring";
import {
  existingRubricFixture,
  fakeRubricTest,
  rubricBuilderMetadata,
  rubricTestSamples,
} from "../../fixtures/rubric-builder";

export interface RubricBuilderExampleProps {
  /** Container width in pixels, or null to fill the available width. */
  width: number | null;
  start: "empty" | "existing";
  mode: "form" | "embedded";
  /** Adds the test group, with the fake judge. */
  test: boolean;
  /** Passes the existing rubric as the published one. */
  published: boolean;
}

/**
 * Controlled host for Rubric Builder in the end-to-end test harness. It owns
 * the draft, as a consumer would, and prints the last saved rubric and the
 * revision it was saved with as JSON for tests to read.
 */
export function RubricBuilderExample({
  width,
  start,
  mode,
  test,
  published,
}: RubricBuilderExampleProps) {
  const [value, setValue] = useState<RubricBuilderValue>(() =>
    start === "existing" ? rubricToBuilderValue(existingRubricFixture) : emptyRubricBuilderValue(),
  );
  const [saved, setSaved] = useState<Rubric | null>(null);
  const [revision, setRevision] = useState<RubricRevisionComparison | null>(null);
  const [saves, setSaves] = useState(0);

  // Lets tests wait for hydration before they interact with the controls.
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);

  // onTest and testSamples go together, so they are one object.
  const testing:
    | {
        onTest: (rubric: Rubric, sample: RubricTestSample) => Promise<RubricTestResult>;
        testSamples: readonly RubricTestSample[];
      }
    | { onTest?: undefined; testSamples?: undefined } = test
    ? { onTest: fakeRubricTest, testSamples: rubricTestSamples }
    : {};
  const publishedRubric = published ? existingRubricFixture : undefined;

  return (
    <>
      <button type="button" className="mb-3 min-h-11 rounded-md border border-input px-3">
        Before the builder
      </button>
      <div
        data-testid="example-container"
        data-hydrated={hydrated}
        // max-width keeps a fixed-width container from overflowing a narrower page.
        style={width === null ? undefined : { width: `${width}px`, maxWidth: "100%" }}
      >
        {mode === "form" ? (
          <RubricBuilder
            value={value}
            onValueChange={setValue}
            publishedRubric={publishedRubric}
            {...testing}
            onSubmit={(rubric, comparison) => {
              setSaved(rubric);
              setRevision(comparison);
              setSaves((count) => count + 1);
            }}
          />
        ) : (
          <RubricBuilder
            mode="embedded"
            showValidation
            value={value}
            onValueChange={setValue}
            publishedRubric={publishedRubric}
            {...testing}
          />
        )}
      </div>
      <button type="button" className="mt-3 min-h-11 rounded-md border border-input px-3">
        After the builder
      </button>

      <h2 className="mt-6 text-sm font-medium">Saves</h2>
      <p data-testid="save-count" className="mt-1 text-xs">
        {saves}
      </p>

      <h2 className="mt-4 text-sm font-medium">Last saved rubric</h2>
      <pre
        data-testid="saved-rubric"
        className="mt-2 whitespace-pre-wrap break-all rounded-md border bg-muted p-3 font-mono text-xs"
      >
        {JSON.stringify(saved, null, 2)}
      </pre>

      <h2 className="mt-4 text-sm font-medium">Revision it was saved with</h2>
      <pre
        data-testid="saved-revision"
        className="mt-2 whitespace-pre-wrap break-all rounded-md border bg-muted p-3 font-mono text-xs"
      >
        {JSON.stringify(revision, null, 2)}
      </pre>

      <p className="mt-4 text-xs text-muted-foreground">{rubricBuilderMetadata.note}</p>
    </>
  );
}
