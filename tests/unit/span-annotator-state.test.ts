import { afterEach, describe, expect, it, vi } from "vitest";

import {
  SPAN_MARKERS,
  createSpan,
  describeSpanConfigIssue,
  describeSpanIssue,
  findOverlap,
  getSpanAnnotatorCompletion,
  getGraphemeSegmentation,
  getSpanAnnotatorDecision,
  isGraphemeBoundary,
  sentenceRangeAt,
  snapToGraphemes,
  sortSpans,
  sourceToTextareaOffset,
  textareaToSourceOffset,
  validateSpanConfig,
  validateSpans,
  type Span,
  type SpanSource,
  type SpanTag,
} from "@/registry/evalcn/ui/span-annotator-state";

const source: SpanSource = { id: "r1", text: "The cat sat on the mat.", revision: "v1" };
const tags: readonly SpanTag[] = [
  { id: "err", label: "Error", code: "E", marker: "solid" },
  { id: "note", label: "Note", code: "N", marker: "dotted" },
];
const span = (start: number, end: number, over: Partial<Span> = {}): Span => ({
  id: `${start}-${end}`,
  sourceId: "r1",
  start,
  end,
  quote: source.text.slice(start, end),
  revision: "v1",
  tagId: "err",
  ...over,
});

describe("span annotator state", () => {
  it("lists the markers in order", () => {
    expect(SPAN_MARKERS).toEqual(["solid", "double", "dotted", "dashed", "wavy"]);
  });

  it("accepts a valid config and valid spans", () => {
    expect(validateSpanConfig(source, tags)).toEqual([]);
    expect(validateSpans(source, tags, [span(0, 3), span(4, 7)])).toEqual([]);
  });

  it("reports config issues in order with exact copy", () => {
    const issues = validateSpanConfig({ id: "", text: "x", revision: "" }, [
      { id: "a", label: "A", code: "X", marker: "solid" },
      { id: "a", label: "  ", code: "X", marker: "solid" },
      // @ts-expect-error deliberately invalid marker
      { id: "c", label: "C", code: "Y", marker: "squiggle" },
      { id: "", label: "D", code: "Z", marker: "solid" },
    ]);
    expect(issues).toEqual([
      { code: "empty-source-id" },
      { code: "empty-revision" },
      { code: "duplicate-tag-id", tagId: "a" },
      { code: "empty-tag-label", tagId: "a" },
      { code: "duplicate-tag-code", tagCode: "X" },
      { code: "unknown-marker", tagId: "c" },
      { code: "empty-tag-id", index: 3 },
    ]);
    expect(issues.map(describeSpanConfigIssue)).toEqual([
      "The source text needs an id.",
      "The source text needs a revision.",
      'Two tags share the id "a".',
      'Tag "a" needs a label.',
      'Two tags share the code "X".',
      'Tag "c" needs a marker: solid, double, dotted, dashed or wavy.',
      "Tag 4 needs an id.",
    ]);
    expect(validateSpanConfig(source, [])).toEqual([{ code: "no-tags" }]);
    expect(describeSpanConfigIssue({ code: "no-tags" })).toBe("Add at least one tag to annotate with.");
    expect(
      validateSpanConfig(source, [{ id: "a", label: "A", code: " ", marker: "solid" }]),
    ).toEqual([{ code: "empty-tag-code", tagId: "a" }]);
    expect(describeSpanConfigIssue({ code: "empty-tag-code", tagId: "a" })).toBe(
      'Tag "a" needs a short code.',
    );
    // codes compare trimmed and case-sensitive
    expect(
      validateSpanConfig(source, [
        { id: "a", label: "A", code: "X", marker: "solid" },
        { id: "b", label: "B", code: " X ", marker: "solid" },
        { id: "c", label: "C", code: "x", marker: "solid" },
      ]),
    ).toEqual([{ code: "duplicate-tag-code", tagCode: "X" }]);
  });

  it("rejects whitespace-only ids and revisions with the same codes as empty ones", () => {
    for (const blank of [" ", "\t\n"]) {
      expect(validateSpanConfig({ ...source, id: blank }, tags)).toEqual([{ code: "empty-source-id" }]);
      expect(validateSpanConfig({ ...source, revision: blank }, tags)).toEqual([
        { code: "empty-revision" },
      ]);
      expect(
        validateSpanConfig(source, [tags[0]!, { id: blank, label: "B", code: "B", marker: "solid" }]),
      ).toEqual([{ code: "empty-tag-id", index: 1 }]);
      expect(validateSpans(source, tags, [span(0, 3), span(4, 7, { id: blank })])).toEqual([
        { code: "empty-span-id", index: 1 },
      ]);
    }
  });

  it("keeps a padded id exactly as given, distinct from the trimmed one", () => {
    const padded: SpanSource = { id: " r1 ", text: source.text, revision: " v1 " };
    const paddedTags: readonly SpanTag[] = [
      { id: " err ", label: "Error", code: "E", marker: "solid" },
      { id: "err", label: "Error again", code: "F", marker: "solid" },
    ];
    const spans: Span[] = [
      { ...createSpan(padded, { start: 0, end: 3 }, " err "), id: " a " },
      { ...createSpan(padded, { start: 4, end: 7 }, "err"), id: "a" },
    ];
    expect(validateSpanConfig(padded, paddedTags)).toEqual([]);
    expect(validateSpans(padded, paddedTags, spans)).toEqual([]);
    const decision = getSpanAnnotatorDecision(padded, paddedTags, spans);
    expect(decision).toEqual({ sourceId: " r1 ", revision: " v1 ", spans });
    expect(decision?.spans.map((s) => [s.id, s.sourceId, s.revision, s.tagId])).toEqual([
      [" a ", " r1 ", " v1 ", " err "],
      ["a", " r1 ", " v1 ", "err"],
    ]);
  });

  it("reports source text that isn't a string as invalid-text, never throwing", () => {
    for (const bad of [null, undefined, 5, {}, ["x"]]) {
      const broken = { ...source, text: bad as unknown as string };
      expect(validateSpanConfig(broken, tags)).toEqual([{ code: "invalid-text" }]);
      expect(getSpanAnnotatorCompletion(broken, tags, [])).toEqual({
        status: "invalid-config",
        issues: [{ code: "invalid-text" }],
      });
      expect(getSpanAnnotatorDecision(broken, tags, [])).toBeNull();
      expect(() => validateSpans(broken, tags, [])).not.toThrow();
    }
    expect(validateSpanConfig({ ...source, text: "" }, tags)).toEqual([]);
    expect(describeSpanConfigIssue({ code: "invalid-text" })).toBe("The source text has to be a string.");
  });

  it("reports a non-string id, revision, label or code from an untyped caller instead of throwing", () => {
    for (const bad of [null, undefined, 5]) {
      // An untyped caller, such as plain JavaScript or JSON, can pass anything.
      const loose = bad as unknown as string;
      expect(validateSpanConfig({ ...source, id: loose }, tags)).toEqual([{ code: "empty-source-id" }]);
      expect(validateSpanConfig({ ...source, revision: loose }, tags)).toEqual([
        { code: "empty-revision" },
      ]);
      expect(validateSpanConfig(source, [tags[0]!, { ...tags[1]!, id: loose }])).toEqual([
        { code: "empty-tag-id", index: 1 },
      ]);
      expect(validateSpanConfig(source, [tags[0]!, { ...tags[1]!, label: loose }])).toEqual([
        { code: "empty-tag-label", tagId: "note" },
      ]);
      expect(validateSpanConfig(source, [tags[0]!, { ...tags[1]!, code: loose }])).toEqual([
        { code: "empty-tag-code", tagId: "note" },
      ]);
      expect(validateSpans(source, tags, [span(0, 3, { id: loose })])).toEqual([
        { code: "empty-span-id", index: 0 },
      ]);
      expect(getSpanAnnotatorCompletion({ ...source, id: loose }, tags, [])).toEqual({
        status: "invalid-config",
        issues: [{ code: "empty-source-id" }],
      });
    }
  });

  it("reports the first failing check per span, in input order", () => {
    const spans: Span[] = [
      span(0, 3, { id: "" }),
      span(0, 3, { id: "frac", start: 1.5 }),
      span(0, 3, { id: "range", end: source.text.length + 1 }),
      span(0, 3, { id: "neg", start: -1 }),
      span(2, 2, { id: "empty", quote: "" }),
      span(0, 3, { id: "stale", revision: "v0", quote: "zzz" }),
      span(0, 3, { id: "quote", quote: "Tha" }),
      span(0, 3, { id: "tag", tagId: "nope" }),
    ];
    const issues = validateSpans(source, tags, spans);
    expect(issues).toEqual([
      { code: "empty-span-id", index: 0 },
      { code: "non-integer-offset", spanId: "frac" },
      { code: "out-of-range", spanId: "range" },
      { code: "out-of-range", spanId: "neg" },
      { code: "empty-span", spanId: "empty" },
      { code: "stale-revision", spanId: "stale", spanRevision: "v0", revision: "v1" },
      { code: "quote-mismatch", spanId: "quote" },
      { code: "unknown-tag", spanId: "tag", tagId: "nope" },
    ]);
    expect(issues.map(describeSpanIssue)).toEqual([
      "Span 1 needs an id.",
      'Span "frac" has offsets that aren\'t whole numbers.',
      'Span "range" runs past the edge of the text.',
      'Span "neg" runs past the edge of the text.',
      'Span "empty" is empty.',
      'Span "stale" was made on revision "v0", but the text is now revision "v1".',
      'Span "quote" doesn\'t match the text at its offsets.',
      'Span "tag" uses the tag "nope", which isn\'t in the tag list.',
    ]);
  });

  it("rejects a span made on another source, even when it would fit this text", () => {
    const elsewhere = span(4, 7, { sourceId: "r2" });
    expect(source.text.slice(elsewhere.start, elsewhere.end)).toBe(elsewhere.quote);
    expect(elsewhere.revision).toBe(source.revision);
    const issues = validateSpans(source, tags, [elsewhere]);
    expect(issues).toEqual([
      { code: "wrong-source", spanId: "4-7", spanSourceId: "r2", sourceId: "r1" },
    ]);
    expect(describeSpanIssue(issues[0]!)).toBe(
      'Span "4-7" was made on source "r2", but this is source "r1".',
    );
  });

  it("checks the source, then the revision, before the offsets", () => {
    const issues = validateSpans(source, tags, [
      span(0, 99, { id: "elsewhere", sourceId: "other" }),
      span(0, 99, { id: "old", revision: "v0" }),
      span(0, 3, { id: "both", sourceId: "other", revision: "v0" }),
      span(1.5, 3, { id: "fraction", sourceId: "other" }),
      span(5, 2, { id: "backwards", revision: "v0" }),
    ]);
    expect(issues).toEqual([
      { code: "wrong-source", spanId: "elsewhere", spanSourceId: "other", sourceId: "r1" },
      { code: "stale-revision", spanId: "old", spanRevision: "v0", revision: "v1" },
      { code: "wrong-source", spanId: "both", spanSourceId: "other", sourceId: "r1" },
      { code: "wrong-source", spanId: "fraction", spanSourceId: "other", sourceId: "r1" },
      { code: "stale-revision", spanId: "backwards", spanRevision: "v0", revision: "v1" },
    ]);
    // The id checks still come first.
    expect(
      validateSpans(source, tags, [span(0, 3, { id: "", sourceId: "other" })]),
    ).toEqual([{ code: "empty-span-id", index: 0 }]);
  });

  it("reports a duplicate span id once, at the second occurrence", () => {
    const issues = validateSpans(source, tags, [span(0, 3, { id: "d" }), span(4, 7, { id: "d" })]);
    expect(issues).toEqual([{ code: "duplicate-span-id", spanId: "d" }]);
    expect(describeSpanIssue(issues[0]!)).toBe('Two spans share the id "d".');
  });

  it("reports overlaps but not touching spans", () => {
    const issues = validateSpans(source, tags, [span(0, 5), span(3, 8)]);
    expect(issues).toEqual([{ code: "overlap", spanId: "3-8", otherSpanId: "0-5" }]);
    expect(describeSpanIssue(issues[0]!)).toBe(
      'Span "3-8" overlaps span "0-5". Overlapping spans aren\'t supported yet.',
    );
    expect(validateSpans(source, tags, [span(0, 5), span(5, 8)])).toEqual([]);
  });

  it("reports every overlap, including one with a span that already overlaps another", () => {
    // B overlaps A, and C sits inside B but past the end of A.
    expect(validateSpans(source, tags, [span(0, 5), span(2, 10), span(6, 8)])).toEqual([
      { code: "overlap", spanId: "2-10", otherSpanId: "0-5" },
      { code: "overlap", spanId: "6-8", otherSpanId: "2-10" },
    ]);
    // A span that ends first doesn't hide the longer one from a later span.
    expect(validateSpans(source, tags, [span(0, 10), span(2, 5), span(6, 8)])).toEqual([
      { code: "overlap", spanId: "2-5", otherSpanId: "0-10" },
      { code: "overlap", spanId: "6-8", otherSpanId: "0-10" },
    ]);
  });

  it("snaps to grapheme boundaries", () => {
    const family = "👨\u200D👩\u200D👧";
    const emoji = `a${family}b`;
    expect(snapToGraphemes(emoji, { start: 3, end: 4 })).toEqual({ start: 1, end: 1 + family.length });
    expect(snapToGraphemes("e\u0301x", { start: 1, end: 3 })).toEqual({ start: 0, end: 3 });
    expect(snapToGraphemes("🇫🇷", { start: 1, end: 3 })).toEqual({ start: 0, end: 4 });
    const lone = snapToGraphemes("😀😀", { start: 1, end: 3 });
    expect(lone).toEqual({ start: 0, end: 4 });
    expect(snapToGraphemes("hello", { start: -3, end: 99 })).toEqual({ start: 0, end: 5 });
    expect(snapToGraphemes("hello", { start: 4, end: 2 })).toEqual({ start: 2, end: 4 });
    expect(snapToGraphemes("hello", { start: 1, end: 3 })).toEqual({ start: 1, end: 3 });
  });

  it("snaps and finds sentences near the end of a long text", () => {
    const family = "\u{1F468}\u200D\u{1F469}\u200D\u{1F467}";
    const lead = "Word. ".repeat(2_500);
    const text = `${lead}The end ${family}!`;
    expect(text.length).toBeGreaterThan(10_000);
    const at = text.indexOf(family);
    expect(at).toBeGreaterThan(10_000);

    // Both ends inside the family emoji: the range grows to the whole emoji.
    expect(snapToGraphemes(text, { start: at + 3, end: at + 5 })).toEqual({
      start: at,
      end: at + family.length,
    });
    // Ends already on a boundary stay put, including the end of the text.
    expect(snapToGraphemes(text, { start: at, end: text.length })).toEqual({
      start: at,
      end: text.length,
    });
    expect(snapToGraphemes(text, { start: text.length, end: text.length })).toEqual({
      start: text.length,
      end: text.length,
    });

    const last = { start: lead.length, end: text.length };
    expect(sentenceRangeAt(text, at + 3)).toEqual(last);
    expect(sentenceRangeAt(text, text.length)).toEqual(last);
    expect(sentenceRangeAt(text, -1)).toEqual(last);
    expect(sentenceRangeAt(text, 7)).toEqual({ start: 6, end: 12 });
  });

  it("only avoids splitting a surrogate pair when Intl.Segmenter is missing", () => {
    const original = Object.getOwnPropertyDescriptor(Intl, "Segmenter");
    Object.defineProperty(Intl, "Segmenter", { value: undefined, configurable: true, writable: true });
    try {
      expect(snapToGraphemes("a😀b", { start: 2, end: 3 })).toEqual({ start: 1, end: 3 });
      expect(snapToGraphemes("a😀b", { start: 2, end: 2 })).toEqual({ start: 1, end: 3 });
      expect(snapToGraphemes("abc", { start: 1, end: 2 })).toEqual({ start: 1, end: 2 });
    } finally {
      if (original) Object.defineProperty(Intl, "Segmenter", original);
    }
    expect(typeof Intl.Segmenter).toBe("function");
  });

  it("makes one grapheme and one sentence segmenter, and new ones when Intl.Segmenter is replaced", () => {
    const original = Object.getOwnPropertyDescriptor(Intl, "Segmenter");
    const Real = Intl.Segmenter;
    /** A real Segmenter that records the granularity of each one made. */
    function counting() {
      const made: (string | undefined)[] = [];
      class Counting extends Real {
        constructor(...args: ConstructorParameters<typeof Intl.Segmenter>) {
          super(...args);
          made.push(args[1]?.granularity);
        }
      }
      return { Counting, made };
    }
    const install = (value: unknown) =>
      Object.defineProperty(Intl, "Segmenter", { value, configurable: true, writable: true });

    const text = "a\u{1F600}b. Two.";
    const first = counting();
    install(first.Counting);
    try {
      for (let round = 0; round < 3; round += 1) {
        expect(snapToGraphemes(text, { start: 2, end: 2 })).toEqual({ start: 1, end: 3 });
        expect(isGraphemeBoundary(text, 2)).toBe(false);
        expect(sentenceRangeAt(text, 0)).toEqual({ start: 0, end: 6 });
      }
      expect(first.made).toEqual(["grapheme", "sentence"]);

      // A polyfill or a test can replace the constructor: the next call uses the new one.
      const second = counting();
      install(second.Counting);
      expect(snapToGraphemes(text, { start: 2, end: 2 })).toEqual({ start: 1, end: 3 });
      expect(sentenceRangeAt(text, 8)).toEqual({ start: 6, end: 10 });
      expect(second.made).toEqual(["grapheme", "sentence"]);
      expect(first.made).toHaveLength(2);

      // Removing it still gives the documented fallback and TypeError.
      install(undefined);
      expect(snapToGraphemes("éx", { start: 0, end: 1 })).toEqual({ start: 0, end: 1 });
      expect(() => sentenceRangeAt(text, 0)).toThrow(TypeError);
    } finally {
      if (original) Object.defineProperty(Intl, "Segmenter", original);
    }
    expect(Intl.Segmenter).toBe(Real);
    expect(snapToGraphemes("éx", { start: 0, end: 1 })).toEqual({ start: 0, end: 2 });
  });

  it("finds the sentence around an offset", () => {
    const text = "One. Two two. Three";
    expect(sentenceRangeAt(text, 7)).toEqual({ start: 5, end: 14 });
    expect(text.slice(5, 14)).toBe("Two two. ");
    expect(sentenceRangeAt(text, text.length)).toEqual({ start: 14, end: 19 });
    expect(sentenceRangeAt("", 0)).toBeNull();
  });

  it("finds the first overlapping span", () => {
    const spans = [span(0, 3), span(4, 7)];
    expect(findOverlap(spans, { start: 2, end: 5 })).toBe(spans[0]);
    expect(findOverlap(spans, { start: 3, end: 4 })).toBeNull();
    expect(findOverlap(spans, { start: 6, end: 9 })).toBe(spans[1]);
  });

  it("creates a positional span with the exact quote, bound to its source", () => {
    expect(createSpan(source, { start: 4, end: 9 }, "err")).toEqual({
      id: "4-9",
      sourceId: "r1",
      start: 4,
      end: 9,
      quote: source.text.slice(4, 9),
      revision: "v1",
      tagId: "err",
    });
  });

  it("adds -2, -3 and so on when the positional id is already taken", () => {
    // A consumer span can keep an id like "4-9" after it moves to other offsets.
    const moved = span(10, 13, { id: "4-9" });
    expect(createSpan(source, { start: 4, end: 9 }, "err", [moved]).id).toBe("4-9-2");
    expect(
      createSpan(source, { start: 4, end: 9 }, "err", [moved, span(14, 18, { id: "4-9-2" })]).id,
    ).toBe("4-9-3");
    // A suffixed id alone doesn't take the plain one.
    expect(createSpan(source, { start: 4, end: 9 }, "err", [span(14, 18, { id: "4-9-2" })]).id).toBe(
      "4-9",
    );
    const added = createSpan(source, { start: 4, end: 9 }, "err", [moved]);
    expect(validateSpans(source, tags, [moved, added])).toEqual([]);
  });

  it("sorts without mutating", () => {
    const input: readonly Span[] = [span(4, 7), span(0, 5), span(0, 3), span(0, 3, { id: "0-3a" })];
    const copy = [...input];
    const sorted = sortSpans(input);
    expect(sorted.map((s) => s.id)).toEqual(["0-3", "0-3a", "0-5", "4-7"]);
    expect(input).toEqual(copy);
    expect(sorted).not.toBe(input);
  });

  it("maps textarea offsets back to source offsets across CRLF and lone CR", () => {
    const text = "a\r\nb\rc";
    expect([0, 1, 2, 3, 4, 5].map((o) => textareaToSourceOffset(text, o))).toEqual([0, 1, 3, 4, 5, 6]);
    for (const o of [0, 1, 2, 3, 4, 5]) {
      expect(sourceToTextareaOffset(text, textareaToSourceOffset(text, o))).toBe(o);
    }
    expect(sourceToTextareaOffset(text, 2)).toBe(2);
    expect(textareaToSourceOffset(text, -4)).toBe(0);
    expect(textareaToSourceOffset(text, 99)).toBe(6);
    expect(sourceToTextareaOffset(text, 99)).toBe(5);
    expect(sourceToTextareaOffset(text, -1)).toBe(0);
  });

  it("orders completion: config, then spans, then required, then complete", () => {
    expect(getSpanAnnotatorCompletion(source, [], [span(0, 99)], { required: true })).toEqual({
      status: "invalid-config",
      issues: [{ code: "no-tags" }],
    });
    expect(getSpanAnnotatorCompletion(source, tags, [span(0, 99)], { required: true })).toEqual({
      status: "invalid-spans",
      issues: [{ code: "out-of-range", spanId: "0-99" }],
    });
    expect(getSpanAnnotatorCompletion(source, tags, [], { required: true })).toEqual({ status: "incomplete" });
    expect(getSpanAnnotatorCompletion(source, tags, [])).toEqual({ status: "complete" });
    expect(getSpanAnnotatorCompletion(source, tags, [span(0, 3)], { required: true })).toEqual({
      status: "complete",
    });
  });

  describe("spans that split a character", () => {
    /** Validate one span over text.slice(start, end), with a matching quote and revision. */
    function check(text: string, start: number, end: number, over: Partial<Span> = {}) {
      const at: SpanSource = { id: "g1", text, revision: "v1" };
      return validateSpans(at, tags, [
        {
          id: `${start}-${end}`,
          sourceId: "g1",
          start,
          end,
          quote: text.slice(start, end),
          revision: "v1",
          tagId: "err",
          ...over,
        },
      ]);
    }

    it("rejects a span that ends inside a surrogate pair", () => {
      // U+1F600 is one emoji, two UTF-16 code units.
      const text = "A\u{1F600}B";
      expect(check(text, 1, 2)).toEqual([{ code: "splits-surrogate-pair", spanId: "1-2", edge: "end" }]);
      expect(check(text, 1, 3)).toEqual([]);
    });

    it("reports the start edge when the span starts inside a surrogate pair, and the start first when both do", () => {
      const text = "A\u{1F600}B";
      expect(check(text, 2, 4)).toEqual([{ code: "splits-surrogate-pair", spanId: "2-4", edge: "start" }]);
      expect(check(text, 1, 4)).toEqual([]);
      expect(check("\u{1F600}\u{1F600}", 1, 3)).toEqual([
        { code: "splits-surrogate-pair", spanId: "1-3", edge: "start" },
      ]);
    });

    it("never counts a lone surrogate as half of a pair", () => {
      // A high surrogate at the end, and a low surrogate at the start.
      expect(check("a\uD83D", 1, 2)).toEqual([]);
      expect(check("\uDE00a", 0, 1)).toEqual([]);
      // A lone high surrogate before a whole pair: only the pair can be split.
      expect(check("\uD83D\u{1F600}", 0, 1)).toEqual([]);
      expect(check("\uD83D\u{1F600}", 0, 2)).toEqual([
        { code: "splits-surrogate-pair", spanId: "0-2", edge: "end" },
      ]);
    });

    it("accepts an edge between a letter and its combining accent", () => {
      const text = "e\u0301x";
      expect(check(text, 0, 1)).toEqual([]);
      expect(check(text, 1, 3)).toEqual([]);
      expect(check(text, 0, 2)).toEqual([]);
    });

    it("accepts an edge between emoji joined by a ZWJ, and still rejects one inside either emoji", () => {
      const text = "\u{1F469}\u200D\u{1F467}";
      expect(text.length).toBe(5);
      expect(check(text, 0, 2)).toEqual([]);
      expect(check(text, 0, 3)).toEqual([]);
      expect(check(text, 3, 5)).toEqual([]);
      expect(check(text, 0, 1)).toEqual([{ code: "splits-surrogate-pair", spanId: "0-1", edge: "end" }]);
      expect(check(text, 4, 5)).toEqual([{ code: "splits-surrogate-pair", spanId: "4-5", edge: "start" }]);
    });

    it("accepts an edge between an emoji and its skin-tone modifier", () => {
      const text = "\u{1F44D}\u{1F3FD}";
      expect(check(text, 0, 2)).toEqual([]);
      expect(check(text, 2, 4)).toEqual([]);
      expect(check(text, 0, 3)).toEqual([{ code: "splits-surrogate-pair", spanId: "0-3", edge: "end" }]);
    });

    it("accepts an edge between the two regional indicators of a flag", () => {
      const text = "\u{1F1FA}\u{1F1F8}\u{1F1EB}\u{1F1F7}";
      expect(check(text, 0, 2)).toEqual([]);
      expect(check(text, 2, 6)).toEqual([]);
      expect(check(text, 0, 1)).toEqual([{ code: "splits-surrogate-pair", spanId: "0-1", edge: "end" }]);
    });

    it("accepts an edge inside an Indic conjunct", () => {
      // Ka, virama, ssa: one character since Unicode 15.1, two before it.
      const text = "\u0915\u094D\u0937";
      expect(check(text, 0, 1)).toEqual([]);
      expect(check(text, 0, 2)).toEqual([]);
      expect(check(text, 2, 3)).toEqual([]);
    });

    it("accepts an edge between CR and LF", () => {
      const text = "a\r\nb";
      expect(check(text, 0, 2)).toEqual([]);
      expect(check(text, 2, 4)).toEqual([]);
    });

    it("checks the quote before the character edges, and the edges before the tag", () => {
      const text = "A\u{1F600}B";
      expect(check(text, 1, 2, { quote: "A" })).toEqual([{ code: "quote-mismatch", spanId: "1-2" }]);
      expect(check(text, 1, 2, { tagId: "nope" })).toEqual([
        { code: "splits-surrogate-pair", spanId: "1-2", edge: "end" },
      ]);
    });

    it("describes each edge", () => {
      expect(describeSpanIssue({ code: "splits-surrogate-pair", spanId: "s", edge: "start" })).toBe(
        'Span "s" starts in the middle of a character.',
      );
      expect(describeSpanIssue({ code: "splits-surrogate-pair", spanId: "s", edge: "end" })).toBe(
        'Span "s" ends in the middle of a character.',
      );
    });

    it("never adjusts the rejected span", () => {
      const text = "A\u{1F600}B";
      const spans: Span[] = [
        { id: "x", sourceId: "g1", start: 1, end: 2, quote: text.slice(1, 2), revision: "v1", tagId: "err" },
      ];
      const copy = structuredClone(spans);
      const at: SpanSource = { id: "g1", text, revision: "v1" };
      expect(getSpanAnnotatorCompletion(at, tags, spans)).toEqual({
        status: "invalid-spans",
        issues: [{ code: "splits-surrogate-pair", spanId: "x", edge: "end" }],
      });
      expect(getSpanAnnotatorDecision(at, tags, spans)).toBeNull();
      expect(spans).toEqual(copy);
    });

    it("gives the same result without Intl.Segmenter", () => {
      const cases: readonly [string, number, number][] = [
        ["A\u{1F600}B", 1, 2],
        ["A\u{1F600}B", 2, 4],
        ["A\u{1F600}B", 1, 3],
        ["e\u0301x", 0, 1],
        ["\u{1F469}\u200D\u{1F467}", 0, 3],
        ["\u{1F44D}\u{1F3FD}", 0, 2],
        ["\u{1F1FA}\u{1F1F8}", 0, 2],
        ["\u0915\u094D\u0937", 0, 2],
        ["a\r\nb", 0, 2],
      ];
      const results = () => cases.map(([text, start, end]) => check(text, start, end));
      const withSegmenter = results();
      expect(withSegmenter.filter((issues) => issues.length > 0)).toHaveLength(2);

      // Only Segmenter matters to this module; the rest of Intl isn't used.
      vi.stubGlobal("Intl", { ...Intl, Segmenter: undefined });
      try {
        expect(getGraphemeSegmentation()).toBe("code-point");
        expect(results()).toEqual(withSegmenter);
      } finally {
        vi.unstubAllGlobals();
      }
      expect(typeof Intl.Segmenter).toBe("function");
    });
  });

  describe("without Intl.Segmenter", () => {
    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it("reports grapheme segmentation while Intl.Segmenter is there", () => {
      expect(getGraphemeSegmentation()).toBe("grapheme");
    });

    it("reports code-point segmentation, still keeps surrogate pairs whole, and can split longer clusters", () => {
      // Only Segmenter matters to this module; the rest of Intl isn't used.
      vi.stubGlobal("Intl", { ...Intl, Segmenter: undefined });
      expect(getGraphemeSegmentation()).toBe("code-point");

      // A surrogate pair is still never split.
      const emoji = "A\u{1F600}B";
      expect(isGraphemeBoundary(emoji, 2)).toBe(false);
      expect(snapToGraphemes(emoji, { start: 2, end: 2 })).toEqual({ start: 1, end: 3 });

      // The degraded mode: a letter and its combining accent count as two characters.
      const accent = "e\u0301x";
      expect(isGraphemeBoundary(accent, 1)).toBe(true);
      expect(snapToGraphemes(accent, { start: 0, end: 1 })).toEqual({ start: 0, end: 1 });
    });

    it("restores Intl.Segmenter after the stub", () => {
      expect(typeof Intl.Segmenter).toBe("function");
      expect(getGraphemeSegmentation()).toBe("grapheme");
    });
  });

  it("tells whether an offset is a grapheme boundary", () => {
    const boundaries = (text: string) =>
      Array.from({ length: text.length + 1 }, (_, offset) => isGraphemeBoundary(text, offset));
    expect(boundaries("A\u{1F600}B")).toEqual([true, true, false, true, true]);
    expect(boundaries("e\u0301x")).toEqual([true, false, true, true]);
    expect(boundaries("\u{1F469}\u200D\u{1F467}")).toEqual([true, false, false, false, false, true]);
    expect(boundaries("\u{1F1FA}\u{1F1F8}\u{1F1EB}\u{1F1F7}")).toEqual([
      true, false, false, false, true, false, false, false, true,
    ]);
    expect(boundaries("a\r\nb")).toEqual([true, true, false, true, true]);
    expect(boundaries("")).toEqual([true]);
    // An offset outside the text, or not a whole number, is not a boundary in it.
    expect(isGraphemeBoundary("abc", -1)).toBe(false);
    expect(isGraphemeBoundary("abc", 4)).toBe(false);
    expect(isGraphemeBoundary("abc", 1.5)).toBe(false);
  });

  it("returns a sorted decision only when complete", () => {
    expect(getSpanAnnotatorDecision(source, [], [], {})).toBeNull();
    expect(getSpanAnnotatorDecision(source, tags, [span(0, 99)])).toBeNull();
    expect(getSpanAnnotatorDecision(source, tags, [], { required: true })).toBeNull();
    expect(getSpanAnnotatorDecision(source, tags, [span(4, 7), span(0, 3)])).toEqual({
      sourceId: "r1",
      revision: "v1",
      spans: [span(0, 3), span(4, 7)],
    });
  });

  it("serializes each span with its source id", () => {
    const decision = getSpanAnnotatorDecision(source, tags, [
      createSpan(source, { start: 4, end: 7 }, "note"),
    ]);
    expect(JSON.parse(JSON.stringify(decision))).toEqual({
      sourceId: "r1",
      revision: "v1",
      spans: [{ id: "4-7", sourceId: "r1", start: 4, end: 7, quote: "cat", revision: "v1", tagId: "note" }],
    });
  });
});
