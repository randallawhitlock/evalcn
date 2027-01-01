// Keep this statement above the license: the shadcn CLI drops a leading comment when no statement precedes it.
export {};

/**
 * Span Annotator, from evalcn
 * https://github.com/randallawhitlock/evalcn
 *
 * MIT License
 *
 * Copyright (c) 2026 Randall Whitlock
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

export type SpanMarker = "solid" | "double" | "dotted" | "dashed" | "wavy";

export const SPAN_MARKERS: readonly SpanMarker[] = ["solid", "double", "dotted", "dashed", "wavy"];

export interface SpanTag {
  id: string;
  label: string;
  code: string;
  marker: SpanMarker;
  description?: string | undefined;
}

export interface SpanSource {
  id: string;
  text: string;
  revision: string;
  label?: string | undefined;
}

export interface Span {
  id: string;
  /** The id of the source the span was made on. */
  sourceId: string;
  start: number;
  end: number;
  quote: string;
  revision: string;
  tagId: string;
}

export type SpanAnnotatorValue = readonly Span[];

export interface SpanRange {
  start: number;
  end: number;
}

export type SpanConfigIssue =
  | { code: "empty-source-id" }
  | { code: "empty-revision" }
  | { code: "invalid-text" }
  | { code: "no-tags" }
  | { code: "empty-tag-id"; index: number }
  | { code: "duplicate-tag-id"; tagId: string }
  | { code: "empty-tag-label"; tagId: string }
  | { code: "empty-tag-code"; tagId: string }
  | { code: "duplicate-tag-code"; tagCode: string }
  | { code: "unknown-marker"; tagId: string };

/**
 * A problem with one span, as validateSpans reports it. "splits-surrogate-pair"
 * means an edge falls between the two halves of a surrogate pair, such as half
 * of an emoji. An edge inside a longer grapheme cluster, such as between a
 * letter and its combining accent, is not an issue.
 */
export type SpanIssue =
  | { code: "empty-span-id"; index: number }
  | { code: "duplicate-span-id"; spanId: string }
  | { code: "wrong-source"; spanId: string; spanSourceId: string; sourceId: string }
  | { code: "stale-revision"; spanId: string; spanRevision: string; revision: string }
  | { code: "non-integer-offset"; spanId: string }
  | { code: "out-of-range"; spanId: string }
  | { code: "empty-span"; spanId: string }
  | { code: "quote-mismatch"; spanId: string }
  | { code: "splits-surrogate-pair"; spanId: string; edge: "start" | "end" }
  | { code: "unknown-tag"; spanId: string; tagId: string }
  | { code: "overlap"; spanId: string; otherSpanId: string };

/**
 * Empty, whitespace only, or not a string at all. The types allow only
 * strings, but an untyped caller can pass anything, and a bad value is
 * reported, never thrown on.
 */
function isBlank(value: unknown): boolean {
  return typeof value !== "string" || value.trim() === "";
}

export function validateSpanConfig(
  source: SpanSource,
  tags: readonly SpanTag[],
): readonly SpanConfigIssue[] {
  const issues: SpanConfigIssue[] = [];
  // Blank means empty or whitespace only. A valid id is never trimmed.
  if (isBlank(source.id)) issues.push({ code: "empty-source-id" });
  if (isBlank(source.revision)) issues.push({ code: "empty-revision" });
  // The empty string is a valid text. Anything that isn't a string is not.
  if (typeof source.text !== "string") issues.push({ code: "invalid-text" });
  if (tags.length === 0) issues.push({ code: "no-tags" });

  const ids = new Set<string>();
  const codes = new Set<string>();
  tags.forEach((tag, index) => {
    if (isBlank(tag.id)) {
      issues.push({ code: "empty-tag-id", index });
      return;
    }
    if (ids.has(tag.id)) issues.push({ code: "duplicate-tag-id", tagId: tag.id });
    ids.add(tag.id);
    if (isBlank(tag.label)) issues.push({ code: "empty-tag-label", tagId: tag.id });
    const code = typeof tag.code === "string" ? tag.code.trim() : "";
    if (code === "") {
      issues.push({ code: "empty-tag-code", tagId: tag.id });
    } else {
      if (codes.has(code)) issues.push({ code: "duplicate-tag-code", tagCode: code });
      codes.add(code);
    }
    if (!SPAN_MARKERS.includes(tag.marker)) {
      issues.push({ code: "unknown-marker", tagId: tag.id });
    }
  });
  return issues;
}

/**
 * Every problem with the spans, for this source and these tags. Each span
 * reports its first failing check; overlaps are checked among the rest. In
 * text order, every span that overlaps an earlier one is reported once,
 * against the earlier span that reaches furthest.
 *
 * A span edge between the two halves of a surrogate pair (half of an emoji or
 * another character outside the Basic Multilingual Plane) is rejected. That
 * check reads UTF-16 code units only, so it gives the same result in every
 * runtime, with or without Intl.Segmenter. An edge inside a longer grapheme
 * cluster, such as between a letter and its combining accent, inside a ZWJ
 * sequence or a flag, or between CR and LF, is accepted: where those
 * clusters end depends on the runtime's Unicode version, so a span saved in
 * one browser could otherwise be rejected in another. Selections made in the
 * component still snap to whole graphemes; see snapToGraphemes.
 */
export function validateSpans(
  source: SpanSource,
  tags: readonly SpanTag[],
  spans: SpanAnnotatorValue,
): readonly SpanIssue[] {
  const issues: SpanIssue[] = [];
  // Not a string is reported by validateSpanConfig. Here it only keeps this from throwing.
  const text = typeof source.text === "string" ? source.text : "";
  const tagIds = new Set(tags.map((tag) => tag.id));
  const seen = new Set<string>();
  const clean: Span[] = [];

  spans.forEach((span, index) => {
    if (isBlank(span.id)) {
      issues.push({ code: "empty-span-id", index });
      return;
    }
    if (seen.has(span.id)) {
      issues.push({ code: "duplicate-span-id", spanId: span.id });
      return;
    }
    seen.add(span.id);
    // A span from other content or an older revision has offsets into some
    // other text, so the source checks come before any check of the offsets.
    if (span.sourceId !== source.id) {
      issues.push({
        code: "wrong-source",
        spanId: span.id,
        spanSourceId: span.sourceId,
        sourceId: source.id,
      });
    } else if (span.revision !== source.revision) {
      issues.push({
        code: "stale-revision",
        spanId: span.id,
        spanRevision: span.revision,
        revision: source.revision,
      });
    } else if (!Number.isInteger(span.start) || !Number.isInteger(span.end)) {
      issues.push({ code: "non-integer-offset", spanId: span.id });
    } else if (span.start < 0 || span.end > text.length) {
      issues.push({ code: "out-of-range", spanId: span.id });
    } else if (span.start >= span.end) {
      issues.push({ code: "empty-span", spanId: span.id });
    } else if (text.slice(span.start, span.end) !== span.quote) {
      issues.push({ code: "quote-mismatch", spanId: span.id });
    } else if (splitsSurrogatePair(text, span.start)) {
      issues.push({ code: "splits-surrogate-pair", spanId: span.id, edge: "start" });
    } else if (splitsSurrogatePair(text, span.end)) {
      issues.push({ code: "splits-surrogate-pair", spanId: span.id, edge: "end" });
    } else if (!tagIds.has(span.tagId)) {
      issues.push({ code: "unknown-tag", spanId: span.id, tagId: span.tagId });
    } else {
      clean.push(span);
    }
  });

  // previous is the span that reaches furthest so far, so a span that
  // overlaps one that was already reported is reported too.
  let previous: Span | null = null;
  for (const span of sortSpans(clean)) {
    if (previous !== null && span.start < previous.end) {
      issues.push({ code: "overlap", spanId: span.id, otherSpanId: previous.id });
      if (span.end > previous.end) previous = span;
    } else {
      previous = span;
    }
  }
  return issues;
}

export function describeSpanConfigIssue(issue: SpanConfigIssue): string {
  switch (issue.code) {
    case "empty-source-id":
      return "The source text needs an id.";
    case "empty-revision":
      return "The source text needs a revision.";
    case "invalid-text":
      return "The source text has to be a string.";
    case "no-tags":
      return "Add at least one tag to annotate with.";
    case "empty-tag-id":
      return `Tag ${issue.index + 1} needs an id.`;
    case "duplicate-tag-id":
      return `Two tags share the id "${issue.tagId}".`;
    case "empty-tag-label":
      return `Tag "${issue.tagId}" needs a label.`;
    case "empty-tag-code":
      return `Tag "${issue.tagId}" needs a short code.`;
    case "duplicate-tag-code":
      return `Two tags share the code "${issue.tagCode}".`;
    case "unknown-marker":
      return `Tag "${issue.tagId}" needs a marker: solid, double, dotted, dashed or wavy.`;
  }
}

export function describeSpanIssue(issue: SpanIssue): string {
  switch (issue.code) {
    case "empty-span-id":
      return `Span ${issue.index + 1} needs an id.`;
    case "duplicate-span-id":
      return `Two spans share the id "${issue.spanId}".`;
    case "wrong-source":
      return `Span "${issue.spanId}" was made on source "${issue.spanSourceId}", but this is source "${issue.sourceId}".`;
    case "stale-revision":
      return `Span "${issue.spanId}" was made on revision "${issue.spanRevision}", but the text is now revision "${issue.revision}".`;
    case "non-integer-offset":
      return `Span "${issue.spanId}" has offsets that aren't whole numbers.`;
    case "out-of-range":
      return `Span "${issue.spanId}" runs past the edge of the text.`;
    case "empty-span":
      return `Span "${issue.spanId}" is empty.`;
    case "quote-mismatch":
      return `Span "${issue.spanId}" doesn't match the text at its offsets.`;
    case "splits-surrogate-pair":
      return issue.edge === "start"
        ? `Span "${issue.spanId}" starts in the middle of a character.`
        : `Span "${issue.spanId}" ends in the middle of a character.`;
    case "unknown-tag":
      return `Span "${issue.spanId}" uses the tag "${issue.tagId}", which isn't in the tag list.`;
    case "overlap":
      return `Span "${issue.spanId}" overlaps span "${issue.otherSpanId}". Overlapping spans aren't supported yet.`;
  }
}

function isHighSurrogate(code: number): boolean {
  return code >= 0xd800 && code <= 0xdbff;
}

function isLowSurrogate(code: number): boolean {
  return code >= 0xdc00 && code <= 0xdfff;
}

/** Whether `offset` falls between a high surrogate and the low surrogate after it. */
function splitsSurrogatePair(text: string, offset: number): boolean {
  return (
    offset > 0 &&
    offset < text.length &&
    isHighSurrogate(text.charCodeAt(offset - 1)) &&
    isLowSurrogate(text.charCodeAt(offset))
  );
}

/**
 * How this module finds character boundaries for selections, in
 * snapToGraphemes and isGraphemeBoundary: "grapheme" when the runtime has
 * Intl.Segmenter, so whole grapheme clusters are kept together, and
 * "code-point" when it doesn't, so only surrogate pairs are. In "code-point"
 * mode, combining marks, ZWJ sequences, flags and CRLF can be split by a
 * selection. validateSpans doesn't depend on it.
 */
export function getGraphemeSegmentation(): "grapheme" | "code-point" {
  return typeof Intl !== "undefined" && typeof Intl.Segmenter === "function"
    ? "grapheme"
    : "code-point";
}

interface SegmenterCache {
  /** The Intl.Segmenter these were made with. */
  from: typeof Intl.Segmenter;
  grapheme: Intl.Segmenter | null;
  sentence: Intl.Segmenter | null;
}

let segmenters: SegmenterCache | null = null;

/**
 * One segmenter per granularity, made on first use and then reused, since
 * snapToGraphemes runs on every selectionchange. If Intl.Segmenter has been
 * replaced since, as a polyfill or a test can do, new ones are made from it.
 * Where it is missing, this throws a TypeError, so check
 * getGraphemeSegmentation() first.
 */
function segmenterFor(granularity: "grapheme" | "sentence"): Intl.Segmenter {
  const Segmenter = Intl.Segmenter;
  if (segmenters === null || segmenters.from !== Segmenter) {
    segmenters = { from: Segmenter, grapheme: null, sentence: null };
  }
  const made = segmenters[granularity] ?? new Segmenter(undefined, { granularity });
  segmenters[granularity] = made;
  return made;
}

/**
 * Whether `offset` falls between two graphemes of `text`. 0 and `text.length`
 * always do. An offset outside the text, or not a whole number, doesn't.
 *
 * Full grapheme-cluster boundaries need Intl.Segmenter. Without it, only
 * surrogate pairs are kept together: an offset inside a combining sequence, a
 * ZWJ sequence, a flag or a CRLF counts as a boundary. getGraphemeSegmentation()
 * says which mode is in use.
 */
export function isGraphemeBoundary(text: string, offset: number): boolean {
  if (!Number.isInteger(offset) || offset < 0 || offset > text.length) return false;
  if (offset === 0 || offset === text.length) return true;
  if (getGraphemeSegmentation() === "code-point") return !splitsSurrogatePair(text, offset);
  return segmenterFor("grapheme").segment(text).containing(offset)?.index === offset;
}

/**
 * The range clamped to the text, ordered, and grown outward to whole
 * graphemes.
 *
 * Full grapheme-cluster boundaries need Intl.Segmenter. Without it, only
 * surrogate pairs are kept together, so the range can still split a combining
 * mark from its letter, a ZWJ sequence, a flag or a CRLF.
 * getGraphemeSegmentation() says which mode is in use.
 */
export function snapToGraphemes(text: string, range: SpanRange): SpanRange {
  const clamp = (n: number) => Math.min(Math.max(n, 0), text.length);
  const a = clamp(range.start);
  const b = clamp(range.end);
  let start = Math.min(a, b);
  let end = Math.max(a, b);

  if (getGraphemeSegmentation() === "code-point") {
    if (splitsSurrogatePair(text, start)) start -= 1;
    if (splitsSurrogatePair(text, end)) end += 1;
    return { start, end };
  }

  // containing() looks up one grapheme without walking the text from the start,
  // which matters during a drag over a long text. It returns undefined at the end.
  const segments = segmenterFor("grapheme").segment(text);
  const atStart = segments.containing(start);
  const atEnd = segments.containing(end);
  return {
    start: atStart !== undefined && atStart.index < start ? atStart.index : start,
    end: atEnd !== undefined && atEnd.index < end ? atEnd.index + atEnd.segment.length : end,
  };
}

/**
 * The sentence holding the offset. An offset outside the text gets the last
 * sentence.
 *
 * Needs Intl.Segmenter. Where it is missing, any text but an empty one throws
 * a TypeError. Check getGraphemeSegmentation() === "grapheme" first, as the
 * component does before it shows "Select the whole sentence".
 */
export function sentenceRangeAt(text: string, offset: number): SpanRange | null {
  if (text.length === 0) return null;
  const segments = segmenterFor("sentence").segment(text);
  const inside = offset >= 0 && offset < text.length;
  const sentence = segments.containing(inside ? offset : text.length - 1);
  if (sentence === undefined) return null;
  return { start: sentence.index, end: sentence.index + sentence.segment.length };
}

export function findOverlap(spans: SpanAnnotatorValue, range: SpanRange): Span | null {
  return spans.find((span) => span.start < range.end && range.start < span.end) ?? null;
}

/**
 * A new span with the positional id "start-end". If a span in `existing`
 * already has that id, for example one that kept its id after moving, the
 * new span gets "start-end-2", "-3" and so on, whichever is free first.
 */
export function createSpan(
  source: SpanSource,
  range: SpanRange,
  tagId: string,
  existing: SpanAnnotatorValue = [],
): Span {
  const { start, end } = range;
  const base = `${start}-${end}`;
  const taken = new Set(existing.map((span) => span.id));
  let id = base;
  for (let suffix = 2; taken.has(id); suffix += 1) id = `${base}-${suffix}`;
  return {
    id,
    sourceId: source.id,
    start,
    end,
    quote: source.text.slice(start, end),
    revision: source.revision,
    tagId,
  };
}

export function sortSpans(spans: SpanAnnotatorValue): Span[] {
  return [...spans].sort((a, b) => {
    if (a.start !== b.start) return a.start - b.start;
    if (a.end !== b.end) return a.end - b.end;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

// A textarea normalizes every "\r\n" and lone "\r" in its value to "\n". These two
// functions translate offsets between the source text and that normalized value.
function newlineLength(text: string, index: number): number {
  if (text[index] === "\r") return text[index + 1] === "\n" ? 2 : 1;
  return 1;
}

export function textareaToSourceOffset(text: string, textareaOffset: number): number {
  if (textareaOffset <= 0) return 0;
  let source = 0;
  let textarea = 0;
  while (source < text.length) {
    if (textarea === textareaOffset) return source;
    source += newlineLength(text, source);
    textarea += 1;
  }
  return text.length;
}

export function sourceToTextareaOffset(text: string, sourceOffset: number): number {
  if (sourceOffset <= 0) return 0;
  let source = 0;
  let textarea = 0;
  while (source < text.length) {
    if (source === sourceOffset) return textarea;
    const length = newlineLength(text, source);
    textarea += 1;
    source += length;
    if (source > sourceOffset) return textarea;
  }
  return textarea;
}

export interface SpanAnnotatorOptions {
  required?: boolean | undefined;
}

export type SpanAnnotatorCompletion =
  | { status: "complete" }
  | { status: "incomplete" }
  | { status: "invalid-config"; issues: readonly SpanConfigIssue[] }
  | { status: "invalid-spans"; issues: readonly SpanIssue[] };

export interface SpanAnnotatorDecision {
  sourceId: string;
  revision: string;
  spans: readonly Span[];
}

export function getSpanAnnotatorCompletion(
  source: SpanSource,
  tags: readonly SpanTag[],
  value: SpanAnnotatorValue,
  options: SpanAnnotatorOptions = {},
): SpanAnnotatorCompletion {
  const configIssues = validateSpanConfig(source, tags);
  if (configIssues.length > 0) return { status: "invalid-config", issues: configIssues };
  const spanIssues = validateSpans(source, tags, value);
  if (spanIssues.length > 0) return { status: "invalid-spans", issues: spanIssues };
  if (options.required === true && value.length === 0) return { status: "incomplete" };
  return { status: "complete" };
}

export function getSpanAnnotatorDecision(
  source: SpanSource,
  tags: readonly SpanTag[],
  value: SpanAnnotatorValue,
  options: SpanAnnotatorOptions = {},
): SpanAnnotatorDecision | null {
  if (getSpanAnnotatorCompletion(source, tags, value, options).status !== "complete") return null;
  return { sourceId: source.id, revision: source.revision, spans: sortSpans(value) };
}
