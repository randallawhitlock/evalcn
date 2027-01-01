import type { ReactNode } from "react";

import { PairwiseCompareDemo } from "@/components/demos/pairwise-compare-demo";
import {
  PairwiseBlindState,
  PairwiseEmptyResponseState,
  PairwiseInvalidCriteriaState,
  PairwiseNarrowState,
  PairwiseRejectedSubmitState,
} from "@/components/demos/states/pairwise-compare-states";
import {
  RubricInvalidRubricState,
  RubricNarrowState,
  RubricProvisionalResultState,
  RubricReadOnlyResultState,
  RubricRejectedSubmitState,
} from "@/components/demos/states/rubric-scorer-states";
import {
  ReviewQueueEmptyState,
  ReviewQueueFinishedState,
  ReviewQueueInvalidState,
  ReviewQueueNarrowState,
  ReviewQueueRejectedSaveState,
} from "@/components/demos/states/review-queue-states";
import { EvalMatrixDemo } from "@/components/demos/eval-matrix-demo";
import {
  EvalMatrixEmptyState,
  EvalMatrixInvalidState,
  EvalMatrixMissingValuesState,
  EvalMatrixNarrowState,
} from "@/components/demos/states/eval-matrix-states";
import { ExpectedActualDemo } from "@/components/demos/expected-actual-demo";
import {
  ExpectedActualCappedState,
  ExpectedActualInvalidState,
  ExpectedActualMatchesState,
  ExpectedActualMixedState,
  ExpectedActualNarrowState,
  ExpectedActualNullState,
  ExpectedActualSubtreeState,
  ExpectedActualTooLargeState,
  ExpectedActualTypeMismatchState,
} from "@/components/demos/states/expected-actual-states";
import { SpanAnnotatorDemo } from "@/components/demos/span-annotator-demo";
import {
  SpanAnnotatorEmptyState,
  SpanAnnotatorNarrowState,
  SpanAnnotatorOverlapState,
  SpanAnnotatorStaleState,
  SpanAnnotatorUnicodeState,
} from "@/components/demos/states/span-annotator-states";
import { ScoreDeltaDemo } from "@/components/demos/score-delta-demo";
import {
  ScoreDeltaInvalidState,
  ScoreDeltaLowerIsBetterState,
  ScoreDeltaNarrowState,
  ScoreDeltaNeutralState,
  ScoreDeltaNoBaselineState,
  ScoreDeltaNoValueState,
  ScoreDeltaUnchangedState,
  ScoreDeltaZeroBaselineState,
} from "@/components/demos/states/score-delta-states";
import { ConfidenceRatingDemo } from "@/components/demos/confidence-rating-demo";
import {
  ConfidenceClearedRequiredReasonState,
  ConfidenceInvalidScaleState,
  ConfidenceNarrowState,
  ConfidenceOptionalClearedState,
  ConfidenceReasonRequiredState,
  ConfidenceThreeLevelState,
  ConfidenceUnratedState,
} from "@/components/demos/states/confidence-rating-states";
import { RubricBuilderDemo } from "@/components/demos/rubric-builder-demo";
import {
  RubricBuilderCollapsedState,
  RubricBuilderConfirmState,
  RubricBuilderEmptyState,
  RubricBuilderExistingState,
  RubricBuilderInvalidState,
  RubricBuilderNarrowState,
  RubricBuilderPublishedChangesState,
  RubricBuilderRejectedSaveState,
  RubricBuilderRejectedTestState,
  RubricBuilderStaleTestState,
  RubricBuilderTestResultState,
} from "@/components/demos/states/rubric-builder-states";
import { EvalRunSummaryDemo } from "@/components/demos/eval-run-summary-demo";
import {
  EvalRunDifferentCasesState,
  EvalRunDifferentDatasetsState,
  EvalRunEmptyState,
  EvalRunErroredExcludedState,
  EvalRunMismatchState,
  EvalRunMissingMetricState,
  EvalRunNarrowState,
  EvalRunNoBaselineState,
  EvalRunNoCountsState,
  EvalRunUnitMismatchState,
} from "@/components/demos/states/eval-run-summary-states";
import { ModelLeaderboardDemo } from "@/components/demos/model-leaderboard-demo";
import {
  LeaderboardEmptyState,
  LeaderboardInvalidRanksState,
  LeaderboardMissingDataState,
  LeaderboardNarrowState,
} from "@/components/demos/states/model-leaderboard-states";
import {
  WorkbenchFinishedState,
  WorkbenchNarrowState,
  WorkbenchRejectedSaveState,
} from "@/components/demos/states/human-review-workbench-states";
import { InstallNotes } from "@/components/docs/install-notes";
import { installCommand } from "@/components/docs/install";
import { HumanReviewWorkbenchDemo } from "@/components/demos/human-review-workbench-demo";
import { ReviewQueueDemo } from "@/components/demos/review-queue-demo";
import { RubricScorerDemo } from "@/components/demos/rubric-scorer-demo";

export interface PropDoc {
  name: string;
  type: string;
  required: boolean;
  defaultValue?: string;
  description: ReactNode;
}

export interface ConstantDoc {
  name: string;
  value: string;
  description: ReactNode;
}

export interface KeyDoc {
  /** Alternative key combinations; each combination lists its keys. */
  keys: ReadonlyArray<readonly string[]>;
  action: ReactNode;
}

export interface StateDoc {
  /** Unique within the page; used in the heading id. */
  id: string;
  title: string;
  description: ReactNode;
  example: ReactNode;
}

export interface ComponentDoc {
  title: string;
  status: string;
  summary: string;
  example: ReactNode;
  install: {
    command: string;
    note: ReactNode;
  };
  usage: {
    code: string;
    notes: readonly ReactNode[];
  };
  props: readonly PropDoc[];
  types?: string;
  constants?: readonly ConstantDoc[];
  keyboard: {
    rows: readonly KeyDoc[];
    note?: ReactNode;
  };
  states?: readonly StateDoc[];
  accessibility: readonly ReactNode[];
  motion: ReactNode;
  appResponsibilities: readonly ReactNode[];
  limitations: readonly ReactNode[];
}

/** For every component with fields a person fills in. */
const earlyInputLimitation: ReactNode = (
  <>
    On a page rendered on the server, a person can fill in a field before React
    has loaded. Your app isn&apos;t told about it when React loads. The answer
    stays on screen until the component next updates, which clears it, and
    picking the same option again does nothing. The components don&apos;t pick
    it up themselves, because browsers can also refill fields after a reload or
    the Back button, and that could record an answer nobody gave for this item.
    To rule it out, keep the fields off until React has loaded: put{" "}
    <code>
      {"const loaded = useSyncExternalStore(() => () => {}, () => true, () => false);"}
    </code>{" "}
    in your component, and pass <code>{"disabled={!loaded}"}</code>.
  </>
);

/** For every component with an embedded mode. */
const earlySubmitLimitation: ReactNode = (
  <>
    A submit before React has loaded does nothing, because the component&apos;s
    form has <code>method=&quot;dialog&quot;</code>. In embedded mode, if your
    own form saves with <code>onSubmit</code> and has no <code>action</code>,
    give it the same. Without it, the browser reloads the page and can put
    picked answers in its address. Inside a <code>{"<dialog>"}</code> that is
    already open in the server&apos;s HTML, a submit that early closes the
    dialog, and your app isn&apos;t told. Open it after React has loaded.
  </>
);

const pairwiseUsage = `"use client";

import { useState, type FormEvent } from "react";

import {
  PairwiseCompare,
  getPairwiseDecision,
  type CompareResponse,
  type PairwiseCriterion,
  type PairwiseDecision,
  type Preference,
} from "@/components/evalcn/pairwise-compare";

interface Pair {
  id: string;
  prompt: string;
  responseA: CompareResponse;
  responseB: CompareResponse;
}

// Form mode, the default: one pair with its own submit button.
export function ReviewPair({
  pair,
  saveDecision,
}: {
  pair: Pair;
  saveDecision: (decision: PairwiseDecision) => Promise<void>;
}) {
  const [preference, setPreference] = useState<Preference | null>(null);
  const [rationale, setRationale] = useState("");

  return (
    <PairwiseCompare
      prompt={pair.prompt}
      responseA={pair.responseA}
      responseB={pair.responseB}
      value={preference}
      onValueChange={setPreference}
      rationale={rationale}
      onRationaleChange={setRationale}
      onSubmit={saveDecision}
      onError={(error) => console.error(error)}
      blind
      showDiff
    />
  );
}

// Key by pair id so each new pair starts with fresh state:
// <ReviewPair key={pair.id} pair={pair} saveDecision={saveDecision} />

// Embedded mode: many pairs listed down the page, each with the same
// questions, sent together with one submit button.
const criteria: readonly PairwiseCriterion[] = [
  { id: "accuracy", label: "Accuracy" },
  { id: "helpfulness", label: "Helpfulness" },
  { id: "tone", label: "Tone", required: false },
];

interface Answers {
  value: Preference | null;
  rationale: string;
  criteriaValues: Record<string, Preference | null>;
}

const noAnswers: Answers = { value: null, rationale: "", criteriaValues: {} };

export function ReviewList({
  pairs,
  saveDecisions,
}: {
  pairs: readonly Pair[];
  saveDecisions: (decisions: PairwiseDecision[]) => Promise<void>;
}) {
  const [answers, setAnswers] = useState<Record<string, Answers>>({});
  const [showValidation, setShowValidation] = useState(false);

  const answersFor = (pair: Pair) => answers[pair.id] ?? noAnswers;

  const update = (pair: Pair, change: Partial<Answers>) =>
    setAnswers((latest) => ({
      ...latest,
      [pair.id]: { ...(latest[pair.id] ?? noAnswers), ...change },
    }));

  async function submitAll(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    // null for every pair that is still incomplete.
    const decisions = pairs.map((pair) =>
      getPairwiseDecision({
        ...answersFor(pair),
        criteria,
        responseA: pair.responseA,
        responseB: pair.responseB,
      })
    );

    if (decisions.includes(null)) {
      setShowValidation(true);
      return;
    }

    await saveDecisions(decisions.filter((decision) => decision !== null));
  }

  return (
    <form method="dialog" noValidate aria-label="Comparisons" onSubmit={submitAll}>
      <ol>
        {pairs.map((pair, index) => {
          const current = answersFor(pair);

          return (
            <li key={pair.id}>
              <PairwiseCompare
                mode="embedded"
                title={\`Comparison \${index + 1} of \${pairs.length}\`}
                prompt={pair.prompt}
                responseA={pair.responseA}
                responseB={pair.responseB}
                criteria={criteria}
                criteriaValues={current.criteriaValues}
                onCriteriaValuesChange={(criteriaValues) =>
                  update(pair, { criteriaValues })
                }
                value={current.value}
                onValueChange={(value) => update(pair, { value })}
                rationale={current.rationale}
                onRationaleChange={(rationale) => update(pair, { rationale })}
                showValidation={showValidation}
                blind
              />
            </li>
          );
        })}
      </ol>

      <button type="submit">Submit all</button>
    </form>
  );
}`;

const pairwiseTypes = `type Preference = "a" | "b" | "tie" | "neither";

interface CompareResponse {
  id: string;
  content: string;
  label?: string;
}

interface PairwiseCriterion {
  id: string; // stable and unique within the list
  label: string;
  description?: string;
  required?: boolean; // defaults to true
}

// A missing key means no choice, the same as null.
type PairwiseCriteriaValues = Readonly<Record<string, Preference | null>>;

// Criteria come with their answers and change handler, or not at all.
type PairwiseCompareCriteriaProps =
  | {
      criteria?: undefined;
      criteriaValues?: undefined;
      onCriteriaValuesChange?: undefined;
    }
  | {
      criteria: readonly PairwiseCriterion[];
      criteriaValues: PairwiseCriteriaValues;
      onCriteriaValuesChange: (next: Record<string, Preference | null>) => void;
    };

// Each mode's own props (PairwiseCompareFormModeProps,
// PairwiseCompareEmbeddedModeProps) combined with the criteria props.
type PairwiseCompareProps = PairwiseCompareFormModeProps &
  PairwiseCompareCriteriaProps;
type PairwiseCompareEmbeddedProps = PairwiseCompareEmbeddedModeProps &
  PairwiseCompareCriteriaProps;

interface PairwiseDecision {
  responseAId: string;
  responseBId: string;
  preference: Preference; // the overall preference
  rationale?: string;
  // In criteria order; present only when criteria were given.
  criteria?: readonly {
    criterionId: string;
    preference: Preference | null;
  }[];
}

type PairwiseMissingField = "overall" | "rationale" | \`criterion:\${string}\`;

// Problems with the criteria themselves, which no answer can fix.
type PairwiseConfigError =
  | { type: "duplicate-criterion-id"; criterionId: string }
  | { type: "invalid-criterion-id"; index: number }; // empty, blank or not a string

interface PairwiseCompletionInput {
  value: Preference | null;
  rationale?: string;
  requireRationale?: boolean;
  criteria?: readonly PairwiseCriterion[];
  criteriaValues?: PairwiseCriteriaValues;
}

// Pure and deterministic. missing follows the on-screen order:
// criteria, overall, rationale. complete is false while anything is
// missing or errors is not empty.
function getPairwiseCompletion(input: PairwiseCompletionInput): {
  complete: boolean;
  missing: readonly PairwiseMissingField[];
  errors: readonly PairwiseConfigError[];
};

// The decision the form would submit, or null while incomplete or while
// the criteria have errors.
function getPairwiseDecision(
  input: PairwiseCompletionInput & {
    responseA: { id: string };
    responseB: { id: string };
  }
): PairwiseDecision | null;`;

const rubricScorerUsage = `"use client";

import { useState } from "react";

import {
  RubricScorer,
  type Rubric,
  type RubricScorerValue,
} from "@/components/evalcn/rubric-scorer";

const rubric: Rubric = {
  id: "support-reply-v1",
  criteria: [
    {
      id: "accuracy",
      kind: "numeric",
      label: "Accuracy",
      min: 1,
      max: 5,
      direction: "higher-is-better",
      weight: 3,
    },
    {
      id: "greeting",
      kind: "boolean",
      label: "Greets by name",
      scores: { true: 1, false: 0 },
    },
  ],
};

export function ReviewReply({ reply }: { reply: { id: string; text: string } }) {
  const [value, setValue] = useState<RubricScorerValue>({});

  return (
    <RubricScorer
      key={reply.id}
      rubric={rubric}
      response={{ id: reply.id, content: reply.text }}
      value={value}
      onValueChange={setValue}
      onSubmit={async (decision) => {
        // decision.responseId is reply.id; decision.aggregate is 0 to 1, or null.
        await saveDecision(decision);
      }}
      onError={(error) => console.error(error)}
    />
  );
}

// Embedded mode: your own form owns the submit.
// <RubricScorer mode="embedded" rubric={rubric} value={value}
//   onValueChange={setValue} showValidation={attempted} />
//
// Server or client gate, the same logic the component submits with:
// import { getRubricScorerDecision } from "@/components/evalcn/rubric-scorer-scoring";
// const decision = getRubricScorerDecision(rubric, value, { responseId });`;

const rubricScorerTypes = `type CriterionAnswer =
  | { status: "unscored" }
  | { status: "not-applicable" }
  | { status: "scored"; value: number | boolean | string };

interface CriterionValue {
  answer: CriterionAnswer;
  rationale: string;
}

// Keyed by criterion id. A missing key means unscored with no rationale.
type RubricScorerValue = Readonly<Record<string, CriterionValue | undefined>>;

interface Rubric {
  id: string;
  label?: string;
  criteria: readonly RubricCriterion[]; // numeric, boolean or categorical
}

interface RubricScorerDecision {
  rubricId: string;
  responseId: string | null;
  criteria: readonly {
    criterionId: string;
    answer: CriterionAnswer;
    normalized: number | null;
    rationale?: string;
  }[];
  aggregate: number | null;
}

// What validateRubric reports for a rubric it rejects.
type RubricIssueCode =
  | "empty-rubric-id"
  | "no-criteria"
  | "empty-criterion-id"
  | "duplicate-criterion-id"
  | "non-finite-bound"
  | "max-not-above-min"
  | "range-too-wide"
  | "invalid-step"
  | "invalid-anchor"
  | "invalid-weight"
  | "too-few-options"
  | "empty-option-value"
  | "duplicate-option-value"
  | "partial-mapping"
  | "mapping-out-of-range"
  | "empty-label"
  | "invalid-direction"
  | "invalid-kind";

type RubricIssueField =
  | "id" | "label" | "weight" | "min" | "max" | "step"
  | "anchor-value" | "anchor-label" | "option-value" | "option-label"
  | "option-score" | "true-label" | "false-label" | "true-score" | "false-score"
  | "direction" | "kind";

interface RubricIssue {
  code: RubricIssueCode;
  criterionId: string | null; // null for rubric-level issues, and for a criterion that isn't an object
  message: string;
  criterionIndex?: number; // zero-based position in rubric.criteria, on every criterion-level issue
  field?: RubricIssueField; // which part of the criterion
  index?: number; // zero-based position of the anchor or option
}`;

/*
 * Documentation for each published component, keyed by its registry slug.
 * The docs route renders one page per key.
 */
const workbenchUsage = `"use client";

import { useState } from "react";

import {
  HumanReviewWorkbench,
  type WorkbenchItem,
  type WorkbenchJudgment,
} from "@/components/evalcn/human-review-workbench";
import type { ReviewStatuses } from "@/components/evalcn/review-queue";

// Synthetic. Each item names the version of its content with a revision.
// Change it whenever the prompt, responses, criteria or rubric change: a
// draft belongs to one revision, so a new revision starts the item over.
export const sampleItems: readonly WorkbenchItem[] = [
  {
    kind: "pairwise",
    id: "pair-1",
    revision: "r1",
    prompt: "What is 2 + 2?",
    responseA: { id: "pair-1-a", content: "4." },
    responseB: { id: "pair-1-b", content: "5." },
  },
];

export function ReviewSession({ items }: { items: readonly WorkbenchItem[] }) {
  const [activeId, setActiveId] = useState<string | null>(items[0]?.id ?? null);
  const [statuses, setStatuses] = useState<ReviewStatuses>({});
  const [flagged, setFlagged] = useState<readonly string[]>([]);

  return (
    <HumanReviewWorkbench
      label="Human review"
      items={items}
      activeId={activeId}
      onActiveIdChange={(id) => setActiveId(id)}
      statuses={statuses}
      flagged={flagged}
      onFlaggedChange={(id, next) =>
        setFlagged((current) =>
          next ? [...current, id] : current.filter((item) => item !== id)
        )
      }
      onSkip={(id) => setStatuses((current) => ({ ...current, [id]: "skipped" }))}
      onUndo={({ itemId, action }) => {
        // Undo moves back, but the status is yours: clear the skip you set.
        if (action === "skip") {
          setStatuses((current) => ({ ...current, [itemId]: undefined }));
        }
      }}
      onSaveJudgment={async (judgment: WorkbenchJudgment) => {
        // Your endpoint. The judgment carries the item's revision, so it can
        // refuse one made for content it has since replaced. A rejection
        // keeps the draft and the active item.
        const response = await fetch("/api/judgments", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(judgment),
        });
        if (!response.ok) throw new Error("The judgment was not saved.");
        setStatuses((current) => ({ ...current, [judgment.itemId]: "completed" }));
      }}
    />
  );
}
`;

const workbenchTypes = `// Each item says what it is with "kind". Both extend ReviewQueueItem.
interface WorkbenchPairItem {
  kind: "pairwise";
  id: string;
  // This version of the prompt, responses and criteria. Change it whenever
  // any of them change. A draft belongs to one revision. Not blank: empty or
  // only whitespace is rejected.
  revision: string;
  title?: string;
  prompt?: string;
  responseA: CompareResponse;
  responseB: CompareResponse;
  criteria?: readonly PairwiseCriterion[];
  requireRationale?: boolean;
}

interface WorkbenchRubricItem {
  kind: "rubric";
  id: string;
  // This version of the prompt, response and rubric. Change it whenever any
  // of them change. A draft belongs to one revision. Not blank: empty or
  // only whitespace is rejected.
  revision: string;
  prompt?: string;
  response: RubricResponse;
  rubric: Rubric;
}

type WorkbenchItem = WorkbenchPairItem | WorkbenchRubricItem;

// What the reviewer has entered so far. The workbench keeps one per item id,
// for the item's current revision.
type WorkbenchDraft =
  | {
      kind: "pairwise";
      value: Preference | null;
      rationale: string;
      criteriaValues: PairwiseCriteriaValues;
    }
  | { kind: "rubric"; value: RubricScorerValue };

// What onSaveJudgment receives. revision is the saved item's. The decision is
// the one Pairwise Compare or Rubric Scorer builds, with the same stable
// response ids.
type WorkbenchJudgment =
  | { itemId: string; revision: string; kind: "pairwise"; decision: PairwiseDecision }
  | { itemId: string; revision: string; kind: "rubric"; decision: RubricScorerDecision };

emptyWorkbenchDraft(item: WorkbenchItem): WorkbenchDraft
getWorkbenchCompletion(item, draft): ReviewCompletion
getWorkbenchJudgment(item, draft): WorkbenchJudgment | null
`;

const reviewQueueUsage = `"use client";

import { useState } from "react";

import {
  ReviewQueue,
  type ReviewStatuses,
} from "@/components/evalcn/review-queue";

interface Ticket {
  id: string;
  summary: string;
}

export function TicketReview({
  tickets,
  saveReview,
}: {
  tickets: readonly Ticket[];
  saveReview: (ticketId: string) => Promise<void>;
}) {
  const [activeId, setActiveId] = useState<string | null>(tickets[0]?.id ?? null);
  const [statuses, setStatuses] = useState<ReviewStatuses>({});
  const [flagged, setFlagged] = useState<readonly string[]>([]);

  return (
    <ReviewQueue
      label="Ticket review"
      items={tickets}
      activeId={activeId}
      onActiveIdChange={(id) => setActiveId(id)}
      statuses={statuses}
      flagged={flagged}
      onFlaggedChange={(id, next) =>
        setFlagged((current) =>
          next ? [...current, id] : current.filter((item) => item !== id)
        )
      }
      onSkip={(id) => setStatuses((current) => ({ ...current, [id]: "skipped" }))}
      onUndo={({ itemId, action }) => {
        // Undo moves back, but the status is yours: clear the skip you set.
        if (action === "skip") {
          setStatuses((current) => ({ ...current, [itemId]: undefined }));
        }
      }}
      renderItem={(ticket) => <p>{ticket.summary}</p>}
      getCompletion={() => ({ complete: true })}
      onComplete={async (ticket) => {
        // Your save. A rejection keeps the draft and the active item.
        await saveReview(ticket.id);
        setStatuses((current) => ({ ...current, [ticket.id]: "completed" }));
      }}
    />
  );
}
`;

const reviewQueueTypes = `type ReviewItemStatus = "pending" | "completed" | "skipped";

// A missing entry means "pending".
type ReviewStatuses = Readonly<Record<string, ReviewItemStatus | undefined>>;

interface ReviewQueueItem {
  readonly id: string;
}

type ReviewCompletion =
  | { complete: true }
  | { complete: false; message: string };

interface ReviewItemContext {
  index: number; // zero-based
  total: number;
  status: ReviewItemStatus;
  flagged: boolean;
  saving: boolean;
  showValidation: boolean;
  disabled: boolean;
}

type ReviewNavigationReason =
  | "next" | "previous" | "select" | "skip" | "advance" | "undo";

type ReviewUndoAction = "navigate" | "skip" | "flag" | "complete";

interface ReviewUndoEntry {
  itemId: string;
  action: ReviewUndoAction;
}

type ReviewShortcutAction = "next" | "previous" | "skip" | "flag" | "undo";

// Overrides per action. null turns one action off.
type ReviewShortcuts = Readonly<Partial<Record<ReviewShortcutAction, string | null>>>;

// Returned by getReviewQueueCompletion({ items, statuses }).
interface ReviewQueueCompletion {
  complete: boolean; // true only when every item is completed
  total: number;
  completed: number;
  skipped: number;
  pending: number;
}

// Returned, as a readonly array, by validateReviewQueue({ items, activeId, shortcuts }).
type ReviewQueueConfigError =
  | { type: "invalid-item-id"; index: number }
  | { type: "duplicate-item-id"; itemId: string }
  | { type: "unknown-active-id"; activeId: string }
  | { type: "invalid-shortcut"; action: ReviewShortcutAction }
  | { type: "duplicate-shortcut"; key: string; actions: readonly ReviewShortcutAction[] };`;

const evalMatrixUsage = `"use client";

import { useState } from "react";

import {
  EvalMatrix,
  type EvalMatrixCell,
  type EvalMatrixCellRef,
  type EvalMatrixColumn,
  type EvalMatrixRow,
  type EvalMatrixSort,
} from "@/components/evalcn/eval-matrix";

const rows: readonly EvalMatrixRow[] = [
  { id: "run-1", label: "Run 1" },
  { id: "run-2", label: "Run 2" },
];

const columns: readonly EvalMatrixColumn[] = [
  {
    id: "accuracy",
    label: "Accuracy",
    direction: "higher-is-better",
    format: (value) => value.toFixed(2),
    // A value equal to the threshold meets it.
    threshold: { value: 0.8, label: "Below target" },
  },
  {
    id: "latency",
    label: "Latency",
    direction: "lower-is-better",
    format: (value) => \`\${value} ms\`,
  },
];

// A missing result is null, never 0. A pair you leave out reads the same way.
const cells: readonly EvalMatrixCell[] = [
  { rowId: "run-1", columnId: "accuracy", value: 0.91 },
  { rowId: "run-1", columnId: "latency", value: null },
  { rowId: "run-2", columnId: "accuracy", value: 0.74 },
  { rowId: "run-2", columnId: "latency", value: 480 },
];

export function RunResults() {
  const [sort, setSort] = useState<EvalMatrixSort | null>(null);
  const [selected, setSelected] = useState<EvalMatrixCellRef | null>(null);

  return (
    <EvalMatrix
      label="Run results"
      rows={rows}
      columns={columns}
      cells={cells}
      sort={sort}
      onSortChange={setSort}
      selectedCell={selected}
      onCellSelect={(rowId, columnId) => setSelected({ rowId, columnId })}
    />
  );
}
`;

const evalMatrixTypes = `type MetricDirection = "higher-is-better" | "lower-is-better";

interface EvalMatrixRow {
  id: string; // stable, unique, non-empty
  label: string;
  description?: string;
}

interface EvalMatrixColumn {
  id: string; // stable, unique, non-empty
  label: string;
  direction: MetricDirection;
  format: (value: number) => string;
  threshold?: { value: number; label: string } | null; // null counts as no threshold
}

// A missing value is null, never 0.
interface EvalMatrixCell {
  rowId: string;
  columnId: string;
  value: number | null;
}

interface EvalMatrixSort {
  columnId: string;
  order: "ascending" | "descending";
}

interface EvalMatrixCellRef {
  rowId: string;
  columnId: string;
}

// Returned, as a readonly array, by validateEvalMatrix({ rows, columns, cells, sort }).
type EvalMatrixConfigError =
  | { type: "invalid-row-id"; index: number }
  | { type: "duplicate-row-id"; rowId: string }
  | { type: "invalid-column-id"; index: number }
  | { type: "duplicate-column-id"; columnId: string }
  | { type: "unknown-row"; rowId: string; columnId: string }
  | { type: "unknown-column"; rowId: string; columnId: string }
  | { type: "duplicate-cell"; rowId: string; columnId: string }
  | { type: "non-finite-value"; rowId: string; columnId: string }
  | { type: "invalid-threshold"; columnId: string }
  | { type: "invalid-direction"; columnId: string }
  | { type: "unknown-sort-column"; columnId: string };`;

const expectedActualUsage = `"use client";

import { ExpectedActual } from "@/components/evalcn/expected-actual";

// Parse the JSON yourself. A parse error is yours to show, not the table's.
const expected = JSON.parse('{"name":"score","arguments":{"accuracy":0.912}}');
const actual = JSON.parse('{"name":"score","arguments":{"accuracy":0.915}}');

export function ScoringCallCheck() {
  return (
    <ExpectedActual
      label="Scoring call"
      expected={expected}
      actual={actual}
      // 0.912 and 0.915 are within 0.01, so they match. Defaults to 0.
      tolerance={0.01}
      // Set to true to start with the matching fields shown. Defaults to false.
      defaultShowMatches={false}
    />
  );
}
`;

const expectedActualTypes = `type JsonValue =
  | null
  | boolean
  | number
  | string
  | readonly JsonValue[]
  | { readonly [key: string]: JsonValue };

interface ExpectedActualLimits {
  maxNodes?: number;
  maxRows?: number;
  maxValueLength?: number;
}

type ExpectedActualRow =
  | { pointer: string; path: string; status: "match" | "different"; expected: JsonValue; actual: JsonValue }
  | { pointer: string; path: string; status: "missing"; expected: JsonValue }
  | { pointer: string; path: string; status: "unexpected"; actual: JsonValue };

type JsonSide = "expected" | "actual";

type ExpectedActualIssue =
  | { type: "not-json"; side: JsonSide; path: string; found: "undefined" | "function" | "symbol" | "bigint" | "object" }
  | { type: "non-finite-number"; side: JsonSide; path: string }
  | { type: "cycle"; side: JsonSide; path: string }
  | { type: "too-deep"; side: JsonSide; path: string }
  | { type: "sparse-array"; side: JsonSide; path: string }
  | { type: "array-extra-property"; side: JsonSide; path: string }
  | { type: "symbol-key"; side: JsonSide; path: string }
  | { type: "accessor-property"; side: JsonSide; path: string }
  | { type: "hidden-property"; side: JsonSide; path: string }
  | { type: "invalid-tolerance" }
  | { type: "invalid-limit"; limit: "maxNodes" | "maxRows" | "maxValueLength" };

// compareExpectedActual(expected, actual, { tolerance, limits }) returns one of
// these. describeExpectedActualIssue(issue) turns an issue into a sentence.
type ExpectedActualResult =
  | { status: "invalid"; issues: readonly ExpectedActualIssue[] }
  | { status: "too-large"; nodes: "more-than"; maxNodes: number }
  | {
      status: "compared";
      rows: readonly ExpectedActualRow[];
      counts: { match: number; different: number; missing: number; unexpected: number };
      matches: boolean;
    };`;

const modelLeaderboardUsage = `"use client";

import { useState } from "react";

import {
  ModelLeaderboard,
  type LeaderboardEntry,
  type LeaderboardMetric,
  type LeaderboardSort,
} from "@/components/evalcn/model-leaderboard";

const metrics: readonly LeaderboardMetric[] = [
  {
    id: "win-rate",
    label: "Win rate",
    direction: "higher-is-better",
    format: (value) => \`\${value.toFixed(1)}%\`,
  },
  {
    id: "latency",
    label: "Latency",
    direction: "lower-is-better",
    format: (value) => \`\${value} ms\`,
  },
];

// Ranks, values and intervals are yours. Competition ranking: 1, 2, 2, 4.
// A missing value, interval or sample count is null, never 0.
const entries: readonly LeaderboardEntry[] = [
  {
    id: "model-a",
    label: "Model A",
    rank: 1,
    sampleCount: 500,
    previousRank: 2,
    metrics: {
      "win-rate": { value: 78.4, interval: { lower: 75.1, upper: 81.7 } },
      latency: { value: 640, interval: null },
    },
  },
  {
    id: "model-b",
    label: "Model B",
    rank: 2,
    sampleCount: 480,
    previousRank: 1,
    metrics: {
      "win-rate": { value: 71.2, interval: { lower: 67.0, upper: 75.4 } },
    },
  },
  {
    id: "model-c",
    label: "Model C",
    rank: 2,
    sampleCount: null,
    metrics: {
      "win-rate": { value: 71.0, interval: null },
      latency: { value: null, interval: null },
    },
  },
];

export function Standings() {
  const [sort, setSort] = useState<LeaderboardSort | null>(null);

  return (
    <ModelLeaderboard
      label="Standings"
      entries={entries}
      metrics={metrics}
      plotMetricId="win-rate"
      sort={sort}
      onSortChange={setSort}
    />
  );
}
`;

const modelLeaderboardTypes = `type MetricDirection = "higher-is-better" | "lower-is-better";

interface LeaderboardMetric {
  id: string; // stable, unique, non-empty
  label: string;
  direction: MetricDirection;
  format: (value: number) => string;
}

interface LeaderboardInterval {
  lower: number;
  upper: number;
}

// A missing value or interval is null, never 0.
interface LeaderboardMetricValue {
  value: number | null;
  interval: LeaderboardInterval | null; // needs a value
}

interface LeaderboardEntry {
  id: string; // stable, unique, non-empty
  label: string;
  rank: number; // yours, competition ranking: 1, 2, 2, 4
  sampleCount: number | null; // a whole number of 0 or more
  metrics: Readonly<Record<string, LeaderboardMetricValue | undefined>>;
  previousRank?: number | null; // null: new. Left out: not known.
}

interface LeaderboardSort {
  metricId: string;
  order: "ascending" | "descending";
}

// Returned, as a readonly array, by validateLeaderboard({ entries, metrics, plotMetricId, sort }).
type LeaderboardConfigError =
  | { type: "invalid-entry-id"; index: number }
  | { type: "duplicate-entry-id"; entryId: string }
  | { type: "invalid-metric-id"; index: number }
  | { type: "duplicate-metric-id"; metricId: string }
  | { type: "invalid-rank"; entryId: string; expected: readonly number[] }
  | { type: "invalid-previous-rank"; entryId: string }
  | { type: "invalid-sample-count"; entryId: string }
  | { type: "invalid-entry-metrics"; entryId: string }
  | { type: "invalid-metric-value"; entryId: string; metricId: string }
  | { type: "invalid-direction"; metricId: string }
  | { type: "unknown-metric"; entryId: string; metricId: string }
  | { type: "non-finite-value"; entryId: string; metricId: string }
  | { type: "invalid-interval"; entryId: string; metricId: string }
  | { type: "interval-without-value"; entryId: string; metricId: string }
  | { type: "unknown-plot-metric"; metricId: string }
  | { type: "unknown-sort-metric"; metricId: string };`;

const scoreDeltaUsage = `"use client";

import { ScoreDelta } from "@/components/evalcn/score-delta";

// A share is a fraction from 0 to 1. The change shows in percentage points.
export function RunSummary() {
  return (
    <>
      <ScoreDelta
        label="Accuracy"
        kind="share"
        value={0.82}
        baseline={0.78}
        direction="higher-is-better"
        layout="tile"
      />

      {/* A number says how to format itself. A missing value or baseline is null, never 0. */}
      <ScoreDelta
        label="Latency"
        kind="number"
        value={640}
        baseline={720}
        direction="lower-is-better"
        format={(value) => \`\${value} ms\`}
        showRelative
        baselineLabel="last run"
      />
    </>
  );
}
`;

const scoreDeltaTypes = `type ScoreDeltaKind = "share" | "number";
type ScoreDeltaDirection = "higher-is-better" | "lower-is-better" | "neutral";
type ScoreDeltaVerdict = "better" | "worse" | "higher" | "lower" | "unchanged";

type ScoreDeltaError =
  | { type: "empty-label" }
  | { type: "invalid-kind" }
  | { type: "invalid-direction" }
  | { type: "non-finite"; field: "value" | "baseline" }
  | { type: "share-out-of-range"; field: "value" | "baseline" }
  | { type: "invalid-tolerance" }
  | { type: "invalid-precision" }
  // value and baseline are finite, but value - baseline isn't. Only kind "number" can reach it.
  | { type: "change-out-of-range" };

// Returned by getScoreDelta(input). The component shows each status in words.
type ScoreDeltaResult =
  | { status: "invalid"; errors: readonly ScoreDeltaError[] }
  | { status: "no-value" }
  | { status: "no-baseline"; value: number }
  | {
      status: "compared";
      value: number;
      baseline: number;
      delta: number;
      relative: ScoreDeltaRelative; // always computed for "number"
      verdict: ScoreDeltaVerdict;
      belowPrecision: boolean; // share only: rounds to 0 at this precision
    };

// delta / |baseline| for kind "number". A share has no relative change.
type ScoreDeltaRelative =
  | { status: "available"; value: number }
  | { status: "unavailable"; reason: "zero-baseline" | "out-of-range" }
  | { status: "not-applicable" };

// The default share format: a percent with precision decimals (default 1).
// formatShare(0.82) === "82.0%"
function formatShare(value: number, precision?: number): string;`;

const rubricBuilderUsage = `"use client";

import { useState } from "react";

import {
  RubricBuilder,
  emptyRubricBuilderValue,
  rubricToBuilderValue,
  type Rubric,
  type RubricBuilderValue,
  type RubricRevisionComparison,
} from "@/components/evalcn/rubric-builder";

// Form mode, the default: one rubric with its own Save button.
export function EditRubric({
  published,
  saveRubric,
  judge,
}: {
  published: Rubric | null; // the version saved scores were made against
  saveRubric: (rubric: Rubric, comparable: boolean) => Promise<void>;
  judge: (rubric: Rubric, sample: { id: string; label: string; content: string }) => Promise<{
    criteria: { criterionId: string; answer: { status: "scored"; value: number | boolean | string }; rationale?: string }[];
  }>;
}) {
  // The value is a draft: every field is the text the person typed, so "1." and "-" survive typing.
  // Start from an existing rubric, or from emptyRubricBuilderValue().
  const [value, setValue] = useState<RubricBuilderValue>(() =>
    published ? rubricToBuilderValue(published) : emptyRubricBuilderValue(),
  );

  return (
    <RubricBuilder
      value={value}
      onValueChange={setValue}
      publishedRubric={published ?? undefined}
      // Your judge, run on the rubric as it is now. Optional: leave both props out for no test group.
      onTest={judge}
      testSamples={[{ id: "s1", label: "Refund reply", content: "Your refund went out today." }]}
      // The rubric is a real Rubric, ready for Rubric Scorer. The revision says whether saved scores still mean
      // the same thing: comparable is false when a change affects them. Issue a new rubric id or version then.
      onSubmit={async (rubric, revision: RubricRevisionComparison | null) => {
        const comparable = revision === null || (revision.status === "compared" && revision.comparable);
        await saveRubric(rubric, comparable);
      }}
      onError={(error) => console.error(error)}
    />
  );
}
`;

const rubricBuilderTypes = `// The controlled value. Every field is text, so what was typed is kept exactly.
interface RubricBuilderValue {
  id: string;
  label: string;
  criteria: readonly CriterionDraft[];
}

type CriterionDraft = {
  // The draft's own identity, never saved. On the server it is a count that starts over in each
  // process, so don't combine criteria made in different server processes into one draft.
  key: string;
  origin: "existing" | "new";
  id: string;
  idLocked: boolean; // set when an existing rubric is loaded
  label: string;
  description: string;
  weight: string;
  required: boolean;
  allowNotApplicable: boolean;
} & (
  | { kind: "numeric"; min: string; max: string; step: string; direction: "higher-is-better" | "lower-is-better"; anchors: readonly AnchorDraft[] }
  | { kind: "boolean"; scored: boolean; trueLabel: string; falseLabel: string; trueScore: string; falseScore: string /* and descriptions */ }
  | { kind: "categorical"; scored: boolean; options: readonly OptionDraft[] }
);

interface RubricTestSample { id: string; label: string; content: string }

interface RubricTestResult {
  criteria: readonly { criterionId: string; answer: CriterionAnswer; rationale?: string }[];
}

type RubricBuilderCompletion =
  | { status: "complete" }
  | { status: "invalid"; issues: readonly RubricBuilderIssue[] };

// null when the draft isn't complete, like getRubricScorerDecision.
function getRubricBuilderDecision(value: RubricBuilderValue): Rubric | null;

type RubricRevisionComparison =
  | { status: "invalid"; side: "previous" | "next"; issues: readonly RubricIssue[] }
  | {
      status: "compared";
      comparable: boolean; // false when any breaking change exists
      breakingChanges: readonly RubricRevisionChange[]; // they change what saved scores mean
      nonBreakingChanges: readonly RubricRevisionChange[]; // wording, order, new criteria and the like
    };

interface RubricRevisionChange {
  code: RubricRevisionChangeCode; // "range-changed", "weight-changed", "kind-changed" and so on
  criterionId?: string;
  optionValue?: string;
  scope: "criterion-score" | "aggregate" | "presentation";
  message: string;
}`;

const evalRunSummaryUsage = `"use client";

import { EvalRunSummary, type EvalRun } from "@/components/evalcn/eval-run-summary";

// You decide how errored cases count. It's required, and the block says it in words.
export function RunReport({ run, baseline }: { run: EvalRun; baseline: EvalRun | null }) {
  return (
    <EvalRunSummary
      label="Support-ticket run"
      run={run}
      baseline={baseline}
      erroredCases="count-as-failed"
    />
  );
}

// Duration and cost are metrics you compute. A number metric names its unit and its format.
const run: EvalRun = {
  id: "run-2026-12-12",
  label: "Run 2026-12-12",
  datasetId: "support-tickets-v2",
  counts: { passed: 1012, failed: 150, errored: 48, skipped: 30 },
  metrics: [
    { id: "accuracy", label: "Accuracy", kind: "share", value: 0.83, direction: "higher-is-better" },
    {
      id: "duration",
      label: "Duration per case",
      kind: "number",
      value: 4.2,
      unit: "s",
      direction: "lower-is-better",
      format: (value) => \`\${value.toFixed(1)} s\`,
    },
  ],
};
`;

const evalRunSummaryTypes = `interface EvalRunCounts {
  passed: number; // each count is a whole number of 0 or more
  failed: number;
  errored: number;
  skipped: number;
}

interface EvalRun {
  id: string; // unique, and different from the baseline's
  label: string; // non-empty
  datasetId?: string; // non-empty when given
  counts: EvalRunCounts | null; // null reads "No case counts"
  metrics: readonly EvalRunMetric[];
}

type EvalRunMetric = {
  id: string; // unique within the run
  label: string;
  value: number | null;
  direction: "higher-is-better" | "lower-is-better" | "neutral";
  tolerance?: number;
  methodId?: string; // non-empty when given, e.g. "rubric:helpfulness@3"
} & (
  | { kind: "share"; precision?: number; format?: (value: number) => string }
  | {
      kind: "number";
      format: (value: number) => string;
      unit: string; // non-empty, e.g. "ms", "s", "USD". Compared exactly as given.
    }
);

type ErroredCasePolicy = "count-as-failed" | "exclude";

// Returned by buildEvalRunSummary(). Every figure the block shows comes from it.
type EvalRunSummaryModel =
  | { status: "invalid"; errors: readonly EvalRunConfigError[] }
  | {
      status: "ready";
      run: { cases: number; graded: number; passRate: number | null } | null;
      baseline: { cases: number; graded: number; passRate: number | null } | null;
      hasBaseline: boolean;
      dataset:
        | { status: "no-baseline" }
        | { status: "same"; datasetId: string }
        | { status: "different"; run: string; baseline: string }
        | { status: "not-confirmed" };
      paired: readonly PairedMetric[]; // compare, no-baseline or not-compared, with the reasons
      onlyInBaseline: readonly EvalRunMetric[];
      differentCases: { run: number; baseline: number } | null;
    };`;

const confidenceRatingUsage = `"use client";

import { useState } from "react";

import {
  ConfidenceRating,
  EMPTY_CONFIDENCE_VALUE,
  type ConfidenceRatingDecision,
  type ConfidenceRatingValue,
} from "@/components/evalcn/confidence-rating";

// Form mode, the default: one rating with its own Save button.
export function ReviewConfidence({
  saveRating,
}: {
  saveRating: (decision: ConfidenceRatingDecision) => Promise<void>;
}) {
  const [value, setValue] = useState<ConfidenceRatingValue>(EMPTY_CONFIDENCE_VALUE);

  return (
    <ConfidenceRating
      value={value}
      onValueChange={setValue}
      // A reason is needed at "fair" and below. Name the scale, so ratings
      // made on different scales can be told apart later.
      reason={{ requiredAtOrBelow: "fair" }}
      scaleId="evalcn-confidence-5"
      onSubmit={saveRating}
      onError={(error) => console.error(error)}
    />
  );
}

// Embedded mode, inside a Review Queue item next to a Rubric Scorer. The
// queue owns the one form and the one save. Build one config per item and
// spread it into the component and both helpers, so they can't disagree.
// An item with no draft yet reads as empty, in getCompletion and in
// onComplete alike:
//
//   const ratingConfig = (item) => ({
//     required: item.ratingRequired,
//     reason: { requiredAtOrBelow: "fair" },
//     scaleId: "evalcn-confidence-5",
//   });
//   const rubricFor = (item) => drafts.get(item.id)?.rubric ?? {};
//   const ratingFor = (item) => drafts.get(item.id)?.rating ?? EMPTY_CONFIDENCE_VALUE;
//
//   getCompletion={(item) => {
//     const rubric = getRubricScorerCompletion(item.rubric, rubricFor(item));
//     const rating = getConfidenceRatingCompletion({
//       ...ratingConfig(item),
//       value: ratingFor(item),
//     });
//     return rubric.status === "complete" && rating.status === "complete"
//       ? { complete: true }
//       : { complete: false, message: "Answer the rubric and rate your confidence." };
//   }}
//
//   onComplete={async (item) => {
//     const decision = getConfidenceRatingDecision({
//       ...ratingConfig(item),
//       value: ratingFor(item),
//     });
//     await saveItemRating(item.id, decision);
//   }}
//
//   <ConfidenceRating
//     mode="embedded"
//     {...ratingConfig(item)}
//     value={ratingFor(item)}
//     onValueChange={(rating) => update(item, { rating })}
//     showValidation={context.showValidation}
//     disabled={context.disabled}
//   />
`;

const confidenceRatingTypes = `interface ConfidenceLevel {
  value: string; // unique in the scale, non-empty
  label: string; // non-empty
  description?: string;
}

interface ConfidenceRatingValue {
  level: string | null; // the chosen level's value, or null
  reason: string;
}

type ConfidenceReasonRule =
  | "off"
  | "optional"
  | "required"
  | { requiredAtOrBelow: string }; // a level's value

interface ConfidenceRatingInput {
  scale?: readonly ConfidenceLevel[]; // default DEFAULT_CONFIDENCE_SCALE
  value: ConfidenceRatingValue;
  required?: boolean; // default true
  reason?: ConfidenceReasonRule; // default "optional"
  scaleId?: string; // non-empty when given
}

type ConfidenceRatingCompletion =
  | { status: "complete" }
  | { status: "incomplete"; missing: readonly ("level" | "reason")[] }
  | { status: "invalid"; issues: readonly ConfidenceConfigIssue[] };

// position is 1-based, lowest confidence first. size is the number of levels.
type ConfidenceRatingDecision =
  | { level: string; position: number; size: number; scaleId?: string; reason?: string }
  | { level: null; scaleId?: string };

type ConfidenceConfigIssue =
  | { type: "too-few-levels" }
  | { type: "too-many-levels" }
  | { type: "empty-level-value"; index: number }
  | { type: "duplicate-level-value"; value: string }
  | { type: "empty-level-label"; index: number }
  | { type: "empty-scale-id" }
  | { type: "unknown-reason-level"; value: string }
  | { type: "unknown-level"; value: string };

function getConfidenceRatingCompletion(input: ConfidenceRatingInput): ConfidenceRatingCompletion;
function getConfidenceRatingDecision(input: ConfidenceRatingInput): ConfidenceRatingDecision | null;
function validateConfidenceRating(input: ConfidenceRatingInput): readonly ConfidenceConfigIssue[];
function describeConfidenceIssue(issue: ConfidenceConfigIssue): string;
function isReasonRequired(input: ConfidenceRatingInput): boolean;

const DEFAULT_CONFIDENCE_SCALE: readonly ConfidenceLevel[]; // not, slight, fair, very, certain
const THREE_LEVEL_CONFIDENCE_SCALE: readonly ConfidenceLevel[]; // low, medium, high
const EMPTY_CONFIDENCE_VALUE: ConfidenceRatingValue; // { level: null, reason: "" }
`;

const spanAnnotatorUsage = `"use client";

import { useState } from "react";

import {
  SpanAnnotator,
  type SpanAnnotatorValue,
  type SpanSource,
  type SpanTag,
} from "@/components/evalcn/span-annotator";

const tags: readonly SpanTag[] = [
  { id: "unsupported", label: "Unsupported claim", code: "UNS", marker: "solid" },
  { id: "error", label: "Factual error", code: "ERR", marker: "dashed" },
];

export function ReviewResponse({
  response,
}: {
  response: { id: string; revision: string; text: string };
}) {
  // Key this by response.id and revision, so the spans start over with the text.
  const [spans, setSpans] = useState<SpanAnnotatorValue>([]);

  const source: SpanSource = {
    id: response.id,
    revision: response.revision,
    text: response.text,
    label: "Response",
  };

  return (
    <SpanAnnotator
      source={source}
      tags={tags}
      value={spans}
      onValueChange={setSpans}
      onSubmit={async (decision) => {
        // { sourceId, revision, spans }, with the spans in text order.
        const res = await fetch("/api/annotations", {
          method: "POST",
          body: JSON.stringify(decision),
        });
        // fetch only rejects when the network fails. Throw on an error status
        // too, so the annotator keeps the spans and offers another try.
        if (!res.ok) throw new Error("The annotations weren't saved.");
      }}
    />
  );
}`;

const spanAnnotatorTypes = `type SpanMarker = "solid" | "double" | "dotted" | "dashed" | "wavy";

interface SpanTag {
  id: string;
  label: string;
  code: string; // Short, unique, shown on the highlight and the tag button.
  marker: SpanMarker; // The underline style, so a tag never relies on color.
  description?: string; // Kept with the tag. Not displayed in this release.
}

interface SpanSource {
  id: string;
  text: string; // Plain text, kept exactly as stored.
  revision: string; // Changes whenever text changes.
  label?: string; // The heading. Defaults to "Response".
}

interface Span {
  id: string;
  sourceId: string; // The id of the source the span was made on.
  start: number; // UTF-16 code unit offset, zero-based, inclusive.
  end: number; // UTF-16 code unit offset, exclusive.
  quote: string; // Always text.slice(start, end).
  revision: string; // The revision the offsets were made against.
  tagId: string;
}

type SpanAnnotatorValue = readonly Span[];

interface SpanAnnotatorDecision {
  sourceId: string;
  revision: string;
  spans: readonly Span[]; // Sorted by start, then end, then id.
}

type SpanAnnotatorCompletion =
  | { status: "complete" }
  | { status: "incomplete" } // Only when required is true and no span is tagged.
  | { status: "invalid-config"; issues: readonly SpanConfigIssue[] }
  | { status: "invalid-spans"; issues: readonly SpanIssue[] };

// Returned, as a readonly array, by validateSpanConfig(source, tags).
type SpanConfigIssue =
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

// Returned, as a readonly array, by validateSpans(source, tags, spans).
type SpanIssue =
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
  | { code: "overlap"; spanId: string; otherSpanId: string };`;

export const componentDocs = {
  "pairwise-compare": {
    title: "Pairwise Compare",
    status:
      "Preview. The API may still change before 1.0.",
    summary:
      "Show two responses to the same prompt side by side, highlight where they differ, and collect a reviewer's preference, answers to your own questions and an optional rationale. List many pairs on one page under a single submit button.",
    example: <PairwiseCompareDemo />,
    install: {
      command: installCommand("pairwise-compare"),
      note: (
        <>
          With the default aliases the command writes{" "}
          <code>components/evalcn/pairwise-compare.tsx</code> and adds{" "}
          <code>diff</code> to your dependencies.{" "}
          <InstallNotes name="pairwise-compare" />
        </>
      ),
    },
    usage: {
      code: pairwiseUsage,
      notes: [
        <>
          The component is fully controlled. Your application owns the
          preference, the criteria answers, the rationale and what happens to
          a decision.
        </>,
        <>
          When the pair changes, key the component by the pair id and reset
          or re-associate its answers, so nothing from the previous pair
          carries over.
        </>,
        <>
          Form mode, the default, renders its own <code>&lt;form&gt;</code>{" "}
          and submit button. Do not nest it inside another form.
        </>,
        <>
          Embedded mode (<code>mode=&quot;embedded&quot;</code>) renders a
          named <code>&lt;section&gt;</code> with no form, submit button or
          pending state, so a list of pairs can share one form and one submit
          button of yours. Give each instance its own <code>title</code>.
        </>,
        <>
          <code>getPairwiseCompletion</code> reports what each pair still
          needs, in on-screen order, and <code>getPairwiseDecision</code>{" "}
          builds the decision form mode would submit, or <code>null</code>{" "}
          while the pair is incomplete. Both are pure, and the component uses
          them itself, so your list and the component agree on what complete
          means.
        </>,
        <>
          With criteria, the overall preference stays required. It is the
          headline judgement, labelled &ldquo;Overall&rdquo; and placed after
          the criteria, so reviewers weigh each question before deciding.
        </>,
        <>
          <code>criteria</code>, <code>criteriaValues</code> and{" "}
          <code>onCriteriaValuesChange</code> go together: TypeScript refuses
          any one of them without the others. <code>PairwiseCompareProps</code>{" "}
          and <code>PairwiseCompareEmbeddedProps</code> are therefore unions.
          To wrap the component, build on{" "}
          <code>PairwiseCompareFormModeProps</code> or{" "}
          <code>PairwiseCompareEmbeddedModeProps</code> plus{" "}
          <code>PairwiseCompareCriteriaProps</code>, because{" "}
          <code>Omit</code> on a union loses the link between the three.
        </>,
        <>
          Criterion ids must be unique and not blank. Otherwise{" "}
          <code>getPairwiseCompletion</code> reports them in{" "}
          <code>errors</code>, <code>getPairwiseDecision</code> returns{" "}
          <code>null</code>, and the component shows a configuration error in
          place of the questions, keeps submit disabled and logs the problem
          once with <code>console.error</code> outside production builds.
          Answers are never merged between criteria that share an id.
        </>,
      ],
    },
    props: [
      {
        name: "mode",
        type: '"form" | "embedded"',
        required: false,
        defaultValue: '"form"',
        description: (
          <>
            <code>&quot;form&quot;</code> renders a form with its own submit
            button and calls <code>onSubmit</code>.{" "}
            <code>&quot;embedded&quot;</code> renders a named section with no
            form, submit button, shortcut or pending state, for listing many
            pairs under your own submit button. TypeScript refuses{" "}
            <code>onSubmit</code>, <code>onError</code> and{" "}
            <code>submitting</code> in embedded mode, and{" "}
            <code>showValidation</code> in form mode.
          </>
        ),
      },
      {
        name: "title",
        type: "string",
        required: false,
        defaultValue: '"Compare responses"',
        description: (
          <>
            The heading, which also names the form or section. When set, it
            is added to the names of the response panels (&ldquo;Response A
            Comparison 2 of 3&rdquo;), so give each comparison on a page its
            own title.
          </>
        ),
      },
      {
        name: "prompt",
        type: "string",
        required: false,
        description: "The prompt both responses answer, shown above them.",
      },
      {
        name: "responseA",
        type: "CompareResponse",
        required: true,
        description: (
          <>
            The first response. Its <code>id</code> is returned as{" "}
            <code>responseAId</code>.
          </>
        ),
      },
      {
        name: "responseB",
        type: "CompareResponse",
        required: true,
        description: (
          <>
            The second response. Its <code>id</code> is returned as{" "}
            <code>responseBId</code>.
          </>
        ),
      },
      {
        name: "value",
        type: "Preference | null",
        required: true,
        description: (
          <>
            The overall preference: <code>&quot;a&quot;</code>,{" "}
            <code>&quot;b&quot;</code>, <code>&quot;tie&quot;</code> or{" "}
            <code>&quot;neither&quot;</code>, and <code>null</code> before a
            choice. Always required for a complete evaluation.
          </>
        ),
      },
      {
        name: "onValueChange",
        type: "(value: Preference | null) => void",
        required: true,
        description: "Called when the reviewer picks an overall preference.",
      },
      {
        name: "rationale",
        type: "string",
        required: true,
        description: "The current rationale text.",
      },
      {
        name: "onRationaleChange",
        type: "(value: string) => void",
        required: true,
        description: "Called on every edit to the rationale.",
      },
      {
        name: "criteria",
        type: "readonly PairwiseCriterion[]",
        required: false,
        description: (
          <>
            Questions about the pair, such as accuracy or tone. Each renders
            below the responses as its own radio group with the same four
            choices, before the overall preference. A criterion is required
            unless it sets <code>required: false</code>. Ids must be unique,
            not blank and stable: they key the answers and the decision.
            Repeated or blank ids show a configuration error instead of the
            questions. Requires <code>criteriaValues</code> and{" "}
            <code>onCriteriaValuesChange</code>.
          </>
        ),
      },
      {
        name: "criteriaValues",
        type: "Readonly<Record<string, Preference | null>>",
        required: false,
        description: (
          <>
            Required with <code>criteria</code>, and refused without it. The
            answer to each criterion, keyed by criterion id. A missing key
            means no answer, the same as <code>null</code>; keys for other
            ids are ignored.
          </>
        ),
      },
      {
        name: "onCriteriaValuesChange",
        type: "(next: Record<string, Preference | null>) => void",
        required: false,
        description: (
          <>
            Required with <code>criteria</code>, and refused without it.
            Called with a new object holding every key of{" "}
            <code>criteriaValues</code> plus the changed one, which is{" "}
            <code>null</code> when the reviewer clears an optional criterion.
            The object you passed is never mutated.
          </>
        ),
      },
      {
        name: "onSubmit",
        type: "(decision: PairwiseDecision) => void | Promise<void>",
        required: true,
        description: (
          <>
            Form mode only. Called with the decision once the overall
            preference, every required criterion and, if required, the
            rationale are in. The rationale is trimmed and left out when
            empty. It may return a promise: further submits are ignored while
            it is pending, and if it rejects, an error message appears and the
            form stays usable for a retry. Return the promise, so the component
            knows when the save finished and gives focus back. If you return
            nothing and drive <code>submitting</code> yourself, focus may not
            come back.
          </>
        ),
      },
      {
        name: "onError",
        type: "(error: unknown) => void",
        required: false,
        description: (
          <>
            Form mode only. Called with the error when <code>onSubmit</code>{" "}
            throws or its promise rejects, so you can log or report it. The
            form recovers first; an exception thrown here is reported, never
            rethrown.
          </>
        ),
      },
      {
        name: "submitting",
        type: "boolean",
        required: false,
        defaultValue: "false",
        description: (
          <>
            Form mode only. Shows the pending state from outside, for example
            while your own request runs. Controls are disabled while it is
            true, and a failed submission&apos;s error message waits until it
            clears.
          </>
        ),
      },
      {
        name: "showValidation",
        type: "boolean",
        required: false,
        defaultValue: "false",
        description: (
          <>
            Embedded mode only. Marks each unanswered required question, and
            a required rationale left blank, with <code>aria-invalid</code>{" "}
            and a visible message. Set it after a submit attempt finds the
            pair incomplete.
          </>
        ),
      },
      {
        name: "blind",
        type: "boolean",
        required: false,
        defaultValue: "false",
        description:
          "Hides response labels on screen. Presentation only; see known limitations.",
      },
      {
        name: "showDiff",
        type: "boolean",
        required: false,
        defaultValue: "false",
        description:
          "Highlights the text that differs between the responses and gives it a dotted underline. A note above the responses says that differences do not indicate correctness.",
      },
      {
        name: "requireRationale",
        type: "boolean",
        required: false,
        defaultValue: "false",
        description: "Requires a non-empty rationale for a complete evaluation.",
      },
      {
        name: "layout",
        type: '"side-by-side" | "stacked" | "auto"',
        required: false,
        defaultValue: '"auto"',
        description: (
          <>
            How the responses are arranged, decided by the width of the
            component&apos;s container. <code>&quot;auto&quot;</code> stacks
            them below 42rem. <code>&quot;side-by-side&quot;</code> still
            stacks below 32rem, where two columns would be too narrow to
            read. <code>&quot;stacked&quot;</code> always stacks.
          </>
        ),
      },
      {
        name: "disabled",
        type: "boolean",
        required: false,
        defaultValue: "false",
        description:
          "Disables every control. In embedded mode, use it while your list is saving.",
      },
      {
        name: "className",
        type: "string",
        required: false,
        description: "Extra classes for the root element.",
      },
    ],
    types: pairwiseTypes,
    // Literal copies of the exported constants: a server component cannot
    // read values exported from a "use client" module.
    constants: [
      {
        name: "DIFF_WORD_LIMIT",
        value: "20,000",
        description:
          "Largest combined length of both responses, in UTF-16 code units, that is compared word by word.",
      },
      {
        name: "DIFF_LINE_LIMIT",
        value: "200,000",
        description:
          "Largest combined length that is compared at all. Pairs between the two limits are compared line by line.",
      },
      {
        name: "DIFF_TIMEOUT_MS",
        value: "50",
        description:
          "Time budget, in milliseconds, for one comparison. A slower comparison is abandoned and the responses render without differences.",
      },
    ],
    keyboard: {
      rows: [
        {
          keys: [["Tab"], ["Shift", "Tab"]],
          action:
            "Moves to the next or previous control. Each radio group, one per question plus the overall preference, is a single stop. An answered optional question adds its Clear answer button after its choices.",
        },
        {
          keys: [["Arrow keys"]],
          action:
            "Moves within the current radio group. As in any native radio group, the choice reached is selected.",
        },
        {
          keys: [["Space"]],
          action: "Selects the focused choice.",
        },
        {
          keys: [["Enter"], ["Space"]],
          action:
            "On Clear answer: returns that optional question to unanswered and moves focus to its first choice.",
        },
        {
          keys: [
            ["Ctrl", "Enter"],
            ["Cmd", "Enter"],
          ],
          action:
            "Form mode: submits, when focus is inside the component and every required answer is in. A held key, plain Enter included, submits once. Embedded mode has no shortcut.",
        },
      ],
      note: "Input method (IME) composition is never intercepted: while a composition is in progress, every key goes to the input method.",
    },
    states: [
      {
        id: "empty-response",
        title: "Empty response",
        description:
          "One response is an empty string. It reads \"Empty response\" in words, and the pair can still be compared.",
        example: <PairwiseEmptyResponseState />,
      },
      {
        id: "invalid-criteria",
        title: "Invalid criteria",
        description:
          "Two questions share one id. The component shows an alert that says why and doesn't show the questions, so it never reads as a valid form.",
        example: <PairwiseInvalidCriteriaState />,
      },
      {
        id: "rejected-submit",
        title: "Rejected submit",
        description:
          "Your onSubmit rejects. The component shows an alert, keeps the choice and lets the reviewer try again.",
        example: <PairwiseRejectedSubmitState />,
      },
      {
        id: "narrow",
        title: "Narrow container",
        description:
          "The layout follows the container's width, not the viewport's. This one sits in a 320px box.",
        example: <PairwiseNarrowState />,
      },
      {
        id: "blind",
        title: "Blind comparison",
        description:
          "With blind set, the panels read Response A and Response B and no model labels show. This hides the labels on screen only; it isn't a security boundary.",
        example: <PairwiseBlindState />,
      },
    ],
    accessibility: [
      <>
        The overall preference and each criterion are native radio groups,
        each a <code>&lt;fieldset&gt;</code> with a legend. A
        criterion&apos;s description is attached with{" "}
        <code>aria-describedby</code>. Radio names and ids come from{" "}
        <code>useId</code>, so instances on one page never share a group.
      </>,
      <>
        Differences are marked with <code>&lt;mark&gt;</code> plus visually
        hidden &ldquo;(differs)&rdquo; text, because a highlight alone is not
        announced. A status line reports how many differences were found.
      </>,
      <>
        An answered optional criterion shows a text button, &ldquo;Clear
        answer&rdquo;, whose accessible name adds the criterion (&ldquo;Clear
        answer for Tone&rdquo;). It is a <code>type=&quot;button&quot;</code>,
        so it never submits a surrounding form, and after clearing, focus
        moves to the group&apos;s first choice instead of the page. It is
        hidden while the component is disabled or submitting.
      </>,
      "In form mode, after a submit, focus returns to the submit button if disabling the controls took it away, or to the heading when submit is off because the answers were cleared.",
      "Submission errors in form mode appear in an alert. So does a configuration error for repeated or blank criterion ids, in place of the questions.",
      <>
        In embedded mode the root is a <code>&lt;section&gt;</code> named by
        its title. With <code>showValidation</code>, each unanswered required
        group and a blank required rationale get{" "}
        <code>aria-invalid=&quot;true&quot;</code> and a visible text message
        linked with <code>aria-describedby</code>; a thicker left border
        marks the group too, so color is never the only cue.
      </>,
      <>
        Option and rationale boundaries use the <code>--input</code> token.
        On this site it measures 3.78:1 (light) and 3.93:1 (dark) against
        the background, above the 3:1 that WCAG 1.4.11 asks of control
        boundaries. Stock shadcn neutral sets <code>--input</code> to about
        1.3:1 (light) and 1.5:1 (dark), so raise it in your theme.
      </>,
      "The layout follows the width of the component's container, not the viewport, so it adapts inside sidebars and split panes.",
      "The target is WCAG 2.2 AA. evalcn makes no conformance claim until manual testing with assistive technology has been carried out and logged.",
    ],
    motion: "This component doesn't animate.",
    appResponsibilities: [
      "Keep model identities out of the browser when a review has to be truly blind. Hiding a label only hides it on screen; the name is still in the page data, so send the reviewer neutral ids and keep the mapping on your server.",
      "Choose the order the two responses appear in, and record it. The component never shuffles them.",
      "Give each comparison its own title when several share a page, so the response panels get distinct names.",
      "Save the decision, and decide what a failed save means for the reviewer. The component keeps the answers and shows an error; retries and drafts are up to you.",
      <>
        Set the page language with <code>&lt;html lang&gt;</code>, so screen
        readers pronounce the responses correctly.
      </>,
    ],
    limitations: [
      <>
        Blind mode is presentation-only. Labels passed as props still reach
        the browser, so a truly blind evaluation must not send model
        identities to the client at all.
      </>,
      <>
        State does not reset on its own when the pair changes. Key the
        component by the pair id and reset or re-associate the controlled
        answers.
      </>,
      <>
        In form mode it renders a <code>&lt;form&gt;</code> and must not be
        nested in another form. Embedded mode has no form, so it can be.
      </>,
      <>
        Embedded mode has no submit, pending or error state of its own, and
        never shows validation unless you set <code>showValidation</code>.
        Your list owns submission, saving and error messages.
      </>,
      <>
        Every criterion uses the same four choices as the overall preference.
        There is no per-criterion rationale or numeric scale.
      </>,
      <>
        Heading levels are fixed: the title is an <code>&lt;h2&gt;</code> and
        each response panel an <code>&lt;h3&gt;</code>.
      </>,
      "Responses render as plain text. Markdown and HTML are shown literally, never parsed.",
      <>
        Differences are computed word by word up to 20,000 combined
        characters, line by line up to 200,000, and not at all above that.
        Each comparison has a 50&nbsp;ms budget. When differences are not
        shown, the original text renders with a short notice.
      </>,
      earlyInputLimitation,
      earlySubmitLimitation,
    ],
  },
  "rubric-scorer": {
    title: "Rubric Scorer",
    status:
      "Preview. The API may still change before 1.0.",
    summary:
      "A reviewer completes an existing rubric: anchored numeric, boolean and categorical criteria, N/A and optional answers, a rationale per criterion, and a deterministic weighted aggregate.",
    example: <RubricScorerDemo />,
    install: {
      command: installCommand("rubric-scorer"),
      note: (
        <>
          With the default aliases the command writes{" "}
          <code>components/evalcn/rubric-scorer.tsx</code> and{" "}
          <code>components/evalcn/rubric-scorer-scoring.ts</code>. It adds no
          dependencies beyond the shadcn <code>utils</code> helper.{" "}
          <InstallNotes name="rubric-scorer" />
        </>
      ),
    },
    usage: {
      code: rubricScorerUsage,
      notes: [
        <>
          The component is fully controlled. Your application owns the value
          and what happens to a submitted decision. The submit payload is{" "}
          <code>getRubricScorerDecision(rubric, value, {"{"} responseId {"}"})</code>
          , the same call you can make yourself.
        </>,
        <>
          The scoring functions live in{" "}
          <code>rubric-scorer-scoring.ts</code>, which has no React and no{" "}
          <code>&quot;use client&quot;</code>, so a server route can validate
          and score with the same logic.
        </>,
        <>
          Form mode renders its own <code>&lt;form&gt;</code>. In embedded
          mode there is no form and no submit button: the outer component owns
          the single form.
        </>,
        <>
          When the response changes, key the component by the response id and
          reset the value.
        </>,
      ],
    },
    props: [
      {
        name: "rubric",
        type: "Rubric",
        required: true,
        description:
          "The rubric to complete. An invalid rubric is rejected: the component lists every reason and renders no inputs.",
      },
      {
        name: "value",
        type: "RubricScorerValue",
        required: true,
        description: (
          <>
            The answers and rationales, keyed by criterion id. Start with{" "}
            <code>{"{}"}</code>.
          </>
        ),
      },
      {
        name: "onValueChange",
        type: "(value: RubricScorerValue) => void",
        required: true,
        description: "Called with the next value on every change.",
      },
      {
        name: "mode",
        type: '"form" | "embedded"',
        required: false,
        defaultValue: '"form"',
        description:
          "Form mode owns the form and submit. Embedded mode renders the criteria only.",
      },
      {
        name: "onSubmit",
        type: "(decision: RubricScorerDecision) => void | Promise<void>",
        required: true,
        description:
          "Form mode only. Called once with the decision when the rubric is complete. Return the promise from onSubmit, so the component knows when and whether the save finished. Then it says \"Scores submitted.\" and gives focus back. If it returns nothing and you drive submitting yourself, the success message never shows and focus may not come back.",
      },
      {
        name: "onError",
        type: "(error: unknown) => void",
        required: false,
        description:
          "Form mode only. Called when onSubmit rejects. The value is kept.",
      },
      {
        name: "submitting",
        type: "boolean",
        required: false,
        description:
          "Form mode only. Shows a pending state from outside and disables the controls. While it is true, a failed submit's error message stays hidden until it clears.",
      },
      {
        name: "showValidation",
        type: "boolean",
        required: false,
        defaultValue: "false",
        description:
          'Embedded mode only. Marks each unscored required criterion "Required, not scored".',
      },
      {
        name: "response",
        type: "{ id: string; content: string; label?: string }",
        required: false,
        description:
          "The response being scored, shown as plain text. Its id is carried into the decision.",
      },
      {
        name: "prompt",
        type: "string",
        required: false,
        description: "The prompt the response answers.",
      },
      {
        name: "disabled",
        type: "boolean",
        required: false,
        description: "Disables every control.",
      },
      {
        name: "className",
        type: "string",
        required: false,
        description: "Extra classes for the root element.",
      },
    ],
    types: rubricScorerTypes,
    keyboard: {
      rows: [
        {
          keys: [["Tab"], ["Shift", "Tab"]],
          action: "Moves to the next or previous control.",
        },
        {
          keys: [["Arrow keys"]],
          action:
            "Moves within a criterion's radio group. The answer reached is selected.",
        },
        {
          keys: [
            ["Ctrl", "Enter"],
            ["Cmd", "Enter"],
          ],
          action:
            "Submits in form mode, when focus is inside the component and the rubric is complete. A held key, plain Enter included, submits once.",
        },
      ],
      note: "Input method (IME) composition is never intercepted.",
    },
    states: [
      {
        id: "invalid-rubric",
        title: "Invalid rubric",
        description:
          "This rubric has a max below its min and a repeated id. The component lists every reason and shows no inputs. It never repairs the rubric.",
        example: <RubricInvalidRubricState />,
      },
      {
        id: "rejected-submit",
        title: "Rejected submit",
        description:
          "Your onSubmit rejects. The component shows an alert, keeps every answer and lets the reviewer try again.",
        example: <RubricRejectedSubmitState />,
      },
      {
        id: "provisional-result",
        title: "Provisional result",
        description:
          "A required criterion is still unscored, so the aggregate says it is provisional, in words.",
        example: <RubricProvisionalResultState />,
      },
      {
        id: "read-only-result",
        title: "Read-only result",
        description:
          "Every required criterion is answered. RubricScorerResult shows the answers and the aggregate, with nothing to edit.",
        example: <RubricReadOnlyResultState />,
      },
      {
        id: "narrow",
        title: "Narrow container",
        description:
          "The layout follows the container's width, not the viewport's. This one sits in a 320px box.",
        example: <RubricNarrowState />,
      },
    ],
    accessibility: [
      <>
        Each criterion is a <code>&lt;fieldset&gt;</code> with a legend that
        says whether it is required or optional. Answers are native radios or a
        native number input, with anchor descriptions as visible text.
      </>,
      "Aggregate, provisional state, missing results and unmapped criteria are all stated in words. A missing aggregate reads as \"No result\", never as a number.",
      "Submission errors and rubric problems appear in an alert. While a submit is pending, the error is hidden, so it never shares the screen with \"Submitting...\".",
      "A message about an answer, such as \"Required, not scored\", is linked to the criterion's radio group or number input, which is also marked invalid.",
      "Text in a number input that isn't a number, such as \"1e\", shows \"Enter a number.\" under it, linked to the input, and the input is marked invalid. In form mode the browser blocks the submit. In embedded mode the answer counts as unscored, so an optional one can be saved without it. Clear answer removes the text.",
      "After a submit, focus returns to the submit button if disabling the controls took it away, or to the heading when submit is off because the answers were cleared.",
      "Each optional criterion has its own Clear answer button, and the criterion's label is part of its accessible name, such as \"Clear answer for Tone\".",
      "The layout follows the width of the component's container, not the viewport.",
      "The target is WCAG 2.2 AA. evalcn makes no conformance claim until manual testing with assistive technology has been carried out and logged.",
    ],
    motion: "This component doesn't animate.",
    appResponsibilities: [
      "Validate the rubric before it reaches a reviewer. The component refuses an invalid rubric and says why, but it can't fix your data.",
      "When you reset the value to {} for something new, also change the response id or give the scorer a new key. Text that isn't a number, such as \"1e\", never reaches the value, so resetting the value alone leaves it in the input.",
      "Give each rubric its own title when you show more than one scorer on a page. Each scorer is named after its rubric: a form in form mode, a group in embedded mode and a region in the read-only result. Two with the same name are hard to tell apart with a screen reader.",
      "Save the decision, and decide what a failed save means for the reviewer. The component keeps the answers and shows an error; retries and drafts are up to you.",
      <>
        Set the page language with <code>&lt;html lang&gt;</code>, so screen
        readers pronounce the text correctly.
      </>,
    ],
    limitations: [
      <>
        An invalid rubric is never repaired. A score outside its range, or a
        categorical answer with no matching option, is reported and withholds
        the aggregate. Nothing is clamped or skipped.
      </>,
      <>
        Boolean and categorical criteria join the aggregate only through an
        explicit score mapping in the rubric. Without one they are recorded
        and left out.
      </>,
      <>
        The rubric is completed here, not built. Rubric building is a separate
        component.
      </>,
      <>
        From 0.7.0, labels on criteria, anchors, options and Yes / No labels
        must not be empty. A rubric that left one blank used to render a
        control with no name, or a choice named only by its number. It&apos;s now rejected with{" "}
        <code>empty-label</code>.
      </>,
      "Two scorers with the same rubric label on one page repeat the form landmark's name (axe reports landmark-unique), so give each scorer on a page a distinct rubric label.",
      "Responses render as plain text. Markdown and HTML are shown literally, never parsed.",
      <>
        A numeric criterion shows radios only when its steps land exactly on
        min and max, with at most 11 choices. Otherwise it shows a number
        input. <code>step</code> is a hint for the choices and is never
        validated, so the number input accepts any value in range, including
        inside a parent form that uses native validation.
      </>,
      <>
        The value is yours, so the scorer never drops answers from it. If the
        rubric changes and the value still holds an answer for a criterion it
        no longer has, the scorer shows an alert and withholds the aggregate
        until you remove that answer from the value.
      </>,
      earlyInputLimitation,
      earlySubmitLimitation,
    ],
  },
  "review-queue": {
    title: "Review Queue",
    status:
      "Preview. The API may still change before 1.0.",
    summary:
      "Work through a batch of items one at a time: save each judgment against its own item, skip, flag for a second opinion, undo local moves and keep unsaved drafts safe. Generic over the item, and it renders whatever you give it.",
    example: <ReviewQueueDemo />,
    install: {
      command: installCommand("review-queue"),
      note: (
        <>
          With the default aliases the command writes{" "}
          <code>components/evalcn/review-queue.tsx</code> and{" "}
          <code>components/evalcn/review-queue-state.ts</code>. It adds no
          dependencies beyond the shadcn <code>utils</code> helper.{" "}
          <InstallNotes name="review-queue" />
        </>
      ),
    },
    usage: {
      code: reviewQueueUsage,
      notes: [
        <>
          Your application owns the items, the active id, the statuses and the
          flags. The queue never stores them; it reports changes through{" "}
          <code>onActiveIdChange</code>, <code>onSkip</code> and{" "}
          <code>onFlaggedChange</code>, and you update your state.
        </>,
        <>
          <code>renderItem</code> draws the active item, so the queue works
          with any kind of item. To judge a pair, render{" "}
          <code>PairwiseCompare</code> in embedded mode and keep a draft per
          item id; build <code>getCompletion</code> and the saved payload from{" "}
          <code>getPairwiseCompletion</code> and{" "}
          <code>getPairwiseDecision</code>. Rubric Scorer works the same way.
        </>,
        <>
          The queue owns the single <code>&lt;form&gt;</code> and its save
          button. Do not render a form inside <code>renderItem</code>; use the
          embedded mode of the component you place there.
        </>,
        <>
          A documented deviation from the shared API conventions: there is no{" "}
          <code>mode</code> prop and no <code>getReviewQueueDecision</code>.
          The queue is always the outer component that owns the form, and the
          judgment payload belongs to the embedded component, so the queue has
          no decision of its own.
        </>,
        <>
          <code>onComplete</code> receives the item it was started for. A save
          that resolves after the active item changed, even if it changed back,
          never moves the queue. Neither does one that resolves after the
          reviewer asked to move, even if you have not applied that move yet,
          so the move they asked for is the one that happens. The queue
          advances only from the saved item to the one after it. Set the
          item&apos;s status to <code>completed</code> in your own state when
          the save resolves.
        </>,
        <>
          Flags are independent of status. A flagged item can be pending,
          skipped or completed, and flagging never changes the status.
        </>,
        <>
          Undo reverts the last local action: navigation, skip or flag. It
          also steps back over a save: it returns to the saved item and
          reports the action <code>&quot;complete&quot;</code>. Each undo calls{" "}
          <code>onUndo</code> with the item id and the action, and never
          assumes your backend reverted anything. Clearing a skipped status, or
          deciding what to do about a saved judgment, is up to you.
        </>,
        <>
          A save joins the undo history when it resolves, not when it starts.
          So a save that resolves after the reviewer has moved on sits above
          that move: save item 1, go to item 2, and once the save resolves,
          Undo goes back to item 1 and reports{" "}
          <code>&quot;complete&quot;</code>, not{" "}
          <code>&quot;navigate&quot;</code>.
        </>,
        <>
          Two helpers use the same logic as the queue.{" "}
          <code>getReviewQueueCompletion({"{"} items, statuses {"}"})</code>{" "}
          returns the counts behind the progress line,{" "}
          <code>{"{"} complete, total, completed, skipped, pending {"}"}</code>
          . <code>complete</code> is true only when every item is completed,
          so a skipped item keeps the queue incomplete.{" "}
          <code>validateReviewQueue({"{"} items, activeId, shortcuts {"}"})</code>{" "}
          returns the configuration errors the queue would show in its alert,
          as typed objects, and an empty array when the configuration is
          valid.
        </>,
        <>
          Both helpers live in <code>review-queue-state.ts</code>, which has no
          React and no <code>&quot;use client&quot;</code>. In a Server
          Component, import them from <code>review-queue-state</code>, not from{" "}
          <code>review-queue</code>. <code>review-queue</code> re-exports them,
          but it is a client module, and calling a function imported from it
          on the server fails when the page prerenders.
        </>,
      ],
    },
    props: [
      {
        name: "label",
        type: "string",
        required: true,
        description:
          "Names the queue's form and the item region. The region's name is this label followed by the position, such as \"Support replies: Item 2 of 5\".",
      },
      {
        name: "items",
        type: "readonly T[]",
        required: true,
        description: (
          <>
            The items, each with a stable, unique, non-empty string{" "}
            <code>id</code>. Duplicate or empty ids are rejected with an alert
            that says why.
          </>
        ),
      },
      {
        name: "activeId",
        type: "string | null",
        required: true,
        description:
          "The id of the item shown. It must be the id of an item, or null.",
      },
      {
        name: "onActiveIdChange",
        type: "(id: string, reason: ReviewNavigationReason) => void",
        required: true,
        description: "Called when the reviewer or a save moves the queue.",
      },
      {
        name: "statuses",
        type: "ReviewStatuses",
        required: true,
        description:
          'Status by item id. A missing entry means "pending".',
      },
      {
        name: "renderItem",
        type: "(item: T, context: ReviewItemContext) => ReactNode",
        required: true,
        description:
          "Renders the active item. The context carries its position, status, flag, saving state, showValidation and disabled.",
      },
      {
        name: "getCompletion",
        type: "(item: T) => ReviewCompletion",
        required: true,
        description:
          "Decides whether the active item may be saved. An incomplete item shows its message and is not saved.",
      },
      {
        name: "onComplete",
        type: "(item: T) => void | Promise<void>",
        required: true,
        description:
          "Saves the item. One save per item can be in flight. A rejection keeps the draft and the active item.",
      },
      {
        name: "onError",
        type: "(error: unknown, itemId: string) => void",
        required: false,
        description: "Called when onComplete rejects.",
      },
      {
        name: "flagged",
        type: "readonly string[]",
        required: false,
        description: (
          <>
            Ids of flagged items. Pass it together with{" "}
            <code>onFlaggedChange</code>; one without the other does not
            compile.
          </>
        ),
      },
      {
        name: "onFlaggedChange",
        type: "(id: string, flagged: boolean) => void",
        required: false,
        description: "Called when a flag is set or cleared. Shows the flag button.",
      },
      {
        name: "onSkip",
        type: "(id: string) => void",
        required: false,
        description:
          "Called when the reviewer skips an item. Shows the skip button. Mark the item skipped in your statuses.",
      },
      {
        name: "onUndo",
        type: "(entry: ReviewUndoEntry) => void",
        required: false,
        description:
          "Called after a local undo, with the item id and the action reverted.",
      },
      {
        name: "isDirty",
        type: "(item: T) => boolean",
        required: false,
        description:
          "Whether the item has an unsaved draft. When true, leaving the item asks the reviewer to keep or discard it first. Leaving an item whose save is in flight never asks, because that draft is the one being saved.",
      },
      {
        name: "onDraftDiscard",
        type: "(itemId: string) => void",
        required: false,
        description:
          "Called when the reviewer chooses to discard a draft. Never called for an item whose save is in flight.",
      },
      {
        name: "shortcuts",
        type: "boolean | ReviewShortcuts",
        required: false,
        defaultValue: "false",
        description:
          "Turns the single-key shortcuts on, or remaps them. Set an action to null to turn it off.",
      },
      {
        name: "submitting",
        type: "boolean",
        required: false,
        description: "Shows a pending state from outside and disables the controls.",
      },
      {
        name: "disabled",
        type: "boolean",
        required: false,
        description: "Disables every control.",
      },
      {
        name: "className",
        type: "string",
        required: false,
        description: "Extra classes for the root element.",
      },
    ],
    types: reviewQueueTypes,
    constants: [
      {
        name: "DEFAULT_REVIEW_SHORTCUTS",
        value: '{ next: "j", previous: "k", skip: "s", flag: "f", undo: "z" }',
        description: "The keys used when shortcuts is true.",
      },
    ],
    keyboard: {
      rows: [
        {
          keys: [["Tab"], ["Shift", "Tab"]],
          action:
            "Moves through the toolbar, the active item, the save button and then the item list. An open unsaved-draft confirmation comes right after the toolbar.",
        },
        {
          keys: [
            ["Ctrl", "Enter"],
            ["Cmd", "Enter"],
          ],
          action:
            "Saves the active item when focus is inside the queue's form: in the item or on the save button. It works from a text field. It does nothing from the toolbar or the item list. Holding the keys down saves once, and Ctrl+Alt+Enter and Ctrl+Shift+Enter do nothing.",
        },
        {
          keys: [["J"], ["K"], ["S"], ["F"], ["Z"]],
          action:
            "Next, previous, skip, flag and undo. Only when shortcuts is on, only while focus is inside the queue, and never while typing in a text field. Holding a key down does not repeat the action.",
        },
      ],
      note: "Shortcuts are off by default and can be remapped or switched off per action. Input method (IME) composition and browser shortcuts are never intercepted.",
    },
    states: [
      {
        id: "empty",
        title: "Empty queue",
        description:
          "There are no items. The queue says so in words and has nothing to save.",
        example: <ReviewQueueEmptyState />,
      },
      {
        id: "invalid-configuration",
        title: "Invalid configuration",
        description:
          "Two items share one id. The queue shows an alert that says why and doesn't show the item, so it never reads as a working queue.",
        example: <ReviewQueueInvalidState />,
      },
      {
        id: "rejected-save",
        title: "Rejected save",
        description:
          "Your onComplete rejects. The queue shows an alert, keeps the answers and stays on the same item, so the reviewer can try again.",
        example: <ReviewQueueRejectedSaveState />,
      },
      {
        id: "finished",
        title: "Finished queue",
        description:
          "Every item is completed. The queue says \"All items reviewed.\" in words.",
        example: <ReviewQueueFinishedState />,
      },
      {
        id: "narrow",
        title: "Narrow container",
        description:
          "The layout follows the container's width, not the viewport's. This one sits in a 320px box.",
        example: <ReviewQueueNarrowState />,
      },
    ],
    accessibility: [
      <>
        The queue is one native <code>&lt;form&gt;</code> with a label. Position,
        status and flags are written as text, never shown by color alone.
      </>,
      "The item list is a disclosure with native buttons, and each item reads its status, its flag and a failed save in words.",
      "The active item is a labelled region named with the queue's label and its position, such as \"Support replies: Item 2 of 5\". Give each queue its own label when several share a page, so each region has a distinct name.",
      "Progress, saves and \"All items reviewed.\" are announced in a polite live region. A failed save for the active item, an incomplete item and a configuration error appear in an alert. A save that fails after the reviewer has moved to another item is announced in the live region instead (\"Item 2 was not saved.\"), and that item reads \"not saved\" in the item list until a save for it succeeds.",
      "Leaving an item with an unsaved draft opens a confirmation that returns focus to where it came from. If the move can no longer happen when the reviewer chooses Discard changes, for example because its target left the list, the draft is kept and the live region says \"That move is no longer available, so your draft was kept.\"",
      "When a save or a navigation changes the active item, focus is put back on the item or the save button instead of being dropped to the page. When a toolbar button disables itself, as Next does on the last item, focus goes to the item.",
      "The alert that says an item is not complete follows the answers: it names only what is still missing, and goes away once the item is complete.",
      "The layout follows the width of the component's container, not the viewport.",
      "The target is WCAG 2.2 AA. evalcn makes no conformance claim until manual testing with assistive technology has been carried out and logged.",
    ],
    motion: "This component doesn't animate.",
    appResponsibilities: [
      "Save each item's status and judgment yourself. The queue only reports what happened through its callbacks, and it keeps no record of its own.",
      "Decide what undoing a saved judgment means. The queue tells you with onUndo and never assumes your backend reverted anything.",
      "Keep model identities out of the browser when a review has to be truly blind. Hiding a label doesn't hide it from the page data.",
      "Keep drafts if you want them kept. The queue warns before a reviewer leaves one, but it never stores or restores it.",
      <>
        Set the page language with <code>&lt;html lang&gt;</code>, so screen
        readers pronounce the text correctly.
      </>,
    ],
    limitations: [
      "No virtualization. A list of a few thousand items renders in full, so page or window very large batches yourself.",
      "The item list is a disclosure, not a sidebar. It expands below the active item instead of staying beside it.",
      "Drafts belong to you, so the queue can only warn about them. It asks before the reviewer leaves an unsaved draft when you pass isDirty, and it never stores or restores a draft.",
      "Undo is local. It reverses navigation, skip and flag, steps back over a save, and reports each through onUndo. Undoing a judgment that is already saved is your decision. A save joins the undo history when it resolves, so a save that finishes in the background comes before a later move in the undo order.",
      <>
        Shortcuts stand aside for native text fields and contenteditable
        regions only. A custom widget with <code>role=&quot;textbox&quot;</code>{" "}
        or <code>role=&quot;combobox&quot;</code> inside{" "}
        <code>renderItem</code> is not detected as a text field, so letters
        typed into it can trigger queue actions. Turn shortcuts off, or use
        native fields.
      </>,
      <>
        Shortcut keys should be single printable characters. The queue does
        not check this: a multi-character key such as{" "}
        <code>&quot;ArrowDown&quot;</code>, or <code>&quot; &quot;</code>{" "}
        (Space), would take over a key that native controls inside the queue
        rely on.
      </>,
      "Invalid configuration is rejected, not repaired: duplicate or empty item ids, an active id that is not an item, and conflicting shortcut keys each show an alert that says why.",
      "Items render as whatever your renderItem returns. Treat model-generated text as untrusted and render it as plain text.",
      <>
        On a page rendered on the server, what a person types into your own
        fields before React has loaded isn&apos;t reported to you. A field whose
        value you control loses it at the next update. To rule it out, pass{" "}
        <code>disabled</code> until React has loaded, and pass{" "}
        <code>context.disabled</code> on to your fields.
      </>,
    ],
  },
  "human-review-workbench": {
    title: "Human Review Workbench",
    status:
      "Preview. The API may still change before 1.0.",
    summary:
      "A block that puts Review Queue, Pairwise Compare and Rubric Scorer together. One queue holds pairs and rubric items, each is judged in place, and one button saves it.",
    example: <HumanReviewWorkbenchDemo />,
    install: {
      command: installCommand("human-review-workbench"),
      note: (
        <>
          With the default aliases the command writes six files into{" "}
          <code>components/evalcn/</code>:{" "}
          <code>human-review-workbench.tsx</code>,{" "}
          <code>review-queue.tsx</code>, <code>review-queue-state.ts</code>,{" "}
          <code>pairwise-compare.tsx</code>, <code>rubric-scorer.tsx</code> and{" "}
          <code>rubric-scorer-scoring.ts</code>. It adds the{" "}
          <code>diff</code> package, which Pairwise Compare uses, and the shadcn{" "}
          <code>utils</code> helper. If you installed one of those components
          already, shadcn skips each file that matches what the block
          installs. It asks before overwriting a file that differs, such as
          one you&apos;ve edited, and <code>--overwrite</code> replaces it
          without asking. The workbench needs the versions it ships with: if
          you keep your own copy, the workbench imports that copy instead.{" "}
          <InstallNotes name="human-review-workbench" />
        </>
      ),
    },
    usage: {
      code: workbenchUsage,
      notes: [
        <>
          Your application owns the items, the active id, the statuses and the
          flags, as it does with Review Queue. The workbench reports changes
          through <code>onActiveIdChange</code>, <code>onSkip</code> and{" "}
          <code>onFlaggedChange</code>, and you update your state.
        </>,
        <>
          Each item says what it is with <code>kind</code>:{" "}
          <code>&quot;pairwise&quot;</code> or <code>&quot;rubric&quot;</code>.
          A pair carries its two responses and, if you want them, criteria. A
          rubric item carries one response and its rubric.
        </>,
        <>
          Every item also carries a <code>revision</code>, a non-blank string
          that names this version of its content. Change it whenever the
          prompt, the responses, the criteria or the rubric change.
        </>,
        <>
          <code>onSaveJudgment</code> receives the judgment for the item that
          was saved, with the item id, the item&apos;s <code>revision</code>{" "}
          and the same decision object Pairwise Compare or Rubric Scorer would
          give you. Your backend can use the revision to refuse a judgment made
          for content it has since replaced. Set the item&apos;s status
          to <code>completed</code> in your own state when your save resolves.
          A rejection keeps the draft and the active item, and{" "}
          <code>onError</code> hears about it.
        </>,
        <>
          The reviewer&apos;s answers live inside the workbench, one draft per
          item, and a draft belongs to the item&apos;s id and revision. Drafts
          survive moving between items, and the queue asks before the reviewer
          leaves an unsaved draft. Changing an item&apos;s revision, or
          removing the item from <code>items</code>, discards its draft for
          good: it doesn&apos;t come back if the old revision or the item
          does. Keep items in place while you refetch: an empty list in
          between discards every draft. Drafts are not stored anywhere else,
          so a page reload loses them.
        </>,
        <>
          There is no <code>mode</code>, <code>value</code> or{" "}
          <code>onValueChange</code>. Like Review Queue, the workbench is
          always the outer component: it owns the one form and the one save
          button, and the pair or rubric inside it is in embedded mode.
        </>,
        <>
          The pure helpers <code>getWorkbenchCompletion</code> and{" "}
          <code>getWorkbenchJudgment</code> use the same logic as the save, so
          you can check a draft or build a payload outside the component.{" "}
          <code>emptyWorkbenchDraft</code> gives the blank draft for an item.
        </>,
        <>
          For the details of the queue, such as undo, flags and shortcuts, see
          the Review Queue page. The inner controls are documented on the
          Pairwise Compare and Rubric Scorer pages.
        </>,
      ],
    },
    props: [
      {
        name: "label",
        type: "string",
        required: false,
        defaultValue: '"Human review"',
        description: "Names the queue's form and region.",
      },
      {
        name: "items",
        type: "readonly WorkbenchItem[]",
        required: true,
        description: (
          <>
            The pairs and rubric items, each with a stable, unique, non-blank{" "}
            <code>id</code> and a non-blank <code>revision</code>. Duplicate
            ids, and ids that are empty or only whitespace, are rejected with
            an alert that says why. An item whose revision is empty or only
            whitespace shows an alert that says why, and can&apos;t be saved.
          </>
        ),
      },
      {
        name: "activeId",
        type: "string | null",
        required: true,
        description:
          "The id of the item shown. It must be the id of an item, or null.",
      },
      {
        name: "onActiveIdChange",
        type: "(id: string, reason: ReviewNavigationReason) => void",
        required: true,
        description: "Called when the reviewer or a save moves the queue.",
      },
      {
        name: "statuses",
        type: "ReviewStatuses",
        required: true,
        description:
          'Status by item id. A missing entry means "pending".',
      },
      {
        name: "onSaveJudgment",
        type: "(judgment: WorkbenchJudgment) => void | Promise<void>",
        required: true,
        description:
          "Saves the judgment for one item. One save per item can be in flight. A rejection keeps the draft and the active item.",
      },
      {
        name: "onError",
        type: "(error: unknown, itemId: string) => void",
        required: false,
        description: "Called when onSaveJudgment rejects.",
      },
      {
        name: "flagged",
        type: "readonly string[]",
        required: false,
        description: (
          <>
            Ids of flagged items. Pass it together with{" "}
            <code>onFlaggedChange</code>; one without the other does not
            compile.
          </>
        ),
      },
      {
        name: "onFlaggedChange",
        type: "(id: string, flagged: boolean) => void",
        required: false,
        description: "Called when a flag is set or cleared. Shows the flag button.",
      },
      {
        name: "onSkip",
        type: "(id: string) => void",
        required: false,
        description:
          "Called when the reviewer skips an item. Shows the skip button. Mark the item skipped in your statuses.",
      },
      {
        name: "onUndo",
        type: "(entry: ReviewUndoEntry) => void",
        required: false,
        description:
          "Called after a local undo, with the item id and the action reverted.",
      },
      {
        name: "blind",
        type: "boolean",
        required: false,
        defaultValue: "false",
        description:
          "Hides response labels in pairs and rubric items. This is not a security boundary: the labels are still in the data you pass in.",
      },
      {
        name: "showDiff",
        type: "boolean",
        required: false,
        defaultValue: "false",
        description: "Passed to Pairwise Compare for every pair.",
      },
      {
        name: "shortcuts",
        type: "boolean | ReviewShortcuts",
        required: false,
        defaultValue: "false",
        description:
          "Turns the queue's single-key shortcuts on, or remaps them. Set an action to null to turn it off.",
      },
      {
        name: "submitting",
        type: "boolean",
        required: false,
        description: "Shows a pending state from outside and disables the controls.",
      },
      {
        name: "disabled",
        type: "boolean",
        required: false,
        description: "Disables every control.",
      },
      {
        name: "className",
        type: "string",
        required: false,
        description: "Extra classes for the root element.",
      },
    ],
    types: workbenchTypes,
    keyboard: {
      rows: [
        {
          keys: [["Tab"], ["Shift", "Tab"]],
          action:
            "Moves through the toolbar, the active item's controls, the save button and then the item list. An open unsaved-draft confirmation comes right after the toolbar.",
        },
        {
          keys: [["Arrow keys"]],
          action:
            "Moves within a radio group: the overall preference, a pair's criterion, or a rubric criterion. As in any native radio group, the choice reached is selected.",
        },
        {
          keys: [["Space"]],
          action: "Selects the focused choice.",
        },
        {
          keys: [["Enter"], ["Space"]],
          action:
            "On Clear answer: returns that optional question or criterion to unanswered.",
        },
        {
          keys: [
            ["Ctrl", "Enter"],
            ["Cmd", "Enter"],
          ],
          action:
            "Saves the active item when focus is inside the form: in the item or on the save button. It works from a text field.",
        },
        {
          keys: [["J"], ["K"], ["S"], ["F"], ["Z"]],
          action:
            "Next, previous, skip, flag and undo. Only when shortcuts is on, only while focus is inside the queue, and never while typing in a text field.",
        },
      ],
      note: "Shortcuts are off by default and can be remapped or switched off per action. Input method (IME) composition and browser shortcuts are never intercepted.",
    },
    states: [
      {
        id: "rejected-save",
        title: "Rejected save",
        description:
          "Your onSaveJudgment rejects. The workbench shows an alert, keeps the answers and stays on the same item, so the reviewer can try again.",
        example: <WorkbenchRejectedSaveState />,
      },
      {
        id: "finished",
        title: "Finished queue",
        description:
          "Every item is completed. The workbench says \"All items reviewed.\" in words.",
        example: <WorkbenchFinishedState />,
      },
      {
        id: "narrow",
        title: "Narrow container",
        description:
          "The layout follows the container's width, not the viewport's. This one sits in a 320px box.",
        example: <WorkbenchNarrowState />,
      },
    ],
    accessibility: [
      "The workbench is one native form, with the labelled controls of Pairwise Compare and Rubric Scorer inside it. Position, status and flags are written as text, never shown by color alone.",
      "Pairs and rubric items use native radio groups, so the arrow keys and Space work the way they do everywhere else.",
      "An item that can't be saved yet says which answers are missing, by name, in an alert. A configuration error, such as a repeated id or an invalid rubric, is also an alert and says why.",
      "Progress, saves and \"All items reviewed.\" are announced in a polite live region. A failed save for the active item appears in an alert.",
      "Leaving an item with an unsaved draft opens a confirmation that returns focus to where it came from. After a save or a move, focus goes back to the item or the save button instead of being dropped to the page.",
      "Diff highlighting is off unless showDiff is set. When it is on, differences between a pair's two responses are highlighted neutrally, with visually hidden text, so the highlight is not the only signal. Neither added nor removed text is treated as better.",
      "The layout follows the width of the component's container, not the viewport. Colors come from the shadcn tokens, so it follows light and dark themes.",
      "The target is WCAG 2.2 AA. evalcn makes no conformance claim until manual testing with assistive technology has been carried out and logged.",
    ],
    motion: "This component doesn't animate.",
    appResponsibilities: [
      "Save each judgment yourself, and set the item's status when the save resolves. The workbench keeps no record of its own.",
      "Decide the order of the items and of each pair's responses. The workbench never shuffles anything while rendering.",
      "Keep model identities out of the browser when a review has to be truly blind. Hiding a label doesn't hide it from the page data.",
      "Decide what undoing a saved judgment means. The queue tells you with onUndo and never assumes your backend reverted anything.",
      "Don't present synthetic items as real model output. Label them, as the demo above does.",
      <>
        Set the page language with <code>&lt;html lang&gt;</code>, so screen
        readers pronounce the text correctly.
      </>,
    ],
    limitations: [
      "Drafts live inside the workbench, keyed by item id, and are lost on reload. Nothing is persisted.",
      "The workbench can't see a change in content by itself: a draft belongs to its item's id and revision. Change the revision whenever the rubric changes, even when a criterion keeps its id and only its range or options change, and whenever the prompt, responses or criteria change, for example after a refetch. A new revision, or removing the item, discards the draft for good, and the old answers are never sent.",
      "It takes pairs and rubrics only. There is no span tagging in the workbench; the Span Annotator is a separate component.",
      "There is no mode prop. The workbench is always the outer component that owns the form, so it can't be embedded inside another form. To put a pair or a rubric inside your own form, use Pairwise Compare or Rubric Scorer in embedded mode directly.",
      "There is no value or onValueChange either. The drafts are internal, so you can't set or read an answer from outside before it is saved.",
      "The install writes the composed files directly, so a pinned install gets one matching set. Installing Review Queue, Pairwise Compare or Rubric Scorer afterwards skips a shared file that matches, and asks before overwriting one you've edited. The workbench needs the versions it ships with.",
      "The item region is named with the workbench's label and the position, such as \"Human review: Item 2 of 5\". The label defaults to \"Human review\", so give each workbench its own label when several share a page, or their regions repeat the same name.",
      "No virtualization. A very long list of items renders in full.",
      "Invalid configuration is rejected, not repaired. Duplicate ids, ids or revisions that are empty or only whitespace, invalid criteria and invalid rubrics each show an alert that says why.",
      "Items render as plain text. Treat model-generated text as untrusted and don't build markup from it.",
      earlyInputLimitation,
    ],
  },
  "eval-matrix": {
    title: "Eval Matrix",
    status:
      "Preview. The API may still change before 1.0.",
    summary:
      "Scores for every model and test case in one native table. Missing results read \"No result\", thresholds are written out, columns can be sorted and cells can be selected from the keyboard. It shows the numbers you give it and computes nothing.",
    example: <EvalMatrixDemo />,
    install: {
      command: installCommand("eval-matrix"),
      note: (
        <>
          With the default aliases the command writes{" "}
          <code>components/evalcn/eval-matrix.tsx</code> and{" "}
          <code>components/evalcn/eval-matrix-state.ts</code>. It adds no
          dependencies beyond the shadcn <code>utils</code> helper.{" "}
          <InstallNotes name="eval-matrix" />
        </>
      ),
    },
    usage: {
      code: evalMatrixUsage,
      notes: [
        <>
          Your application owns the rows, the columns, the cells, the sort and
          the selected cell. The matrix never stores them; it reports a sort
          through <code>onSortChange</code> and a chosen cell through{" "}
          <code>onCellSelect</code>, and you update your state.
        </>,
        <>
          Rows and columns carry stable ids, and a cell points at one of each
          by id. A value is a number or <code>null</code>. A pair you leave out
          counts as <code>null</code> too, and both read &quot;No
          result&quot;. Zero is a real score and is never used for a missing
          one.
        </>,
        <>
          Each column declares its <code>direction</code> and its{" "}
          <code>format</code>. A column can add a <code>threshold</code> with a
          value and a label. A cell that misses it shows the label as text
          next to a tinted background, and a value equal to the threshold
          meets it. The direction decides what &quot;miss&quot; means: below
          the value when higher is better, above it when lower is better.
        </>,
        <>
          A documented deviation from the shared API conventions: there is no{" "}
          <code>mode</code>, <code>value</code> or <code>onSubmit</code>, and
          no <code>getEvalMatrixCompletion</code> or{" "}
          <code>getEvalMatrixDecision</code>. The matrix shows results and
          collects no judgment, so there is no form, no embedded mode and no
          payload.
        </>,
        <>
          <code>sort</code> and <code>onSortChange</code> come as a pair, and
          so do the selection props. Passing one without the other fails to
          compile. Without <code>onSortChange</code> the headers are plain
          text; without <code>onCellSelect</code> the cells are too. Empty
          cells can be selected only if you set <code>selectEmpty</code>.
        </>,
        <>
          Sorting reorders the rows for viewing and nothing else. Your data
          stays as you passed it. A first click sorts best first, a second
          reverses it and a third clears the sort. Rows with no result in the
          sorted column go last in both orders.
        </>,
        <>
          <code>validateEvalMatrix({"{"} rows, columns, cells, sort {"}"})</code>{" "}
          returns the configuration errors the matrix would show in its alert,
          as typed objects, and an empty array when the configuration is
          valid. <code>describeEvalMatrixError</code> turns one into a
          sentence. Both live in <code>eval-matrix-state.ts</code>, which has
          no React and no <code>&quot;use client&quot;</code>. In a Server
          Component, import them from <code>eval-matrix-state</code>, not from{" "}
          <code>eval-matrix</code>.
        </>,
      ],
    },
    props: [
      {
        name: "label",
        type: "string",
        required: true,
        description:
          "The table's caption. It also names the scrolling region when the cells are not selectable.",
      },
      {
        name: "rows",
        type: "readonly EvalMatrixRow[]",
        required: true,
        description: (
          <>
            The rows, each with a stable, unique, non-empty <code>id</code>, a{" "}
            <code>label</code> and an optional <code>description</code>.
            Duplicate or empty ids are rejected with an alert that says why.
          </>
        ),
      },
      {
        name: "columns",
        type: "readonly EvalMatrixColumn[]",
        required: true,
        description: (
          <>
            The columns, each with a stable, unique, non-empty{" "}
            <code>id</code>, a <code>label</code>, a <code>direction</code>, a{" "}
            <code>format</code> function and an optional{" "}
            <code>threshold</code>.
          </>
        ),
      },
      {
        name: "cells",
        type: "readonly EvalMatrixCell[]",
        required: true,
        description:
          "One entry per row and column pair, with a finite number or null. A pair left out reads No result. A cell that points at an unknown row or column, a second cell for the same pair or a value that isn't finite is rejected.",
      },
      {
        name: "rowHeader",
        type: "string",
        required: false,
        defaultValue: '"Model"',
        description: "The header of the first column, which holds the row labels.",
      },
      {
        name: "sort",
        type: "EvalMatrixSort | null",
        required: false,
        description: (
          <>
            The current sort, or <code>null</code> for the order you passed.
            Requires <code>onSortChange</code>.
          </>
        ),
      },
      {
        name: "onSortChange",
        type: "(sort: EvalMatrixSort | null) => void",
        required: false,
        description:
          "Called when a column header is pressed. Turns the headers into buttons. Requires sort.",
      },
      {
        name: "onCellSelect",
        type: "(rowId: string, columnId: string) => void",
        required: false,
        description:
          "Called when a cell is chosen, by click, Enter or Space. Turns the cells into buttons.",
      },
      {
        name: "selectedCell",
        type: "EvalMatrixCellRef | null",
        required: false,
        description: (
          <>
            The chosen cell. It is marked with <code>aria-current</code> and a
            heavier border. Requires <code>onCellSelect</code>.
          </>
        ),
      },
      {
        name: "selectEmpty",
        type: "boolean",
        required: false,
        defaultValue: "false",
        description:
          "Let cells with no result be selected too. Requires onCellSelect.",
      },
      {
        name: "className",
        type: "string",
        required: false,
        description: "Added to the outer element.",
      },
    ],
    types: evalMatrixTypes,
    keyboard: {
      rows: [
        {
          keys: [["Tab"], ["Shift", "Tab"]],
          action:
            "Moves between the sort buttons in the headers and the table. The cells are one tab stop: the last cell you were on, or else the selected cell, or else the first selectable one.",
        },
        {
          keys: [["ArrowRight"], ["ArrowLeft"], ["ArrowDown"], ["ArrowUp"]],
          action:
            "Moves to the next selectable cell in that direction. Cells that can't be selected, such as ones with no result, are skipped.",
        },
        {
          keys: [["Home"], ["End"]],
          action: "Moves to the first or last selectable cell in the row.",
        },
        {
          keys: [
            ["Ctrl", "Home"],
            ["Ctrl", "End"],
          ],
          action: "Moves to the first or last selectable cell in the table.",
        },
        {
          keys: [["Enter"], ["Space"]],
          action: "Chooses the focused cell and calls onCellSelect.",
        },
        {
          keys: [["Enter"], ["Space"]],
          action:
            "On a column header button, sorts by that column: best first, then the other way, then none.",
        },
      ],
      note: "Only cells you can select take part in arrow navigation. The sort buttons are ordinary buttons and follow the Tab order.",
    },
    states: [
      {
        id: "empty",
        title: "Empty matrix",
        description:
          "There are no rows. The matrix says \"No results to show yet.\" in words and draws no table.",
        example: <EvalMatrixEmptyState />,
      },
      {
        id: "invalid-configuration",
        title: "Invalid configuration",
        description:
          "Two rows share one id. The matrix shows an alert that says why and draws no table, so it never reads as a valid result.",
        example: <EvalMatrixInvalidState />,
      },
      {
        id: "missing-values",
        title: "Missing values",
        description:
          "Model D has a null latency, and Model C has no refusal rate at all. Both read \"No result\", and the summary under the table counts them instead of treating them as zero.",
        example: <EvalMatrixMissingValuesState />,
      },
      {
        id: "narrow",
        title: "Narrow container",
        description:
          "The layout follows the container's width, not the viewport's. This one sits in a 320px box, and the table scrolls sideways inside it with the model names pinned on the left.",
        example: <EvalMatrixNarrowState />,
      },
    ],
    accessibility: [
      <>
        The matrix is a native <code>&lt;table&gt;</code> with a caption, column
        headers and row headers. Screen readers announce the row and column
        for every cell.
      </>,
      "A missing result is the words \"No result\". A missed threshold is its label, such as \"Below target\", written in the cell as well as tinted. Neither depends on color.",
      "A selectable cell is a button whose name reads the row, the column and the value, with the threshold label when it was missed. The chosen cell is marked with aria-current and a heavier border.",
      "Sorted headers set aria-sort, and the arrow beside the label is decoration. The sort buttons and the cells have visible focus rings and at least 44px of height.",
      "A summary under the table gives each column's lowest and highest value and how many rows have no result.",
      "If the cell you were on becomes unselectable, such as when its value turns null, focus moves to the selected cell, or to the first selectable cell if none is selected, instead of falling back to the page.",
      "The layout follows the width of the component's container, not the viewport. A wide table scrolls inside its own region, and the row labels stay in view.",
      "The target is WCAG 2.2 AA. evalcn makes no conformance claim until manual testing with assistive technology has been carried out and logged.",
    ],
    motion: "This component doesn't animate.",
    appResponsibilities: [
      "Say where the scores come from and what they mean. The matrix shows numbers and knows nothing about the runs behind them.",
      "Don't present synthetic or partial runs as benchmark results. Label the source on the page, and say when a run did not finish.",
      "Give each matrix its own label when several share a page, so each caption and region has a distinct name.",
      "Compute the scores, the aggregates and any significance claim yourself. The matrix only formats and shows what you pass.",
      <>
        Set the page language with <code>&lt;html lang&gt;</code>, so screen
        readers pronounce the text correctly.
      </>,
    ],
    limitations: [
      "No virtualization. Every cell renders, so a very large matrix is slow. Page or window it yourself.",
      "It doesn't compute scores, aggregate runs or test for significance. The numbers are yours, and so is what they mean.",
      "Sorting reorders the rows for viewing only. Your rows and cells are not changed.",
      "Cells hold plain text from your format function. Treat model-generated text as untrusted, and don't build markup from it.",
      "One sort column at a time, and rows can't be filtered, grouped or resized.",
      "Invalid configuration is rejected, not repaired: duplicate or empty ids, a cell that points nowhere, a repeated cell, a value that isn't a finite number, a bad threshold, an unknown direction and an unknown sort column each show an alert that says why.",
    ],
  },
  "model-leaderboard": {
    title: "Model Leaderboard",
    status:
      "Preview. The API may still change before 1.0.",
    summary:
      "Models listed by the ranks you give them, with each metric, its confidence interval and the number of samples behind it. Ties, rank changes and missing values are written out. It shows your numbers and never ranks anything itself.",
    example: <ModelLeaderboardDemo />,
    install: {
      command: installCommand("model-leaderboard"),
      note: (
        <>
          With the default aliases the command writes{" "}
          <code>components/evalcn/model-leaderboard.tsx</code> and{" "}
          <code>components/evalcn/model-leaderboard-state.ts</code>. It adds no
          dependencies beyond the shadcn <code>utils</code> helper.{" "}
          <InstallNotes name="model-leaderboard" />
        </>
      ),
    },
    usage: {
      code: modelLeaderboardUsage,
      notes: [
        <>
          Your application owns the entries, the metrics and the sort. The
          leaderboard never stores them; it reports a sort through{" "}
          <code>onSortChange</code> and you update your state.
        </>,
        <>
          The component never computes a rank, never picks a ranking method
          and never makes a significance claim. Every rank, value, interval
          and sample count comes from you, and what the intervals mean is
          yours to say. It does check that the ranks are in competition
          order (1, 2, 2, 4), and shows an alert if they are not. It can&apos;t
          check that they match your scores.
        </>,
        <>
          A missing value is <code>null</code>, never zero. A metric you leave
          out of an entry reads the same way. Missing things are written as
          text: &quot;No result&quot; for a value, &quot;No interval&quot; for
          an interval and &quot;No count&quot; for a sample count. An absent
          interval is never drawn as a zero-width one.
        </>,
        <>
          Tied entries share a rank, and the row says &quot;tied&quot; in
          words. A &quot;Change&quot; column appears when any entry has a{" "}
          <code>previousRank</code>, and reads &quot;Up 1&quot;, &quot;Down
          1&quot;, &quot;No change&quot;, &quot;New&quot; (previous rank{" "}
          <code>null</code>) or &quot;Not known&quot; (left out).
        </>,
        <>
          Sample counts show on every row. When they differ, or some are
          missing, a note above the table says so.
        </>,
        <>
          Each metric declares its <code>direction</code> and its{" "}
          <code>format</code>. Sorting reorders the rows for viewing and
          nothing else: the rank numbers do not change. A first press on a
          metric header sorts best first, a second reverses it and a third
          clears it. Entries with no value for that metric go last in both
          orders. The Rank header button puts the rows back in the order you
          passed.
        </>,
        <>
          Set <code>plotMetricId</code> to add a column that draws one
          metric&apos;s value and interval on an axis shared by every row. It
          is decoration for sighted readers; the numbers are in the table.
        </>,
        <>
          A documented deviation from the shared API conventions: there is no{" "}
          <code>mode</code>, <code>value</code> or <code>onSubmit</code>, and
          no <code>getModelLeaderboardCompletion</code> or{" "}
          <code>getModelLeaderboardDecision</code>. The leaderboard shows
          standings and collects no judgment, so there is no form, no embedded
          mode and no payload.
        </>,
        <>
          <code>sort</code> and <code>onSortChange</code> come as a pair.
          Passing one without the other fails to compile. Without them the
          headers are plain text.
        </>,
        <>
          <code>validateLeaderboard({"{"} entries, metrics, plotMetricId, sort {"}"})</code>{" "}
          returns the configuration errors the leaderboard would show in its
          alert, as typed objects, and an empty array when the configuration
          is valid. <code>describeLeaderboardError</code> turns one into a
          sentence. Both live in <code>model-leaderboard-state.ts</code>, which
          has no React and no <code>&quot;use client&quot;</code>. In a Server
          Component, import them from <code>model-leaderboard-state</code>,
          not from <code>model-leaderboard</code>.
        </>,
      ],
    },
    props: [
      {
        name: "label",
        type: "string",
        required: true,
        description:
          "The table's caption. It also names the scrolling region.",
      },
      {
        name: "entries",
        type: "readonly LeaderboardEntry[]",
        required: true,
        description: (
          <>
            The models, in rank order. To view them in another order, use{" "}
            <code>sort</code> and <code>onSortChange</code>. Each has a stable,
            unique, non-empty <code>id</code>, a <code>label</code>, a{" "}
            <code>rank</code>, a <code>sampleCount</code>, its{" "}
            <code>metrics</code> and an optional <code>previousRank</code>.
            Duplicate or empty ids, ranks out of competition order, a metric
            that isn&apos;t listed, a value that isn&apos;t finite and an
            interval that is reversed or has no value, a sample count that
            isn&apos;t a whole number or null, metrics that aren&apos;t an
            object and a direction that isn&apos;t higher or lower are
            rejected with an alert that says why. A missing{" "}
            <code>interval</code> counts as null.
          </>
        ),
      },
      {
        name: "metrics",
        type: "readonly LeaderboardMetric[]",
        required: true,
        description: (
          <>
            The metrics, each with a stable, unique, non-empty{" "}
            <code>id</code>, a <code>label</code>, a <code>direction</code> and
            a <code>format</code> function. They become the columns.
          </>
        ),
      },
      {
        name: "plotMetricId",
        type: "string",
        required: false,
        description:
          "The id of the metric to draw as an interval plot. Without it there is no plot column. An id that isn't in metrics is rejected.",
      },
      {
        name: "sort",
        type: "LeaderboardSort | null",
        required: false,
        description: (
          <>
            The current sort, or <code>null</code> for the order you passed.
            Requires <code>onSortChange</code>.
          </>
        ),
      },
      {
        name: "onSortChange",
        type: "(sort: LeaderboardSort | null) => void",
        required: false,
        description:
          "Called when a header button is pressed. Turns the headers into buttons. Requires sort.",
      },
      {
        name: "className",
        type: "string",
        required: false,
        description: "Added to the outer element.",
      },
    ],
    types: modelLeaderboardTypes,
    keyboard: {
      rows: [
        {
          keys: [["Tab"], ["Shift", "Tab"]],
          action:
            "Moves to the scrolling table region, then to each header button when sorting is wired: Rank first, then one for each metric.",
        },
        {
          keys: [
            ["ArrowLeft"],
            ["ArrowRight"],
            ["ArrowUp"],
            ["ArrowDown"],
          ],
          action:
            "With the table region focused, scrolls it. The browser does this, not the component.",
        },
        {
          keys: [["Enter"], ["Space"]],
          action:
            "On a metric header button, sorts by that metric: best first, then the other way, then none.",
        },
        {
          keys: [["Enter"], ["Space"]],
          action:
            "On the Rank header button, clears the sort and puts the rows back in rank order.",
        },
      ],
      note: "The rows are not selectable, so there is no arrow-key navigation between cells. The header buttons are ordinary buttons and follow the Tab order.",
    },
    states: [
      {
        id: "empty",
        title: "Empty leaderboard",
        description:
          "There are no entries. The leaderboard says \"No models to show yet.\" in words and draws no table.",
        example: <LeaderboardEmptyState />,
      },
      {
        id: "invalid-ranks",
        title: "Invalid ranks",
        description:
          "Model B has rank 3 straight after a 1. Competition ranking allows 1 or 2 there, so the leaderboard shows an alert that says so and draws no table. It does not fix the rank for you.",
        example: <LeaderboardInvalidRanksState />,
      },
      {
        id: "missing-data",
        title: "Missing data",
        description:
          "Model E has no latency and no sample count, and three values have no interval. Each gap is written as text (\"No result\", \"No interval\", \"No count\"), and a note above the table says the sample counts differ and one is unknown.",
        example: <LeaderboardMissingDataState />,
      },
      {
        id: "narrow",
        title: "Narrow container",
        description:
          "The layout follows the container's width, not the viewport's. This one sits in a 320px box, and the table scrolls sideways inside its own region.",
        example: <LeaderboardNarrowState />,
      },
    ],
    accessibility: [
      <>
        The leaderboard is a native <code>&lt;table&gt;</code> with a caption,
        column headers and a row header for each model. The scrolling region
        is named by the caption and can be reached with Tab, so keyboard users
        can scroll a wide table.
      </>,
      "A tie is the word \"tied\" next to the rank. A rank change is written, such as \"Up 1\" or \"New\", and its arrow is decoration. A missing value, interval or sample count is text. None of it depends on color.",
      "When sorting is wired, each header is a button and the header sets aria-sort. The arrow beside a sorted label is decoration. The buttons have visible focus rings and at least 44px of height.",
      "The interval plot is hidden from assistive technology. The value and the interval are already in the table as text, so nothing is lost.",
      "A note above the table says when sample counts differ or are unknown, and each row shows its own count.",
      "The layout follows the width of the component's container, not the viewport. A wide table scrolls inside its own region.",
      "The target is WCAG 2.2 AA. The component has been checked with axe in light and dark themes, used with the keyboard alone and tried in a 320px container. evalcn makes no conformance claim until manual testing with assistive technology has been carried out and logged.",
    ],
    motion: "This component doesn't animate.",
    appResponsibilities: [
      "Compute the ranks, the intervals and any significance testing yourself, and say how you did it. The leaderboard shows what you pass and knows nothing about the runs behind it.",
      "Use competition ranking: tied models share a rank and the next one skips ahead, as in 1, 2, 2, 4.",
      "Show where the numbers came from and when. Put the source and the date on the page.",
      "Don't present synthetic data as benchmark results. Label it, as the demo above does.",
      "Give each leaderboard its own label when several share a page, so each caption and region has a distinct name.",
      <>
        Set the page language with <code>&lt;html lang&gt;</code>, so screen
        readers pronounce the text correctly.
      </>,
    ],
    limitations: [
      "It doesn't compute ranks, intervals or significance. The numbers are yours, and so is what they mean. It checks that the ranks are in competition order, not that they match your scores.",
      "Sorting by a metric reorders the rows for viewing only. The rank numbers don't change, and your entries are not touched.",
      "The plot shows one metric at a time.",
      "No virtualization. Every row renders, so a very long list is slow. Page or window it yourself.",
      "Labels and formatted values are plain text. Treat model-generated text as untrusted, and don't build markup from it.",
      "One sort at a time, and rows can't be filtered, grouped or selected.",
      "Invalid configuration is rejected, not repaired: duplicate or empty ids, ranks out of order, a value that isn't a finite number, a reversed interval, a missing or fractional sample count, metrics that aren't an object, an unknown direction and an unknown metric each show an alert that says why.",
    ],
  },
  "score-delta": {
    title: "Score Delta",
    status:
      "Preview. The API may still change before 1.0.",
    summary:
      "One metric next to its baseline: the value, the change and a verdict in words. Shares show points, numbers show a difference and an optional relative change. A missing value or baseline reads as text. It computes the change and the verdict, and ranks nothing.",
    example: <ScoreDeltaDemo />,
    install: {
      command: installCommand("score-delta"),
      note: (
        <>
          With the default aliases the command writes{" "}
          <code>components/evalcn/score-delta.tsx</code> and{" "}
          <code>components/evalcn/score-delta-state.ts</code>. It adds no
          dependencies beyond the shadcn <code>utils</code> helper, and it adds
          the two colors it uses for better and worse to your CSS variables.{" "}
          <InstallNotes name="score-delta" />
        </>
      ),
    },
    usage: {
      code: scoreDeltaUsage,
      notes: [
        <>
          There is no <code>mode</code>, <code>onValueChange</code>,{" "}
          <code>getScoreDeltaCompletion</code> or{" "}
          <code>getScoreDeltaDecision</code>. A documented deviation from the
          shared API conventions: <code>value</code> here is the
          metric&apos;s number, not a judgment, and nothing in the component
          collects one. It&apos;s a display component, as Eval Matrix is.
        </>,
        <>
          <code>format</code> and <code>formatChange</code> are functions, so a
          number delta has to be rendered from a Client Component, as in the
          example above. A share delta with no <code>format</code> can be
          rendered from a Server Component.
        </>,
        <>
          Pick <code>kind=&quot;share&quot;</code> for a fraction from 0 to 1.
          The change is shown in percentage points, so 0.82 against 0.78 reads
          &quot;+4.0 pts&quot;, not &quot;+5.1%&quot;. Points and relative
          change answer different questions, and a share doesn&apos;t get a
          relative change. Use <code>kind=&quot;number&quot;</code> for
          anything else, and pass <code>format</code>.
        </>,
        <>
          For a number, the relative change is <code>delta / |baseline|</code>.
          It&apos;s always computed, and <code>showRelative</code> only decides
          whether it&apos;s shown. When it can&apos;t be given, the component
          says so: &quot;Relative change unavailable (zero baseline)&quot; or
          &quot;Relative change unavailable (too large to show)&quot;. It never
          shows Infinity.
        </>,
        <>
          A change too large to represent, such as the largest finite number
          against its negative, is rejected with a reason in words rather than
          shown as Infinity.
        </>,
        <>
          The verdict is exact unless you set <code>tolerance</code>. For a{" "}
          <code>number</code>, set <code>tolerance</code> at least as large as
          the smallest change your format shows, or a change that rounds to
          nothing can still read as better or worse. A change smaller than the
          precision of a share reads &quot;&lt;0.1 pts&quot;, with its sign.
        </>,
        <>
          <code>direction</code> decides the verdict&apos;s words. With{" "}
          <code>higher-is-better</code> or <code>lower-is-better</code> a move
          reads &quot;better&quot; or &quot;worse&quot;. With{" "}
          <code>neutral</code> it reads &quot;higher&quot; or
          &quot;lower&quot;, and nothing is tinted. Every verdict is a word. Only
          better and worse are tinted. The arrow shows which way the value
          moved, so a fall on a lower-is-better metric is a down arrow that
          reads &quot;better&quot;, and unchanged shows =.
        </>,
        <>
          The <code>inline</code> layout is a sentence and the{" "}
          <code>tile</code> layout is a labelled group. Inline mode tints the
          whole sentence, not just the change.
        </>,
        <>
          <code>validateScoreDelta</code>, <code>getScoreDelta</code> and{" "}
          <code>describeScoreDeltaError</code> live in{" "}
          <code>score-delta-state.ts</code>, which has no React and no{" "}
          <code>&quot;use client&quot;</code>. In a Server Component, import
          them from <code>score-delta-state</code>, not from{" "}
          <code>score-delta</code>. <code>formatShare</code> is exported too,
          so a share shown without a comparison can match Score Delta&apos;s
          default format.
        </>,
      ],
    },
    props: [
      {
        name: "label",
        type: "string",
        required: true,
        description:
          "The metric's name. It's the tile's heading and starts the inline sentence. Empty or blank is rejected.",
      },
      {
        name: "kind",
        type: '"share" | "number"',
        required: true,
        description:
          "A share is a fraction from 0 to 1, shown in percentage points. A number is anything else.",
      },
      {
        name: "value",
        type: "number | null",
        required: true,
        description:
          'The metric\'s number. null reads "No result". It has to be finite, and between 0 and 1 for a share.',
      },
      {
        name: "baseline",
        type: "number | null",
        required: true,
        description:
          'What to compare against. null reads "No baseline", and the value is shown on its own.',
      },
      {
        name: "direction",
        type: '"higher-is-better" | "lower-is-better" | "neutral"',
        required: true,
        description:
          'Which way is better. A neutral metric says "higher" or "lower" and is never tinted.',
      },
      {
        name: "tolerance",
        type: "number",
        required: false,
        defaultValue: "0",
        description:
          "A change this size or smaller reads \"no change\" and \"unchanged\". In the value's own units: a fraction for a share, so 0.005 means 0.5 points. Finite and 0 or more.",
      },
      {
        name: "baselineLabel",
        type: "string",
        required: false,
        defaultValue: '"baseline"',
        description: 'What to call the baseline, such as "last run".',
      },
      {
        name: "layout",
        type: '"inline" | "tile"',
        required: false,
        defaultValue: '"inline"',
        description: "A sentence, or a labelled group with the value large.",
      },
      {
        name: "precision",
        type: "number",
        required: false,
        defaultValue: "1",
        description:
          "Share only. Decimal places, a whole number from 0 to 4. Not accepted for a number.",
      },
      {
        name: "format",
        type: "(value: number) => string",
        required: false,
        description: (
          <>
            Required for a number. Optional for a share, where it replaces the
            default percent format.
          </>
        ),
      },
      {
        name: "formatChange",
        type: "(delta: number) => string",
        required: false,
        description:
          "Number only. Formats the change. Without it, the change is the sign and the formatted size. Not accepted for a share.",
      },
      {
        name: "showRelative",
        type: "boolean",
        required: false,
        description:
          "Number only. Shows the relative change. It's computed either way. Not accepted for a share.",
      },
      {
        name: "className",
        type: "string",
        required: false,
        description: "Added to the outer element.",
      },
    ],
    types: scoreDeltaTypes,
    keyboard: {
      rows: [
        {
          keys: [["Tab"]],
          action:
            "Nothing. Score Delta has no controls, so it takes no focus and has no shortcuts.",
        },
      ],
      note: "It's text and a group label, so a screen reader reads it in order with the rest of the page.",
    },
    states: [
      {
        id: "no-value",
        title: "No value",
        description:
          "The value is null. The tile says \"No result\" in words and shows no change.",
        example: <ScoreDeltaNoValueState />,
      },
      {
        id: "no-baseline",
        title: "No baseline",
        description:
          "The baseline is null, so there's nothing to compare. The value is shown and the tile says \"No baseline\".",
        example: <ScoreDeltaNoBaselineState />,
      },
      {
        id: "unchanged",
        title: "Within tolerance",
        description:
          "The refusal rate moved by 0.1 points and the tolerance is 0.005 (half a point), so the tile reads \"no change\" and \"unchanged\".",
        example: <ScoreDeltaUnchangedState />,
      },
      {
        id: "lower-is-better",
        title: "Lower is better",
        description:
          "Latency fell from 720 ms to 640 ms. Lower is better for it, so the fall reads \"better\", along with the relative change.",
        example: <ScoreDeltaLowerIsBetterState />,
      },
      {
        id: "neutral",
        title: "Neutral direction",
        description:
          "Answer length has no good or bad direction. It reads \"lower\", with no better or worse and no tint.",
        example: <ScoreDeltaNeutralState />,
      },
      {
        id: "zero-baseline",
        title: "Zero baseline",
        description:
          "Retries went from 0 to 14. A relative change against zero doesn't exist, so the tile says \"Relative change unavailable (zero baseline)\" instead of a percentage.",
        example: <ScoreDeltaZeroBaselineState />,
      },
      {
        id: "invalid",
        title: "Invalid input",
        description:
          "A share of 82 isn't between 0 and 1. The component shows an alert that says why. It doesn't guess that you meant 82 percent.",
        example: <ScoreDeltaInvalidState />,
      },
      {
        id: "narrow",
        title: "Narrow container",
        description:
          "The layout follows the container's width, not the viewport's. This one sits in a 320px box.",
        example: <ScoreDeltaNarrowState />,
      },
    ],
    accessibility: [
      <>
        A tile is a <code>role=&quot;group&quot;</code> named by its{" "}
        <code>&lt;h3&gt;</code> label, so it adds no landmark and several tiles
        on a page don&apos;t collide. The heading level is fixed at 3, so put
        the tile under a level-2 heading, or edit the <code>&lt;h3&gt;</code>{" "}
        in <code>score-delta.tsx</code>.
      </>,
      "The verdict is a word: better, worse, higher, lower or unchanged. The arrow beside it is decoration and hidden from assistive technology, and the color is a bonus.",
      "A missing value or baseline is text (\"No result\", \"No baseline\"). A change that can't be worked out says why in a sentence.",
      "Invalid input is not repaired. A tile shows every reason in an alert. The inline layout shows the first reason as text in place of the sentence, with no alert.",
      "The better and worse colors come from CSS variables with light and dark values. They are never the only signal.",
      "The layout follows the width of the component's container, not the viewport.",
      "The target is WCAG 2.2 AA. The component has been checked with axe in light and dark themes and in a 320px container. evalcn makes no conformance claim until manual testing with assistive technology has been carried out and logged.",
    ],
    motion: "This component doesn't animate.",
    appResponsibilities: [
      "Decide where the baseline comes from, such as the last run, a fixed reference or another model, and say so with baselineLabel.",
      "\"Better\" is about direction, not significance. A move can read \"better\" and still be noise. Run any test you need and say what it means yourself.",
      "Choose tolerance to match what your format shows, so a change that rounds to nothing reads as unchanged.",
      "Don't present synthetic numbers as benchmark results. Label them, as the demo above does.",
      <>
        Set the page language with <code>&lt;html lang&gt;</code>, so screen
        readers pronounce the text correctly.
      </>,
    ],
    limitations: [
      "No history and no sparkline. It compares two numbers.",
      "One metric per component. Put several side by side yourself.",
      "A share's change is in points only. There's no relative change for a share.",
      "Labels and formatted values are plain text. Treat model-generated text as untrusted.",
      "Invalid input is rejected, not repaired: a blank label, a value that isn't finite, a share outside 0 to 1, a bad tolerance or precision, an unknown kind or direction, and a change too large to show are each rejected with a reason in words: every reason in an alert for a tile, the first reason as text for inline.",
    ],
  },
  "confidence-rating": {
    title: "Confidence Rating",
    status:
      "Preview. The API may still change before 1.0.",
    summary:
      "How sure the reviewer is of their own judgment, picked from a short scale of labeled levels, with an optional or required reason. The decision carries the level, its position and the size of the scale. It collects the rating and ranks nothing.",
    example: <ConfidenceRatingDemo />,
    install: {
      command: installCommand("confidence-rating"),
      note: (
        <>
          With the default aliases the command writes{" "}
          <code>components/evalcn/confidence-rating.tsx</code> and{" "}
          <code>components/evalcn/confidence-rating-state.ts</code>. It adds no
          dependencies beyond the shadcn <code>utils</code> helper.{" "}
          <InstallNotes name="confidence-rating" />
        </>
      ),
    },
    usage: {
      code: confidenceRatingUsage,
      notes: [
        <>
          It rates the reviewer&apos;s own confidence in their judgment. It
          doesn&apos;t say how confident the model was, and it isn&apos;t a
          quality score for the response.
        </>,
        <>
          The decision is ordinal. <code>position</code> says where the level
          sits on the scale, lowest confidence first, and <code>size</code> says
          how many levels the scale has. Don&apos;t average positions across
          scales of different sizes. Positions from differently configured
          scales aren&apos;t comparable, and <code>scaleId</code> is how you tell
          them apart.
        </>,
        <>
          The <code>reason</code> rule applies only once a level is chosen. An
          optional rating that&apos;s cleared is complete whatever the rule says,
          and its decision carries no reason. The reason is kept in the value if
          the level changes, so a person who raises a rating after typing a
          reason doesn&apos;t lose it, even when it&apos;s no longer required.
        </>,
        <>
          With <code>reason=&quot;off&quot;</code> there&apos;s no reason field
          and the decision has no <code>reason</code>. With{" "}
          <code>{"{ requiredAtOrBelow: \"fair\" }"}</code> a reason is needed
          at that level and any level below it. The named level has to be one
          on the scale, or the configuration is rejected.
        </>,
        <>
          Compose it in a Review Queue item with{" "}
          <code>mode=&quot;embedded&quot;</code>. The queue owns the one form
          and the one save, and <code>getCompletion</code> combines{" "}
          <code>getConfidenceRatingCompletion</code> with the other
          component&apos;s helper, as the example above does. An item with no
          draft yet should read as empty in both the completion and the save:
          fall back to <code>EMPTY_CONFIDENCE_VALUE</code> in each.
        </>,
        <>
          <code>validateConfidenceRating</code>,{" "}
          <code>getConfidenceRatingCompletion</code>,{" "}
          <code>getConfidenceRatingDecision</code> and{" "}
          <code>describeConfidenceIssue</code> live in{" "}
          <code>confidence-rating-state.ts</code>, which has no React and no{" "}
          <code>&quot;use client&quot;</code>. Import them from there in a
          Server Component or on the server, so the decision is checked with
          the same logic the component used.
        </>,
      ],
    },
    props: [
      {
        name: "scale",
        type: "readonly ConfidenceLevel[]",
        required: false,
        defaultValue: "DEFAULT_CONFIDENCE_SCALE",
        description:
          "Two to seven levels, lowest confidence first. Each has a unique, non-empty value and a non-empty label, and may have a description. The default has five: Not confident, Slightly confident, Fairly confident, Very confident and Certain.",
      },
      {
        name: "value",
        type: "ConfidenceRatingValue",
        required: true,
        description:
          "The chosen level's value, or null, and the reason text. Start from EMPTY_CONFIDENCE_VALUE. You own it.",
      },
      {
        name: "onValueChange",
        type: "(value: ConfidenceRatingValue) => void",
        required: true,
        description:
          "Called with the next value when the level or the reason changes.",
      },
      {
        name: "label",
        type: "string",
        required: false,
        defaultValue: '"How confident are you in this judgment?"',
        description:
          'The group\'s name, shown as its legend. " (required)" is added when the rating is required.',
      },
      {
        name: "required",
        type: "boolean",
        required: false,
        defaultValue: "true",
        description:
          "When false, a chosen level can be cleared, and leaving the rating empty counts as complete.",
      },
      {
        name: "reason",
        type: '"off" | "optional" | "required" | { requiredAtOrBelow: string }',
        required: false,
        defaultValue: '"optional"',
        description:
          'Whether the reason field is shown and when it is needed. "off" hides it. The object form needs a reason at that level and below.',
      },
      {
        name: "scaleId",
        type: "string",
        required: false,
        description:
          "Names this scale's configuration. Non-empty when given. Copied into every decision, so ratings from different scales can be told apart.",
      },
      {
        name: "mode",
        type: '"form" | "embedded"',
        required: false,
        defaultValue: '"form"',
        description:
          "Form mode renders a <form> with a Save button. Embedded mode renders neither, so an outer component can own the one form.",
      },
      {
        name: "onSubmit",
        type: "(decision: ConfidenceRatingDecision) => void | Promise<void>",
        required: false,
        description:
          "Form mode only, and required there. Called with the decision when the rating is complete. Return the promise from onSubmit, so the component knows when and whether the save finished. Then it says \"Rating saved.\" and gives focus back. If it returns nothing and you drive submitting yourself, the success message never shows and focus may not come back. Not accepted in embedded mode.",
      },
      {
        name: "onError",
        type: "(error: unknown) => void",
        required: false,
        description:
          "Form mode only. Called with the rejection when onSubmit throws or rejects, after the component has settled its own submit state. If it throws, the exception is reported with reportError.",
      },
      {
        name: "submitting",
        type: "boolean",
        required: false,
        description:
          "Form mode only. Your own pending state. The controls and Save are disabled, and the save error is hidden, while it is true.",
      },
      {
        name: "showValidation",
        type: "boolean",
        required: false,
        description:
          'Embedded mode only. Shows "Pick a level." and "Add a reason." where they apply. In form mode they show after the first submit attempt.',
      },
      {
        name: "disabled",
        type: "boolean",
        required: false,
        description: "Disables every control, and Ctrl+Enter.",
      },
      {
        name: "className",
        type: "string",
        required: false,
        description: "Added to the outer element.",
      },
    ],
    types: confidenceRatingTypes,
    keyboard: {
      rows: [
        {
          keys: [["Tab"]],
          action:
            "Moves into the levels, landing on the chosen one or on the first when none is chosen. Then on to Clear when it's shown, the reason and Save.",
        },
        {
          keys: [["←"], ["→"], ["↑"], ["↓"]],
          action:
            "Moves to the neighboring level and chooses it. This is how native radio buttons work.",
        },
        {
          keys: [["Space"]],
          action: "Chooses the focused level.",
        },
        {
          keys: [["Ctrl", "Enter"], ["⌘", "Enter"]],
          action:
            "Saves from anywhere in the form, in form mode. Nothing happens while the rating is disabled or a save is pending. It ignores IME composition, and a held key, plain Enter included, saves once.",
        },
      ],
      note: "There are no single-character shortcuts. Clear moves focus back to the first level.",
    },
    states: [
      {
        id: "unrated",
        title: "Unrated",
        description:
          "Nothing is picked and a save was attempted. The group says \"Pick a level.\" and is marked invalid.",
        example: <ConfidenceUnratedState />,
      },
      {
        id: "reason-required",
        title: "Reason required",
        description:
          "With a reason needed at \"fair\" and below, \"Slightly confident\" asks for one. The label reads \"Why? (required)\" and \"Add a reason.\" shows until there is text.",
        example: <ConfidenceReasonRequiredState />,
      },
      {
        id: "optional-cleared",
        title: "Optional, cleared",
        description:
          "An optional rating with no level. There's no Clear button, since nothing is chosen, the rating counts as complete, and a reason typed earlier is still there.",
        example: <ConfidenceOptionalClearedState />,
      },
      {
        id: "cleared-required-reason",
        title: "Cleared, reason rule \"required\"",
        description:
          "The rating is optional, cleared, and the reason rule is \"required\". The rule only applies once a level is chosen, so the label reads \"Why?\" with no \"(required)\" and the rating is complete.",
        example: <ConfidenceClearedRequiredReasonState />,
      },
      {
        id: "invalid-scale",
        title: "Invalid scale",
        description:
          "A scale with one level. The component shows an alert that says why, and no radio buttons. It doesn't pad the scale.",
        example: <ConfidenceInvalidScaleState />,
      },
      {
        id: "three-level",
        title: "Three levels",
        description:
          "A scale of Low, Medium and High, named \"evalcn-confidence-3\". A three-level decision has a size of 3, so it isn't comparable to a five-level one.",
        example: <ConfidenceThreeLevelState />,
      },
      {
        id: "narrow",
        title: "Narrow container",
        description:
          "The levels stack in one column when the container is narrow, whatever the viewport. This one sits in a 320px box.",
        example: <ConfidenceNarrowState />,
      },
    ],
    accessibility: [
      "The levels are native radio buttons in a fieldset, named by its legend. The arrow keys, Space and Tab work as they do in any radio group, and nothing is intercepted.",
      "The chosen level has a thicker border, a check mark and a background, so it doesn't rely on color. Each level's description is part of its label.",
      "\"Pick a level.\" sits under the group, and the radio group carries aria-invalid and aria-describedby that point to it. \"Add a reason.\" does the same for the reason field.",
      "The reason field is labelled \"Why?\", and \"Why? (required)\" once a level that needs a reason is chosen. When it becomes required, a polite live region says \"A reason is needed for this level.\" The region is visually hidden and stays on the page. The message is announced again each time, and it is removed when the reason is no longer required.",
      "An invalid scale or reason rule isn't repaired. The component shows every reason in an alert and no radio buttons.",
      "In form mode a polite status says \"Saving rating.\" and then \"Rating saved.\", until the next edit. The form is marked busy meanwhile.",
      "In form mode a failed save shows \"Couldn't save. Your rating is still here.\" in an alert, and the value is kept. It's hidden while a save is pending.",
      "Clear moves focus to the first level, so focus doesn't fall to the page when the button disappears. Its name reads \"Clear rating:\" followed by the label, so several ratings on a page can be told apart. After a save, whether it worked or failed, focus returns to Save if the save took it away.",
      "The layout follows the width of the component's container, not the viewport.",
      "The target is WCAG 2.2 AA. The component has been checked with axe in light and dark themes and in a 320px container. evalcn makes no conformance claim until manual testing with assistive technology has been carried out and logged.",
    ],
    motion: "This component doesn't animate.",
    appResponsibilities: [
      "Keep one scale across a study, so the ratings can be compared.",
      "When you reuse one instance across items, give it a key per item (the item's id), so its validation, save error and notices reset with the item.",
      "Give each scale configuration its own scaleId. A change to the levels, their order or their number is a different configuration.",
      "Store the decision, and decide what a missing rating means. An optional rating that was left empty is { level: null }, not a low rating.",
      "Don't average positions across scales of different sizes, and don't read the level as the response's quality.",
      "Don't present synthetic ratings as real review results. Label them, as the demo above does.",
      <>
        Set the page language with <code>&lt;html lang&gt;</code>, so screen
        readers pronounce the text correctly.
      </>,
    ],
    limitations: [
      "The levels are labels. There's no numeric mapping, and the decision gives a position on the scale, not a score.",
      "The Human Review Workbench doesn't include it yet. Compose it in a Review Queue yourself, as the example does.",
      "Two to seven levels. A scale outside that range is rejected.",
      "Labels, descriptions and the reason are plain text. Treat model-generated text as untrusted.",
      "The reason is trimmed in the decision, and a reason of only spaces counts as missing.",
      "Invalid configuration is rejected, not repaired: too few or too many levels, a blank or repeated level value, a blank label, a blank scaleId, a reason rule that names an unknown level and a value that isn't on the scale are each rejected with a reason in words.",
      earlyInputLimitation,
      earlySubmitLimitation,
    ],
  },
  "span-annotator": {
    title: "Span Annotator",
    status:
      "Preview. The API may still change before 1.0.",
    summary:
      "Tag ranges of text inside a plain-text response. Select with the mouse or the keyboard, choose a tag from your own list, and get back spans stored as UTF-16 offsets, each with the exact quote and the revision of the text it was made on.",
    example: <SpanAnnotatorDemo />,
    install: {
      command: installCommand("span-annotator"),
      note: (
        <>
          With the default aliases the command writes{" "}
          <code>components/evalcn/span-annotator.tsx</code> and{" "}
          <code>components/evalcn/span-annotator-state.ts</code>. It adds no
          dependencies beyond the shadcn <code>utils</code> helper. It uses{" "}
          <code>Intl.Segmenter</code>, so your TypeScript <code>lib</code>{" "}
          setting needs ES2022 or later. A fresh <code>create-next-app</code>{" "}
          already has that: its <code>lib</code> includes{" "}
          <code>&quot;esnext&quot;</code>.{" "}
          <InstallNotes name="span-annotator" />
        </>
      ),
    },
    usage: {
      code: spanAnnotatorUsage,
      notes: [
        <>
          Your application owns the text, the tags and the spans. The
          annotator keeps none of them: it calls <code>onValueChange</code>{" "}
          with the new list and you store it. In form mode it also owns the
          submit button and calls <code>onSubmit</code> with a decision. Set{" "}
          <code>mode=&quot;embedded&quot;</code> to drop the form and the
          button when a larger form owns the submit.
        </>,
        <>
          Offsets are UTF-16 code units, the same ones{" "}
          <code>String.prototype.slice</code> uses. <code>start</code> is
          zero-based and included, and <code>end</code> is excluded, so{" "}
          <code>text.slice(start, end)</code> is always the span&apos;s{" "}
          <code>quote</code>. Where the browser has{" "}
          <code>Intl.Segmenter</code>, a selection made in the annotator snaps
          outward to whole characters as people see them, so an emoji, a flag
          or a letter with a combining accent is never cut in half. Without{" "}
          <code>Intl.Segmenter</code>, only surrogate pairs are kept together:
          combining marks, ZWJ sequences such as a family emoji, flags and{" "}
          <code>\r\n</code> can be split by a selection.{" "}
          <code>getGraphemeSegmentation()</code> returns{" "}
          <code>&quot;code-point&quot;</code> in that case and{" "}
          <code>&quot;grapheme&quot;</code> otherwise, so you can detect it.
        </>,
        <>
          The edges of a stored span, one you pass in, are checked more
          loosely than a selection: an edge is rejected only when it splits a
          surrogate pair, that is half of an emoji or another character
          outside the Basic Multilingual Plane. Browsers agree on that, so a
          span saved in one browser loads the same way in every other one.
          Edges inside a longer cluster, such as between a letter and its
          accent or inside a joined emoji, are accepted. Stored spans still go
          through every other check listed under <code>value</code>.
        </>,
        <>
          Each span carries the <code>id</code> and the revision of the source
          it was made on, as <code>sourceId</code> and <code>revision</code>.
          When the text changes, change <code>revision</code> too. A span
          made on another source or another revision is reported in an alert
          and is never moved to the new text.
        </>,
        <>
          Overlapping spans are rejected in this release. Spans that only
          touch, where one ends at the offset where the next begins, are fine.
          Selecting text that runs into a tagged span leaves the tag buttons
          off and says why in the status line, so remove that span first.
        </>,
        <>
          Span ids are positional. A new span gets the id{" "}
          <code>&quot;start-end&quot;</code>, such as{" "}
          <code>&quot;42-60&quot;</code>. If another span already has that
          id, the component adds <code>&quot;-2&quot;</code>,{" "}
          <code>&quot;-3&quot;</code> and so on, such as{" "}
          <code>&quot;42-60-2&quot;</code>, and uses the first one that&apos;s
          free. Ids you pass in can be anything, as long as they are unique
          and not blank (empty or only whitespace). They are never trimmed, so{" "}
          <code>&quot; a &quot;</code> and <code>&quot;a&quot;</code> are two
          different ids.
        </>,
        <>
          The text is never trimmed or normalized, so leading spaces, tabs,
          line breaks and Unicode forms stay as you stored them. Windows line
          endings (<code>\r\n</code>) count as two code units in the offsets.
        </>,
        <>
          Keyboard selection happens in a read-only textarea that holds a copy
          of the text. In a textarea, browsers let people move through the
          text with the arrow keys and extend a selection with Shift, with
          nothing to turn on. On ordinary page text that only works with caret
          browsing turned on, or when the page makes the text editable. The
          textarea is read-only in code, not with the{" "}
          <code>readonly</code> attribute, because Safari won&apos;t move the
          caret with the arrow keys in a <code>readonly</code> field. It has{" "}
          <code>aria-readonly=&quot;true&quot;</code>, asks for no on-screen
          keyboard, and refuses or undoes every edit.
          Turning keyboard mode on swaps the highlighted text for the
          textarea, and the list of tagged spans below stays on the page.
          After you leave keyboard mode, the selection you made there stays
          chosen. The status line still shows it and the tag buttons still
          work, even though the text isn&apos;t highlighted.
        </>,
        <>
          <code>getSpanAnnotatorCompletion</code> and{" "}
          <code>getSpanAnnotatorDecision</code> use the same checks as the
          submit button, so a host form can call them without rendering the
          component. <code>validateSpanConfig</code>,{" "}
          <code>validateSpans</code>, <code>describeSpanConfigIssue</code> and{" "}
          <code>describeSpanIssue</code> return and explain the problems as
          typed objects and sentences. <code>isGraphemeBoundary</code> tells
          whether an offset falls between two characters, and{" "}
          <code>getGraphemeSegmentation</code> tells how it decides. They live
          in{" "}
          <code>span-annotator-state.ts</code>, which has no React and no{" "}
          <code>&quot;use client&quot;</code>. In a Server Component, import
          them from <code>span-annotator-state</code>, not from{" "}
          <code>span-annotator</code>.
        </>,
      ],
    },
    props: [
      {
        name: "source",
        type: "SpanSource",
        required: true,
        description: (
          <>
            The response to annotate: a stable, non-blank <code>id</code>, the{" "}
            <code>text</code>, a non-blank <code>revision</code> and an
            optional <code>label</code> for the heading. An empty{" "}
            <code>text</code> is allowed and shows &quot;Empty response&quot;.
            An id or revision that is empty or only whitespace, or a{" "}
            <code>text</code> that isn&apos;t a string, is rejected with an
            alert that says why. A new <code>id</code> or{" "}
            <code>revision</code> starts afresh, even when the text is the
            same: the selection is dropped, keyboard mode ends and the last
            announcement is cleared. If that removes or disables the control
            that had focus, focus moves into the annotator, as the
            accessibility notes describe.
          </>
        ),
      },
      {
        name: "tags",
        type: "readonly SpanTag[]",
        required: true,
        description: (
          <>
            The tags a person can choose. Each has a unique, non-blank{" "}
            <code>id</code>, a <code>label</code>, a unique short{" "}
            <code>code</code> and a <code>marker</code> (the underline style:{" "}
            <code>solid</code>, <code>double</code>, <code>dotted</code>,{" "}
            <code>dashed</code> or <code>wavy</code>). A tag may carry a{" "}
            <code>description</code>. It is kept with the tag and is not
            displayed in this release. An empty list, duplicate ids or codes,
            an empty label and an unknown marker are rejected with an alert
            that says why.
          </>
        ),
      },
      {
        name: "value",
        type: "readonly Span[]",
        required: true,
        description: (
          <>
            The tagged spans. Each has an <code>id</code>, a{" "}
            <code>sourceId</code> (the <code>id</code> of the source it was
            made on), <code>start</code>, <code>end</code>,{" "}
            <code>quote</code>, <code>revision</code> and <code>tagId</code>.
            A span that is invalid for this text is reported and never
            repaired or skipped: a duplicate id or one that is empty or only
            whitespace, another source or
            another revision (checked before the offsets, which only make
            sense against the text they were made on), offsets that
            aren&apos;t whole numbers, a range outside the text or with
            nothing in it, a quote that doesn&apos;t
            match the text, a start or end that splits a surrogate pair (half
            of an emoji or another character outside the Basic Multilingual
            Plane), an
            unknown tag, or an overlap with another span.
            While any span is invalid, tagging, removing and submitting are
            off.
          </>
        ),
      },
      {
        name: "onValueChange",
        type: "(value: SpanAnnotatorValue) => void",
        required: true,
        description:
          "Called with the new list when a span is tagged or removed. A tagged span is placed in text order. The array is new each time; your array is never changed.",
      },
      {
        name: "required",
        type: "boolean",
        required: false,
        defaultValue: "false",
        description:
          "Ask for at least one span. By default, tagging nothing is a valid answer, because \"no problems found\" is a result too.",
      },
      {
        name: "disabled",
        type: "boolean",
        required: false,
        defaultValue: "false",
        description:
          "Turns off the keyboard toggle, the tag buttons, Clear selection, each Remove button and submit. Keyboard mode ends, and it doesn't come back on by itself when disabled is set back to false. Selecting text with the mouse still updates the status line, but nothing can be tagged.",
      },
      {
        name: "mode",
        type: "\"form\" | \"embedded\"",
        required: false,
        defaultValue: "\"form\"",
        description:
          "Form mode renders a form with a submit button. Embedded mode renders neither, so a host form can own the submit.",
      },
      {
        name: "onSubmit",
        type: "(decision: SpanAnnotatorDecision) => void | Promise<void>",
        required: false,
        description: (
          <>
            Form mode only; required there, and not allowed in embedded mode.
            Called with <code>{"{ sourceId, revision, spans }"}</code>, with the
            spans in text order. A second submit is ignored while the first is
            running. If it throws or rejects, the tagged spans stay and an
            alert offers another try. Return the promise from{" "}
            <code>onSubmit</code>, so the component knows when and whether the
            save finished. If you return nothing and drive{" "}
            <code>submitting</code> yourself, &ldquo;Annotations
            submitted.&rdquo; never shows.
          </>
        ),
      },
      {
        name: "onError",
        type: "(error: unknown) => void",
        required: false,
        description:
          "Form mode only. Called with the rejection from onSubmit, after the form is ready to submit again. If onError throws, the exception is reported with reportError, or console.error where that isn't available.",
      },
      {
        name: "submitting",
        type: "boolean",
        required: false,
        description:
          "Form mode only. Set it while your own code is saving. As during the component's own pending state, the tag buttons, Clear selection, each Remove button and submit turn off, submit reads \"Submitting...\" and \"Submitting annotations.\" is announced. The keyboard toggle, the textarea and \"Select the whole sentence\" stay on, so people can keep reading and selecting. A failed submission's error message waits until it clears.",
      },
      {
        name: "showValidation",
        type: "boolean",
        required: false,
        defaultValue: "false",
        description: (
          <>
            Embedded mode only. Shows &quot;Tag at least one span.&quot; when{" "}
            <code>required</code> is set and nothing is tagged. In form mode
            the message appears after a submit attempt.
          </>
        ),
      },
      {
        name: "className",
        type: "string",
        required: false,
        description: "Added to the outer element.",
      },
    ],
    types: spanAnnotatorTypes,
    keyboard: {
      rows: [
        {
          keys: [["Tab"], ["Shift", "Tab"]],
          action:
            "Moves through the controls in page order: the textarea (in keyboard mode), the keyboard toggle, \"Select the whole sentence\" (in keyboard mode), the tag buttons, Clear selection, each Remove button and Submit. Buttons that can't be used yet are skipped.",
        },
        {
          keys: [["Enter"], ["Space"]],
          action:
            "On \"Select with the keyboard\", turns keyboard mode on and moves focus into the textarea. On \"Done selecting\", turns it off.",
        },
        {
          keys: [
            ["ArrowLeft"],
            ["ArrowRight"],
            ["ArrowUp"],
            ["ArrowDown"],
          ],
          action:
            "In the textarea, moves the caret. The browser does this, not the component.",
        },
        {
          keys: [
            ["Shift", "ArrowLeft"],
            ["Shift", "ArrowRight"],
            ["Shift", "ArrowUp"],
            ["Shift", "ArrowDown"],
          ],
          action:
            "In the textarea, extends the selection. The browser does this too. The status line shows the selected quote as you go.",
        },
        {
          keys: [
            ["Ctrl", "Shift", "ArrowLeft"],
            ["Ctrl", "Shift", "ArrowRight"],
            ["Option", "Shift", "ArrowLeft"],
            ["Option", "Shift", "ArrowRight"],
          ],
          action:
            "In the textarea, extends the selection a word at a time: Ctrl on Windows and Linux, Option on macOS. These come from the browser, not the component.",
        },
        {
          keys: [["Enter"]],
          action:
            "In the textarea, moves focus to the first tag button when the selection can be tagged. With nothing selected, or a selection that overlaps a span, it does nothing.",
        },
        {
          keys: [["Enter"], ["Space"]],
          action:
            "On a tag button, tags the selection. A held Enter is ignored, so key repeat can't tag by accident. In keyboard mode focus goes back to the textarea, with the caret at the end of the new span. Otherwise, if focus was on the button, it goes to the keyboard toggle.",
        },
        {
          keys: [["Escape"]],
          action:
            "In the textarea, turns keyboard mode off and returns focus to the toggle.",
        },
        {
          keys: [["Escape"]],
          action:
            "On a tag button, while keyboard mode is on, returns focus to the textarea.",
        },
        {
          keys: [["Enter"], ["Space"]],
          action:
            "On \"Select the whole sentence\", selects the sentence around the caret. The button appears in keyboard mode, and only where the browser has Intl.Segmenter.",
        },
        {
          keys: [["Enter"], ["Space"]],
          action:
            "On a Remove button, removes that span. Focus moves to the next Remove button, or the previous one if it was last, or the \"Tagged spans\" heading if none is left.",
        },
        {
          keys: [
            ["Ctrl", "Enter"],
            ["Cmd", "Enter"],
          ],
          action:
            "Form mode: submits, as Submit does, when focus is inside the component and Submit is on. It works from the keyboard textarea, and a held key doesn't submit again. Embedded mode has no shortcut.",
        },
      ],
      note: "The component ignores keys while an IME is composing text, and any key pressed with a modifier held apart from Ctrl+Enter and Cmd+Enter in form mode, so the browser's own selection shortcuts work untouched. Tag buttons are named by code and label, such as \"UNC Unclear\".",
    },
    states: [
      {
        id: "empty",
        title: "Empty response",
        description:
          "The text is an empty string. The annotator says \"Empty response\", offers nothing to select, and keeps the keyboard toggle off.",
        example: <SpanAnnotatorEmptyState />,
      },
      {
        id: "stale",
        title: "Stale revision",
        description: (
          <>
            The span was made on revision <code>&quot;r0&quot;</code>, and the
            text is now <code>&quot;r1&quot;</code>. The annotator shows an
            alert that says so and turns tagging, removing and submitting off.
            It does not move the span to the new text. That is for your
            application to resolve.
          </>
        ),
        example: <SpanAnnotatorStaleState />,
      },
      {
        id: "overlap",
        title: "Overlapping spans",
        description:
          "Two spans share the words \"four lanes\". Overlapping spans are rejected in this release, so the annotator shows an alert naming both and turns tagging, removing and submitting off.",
        example: <SpanAnnotatorOverlapState />,
      },
      {
        id: "unicode",
        title: "Emoji and flags",
        description:
          "One span covers a family emoji (eight UTF-16 code units joined into one character) and another covers a flag (two letters shown as one symbol). Each highlight holds exactly its quote. Where the browser has Intl.Segmenter, a selection never ends in the middle of either.",
        example: <SpanAnnotatorUnicodeState />,
      },
      {
        id: "narrow",
        title: "Narrow container",
        description:
          "The layout follows the container's width, not the viewport's. This one sits in a 320px box, and the controls wrap and the text breaks inside it.",
        example: <SpanAnnotatorNarrowState />,
      },
    ],
    accessibility: [
      "Each tag button is named by its code and its label, such as \"UNC Unclear\", so the name holds the text people see on it.",
      "Each highlight is a native mark element with visually hidden text before it (\"Unclear: \") and after it (\" (end of Unclear)\"), because a mark alone isn't announced. The short code beside a highlight is decoration and is hidden from screen readers, and so is the code in the span list. The label is read instead.",
      "A tag is never shown by color alone. Each tag has a code and an underline style, and the code is written next to the highlight.",
      "Mouse selection works on the real text, so the browser's own selection, copy and find work as usual. Keyboard selection uses a labelled read-only textarea with a hint, so the usual caret and selection keys work.",
      "Text direction follows the response. The text and the keyboard textarea take their direction from their own content, so a right-to-left response shows right to left. The hidden tag labels and the codes beside highlights don't count toward it. Each quote in the status line and the span list sits in a bdi element, so it keeps its own direction inside the sentence around it.",
      "The keyboard toggle reads \"Select with the keyboard\", and \"Done selecting\" while keyboard mode is on. It has no pressed state, because the label already says which mode it is in.",
      "A status line shows the selected quote, or says \"Select some text to tag it.\", or explains that a selection overlaps a tagged span. Tagging and removing are announced in a separate status region, such as \"Tagged “made of solid gold” as Unsupported claim.\" Quotes longer than 60 characters are shortened in these messages.",
      "Each Remove button is named \"Remove span 1, Unclear\", with the position and label hidden visually. After a removal, focus moves to a nearby Remove button or the \"Tagged spans\" heading, so it is never lost.",
      "When a new response, revision or text removes or disables the control that has focus, such as a tag button, Clear selection or the keyboard textarea, focus moves to the keyboard toggle. If the toggle can't be used, as for an empty response, invalid spans or a disabled annotator, focus moves to the \"Tagged spans\" heading instead, and if that isn't shown either, because the new configuration is invalid, to the annotator's heading. Focus that is still on a control that works, or that is outside the annotator, stays where it is.",
      "In form mode, \"Submitting annotations.\" and \"Annotations submitted.\" are announced from a status region outside the form, because a busy form can silence live regions inside it. A failed submit shows \"Could not submit. Try again.\" in an alert, and focus returns to the submit button if the submit took it away.",
      "Invalid configuration and invalid spans each show an alert that lists every problem.",
      "The layout follows the width of the component's container, not the viewport. Colors come from the shadcn tokens, so the component follows light and dark themes.",
      "The target is WCAG 2.2 AA. The component has been checked with axe in light and dark themes, used with the keyboard alone and tried in a 320px container. evalcn makes no conformance claim until manual testing with assistive technology has been carried out and logged.",
    ],
    motion: "This component doesn't animate.",
    appResponsibilities: [
      "Pass the revision your backend stores with the text, and make a new one whenever the text changes. Spans made on another revision are rejected, not carried over.",
      "Keep the source text exactly as stored. Don't trim it or change its Unicode form or line endings before passing it in, or the offsets won't match the text you saved.",
      "Resolve spans that have gone stale yourself, for example by re-annotating or by mapping them to the new text. The component only rejects them.",
      "Set the page language with <html lang>, so screen readers pronounce the text correctly.",
      <>
        Decide whether tagging nothing counts as an answer. By default it
        does. Set <code>required</code> when it should not.
      </>,
      "Store the decision, and keep the quote with each span. It is what lets you check later that the offsets still point at the same words.",
      "Treat the text as untrusted model output. It is shown as plain text, and you shouldn't build markup from it.",
      "Don't present synthetic text as real model output. Label it, as the demo above does.",
    ],
    limitations: [
      "Overlapping spans are rejected in this release. Touching spans are fine.",
      "Plain text only. There is no rich text and no markup inside the response.",
      "Tag and remove announcements, and the selected quote in the status line, shorten a quote to its first 60 characters, followed by \"…\". The full quote stays on the page and in the span list.",
      "The keyboard textarea relies on the page's base styles to use the same font as the rendered text: Tailwind's preflight sets font: inherit on form controls. Without preflight it may fall back to the browser's default textarea font.",
      "Where the browser has Intl.Segmenter, sentence and character boundaries come from it and don't change with the page language. Abbreviations such as \"Mr.\" can end a sentence early, so \"Select the whole sentence\" may pick a shorter range. Shift with the arrow keys extends it.",
      "Touch selection isn't specially handled and hasn't been tested on touch devices.",
      "Full character boundaries need Intl.Segmenter. Where it is missing, only surrogate pairs are kept together. A selection still keeps an emoji that is a single code point whole, but it can split a combining mark from its letter, a ZWJ sequence such as a family emoji, a flag or a \\r\\n line ending. getGraphemeSegmentation() returns \"code-point\" in that mode, so your application can detect it. \"Select the whole sentence\" isn't shown there either, and the keyboard and mouse selection still work.",
      "The component uses Intl.Segmenter, so TypeScript needs lib ES2022 or later. A fresh create-next-app already has it, since its lib includes \"esnext\". With lib set to ES2020 or ES2021, tsc reports that Segmenter doesn't exist on Intl until lib is raised.",
      "A stored span with an edge inside a longer cluster, such as between a letter and its accent, is accepted and drawn exactly as stored, so its highlight can start or end partway through a character as people see it. A new selection that touches the rest of that character snaps outward to the whole character, so it overlaps the stored span and can't be tagged until that span is removed.",
      "A tag's description is kept with the tag and is not displayed in this release.",
      "No virtualization. A very long text renders in full.",
      "Invalid configuration and invalid spans are rejected, not repaired: each shows an alert that says why.",
      "Text selected before React has loaded stays highlighted, but it has to be selected again before it can be tagged.",
      earlySubmitLimitation,
    ],
  },
  "expected-actual": {
    title: "Expected / Actual",
    status:
      "Preview. The API may still change before 1.0.",
    summary:
      "Two JSON values compared field by field, in a native table. Each field reads Match, Different, Missing or Not expected in words, and a summary line counts them. It shows what differs and decides nothing about whether the difference matters.",
    example: <ExpectedActualDemo />,
    install: {
      command: installCommand("expected-actual"),
      note: (
        <>
          With the default aliases the command writes{" "}
          <code>components/evalcn/expected-actual.tsx</code> and{" "}
          <code>components/evalcn/expected-actual-state.ts</code>. It adds no
          dependencies beyond the shadcn <code>utils</code> helper.{" "}
          <InstallNotes name="expected-actual" />
        </>
      ),
    },
    usage: {
      code: expectedActualUsage,
      notes: [
        <>
          Both values are JSON. JSON <code>null</code> is a value, so a key
          that is <code>null</code> on one side and absent on the other isn&apos;t
          a match: the row reads &quot;Missing&quot; or &quot;Not expected&quot;, and the
          absent side says &quot;Not present&quot;.
        </>,
        <>
          Objects are compared by key, so the order of keys doesn&apos;t matter.
          Arrays are compared by index: the first item against the first
          item, and so on. An item that is only in one array is missing or not
          expected.
        </>,
        <>
          Types are strict. The number <code>1</code> and the string{" "}
          <code>&quot;1&quot;</code> are different, and so are <code>0</code> and{" "}
          <code>false</code>. Strings are compared exactly: no trimming, no
          case folding and no Unicode normalization.
        </>,
        <>
          <code>tolerance</code> applies to two numbers only. They match when
          they are no further apart than the tolerance, so the default of 0
          means exactly equal. It doesn&apos;t touch strings or anything else.
        </>,
        <>
          When one side has an object or array where the other has something
          else, the whole subtree is one row. The component doesn&apos;t list each
          field under it as missing.
        </>,
        <>
          A documented deviation from the shared API conventions: there is no{" "}
          <code>mode</code>, <code>value</code>, <code>onValueChange</code> or{" "}
          <code>onSubmit</code>, and no completion or decision helper. It
          collects no judgment, so there is no form, no embedded mode and no
          payload. The only state it keeps is whether matching fields are
          shown, and <code>defaultShowMatches</code> sets where that starts.
        </>,
        <>
          The input boundary. A caller in plain JavaScript can pass anything,
          so every value is checked before it is compared. Properties are read
          through descriptors, so a getter never runs. Sparse arrays, arrays
          with extra properties, symbol keys, getters and setters and hidden
          (non-enumerable) keys are rejected, each with its path, and so is
          anything that isn&apos;t JSON, such as <code>undefined</code>, a
          function, a <code>Date</code> or a <code>Map</code>. A cycle,{" "}
          <code>NaN</code>, <code>Infinity</code> and nesting deeper than 100
          levels are rejected too. Nothing is repaired or skipped.
        </>,
        <>
          Three limits keep a large input from freezing the page. Each is a
          positive whole number, and you can set any of them through{" "}
          <code>limits</code>. <code>maxNodes</code> (10,000 by default) is the
          most values checked, across both sides together. Past it the table
          says &quot;Too large to compare here&quot; and compares nothing.{" "}
          <code>maxRows</code> (500) is the most rows the table draws, and{" "}
          <code>maxValueLength</code> (2,000) is the most characters one cell
          shows. The last two only change what is drawn. The verdict and the
          counts always cover everything, and the table says how many rows or
          characters were left out.
        </>,
        <>
          <code>compareExpectedActual</code>, <code>validateJsonValue</code>{" "}
          and <code>describeExpectedActualIssue</code> live in{" "}
          <code>expected-actual-state.ts</code>, which has no React and no{" "}
          <code>&quot;use client&quot;</code>. In a Server Component, import them
          from <code>expected-actual-state</code>, not from{" "}
          <code>expected-actual</code>. Numbers in the component&apos;s own copy
          use en-US digit grouping.
        </>,
      ],
    },
    props: [
      {
        name: "label",
        type: "string",
        required: true,
        description:
          "The heading. It also names the table and the scrolling region around it, so give each one on a page its own label.",
      },
      {
        name: "expected",
        type: "JsonValue",
        required: true,
        description: (
          <>
            What you were expecting. Any JSON value, including{" "}
            <code>null</code>. A value that isn&apos;t JSON is rejected with an
            alert that says why.
          </>
        ),
      },
      {
        name: "actual",
        type: "JsonValue",
        required: true,
        description: "What you got. The same rules as expected.",
      },
      {
        name: "tolerance",
        type: "number",
        required: false,
        defaultValue: "0",
        description:
          "How far apart two numbers can be and still match. A finite number of 0 or more. Anything else is rejected.",
      },
      {
        name: "defaultShowMatches",
        type: "boolean",
        required: false,
        defaultValue: "false",
        description:
          "Whether matching fields start out in the table. The toggle button changes it after that. It is read once, so changing the prop later does nothing.",
      },
      {
        name: "limits",
        type: "ExpectedActualLimits",
        required: false,
        description: (
          <>
            Three optional caps, each a positive safe integer.{" "}
            <code>maxNodes</code> is the most values checked across both sides,
            default 10,000. Over it, nothing is compared. <code>maxRows</code>{" "}
            is the most rows drawn, default 500. <code>maxValueLength</code> is
            the most characters of compact JSON in one cell, default 2,000.
            The defaults are in <code>DEFAULT_EXPECTED_ACTUAL_LIMITS</code>.
          </>
        ),
      },
      {
        name: "className",
        type: "string",
        required: false,
        description: "Added to the outer element.",
      },
    ],
    types: expectedActualTypes,
    keyboard: {
      rows: [
        {
          keys: [["Tab"], ["Shift", "Tab"]],
          action:
            "Moves to the Show matching fields button, then to the scrolling table region, and on to whatever follows.",
        },
        {
          keys: [["Space"], ["Enter"]],
          action: "On the toggle, shows or hides the fields that match.",
        },
        {
          keys: [["ArrowLeft"], ["ArrowRight"]],
          action:
            "With the table region focused, scrolls it sideways, so a wide value can be read.",
        },
      ],
      note: "The table is read-only. Nothing in it is a control, so the only tab stops are the toggle and the scroll region.",
    },
    states: [
      {
        id: "matches",
        title: "Everything matches",
        description:
          "Both values are the same. The summary says so, and the table says \"Every field matches.\" instead of drawing an empty one. The toggle can still show the fields.",
        example: <ExpectedActualMatchesState />,
      },
      {
        id: "mixed",
        title: "Some fields differ",
        description:
          "The summary counts the differences by kind. The table shows only those rows. Each says Different, Missing or Not expected in words, next to its symbol, and the matching fields are one press away.",
        example: <ExpectedActualMixedState />,
      },
      {
        id: "type-mismatch",
        title: "A number against a string",
        description:
          "The tool call asked for 1 and got \"1\". Types are strict, so these are different, and the quotes show which is which.",
        example: <ExpectedActualTypeMismatchState />,
      },
      {
        id: "subtree",
        title: "A changed subtree",
        description:
          "An object on one side and null on the other is one row for the whole customer, not a row for every field inside it.",
        example: <ExpectedActualSubtreeState />,
      },
      {
        id: "null-vs-missing",
        title: "Null against missing",
        description:
          "A middle name that is null on both sides matches. A nickname that is null in the expected value and absent from the actual one is Missing, and a suffix that is absent from the expected value but null in the actual one is Not expected. The absent side reads \"Not present\".",
        example: <ExpectedActualNullState />,
      },
      {
        id: "invalid",
        title: "Input that isn't JSON",
        description:
          "A value that refers back to itself, a NaN and a getter. Each is rejected with an alert that gives the reason and the path, and none is compared, so a rejected input never reads as a match.",
        example: <ExpectedActualInvalidState />,
      },
      {
        id: "too-large",
        title: "Too large to compare",
        description:
          "This one sets limits.maxNodes to 20, so a list of 15 values on each side is over it. The alert says so and nothing is compared.",
        example: <ExpectedActualTooLargeState />,
      },
      {
        id: "capped",
        title: "Capped rows and values",
        description:
          "This one sets maxRows to 3 and maxValueLength to 40. The table draws three rows and says how many there are, and a long value says how many characters it left out. The summary above still counts every field.",
        example: <ExpectedActualCappedState />,
      },
      {
        id: "narrow",
        title: "Narrow container",
        description:
          "The layout follows the container's width, not the viewport's. This one sits in a 320px box, and the table scrolls sideways inside it with the field names pinned on the left.",
        example: <ExpectedActualNarrowState />,
      },
    ],
    accessibility: [
      <>
        The comparison is a native <code>&lt;table&gt;</code> with a caption,
        column headers and a row header for each field, so a screen reader
        announces the field for every value.
      </>,
      "Every result is a word as well as a symbol: Match, Different, Missing or Not expected. Differing rows also have a tinted background, but nothing depends on the tint. An absent value reads \"Not present\".",
      "The summary line is plain text above the table, so the verdict and the counts come before the rows. Rows and characters left out are stated in text too.",
      "The matching-fields toggle is a button with aria-pressed. It has a visible focus ring.",
      "A table wider than its container scrolls inside its own region. The region is a tab stop, so keyboard users can scroll it, and the field names stay in view on the left.",
      "Rejected input is an alert that says what is wrong in words. For a problem inside a value, it names the side and the path too.",
      "The layout follows the width of the component's container, not the viewport.",
      "The target is WCAG 2.2 AA. evalcn makes no conformance claim until manual testing with assistive technology has been carried out and logged.",
    ],
    motion: "This component doesn't animate.",
    appResponsibilities: [
      "Parse the JSON yourself, and show the parse error when it fails. The component takes values, not text.",
      "Decide what \"expected\" means for your task. It might be a reference answer, a schema example or the last good run. The table says what differs and not whether that is acceptable.",
      <>
        Raise <code>limits.maxNodes</code> deliberately if your values are
        large, and only as far as you need. The comparison reruns
        whenever <code>expected</code>, <code>actual</code>,{" "}
        <code>tolerance</code> or a limit changes identity, so pass stable
        values: parse outside render, or memoize.
      </>,
      "Give each comparison its own label when several share a page, so each table and region has a distinct name.",
      "Treat model output as untrusted. Values are shown as plain text, and you shouldn't build markup from them.",
      "Label synthetic values as synthetic, as the demo above does. Don't present them as real model output or benchmark results.",
      <>
        Set the page language with <code>&lt;html lang&gt;</code>, so screen
        readers pronounce the text correctly.
      </>,
    ],
    limitations: [
      "Arrays are compared by position. There is no order-insensitive mode, so the same items in a different order show as different.",
      "There is no inline word diff inside a long string. A changed string is one row with both values. For prose, use Pairwise Compare.",
      "Inputs with more than limits.maxNodes values aren't compared at all.",
      "The table shows at most limits.maxRows rows, and each value up to limits.maxValueLength characters. The summary and the counts still cover everything.",
      "A Proxy can't be detected, and it's outside the supported contract. Its traps may run code when the value is read.",
      "Plain objects from another realm, such as an iframe, are rejected as non-plain objects. Arrays from another realm are accepted.",
      "Data typed with an interface doesn't satisfy JsonValue. Declare such shapes with a type alias, or pass parsed JSON.",
      "Invisible, bidirectional and no-break-space characters are shown as \\uXXXX escapes, so a zero-width space or a right-to-left override can't hide. A joined emoji shows its \\u200d joiners. Values that differ only by Unicode form (NFC against NFD) or by look-alike letters, such as a Latin and a Cyrillic a, still look the same and are marked Different.",
      "Invalid input is rejected, not repaired: a value that isn't JSON, a cycle, a number that isn't finite, a bad tolerance or a bad limit each shows an alert that says why.",
      "No virtualization. The rows you allow are drawn in full.",
    ],
  },
  "rubric-builder": {
    title: "Rubric Builder",
    status:
      "Preview. The API may still change before 1.0.",
    summary:
      "Write a rubric, or revise one that reviewers have already scored against. It edits number scales, Yes / No and Choice criteria with anchors and weights, marks every problem on its own field, locks the ids that saved scores use, sorts a revision's changes into those that affect saved scores and those that don't, and can try the rubric on a sample. It builds the rubric and scores nothing itself.",
    example: <RubricBuilderDemo />,
    install: {
      command: installCommand("rubric-builder"),
      note: (
        <>
          With the default aliases the command writes{" "}
          <code>components/evalcn/rubric-builder.tsx</code> and{" "}
          <code>components/evalcn/rubric-builder-state.ts</code>, plus Rubric
          Scorer&apos;s <code>rubric-scorer.tsx</code> and{" "}
          <code>rubric-scorer-scoring.ts</code> unchanged, because the builder
          checks a rubric and scores a test with the scorer&apos;s own code. It
          adds no dependencies beyond the shadcn <code>utils</code> helper. If
          you have already installed Rubric Scorer and edited your copy of
          those two files, merge them by hand rather than overwriting.{" "}
          <InstallNotes name="rubric-builder" />
        </>
      ),
    },
    usage: {
      code: rubricBuilderUsage,
      notes: [
        <>
          The value is a draft, not a <code>Rubric</code>. Every field holds the
          text the person typed, so &quot;1.&quot;, &quot;-&quot; and a
          half-finished label survive typing and nothing is rewritten under
          their cursor. <code>getRubricBuilderDecision(value)</code> turns a
          complete draft into a real <code>Rubric</code>, and returns{" "}
          <code>null</code> while the draft has problems.{" "}
          <code>getRubricBuilderCompletion</code> lists them.{" "}
          <code>rubricToBuilderValue(rubric)</code> goes the other way, to load
          an existing rubric, and <code>emptyRubricBuilderValue()</code> starts
          a new one.
        </>,
        <>
          Number fields are plain text inputs, and they accept decimal numbers
          only: &quot;Enter a decimal number, such as 4, -1 or 0.5.&quot;
          &quot;0x10&quot;, &quot;1,000&quot; and &quot;1e999&quot; are
          rejected, and &quot; 4 &quot; reads as 4 while the field still shows
          what was typed. They are not <code>type=&quot;number&quot;</code>,
          because a browser rewrites those and some keypads can&apos;t type
          &quot;-&quot;.
        </>,
        <>
          Ids and option values are locked when a rubric is loaded, if they
          were non-blank and unique then, because saved scores point at them.
          The lock is set at load time, so a new criterion that copies a
          locked id gets the duplicate problem and the locked one stays
          locked. A blank or repeated id comes in editable, so it can be
          fixed. When the Label field loses focus with the Id blank, the Id is
          filled from the label: lowercase letters and digits joined by
          hyphens, at most 64 characters. A slug another criterion already has
          gets &quot;-2&quot;, then &quot;-3&quot;. A label with no letters or
          digits gives no id, so the person types one.
        </>,
        <>
          Each weight shows its share of the total. Only number scales, and Yes
          / No or Choice criteria that count toward the score, are in the
          total, whatever their weight, and every counted criterion is assumed
          to be scored and applicable. A Yes / No or Choice criterion that
          doesn&apos;t count reads &quot;Doesn&apos;t count toward the
          score&quot;.
        </>,
        <>
          Pass <code>publishedRubric</code>, the version saved scores were made
          against, and a &quot;Changes from the published rubric&quot; section
          lists what the draft would do.{" "}
          <code>compareRubricRevisions(previous, next)</code> does the same
          work with the scorer&apos;s own math, and{" "}
          <code>onSubmit</code> receives its result as <code>revision</code>.
          A change is breaking when it can change a criterion&apos;s score or
          the aggregate: a removed criterion or option, a new type, a different
          range or direction, a changed score mapping, a changed weight, a new
          scored criterion, and not-applicable taken away. Wording, order,
          anchors, a step, which criteria are required, a new option, the
          rubric&apos;s name and a new criterion that can&apos;t count toward
          the score are not.{" "}
          <code>comparable: false</code> is the cue to issue a new rubric id or
          version, because old scores stop being comparable with new ones. The
          section never blocks saving.
        </>,
        <>
          <code>onTest</code> receives the rubric as it is now and the whole
          sample, and your judge answers each criterion. The builder scores
          those answers with Rubric Scorer&apos;s own code and shows the
          result, the sample it was for and, when the draft or the sample has
          changed since, that the result is out of date. Answers that don&apos;t
          fit the rubric are listed, never repaired. It never calls a model
          itself.
        </>,
        <>
          In form mode the component owns a <code>&lt;form&gt;</code> and the
          Save button. In embedded mode there is no form and no Save, so an
          outer component can own the one form, and{" "}
          <code>showValidation</code> turns the problems on. Save stays enabled
          while the draft is incomplete: saving then shows the problems and
          calls nothing.
        </>,
        <>
          In embedded mode, pressing Enter in a Label field submits the
          outer form before the blank id has been filled from the label. The
          builder then asks for an id. In form mode the builder fills the id
          first, so the same key press saves.
        </>,
        <>
          The state module (<code>rubric-builder-state.ts</code>) has no React
          and no <code>&quot;use client&quot;</code>. Import the conversion,
          completion, decision and comparison helpers from it in a Server
          Component or on the server, so the saved rubric is checked with the
          same code the form used.
        </>,
      ],
    },
    props: [
      {
        name: "value",
        type: "RubricBuilderValue",
        required: true,
        description:
          "The draft. Start from emptyRubricBuilderValue() or rubricToBuilderValue(rubric). You own it.",
      },
      {
        name: "onValueChange",
        type: "(value: RubricBuilderValue) => void",
        required: true,
        description:
          "Called with the next draft on every edit. Only the criterion, anchor or option that changed is a new object.",
      },
      {
        name: "label",
        type: "string",
        required: false,
        defaultValue: '"Rubric"',
        description:
          "The heading, and the name of the form or section. Give each builder on a page its own label.",
      },
      {
        name: "publishedRubric",
        type: "Rubric",
        required: false,
        description:
          'The version saved scores were made against. Adds the "Changes from the published rubric" section and the revision passed to onSubmit. Without it the revision is null.',
      },
      {
        name: "mode",
        type: '"form" | "embedded"',
        required: false,
        defaultValue: '"form"',
        description:
          "Form mode renders a <form> with a Save button. Embedded mode renders neither, so an outer component can own the one form.",
      },
      {
        name: "onSubmit",
        type: "(rubric: Rubric, revision: RubricRevisionComparison | null) => void | Promise<void>",
        required: false,
        description:
          "Form mode only, and required there. Called with the rubric when the draft is complete, and with the comparison against publishedRubric. A function that takes only the rubric is fine. Not accepted in embedded mode.",
      },
      {
        name: "onError",
        type: "(error: unknown) => void",
        required: false,
        description:
          "Form mode only. Called with the rejection when onSubmit throws or rejects, after the component has settled its own submit state. If it throws, the exception is reported with reportError.",
      },
      {
        name: "submitting",
        type: "boolean",
        required: false,
        description:
          "Form mode only. Your own pending state. The controls and Save are disabled, and the save error is hidden, while it is true.",
      },
      {
        name: "showValidation",
        type: "boolean",
        required: false,
        description:
          "Embedded mode only. Marks every problem on its field and lists them. In form mode they show after the first attempt to save.",
      },
      {
        name: "onTest",
        type: "(rubric: Rubric, sample: RubricTestSample) => Promise<RubricTestResult>",
        required: false,
        description:
          'Adds the "Test the rubric" group. Receives copies of the rubric as it is now and of the picked sample, { id, label, content }. Needs testSamples, and the reverse.',
      },
      {
        name: "testSamples",
        type: "readonly RubricTestSample[]",
        required: false,
        description:
          'The samples to pick from, by label. With none, the group says "Add a sample to test with."',
      },
      {
        name: "disabled",
        type: "boolean",
        required: false,
        description:
          "Disables every control that edits, tests or saves, and Ctrl+Enter. Criteria still open and close, so the rubric can be read. Nothing is removed from the page.",
      },
      {
        name: "className",
        type: "string",
        required: false,
        description: "Added to the outer element.",
      },
    ],
    types: rubricBuilderTypes,
    keyboard: {
      rows: [
        {
          keys: [["Tab"], ["Shift", "Tab"]],
          action:
            "Moves through the fields in reading order. In a criterion, its title comes first, then Move up, Move down and Remove, then Type, Label, Id and the rest. The fields of a closed criterion are skipped.",
        },
        {
          keys: [["Enter"], ["Space"]],
          action:
            "Presses the focused button: open or close a criterion, move, remove, add, run a test. Holding Enter does it once, not once per repeat, and holding it in a field submits once. In a multi-line field it still types new lines.",
        },
        {
          keys: [["←"], ["→"], ["↑"], ["↓"]],
          action:
            "On Better is, moves to the other direction and chooses it, as native radio buttons do. On a select, they change the picked option.",
        },
        {
          keys: [["Escape"]],
          action:
            "In a confirmation, the same as Keep: nothing is removed or changed, and focus goes back to the control that asked.",
        },
        {
          keys: [["Ctrl", "Enter"], ["⌘", "Enter"]],
          action:
            "Saves from anywhere in the form, in form mode. Nothing happens while the builder is disabled or a save is pending. It ignores key repeat and IME composition.",
        },
      ],
      note: "There are no single-character shortcuts. After a move, focus stays on the same button of the moved item, or on the other move button when it has reached an end. Closing a criterion moves focus to its title, so focus is never lost with a hidden field. After a removal, focus goes to the next criterion, then the previous one, then Add criterion.",
    },
    states: [
      {
        id: "empty",
        title: "Empty",
        description:
          "A new rubric: one number scale from 1 to 5 and nothing else. Nothing is marked until a save is tried.",
        example: <RubricBuilderEmptyState />,
      },
      {
        id: "existing",
        title: "An existing rubric",
        description:
          "Loaded with rubricToBuilderValue. Each criterion's id and each option's value are read-only, with the reason, because saved scores use them.",
        example: <RubricBuilderExistingState />,
      },
      {
        id: "collapsed",
        title: "Criteria collapsed",
        description:
          "After Collapse all. Each closed criterion still says its type, its share of the total and whether it's required. Its title opens it, and it can be moved or removed while closed.",
        example: <RubricBuilderCollapsedState />,
      },
      {
        id: "invalid",
        title: "Problems",
        description:
          "Embedded, with showValidation. A weight and a Highest that aren't numbers, a missing label, a score out of range and a Choice criterion with scores on only some options. Each is marked on its field, and a summary links to them.",
        example: <RubricBuilderInvalidState />,
      },
      {
        id: "confirm",
        title: "Confirming a removal",
        description:
          "Removing Accuracy asks first, and says that saved scores reference it. Keep is focused when it opens, and Escape means Keep. A blank criterion is removed without asking.",
        example: <RubricBuilderConfirmState />,
      },
      {
        id: "published-changes",
        title: "Changes from the published rubric",
        description:
          "Accuracy now runs to 10. That is breaking, and the list says how. The rubric's new name isn't, and is counted apart.",
        example: <RubricBuilderPublishedChangesState />,
      },
      {
        id: "test-result",
        title: "A test result",
        description:
          'The test ran on "Refund reply". The result names the sample, keeps its content behind "Tested content", and is scored by Rubric Scorer\'s own code.',
        example: <RubricBuilderTestResultState />,
      },
      {
        id: "stale-test",
        title: "A stale test result",
        description:
          "After the test, a label was edited, the sample's content changed and another sample was picked. The result says all three, and still shows the content it was run on.",
        example: <RubricBuilderStaleTestState />,
      },
      {
        id: "rejected-test",
        title: "A rejected test",
        description:
          'Your judge rejected. An alert says "The test failed:" and why, and the draft is untouched.',
        example: <RubricBuilderRejectedTestState />,
      },
      {
        id: "rejected-save",
        title: "A rejected save",
        description:
          "onSubmit rejected. An alert says the changes are still here, the draft is kept, and onError was called.",
        example: <RubricBuilderRejectedSaveState />,
      },
      {
        id: "narrow",
        title: "Narrow container",
        description:
          "The fields stack in one column and Remove loses its noun when the container is narrow, whatever the viewport. This one sits in a 320px box.",
        example: <RubricBuilderNarrowState />,
      },
    ],
    accessibility: [
      <>
        The builder is a <code>&lt;form&gt;</code>, or a{" "}
        <code>&lt;section&gt;</code> in embedded mode, named by its heading.
        Each criterion is a <code>&lt;fieldset&gt;</code> whose legend reads
        &quot;Criterion 2: Accuracy&quot;. Give each builder on a page its own{" "}
        <code>label</code>, and each rubric a test scores its own label too,
        because a test result is a region named by its rubric.
      </>,
      "Each criterion's title is a button with aria-expanded that opens and closes it. While it is closed, the button's description says its type, its share of the total, whether it's required and how many problems it has. Expand all and Collapse all, shown when there are two criteria or more, say what they did in the live region.",
      "Every repeated control has its own accessible name. It starts with its visible text and adds the item: \"Weight, criterion 2\", \"Score, option 1 of criterion 3\", \"Move up criterion 2, Accuracy\", \"Remove anchor 3 of criterion 2\". A blank label is called \"Untitled\", and a blank anchor or option goes by its position.",
      "A problem is marked on its field with aria-invalid and aria-describedby, and its message sits under the field. The visible summary is a group named by its count, \"2 problems to fix before saving\", and has one button per criterion that moves focus to that criterion's first invalid field, opening the criterion if it is closed. A failed save opens nothing by itself. A visually hidden alert says the count once per attempt to save, and goes on the next edit, so typing doesn't re-announce it. After a failed save, \"Not saved. See the problems at the top.\" sits beside Save.",
      "Removing something, or changing a criterion's type, asks first in a role=\"alertdialog\" inside the criterion. It isn't modal, so the rest of the builder stays usable. Keep is focused when it opens, Escape is Keep, and focus returns to the control that opened it.",
      "A polite live region says \"Moved Accuracy to position 2 of 3.\", \"Removed Accuracy.\" and \"Test finished. Score 82%.\". The same message twice in a row is announced twice. Filling an id from the label doesn't wipe it. The next edit clears it. The weight line under each weight is text, never only a bar.",
      "The \"Changes from the published rubric\" status holds one sentence, so typing in a field never re-reads the list under it. It is polite, never an alert, and never blocks saving.",
      "In form mode a failed save shows \"Couldn't save the rubric. Your changes are still here.\" in an alert and keeps the draft. It's hidden while a save is pending. After a failed save, focus returns to Save if the save took it away.",
      "Every target is at least 44px tall, number fields take what the keyboard can type, and nothing depends on color alone: a problem is words, a locked id has a sentence, and a change is listed in words.",
      "The layout follows the width of the component's container, not the viewport.",
      "The target is WCAG 2.2 AA. The component has been checked with axe in light and dark themes and in a 320px container, including with problems, a confirmation and a test result showing. evalcn makes no conformance claim until manual testing with assistive technology has been carried out and logged.",
    ],
    motion: "This component doesn't animate.",
    appResponsibilities: [
      "Version your rubrics. When the comparison says comparable: false, issue a new rubric id or version, because scores saved against the old one stop being comparable with new scores.",
      "Store the draft if people need to leave and come back. The value is yours, and it serializes as plain JSON.",
      "Store the rubric. onSubmit gives you a Rubric and checks nothing about your backend, your permissions or who may edit.",
      "Run the test against your own judge, and decide what a test costs. The builder calls onTest once at a time, and never a model.",
      "Don't present the synthetic rubric and test answers as real review results. Label them, as the demo above does.",
      <>
        Set the page language with <code>&lt;html lang&gt;</code>, so screen
        readers pronounce the text correctly.
      </>,
    ],
    limitations: [
      "No drag and drop, no undo history, and one test at a time. Reorder with Move up and Move down.",
      "Which criteria are closed isn't part of the value. Every criterion starts open, and there is no prop to start them closed. The browser's find in page doesn't search a closed criterion.",
      "The comparison matches criteria by id and options by value, so a changed id reads as a removal and an addition.",
      "A weight change is reported as breaking even on a criterion that can't join the aggregate, and even when every weight is scaled by the same factor, which leaves the aggregate unchanged.",
      "A step change isn't breaking, because the scorer never checks the step. It can change which values Rubric Scorer offers as radios, so a saved off-step answer may have no matching radio when it is reopened. Its score doesn't change.",
      "The check reports one problem per kind of problem. A second problem of the same kind on a sibling field can stay hidden until the first is fixed: with both Yes / No scores out of range, only Score for yes is marked, and Score for no shows its own once that is fixed.",
      "A loaded Choice criterion with scores on only some of its options counts as scored, so each option without a score is marked as a problem. Fill them in, or untick \"Counts toward the score\".",
      "A label with no letters or digits gives no id, so the id has to be typed.",
      "Save still works while a confirmation is open, and saves the draft as it is shown.",
      "Labels, descriptions and the sample are plain text. Treat model-generated text as untrusted.",
      "Invalid input is rejected, not repaired: a blank id or label, a duplicate id or option value, a range with Highest not above Lowest, a weight that isn't a number of 0 or more, a score outside 0 to 1, a Choice criterion with fewer than two options or with scores on only some, and a test answer that doesn't fit are each rejected with a reason in words.",
      earlyInputLimitation,
      earlySubmitLimitation,
    ],
  },
  "eval-run-summary": {
    title: "Eval Run Summary",
    status:
      "Preview. The API may still change before 1.0.",
    summary:
      "One evaluation run against an optional baseline: case counts, a pass rate computed with the formula you choose, and your own metrics, each shown as a Score Delta when the two runs can be compared and with the reason in words when they can't. It computes the pass rate and nothing else.",
    example: <EvalRunSummaryDemo />,
    install: {
      command: installCommand("eval-run-summary"),
      note: (
        <>
          With the default aliases the command writes{" "}
          <code>components/evalcn/eval-run-summary.tsx</code> and{" "}
          <code>components/evalcn/eval-run-summary-state.ts</code>, plus Score
          Delta&apos;s <code>score-delta.tsx</code> and{" "}
          <code>score-delta-state.ts</code> unchanged, because every comparison
          is drawn by Score Delta. It adds no dependencies beyond the shadcn{" "}
          <code>utils</code> helper, and it adds Score Delta&apos;s two colors
          for better and worse to your CSS variables.{" "}
          <InstallNotes name="eval-run-summary" />
        </>
      ),
    },
    usage: {
      code: evalRunSummaryUsage,
      notes: [
        <>
          It&apos;s a display block. There is no <code>mode</code>, no{" "}
          <code>onValueChange</code> and no completion or decision helper,
          because nothing in it collects a judgment.
        </>,
        <>
          The only figure it computes is the pass rate,{" "}
          <code>passed / graded</code>. <code>erroredCases</code> is required
          because it changes the answer: <code>count-as-failed</code> puts
          errored cases in the denominator, and <code>exclude</code> leaves them
          out. The formula is written under the pass rate. Skipped cases are
          never in the denominator. When nothing was graded the pass rate reads
          &quot;No result&quot;, never 0%.
        </>,
        <>
          It never works out duration, cost, a mean or any other metric.
          Compute them yourself and pass them in <code>metrics</code>. Every{" "}
          <code>number</code> metric needs its <code>unit</code>, such as{" "}
          <code>&quot;s&quot;</code> for duration or <code>&quot;USD&quot;</code>{" "}
          for cost, and a <code>format</code>.
        </>,
        <>
          Each metric has its own <code>tolerance</code>, in the metric&apos;s
          units. <code>passRateTolerance</code> does the same for the pass rate,
          as a fraction.
        </>,
        <>
          Metrics are paired by <code>id</code>. A <code>kind</code> or{" "}
          <code>direction</code> that differs between the two runs is a
          configuration error, because it contradicts your own definition of
          the metric. A change of <code>unit</code> or <code>methodId</code>{" "}
          can be real history, so that metric is shown with the run&apos;s value
          and the reason, and isn&apos;t compared. A change too large to
          represent is rejected the same way as in Score Delta.
        </>,
        <>
          <code>datasetId</code> has three outcomes. When both runs give one and
          they match, the summary says so and compares. When both give one and
          they differ, nothing is compared: the pass rate and every metric say
          &quot;Not compared: the runs used different datasets.&quot; When
          either is missing, the summary says &quot;Dataset match not
          confirmed.&quot; and compares. To see deltas across datasets anyway,
          leave <code>datasetId</code> out.
        </>,
        <>
          When both runs have case counts and the totals differ, a note says
          the figures cover different cases. It shows whatever the dataset line
          says.
        </>,
        <>
          <code>buildEvalRunSummary</code>, <code>getPassRate</code> and{" "}
          <code>describeEvalRunError</code> live in{" "}
          <code>eval-run-summary-state.ts</code>, which has no React and no{" "}
          <code>&quot;use client&quot;</code>.
        </>,
      ],
    },
    props: [
      {
        name: "label",
        type: "string",
        required: true,
        description:
          "The summary's name. Required and non-empty. It's the heading, and the section's accessible name.",
      },
      {
        name: "run",
        type: "EvalRun",
        required: true,
        description:
          "The run to summarize: counts (or null), metrics and an optional datasetId. Its id has to differ from the baseline's.",
      },
      {
        name: "baseline",
        type: "EvalRun | null",
        required: false,
        description:
          'The run to compare with. null or missing reads "No baseline run to compare with." once, and each tile says "No baseline". A baseline with no value for a figure also reads "No baseline" for it.',
      },
      {
        name: "erroredCases",
        type: '"count-as-failed" | "exclude"',
        required: true,
        description:
          "How errored cases enter the pass rate. Stated in words under it.",
      },
      {
        name: "passRateTolerance",
        type: "number",
        required: false,
        defaultValue: "0",
        description:
          "A pass-rate change this size or smaller reads unchanged. A fraction, so 0.005 means half a point. Finite and 0 or more.",
      },
      {
        name: "className",
        type: "string",
        required: false,
        description: "Added to the outer element.",
      },
    ],
    types: evalRunSummaryTypes,
    keyboard: {
      rows: [
        {
          keys: [["Tab"]],
          action:
            "Nothing. It has no controls, so it takes no focus and has no shortcuts.",
        },
      ],
      note: "It's text and labelled groups, so a screen reader reads it in order with the rest of the page.",
    },
    states: [
      {
        id: "no-baseline",
        title: "No baseline",
        description:
          'There is no baseline run. One line says so, and each tile shows the run\'s value with "No baseline".',
        example: <EvalRunNoBaselineState />,
      },
      {
        id: "different-cases",
        title: "Different cases, same pass rate",
        description:
          "900 of 1,000 against 1,800 of 2,000. The pass rate is unchanged, and a note says the two runs covered different cases.",
        example: <EvalRunDifferentCasesState />,
      },
      {
        id: "errored-excluded",
        title: "Errored cases left out",
        description:
          "With erroredCases set to exclude, errored cases leave the denominator, and the formula line says so.",
        example: <EvalRunErroredExcludedState />,
      },
      {
        id: "no-counts",
        title: "No case counts",
        description:
          "counts is null. The block says \"No case counts\" and draws no bar, and the pass rate reads \"No result\".",
        example: <EvalRunNoCountsState />,
      },
      {
        id: "missing-metric",
        title: "A metric on one side only",
        description:
          "Cost is only in the run, so its tile says \"No baseline\". Toxicity flags is only in the baseline, so it's listed under \"Only in baseline\".",
        example: <EvalRunMissingMetricState />,
      },
      {
        id: "mismatch",
        title: "Kind mismatch",
        description:
          "Accuracy is a share in the run and a number in the baseline. That's a configuration error, so the block shows an alert naming it and nothing else.",
        example: <EvalRunMismatchState />,
      },
      {
        id: "unit-mismatch",
        title: "Different units",
        description:
          "Latency is in ms in the run and s in the baseline. It's shown with the reason and no delta. There's no unit conversion.",
        example: <EvalRunUnitMismatchState />,
      },
      {
        id: "different-datasets",
        title: "Different datasets",
        description:
          "The runs name different datasets, so the pass rate and every metric say so and show no delta or verdict.",
        example: <EvalRunDifferentDatasetsState />,
      },
      {
        id: "empty",
        title: "No cases ran",
        description:
          "Every count is zero. The block says \"No cases ran\" in place of the bar, and the pass rate reads \"No result\".",
        example: <EvalRunEmptyState />,
      },
      {
        id: "narrow",
        title: "Narrow container",
        description:
          "The layout follows the container's width, not the viewport's. This one sits in a 320px box, with a long label that wraps.",
        example: <EvalRunNarrowState />,
      },
    ],
    accessibility: [
      <>
        The block is a <code>&lt;section&gt;</code> named by its{" "}
        <code>label</code>. Its tiles, Score Delta&apos;s and the block&apos;s
        own not-compared tiles, are <code>role=&quot;group&quot;</code> named by
        an <code>&lt;h3&gt;</code>, so they add no landmarks and the same tile
        label can repeat on a page. Put the block under a level-1 heading, or
        edit the headings in <code>eval-run-summary.tsx</code>. Give each summary
        on a page its own <code>label</code>.
      </>,
      "Every verdict is a word. A tile that isn't compared says why in a sentence and shows no verdict. Color is never the only signal.",
      "The case bar is decoration, hidden from assistive technology. The counts beside it are text, each with a small pattern swatch. Failed and errored have patterns, and skipped is a plain gray, so the bar isn't the only way to read the counts.",
      "A missing value is text (\"No result\", \"No baseline\", \"No case counts\"), never 0.",
      "Invalid input is not repaired. An alert says why, in words, and nothing else is drawn.",
      "The layout follows the width of the component's container, not the viewport.",
      "The target is WCAG 2.2 AA. The component has been checked with axe in light and dark themes and in a 320px container. evalcn makes no conformance claim until manual testing with assistive technology has been carried out and logged.",
    ],
    motion: "This component doesn't animate.",
    appResponsibilities: [
      "Make sure the two runs are comparable: the same cases and the same grader. The block can only check what you tell it.",
      "Set datasetId and methodId, so the block can tell when two runs aren't comparable. Without a datasetId on both runs it says the match isn't confirmed. If neither run gives a methodId for a metric, it compares that metric and says nothing about how it was measured.",
      "\"Better\" is about direction, not significance. A move can read \"better\" and still be noise. Run any test you need and say what it means yourself.",
      "Don't present a synthetic run as a benchmark result. Label it, as the demo above does.",
      <>
        Set the page language with <code>&lt;html lang&gt;</code>, so screen
        readers pronounce the text correctly.
      </>,
    ],
    limitations: [
      "No per-case improved or regressed split, no live progress and no history. It summarizes two runs.",
      "No unit conversion. Units and method ids compare exactly as given, so \"ms\" and \"MS\" differ.",
      "No deltas across different datasets. Leave datasetId out if you want them anyway.",
      "The only computed figure is the pass rate. Everything else is what you pass in.",
      "Labels and formatted values are plain text. Treat model-generated text as untrusted.",
      "Invalid input is rejected, not repaired: a blank id, label, unit, method id or dataset id, case counts that aren't an object or null, a count that isn't a whole number of 0 or more, counts too large to add exactly, a metrics value that isn't a list, a missing format, a kind or direction mismatch, a change too large to show and a missing or unknown erroredCases are each rejected with a reason in words.",
    ],
  },
} satisfies Record<string, ComponentDoc>;

const docsBySlug: ReadonlyMap<string, ComponentDoc> = new Map(
  Object.entries(componentDocs)
);

export const componentSlugs: readonly string[] = [...docsBySlug.keys()];

export function getComponentDoc(slug: string): ComponentDoc | undefined {
  return docsBySlug.get(slug);
}
