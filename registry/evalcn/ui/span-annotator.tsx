"use client";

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
 *
 * Keep this notice below "use client": the shadcn CLI drops comments above it.
 */

import {
  Fragment,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type SyntheticEvent,
} from "react";

import { cn } from "@/lib/utils";

import {
  createSpan,
  describeSpanConfigIssue,
  describeSpanIssue,
  findOverlap,
  getGraphemeSegmentation,
  getSpanAnnotatorCompletion,
  getSpanAnnotatorDecision,
  sentenceRangeAt,
  snapToGraphemes,
  sortSpans,
  sourceToTextareaOffset,
  textareaToSourceOffset,
  type Span,
  type SpanAnnotatorDecision,
  type SpanAnnotatorValue,
  type SpanMarker,
  type SpanRange,
  type SpanSource,
  type SpanTag,
} from "./span-annotator-state";

export * from "./span-annotator-state";

interface SpanAnnotatorBaseProps {
  source: SpanSource;
  tags: readonly SpanTag[];
  value: SpanAnnotatorValue;
  onValueChange: (value: SpanAnnotatorValue) => void;
  /** Ask for at least one span. Default false: tagging nothing is a valid answer. */
  required?: boolean | undefined;
  disabled?: boolean | undefined;
  className?: string | undefined;
}

export interface SpanAnnotatorFormProps extends SpanAnnotatorBaseProps {
  mode?: "form" | undefined;
  onSubmit: (decision: SpanAnnotatorDecision) => void | Promise<void>;
  /**
   * Called with the rejection when onSubmit throws or rejects. The component
   * settles its own submit state before calling it, so onError cannot block
   * recovery. If onError throws, the exception is reported with
   * `globalThis.reportError`, or `console.error` where that is unavailable.
   */
  onError?: ((error: unknown) => void) | undefined;
  submitting?: boolean | undefined;
  showValidation?: undefined;
}

export interface SpanAnnotatorEmbeddedProps extends SpanAnnotatorBaseProps {
  mode: "embedded";
  showValidation?: boolean | undefined;
  onSubmit?: undefined;
  onError?: undefined;
  submitting?: undefined;
}

export type SpanAnnotatorProps = SpanAnnotatorFormProps | SpanAnnotatorEmbeddedProps;

const focusRing =
  "focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card";

const buttonClass = cn(
  "inline-flex min-h-11 items-center gap-2 rounded-md border border-input bg-background px-3 py-2 text-sm font-medium hover:bg-accent hover:text-accent-foreground disabled:cursor-not-allowed disabled:opacity-50",
  focusRing,
);

// Literal class names, so Tailwind sees every one of them.
const markerClass: Record<SpanMarker, string> = {
  solid: "decoration-solid",
  double: "decoration-double",
  dotted: "decoration-dotted",
  dashed: "decoration-dashed",
  wavy: "decoration-wavy",
};

const DECORATION = "[data-span-decoration]";

/** How long a selection has to stay the same, in milliseconds, before it is announced. */
const SELECTION_SETTLE_MS = 500;

const CLEARED_MESSAGE = "Selection cleared.";

const OVERLAP_MESSAGE =
  "This overlaps a tagged span. Remove that span first, or change the selection.";

/** Longest quote, in graphemes, that the selection line and announcements show. */
const QUOTE_LIMIT = 60;

function notifyError(onError: ((error: unknown) => void) | undefined, error: unknown) {
  if (!onError) return;

  try {
    onError(error);
  } catch (callbackError) {
    if (typeof globalThis.reportError === "function") {
      globalThis.reportError(callbackError);
    } else {
      console.error(callbackError);
    }
  }
}

/**
 * Keys the component never handles: any key while an IME is composing, or
 * with a modifier held, and keys a handler before it already took.
 */
function leaveKeyAlone(event: KeyboardEvent<HTMLElement>): boolean {
  return (
    event.nativeEvent.isComposing ||
    event.key === "Process" ||
    // Safari reports the keydown that ends IME composition as 229.
    event.keyCode === 229 ||
    event.repeat ||
    event.defaultPrevented ||
    event.shiftKey ||
    event.ctrlKey ||
    event.altKey ||
    event.metaKey
  );
}

/**
 * The grapheme segmenter for shortQuote, made on first use and again only if
 * Intl.Segmenter is replaced. span-annotator-state.ts keeps its own: sharing
 * one would mean exporting it, and everything that file exports is public.
 */
let quoteSegmenter: { from: typeof Intl.Segmenter; segmenter: Intl.Segmenter } | null = null;

/** Graphemes, lazily, or code points where Intl.Segmenter is missing. */
function* graphemesOf(text: string): Generator<string> {
  if (getGraphemeSegmentation() === "grapheme") {
    const Segmenter = Intl.Segmenter;
    if (quoteSegmenter === null || quoteSegmenter.from !== Segmenter) {
      quoteSegmenter = {
        from: Segmenter,
        segmenter: new Segmenter(undefined, { granularity: "grapheme" }),
      };
    }
    for (const { segment } of quoteSegmenter.segmenter.segment(text)) {
      yield segment;
    }
  } else {
    yield* text;
  }
}

/** The quote cut to QUOTE_LIMIT graphemes, with "…" only when something was cut. */
function shortQuote(quote: string): string {
  let kept = "";
  let count = 0;
  for (const grapheme of graphemesOf(quote)) {
    if (count === QUOTE_LIMIT) return `${kept}…`;
    kept += grapheme;
    count += 1;
  }
  return quote;
}

/**
 * The value a textarea reports for the text: every "\r\n" and lone "\r" is
 * "\n", which is what textareaToSourceOffset and sourceToTextareaOffset map.
 */
function textareaValueOf(text: string): string {
  return text.replace(/\r\n?/g, "\n");
}

interface TextareaSelection {
  start: number;
  end: number;
  direction: "forward" | "backward" | "none";
}

function describeCount(count: number): string {
  if (count === 0) return "No spans tagged";
  if (count === 1) return "1 span tagged";
  return `${count} spans tagged`;
}

/**
 * Where a DOM boundary point sits against a range: -1 before it, 0 inside, 1
 * after. Null when the point is in another tree, such as a different shadow
 * root, where comparePoint throws.
 */
function positionIn(range: Range, node: Node, offset: number): number | null {
  try {
    return range.comparePoint(node, offset);
  } catch (error) {
    if (error instanceof DOMException && error.name === "WrongDocumentError") return null;
    throw error;
  }
}

/**
 * The source-text offset of a DOM boundary point: the length of the source
 * text before it. Decoration text isn't counted, so a point inside a
 * decoration lands on the decoration's position, where both of its edges sit
 * in the source text. A point outside the text block clamps to 0 or the
 * text's length, by document order. `position` is where the point sits
 * against the text block, as positionIn reports it.
 */
function sourceOffsetAt(
  block: HTMLElement,
  textLength: number,
  node: Node,
  offset: number,
  position: number,
): number {
  if (position < 0) return 0;
  if (position > 0) return textLength;

  const doc = block.ownerDocument;
  const point = doc.createRange();
  point.setStart(node, offset);

  let total = 0;
  const walker = doc.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  for (let text = walker.nextNode(); text; text = walker.nextNode()) {
    if (text.parentElement?.closest(DECORATION)) continue;
    if (text === node) {
      total += offset;
      break;
    }
    const length = text.nodeValue?.length ?? 0;
    // A text node that ends after the point starts after it too, since the point isn't inside it.
    if (point.comparePoint(text, length) > 0) break;
    total += length;
  }
  return Math.min(total, textLength);
}

/**
 * The source range a DOM range covers, or "outside" when it doesn't touch the
 * text block or can't be compared with it. An empty result means it touched
 * the block but no source text.
 */
function sourceRangeFrom(block: HTMLElement, textLength: number, range: Range): SpanRange | "outside" {
  const blockRange = block.ownerDocument.createRange();
  blockRange.selectNodeContents(block);
  const start = positionIn(blockRange, range.startContainer, range.startOffset);
  const end = positionIn(blockRange, range.endContainer, range.endOffset);
  if (start === null || end === null || start > 0 || end < 0) return "outside";
  return {
    start: sourceOffsetAt(block, textLength, range.startContainer, range.startOffset, start),
    end: sourceOffsetAt(block, textLength, range.endContainer, range.endOffset, end),
  };
}

/**
 * The source range a selection covers: "outside" when no range touches the
 * text block, null when the ranges that touch it hold no source text. Gecko
 * splits a drag across user-select: none content (the decorations) into
 * several ranges, so every range counts: the result runs from the earliest
 * start to the latest end. Ranges that miss the block are ignored.
 */
function sourceRangeFromSelection(
  block: HTMLElement,
  textLength: number,
  selection: Selection,
): SpanRange | null | "outside" {
  let touched = false;
  let start = textLength;
  let end = 0;
  for (let index = 0; index < selection.rangeCount; index += 1) {
    const range = selection.getRangeAt(index);
    if (range.collapsed) continue;
    const mapped = sourceRangeFrom(block, textLength, range);
    if (mapped === "outside") continue;
    touched = true;
    if (mapped.start === mapped.end) continue;
    start = Math.min(start, mapped.start);
    end = Math.max(end, mapped.end);
  }
  if (!touched) return "outside";
  return start < end ? { start, end } : null;
}

/**
 * A tag's short code. Hidden from assistive tech by default, because the tag's
 * label is read next to it. A control keeps it in its name, so that the name
 * holds the visible text (WCAG 2.5.3).
 */
function CodeChip({
  code,
  decoration = false,
  ariaHidden = true,
}: {
  code: string;
  decoration?: boolean | undefined;
  ariaHidden?: boolean | undefined;
}) {
  return (
    <span
      aria-hidden={ariaHidden || undefined}
      data-span-decoration={decoration || undefined}
      // In the text, its own dir keeps it out of the text's auto direction.
      dir={decoration ? "auto" : undefined}
      className="mx-0.5 inline-block rounded-sm border border-border bg-background px-1 align-baseline font-mono text-xs leading-5 font-medium whitespace-nowrap text-foreground select-none"
    >
      {code}
    </span>
  );
}

function IssueAlert({ title, lines }: { title: string; lines: readonly string[] }) {
  return (
    <div
      role="alert"
      className="space-y-1 rounded-lg border border-destructive p-3 text-sm text-destructive"
    >
      <p className="font-medium">{title}</p>
      <ul className="list-disc space-y-1 pl-5">
        {lines.map((line, index) => (
          <li key={index} className="[overflow-wrap:anywhere]">
            {line}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * The source text split into plain runs and one mark per span. Spans must be
 * valid and sorted. Each decoration has a dir of its own, because the text
 * block's dir="auto" skips elements that do: a tag label in front of a span at
 * offset 0 would otherwise set the direction of a right-to-left response.
 */
function renderText(text: string, spans: readonly Span[], tagsById: ReadonlyMap<string, SpanTag>) {
  const parts: ReactNode[] = [];
  let cursor = 0;
  for (const span of spans) {
    const tag = tagsById.get(span.tagId);
    if (tag === undefined) continue; // validation already rejects unknown tags
    if (span.start > cursor) parts.push(text.slice(cursor, span.start));
    parts.push(
      <Fragment key={span.id}>
        <mark
          data-span-id={span.id}
          className={cn(
            "rounded-sm bg-accent text-accent-foreground underline decoration-2 underline-offset-4",
            markerClass[tag.marker],
          )}
        >
          <span data-span-decoration dir="auto" className="sr-only select-none">
            {`${tag.label}: `}
          </span>
          {text.slice(span.start, span.end)}
        </mark>
        <CodeChip code={tag.code} decoration />
        <span data-span-decoration dir="auto" className="sr-only select-none">
          {` (end of ${tag.label})`}
        </span>
      </Fragment>,
    );
    cursor = span.end;
  }
  if (cursor < text.length) parts.push(text.slice(cursor));
  return parts;
}

interface Submission {
  generation: number;
  status: "pending" | "error" | "done";
  /** The element that had focus when the submission started. */
  focus: Element | null;
  /** The value that was submitted; "done" shows only while it is still current. */
  value: SpanAnnotatorValue;
}

/** The source the component last rendered, and what changed to get there. */
interface SourceItem {
  /** The source id and revision, as JSON. */
  key: string;
  text: string;
  generation: number;
  /**
   * The last change, for the layout effect that finishes it once it is on the
   * page: "source" for another id or revision, "text" for another text alone,
   * null before the first change.
   */
  change: "source" | "text" | null;
}

/** A new key makes a repeated message a new node, so it is read out again. */
interface Announcement {
  text: string;
  key: number;
}

interface PendingSelection {
  /**
   * The source generation the range was made on. Another source, or another
   * revision, drops it, even when the text is the same.
   */
  generation: number;
  /** The text the range was made against; a different text drops it. */
  text: string;
  start: number;
  end: number;
}

/** The next pending selection, keeping the current object when nothing changed so React skips the render. */
function nextPending(
  latest: PendingSelection | null,
  generation: number,
  text: string,
  next: SpanRange | null,
): PendingSelection | null {
  if (next === null) return null;
  if (
    latest !== null &&
    latest.generation === generation &&
    latest.text === text &&
    latest.start === next.start &&
    latest.end === next.end
  ) {
    return latest;
  }
  return { generation, text, start: next.start, end: next.end };
}

export function SpanAnnotator(props: SpanAnnotatorProps): React.JSX.Element {
  const { source, tags, value, onValueChange, required = false, disabled = false, className } = props;
  // A text that isn't a string is reported as a config issue; an empty one keeps the hooks below from throwing.
  const text = typeof source.text === "string" ? source.text : "";

  const isForm = props.mode !== "embedded";
  const externalSubmitting = props.mode === "embedded" ? false : (props.submitting ?? false);
  const showValidation = props.mode === "embedded" ? (props.showValidation ?? false) : false;

  const generatedId = useId();
  const [idsDiffer, setIdsDiffer] = useState(false);
  const id = idsDiffer ? `${generatedId}-client` : generatedId;
  const headingId = `${id}-heading`;
  const listHeadingId = `${id}-spans`;
  const summaryId = `${id}-summary`;
  const validationId = `${id}-validation`;
  const textareaId = `${id}-textarea`;
  const textareaHintId = `${id}-textarea-hint`;

  const rootRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const keyboardToggleRef = useRef<HTMLButtonElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);
  const listHeadingRef = useRef<HTMLHeadingElement>(null);
  const tagButtons = useRef(new Map<string, HTMLButtonElement>());
  const removeButtons = useRef(new Map<string, HTMLButtonElement>());
  const focusAfterRemoval = useRef<{ removedId: string; targetId: string | null } | null>(null);
  // The textarea selection to set, in textarea offsets, when keyboard mode starts.
  const keyboardEntry = useRef<SpanRange | null>(null);
  // The textarea's last selection on its unchanged value, to put back after an
  // edit that couldn't be cancelled.
  const textareaSelection = useRef<TextareaSelection | null>(null);
  // Whether focus is in the annotator. The root's focus and blur handlers
  // keep it, and a layout effect checks it after every commit, so a change of
  // source can tell where focus was just before it without reading the DOM
  // while rendering.
  const focusInside = useRef(false);

  const formRef = useRef<HTMLFormElement>(null);

  // React can hydrate with a different useId than the server rendered, and it
  // leaves the server's ids in the page (react/react#38049). Changing the id
  // makes React write every id and every reference to one again, together.
  useEffect(() => {
    // In embedded mode the root carries the name instead.
    const labelled = formRef.current ?? rootRef.current;
    if (labelled && labelled.getAttribute("aria-labelledby") !== headingId) {
      setIdsDiffer(true);
    }
  }, [headingId]);

  const [attemptedFor, setAttemptedFor] = useState<number | null>(null);
  const [pending, setPending] = useState<PendingSelection | null>(null);
  const [announcement, setAnnouncement] = useState<Announcement>({ text: "", key: 0 });
  const [keyboardMode, setKeyboardMode] = useState(false);

  // Each new source id or revision starts a new generation, so pending,
  // keyboard, announcement and error state from an earlier source never shows
  // on the current one, even when both have the same text.
  // A new text alone keeps the generation, and keyboard mode and the
  // announcement, but it clears the pending selection, which belonged to the
  // old text, and it can take away the focused control, so it is tracked too.
  const itemKey = JSON.stringify([source.id, source.revision]);
  const [item, setItem] = useState<SourceItem>({
    key: itemKey,
    text,
    generation: 0,
    change: null,
  });

  // Only state is set here, which is how React lets a render adjust state.
  // Refs and the page wait for the layout effect that finishes the change.
  if (item.key !== itemKey || item.text !== text) {
    const newSource = item.key !== itemKey;
    setItem({
      key: itemKey,
      text,
      generation: newSource ? item.generation + 1 : item.generation,
      change: newSource ? "source" : "text",
    });
    // Cleared on any change of text, so the old selection can't come back if
    // the old text does.
    setPending(null);
    if (newSource) {
      setKeyboardMode(false);
      setAnnouncement({ text: "", key: announcement.key });
    }
  }

  const generation = item.generation;

  const [submission, setSubmission] = useState<Submission | null>(null);
  const current = submission?.generation === generation ? submission : null;

  // A ref, so a second submit in the same tick is refused before React
  // re-renders.
  const submissionLock = useRef<number | null>(null);

  // With its own `submitting`, the consumer knows how its submit went and this
  // doesn't: onSubmit has already returned. So don't claim it was submitted.
  if (externalSubmitting && submission?.status === "done") setSubmission(null);

  const isSubmitting = current?.status === "pending" || externalSubmitting;
  const didSubmit = current?.status === "done" && current.value === value;
  const isDisabled = disabled || isSubmitting;
  // While a submission is pending, including one the consumer reports, pending
  // wins: an error from an earlier submit shows once that clears.
  const showSubmitError = current?.status === "error" && !isSubmitting;

  const completion = getSpanAnnotatorCompletion(source, tags, value, { required });
  const hasSpanIssues = completion.status === "invalid-spans";
  const canSubmit =
    !isDisabled && (completion.status === "complete" || completion.status === "incomplete");

  // The text check stays as a second guard: a consumer can change the text
  // without changing the revision, and a text change already clears pending.
  const pendingRange: SpanRange | null =
    pending !== null && pending.generation === generation && pending.text === text
      ? { start: pending.start, end: pending.end }
      : null;
  const overlap = pendingRange === null ? null : findOverlap(value, pendingRange);
  const canTag = !isDisabled && !hasSpanIssues && pendingRange !== null && overlap === null;

  // Keyboard mode needs text to select, and is off while the annotator is
  // disabled or invalid. It stays off once that ends.
  const keyboardAvailable =
    !disabled && !hasSpanIssues && completion.status !== "invalid-config" && text !== "";
  if (keyboardMode && !keyboardAvailable) {
    setKeyboardMode(false);
  }
  const keyboardOn = keyboardMode && keyboardAvailable;

  const showRequired =
    completion.status === "incomplete" &&
    (isForm ? attemptedFor === generation : showValidation);

  // Announced only once it settles: selecting with the arrow keys or the mouse
  // changes it at every step. The line on the page follows each step.
  const selectionKey =
    pendingRange === null
      ? null
      : `${pendingRange.start}-${pendingRange.end}${overlap === null ? "" : "-overlap"}`;
  const [settledKey, setSettledKey] = useState<string | null>(null);
  // Forgotten on any change, so coming back to the same range waits again.
  if (settledKey !== null && settledKey !== selectionKey) setSettledKey(null);
  useEffect(() => {
    if (selectionKey === null) return;
    const timer = setTimeout(() => {
      setSettledKey(selectionKey);
      // This isn't true any more. Any other message stays.
      setAnnouncement((latest) =>
        latest.text === CLEARED_MESSAGE ? { text: "", key: latest.key } : latest,
      );
    }, SELECTION_SETTLE_MS);
    return () => clearTimeout(timer);
  }, [selectionKey]);

  function announce(text: string) {
    setAnnouncement((latest) => ({ text, key: latest.key + 1 }));
  }

  function updatePending(next: SpanRange | null) {
    setPending((latest) => nextPending(latest, generation, text, next));
  }

  // Mouse and touch selection: follow the document selection while it touches
  // the text block. A selection anywhere else leaves the pending range alone,
  // so clicking a tag button keeps it.
  useEffect(() => {
    function handleSelectionChange() {
      const block = textRef.current;
      const selection = block?.ownerDocument.getSelection();
      if (!block || !selection || selection.rangeCount === 0) return;

      const first = selection.getRangeAt(0);
      if (selection.rangeCount === 1 && first.collapsed) {
        if (block.contains(first.startContainer)) setPending(null);
        return;
      }

      const mapped = sourceRangeFromSelection(block, text.length, selection);
      if (mapped === "outside") return;
      const next = mapped === null ? null : snapToGraphemes(text, mapped);
      setPending((latest) => nextPending(latest, generation, text, next));
    }

    document.addEventListener("selectionchange", handleSelectionChange);
    return () => document.removeEventListener("selectionchange", handleSelectionChange);
  }, [text, generation]);

  // After a removal, move focus to the next Remove button, else the previous
  // one, else the list heading. Wait until the value no longer holds the span.
  useLayoutEffect(() => {
    const request = focusAfterRemoval.current;
    if (!request) return;
    focusAfterRemoval.current = null;
    if (value.some((span) => span.id === request.removedId)) return;
    const target = request.targetId === null ? undefined : removeButtons.current.get(request.targetId);
    (target ?? listHeadingRef.current)?.focus();
  }, [value]);

  // When keyboard mode starts, move focus into the textarea, with the pending
  // range (or a caret at the start) as its selection.
  useLayoutEffect(() => {
    const entry = keyboardEntry.current;
    if (!keyboardOn || entry === null) return;
    keyboardEntry.current = null;
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.setSelectionRange(entry.start, entry.end);
    textarea.focus();
  }, [keyboardOn]);

  // The keyboard textarea isn't readonly: WebKit won't move or extend the
  // caret with the arrow keys in a readonly field. It is read-only in code
  // instead. Every beforeinput is cancelled, which stops typing, deleting,
  // paste, cut, drop, undo and redo; a native listener, since React's
  // onBeforeInput is a different event. An edit that can't be cancelled, such
  // as IME composition, is put back with the last selection on input, or
  // once composition ends, so the IME isn't fought mid-composition.
  useLayoutEffect(() => {
    const textarea = textareaRef.current;
    if (!keyboardOn || !textarea) return;
    const shown = textareaValueOf(text);
    textareaSelection.current = {
      start: textarea.selectionStart,
      end: textarea.selectionEnd,
      direction: textarea.selectionDirection,
    };
    let composing = false;

    function putBack() {
      if (!textarea || textarea.value === shown) return;
      textarea.value = shown;
      const last = textareaSelection.current;
      if (last !== null) textarea.setSelectionRange(last.start, last.end, last.direction);
    }
    function refuse(event: Event) {
      event.preventDefault();
    }
    function startComposition() {
      composing = true;
    }
    function endComposition() {
      composing = false;
      putBack();
    }
    function handleInput() {
      if (!composing) putBack();
    }

    textarea.addEventListener("beforeinput", refuse);
    textarea.addEventListener("compositionstart", startComposition);
    textarea.addEventListener("compositionend", endComposition);
    textarea.addEventListener("input", handleInput);
    return () => {
      textarea.removeEventListener("beforeinput", refuse);
      textarea.removeEventListener("compositionstart", startComposition);
      textarea.removeEventListener("compositionend", endComposition);
      textarea.removeEventListener("input", handleInput);
    };
  }, [keyboardOn, text]);

  // The item whose change the effect below has finished. React can run a
  // layout effect again without a new change, as when a Suspense boundary
  // hides the annotator and shows it again, so a change is finished once.
  const finishedChange = useRef<SourceItem | null>(null);

  // Finish a source change, or a change of text, once it is on the page.
  // item is a new object for each change, and only then.
  useLayoutEffect(() => {
    if (item.change === null || finishedChange.current === item) return;
    finishedChange.current = item;
    const newSource = item.change === "source";

    // A keyboard-mode entry made for the earlier source doesn't carry over.
    if (newSource) keyboardEntry.current = null;

    // A new source dropped the pending range, but when the text is the same
    // React keeps the text block's nodes, and the browser's selection stays
    // on them. Clear it, or the next selectionchange would make it the
    // pending range on the new source. A selection elsewhere is left alone.
    const block = textRef.current;
    const selection = block?.ownerDocument.getSelection();
    if (
      newSource &&
      block &&
      selection &&
      sourceRangeFromSelection(block, item.text.length, selection) !== "outside"
    ) {
      selection.removeAllRanges();
    }

    // The change can take away the focused control: keyboard mode ends with
    // a new source, a new text replaces the textarea, the tag buttons and
    // Clear selection turn off with the pending range, and an invalid
    // configuration shows only the heading and an alert. If focus was in the
    // annotator and now has nowhere to be (the page, an element that's gone,
    // or a disabled one, which some browsers leave focused), move it to the
    // keyboard toggle, else the Tagged spans heading, else the annotator's
    // heading. Focus on a live, enabled element, or focus that was outside
    // the annotator, is left alone. focusInside still says where focus was
    // before this commit: the commit's own removals fire no event that
    // reaches it, and it is checked again only in the effect below.
    const root = rootRef.current;
    if (!focusInside.current || !root) return;
    const { activeElement, body } = root.ownerDocument;
    const lost =
      activeElement === null ||
      activeElement === body ||
      !activeElement.isConnected ||
      activeElement.matches(":disabled");
    if (!lost) return;

    const toggle = keyboardToggleRef.current;
    const target =
      toggle !== null && !toggle.disabled
        ? toggle
        : (listHeadingRef.current ?? headingRef.current);
    target?.focus();
  }, [item]);

  // After every commit, where focus is now. A commit can remove the focused
  // element without a blur event, which leaves focus on the page. Declared
  // after the effect above, so that one reads the value from before the commit.
  useLayoutEffect(() => {
    const root = rootRef.current;
    focusInside.current = root !== null && root.contains(root.ownerDocument.activeElement);
  });

  function handleRootFocus() {
    focusInside.current = true;
  }

  // relatedTarget is where focus is going. It is null when focus goes to the
  // page, and then activeElement is already the body, or when the window loses
  // focus, and then activeElement is still the element.
  function handleRootBlur(event: FocusEvent<HTMLDivElement>) {
    const root = event.currentTarget;
    const next = event.relatedTarget ?? root.ownerDocument.activeElement;
    focusInside.current = next !== null && root.contains(next);
  }

  // The failed submission whose focus has been dealt with.
  const focusHandled = useRef<Submission | null>(null);

  // After a rejection, return focus to submit only if the submission took it
  // away. While the controls are still disabled (an external `submitting` or
  // `disabled`), submit cannot take focus, so this waits until they are
  // enabled again, and then acts once.
  useEffect(() => {
    if (current?.status !== "error" || isDisabled) return;
    if (focusHandled.current === current) return;
    focusHandled.current = current;

    const button = submitRef.current;
    const previous = current.focus;
    if (!button || !previous) return;

    const { body, activeElement: active } = button.ownerDocument;
    if (previous === body) return;

    const lost =
      active === null ||
      active === body ||
      (active === previous && (!previous.isConnected || previous.matches(":disabled")));

    if (lost) button.focus();
  }, [current, isDisabled]);

  function clearError() {
    setSubmission((latest) => (latest?.status === "error" ? null : latest));
  }

  function settle(submitted: number, next: "error" | "done") {
    if (submissionLock.current === submitted) {
      submissionLock.current = null;
    }

    setSubmission((latest) =>
      latest?.generation === submitted && latest.status === "pending"
        ? { ...latest, status: next }
        : latest,
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (props.mode === "embedded" || !canSubmit || submissionLock.current === generation) {
      return;
    }

    if (completion.status === "incomplete") {
      setAttemptedFor(generation);
      return;
    }

    const decision = getSpanAnnotatorDecision(source, tags, value, { required });
    if (decision === null) return;

    const submitted = generation;
    submissionLock.current = submitted;
    setSubmission({
      generation: submitted,
      status: "pending",
      focus: event.currentTarget.ownerDocument.activeElement,
      value,
    });

    try {
      await props.onSubmit(decision);
      settle(submitted, "done");
    } catch (error) {
      // Settle first, so an onError that throws cannot leave the form stuck.
      settle(submitted, "error");
      notifyError(props.onError, error);
    }
  }

  // Ctrl+Enter or Cmd+Enter submits, as in the other components, from
  // anywhere in the form, the keyboard textarea included: its own keys are a
  // plain Enter and Escape. A held key repeats and is ignored, so it can't
  // submit twice.
  function handleFormKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    // A held plain Enter on submit would press it again and again.
    if (event.repeat && event.key === "Enter" && event.target === submitRef.current) {
      event.preventDefault();
      return;
    }

    if (
      event.nativeEvent.isComposing ||
      // Safari reports the keydown that ends IME composition as 229.
      event.keyCode === 229 ||
      event.repeat ||
      event.defaultPrevented
    ) {
      return;
    }

    if (
      (event.metaKey || event.ctrlKey) &&
      !event.altKey &&
      !event.shiftKey &&
      event.key === "Enter" &&
      canSubmit
    ) {
      event.preventDefault();
      event.currentTarget.requestSubmit();
    }
  }

  function clearSelection(event: MouseEvent<HTMLButtonElement>) {
    const button = event.currentTarget;
    const doc = button.ownerDocument;
    const focusWasOnClear = doc.activeElement === button;
    updatePending(null);
    doc.getSelection()?.removeAllRanges();
    // Collapse the textarea's selection too, or focusing it again would bring
    // the range back. The caret goes where the selection started.
    const textarea = textareaRef.current;
    if (textarea) {
      const caret =
        pendingRange === null
          ? textarea.selectionStart
          : sourceToTextareaOffset(text, pendingRange.start);
      textarea.setSelectionRange(caret, caret);
    }
    announce(CLEARED_MESSAGE);

    // Clearing disables this button, so focus can't stay on it. Only move
    // focus if it was here: Safari doesn't focus a clicked button. The
    // keyboard toggle is off while spans are invalid.
    if (!focusWasOnClear) return;
    if (keyboardOn && textarea) {
      textarea.focus();
    } else {
      (keyboardAvailable ? keyboardToggleRef : listHeadingRef).current?.focus();
    }
  }

  function tagSelection(tag: SpanTag, event: MouseEvent<HTMLButtonElement>) {
    if (!canTag || pendingRange === null) return;
    const doc = event.currentTarget.ownerDocument;
    const focusWasOnTag = [...tagButtons.current.values()].some(
      (button) => button === doc.activeElement,
    );
    // Passing the value keeps the id unique: a span may already hold "start-end" at other offsets.
    const span = createSpan(source, pendingRange, tag.id, value);
    clearError();
    onValueChange(sortSpans([...value, span]));
    updatePending(null);
    doc.getSelection()?.removeAllRanges();
    announce(`Tagged “${shortQuote(span.quote)}” as ${tag.label}.`);

    // Tagging clears the pending range, which disables the tag buttons, so
    // focus can't stay on one. In keyboard mode, go back to the textarea with
    // the caret after the new span. Otherwise go to the keyboard toggle, the
    // nearest enabled control, but only if focus was on a tag button: Safari
    // doesn't focus a clicked button.
    if (keyboardOn) {
      const textarea = textareaRef.current;
      if (textarea) {
        const caret = sourceToTextareaOffset(text, span.end);
        textarea.setSelectionRange(caret, caret);
        textarea.focus();
      }
    } else if (focusWasOnTag) {
      keyboardToggleRef.current?.focus();
    }
  }

  function toggleKeyboardMode() {
    if (keyboardOn) {
      setKeyboardMode(false);
      return;
    }
    if (!keyboardAvailable) return;
    keyboardEntry.current =
      pendingRange === null
        ? { start: 0, end: 0 }
        : {
            start: sourceToTextareaOffset(text, pendingRange.start),
            end: sourceToTextareaOffset(text, pendingRange.end),
          };
    setKeyboardMode(true);
  }

  // The textarea's value turns every "\r\n" and lone "\r" into "\n", so its
  // offsets are mapped back to the source text before they're used.
  function handleTextareaSelect(event: SyntheticEvent<HTMLTextAreaElement>) {
    const textarea = event.currentTarget;
    // While an IME is composing, the value holds its text until it is put
    // back, so offsets into it don't belong to this text.
    if (textarea.value !== textareaValueOf(text)) return;
    const { selectionStart, selectionEnd, selectionDirection } = textarea;
    textareaSelection.current = {
      start: selectionStart,
      end: selectionEnd,
      direction: selectionDirection,
    };
    if (selectionStart === selectionEnd) {
      updatePending(null);
      return;
    }
    const range = snapToGraphemes(text, {
      start: textareaToSourceOffset(text, selectionStart),
      end: textareaToSourceOffset(text, selectionEnd),
    });
    updatePending(range.start < range.end ? range : null);
  }

  // Only Enter and Escape, and never while composing or with a modifier held.
  function handleTextareaKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (leaveKeyAlone(event)) return;

    if (event.key === "Escape") {
      event.preventDefault();
      setKeyboardMode(false);
      keyboardToggleRef.current?.focus();
      return;
    }

    // With nothing taggable, Enter does nothing: the selection line says why.
    if (event.key !== "Enter" || !canTag) return;
    const first = tags[0] === undefined ? undefined : tagButtons.current.get(tags[0].id);
    if (!first) return;
    event.preventDefault();
    first.focus();
  }

  function handleTagKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    // A held Enter repeats, and each repeat would press the button. Enter in
    // the textarea moves focus here, so holding it would tag by accident.
    if (event.key === "Enter" && event.repeat) {
      event.preventDefault();
      return;
    }
    // While keyboard mode is on, Escape goes back to the textarea.
    if (!keyboardOn || leaveKeyAlone(event) || event.key !== "Escape") return;
    event.preventDefault();
    textareaRef.current?.focus();
  }

  /** Selects the sentence around the caret, or around the start of the selection. */
  function selectSentence() {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const sentence = sentenceRangeAt(text, textareaToSourceOffset(text, textarea.selectionStart));
    if (sentence === null) return;
    textarea.setSelectionRange(
      sourceToTextareaOffset(text, sentence.start),
      sourceToTextareaOffset(text, sentence.end),
    );
    updatePending(sentence);
    textarea.focus();
  }

  function removeSpan(span: Span, index: number, sorted: readonly Span[], label: string) {
    if (isDisabled || hasSpanIssues) return;
    const target = sorted[index + 1] ?? sorted[index - 1] ?? null;
    focusAfterRemoval.current = { removedId: span.id, targetId: target?.id ?? null };
    clearError();
    onValueChange(value.filter((candidate) => candidate.id !== span.id));
    announce(`Removed the ${label} span “${shortQuote(span.quote)}”.`);
  }

  // tabIndex -1: the last place a source change can move focus, as in the
  // invalid-configuration shell, and never a Tab stop.
  const heading = (
    <h2
      ref={headingRef}
      id={headingId}
      tabIndex={-1}
      className={cn("rounded-sm text-lg font-semibold [overflow-wrap:anywhere]", focusRing)}
    >
      {source.label ?? "Response"}
    </h2>
  );

  const rootClass = cn("@container rounded-xl border bg-card text-card-foreground", className);
  const bodyClass = "space-y-5 p-4 @min-[32rem]:p-6";

  const shell = (children: ReactNode, outcome: ReactNode = null) =>
    isForm ? (
      <div
        ref={rootRef}
        data-slot="span-annotator"
        data-state={isSubmitting ? "pending" : undefined}
        className={rootClass}
        onFocus={handleRootFocus}
        onBlur={handleRootBlur}
      >
        <form
          ref={formRef}
          aria-labelledby={headingId}
          aria-busy={isSubmitting}
          onSubmit={handleSubmit}
          onKeyDown={handleFormKeyDown}
          className={bodyClass}
        >
          {children}
        </form>
        {outcome}
      </div>
    ) : (
      <div
        ref={rootRef}
        role="group"
        data-slot="span-annotator"
        aria-labelledby={headingId}
        className={rootClass}
        onFocus={handleRootFocus}
        onBlur={handleRootBlur}
      >
        <div className={bodyClass}>{children}</div>
      </div>
    );

  if (completion.status === "invalid-config") {
    return shell(
      <>
        {heading}
        <IssueAlert
          title="This annotator can't be used:"
          lines={completion.issues.map(describeSpanConfigIssue)}
        />
      </>,
    );
  }

  const tagsById = new Map(tags.map((tag) => [tag.id, tag]));
  const sorted = sortSpans(value);

  const requiredAlert = showRequired ? (
    <p id={validationId} role="alert" className="text-sm font-medium text-destructive">
      Tag at least one span.
    </p>
  ) : null;

  return shell(
    <>
      {heading}

      {hasSpanIssues && (
        <IssueAlert
          title="These spans can't be used:"
          lines={completion.issues.map(describeSpanIssue)}
        />
      )}

      {text === "" ? (
        <p className="text-sm text-muted-foreground">Empty response</p>
      ) : keyboardOn ? (
        // Spans aren't drawn here; the list below shows them.
        <div className="space-y-1">
          <label htmlFor={textareaId} className="block text-sm font-medium">
            Response text
          </label>
          <p id={textareaHintId} className="text-sm text-muted-foreground">
            Move with the arrow keys and hold Shift to select. Press Enter to choose a tag, or
            Escape when you&apos;re done.
          </p>
          {/*
            Uncontrolled, and keyed on the text so a new text gets a new
            textarea. Controlled, React would assign the value on every render
            whenever the text holds a "\r", because the textarea reports "\n"
            line endings. Browsers skip an assignment that changes nothing,
            but jsdom moves the caret to the end, and the selection is the
            point of this textarea.

            Not readonly: WebKit won't move or extend the caret with the arrow
            keys in a readonly field, so Shift and the arrows would select
            nothing. aria-readonly tells assistive tech, inputMode="none"
            keeps the on-screen keyboard away, and the beforeinput and input
            listeners above refuse or undo every edit.
          */}
          <textarea
            key={text}
            ref={textareaRef}
            id={textareaId}
            dir="auto"
            defaultValue={text}
            aria-readonly="true"
            inputMode="none"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            aria-describedby={textareaHintId}
            onSelect={handleTextareaSelect}
            onKeyDown={handleTextareaKeyDown}
            className={cn(
              "block min-h-40 w-full resize-y rounded-lg border border-input bg-background p-3 text-sm leading-7 whitespace-pre-wrap break-words",
              focusRing,
            )}
          />
        </div>
      ) : (
        <div
          ref={textRef}
          data-span-text
          dir="auto"
          className="rounded-lg border bg-background p-3 text-sm leading-7 whitespace-pre-wrap break-words"
        >
          {hasSpanIssues ? text : renderText(text, sorted, tagsById)}
        </div>
      )}

      <div role="group" aria-label="Tag the selection" className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {/* No aria-pressed: the label says the state, and a pressed toggle keeps its label. */}
          <button
            ref={keyboardToggleRef}
            type="button"
            disabled={!keyboardAvailable}
            onClick={toggleKeyboardMode}
            className={buttonClass}
          >
            {keyboardOn ? "Done selecting" : "Select with the keyboard"}
          </button>
          {/* sentenceRangeAt needs Intl.Segmenter. */}
          {keyboardOn && getGraphemeSegmentation() === "grapheme" && (
            <button type="button" onClick={selectSentence} className={buttonClass}>
              Select the whole sentence
            </button>
          )}
        </div>

        <div className="space-y-1 text-sm">
          {pendingRange === null ? (
            <p>Select some text to tag it.</p>
          ) : (
            <>
              {/* bdi: a right-to-left quote keeps its own direction inside the line. */}
              <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">
                Selected: “<bdi>{shortQuote(text.slice(pendingRange.start, pendingRange.end))}</bdi>”
              </p>
              {overlap !== null && (
                <p className="font-medium">{OVERLAP_MESSAGE}</p>
              )}
            </>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {tags.map((tag) => (
            <button
              key={tag.id}
              ref={(element) => {
                if (element) tagButtons.current.set(tag.id, element);
                else tagButtons.current.delete(tag.id);
              }}
              type="button"
              disabled={!canTag}
              onClick={(event) => tagSelection(tag, event)}
              onKeyDown={handleTagKeyDown}
              className={buttonClass}
            >
              <CodeChip code={tag.code} ariaHidden={false} />{" "}
              {tag.label}
            </button>
          ))}
          <button
            type="button"
            disabled={isDisabled || pendingRange === null}
            onClick={clearSelection}
            className={buttonClass}
          >
            Clear selection
          </button>
        </div>
      </div>

      {/* A stable region, so each keyed message inside it is a new node to announce. */}
      <div role="status" className="sr-only">
        {announcement.text !== "" && <p key={announcement.key}>{announcement.text}</p>}
      </div>
      <div role="status" className="sr-only">
        {pendingRange !== null && settledKey === selectionKey && (
          <p key={settledKey}>
            {`Selected “${shortQuote(text.slice(pendingRange.start, pendingRange.end))}”.`}
            {overlap !== null && ` ${OVERLAP_MESSAGE}`}
          </p>
        )}
      </div>

      <div className="space-y-2">
        <h3
          ref={listHeadingRef}
          id={listHeadingId}
          tabIndex={-1}
          className={cn("rounded-sm text-base font-semibold", focusRing)}
        >
          Tagged spans
        </h3>
        {sorted.length === 0 ? (
          <p className="text-sm text-muted-foreground">No spans tagged yet.</p>
        ) : (
          <ol aria-labelledby={listHeadingId} className="space-y-2">
            {sorted.map((span, index) => {
              const tag = tagsById.get(span.tagId);
              const label = tag?.label ?? span.tagId;
              return (
                <li
                  // Invalid values can repeat ids, so they key by position.
                  key={hasSpanIssues ? index : span.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2 text-sm"
                >
                  <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-1">
                    {tag && <CodeChip code={tag.code} />}{" "}
                    <span className="font-medium">{label}</span>{" "}
                    <span className="min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere]">
                      “<bdi>{span.quote}</bdi>”
                    </span>
                  </span>
                  <button
                    ref={(element) => {
                      if (element) removeButtons.current.set(span.id, element);
                      else removeButtons.current.delete(span.id);
                    }}
                    type="button"
                    disabled={isDisabled || hasSpanIssues}
                    onClick={() => removeSpan(span, index, sorted, label)}
                    className={buttonClass}
                  >
                    Remove{" "}
                    <span className="sr-only">{`span ${index + 1}, ${label}`}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        )}
      </div>

      {isForm ? (
        <>
          {showSubmitError && (
            <p role="alert" className="text-sm font-medium text-destructive">
              Could not submit. Try again.
            </p>
          )}
          {requiredAlert}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p id={summaryId} className="text-sm">
              {describeCount(value.length)}
            </p>
            <button
              ref={submitRef}
              type="submit"
              disabled={!canSubmit}
              aria-describedby={showRequired ? `${summaryId} ${validationId}` : summaryId}
              className={cn(
                "min-h-11 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50",
                focusRing,
              )}
            >
              {isSubmitting ? "Submitting..." : "Submit annotations"}
            </button>
          </div>
        </>
      ) : (
        requiredAlert
      )}
    </>,
    // Outside the form: aria-busy can silence live regions inside it.
    <p
      role="status"
      className="px-4 pb-4 text-sm @min-[32rem]:px-6 @min-[32rem]:pb-6 empty:sr-only"
    >
      {isSubmitting ? "Submitting annotations." : didSubmit ? "Annotations submitted." : null}
    </p>,
  );
}
