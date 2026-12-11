"use client";

import { useState, type ReactNode } from "react";

import {
  SpanAnnotator,
  createSpan,
  type SpanAnnotatorValue,
  type SpanSource,
} from "@/registry/evalcn/ui/span-annotator";
import { spanSources, spanTags, staleSpanValue } from "@/fixtures/spans";

function Narrow({ children }: { children: ReactNode }) {
  return (
    <div
      data-testid="narrow-container"
      style={{ width: "320px", maxWidth: "100%" }}
    >
      {children}
    </div>
  );
}

function Embedded({
  source,
  initial,
}: {
  source: SpanSource;
  initial: SpanAnnotatorValue;
}) {
  const [value, setValue] = useState<SpanAnnotatorValue>(initial);
  return (
    <SpanAnnotator
      mode="embedded"
      source={source}
      tags={spanTags}
      value={value}
      onValueChange={setValue}
    />
  );
}

const plain = spanSources[0];
const unicode = spanSources[1];

const emptySource: SpanSource = {
  id: "response-empty",
  revision: "r1",
  label: "Response 4: empty",
  text: "",
};

export function SpanAnnotatorEmptyState() {
  return <Embedded source={emptySource} initial={[]} />;
}

// Made on revision "r0", while the text is now "r1". The annotator reports it
// and never moves it to the new text.
export function SpanAnnotatorStaleState() {
  return <Embedded source={plain} initial={staleSpanValue} />;
}

// Two spans that share the words "four lanes". Overlap is rejected, not merged.
const overlapSpans: SpanAnnotatorValue = (() => {
  const from = plain.text.indexOf("carries four lanes");
  const to = plain.text.indexOf("four lanes") + "four lanes".length;
  const inner = plain.text.indexOf("four lanes");
  return [
    createSpan(plain, { start: from, end: to }, "unclear"),
    createSpan(plain, { start: inner, end: inner + "four lanes of".length }, "error"),
  ];
})();

export function SpanAnnotatorOverlapState() {
  return <Embedded source={plain} initial={overlapSpans} />;
}

// A family emoji joined with zero-width joiners, and a flag made of two
// regional indicators. Each span covers the whole grapheme.
const unicodeSpans: SpanAnnotatorValue = (() => {
  const familyStart = "The family ".length;
  const familyEnd = unicode.text.indexOf(" packed");
  const flagStart = unicode.text.indexOf("\u{1F1F3}\u{1F1F4}");
  return [
    createSpan(unicode, { start: familyStart, end: familyEnd }, "unclear"),
    createSpan(unicode, { start: flagStart, end: flagStart + 4 }, "error"),
  ];
})();

export function SpanAnnotatorUnicodeState() {
  return <Embedded source={unicode} initial={unicodeSpans} />;
}

export function SpanAnnotatorNarrowState() {
  return (
    <Narrow>
      <Embedded source={plain} initial={[]} />
    </Narrow>
  );
}
