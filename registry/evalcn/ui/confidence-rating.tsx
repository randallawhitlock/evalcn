"use client";

/**
 * Confidence Rating, from evalcn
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
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";

import { cn } from "@/lib/utils";

import {
  DEFAULT_CONFIDENCE_SCALE,
  describeConfidenceIssue,
  getConfidenceRatingCompletion,
  getConfidenceRatingDecision,
  isReasonRequired,
  validateConfidenceRating,
  type ConfidenceLevel,
  type ConfidenceRatingDecision,
  type ConfidenceRatingInput,
  type ConfidenceRatingValue,
  type ConfidenceReasonRule,
} from "./confidence-rating-state";

export * from "./confidence-rating-state";

interface ConfidenceRatingBaseProps {
  /** 2 to 7 levels, lowest confidence first. Default DEFAULT_CONFIDENCE_SCALE. */
  scale?: readonly ConfidenceLevel[] | undefined;
  value: ConfidenceRatingValue;
  onValueChange: (value: ConfidenceRatingValue) => void;
  /** Default "How confident are you in this judgment?". */
  label?: string | undefined;
  /** Default true. When false, a chosen level can be cleared. */
  required?: boolean | undefined;
  /** Default "optional". */
  reason?: ConfidenceReasonRule | undefined;
  /** Non-empty when given. Copied into every decision. */
  scaleId?: string | undefined;
  disabled?: boolean | undefined;
  className?: string | undefined;
}

export interface ConfidenceRatingFormProps extends ConfidenceRatingBaseProps {
  mode?: "form" | undefined;
  onSubmit: (decision: ConfidenceRatingDecision) => void | Promise<void>;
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

export interface ConfidenceRatingEmbeddedProps extends ConfidenceRatingBaseProps {
  mode: "embedded";
  showValidation?: boolean | undefined;
  onSubmit?: undefined;
  onError?: undefined;
  submitting?: undefined;
}

export type ConfidenceRatingProps =
  ConfidenceRatingFormProps | ConfidenceRatingEmbeddedProps;

const DEFAULT_LABEL = "How confident are you in this judgment?";

const focusRing =
  "focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card";

interface Announcement {
  text: string;
  key: number;
}

function notifyError(
  onError: ((error: unknown) => void) | undefined,
  error: unknown,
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

export function ConfidenceRating(
  props: ConfidenceRatingProps,
): React.JSX.Element {
  const {
    scale = DEFAULT_CONFIDENCE_SCALE,
    value,
    onValueChange,
    label = DEFAULT_LABEL,
    required = true,
    reason = "optional",
    scaleId,
    disabled = false,
    className,
  } = props;
  const isForm = props.mode !== "embedded";
  const onSubmit = props.mode === "embedded" ? undefined : props.onSubmit;
  const onError = props.mode === "embedded" ? undefined : props.onError;
  const externalSubmitting =
    props.mode === "embedded" ? false : (props.submitting ?? false);

  const generatedId = useId();
  const [idsDiffer, setIdsDiffer] = useState(false);
  const id = idsDiffer ? `${generatedId}-client` : generatedId;
  const legendId = `${id}-legend`;
  const legendRef = useRef<HTMLLegendElement>(null);
  const groupName = `${id}-level`;
  const levelMessageId = `${id}-level-message`;
  const reasonId = `${id}-reason`;
  const reasonMessageId = `${id}-reason-message`;

  // React can hydrate with a different useId than the server rendered, and it
  // leaves the server's ids in the page (react/react#38049). Changing the id
  // makes React write every id and every reference to one again, together.
  useEffect(() => {
    const legend = legendRef.current;
    if (legend && legend.id !== legendId) setIdsDiffer(true);
  }, [legendId]);

  const [attempted, setAttempted] = useState(false);
  const [status, setStatus] = useState<"idle" | "pending" | "error" | "saved">("idle");
  // The value last saved. "Rating saved." shows only while it is still current.
  const [savedValue, setSavedValue] = useState<ConfidenceRatingValue | null>(null);
  const [announcement, setAnnouncement] = useState<Announcement>({
    text: "",
    key: 0,
  });
  const submitLock = useRef(false);
  const submitRef = useRef<HTMLButtonElement>(null);
  // Where focus was when the last save started, until it has been dealt with.
  const submitFocus = useRef<Element | null>(null);
  const firstRadioRef = useRef<HTMLInputElement>(null);

  const input: ConfidenceRatingInput = { scale, value, required, reason, scaleId };
  const issues = validateConfidenceRating(input);
  const completion = getConfidenceRatingCompletion(input);
  const reasonRequired = isReasonRequired(input);

  // With its own `submitting`, the consumer knows how its save went and this
  // doesn't: onSubmit has already returned. So don't claim it was saved.
  if (externalSubmitting && status === "saved") setStatus("idle");

  const isPending = status === "pending";
  const isSaving = isPending || externalSubmitting;
  const isDisabled = disabled || isSaving;
  const showErrors =
    props.mode === "embedded" ? (props.showValidation ?? false) : attempted;
  const missing = completion.status === "incomplete" ? completion.missing : [];
  const levelMissing = showErrors && missing.includes("level");
  const reasonMissing = showErrors && missing.includes("reason");
  const showSaveError = status === "error" && !externalSubmitting;

  // Once a save is over, return focus to Save only if the save took it away.
  // While the controls are still disabled (an external `submitting` or
  // `disabled`), Save cannot take focus, so this waits and then acts once.
  useEffect(() => {
    const previous = submitFocus.current;
    if (previous === null || isDisabled) return;
    submitFocus.current = null;

    const { body, activeElement: active } = previous.ownerDocument;
    if (previous === body) return;

    const lost =
      active === null ||
      active === body ||
      (active === previous &&
        (!previous.isConnected || previous.matches(":disabled")));

    // The reviewer may have scrolled on to something else meanwhile.
    if (lost) submitRef.current?.focus({ preventScroll: true });
  }, [status, isDisabled]);

  function announce(text: string) {
    // A new key makes a repeated message a new node, so it is read out again.
    setAnnouncement((current) => ({ text, key: current.key + 1 }));
  }

  function clearOutcome() {
    setStatus((latest) => (latest === "pending" ? latest : "idle"));
  }

  function handleLevelChange(level: string) {
    const next: ConfidenceRatingValue = { ...value, level };
    if (!reasonRequired && isReasonRequired({ ...input, value: next })) {
      announce("A reason is needed for this level.");
    }
    clearOutcome();
    onValueChange(next);
  }

  function handleClear() {
    firstRadioRef.current?.focus();
    clearOutcome();
    onValueChange({ ...value, level: null });
  }

  function handleReasonChange(text: string) {
    clearOutcome();
    onValueChange({ ...value, reason: text });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!onSubmit || isDisabled || submitLock.current) return;

    setAttempted(true);
    const decision = getConfidenceRatingDecision(input);
    if (!decision) return;

    submitLock.current = true;
    submitFocus.current = event.currentTarget.ownerDocument.activeElement;
    setStatus("pending");
    try {
      await onSubmit(decision);
      submitLock.current = false;
      setAttempted(false);
      setSavedValue(value);
      setStatus("saved");
    } catch (error) {
      // Settle first, so an onError that throws cannot leave the form stuck.
      submitLock.current = false;
      setStatus("error");
      notifyError(onError, error);
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    // Focus stays on, or comes back to, the submit button, so a held Enter
    // would save again and again. One press counts once. In the text area a
    // held Enter still adds lines.
    if (
      event.repeat &&
      event.key === "Enter" &&
      !event.nativeEvent.isComposing &&
      !(event.target instanceof HTMLTextAreaElement)
    ) {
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
      !isDisabled
    ) {
      event.preventDefault();
      event.currentTarget.requestSubmit();
    }
  }

  const rootClass = cn(
    "@container rounded-xl border bg-card text-card-foreground",
    className,
  );

  if (issues.length > 0) {
    return (
      <div data-slot="confidence-rating" className={rootClass}>
        <p className="px-4 pt-4 text-sm font-medium [overflow-wrap:anywhere]">{label}</p>
        <div role="alert" className="flex flex-col gap-1 p-4 text-sm text-destructive [overflow-wrap:anywhere]">
          {issues.map((issue, index) => (
            <p key={index}>{describeConfidenceIssue(issue)}</p>
          ))}
        </div>
      </div>
    );
  }

  const didSave =
    status === "saved" &&
    savedValue !== null &&
    savedValue.level === value.level &&
    savedValue.reason === value.reason;
  const hasDescriptions = scale.some((level) => Boolean(level.description));
  const levelDescribedBy = levelMissing ? levelMessageId : undefined;
  const reasonVisible = reason !== "off";

  const fields = (
    <div className="flex flex-col gap-4 p-4">
      <fieldset
        // A plain fieldset is a group, where ARIA 1.2 doesn't allow aria-invalid.
        role="radiogroup"
        disabled={isDisabled}
        aria-invalid={levelMissing ? true : undefined}
        aria-describedby={levelDescribedBy}
        className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0"
      >
        <legend
          ref={legendRef}
          id={legendId}
          className="mb-2 max-w-full min-w-0 p-0 text-sm font-medium [overflow-wrap:anywhere]"
        >
          {label}
          {required ? " (required)" : ""}
        </legend>
        <div className="flex flex-col gap-2 @xs:flex-row @xs:flex-wrap">
          {scale.map((level, index) => {
            const selected = value.level === level.value;
            return (
              <label
                key={level.value}
                data-slot="confidence-rating-level"
                data-selected={selected ? "" : undefined}
                className={cn(
                  // Breaking a word is a last resort: "anywhere" would let the
                  // segments shrink below their words instead of wrapping.
                  "relative flex min-h-11 max-w-full cursor-pointer flex-col gap-0.5 rounded-md text-sm [overflow-wrap:break-word] @xs:flex-1",
                  // Descriptions differ in length, so their labels line up at
                  // the top. Labels alone sit in the middle.
                  hasDescriptions ? "justify-start" : "justify-center",
                  "has-[:focus-visible]:outline-hidden has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-card",
                  "has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50",
                  selected
                    ? "border-2 border-primary bg-accent px-3 py-[7px] text-accent-foreground"
                    : "border border-input bg-background px-[13px] py-2 hover:bg-accent/50",
                )}
              >
                <input
                  ref={index === 0 ? firstRadioRef : undefined}
                  type="radio"
                  name={groupName}
                  value={level.value}
                  checked={selected}
                  onChange={() => handleLevelChange(level.value)}
                  className="peer sr-only"
                />
                <span className="flex items-center gap-2 font-medium">
                  {selected && (
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 16 16"
                      className="size-4 shrink-0"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M3 8.5l3.5 3.5L13 4.5" />
                    </svg>
                  )}
                  <span className="min-w-0">{level.label}</span>
                </span>
                {level.description && (
                  <span className="text-xs text-muted-foreground">
                    {level.description}
                  </span>
                )}
              </label>
            );
          })}
        </div>
        {!required && value.level !== null && (
          <div>
            <button
              type="button"
              onClick={handleClear}
              disabled={isDisabled}
              className={cn(
                "min-h-11 rounded-md border border-input bg-background px-3 py-2 text-sm font-medium hover:bg-accent hover:text-accent-foreground disabled:cursor-not-allowed disabled:opacity-50",
                focusRing,
              )}
            >
              Clear{" "}
              <span className="sr-only">rating: {label}</span>
            </button>
          </div>
        )}
        {levelMissing && (
          <p id={levelMessageId} className="text-sm text-destructive">
            Pick a level.
          </p>
        )}
      </fieldset>

      {reasonVisible && (
        <div className="flex flex-col gap-1">
          <label htmlFor={reasonId} className="text-sm font-medium">
            {reasonRequired ? "Why? (required)" : "Why?"}
          </label>
          <textarea
            id={reasonId}
            value={value.reason}
            disabled={isDisabled}
            rows={3}
            onChange={(event) => handleReasonChange(event.target.value)}
            aria-invalid={reasonMissing ? true : undefined}
            aria-describedby={reasonMissing ? reasonMessageId : undefined}
            className={cn(
              "min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-50",
              focusRing,
            )}
          />
          {reasonMissing && (
            <p id={reasonMessageId} className="text-sm text-destructive">
              Add a reason.
            </p>
          )}
        </div>
      )}

      <div aria-live="polite" className="sr-only">
        {reasonRequired && announcement.text !== "" && (
          <p key={announcement.key}>{announcement.text}</p>
        )}
      </div>
    </div>
  );

  if (!isForm) {
    return (
      <div data-slot="confidence-rating" className={rootClass}>
        {fields}
      </div>
    );
  }

  return (
    <div data-slot="confidence-rating" className={rootClass}>
      <form
        // Before React has loaded, the browser would send the answers in the
        // page's address. Outside a dialog, this makes its submit do nothing.
        method="dialog"
        noValidate
        aria-busy={isSaving}
        onSubmit={handleSubmit}
        onKeyDown={handleKeyDown}
      >
        {fields}
        <div className="flex flex-wrap items-center gap-3 px-4 pb-4">
          <button
            ref={submitRef}
            type="submit"
            disabled={isDisabled}
            className={cn(
              "min-h-11 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50",
              focusRing,
            )}
          >
            {isPending ? "Saving…" : "Save"}
          </button>
          <p className="text-xs text-muted-foreground">
            Ctrl / Cmd + Enter to submit
          </p>
          {showSaveError && (
            <p role="alert" className="text-sm text-destructive">
              Couldn&apos;t save. Your rating is still here.
            </p>
          )}
        </div>
      </form>

      {/* Outside the form: aria-busy can silence live regions inside it. */}
      <p role="status" className="px-4 pb-4 text-sm empty:sr-only">
        {isSaving ? "Saving rating." : didSave ? "Rating saved." : null}
      </p>
    </div>
  );
}
