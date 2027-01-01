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
  useReducer,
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

// Declared here so this file typechecks without Node's or Next.js's types. It
// stays a plain declaration so bundlers can still replace the literal text
// `process.env.NODE_ENV`.
declare const process: { env: { NODE_ENV?: string | undefined } };

export type Preference = "a" | "b" | "tie" | "neither";

export interface CompareResponse {
  id: string;
  content: string;
  label?: string | undefined;
}

/**
 * One question asked about the pair, such as accuracy or tone. It is answered
 * with the same four choices as the overall preference.
 */
export interface PairwiseCriterion {
  /** Stable identifier, unique within the list. Returned as `criterionId`. */
  id: string;
  label: string;
  description?: string | undefined;
  /** Whether a choice is needed before the evaluation is complete. Defaults to true. */
  required?: boolean | undefined;
}

/**
 * Criterion choices keyed by criterion id. A missing key means no choice,
 * the same as null.
 */
export type PairwiseCriteriaValues = Readonly<
  Record<string, Preference | null>
>;

export interface PairwiseCriterionDecision {
  criterionId: string;
  preference: Preference | null;
}

export interface PairwiseDecision {
  responseAId: string;
  responseBId: string;
  /** The overall preference. */
  preference: Preference;
  /** Trimmed. Left out when empty. */
  rationale?: string;
  /**
   * One entry per criterion, in criteria order, with null for an optional
   * criterion left unanswered. Present only when criteria were given.
   */
  criteria?: readonly PairwiseCriterionDecision[];
}

/**
 * Props shared by both modes. The criteria props are not here: they come
 * from PairwiseCompareCriteriaProps, which keeps them together.
 */
export interface PairwiseCompareBaseProps {
  /**
   * Heading text, which also names the form or section. Defaults to
   * "Compare responses". When set, it is added to the names of the
   * response panels too, so give each comparison on a page its own title.
   */
  title?: string | undefined;
  prompt?: string | undefined;

  responseA: CompareResponse;
  responseB: CompareResponse;

  /** The overall preference. */
  value: Preference | null;
  onValueChange: (value: Preference | null) => void;

  rationale: string;
  onRationaleChange: (value: string) => void;

  blind?: boolean | undefined;
  showDiff?: boolean | undefined;
  requireRationale?: boolean | undefined;

  layout?: "side-by-side" | "stacked" | "auto" | undefined;

  disabled?: boolean | undefined;
  className?: string | undefined;
}

/** No criteria: only the overall preference is asked. */
export interface PairwiseCompareWithoutCriteriaProps {
  criteria?: undefined;
  criteriaValues?: undefined;
  onCriteriaValuesChange?: undefined;
}

/** Criteria, with the answers and change handler they need. */
export interface PairwiseCompareWithCriteriaProps {
  /**
   * Extra questions about the pair, each rendered as its own radio group.
   * Ids must be unique and not blank; otherwise the questions are replaced
   * by a configuration error and the evaluation can never be complete.
   */
  criteria: readonly PairwiseCriterion[];
  /** A missing key means no choice. */
  criteriaValues: PairwiseCriteriaValues;
  /**
   * Called with a new object holding every key of criteriaValues plus the
   * changed one, which is null when an optional criterion is cleared.
   * criteriaValues is never mutated.
   */
  onCriteriaValuesChange: (
    next: Record<string, Preference | null>
  ) => void;
}

/**
 * Either no criteria props at all, or criteria together with criteriaValues
 * and onCriteriaValuesChange, so criteria that could never be answered do
 * not compile.
 */
export type PairwiseCompareCriteriaProps =
  | PairwiseCompareWithoutCriteriaProps
  | PairwiseCompareWithCriteriaProps;

/**
 * Form mode, the default: the component renders its own form and submit
 * button and calls onSubmit with the decision.
 */
export interface PairwiseCompareFormModeProps
  extends PairwiseCompareBaseProps {
  mode?: "form" | undefined;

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
  onError?: ((error: unknown) => void) | undefined;

  /**
   * Shows the pending state from outside. While it is true the controls are
   * disabled, and a submission error stays hidden until it clears.
   */
  submitting?: boolean | undefined;

  showValidation?: undefined;
}

/**
 * Embedded mode: no form and no submit button, for listing many pairs under
 * one submit button of your own. Build each decision with
 * getPairwiseDecision and check completeness with getPairwiseCompletion.
 */
export interface PairwiseCompareEmbeddedModeProps
  extends PairwiseCompareBaseProps {
  mode: "embedded";

  /**
   * Marks each unanswered required question as invalid, with a visible
   * message. Set it after a submit attempt finds the pair incomplete.
   */
  showValidation?: boolean | undefined;

  onSubmit?: undefined;
  onError?: undefined;
  submitting?: undefined;
}

/** Props of form mode, the default. */
export type PairwiseCompareProps = PairwiseCompareFormModeProps &
  PairwiseCompareCriteriaProps;

/** Props of embedded mode. */
export type PairwiseCompareEmbeddedProps = PairwiseCompareEmbeddedModeProps &
  PairwiseCompareCriteriaProps;

/** A part of an evaluation that still needs an answer. */
export type PairwiseMissingField =
  | "overall"
  | "rationale"
  | `criterion:${string}`;

/**
 * A problem with the criteria themselves, which no answer can fix. Each
 * criterion's answer is stored under its id, so ids must be unique strings
 * with at least one non-space character.
 */
export type PairwiseConfigError =
  /** Two or more criteria share this id, so they would share one answer. */
  | { type: "duplicate-criterion-id"; criterionId: string }
  /**
   * The criterion at this index has an empty, blank or non-string id, or is
   * itself missing.
   */
  | { type: "invalid-criterion-id"; index: number }
  /** The criteria are not a list, for example null from untyped data. */
  | { type: "invalid-criteria" };

export interface PairwiseCompletionInput {
  value: Preference | null;
  rationale?: string | undefined;
  requireRationale?: boolean | undefined;
  criteria?: readonly PairwiseCriterion[] | undefined;
  criteriaValues?: PairwiseCriteriaValues | undefined;
}

export interface PairwiseCompletion {
  /** True only when nothing is missing and the criteria are valid. */
  complete: boolean;
  /**
   * In the order the questions appear: criteria, overall, rationale. Each
   * criterion id appears at most once; a criterion with an invalid id is
   * reported in errors instead.
   */
  missing: readonly PairwiseMissingField[];
  /**
   * Configuration problems, in criteria order. While any is present the
   * evaluation is never complete and getPairwiseDecision returns null.
   */
  errors: readonly PairwiseConfigError[];
}

export interface PairwiseDecisionInput extends PairwiseCompletionInput {
  responseA: Pick<CompareResponse, "id">;
  responseB: Pick<CompareResponse, "id">;
}

const preferenceValues: readonly Preference[] = [
  "a",
  "b",
  "tie",
  "neither",
];

function isPreference(value: unknown): value is Preference {
  return preferenceValues.some((preference) => preference === value);
}

/**
 * The choice stored for a criterion. Only own keys count, so ids such as
 * "constructor" never read inherited values, and anything that is not a
 * preference reads as no choice.
 */
function criterionValue(
  values: PairwiseCriteriaValues | undefined,
  criterionId: string
): Preference | null {
  if (
    !values ||
    !Object.prototype.hasOwnProperty.call(values, criterionId)
  ) {
    return null;
  }

  const value = values[criterionId];
  return isPreference(value) ? value : null;
}

function isRequired(criterion: PairwiseCriterion) {
  return criterion.required !== false;
}

/** A string with at least one non-space character. */
function isValidCriterionId(id: unknown): id is string {
  return typeof id === "string" && id.trim().length > 0;
}

/**
 * Criteria that are not a list, or invalid and repeated criterion ids, in
 * criteria order.
 */
function findConfigErrors(
  criteria: readonly PairwiseCriterion[]
): PairwiseConfigError[] {
  if (!Array.isArray(criteria)) return [{ type: "invalid-criteria" }];

  // Untyped data can hold a missing criterion. Array.from also visits the
  // gaps in a sparse list, which forEach would skip.
  const ids: readonly unknown[] = Array.from(
    criteria,
    (criterion: PairwiseCriterion | null | undefined) => criterion?.id
  );
  const counts = new Map<string, number>();

  for (const id of ids) {
    if (isValidCriterionId(id)) counts.set(id, (counts.get(id) ?? 0) + 1);
  }

  const errors: PairwiseConfigError[] = [];
  const reported = new Set<string>();

  ids.forEach((id, index) => {
    if (!isValidCriterionId(id)) {
      errors.push({ type: "invalid-criterion-id", index });
    } else if ((counts.get(id) ?? 0) > 1 && !reported.has(id)) {
      reported.add(id);
      errors.push({ type: "duplicate-criterion-id", criterionId: id });
    }
  });

  return errors;
}

/**
 * Which required answers are still missing, and whether the criteria are
 * valid. Deterministic and free of side effects, so a parent can validate a
 * whole list of pairs with it; the component uses it to decide when
 * submission is allowed.
 */
export function getPairwiseCompletion({
  value,
  rationale = "",
  requireRationale = false,
  criteria = [],
  criteriaValues,
}: PairwiseCompletionInput): PairwiseCompletion {
  const errors = findConfigErrors(criteria);
  const missing: PairwiseMissingField[] = [];
  const listed = new Set<string>();

  for (const criterion of Array.isArray(criteria) ? criteria : []) {
    const id: unknown = criterion?.id;

    if (
      isValidCriterionId(id) &&
      !listed.has(id) &&
      isRequired(criterion) &&
      criterionValue(criteriaValues, id) === null
    ) {
      listed.add(id);
      missing.push(`criterion:${id}`);
    }
  }

  // The same guard as for criteria, so a value that is not a preference,
  // from untyped code, never counts as an answer.
  if (!isPreference(value)) missing.push("overall");

  if (requireRationale && rationale.trim().length === 0) {
    missing.push("rationale");
  }

  return {
    complete: missing.length === 0 && errors.length === 0,
    missing,
    errors,
  };
}

/**
 * The decision the component would submit, or null while the evaluation is
 * incomplete or its criteria are invalid. The rationale is trimmed and left
 * out when empty; criteria follow the given order and appear only when
 * criteria were given.
 */
export function getPairwiseDecision(
  input: PairwiseDecisionInput
): PairwiseDecision | null {
  const { value, rationale = "", criteria, criteriaValues } = input;

  if (!isPreference(value) || !getPairwiseCompletion(input).complete) {
    return null;
  }

  const trimmedRationale = rationale.trim();

  return {
    responseAId: input.responseA.id,
    responseBId: input.responseB.id,
    preference: value,
    ...(trimmedRationale && { rationale: trimmedRationale }),
    ...(criteria && {
      criteria: criteria.map((criterion) => ({
        criterionId: criterion.id,
        preference: criterionValue(criteriaValues, criterion.id),
      })),
    }),
  };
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

/** One sentence per configuration error, in criteria order, then the rule. */
function describeConfigErrors(
  errors: readonly PairwiseConfigError[]
): string {
  const sentences = errors
    .map((error) => {
      switch (error.type) {
        case "duplicate-criterion-id":
          return `Criterion id "${error.criterionId}" is used more than once.`;
        case "invalid-criterion-id":
          return `Criterion ${error.index + 1} has no valid id.`;
        case "invalid-criteria":
          return "The criteria are not a list.";
      }
    })
    .join(" ");
  return errors.some((error) => error.type !== "invalid-criteria")
    ? `${sentences} Each criterion needs a unique, non-blank id.`
    : sentences;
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
}

const validationClass = "text-sm font-medium text-destructive";

export function PairwiseCompare(
  props: PairwiseCompareProps | PairwiseCompareEmbeddedProps
) {
  const {
    title,
    prompt,
    responseA,
    responseB,
    value,
    onValueChange,
    rationale,
    onRationaleChange,
    criteria,
    criteriaValues,
    onCriteriaValuesChange,
    blind = false,
    showDiff = false,
    requireRationale = false,
    layout = "auto",
    disabled = false,
    className,
  } = props;

  // Each mode reads only its own props, so values that untyped code passes
  // to the other mode have no effect.
  const embedded = props.mode === "embedded";
  const onSubmit = props.mode === "embedded" ? undefined : props.onSubmit;
  const onError = props.mode === "embedded" ? undefined : props.onError;
  const submitting =
    props.mode === "embedded" ? false : (props.submitting ?? false);
  const showValidation =
    props.mode === "embedded" ? (props.showValidation ?? false) : false;

  const generatedId = useId();
  const [idsDiffer, setIdsDiffer] = useState(false);
  const id = idsDiffer ? `${generatedId}-client` : generatedId;
  const headingId = `${id}-heading`;
  const statusId = `${id}-diff-status`;
  const overallErrorId = `${id}-preference-error`;
  const rationaleId = `${id}-rationale`;
  const rationaleErrorId = `${id}-rationale-error`;

  const submitRef = useRef<HTMLButtonElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const labelledRef = useRef<HTMLElement | null>(null);

  // React can hydrate with a different useId than the server rendered, and it
  // leaves the server's ids in the page (react/react#38049). Changing the id
  // makes React write every id and every reference to one again, together.
  useEffect(() => {
    const labelled = labelledRef.current;
    if (labelled && labelled.getAttribute("aria-labelledby") !== headingId) {
      setIdsDiffer(true);
    }
  }, [headingId]);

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

  const completion = getPairwiseCompletion({
    value,
    rationale,
    requireRationale,
    criteria,
    criteriaValues,
  });

  const canSubmit = !isDisabled && completion.complete;
  // Untyped data can hold a null title, which means no title too.
  const hasTitle = typeof title === "string" && title.trim().length > 0;
  const hasCriteria = Array.isArray(criteria) && criteria.length > 0;

  // Invalid or repeated criterion ids would make groups share one answer,
  // so the criteria are replaced by an error and the pair cannot complete.
  const configError =
    completion.errors.length > 0
      ? describeConfigErrors(completion.errors)
      : null;

  // The message last logged, so each configuration problem is logged once,
  // not on every render or twice under Strict Mode.
  const loggedConfigError = useRef<string | null>(null);

  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;

    if (configError === null) {
      loggedConfigError.current = null;
      return;
    }

    if (loggedConfigError.current === configError) return;
    loggedConfigError.current = configError;

    console.error(
      `PairwiseCompare: ${configError} The criteria are not shown and the evaluation cannot be completed.`
    );
  }, [configError]);

  // While the consumer still reports a pending submission, pending wins: an
  // error from the component's own submission shows once that clears.
  const showError = current?.status === "error" && !isSubmitting;

  function isInvalid(field: PairwiseMissingField) {
    return showValidation && completion.missing.includes(field);
  }

  // The diff never runs during render. Its time limit makes the outcome
  // depend on machine speed, so computing it on the server and again while
  // hydrating could produce different markup. Server markup and the first
  // client render both show plain text and an empty status; the diff runs
  // after mount and its result applies only to the contents it came from.
  const contentA = responseA.content;
  const contentB = responseB.content;

  // A reducer that only replaces its value. The React lint rule against
  // setting state in an effect asks for this to move into render, which is
  // what it must not do. A comment to turn the rule off would itself be an
  // error in a project whose ESLint doesn't have that rule.
  const [computed, setComputed] = useReducer(
    (_previous: ComputedDiff | null, next: ComputedDiff | null) => next,
    null,
  );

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

  // The element that had focus when the last submit started, until its focus
  // has been dealt with.
  const submitFocus = useRef<Element | null>(null);

  // Once a submit is over, or its pair is gone, put focus back only if the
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
      !onSubmit ||
      !canSubmit ||
      submissionLock.current === generation
    ) {
      return;
    }

    const decision = getPairwiseDecision({
      responseA,
      responseB,
      value,
      rationale,
      requireRationale,
      criteria,
      criteriaValues,
    });

    if (!decision) return;

    const submitted = generation;
    submissionLock.current = submitted;
    submitFocus.current = event.currentTarget.ownerDocument.activeElement;
    setSubmission({
      generation: submitted,
      status: "pending",
    });

    try {
      await onSubmit(decision);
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

  /** Records a choice, or null when an optional criterion is cleared. */
  function handleCriterionChange(
    criterionId: string,
    preference: Preference | null
  ) {
    clearError();
    // A new object: the incoming criteriaValues is never mutated.
    onCriteriaValuesChange?.({
      ...criteriaValues,
      [criterionId]: preference,
    });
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

  /** The four choices of one radio group. */
  function renderChoices(
    name: string,
    selectedValue: Preference | null,
    required: boolean,
    onSelect: (preference: Preference) => void
  ) {
    return (
      <div className="grid grid-cols-1 gap-2 @min-[32rem]:grid-cols-2">
        {preferences.map((option) => {
          const selected = selectedValue === option.value;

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
                name={name}
                value={option.value}
                checked={selected}
                onChange={() => onSelect(option.value)}
                className="size-4 shrink-0 accent-primary"
                required={required}
              />

              {option.label}
            </label>
          );
        })}
      </div>
    );
  }

  const groupClass =
    "space-y-3 aria-invalid:border-l-4 aria-invalid:border-destructive aria-invalid:pl-3";

  const overallInvalid = isInvalid("overall");
  const rationaleInvalid = isInvalid("rationale");

  // Plain divs, not <header> and <footer>: outside <main> or a sectioning
  // element those become page-wide banner and contentinfo landmarks, which
  // repeat for every instance on the page.
  const content = (
    <>
      <div className="space-y-2">
        <h2
          ref={headingRef}
          id={headingId}
          // Takes focus after a submit, when submit itself can't.
          tabIndex={embedded ? undefined : -1}
          className={cn(
            "rounded-sm text-lg font-semibold [overflow-wrap:anywhere]",
            focusRing
          )}
        >
          {hasTitle ? title : "Compare responses"}
        </h2>

        <p className="text-sm text-muted-foreground">
          {hasCriteria
            ? "Answer each question, then choose the response that best satisfies the prompt overall."
            : "Choose the response that best satisfies the prompt."}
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
      </div>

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
              // With a title, the panel's name includes it, so panels
              // stay distinct when several comparisons share a page.
              aria-labelledby={
                hasTitle ? `${sideHeadingId} ${headingId}` : sideHeadingId
              }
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
                    {/* With criteria, say which choice the badge follows. */}
                    {hasCriteria ? "Preferred overall" : "Selected"}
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

      {configError !== null && (
        <div
          role="alert"
          data-slot="pairwise-compare-config-error"
          className="space-y-1 rounded-lg border-2 border-destructive p-3 text-sm"
        >
          <p className="font-medium">
            Configuration error: these questions cannot be shown, so this
            comparison cannot be completed.
          </p>
          <p className="[overflow-wrap:anywhere]">
            {configError}
          </p>
        </div>
      )}

      {hasCriteria && configError === null && (
        <div data-slot="pairwise-compare-criteria" className="space-y-5">
          {criteria.map((criterion, index) => {
            // Index-based ids: a criterion id may hold spaces or other
            // characters that are not safe in an id reference list.
            const groupId = `${id}-criterion-${index}`;
            // Not by index: React 18 loses the checked radio when two groups
            // swap names. JSON, because it also can't find a name that holds a
            // line break or another control character.
            const radioName = `${id}-answer-${JSON.stringify(criterion.id)}`;
            const descriptionId = `${groupId}-description`;
            const errorId = `${groupId}-error`;
            const required = isRequired(criterion);
            const invalid = isInvalid(`criterion:${criterion.id}`);
            const selected = criterionValue(criteriaValues, criterion.id);

            const describedBy = [
              criterion.description ? descriptionId : null,
              invalid ? errorId : null,
            ]
              .filter((ref) => ref !== null)
              .join(" ");

            return (
              <fieldset
                key={criterion.id}
                // A plain fieldset is a group, where ARIA 1.2 doesn't allow
                // aria-invalid.
                role="radiogroup"
                data-slot="pairwise-compare-criterion"
                data-criterion={criterion.id}
                disabled={isDisabled}
                aria-invalid={invalid || undefined}
                aria-describedby={describedBy || undefined}
                className={groupClass}
              >
                <legend className="text-sm font-medium [overflow-wrap:anywhere]">
                  {criterion.label}
                  {!required && (
                    <>
                      {" "}
                      <span className="font-normal text-muted-foreground">
                        (optional)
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

                {invalid && (
                  <p
                    id={errorId}
                    data-slot="pairwise-compare-validation"
                    className={validationClass}
                  >
                    Choose a preference for {criterion.label}.
                  </p>
                )}

                {renderChoices(radioName, selected, required, (preference) =>
                  handleCriterionChange(criterion.id, preference)
                )}

                {/* A native radio group cannot be unchecked, so an
                    answered optional criterion offers its own way back. */}
                {!required && selected !== null && !isDisabled && (
                  <button
                    type="button"
                    data-slot="pairwise-compare-clear"
                    onClick={(event) => {
                      // Read before the change: the button then unmounts.
                      const firstChoice = event.currentTarget
                        .closest("fieldset")
                        ?.querySelector<HTMLInputElement>(
                          'input[type="radio"]'
                        );

                      handleCriterionChange(criterion.id, null);
                      // Focus would otherwise drop to the page as the
                      // button disappears.
                      firstChoice?.focus();
                    }}
                    // Not a flex container: flex would drop the space
                    // before the hidden text from the accessible name.
                    className={cn(
                      "inline-block min-h-11 rounded-md px-2 py-3 text-sm leading-5 font-medium underline underline-offset-4 hover:bg-accent/50",
                      focusRing
                    )}
                  >
                    Clear answer{" "}
                    <span className="sr-only">for {criterion.label}</span>
                  </button>
                )}
              </fieldset>
            );
          })}
        </div>
      )}

      <fieldset
        role="radiogroup"
        data-slot="pairwise-compare-preferences"
        disabled={isDisabled}
        aria-invalid={overallInvalid || undefined}
        aria-describedby={overallInvalid ? overallErrorId : undefined}
        className={groupClass}
      >
        <legend className="text-sm font-medium">
          {hasCriteria ? "Overall" : "Your preference"}
        </legend>

        {overallInvalid && (
          <p
            id={overallErrorId}
            data-slot="pairwise-compare-validation"
            className={validationClass}
          >
            {hasCriteria
              ? "Choose an overall preference."
              : "Choose a preference."}
          </p>
        )}

        {renderChoices(`${id}-preference`, value, true, (preference) => {
          clearError();
          onValueChange(preference);
        })}
      </fieldset>

      <div className="space-y-2">
        <label
          htmlFor={rationaleId}
          className="block text-sm font-medium"
        >
          Rationale
          {!requireRationale && (
            <>
              {" "}
              <span className="font-normal text-muted-foreground">
                (optional)
              </span>
            </>
          )}
        </label>

        {rationaleInvalid && (
          <p
            id={rationaleErrorId}
            data-slot="pairwise-compare-validation"
            className={validationClass}
          >
            Enter a rationale.
          </p>
        )}

        <textarea
          id={rationaleId}
          data-slot="pairwise-compare-rationale"
          value={rationale}
          required={requireRationale}
          disabled={isDisabled}
          aria-invalid={rationaleInvalid || undefined}
          aria-describedby={
            rationaleInvalid ? rationaleErrorId : undefined
          }
          onChange={(event) => {
            clearError();
            onRationaleChange(event.target.value);
          }}
          placeholder="Explain your evaluation..."
          rows={3}
          className={cn(
            "w-full resize-y rounded-md border border-input bg-background p-3 text-sm disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-2 aria-invalid:border-destructive aria-invalid:p-[11px]",
            focusRing
          )}
        />
      </div>
    </>
  );

  const rootClass = cn(
    "@container rounded-xl border bg-card text-card-foreground",
    className
  );

  const bodyClass = "space-y-5 p-4 @min-[32rem]:p-6";

  if (embedded) {
    return (
      <section
        ref={labelledRef}
        data-slot="pairwise-compare"
        aria-labelledby={headingId}
        className={rootClass}
      >
        <div className={bodyClass}>{content}</div>
      </section>
    );
  }

  return (
    <div
      data-slot="pairwise-compare"
      data-state={isSubmitting ? "pending" : undefined}
      className={rootClass}
    >
      <form
        ref={(element) => {
          labelledRef.current = element;
        }}
        aria-labelledby={headingId}
        aria-busy={isSubmitting}
        onSubmit={handleSubmit}
        onKeyDown={handleKeyDown}
        className={bodyClass}
      >
        {content}

        {showError && (
          <p
            role="alert"
            data-slot="pairwise-compare-error"
            className="text-sm text-destructive"
          >
            Could not submit. Try again.
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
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
        </div>
      </form>

      {/* Outside the form: aria-busy can silence live regions inside it. */}
      <p aria-live="polite" className="sr-only">
        {isSubmitting ? "Submitting evaluation." : null}
      </p>
    </div>
  );
}
