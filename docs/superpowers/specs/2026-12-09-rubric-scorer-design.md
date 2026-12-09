# Rubric Scorer design (v0.2)

Status: draft for owner approval, 2026-12-09.
Authority: AGENTS.md wins where this document and AGENTS.md differ. The project packet ("Eval UI Kit: Project Packet") is the plan of record for scope. Every point in the packet's Rubric Scorer row ("Later components") and in its "Spec tightening" notes is covered below. The one deliberate departure is the range input, which is call 2 under "Calls made for the owner".

## Intent

A human reviewer scores one item (a model response, a conversation, an agent run) against an existing rubric. The component collects one answer per criterion plus an optional rationale, shows a weighted aggregate, and hands the consumer a typed, deterministic payload.

Rubric Scorer is release v0.2. The owner chose it as this milestone on 2026-12-09 so the project makes real build progress. It is also the second judgment component, after Pairwise Compare. In v0.3 the Review Queue and the Human Review Workbench will host both, so the API has to compose. That means an embedded mode, pure helpers, and one value object per item.

Success looks like this:

- `shadcn add` installs it into a clean app.
- It passes the 10-item release checklist in AGENTS.md.
- The docs page shows it working on a synthetic rubric.
- A keyboard-only reviewer can finish a rubric inside a 320px container, in light and dark themes, with no axe violations.

## Goals

- Every point under "Fixed requirements for upcoming components: Rubric Scorer" in AGENTS.md.
- The shared API conventions table in AGENTS.md (mode, value, onValueChange, disabled, submitting, showValidation, onSubmit, onError, `getRubricCompletion`, `getRubricDecision`).
- Submission behaves like Pairwise Compare's: async-safe, one submission in flight, failure keeps state and focus, and a late resolution never touches a newer item.

## Non-goals

- Building or editing rubrics. That is the Rubric Builder, a backlog component.
- Rendering the content being scored. The consumer renders the response next to the scorer (see "Calls made for the owner").
- Confidence Rating, Review Queue and the workbench block. Their releases come later, or they need the owner's go-ahead.
- Persistence, LLM-judge integration, reviewer agreement and rubric versioning workflows.
- Single-key shortcuts.
- A range slider (see "Calls made for the owner").

## Anti-goals

A result that looks valid but isn't makes the component a failure, even if everything else works. Examples:

- An out-of-range value that gets clamped.
- A criterion that is silently skipped.
- A `0` standing in for a missing answer.
- An aggregate computed from a broken rubric.

These also count as failures: color-only state, a nested `<form>` when composed, and any reordering of criteria.

## Constraints

- One installable file: `registry/evalcn/ui/rubric-scorer.tsx`, installed at `@components/evalcn/rubric-scorer.tsx`. Its runtime dependencies are only `react` and the shadcn `utils` item (`cn`). It has no npm dependencies.
- Strict TypeScript: readonly inputs, discriminated unions, no `any`, no unsafe assertions, and props are never mutated.
- Every string (labels, anchors, descriptions, rationales) renders as plain text with `dir="auto"`, never through `dangerouslySetInnerHTML`.
- Deterministic: no randomness, no time, and no locale-dependent formatting during render, so server and client markup match.
- Layout follows container width (`@container`), never the viewport. It uses shadcn theme tokens only, so it inherits the consumer's theme in light and dark mode.
- Accessibility targets WCAG 2.2 AA, with no conformance claim. It uses native controls: `fieldset`/`legend`, radios and `input type="number"`.

## Approaches

1. **Mirror Pairwise Compare (picked).** One file, the same form/embedded mode union, the same completion and payload helpers, and one controlled value object per rubric holding each criterion's answer and rationale. It reuses the patterns that already passed review in PR 4 and PR 8, and the queue stores one draft object per item.
2. **Split state like Pairwise's rationale props.** Answers and rationales would be separate controlled props. It's familiar, but every host (and the queue later) would juggle two state objects per item.
3. **Headless hook plus thin markup.** It's flexible, but it adds a second public API to test and document, against the repo's "avoid unnecessary abstractions" rule.

The owner was told on 2026-12-09 that approach 1 would be used unless they objected.

## Public API

### Rubric

```ts
interface RubricCriterionBase {
  id: string;                    // unique within the rubric, non-blank
  label: string;
  description?: string;
  required?: boolean;            // default true
  weight?: number;               // default 1; finite and >= 0; 0 = shown but not counted
  allowNotApplicable?: boolean;  // default false; adds a "Not applicable" answer
}

export interface NumericCriterion extends RubricCriterionBase {
  type: "numeric";
  min: number;                   // finite
  max: number;                   // finite, > min
  step?: number;                 // default 1; finite, > 0; (max - min) / step is a whole number
  direction: "higher-is-better" | "lower-is-better"; // required: no neutral default exists
  anchors?: readonly { value: number; label: string }[]; // values on the scale, unique
}

export interface BooleanCriterion extends RubricCriterionBase {
  type: "boolean";
  trueLabel?: string;            // default "Yes"
  falseLabel?: string;           // default "No"
  scores?: { true: number; false: number }; // each in [0, 1]; absent = not counted
}

export interface CategoricalCriterion extends RubricCriterionBase {
  type: "categorical";
  options: readonly {
    value: string;               // unique within the criterion, non-blank
    label: string;
    description?: string;
    score?: number;              // in [0, 1]; every option has one, or none does
  }[];                           // at least 2
}

export type RubricCriterion = NumericCriterion | BooleanCriterion | CategoricalCriterion;

export interface Rubric {
  id: string;                    // non-blank
  version?: string;
  criteria: readonly RubricCriterion[]; // at least 1
}
```

`direction` is required and `weight` defaults to 1, for a reason. Equal weight is a neutral default. A guessed direction would silently invert a score.

### Answers and value

```ts
export type CriterionAnswer =
  | { status: "unscored" }
  | { status: "not-applicable" }
  | { status: "scored"; value: number | boolean | string };

export interface RubricCriterionValue {
  answer: CriterionAnswer;
  rationale?: string;
}

/** Keyed by criterion id. A missing key means unscored with no rationale. */
export type RubricValue = Readonly<Record<string, RubricCriterionValue>>;
```

The answer type matches AGENTS.md exactly. Only own keys are read, as in Pairwise Compare, so ids like `constructor` are safe. Keys for ids that are not in the rubric are ignored and never reach the payload. `onValueChange` always receives a new object that keeps every existing key.

### Validation and aggregation helpers (pure, exported)

```ts
export function validateRubric(rubric: Rubric): readonly RubricConfigError[];
export function getRubricCompletion(input: RubricCompletionInput): RubricCompletion;
export function getRubricDecision(input: RubricDecisionInput): RubricDecision | null;

interface RubricCompletionInput { rubric: Rubric; value: RubricValue }
interface RubricDecisionInput extends RubricCompletionInput { targetId: string }

export interface RubricCompletion {
  complete: boolean;                         // no missing, no config errors, no answer errors
  missing: readonly string[];                // ids of required criteria still unscored, in order
  configErrors: readonly RubricConfigError[];
  answerErrors: readonly RubricAnswerError[];
  aggregate: number | null;                  // 0..1, see rules below
  provisional: boolean;                      // any required criterion unscored
}

export interface RubricDecision {
  rubricId: string;
  rubricVersion?: string;
  targetId: string;
  criteria: readonly {
    criterionId: string;
    answer: CriterionAnswer;                 // an unscored optional criterion stays { status: "unscored" }
    rationale?: string;                      // trimmed, omitted when empty
    normalized: number | null;               // s after direction; null when not eligible
  }[];                                       // rubric order
  aggregate: number | null;
}
```

`getRubricDecision` returns null unless `getRubricCompletion` reports `complete`, which is the same check the component's own submit uses.

`RubricConfigError` is a discriminated union with one member for each rule in "Rubric rules" below. Each member carries the criterion id, or the index when the id itself is bad. `RubricAnswerError` covers out-of-range, off-step, wrong value type for the criterion, unknown categorical option, not-applicable where it isn't allowed, and a malformed answer object from untyped code. The builder picks the member names, but every member must be specific enough to produce one plain-English sentence.

### Rubric rules (rejected explicitly, never repaired)

- The rubric id is blank, or there are no criteria.
- A criterion id is blank, not a string, or duplicated.
- An unknown criterion type.
- Numeric: `min` or `max` is not finite, `max <= min`, the step is not finite or not positive, `(max - min) / step` is not a whole number (within 1e-9), an anchor value is off the scale or off a step, or anchor values are duplicated.
- The weight is not finite or is negative.
- Boolean: `scores` is present but either value is not finite or is outside [0, 1].
- Categorical: fewer than 2 options, an option value that is blank or duplicated, some options with a score and others without, or a score outside [0, 1].

A rubric with any of these problems renders a configuration error (`role="alert"`) that lists every problem in plain sentences. It shows no criteria and cannot be completed. `getRubricDecision` returns null for it. In development, the problem is logged once with `console.error`, as Pairwise Compare does.

### Aggregation (AGENTS.md formula)

- Eligible means scored, not N/A, with weight > 0, and counted. Numeric criteria are always counted. Boolean and categorical criteria are counted only when they carry scores.
- Numeric: `s = (x - min) / (max - min)`, and `1 - s` when lower is better. Boolean and categorical: `s` is the mapped score, which is already oriented so higher is better.
- `aggregate = sum(w * s) / sum(w)` over the eligible criteria.
- The aggregate is null when the rubric is invalid, when any answer is invalid, or when no criterion is eligible. An invalid answer is reported and blocks the aggregate. It is never clamped or skipped.
- `provisional` is true while any required criterion is unscored, and the UI says so in text.

### Component props

```ts
interface RubricScorerBaseProps {
  rubric: Rubric;
  targetId: string;                 // stable id of the scored item; returned in the decision
  title?: string;                   // heading and accessible name; default "Score with rubric"
  value: RubricValue;
  onValueChange: (next: RubricValue) => void;
  showAggregate?: boolean;          // default true
  formatScore?: (aggregate: number) => string; // default deterministic percent, e.g. "72.5%"
  disabled?: boolean;
  className?: string;
}

export interface RubricScorerFormModeProps extends RubricScorerBaseProps {
  mode?: "form";
  onSubmit: (decision: RubricDecision) => void | Promise<void>;
  onError?: (error: unknown) => void;   // same contract as Pairwise Compare's
  submitting?: boolean;
  showValidation?: never;
}

export interface RubricScorerEmbeddedModeProps extends RubricScorerBaseProps {
  mode: "embedded";
  showValidation?: boolean;
  onSubmit?: never;
  onError?: never;
  submitting?: never;
}

export type RubricScorerProps = RubricScorerFormModeProps | RubricScorerEmbeddedModeProps;
export function RubricScorer(props: RubricScorerProps): JSX.Element;

export interface RubricResultProps {
  rubric: Rubric;
  value: RubricValue;
  title?: string;
  formatScore?: (aggregate: number) => string;
  className?: string;
}
export function RubricResult(props: RubricResultProps): JSX.Element;
```

These must fail to compile, and each one gets an `@ts-expect-error` contract test:

- Embedded mode with `onSubmit`, `onError` or `submitting`.
- Form mode without `onSubmit`, or with `showValidation`.
- A missing `value`, `onValueChange`, `rubric` or `targetId`.
- A numeric criterion without `direction`, `min` or `max`.
- A categorical criterion without `options`.

## Behavior

**Layout.** The root is an `@container` card with the same tokens as Pairwise Compare. Form mode wraps the content in `<form aria-labelledby={heading}>`. Embedded mode uses `<section aria-labelledby={heading}>` with no form and no submit button. Each criterion is a `<fieldset>` whose `<legend>` holds the label, plus "(optional)" when it isn't required. Below the legend, plain text gives the description and any notes: the direction for numeric criteria ("Higher is better"), "Weight 2" when weights differ, and "Not counted in the score" for weight 0 or unscored boolean and categorical criteria.

**Inputs by type.**

- Numeric scales with up to 7 points get one native radio per point. The visible label is the value, followed by its anchor text when there is one.
- Numeric scales above 7 points get `<input type="number" min max step>`. The range and step are given in text ("0 to 100, in steps of 5"), and anchors appear as a short list. An empty field means unscored. A typed value outside the range or off the step is stored as typed and shown as an inline error. It is never clamped.
- Boolean criteria get two radios.
- Categorical criteria get one radio per option, with its description.
- When `allowNotApplicable` is set, a "Not applicable" choice appears. It is an extra radio in a radio group, or a checkbox next to a number field.

The option grid gains columns as the container widens. Every option is at least 44px tall, has a visible focus ring, shows selection with a heavier border plus the native checked state (never color alone), and uses `border-input` for its 3:1 boundary.

**Clearing.** An answered optional criterion shows "Clear answer for <label>". It sets the answer back to unscored and moves focus to the criterion's first control, as Pairwise Compare does.

**Rationale.** Each criterion has an optional rationale textarea behind a native disclosure (`<details>`/`<summary>`, "Add rationale"). The disclosure stays open while its text isn't empty. The rationale is stored in the same value entry, and typing in it never changes the answer.

**Aggregate.** When `showAggregate` is true, a summary before the submit row shows the aggregate as text: the formatted score, "Provisional: N required criteria not scored yet" while provisional, and "No result" when null. It is not a live region, because announcing every change would be noise. Docs note that a running total can anchor reviewers and that `showAggregate={false}` hides it.

**Submit (form mode).**

- The submit button stays enabled unless the component is `disabled` or submitting. This differs from Pairwise Compare, on purpose, to match the packet.
- Submitting with missing required answers or with answer errors renders an error summary at the top of the form ("2 criteria need an answer") and moves focus to it. It holds one link per problem, and each link moves focus to that criterion's first control. Each affected fieldset also gets `aria-invalid` and an inline message.
- When submission is allowed, it follows Pairwise Compare's contract exactly:
  - A ref lock refuses a second submit in the same tick.
  - Pending state disables the controls and sets `aria-busy` on the form, with a polite live region outside the form.
  - On rejection, the component settles to "Could not submit. Try again." (`role="alert"`), then calls `onError`. An `onError` that throws is reported and never rethrown.
  - Focus returns to submit only if the submission took it away.
  - The `submitting` prop shows an external pending state.
- Pending and error state belong to a generation keyed by `rubric.id`, `rubric.version` and `targetId`. A new item starts clean, and a late resolution never changes it.
- Ctrl/Cmd+Enter calls `requestSubmit()`. It ignores IME composition, repeats and already-handled events, and changes nothing else.

**Embedded mode.** `showValidation` marks each missing or invalid criterion with `aria-invalid` and an inline message. The outer form owns any summary. Pairwise's list example is the model for "Submit all".

**Read-only result.** `RubricResult` shows each criterion as text: the label, the answer ("4 of 5, Mostly accurate", "Yes", "Not applicable", "Not scored"), the rationale, and whether it counted. It ends with the aggregate, the provisional label and "No result". It renders no inputs. A broken rubric or invalid answers render as text errors, never as a score.

## Docs, demo and distribution

- `fixtures/rubrics.ts`: synthetic and clearly labeled. It holds a support-answer rubric that mixes every criterion type, a lower-is-better numeric criterion, weight 0, N/A and an optional criterion. It also holds a 0 to 100 rubric for the number-field path, invalid rubrics for edge-case tests, and one or two synthetic responses to score.
- `components/demos/rubric-scorer-demo.tsx`: a synthetic response card next to the scorer in form mode, with the submitted payload shown as JSON, as the Pairwise demo does. Below that, `RubricResult` for the same answers.
- `app/docs/content.tsx`: a `rubric-scorer` entry with every section the docs route requires (example, install, usage, props, keyboard, accessibility, limitations). The docs route gets a component list so readers can move between the two components. The landing page marks Rubric Scorer as preview, and the site nav keeps working.
- `app/examples/[slug]`: `/examples/rubric-scorer`, with `width`, `theme`, `fixture` and `mode=form|embedded` parameters, for the browser spec.
- `registry.json`: one `rubric-scorer` item with one file, `registryDependencies: ["utils"]`, and no dependencies. `scripts/smoke/rubric-scorer.tsx` is the smoke template the smoke script requires for every item.

## Testing

Tests follow the AGENTS.md priorities and the 10-item release checklist:

- **Unit, Vitest + Testing Library + jest-axe** (`tests/unit/rubric-scorer.test.tsx`):
  - Table-driven aggregation, covering lower-is-better, weights, N/A, mappings, null and provisional.
  - Every config error and answer error.
  - Controlled state, with props never mutated.
  - Keyboard completion of every input type.
  - Clear, N/A and rationale.
  - Error summary focus.
  - Double submit, rejection with recovery, a late resolution after `targetId` changes, and the `submitting` and `disabled` props.
  - Embedded mode has no form and honors `showValidation`.
  - Long and right-to-left labels, HTML in strings rendered as text, and hydration with no mismatch.
  - Payload serialization and the type contract tests.
- **Browser, Playwright + axe** (`tests/e2e/rubric-scorer.spec.ts`, the component's one spec): keyboard-only completion and submit, the error summary path, a 320px container, light and dark themes, and axe in each. It runs in Chromium, Firefox and WebKit in CI. The Firefox axe crash noted in project memory applies, so each axe state gets a fresh page.
- **Distribution:** `pnpm smoke` installs both items into a fresh app, with and without `src/`.

## Left to the builder

- Member names inside `RubricConfigError` and `RubricAnswerError`, and the exact wording of every message, which should be plain and specific.
- Visual details within the constraints above: spacing, how the anchor text wraps, and the number of grid columns at each width.
- How the error summary links move focus.
- Internal helper structure inside the one file.

## Calls made for the owner (please check)

A fresh reviewer read this document on 2026-12-09. It found the design plannable, and its open questions came down to the owner confirming calls 1 to 3.

1. **No content rendering.** The scorer doesn't display the response it scores. The consumer renders it beside the scorer, and `targetId` ties the decision to it. This keeps the queue and workbench from showing content twice. The docs demo shows a response card next to it.
2. **Number field instead of a range slider above 7 points.** The packet said native range. A range input always holds a value, so it can't show "unscored", and the keyboard can't set it to the value it already shows. A slider can come later as an addition.
3. **`RubricResult` is a separate export,** not a third `mode`. It has no inputs or handlers, so it stays out of the shared mode union instead of bending it.
4. **Boolean and categorical scores are given directly on a 0 to 1 scale** (for example `pass: 1, fail: 0`). No hidden normalization happens.
5. **Submit stays enabled and opens an error summary,** as the packet specifies. Pairwise Compare disables submit until the form is complete instead.
