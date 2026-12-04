"use client";

/**
 * Pairwise Compare, from evalcn
 * https://github.com/randallawhitlock/evalcn
 *
 * Copyright (c) 2026 Randall Whitlock
 * MIT License: https://github.com/randallawhitlock/evalcn/blob/main/LICENSE
 *
 * Keep this notice below "use client": the shadcn CLI drops comments above it.
 */

import {
  useId,
  useMemo,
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
 */
export const DIFF_TIMEOUT_MS = 50;

type DiffResult =
  | { status: "disabled" }
  | { status: "words"; changes: readonly Change[] }
  | { status: "lines"; changes: readonly Change[] }
  | { status: "too-large" }
  | { status: "timeout" };

function computeDiff(a: string, b: string): DiffResult {
  const combinedLength = a.length + b.length;

  if (combinedLength > DIFF_LINE_LIMIT) {
    return { status: "too-large" };
  }

  // With a timeout, jsdiff returns undefined when it gives up.
  if (combinedLength <= DIFF_WORD_LIMIT) {
    const changes = diffWordsWithSpace(a, b, {
      timeout: DIFF_TIMEOUT_MS,
    });

    return changes
      ? { status: "words", changes }
      : { status: "timeout" };
  }

  const changes = diffLines(a, b, { timeout: DIFF_TIMEOUT_MS });

  return changes
    ? { status: "lines", changes }
    : { status: "timeout" };
}

const diffNotices: Readonly<
  Record<"lines" | "too-large" | "timeout", string>
> = {
  lines: "Responses are long, so differences are shown by line.",
  "too-large": "Responses are too long to compare.",
  timeout: "Comparison took too long, so differences are not shown.",
};

const preferences: ReadonlyArray<{
  value: Preference;
  label: string;
}> = [
  { value: "a", label: "Prefer A" },
  { value: "b", label: "Prefer B" },
  { value: "tie", label: "Tie" },
  { value: "neither", label: "Neither is acceptable" },
];

export function PairwiseCompare({
  prompt,
  responseA,
  responseB,
  value,
  onValueChange,
  rationale,
  onRationaleChange,
  onSubmit,
  blind = false,
  showDiff = false,
  requireRationale = false,
  layout = "auto",
  disabled = false,
  submitting = false,
  className = "",
}: PairwiseCompareProps) {
  const id = useId();

  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submissionLock = useRef(false);

  const isSubmitting = pending || submitting;
  const isDisabled = disabled || isSubmitting;

  const canSubmit =
    !isDisabled &&
    value !== null &&
    (!requireRationale || rationale.trim().length > 0);

  const diff = useMemo<DiffResult>(() => {
    if (!showDiff) return { status: "disabled" };

    return computeDiff(responseA.content, responseB.content);
  }, [showDiff, responseA.content, responseB.content]);

  const showsDifferences =
    diff.status === "words" || diff.status === "lines";

  const diffNotice =
    diff.status === "disabled" || diff.status === "words"
      ? null
      : diffNotices[diff.status];

  const gridClass =
    layout === "stacked"
      ? "grid-cols-1"
      : layout === "side-by-side"
        ? "grid-cols-2"
        : "grid-cols-1 md:grid-cols-2";

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (
      !canSubmit ||
      value === null ||
      submissionLock.current
    ) {
      return;
    }

    submissionLock.current = true;
    setPending(true);
    setError(null);

    try {
      await onSubmit({
        responseAId: responseA.id,
        responseBId: responseB.id,
        preference: value,
        rationale: rationale.trim() || undefined,
      });
    } catch {
      setError(
        "Unable to submit your evaluation. Please try again."
      );
    } finally {
      submissionLock.current = false;
      setPending(false);
    }
  }

  function handleKeyDown(
    event: KeyboardEvent<HTMLFormElement>
  ) {
    if (
      event.nativeEvent.isComposing ||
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
    side: "a" | "b"
  ) {
    if (response.content.trim().length === 0) {
      return (
        <span className="italic text-muted-foreground">
          Empty response
        </span>
      );
    }

    if (diff.status !== "words" && diff.status !== "lines") {
      return response.content;
    }

    return diff.changes.map((change, index) => {
      if (side === "a" && change.added) return null;
      if (side === "b" && change.removed) return null;

      const isDifferent =
        (side === "a" && change.removed) ||
        (side === "b" && change.added);

      if (isDifferent) {
        return (
          <mark
            key={index}
            className="rounded-sm bg-muted text-foreground underline decoration-dotted underline-offset-4"
          >
            {change.value}
          </mark>
        );
      }

      return (
        <span key={index}>
          {change.value}
        </span>
      );
    });
  }

  return (
    <form
      aria-labelledby={`${id}-heading`}
      aria-busy={isSubmitting}
      onSubmit={handleSubmit}
      onKeyDown={handleKeyDown}
      className={`space-y-5 rounded-xl border bg-card p-4 text-card-foreground sm:p-6 ${className}`}
    >
      <header className="space-y-2">
        <h2
          id={`${id}-heading`}
          className="text-lg font-semibold"
        >
          Compare responses
        </h2>

        <p className="text-sm text-muted-foreground">
          Choose the response that best satisfies the prompt.
        </p>

        {prompt && (
          <div className="rounded-lg border bg-muted/40 p-3">
            <p className="mb-2 text-xs font-medium text-muted-foreground">
              Prompt
            </p>

            <p className="whitespace-pre-wrap break-words text-sm">
              {prompt}
            </p>
          </div>
        )}
      </header>

      {(showsDifferences || diffNotice) && (
        <div className="space-y-1 text-xs text-muted-foreground">
          {diffNotice && <p>{diffNotice}</p>}

          {showsDifferences && (
            <p>
              Highlighted and dotted-underlined text differs between
              responses. Differences do not indicate correctness.
            </p>
          )}
        </div>
      )}

      <div className={`grid gap-3 ${gridClass}`}>
        {(
          [
            ["a", responseA],
            ["b", responseB],
          ] as const
        ).map(([side, response]) => {
          const sideLabel = `Response ${side.toUpperCase()}`;
          const selected = value === side;

          return (
            <section
              key={side}
              aria-labelledby={`${id}-${side}-heading`}
              className={[
                "min-w-0 rounded-lg border p-4",
                selected
                  ? "ring-2 ring-primary"
                  : "",
              ].join(" ")}
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3
                  id={`${id}-${side}-heading`}
                  className="text-sm font-semibold"
                >
                  {sideLabel}

                  {!blind && response.label && (
                    <span className="ml-2 font-normal text-muted-foreground">
                      — {response.label}
                    </span>
                  )}
                </h3>

                {selected && (
                  <span className="text-xs font-medium">
                    Selected
                  </span>
                )}
              </div>

              <div className="whitespace-pre-wrap [overflow-wrap:anywhere] text-sm leading-relaxed">
                {renderResponse(response, side)}
              </div>
            </section>
          );
        })}
      </div>

      <fieldset
        disabled={isDisabled}
        className="space-y-3"
      >
        <legend className="text-sm font-medium">
          Your preference
        </legend>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {preferences.map((option) => (
            <label
              key={option.value}
              className={[
                "flex min-h-11 cursor-pointer items-center gap-3",
                "rounded-md border px-3 py-2 text-sm",
                "has-[:focus-visible]:ring-2",
                "has-[:focus-visible]:ring-ring",
                "has-[:disabled]:cursor-not-allowed",
                "has-[:disabled]:opacity-50",
                value === option.value
                  ? "border-primary bg-accent"
                  : "hover:bg-accent/50",
              ].join(" ")}
            >
              <input
                type="radio"
                name={`${id}-preference`}
                value={option.value}
                checked={value === option.value}
                onChange={() => {
                  setError(null);
                  onValueChange(option.value);
                }}
                className="size-4 shrink-0 accent-primary"
                required
              />

              {option.label}
            </label>
          ))}
        </div>

        <div className="space-y-2">
          <label
            htmlFor={`${id}-rationale`}
            className="text-sm font-medium"
          >
            Rationale
            {!requireRationale && (
              <span className="ml-1 font-normal text-muted-foreground">
                (optional)
              </span>
            )}
          </label>

          <textarea
            id={`${id}-rationale`}
            value={rationale}
            required={requireRationale}
            onChange={(event) => {
              setError(null);
              onRationaleChange(event.target.value);
            }}
            placeholder="Explain your evaluation..."
            rows={3}
            className="w-full resize-y rounded-md border bg-background p-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
      </fieldset>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <footer className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          Ctrl / Cmd + Enter to submit
        </p>

        <button
          type="submit"
          disabled={!canSubmit}
          className="min-h-11 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isSubmitting ? "Submitting..." : "Submit evaluation"}
        </button>
      </footer>

      <div role="status" className="sr-only">
        {isSubmitting ? "Submitting evaluation." : ""}
      </div>
    </form>
  );
}
