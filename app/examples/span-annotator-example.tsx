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
  /** Submit at once instead of after a short wait. */
  instant: boolean;
  /**
   * Listen on window for a REVISION_EVENT CustomEvent and use its detail, a
   * string, as the source's revision. Neither focus nor the selection moves,
   * as when a host swaps the response from a background update.
   */
  revise: boolean;
}

/** The window event that changes the revision when `revise` is set. */
const REVISION_EVENT = "evalcn:span-revision";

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
  instant,
  revise,
}: SpanAnnotatorExampleProps) {
  const [revision, setRevision] = useState(source.revision);
  // Spans per revision, as a consumer keeps them: spans made on one revision
  // are never shown against another.
  const [values, setValues] = useState<ReadonlyMap<string, SpanAnnotatorValue>>(
    () => new Map([[source.revision, initialValue]])
  );
  const value = values.get(revision) ?? [];
  const [lastDecision, setLastDecision] = useState("");
  const failed = useRef(false);
  /** How many times onSubmit was called. */
  const [submits, setSubmits] = useState(0);

  useEffect(() => {
    if (!revise) return;
    function handleRevision(event: Event) {
      if (event instanceof CustomEvent && typeof event.detail === "string") {
        setRevision(event.detail);
      }
    }
    window.addEventListener(REVISION_EVENT, handleRevision);
    return () => window.removeEventListener(REVISION_EVENT, handleRevision);
  }, [revise]);

  // Lets tests wait for hydration before they interact with the controls.
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);

  async function handleSubmit(decision: SpanAnnotatorDecision) {
    setSubmits((current) => current + 1);
    // A short wait, as a real save would have.
    if (!instant) await new Promise((resolve) => setTimeout(resolve, 50));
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
          source={revision === source.revision ? source : { ...source, revision }}
          tags={tags}
          value={value}
          onValueChange={(next) =>
            setValues((current) => new Map(current).set(revision, next))
          }
          required={required}
          onSubmit={handleSubmit}
        />
      </div>

      <p className="mt-4 text-xs text-muted-foreground">{spanMetadata.note}</p>

      <p className="mt-2 text-xs text-muted-foreground">Last submitted decision:</p>
      <pre
        data-testid="last-decision"
        data-submits={submits}
        className="mt-1 overflow-x-auto whitespace-pre-wrap text-xs [overflow-wrap:anywhere]"
      >
        {lastDecision}
      </pre>
    </>
  );
}
