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
  getRubricScorerCompletion,
  getRubricScorerDecision,
  scoreRubric,
  type AnswerIssue,
  type CriterionAnswer,
  type CriterionValue,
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
  RubricIssue,
  AnswerIssue,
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
  return value[criterionId] ?? UNSCORED;
}

function stepCount(criterion: RubricCriterion): number | null {
  if (criterion.kind !== "numeric") return null;
  const step = criterion.step ?? 1;
  const span = (criterion.max - criterion.min) / step;
  return Number.isFinite(span) ? Math.floor(span + 1e-9) + 1 : null;
}

function usesNumberInput(criterion: RubricCriterion): boolean {
  const steps = stepCount(criterion);
  return (
    criterion.kind === "numeric" &&
    (steps === null || steps > NUMERIC_RADIO_LIMIT)
  );
}

function decimalsOf(n: number): number {
  const text = String(n);
  const dot = text.indexOf(".");
  return dot === -1 ? 0 : text.length - dot - 1;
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
      if (usesNumberInput(criterion)) return [];
      const step = criterion.step ?? 1;
      const steps = stepCount(criterion) ?? 0;
      const decimals = Math.max(decimalsOf(step), decimalsOf(criterion.min));

      return Array.from({ length: steps }, (_, index) => {
        const n = Number((criterion.min + index * step).toFixed(decimals));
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
      return criterion.scores === undefined;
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
          <li key={index}>{issue.message}</li>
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
          <h3 className="mb-3 text-sm font-semibold">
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

interface CriterionFieldsProps {
  criterion: RubricCriterion;
  current: CriterionValue;
  issues: readonly AnswerIssue[];
  missingRequired: boolean;
  disabled: boolean;
  groupId: string;
  onChange: (next: CriterionValue) => void;
}

function CriterionFields({
  criterion,
  current,
  issues,
  missingRequired,
  disabled,
  groupId,
  onChange,
}: CriterionFieldsProps) {
  const required = criterion.required ?? true;
  const choices = choicesOf(criterion);
  const { answer } = current;
  const descriptionId = `${groupId}-description`;
  const rationaleId = `${groupId}-rationale`;

  function setAnswer(next: CriterionAnswer) {
    onChange({ answer: next, rationale: current.rationale });
  }

  const isScored = (candidate: number | boolean | string) =>
    answer.status === "scored" && answer.value === candidate;

  return (
    <fieldset
      data-slot="rubric-scorer-criterion"
      data-criterion={criterion.id}
      disabled={disabled}
      aria-describedby={criterion.description ? descriptionId : undefined}
      className="min-w-0 space-y-3 rounded-lg border p-4"
    >
      <legend className="px-1 text-sm font-medium">
        {criterion.label}{" "}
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
                    : "border px-3 hover:bg-accent/50",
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

          <label className="block text-sm">
            <span className="mb-1 block">
              Score from {criterion.min} to {criterion.max}
            </span>
            <input
              type="number"
              min={criterion.min}
              max={criterion.max}
              step={criterion.step ?? 1}
              value={
                answer.status === "scored" && typeof answer.value === "number"
                  ? String(answer.value)
                  : ""
              }
              onChange={(event) => {
                const typed = event.target.value;
                setAnswer(
                  typed === "" || Number.isNaN(event.target.valueAsNumber)
                    ? { status: "unscored" }
                    : { status: "scored", value: event.target.valueAsNumber },
                );
              }}
              className={cn(
                "min-h-11 w-40 rounded-md border bg-background px-3 py-2 text-sm",
                focusRing,
              )}
            />
          </label>
        </div>
      )}

      {criterion.allowNotApplicable && (
        <label
          data-slot="rubric-scorer-option"
          data-selected={answer.status === "not-applicable" ? "" : undefined}
          className={cn(
            "flex min-h-11 cursor-pointer items-center gap-3 rounded-md py-2 text-sm",
            "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-card",
            "has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50",
            answer.status === "not-applicable"
              ? "border-2 border-primary bg-accent px-[11px] text-accent-foreground"
              : "border px-3 hover:bg-accent/50",
          )}
        >
          <input
            type="radio"
            name={`${groupId}-answer`}
            checked={answer.status === "not-applicable"}
            aria-labelledby={`${groupId}-na-label`}
            onChange={() => setAnswer({ status: "not-applicable" })}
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
      )}

      {!required && (
        <button
          type="button"
          data-slot="rubric-scorer-clear"
          onClick={() => setAnswer({ status: "unscored" })}
          className={cn(
            "min-h-11 rounded-md border px-3 py-2 text-sm hover:bg-accent/50",
            focusRing,
          )}
        >
          Clear answer
        </button>
      )}

      {missingRequired && (
        <p
          data-slot="rubric-scorer-required-note"
          className="text-sm text-destructive"
        >
          Required, not scored
        </p>
      )}

      {issues.map((issue, index) => (
        <p
          key={index}
          role="alert"
          data-slot="rubric-scorer-issue"
          className="text-sm text-destructive"
        >
          {issue.message}
        </p>
      ))}

      <div className="space-y-1">
        <label htmlFor={rationaleId} className="block text-sm font-medium">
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
            "w-full resize-y rounded-md border bg-background p-3 text-sm disabled:cursor-not-allowed disabled:opacity-50",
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
  /** The element that had focus when the submission started. */
  focus: Element | null;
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

  const isSubmitting = current?.status === "pending" || externalSubmitting;
  const didSubmit = current?.status === "done" && current.value === value;
  const isDisabled = disabled || isSubmitting;

  const completion = getRubricScorerCompletion(rubric, value);
  const score = scoreRubric(rubric, value);
  const canSubmit = !isDisabled && completion.status === "complete";

  useEffect(() => {
    if (current?.status !== "error") return;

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
  }, [current]);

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

  function handleKeyDown(event: KeyboardEvent<HTMLFormElement>) {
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
      <h2 id={headingId} className="text-lg font-semibold">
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

      <div className="space-y-4">
        {rubric.criteria.map((criterion) => (
          <CriterionFields
            key={criterion.id}
            criterion={criterion}
            current={valueOf(value, criterion.id)}
            issues={issuesFor(completion, criterion.id)}
            missingRequired={showValidation && missing.has(criterion.id)}
            disabled={isDisabled}
            groupId={`${id}-${criterion.id}`}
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

        {current?.status === "error" && (
          <p
            role="alert"
            data-slot="rubric-scorer-error"
            className="text-sm text-destructive"
          >
            Could not submit. Try again.
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <p
              id={statusId}
              data-slot="rubric-scorer-status"
              className="text-sm"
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
  const completion = getRubricScorerCompletion(rubric, value);
  const score = scoreRubric(rubric, value);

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
        <h2 id={headingId} className="text-lg font-semibold">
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
              <dt className="text-sm font-medium">{criterion.label}</dt>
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
                <dd key={index} className="text-sm text-destructive">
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
