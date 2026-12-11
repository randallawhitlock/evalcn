"use client";

/**
 * Smoke-test usage of Span Annotator, copied into a fresh Next.js app by
 * scripts/smoke-install.sh after `shadcn add`.
 *
 * The component import names the registry source so that this file also
 * typechecks in this repository. When the smoke script copies the file, it
 * points that import at the installed copy under the consumer's components
 * alias.
 */

import { useState } from "react";

import {
  SpanAnnotator,
  type SpanAnnotatorValue,
  type SpanSource,
  type SpanTag,
} from "@/registry/evalcn/ui/span-annotator";

// Synthetic text written for this smoke test. Not model output.
const source: SpanSource = {
  id: "smoke-response",
  revision: "r1",
  label: "Smoke response",
  text: "The tower opened in 1901. It is made of copper. Nobody knows who designed it.",
};

const tags: readonly SpanTag[] = [
  { id: "unsupported", label: "Unsupported claim", code: "UNS", marker: "solid" },
  { id: "error", label: "Factual error", code: "ERR", marker: "dashed" },
  { id: "unclear", label: "Unclear", code: "UNC", marker: "wavy" },
];

export default function SpanAnnotatorSmoke() {
  const [value, setValue] = useState<SpanAnnotatorValue>([]);
  const [submitted, setSubmitted] = useState(0);

  return (
    <section aria-label="Span Annotator smoke test">
      <SpanAnnotator
        source={source}
        tags={tags}
        value={value}
        onValueChange={setValue}
        onSubmit={() => setSubmitted((count) => count + 1)}
      />
      <p>Submitted {submitted} times.</p>
    </section>
  );
}
