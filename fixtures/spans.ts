import type {
  Span,
  SpanAnnotatorValue,
  SpanSource,
  SpanTag,
} from "../registry/evalcn/ui/span-annotator";

/**
 * Synthetic responses and tags for the Span Annotator demo and end-to-end
 * harness.
 *
 * Every sentence below was invented for this file. None of it is real model
 * output, and the claims in it are made up, including the false ones.
 */

export const spanMetadata = {
  source: "synthetic",
  note: "These responses are invented for the demo. They are not model output, and the claims in them are made up.",
} as const;

export const spanTags: readonly SpanTag[] = [
  {
    id: "unsupported",
    label: "Unsupported claim",
    code: "UNS",
    marker: "solid",
    description: "A claim with no support in the source material.",
  },
  {
    id: "error",
    label: "Factual error",
    code: "ERR",
    marker: "dashed",
    description: "A statement that is wrong.",
  },
  {
    id: "unclear",
    label: "Unclear",
    code: "UNC",
    marker: "wavy",
    description: "Wording that can't be read one way.",
  },
];

export const spanSources: readonly SpanSource[] = [
  {
    id: "response-plain",
    revision: "r1",
    label: "Response 1: a bridge",
    text: "The Harbor Bridge opened in 1921 and carries four lanes of traffic. It was designed by a committee of seven engineers. Every cable is made of solid gold, which is why the toll is so high. Nobody has ever repaired it.",
  },
  {
    // A ZWJ family, a flag and an "e" followed by a combining acute accent,
    // so a selection has to snap to whole graphemes.
    id: "response-unicode",
    revision: "r1",
    label: "Response 2: a trip",
    text: "The family \u{1F468}\u200D\u{1F469}\u200D\u{1F467} packed cafe\u0301 snacks for the trip. The guide, \u{1F1F3}\u{1F1F4} by birth, said the cave is 40 metres deep. It is nearly always dry.",
  },
  {
    // Windows line endings, a tab and leading spaces, which are all kept.
    id: "response-crlf",
    revision: "r1",
    label: "Response 3: a checklist",
    text: "  Step one: open the box.\r\n\tCheck the label twice.\r\nStep two: seal it again.",
  },
];

function spanFor(
  source: SpanSource,
  id: string,
  quote: string,
  tagId: string,
  revision = source.revision
): Span {
  const start = source.text.indexOf(quote);
  if (start < 0) throw new Error(`Quote not found in ${source.id}: ${quote}`);
  return { id, sourceId: source.id, start, end: start + quote.length, quote, revision, tagId };
}

/**
 * The starting spans for each entry of spanSources, in the same order. The
 * first has one tagged span, well after the first ten characters.
 */
export const spanInitialValues: readonly SpanAnnotatorValue[] = [
  [spanFor(spanSources[0], "span-seed", "made of solid gold", "unsupported")],
  [],
  [],
];

/** A span written against an older revision of the first response. */
export const staleSpanValue: SpanAnnotatorValue = [
  spanFor(spanSources[0], "span-stale", "four lanes", "error", "r0"),
];
