"use client";

/**
 * Pairwise Compare, from evalcn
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
  type FormEvent,
  type KeyboardEvent,
} from "react";

import {
  diffLines,
  diffWordsWithSpace,
  type Change,
} from "diff";

import { cn } from "@/lib/utils";

export type Preference = "a" | "b" | "tie" | "neither";

export interface CompareResponse {
  id: string;
  content: string;
  label?: string;
}

export interface PairwiseDecision {
  responseAId: string;
  responseBId: string;
  preference: Preference;
  rationale?: string;
}

export interface PairwiseCompareProps {
  prompt?: string;

  responseA: CompareResponse;
  responseB: CompareResponse;

  value: Preference | null;
  onValueChange: (value: Preference | null) => void;

  rationale: string;
  onRationaleChange: (value: string) => void;

  onSubmit: (
    decision: PairwiseDecision
  ) => void | Promise<void>;

  /**
   * Called with the rejection when onSubmit throws or rejects, including a
   * rejection that arrives after the pair has changed.
   *
   * The component settles its own submit state (leaves pending and shows its
   * error) before calling onError, so onError cannot block recovery. If
   * onError throws, the exception is caught and reported with
   * `globalThis.reportError`, or `console.error` where that is unavailable.
   * It is not rethrown, never becomes an unhandled rejection and does not
   * change the component's state.
   */
  onError?: (error: unknown) => void;

  blind?: boolean;
  showDiff?: boolean;
  requireRationale?: boolean;

  layout?: "side-by-side" | "stacked" | "auto";

  disabled?: boolean;
  submitting?: boolean;
  className?: string;
}

/**
 * Largest combined length (A + B, in UTF-16 code units) that is diffed word by
 * word. Longer pairs, up to DIFF_LINE_LIMIT, are diffed line by line.
 */
export const DIFF_WORD_LIMIT = 20_000;

/**
 * Largest combined length (A + B, in UTF-16 code units) that is diffed at all.
 * Longer pairs render without differences.
 */
export const DIFF_LINE_LIMIT = 200_000;

/**
 * Time budget for one diff computation. A diff that runs longer is abandoned
 * and the responses render without differences.
 *
 * The diff runs in the browser after the component mounts, never on the
 * server or during render, so this budget cannot make server and client
 * markup disagree.
 */
export const DIFF_TIMEOUT_MS = 50;

type Side = "a" | "b";

/** A stretch of one response that either differs from the other or not. */
interface Segment {
  text: string;
  differs: boolean;
}

type DiffResult =
  | { status: "disabled" }
  // Not computed yet for the current contents: plain text, empty status.
  | { status: "pending" }
  | {
      status: "words" | "lines";
      a: readonly Segment[];
      b: readonly Segment[];
      passages: number;
    }
  | { status: "too-large" }
  | { status: "timeout" };

/** A diff result and the exact contents it was computed from. */
interface ComputedDiff {
  a: string;
  b: string;
  result: DiffResult;
}

function isBlank(text: string) {
  return text.trim().length === 0;
}

/**
 * One side's text as alternating runs. Differing runs separated only by
 * whitespace merge into one passage.
 */
function toSegments(
  changes: readonly Change[],
  side: Side
): Segment[] {
  const joined: Segment[] = [];

  for (const change of changes) {
    if (side === "a" ? change.added : change.removed) continue;

    const differs = side === "a" ? change.removed : change.added;
    const last = joined[joined.length - 1];

    if (last && last.differs === differs) {
      joined[joined.length - 1] = {
        text: last.text + change.value,
        differs,
      };
    } else {
      joined.push({ text: change.value, differs });
    }
  }

  const runs: Segment[] = [];

  joined.forEach((segment, index) => {
    const last = runs[runs.length - 1];
    const bridges =
      isBlank(segment.text) && joined[index + 1]?.differs === true;

    if (last?.differs && (segment.differs || bridges)) {
      runs[runs.length - 1] = {
        text: last.text + segment.text,
        differs: true,
      };
    } else {
      runs.push(segment);
    }
  });

  return runs;
}

function computeDiff(a: string, b: string): DiffResult {
  const combinedLength = a.length + b.length;

  if (combinedLength > DIFF_LINE_LIMIT) {
    return { status: "too-large" };
  }

  const status =
    combinedLength <= DIFF_WORD_LIMIT ? "words" : "lines";

  // With a timeout, jsdiff returns undefined when it gives up.
  const changes =
    status === "words"
      ? diffWordsWithSpace(a, b, { timeout: DIFF_TIMEOUT_MS })
      : diffLines(a, b, { timeout: DIFF_TIMEOUT_MS });

  if (!changes) return { status: "timeout" };

  // A blank side renders as "Empty response", so it shows no passages.
  const segmentsA = isBlank(a) ? [] : toSegments(changes, "a");
  const segmentsB = isBlank(b) ? [] : toSegments(changes, "b");

  const passages = [...segmentsA, ...segmentsB].filter(
    (segment) => segment.differs
  ).length;

  return { status, a: segmentsA, b: segmentsB, passages };
}

function describeDiff(diff: DiffResult): string | null {
  switch (diff.status) {
    case "disabled":
    case "pending":
      return null;
    case "too-large":
      return "Responses are too long to compare.";
    case "timeout":
      return "Comparison took too long, so differences are not shown.";
    case "words":
    case "lines": {
      if (diff.passages === 0) return "No differences.";

      const mode =
        diff.status === "lines"
          ? "Responses are long, so differences are shown by line. "
          : "";

      const count =
        diff.passages === 1
          ? "1 passage differs."
          : `${diff.passages} passages differ.`;

      return `${mode}${count} Differences do not indicate correctness.`;
    }
  }
}

/**
 * Calls onError without letting an exception from it escape the submit
 * handler, where it would become an unhandled rejection.
 */
function notifyError(
  onError: ((error: unknown) => void) | undefined,
  error: unknown
) {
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

function renderSegments(segments: readonly Segment[]) {
  return segments.map((segment, index) => {
    if (!segment.differs) return segment.text;

    // Highlight the words, not the whitespace around them, unless the
    // whitespace itself is what differs.
    const { text } = segment;
    const start = text.length - text.trimStart().length;
    const end = text.trimEnd().length;
    const whitespaceOnly = start >= end;

    return (
      <Fragment key={index}>
        {!whitespaceOnly && text.slice(0, start)}
        <mark
          data-slot="pairwise-compare-mark"
          className="rounded-sm bg-accent text-accent-foreground underline decoration-dotted underline-offset-4"
        >
          {whitespaceOnly ? text : text.slice(start, end)}
          {/* Unselectable, so copying a response copies only its text. */}
          <span className="sr-only select-none"> (differs)</span>
        </mark>
        {!whitespaceOnly && text.slice(end)}
      </Fragment>
    );
  });
}

const preferences: ReadonlyArray<{
  value: Preference;
  label: string;
}> = [
  { value: "a", label: "Prefer A" },
  { value: "b", label: "Prefer B" },
  { value: "tie", label: "Tie" },
  { value: "neither", label: "Neither is acceptable" },
];

const focusRing =
  "focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card";

/** Submit state, tagged with the pair it belongs to. */
interface Submission {
  generation: number;
  status: "pending" | "error";
  /** The element that had focus when the submission started. */
  focus: Element | null;
}

export function PairwiseCompare({
  prompt,
  responseA,
  responseB,
  value,
  onValueChange,
  rationale,
  onRationaleChange,
  onSubmit,
  onError,
  blind = false,
  showDiff = false,
  requireRationale = false,
  layout = "auto",
  disabled = false,
  submitting = false,
  className,
}: PairwiseCompareProps) {
  const id = useId();
  const headingId = `${id}-heading`;
  const statusId = `${id}-diff-status`;
  const rationaleId = `${id}-rationale`;

  const submitRef = useRef<HTMLButtonElement>(null);

  // Each new pair of response ids starts a new generation, so pending and
  // error state from an earlier pair never shows on the current one.
  const pairKey = JSON.stringify([responseA.id, responseB.id]);
  const [pair, setPair] = useState({ key: pairKey, generation: 0 });

  if (pair.key !== pairKey) {
    setPair({ key: pairKey, generation: pair.generation + 1 });
  }

  const generation = pair.generation;

  const [submission, setSubmission] =
    useState<Submission | null>(null);

  const current =
    submission?.generation === generation ? submission : null;

  // The generation whose submission is in flight, if any. A ref, so a second
  // submit in the same tick is refused before React re-renders.
  const submissionLock = useRef<number | null>(null);

  const isSubmitting = current?.status === "pending" || submitting;
  const isDisabled = disabled || isSubmitting;

  const canSubmit =
    !isDisabled &&
    value !== null &&
    (!requireRationale || rationale.trim().length > 0);

  // The diff never runs during render. Its time limit makes the outcome
  // depend on machine speed, so computing it on the server and again while
  // hydrating could produce different markup. Server markup and the first
  // client render both show plain text and an empty status; the diff runs
  // after mount and its result applies only to the contents it came from.
  const contentA = responseA.content;
  const contentB = responseB.content;

  const [computed, setComputed] = useState<ComputedDiff | null>(null);

  const isCurrent =
    computed?.a === contentA && computed.b === contentB;

  const diff: DiffResult = !showDiff
    ? { status: "disabled" }
    : isCurrent
      ? computed.result
      : { status: "pending" };

  // A layout effect, so a new result replaces the plain text before the
  // browser paints: no flash of unhighlighted text and no empty status
  // between one pair and the next.
  useLayoutEffect(() => {
    if (!showDiff || isCurrent) return;

    setComputed({
      a: contentA,
      b: contentB,
      result: computeDiff(contentA, contentB),
    });
  }, [showDiff, isCurrent, contentA, contentB]);

  const statusText = describeDiff(diff);

  // While the consumer still reports a pending submission, pending wins: an
  // error from the component's own submission shows once that clears.
  const showError = current?.status === "error" && !isSubmitting;

  // The failed submission whose focus has been dealt with.
  const focusHandled = useRef<Submission | null>(null);

  // After a rejection, return focus to submit only if the submission took it
  // away: disabling the focused control drops focus to the body, or in some
  // browsers leaves it on the disabled or removed element. Focus the
  // reviewer moved anywhere else, inside the component or not, stays put.
  // While the controls are still disabled (an external `submitting` or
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
      (active === previous &&
        (!previous.isConnected || previous.matches(":disabled")));

    if (lost) button.focus();
  }, [current, isDisabled]);

  function clearError() {
    setSubmission((latest) =>
      latest?.status === "error" ? null : latest
    );
  }

  function settle(submitted: number, next: "error" | null) {
    if (submissionLock.current === submitted) {
      submissionLock.current = null;
    }

    setSubmission((latest) =>
      latest?.generation === submitted &&
      latest.status === "pending"
        ? next
          ? { ...latest, status: next }
          : null
        : latest
    );
  }

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (
      !canSubmit ||
      value === null ||
      submissionLock.current === generation
    ) {
      return;
    }

    const submitted = generation;
    submissionLock.current = submitted;
    setSubmission({
      generation: submitted,
      status: "pending",
      focus: event.currentTarget.ownerDocument.activeElement,
    });

    try {
      await onSubmit({
        responseAId: responseA.id,
        responseBId: responseB.id,
        preference: value,
        rationale: rationale.trim() || undefined,
      });
      settle(submitted, null);
    } catch (error) {
      // Settle first, so an onError that throws cannot leave the form stuck.
      settle(submitted, "error");
      notifyError(onError, error);
    }
  }

  function handleKeyDown(
    event: KeyboardEvent<HTMLFormElement>
  ) {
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

  function renderResponse(
    response: CompareResponse,
    side: Side
  ) {
    if (isBlank(response.content)) {
      return (
        <span className="italic text-muted-foreground">
          Empty response
        </span>
      );
    }

    if (diff.status !== "words" && diff.status !== "lines") {
      return response.content;
    }

    return renderSegments(side === "a" ? diff.a : diff.b);
  }

  return (
    <div
      data-slot="pairwise-compare"
      data-state={isSubmitting ? "pending" : undefined}
      className={cn(
        "@container rounded-xl border bg-card text-card-foreground",
        className
      )}
    >
      <form
        aria-labelledby={headingId}
        aria-busy={isSubmitting}
        onSubmit={handleSubmit}
        onKeyDown={handleKeyDown}
        className="space-y-5 p-4 @min-[32rem]:p-6"
      >
        <header className="space-y-2">
          <h2 id={headingId} className="text-lg font-semibold">
            Compare responses
          </h2>

          <p className="text-sm text-muted-foreground">
            Choose the response that best satisfies the prompt.
          </p>

          {prompt && (
            <div
              data-slot="pairwise-compare-prompt"
              className="rounded-lg border bg-muted/40 p-3"
            >
              <p className="mb-2 text-xs font-medium text-muted-foreground">
                Prompt
              </p>

              <p
                dir="auto"
                className="whitespace-pre-wrap text-sm [overflow-wrap:anywhere]"
              >
                {prompt}
              </p>
            </div>
          )}
        </header>

        <p
          id={statusId}
          role="status"
          data-slot="pairwise-compare-diff-status"
          className="text-xs text-muted-foreground empty:sr-only"
        >
          {statusText}
        </p>

        <div
          data-slot="pairwise-compare-responses"
          className={cn(
            "grid grid-cols-1 gap-3",
            layout === "auto" && "@min-[42rem]:grid-cols-2",
            layout === "side-by-side" && "@min-[32rem]:grid-cols-2"
          )}
        >
          {(
            [
              ["a", responseA],
              ["b", responseB],
            ] as const
          ).map(([side, response]) => {
            const sideHeadingId = `${id}-${side}-heading`;
            const selected = value === side;

            return (
              <section
                key={side}
                data-slot="pairwise-compare-response"
                data-response={side}
                aria-labelledby={sideHeadingId}
                aria-describedby={statusText ? statusId : undefined}
                className={cn(
                  "min-w-0 rounded-lg border p-4",
                  selected && "ring-2 ring-primary"
                )}
              >
                <div className="mb-3 flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                  <div className="min-w-0">
                    <h3
                      id={sideHeadingId}
                      className="text-sm font-semibold"
                    >
                      Response {side.toUpperCase()}
                    </h3>

                    {!blind && response.label && (
                      <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                        {response.label}
                      </p>
                    )}
                  </div>

                  {selected && (
                    <span className="text-xs font-medium">
                      Selected
                    </span>
                  )}
                </div>

                <div
                  data-slot="pairwise-compare-response-content"
                  dir="auto"
                  className="max-w-[75ch] whitespace-pre-wrap text-sm leading-relaxed [overflow-wrap:anywhere]"
                >
                  {renderResponse(response, side)}
                </div>
              </section>
            );
          })}
        </div>

        <fieldset
          data-slot="pairwise-compare-preferences"
          disabled={isDisabled}
          className="space-y-3"
        >
          <legend className="text-sm font-medium">
            Your preference
          </legend>

          <div className="grid grid-cols-1 gap-2 @min-[32rem]:grid-cols-2">
            {preferences.map((option) => {
              const selected = value === option.value;

              return (
                <label
                  key={option.value}
                  data-slot="pairwise-compare-option"
                  data-selected={selected ? "" : undefined}
                  className={cn(
                    "flex min-h-11 cursor-pointer items-center gap-3 rounded-md py-2 text-sm",
                    "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-card",
                    "has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50",
                    // The heavier border offsets its extra pixel in padding,
                    // so selecting does not shift the text.
                    selected
                      ? "border-2 border-primary bg-accent px-[11px] text-accent-foreground"
                      : "border border-input px-3 hover:bg-accent/50"
                  )}
                >
                  <input
                    type="radio"
                    name={`${id}-preference`}
                    value={option.value}
                    checked={selected}
                    onChange={() => {
                      clearError();
                      onValueChange(option.value);
                    }}
                    className="size-4 shrink-0 accent-primary"
                    required
                  />

                  {option.label}
                </label>
              );
            })}
          </div>
        </fieldset>

        <div className="space-y-2">
          <label
            htmlFor={rationaleId}
            className="block text-sm font-medium"
          >
            Rationale
            {!requireRationale && (
              <span className="ml-1 font-normal text-muted-foreground">
                (optional)
              </span>
            )}
          </label>

          <textarea
            id={rationaleId}
            data-slot="pairwise-compare-rationale"
            value={rationale}
            required={requireRationale}
            disabled={isDisabled}
            onChange={(event) => {
              clearError();
              onRationaleChange(event.target.value);
            }}
            placeholder="Explain your evaluation..."
            rows={3}
            className={cn(
              "w-full resize-y rounded-md border border-input bg-background p-3 text-sm disabled:cursor-not-allowed disabled:opacity-50",
              focusRing
            )}
          />
        </div>

        {showError && (
          <p
            role="alert"
            data-slot="pairwise-compare-error"
            className="text-sm text-destructive"
          >
            Could not submit. Try again.
          </p>
        )}

        <footer className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">
            Ctrl / Cmd + Enter to submit
          </p>

          <button
            ref={submitRef}
            type="submit"
            data-slot="pairwise-compare-submit"
            disabled={!canSubmit}
            className={cn(
              "min-h-11 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50",
              focusRing
            )}
          >
            {isSubmitting ? "Submitting..." : "Submit evaluation"}
          </button>
        </footer>
      </form>

      {/* Outside the form: aria-busy can silence live regions inside it. */}
      <p aria-live="polite" className="sr-only">
        {isSubmitting ? "Submitting evaluation." : null}
      </p>
    </div>
  );
}
