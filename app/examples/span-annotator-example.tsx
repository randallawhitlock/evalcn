"use client";

import { useEffect, useRef, useState } from "react";

import {
  SpanAnnotator,
  type SpanAnnotatorDecision,
  type SpanAnnotatorValue,
  type SpanSource,
  type SpanTag,
} from "../../registry/evalcn/ui/span-annotator";
import { spanMetadata } from "../../fixtures/spans";

export interface SpanAnnotatorExampleProps {
  /** Container width in pixels, or null to fill the available width. */
  width: number | null;
  source: SpanSource;
  tags: readonly SpanTag[];
  initialValue: SpanAnnotatorValue;
  /** Require at least one span before the form submits. */
  required: boolean;
  /** The first submit rejects; later ones resolve. */
  fail: boolean;
}

/**
 * Controlled host for Span Annotator in the end-to-end test harness. It owns
 * the spans and the last submitted decision, as a consumer would.
 */
export function SpanAnnotatorExample({
  width,
  source,
  tags,
  initialValue,
  required,
  fail,
}: SpanAnnotatorExampleProps) {
  const [value, setValue] = useState<SpanAnnotatorValue>(initialValue);
  const [lastDecision, setLastDecision] = useState("");
  const failed = useRef(false);

  // Lets tests wait for hydration before they interact with the controls.
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);

  async function handleSubmit(decision: SpanAnnotatorDecision) {
    // A short wait, as a real save would have.
    await new Promise((resolve) => setTimeout(resolve, 50));
    if (fail && !failed.current) {
      failed.current = true;
      throw new Error("Synthetic save failure");
    }
    setLastDecision(JSON.stringify(decision));
  }

  return (
    <>
      <div
        data-testid="example-container"
        data-hydrated={hydrated}
        // max-width keeps a fixed-width container from overflowing a narrower page.
        style={width === null ? undefined : { width: `${width}px`, maxWidth: "100%" }}
      >
        <SpanAnnotator
          source={source}
          tags={tags}
          value={value}
          onValueChange={setValue}
          required={required}
          onSubmit={handleSubmit}
        />
      </div>

      <p className="mt-4 text-xs text-muted-foreground">{spanMetadata.note}</p>

      <p className="mt-2 text-xs text-muted-foreground">Last submitted decision:</p>
      <pre
        data-testid="last-decision"
        className="mt-1 overflow-x-auto whitespace-pre-wrap text-xs [overflow-wrap:anywhere]"
      >
        {lastDecision}
      </pre>
    </>
  );
}
