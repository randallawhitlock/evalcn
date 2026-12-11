"use client";

import { useId, useState } from "react";

import {
  SpanAnnotator,
  type SpanAnnotatorDecision,
  type SpanAnnotatorValue,
} from "@/registry/evalcn/ui/span-annotator";
import {
  spanInitialValues,
  spanMetadata,
  spanSources,
  spanTags,
} from "@/fixtures/spans";

export function SpanAnnotatorDemo() {
  const selectId = useId();
  const [index, setIndex] = useState(0);
  const [values, setValues] = useState<readonly SpanAnnotatorValue[]>(spanInitialValues);
  const [decision, setDecision] = useState<SpanAnnotatorDecision | null>(null);

  const source = spanSources[index];

  function changeValue(next: SpanAnnotatorValue) {
    setValues((current) => current.map((value, i) => (i === index ? next : value)));
    setDecision(null);
  }

  return (
    <div className="space-y-4">
      <p className="max-w-[75ch] text-sm text-muted-foreground">
        <strong className="font-semibold text-foreground">Synthetic data.</strong>{" "}
        {spanMetadata.note} Select text with the mouse, or press &quot;Select
        with the keyboard&quot;, then tag it. Submitting shows the decision
        below.
      </p>

      <div className="space-y-1">
        <label htmlFor={selectId} className="block text-sm font-medium">
          Response
        </label>
        <select
          id={selectId}
          value={index}
          onChange={(event) => {
            setIndex(Number(event.target.value));
            setDecision(null);
          }}
          className="min-h-11 w-full max-w-sm rounded-md border border-input bg-card px-3 text-[0.9375rem]"
        >
          {spanSources.map((item, i) => (
            <option key={item.id} value={i}>
              {item.label}
            </option>
          ))}
        </select>
      </div>

      <SpanAnnotator
        source={source}
        tags={spanTags}
        value={values[index]}
        onValueChange={changeValue}
        onSubmit={setDecision}
      />

      <div className="space-y-1">
        <h3 className="text-sm font-semibold">Submitted decision</h3>
        {decision === null ? (
          <p className="text-sm text-muted-foreground">Nothing submitted yet.</p>
        ) : (
          <pre
            data-testid="span-decision"
            className="rounded-lg border bg-muted p-4 font-mono text-[0.8125rem] leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]"
          >
            {JSON.stringify(decision, null, 2)}
          </pre>
        )}
      </div>
    </div>
  );
}
