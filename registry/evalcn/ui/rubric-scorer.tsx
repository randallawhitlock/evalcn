"use client";

/**
 * Rubric Scorer, from evalcn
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
  type ReactNode,
} from "react";

import { cn } from "@/lib/utils";

import {
  completionFromScore,
  getRubricScorerDecision,
  scoreRubric,
  type AnswerIssue,
  type CriterionAnswer,
  type CriterionValue,
  type NumericCriterion,
  type RubricCriterion,
  type RubricIssue,
  type RubricScorerCompletion,
  type RubricScorerDecision,
  type RubricScorerValue,
  type RubricScore,
  type Rubric,
} from "./rubric-scorer-scoring";

export type {
  CriterionAnswer,
  CriterionValue,
  Rubric,
  RubricCriterion,
  NumericCriterion,
  BooleanCriterion,
  CategoricalCriterion,
  CategoricalOption,
  NumericAnchor,
  RubricScorerValue,
  RubricScorerDecision,
  RubricScorerCompletion,
  RubricScore,
  CriterionScore,
  RubricIssue,
  RubricIssueCode,
  RubricIssueField,
  AnswerIssue,
  AnswerIssueCode,
  RubricScorerDecisionOptions,
} from "./rubric-scorer-scoring";

export interface RubricResponse {
  id: string;
  content: string;
  label?: string;
}

interface RubricScorerBaseProps {
  rubric: Rubric;
  value: RubricScorerValue;
  onValueChange: (value: RubricScorerValue) => void;
  prompt?: string;
  response?: RubricResponse;
  disabled?: boolean;
  className?: string;
}

export interface RubricScorerFormProps extends RubricScorerBaseProps {
  mode?: "form";
  onSubmit: (decision: RubricScorerDecision) => void | Promise<void>;
  /**
   * Called with the rejection when onSubmit throws or rejects. The component
   * settles its own submit state before calling it, so onError cannot block
   * recovery. If onError throws, the exception is reported with
   * `globalThis.reportError`, or `console.error` where that is unavailable.
   */
  onError?: (error: unknown) => void;
  submitting?: boolean;
  showValidation?: never;
}

export interface RubricScorerEmbeddedProps extends RubricScorerBaseProps {
  mode: "embedded";
  showValidation?: boolean;
  onSubmit?: never;
  onError?: never;
  submitting?: never;
}

export type RubricScorerProps =
  RubricScorerFormProps | RubricScorerEmbeddedProps;

export interface RubricScorerResultProps {
  rubric: Rubric;
  value: RubricScorerValue;
  prompt?: string;
  response?: RubricResponse;
  className?: string;
}

/** Numeric criteria with at most this many steps render as radios; more render as a number input. */
export const NUMERIC_RADIO_LIMIT = 11;

const NOT_PART_OF_AGGREGATE = "Not part of the aggregate";

const UNSCORED: CriterionValue = {
  answer: { status: "unscored" },
  rationale: "",
};

const focusRing =
  "focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card";

interface ChoiceOption {
  /** The answer value this choice records. */
  answerValue: number | boolean | string;
  label: string;
  description?: string;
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

function valueOf(
  value: RubricScorerValue,
  criterionId: string,
): CriterionValue {
  // Own keys only: an id such as "constructor" must not read an inherited
  // member of Object.prototype.
  return Object.prototype.hasOwnProperty.call(value, criterionId)
    ? (value[criterionId] ?? UNSCORED)
    : UNSCORED;
}

/** Decimal places needed to write n exactly, including exponent forms such as 1e-7. */
function decimalsOf(n: number): number {
  const [mantissa, exponent = "0"] = String(n).split("e");
  const dot = mantissa.indexOf(".");
  const fraction = dot === -1 ? 0 : mantissa.length - dot - 1;
  return Math.min(100, Math.max(0, fraction - Number(exponent)));
}

/**
 * The values a numeric criterion offers as radios, or null when radios cannot
 * represent it faithfully: too many steps, a step that does not reach max
 * exactly, or rounding that would make two choices record the same score.
 */
function numericChoiceValues(criterion: NumericCriterion): number[] | null {
  const { min, max } = criterion;
  const step = criterion.step ?? 1;
  const span = (max - min) / step;
  if (!Number.isFinite(span)) return null;
  const count = Math.round(span) + 1;
  if (count < 2 || count > NUMERIC_RADIO_LIMIT) return null;

  const decimals = Math.max(decimalsOf(step), decimalsOf(min), decimalsOf(max));
  const values = Array.from({ length: count }, (_, index) =>
    Number((min + index * step).toFixed(decimals)),
  );
  const faithful =
    values[0] === min &&
    values[count - 1] === max &&
    new Set(values).size === count &&
    values.every((n) => n >= min && n <= max);
  return faithful ? values : null;
}

/** The radio choices of a criterion; empty when it uses a number input. */
function choicesOf(criterion: RubricCriterion): ChoiceOption[] {
  switch (criterion.kind) {
    case "boolean":
      return [
        {
          answerValue: true,
          label: criterion.labels?.true ?? "Yes",
          description: criterion.descriptions?.true,
        },
        {
          answerValue: false,
          label: criterion.labels?.false ?? "No",
          description: criterion.descriptions?.false,
        },
      ];
    case "categorical":
      return criterion.options.map((option) => ({
        answerValue: option.value,
        label: option.label,
        description: option.description,
      }));
    case "numeric": {
      const values = numericChoiceValues(criterion);
      if (values === null) return [];

      return values.map((n) => {
        const anchor = criterion.anchors?.find(
          (candidate) => candidate.value === n,
        );

        return {
          answerValue: n,
          label: anchor ? `${n}: ${anchor.label}` : String(n),
          description: anchor?.description,
        };
      });
    }
  }
}

/** True when the criterion can never join the aggregate for lack of a mapping. */
function isUnmapped(criterion: RubricCriterion): boolean {
  switch (criterion.kind) {
    case "numeric":
      return false;
    case "boolean":
      // Untyped data can carry null, which the scoring reads as no mapping.
      return criterion.scores === undefined || criterion.scores === null;
    case "categorical":
      return criterion.options.some((option) => option.score === undefined);
  }
}

function describeAnswer(
  criterion: RubricCriterion,
  answer: CriterionAnswer,
): string {
  if (answer.status === "unscored") return "Not scored";
  if (answer.status === "not-applicable") return "Not applicable";

  switch (criterion.kind) {
    case "boolean": {
      if (typeof answer.value !== "boolean") return String(answer.value);
      return answer.value
        ? (criterion.labels?.true ?? "Yes")
        : (criterion.labels?.false ?? "No");
    }
    case "categorical": {
      const option = criterion.options.find(
        (candidate) => candidate.value === answer.value,
      );
      return option ? option.label : String(answer.value);
    }
    case "numeric": {
      const anchor = criterion.anchors?.find(
        (candidate) => candidate.value === answer.value,
      );
      return anchor
        ? `${String(answer.value)}: ${anchor.label}`
        : String(answer.value);
    }
  }
}

function formatPercent(fraction: number): string {
  return `${Number((fraction * 100).toFixed(1))}%`;
}

function pluralCriteria(count: number): string {
  return count === 1 ? "1 required criterion" : `${count} required criteria`;
}

/** The one line that says what the aggregate is, in words. */
function describeAggregate(
  score: RubricScore,
  completion: RubricScorerCompletion,
): string {
  if (score.status !== "scored") return "Aggregate: No result";

  const text =
    score.aggregate === null
      ? "Aggregate: No result"
      : `Aggregate ${formatPercent(score.aggregate)}`;
  if (!score.provisional) return text;

  const count =
    completion.status === "incomplete" ? completion.unscored.length : 0;

  return count > 0
    ? `${text} (provisional: ${pluralCriteria(count)} not scored)`
    : `${text} (provisional)`;
}

function issuesFor(
  completion: RubricScorerCompletion,
  criterionId: string,
): readonly AnswerIssue[] {
  return completion.status === "invalid-answers"
    ? completion.issues.filter((issue) => issue.criterionId === criterionId)
    : [];
}

function RubricIssues({
  issues,
  slot,
}: {
  issues: readonly RubricIssue[];
  slot: string;
}) {
  return (
    <div
      role="alert"
      data-slot={slot}
      className="space-y-1 rounded-lg border border-destructive p-3 text-sm text-destructive"
    >
      <p className="font-medium">This rubric cannot be used.</p>
      <ul className="list-disc space-y-1 pl-5">
        {issues.map((issue, index) => (
          <li key={index} className="[overflow-wrap:anywhere]">
            {issue.message}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Context({
  prompt,
  response,
}: {
  prompt?: string;
  response?: RubricResponse;
}) {
  return (
    <>
      {prompt && (
        <div
          data-slot="rubric-scorer-prompt"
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

      {response && (
        <div
          data-slot="rubric-scorer-response"
          className="min-w-0 rounded-lg border p-4"
        >
          <h3 className="mb-3 text-sm font-semibold [overflow-wrap:anywhere]">
            {response.label ?? "Response"}
          </h3>
          <div
            dir="auto"
            className="max-w-[75ch] whitespace-pre-wrap text-sm leading-relaxed [overflow-wrap:anywhere]"
          >
            {response.content.trim().length === 0 ? (
              <span className="italic text-muted-foreground">
                Empty response
              </span>
            ) : (
              response.content
            )}
          </div>
        </div>
      )}
    </>
  );
}

interface NumberAnswerProps {
  criterion: NumericCriterion;
  answer: CriterionAnswer;
  /** Ids of the messages about this answer, or undefined when it has none. */
  problemIds: string | undefined;
  /** The id this gives its own message. */
  messageId: string;
  /** Changes with the rubric or response, so unreadable text never outlives it. */
  generation: number;
  showValidation: boolean;
  onAnswer: (answer: CriterionAnswer) => void;
}

/**
 * A typed score. The browser reports text it can't read as a number, such as
 * "1e", as an empty value, so the answer alone can't say it is there. This
 * reads it from the input, and warns once the reviewer leaves the input,
 * presses Enter or is shown validation. Until then "-" is just the start of a
 * number. Remount it to drop the text.
 */
function NumberAnswer({
  criterion,
  answer,
  problemIds,
  messageId,
  generation,
  showValidation,
  onAnswer,
}: NumberAnswerProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [unreadable, setUnreadable] = useState(false);
  /** Whether the reviewer has finished with the text, for now. */
  const [settled, setSettled] = useState(false);
  const warned = unreadable && (settled || showValidation);

  // Leaving the input warns, but not in the middle of a press: the message
  // would move whatever is being pressed, and the click would be lost.
  useEffect(() => {
    const input = inputRef.current;
    if (!unreadable || warned || !input) return;
    const page = input.ownerDocument;
    let pressing = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const warnIfLeft = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (page.activeElement !== input) setSettled(true);
      });
    };
    const press = () => {
      pressing = true;
    };
    const release = () => {
      pressing = false;
      warnIfLeft();
    };
    const leave = () => {
      if (!pressing) warnIfLeft();
    };
    // As with Enter: a click that submits the form would lose the text unseen,
    // so the first one only warns.
    const click = (event: MouseEvent) => {
      const button =
        event.target instanceof Element ? event.target.closest("button") : null;
      if (button?.type !== "submit" || button.form !== input.form) return;
      event.preventDefault();
      setSettled(true);
    };

    input.addEventListener("blur", leave);
    page.addEventListener("pointerdown", press, true);
    page.addEventListener("pointerup", release, true);
    page.addEventListener("pointercancel", release, true);
    page.addEventListener("click", click, true);
    return () => {
      clearTimeout(timer);
      input.removeEventListener("blur", leave);
      page.removeEventListener("pointerdown", press, true);
      page.removeEventListener("pointerup", release, true);
      page.removeEventListener("pointercancel", release, true);
      page.removeEventListener("click", click, true);
    };
  }, [unreadable, warned]);

  // Emptied in place, not remounted, so the reviewer keeps their focus. The
  // value already reads as "", so a number goes first to make it change.
  useEffect(() => {
    const input = inputRef.current;
    if (!input?.validity.badInput) return;
    input.value = String(input.min);
    input.value = "";
    setUnreadable(false);
  }, [generation]);

  // The value can also change from outside, which replaces the text.
  useEffect(() => {
    setUnreadable(inputRef.current?.validity.badInput ?? false);
  }, [answer]);

  const describedBy = [warned ? messageId : null, problemIds]
    .filter(Boolean)
    .join(" ");

  return (
    <div>
      <label className="block text-sm">
        <span className="mb-1 block">
          Score from {criterion.min} to {criterion.max}
        </span>
        <input
          ref={inputRef}
          type="number"
          min={criterion.min}
          max={criterion.max}
          // "any": the scoring never checks step, so native validation
          // must not block a parent form over an off-step value.
          step="any"
          value={
            // A number, never a string: React compares a number input's
            // value loosely against a number, but strictly against a
            // string, which rewrites "1.0" to "1" and mangles "1.05".
            answer.status === "scored" && typeof answer.value === "number"
              ? answer.value
              : ""
          }
          aria-invalid={describedBy !== "" || undefined}
          aria-describedby={describedBy || undefined}
          // onChange doesn't fire while the reported value stays empty, as it
          // does when "e" is the first key. onInput does.
          onInput={(event) => {
            setUnreadable(event.currentTarget.validity.badInput);
            setSettled(false);
          }}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
            if (!event.currentTarget.validity.badInput) return;
            // Enter can submit whatever form this is in, which would lose the
            // text unseen. The first press only warns.
            if (!warned) event.preventDefault();
            setUnreadable(true);
            setSettled(true);
          }}
          onChange={(event) => {
            const typed = event.target.value;
            onAnswer(
              typed === "" || Number.isNaN(event.target.valueAsNumber)
                ? { status: "unscored" }
                : { status: "scored", value: event.target.valueAsNumber },
            );
          }}
          className={cn(
            "min-h-11 w-40 rounded-md border border-input bg-background px-3 py-2 text-sm",
            focusRing,
          )}
        />
      </label>
      {warned && (
        <p
          id={messageId}
          data-slot="rubric-scorer-unreadable"
          className="mt-1 text-sm text-destructive"
        >
          Enter a number.
        </p>
      )}
    </div>
  );
}

interface CriterionFieldsProps {
  criterion: RubricCriterion;
  current: CriterionValue;
  issues: readonly AnswerIssue[];
  missingRequired: boolean;
  disabled: boolean;
  groupId: string;
  generation: number;
  showValidation: boolean;
  onChange: (next: CriterionValue) => void;
}

function CriterionFields({
  criterion,
  current,
  issues,
  missingRequired,
  disabled,
  groupId,
  generation,
  showValidation,
  onChange,
}: CriterionFieldsProps) {
  // Counts the times the number input was emptied. As part of its key, it
  // drops text that never reached the answer.
  const [resets, setResets] = useState(0);
  const required = criterion.required ?? true;
  const choices = choicesOf(criterion);
  const { answer } = current;
  const descriptionId = `${groupId}-description`;
  const rationaleId = `${groupId}-rationale`;
  const labelId = `${groupId}-label`;
  const requiredId = `${groupId}-required`;
  const issueId = (index: number) => `${groupId}-issue-${index}`;

  // The messages describe the control that carries aria-invalid: the radio
  // group or the number input. ARIA 1.2 doesn't allow aria-invalid on a plain
  // group (the fieldset) or on a single radio.
  const problemIds =
    [
      ...(missingRequired ? [requiredId] : []),
      ...issues.map((_, index) => issueId(index)),
    ].join(" ") || undefined;

  function setAnswer(next: CriterionAnswer) {
    onChange({ answer: next, rationale: current.rationale });
  }

  /** Sets an answer that isn't typed, dropping whatever was typed. */
  function replaceTyped(next: CriterionAnswer) {
    setResets((count) => count + 1);
    setAnswer(next);
  }

  const isScored = (candidate: number | boolean | string) =>
    answer.status === "scored" && answer.value === candidate;

  const notApplicable = criterion.allowNotApplicable && (
    <label
      data-slot="rubric-scorer-option"
      data-selected={answer.status === "not-applicable" ? "" : undefined}
      className={cn(
        "flex min-h-11 cursor-pointer items-center gap-3 rounded-md py-2 text-sm",
        "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-card",
        "has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50",
        answer.status === "not-applicable"
          ? "border-2 border-primary bg-accent px-[11px] text-accent-foreground"
          : "border border-input px-3 hover:bg-accent/50",
      )}
    >
      <input
        type="radio"
        name={`${groupId}-answer`}
        checked={answer.status === "not-applicable"}
        aria-labelledby={`${groupId}-na-label`}
        onChange={() => replaceTyped({ status: "not-applicable" })}
        className="size-4 shrink-0 accent-primary"
      />
      <span>
        <span id={`${groupId}-na-label`}>Not applicable</span>
        {answer.status === "not-applicable" && (
          <span aria-hidden="true" className="ml-2 text-xs font-medium">
            Selected
          </span>
        )}
      </span>
    </label>
  );

  return (
    <fieldset
      data-slot="rubric-scorer-criterion"
      data-criterion={criterion.id}
      disabled={disabled}
      aria-describedby={criterion.description ? descriptionId : undefined}
      className="min-w-0 space-y-3 rounded-lg border p-4"
    >
      <legend className="max-w-full min-w-0 px-1 text-sm font-medium [overflow-wrap:anywhere]">
        <span id={labelId}>{criterion.label}</span>{" "}
        <span className="font-normal text-muted-foreground">
          ({required ? "required" : "optional"})
        </span>
        {isUnmapped(criterion) && (
          <>
            {" "}
            <span className="font-normal text-muted-foreground">
              · {NOT_PART_OF_AGGREGATE}
            </span>
          </>
        )}
      </legend>

      {criterion.description && (
        <p
          id={descriptionId}
          className="text-sm text-muted-foreground [overflow-wrap:anywhere]"
        >
          {criterion.description}
        </p>
      )}

      {choices.length > 0 && (
        <div
          role="radiogroup"
          aria-labelledby={labelId}
          aria-invalid={problemIds !== undefined || undefined}
          aria-describedby={problemIds}
          className="space-y-3"
        >
          <div className="grid grid-cols-1 gap-2 @min-[32rem]:grid-cols-2">
            {choices.map((choice, index) => {
              const selected = isScored(choice.answerValue);
              const choiceDescriptionId = `${groupId}-choice-${index}-description`;
              const choiceLabelId = `${groupId}-choice-${index}-label`;

              return (
                <label
                  key={index}
                  data-slot="rubric-scorer-option"
                  data-selected={selected ? "" : undefined}
                  className={cn(
                    "flex min-h-11 cursor-pointer items-start gap-3 rounded-md py-2 text-sm",
                    "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-card",
                    "has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50",
                    selected
                      ? "border-2 border-primary bg-accent px-[11px] text-accent-foreground"
                      : "border border-input px-3 hover:bg-accent/50",
                  )}
                >
                  <input
                    type="radio"
                    name={`${groupId}-answer`}
                    checked={selected}
                    aria-labelledby={choiceLabelId}
                    aria-describedby={
                      choice.description ? choiceDescriptionId : undefined
                    }
                    onChange={() =>
                      setAnswer({ status: "scored", value: choice.answerValue })
                    }
                    className="mt-0.5 size-4 shrink-0 accent-primary"
                  />
                  <span className="min-w-0">
                    <span className="block [overflow-wrap:anywhere]">
                      <span id={choiceLabelId}>{choice.label}</span>
                      {selected && (
                        // Visible only: the radio's checked state already says it.
                        <span
                          aria-hidden="true"
                          className="ml-2 text-xs font-medium"
                        >
                          Selected
                        </span>
                      )}
                    </span>
                    {choice.description && (
                      <span
                        id={choiceDescriptionId}
                        className={cn(
                          "block text-xs [overflow-wrap:anywhere]",
                          // Muted text on the selected background fails contrast in dark mode.
                          selected
                            ? "text-accent-foreground"
                            : "text-muted-foreground",
                        )}
                      >
                        {choice.description}
                      </span>
                    )}
                  </span>
                </label>
              );
            })}
          </div>
          {notApplicable}
        </div>
      )}

      {criterion.kind === "numeric" && choices.length === 0 && (
        <div className="space-y-2">
          {criterion.anchors && criterion.anchors.length > 0 && (
            <ul className="space-y-1 text-xs text-muted-foreground">
              {criterion.anchors.map((anchor) => (
                <li key={anchor.value} className="[overflow-wrap:anywhere]">
                  <span className="font-medium">
                    {anchor.value}: {anchor.label}
                  </span>
                  {anchor.description && ` — ${anchor.description}`}
                </li>
              ))}
            </ul>
          )}

          <NumberAnswer
            key={resets}
            criterion={criterion}
            answer={answer}
            problemIds={problemIds}
            messageId={`${groupId}-unreadable`}
            generation={generation}
            showValidation={showValidation}
            onAnswer={setAnswer}
          />
        </div>
      )}

      {choices.length === 0 && notApplicable}

      {!required && (
        <button
          type="button"
          data-slot="rubric-scorer-clear"
          onClick={() => replaceTyped({ status: "unscored" })}
          className={cn(
            "min-h-11 rounded-md border border-input px-3 py-2 text-sm hover:bg-accent/50",
            focusRing,
          )}
        >
          Clear answer{" "}
          <span className="sr-only">for {criterion.label}</span>
        </button>
      )}

      {missingRequired && (
        <p
          id={requiredId}
          data-slot="rubric-scorer-required-note"
          className="text-sm text-destructive"
        >
          Required, not scored
        </p>
      )}

      {issues.map((issue, index) => (
        <p
          key={index}
          id={issueId(index)}
          role="alert"
          data-slot="rubric-scorer-issue"
          className="text-sm text-destructive [overflow-wrap:anywhere]"
        >
          {issue.message}
        </p>
      ))}

      <div className="space-y-1">
        <label
          htmlFor={rationaleId}
          className="block text-sm font-medium [overflow-wrap:anywhere]"
        >
          Rationale for {criterion.label}{" "}
          <span className="font-normal text-muted-foreground">(optional)</span>
        </label>
        <textarea
          id={rationaleId}
          data-slot="rubric-scorer-rationale"
          value={current.rationale}
          disabled={disabled}
          onChange={(event) =>
            onChange({ answer: current.answer, rationale: event.target.value })
          }
          rows={2}
          className={cn(
            "min-h-11 w-full resize-y rounded-md border border-input bg-background p-3 text-sm disabled:cursor-not-allowed disabled:opacity-50",
            focusRing,
          )}
        />
      </div>
    </fieldset>
  );
}

/** Submit state, tagged with the rubric and response it belongs to. */
interface Submission {
  generation: number;
  status: "pending" | "error" | "done";
  /** The value that was submitted; "done" shows only while it is still current. */
  value: RubricScorerValue;
}

export function RubricScorer(props: RubricScorerProps): React.JSX.Element {
  const {
    rubric,
    value,
    onValueChange,
    prompt,
    response,
    disabled = false,
    className,
  } = props;

  const isForm = props.mode !== "embedded";
  const externalSubmitting =
    props.mode === "embedded" ? false : (props.submitting ?? false);
  const showValidation =
    props.mode === "embedded" ? (props.showValidation ?? false) : false;

  const id = useId();
  const headingId = `${id}-heading`;
  const statusId = `${id}-status`;
  const submitRef = useRef<HTMLButtonElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Each new rubric or response id starts a new generation, so pending and
  // error state from an earlier item never shows on the current one.
  const itemKey = JSON.stringify([rubric.id, response?.id ?? null]);
  const [item, setItem] = useState({ key: itemKey, generation: 0 });

  if (item.key !== itemKey) {
    setItem({ key: itemKey, generation: item.generation + 1 });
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

  const score = scoreRubric(rubric, value);
  const completion = completionFromScore(rubric, score);
  const canSubmit = !isDisabled && completion.status === "complete";

  // The element that had focus when the last submit started, until its focus
  // has been dealt with.
  const submitFocus = useRef<Element | null>(null);

  // Once a submit is over, or its response is gone, put focus back only if the
  // submit took it away: disabling the focused control drops focus to the
  // body, or in some browsers leaves it on the disabled or removed element.
  // Focus the reviewer moved anywhere else, inside the component or not, stays
  // put. While the controls are still disabled (an external `submitting` or
  // `disabled`), this waits until they are enabled again, and then acts once.
  // Submit is off when the answers were cleared for what comes next, so the
  // heading takes focus then.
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
    if (!lost) return;

    const button = submitRef.current;
    // The reviewer may have scrolled on to something else meanwhile.
    (button && !button.disabled ? button : headingRef.current)?.focus({
      preventScroll: true,
    });
  }, [submission, generation, isDisabled]);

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

    if (
      props.mode === "embedded" ||
      !canSubmit ||
      submissionLock.current === generation
    ) {
      return;
    }

    const decision = getRubricScorerDecision(rubric, value, {
      responseId: response?.id,
    });
    if (decision === null) return;

    const submitted = generation;
    submissionLock.current = submitted;
    submitFocus.current = event.currentTarget.ownerDocument.activeElement;
    setSubmission({
      generation: submitted,
      status: "pending",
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

  function handleKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    // Focus stays on, or comes back to, the submit button, so a held Enter
    // would submit again and again. One press counts once. In the text area a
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
      canSubmit
    ) {
      event.preventDefault();
      event.currentTarget.requestSubmit();
    }
  }

  const missing = new Set(
    completion.status === "incomplete" ? completion.unscored : [],
  );

  const heading = (
    <div className="space-y-2">
      <h2
        ref={headingRef}
        id={headingId}
        // Takes focus after a submit, when submit itself can't.
        tabIndex={isForm ? -1 : undefined}
        className={cn("rounded-sm text-lg font-semibold [overflow-wrap:anywhere]", focusRing)}
      >
        {rubric.label ?? "Score against the rubric"}
      </h2>
      <p className="text-sm text-muted-foreground">
        Answer each criterion. Optional criteria can be cleared.
      </p>
    </div>
  );

  const shell = (children: ReactNode) => (
    <div
      data-slot="rubric-scorer"
      data-state={isSubmitting ? "pending" : undefined}
      className={cn(
        "@container rounded-xl border bg-card text-card-foreground",
        className,
      )}
    >
      {children}
    </div>
  );

  if (completion.status === "invalid-rubric") {
    return shell(
      <div className="space-y-4 p-4 @min-[32rem]:p-6">
        {heading}
        <RubricIssues issues={completion.issues} slot="rubric-scorer-invalid" />
      </div>,
    );
  }

  const knownIds = new Set(rubric.criteria.map((criterion) => criterion.id));
  const strayIssues =
    completion.status === "invalid-answers"
      ? completion.issues.filter((issue) => !knownIds.has(issue.criterionId))
      : [];

  const statusText =
    completion.status === "incomplete"
      ? `${pluralCriteria(completion.unscored.length)} not scored`
      : completion.status === "invalid-answers"
        ? completion.issues.map((issue) => issue.message).join(" ")
        : "All required criteria scored";

  const body = (
    <>
      {heading}

      <Context prompt={prompt} response={response} />

      {strayIssues.length > 0 && (
        <div
          role="alert"
          data-slot="rubric-scorer-unknown-answers"
          className="space-y-1 rounded-lg border border-destructive p-3 text-sm text-destructive"
        >
          <p className="font-medium">
            The value has answers for criteria this rubric does not have.
            Remove them from the value to continue.
          </p>
          <ul className="list-disc space-y-1 pl-5">
            {strayIssues.map((issue) => (
              <li key={issue.criterionId} className="[overflow-wrap:anywhere]">
                {issue.message}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="space-y-4">
        {rubric.criteria.map((criterion, index) => (
          <CriterionFields
            key={criterion.id}
            criterion={criterion}
            current={valueOf(value, criterion.id)}
            issues={issuesFor(completion, criterion.id)}
            missingRequired={showValidation && missing.has(criterion.id)}
            disabled={isDisabled}
            // Criterion ids can contain spaces, which would split an
            // aria-labelledby reference, so DOM ids use the index.
            groupId={`${id}-criterion-${index}`}
            generation={generation}
            showValidation={showValidation}
            onChange={(next) => {
              clearError();
              onValueChange({ ...value, [criterion.id]: next });
            }}
          />
        ))}
      </div>

      <p data-slot="rubric-scorer-aggregate" className="text-sm font-medium">
        {describeAggregate(score, completion)}
      </p>
    </>
  );

  if (!isForm) {
    return shell(
      <div
        role="group"
        aria-labelledby={headingId}
        className="space-y-5 p-4 @min-[32rem]:p-6"
      >
        {body}
      </div>,
    );
  }

  return shell(
    <>
      <form
        aria-labelledby={headingId}
        aria-busy={isSubmitting}
        onSubmit={handleSubmit}
        onKeyDown={handleKeyDown}
        className="space-y-5 p-4 @min-[32rem]:p-6"
      >
        {body}

        {current?.status === "error" && !isSubmitting && (
          <p
            role="alert"
            data-slot="rubric-scorer-error"
            className="text-sm text-destructive"
          >
            Could not submit. Try again.
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <p
              id={statusId}
              data-slot="rubric-scorer-status"
              className="text-sm [overflow-wrap:anywhere]"
            >
              {statusText}
            </p>
            <p className="text-xs text-muted-foreground">
              Ctrl / Cmd + Enter to submit
            </p>
          </div>

          <button
            ref={submitRef}
            type="submit"
            data-slot="rubric-scorer-submit"
            disabled={!canSubmit}
            aria-describedby={statusId}
            className={cn(
              "min-h-11 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50",
              focusRing,
            )}
          >
            {isSubmitting ? "Submitting..." : "Submit scores"}
          </button>
        </div>
      </form>

      {/* Outside the form: aria-busy can silence live regions inside it. */}
      <p
        role="status"
        data-slot="rubric-scorer-outcome"
        className="px-4 pb-4 text-sm @min-[32rem]:px-6 @min-[32rem]:pb-6 empty:sr-only"
      >
        {isSubmitting
          ? "Submitting scores."
          : didSubmit
            ? "Scores submitted."
            : null}
      </p>
    </>,
  );
}

export function RubricScorerResult({
  rubric,
  value,
  prompt,
  response,
  className,
}: RubricScorerResultProps): React.JSX.Element {
  const id = useId();
  const headingId = `${id}-heading`;
  const score = scoreRubric(rubric, value);
  const completion = completionFromScore(rubric, score);

  const shell = (children: ReactNode) => (
    <div
      data-slot="rubric-scorer-result"
      className={cn(
        "@container rounded-xl border bg-card text-card-foreground",
        className,
      )}
    >
      <section
        aria-labelledby={headingId}
        className="space-y-5 p-4 @min-[32rem]:p-6"
      >
        <h2 id={headingId} className="text-lg font-semibold [overflow-wrap:anywhere]">
          {rubric.label ?? "Rubric result"}
        </h2>
        {children}
      </section>
    </div>
  );

  if (score.status === "invalid-rubric") {
    return shell(
      <RubricIssues issues={score.issues} slot="rubric-scorer-invalid" />,
    );
  }

  const normalizedById = new Map(
    score.status === "scored"
      ? score.criteria.map((entry) => [entry.criterionId, entry.normalized])
      : [],
  );

  return shell(
    <>
      <Context prompt={prompt} response={response} />

      <dl className="space-y-4">
        {rubric.criteria.map((criterion) => {
          const current = valueOf(value, criterion.id);
          const normalized = normalizedById.get(criterion.id) ?? null;
          const issues = issuesFor(completion, criterion.id);

          return (
            <div
              key={criterion.id}
              data-slot="rubric-scorer-result-criterion"
              className="min-w-0 space-y-1 rounded-lg border p-4"
            >
              <dt className="text-sm font-medium [overflow-wrap:anywhere]">{criterion.label}</dt>
              <dd className="text-sm [overflow-wrap:anywhere]">
                Answer: {describeAnswer(criterion, current.answer)}
              </dd>
              <dd className="text-sm">
                {isUnmapped(criterion)
                  ? NOT_PART_OF_AGGREGATE
                  : normalized === null
                    ? "Score: No result"
                    : `Score: ${formatPercent(normalized)}`}
              </dd>
              {current.rationale.trim() && (
                <dd
                  dir="auto"
                  className="whitespace-pre-wrap text-sm text-muted-foreground [overflow-wrap:anywhere]"
                >
                  Rationale: {current.rationale}
                </dd>
              )}
              {issues.map((issue, index) => (
                <dd key={index} className="text-sm text-destructive [overflow-wrap:anywhere]">
                  {issue.message}
                </dd>
              ))}
            </div>
          );
        })}
      </dl>

      <p data-slot="rubric-scorer-aggregate" className="text-sm font-medium">
        {describeAggregate(score, completion)}
      </p>
    </>,
  );
}
