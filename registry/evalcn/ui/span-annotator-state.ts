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
  description?: string;
}

export interface SpanSource {
  id: string;
  text: string;
  revision: string;
  label?: string;
}

export interface Span {
  id: string;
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
  | { code: "no-tags" }
  | { code: "empty-tag-id"; index: number }
  | { code: "duplicate-tag-id"; tagId: string }
  | { code: "empty-tag-label"; tagId: string }
  | { code: "empty-tag-code"; tagId: string }
  | { code: "duplicate-tag-code"; tagCode: string }
  | { code: "unknown-marker"; tagId: string };

export type SpanIssue =
  | { code: "empty-span-id"; index: number }
  | { code: "duplicate-span-id"; spanId: string }
  | { code: "non-integer-offset"; spanId: string }
  | { code: "out-of-range"; spanId: string }
  | { code: "empty-span"; spanId: string }
  | { code: "stale-revision"; spanId: string; spanRevision: string; revision: string }
  | { code: "quote-mismatch"; spanId: string }
  | { code: "unknown-tag"; spanId: string; tagId: string }
  | { code: "overlap"; spanId: string; otherSpanId: string };

export function validateSpanConfig(
  source: SpanSource,
  tags: readonly SpanTag[],
): readonly SpanConfigIssue[] {
  const issues: SpanConfigIssue[] = [];
  if (source.id === "") issues.push({ code: "empty-source-id" });
  if (source.revision === "") issues.push({ code: "empty-revision" });
  if (tags.length === 0) issues.push({ code: "no-tags" });

  const ids = new Set<string>();
  const codes = new Set<string>();
  tags.forEach((tag, index) => {
    if (tag.id === "") {
      issues.push({ code: "empty-tag-id", index });
      return;
    }
    if (ids.has(tag.id)) issues.push({ code: "duplicate-tag-id", tagId: tag.id });
    ids.add(tag.id);
    if (tag.label.trim() === "") issues.push({ code: "empty-tag-label", tagId: tag.id });
    const code = tag.code.trim();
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

export function validateSpans(
  source: SpanSource,
  tags: readonly SpanTag[],
  spans: SpanAnnotatorValue,
): readonly SpanIssue[] {
  const issues: SpanIssue[] = [];
  const tagIds = new Set(tags.map((tag) => tag.id));
  const seen = new Set<string>();
  const clean: Span[] = [];

  spans.forEach((span, index) => {
    if (span.id === "") {
      issues.push({ code: "empty-span-id", index });
      return;
    }
    if (seen.has(span.id)) {
      issues.push({ code: "duplicate-span-id", spanId: span.id });
      return;
    }
    seen.add(span.id);
    if (!Number.isInteger(span.start) || !Number.isInteger(span.end)) {
      issues.push({ code: "non-integer-offset", spanId: span.id });
    } else if (span.start < 0 || span.end > source.text.length) {
      issues.push({ code: "out-of-range", spanId: span.id });
    } else if (span.start >= span.end) {
      issues.push({ code: "empty-span", spanId: span.id });
    } else if (span.revision !== source.revision) {
      issues.push({
        code: "stale-revision",
        spanId: span.id,
        spanRevision: span.revision,
        revision: source.revision,
      });
    } else if (source.text.slice(span.start, span.end) !== span.quote) {
      issues.push({ code: "quote-mismatch", spanId: span.id });
    } else if (!tagIds.has(span.tagId)) {
      issues.push({ code: "unknown-tag", spanId: span.id, tagId: span.tagId });
    } else {
      clean.push(span);
    }
  });

  let previous: Span | null = null;
  for (const span of sortSpans(clean)) {
    if (previous !== null && span.start < previous.end) {
      issues.push({ code: "overlap", spanId: span.id, otherSpanId: previous.id });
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
    case "non-integer-offset":
      return `Span "${issue.spanId}" has offsets that aren't whole numbers.`;
    case "out-of-range":
      return `Span "${issue.spanId}" runs past the edge of the text.`;
    case "empty-span":
      return `Span "${issue.spanId}" is empty.`;
    case "stale-revision":
      return `Span "${issue.spanId}" was made on revision "${issue.spanRevision}", but the text is now revision "${issue.revision}".`;
    case "quote-mismatch":
      return `Span "${issue.spanId}" doesn't match the text at its offsets.`;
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

export function snapToGraphemes(text: string, range: SpanRange): SpanRange {
  const clamp = (n: number) => Math.min(Math.max(n, 0), text.length);
  const a = clamp(range.start);
  const b = clamp(range.end);
  let start = Math.min(a, b);
  let end = Math.max(a, b);

  if (typeof Intl === "undefined" || typeof Intl.Segmenter !== "function") {
    if (start > 0 && isLowSurrogate(text.charCodeAt(start)) && isHighSurrogate(text.charCodeAt(start - 1))) {
      start -= 1;
    }
    if (end > 0 && end < text.length && isLowSurrogate(text.charCodeAt(end)) && isHighSurrogate(text.charCodeAt(end - 1))) {
      end += 1;
    }
    return { start, end };
  }

  const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
  let snappedStart = start;
  let snappedEnd = end;
  for (const segment of segmenter.segment(text)) {
    const segStart = segment.index;
    const segEnd = segStart + segment.segment.length;
    if (segStart < start && start < segEnd) snappedStart = segStart;
    if (segStart < end && end < segEnd) snappedEnd = segEnd;
    if (segStart >= end) break;
  }
  return { start: snappedStart, end: snappedEnd };
}

export function sentenceRangeAt(text: string, offset: number): SpanRange | null {
  if (text.length === 0) return null;
  const segmenter = new Intl.Segmenter(undefined, { granularity: "sentence" });
  let last: SpanRange | null = null;
  for (const segment of segmenter.segment(text)) {
    const range = { start: segment.index, end: segment.index + segment.segment.length };
    if (offset >= range.start && offset < range.end) return range;
    last = range;
  }
  return last;
}

export function findOverlap(spans: SpanAnnotatorValue, range: SpanRange): Span | null {
  return spans.find((span) => span.start < range.end && range.start < span.end) ?? null;
}

export function createSpan(source: SpanSource, range: SpanRange, tagId: string): Span {
  const { start, end } = range;
  return {
    id: `${start}-${end}`,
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
  required?: boolean;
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
