# Backlog wave design: the next five components

Date: 2026-12-12. Status: approved by the owner in conversation on 2026-12-12 ("sounds right"), before this write-up. The calls this document adds on top of what was approved are marked **(my call)**.

A builder check on 2026-12-12 raised three questions for the owner. On 2026-12-13 the owner accepted the recommended answer to each ("yes, that works fine"):

1. Rubric Scorer's `RubricIssue` gains optional location fields, so the builder can mark the exact bad input. This is an additive change to a published file (WP-11a).
2. `validateRubric` rejects empty labels on criteria, options, anchors and boolean labels. One validator stays, and builder and scorer agree exactly. A rubric with a blank label that Rubric Scorer and the Workbench accept today will be rejected after this change. That's a pre-1.0 behavior change, and the docs note it (WP-11a).
3. Revising an existing rubric locks existing criterion ids and existing categorical option values, unless they are invalid. Removing or retyping an existing criterion stays possible, behind a confirmation that says saved scores reference it. The rubric id stays editable, and versioning is the consumer's job (WP-11).

## Intent

All six roadmap components (Pairwise Compare, Rubric Scorer, Review Queue, Eval Matrix, Model Leaderboard, Span Annotator) and the Human Review Workbench block are built and merged, and main is green. AGENTS.md says backlog components aren't started without the owner's go-ahead. This document is that go-ahead for five of them. It also specifies each one well enough that every component can go to an implementer as one work package and one pull request.

The five, in build order, come from WP-7 in `docs/superpowers/plans/2026-12-09-chatcn-informed-roadmap.md`:

| Order | Item | Registry name | Type | Release |
| --- | --- | --- | --- | --- |
| 1 | Score Delta | `score-delta` | `registry:component` | v0.6 |
| 2 | Expected / Actual | `expected-actual` | `registry:component` | v0.6 |
| 3 | Rubric Builder | `rubric-builder` | `registry:block` (my call) | v0.7 |
| 4 | Confidence Rating | `confidence-rating` | `registry:component` | v0.7 |
| 5 | Eval Run Summary | `eval-run-summary` | `registry:block` (my call) | v0.8 |

Response Feedback (thumbs up or down with reasons) was the alternative to Eval Run Summary. The owner kept the WP-7 order.

## Goals

- Five independently installable registry items, each through the 10-point release checklist in AGENTS.md.
- Each one follows evalcn's integrity rules more strictly than the commercial kit it was inspired by (see `docs/research/2026-12-09-chatcn-teardown.md`, clean room).
- AGENTS.md gains fixed requirements and a dependency line for each of the five before implementation starts, so implementers build against binding rules, not this document alone.

## Non-goals

- Changing Eval Matrix or Model Leaderboard to render Score Delta inside their cells. Their cells take numbers, and no installed file is shared between components. A later package could add a cell render prop. It isn't planned here.
- Adding Confidence Rating to the Human Review Workbench. The Workbench's item kinds are fixed (pair, rubric). Adding confidence is a follow-up for the owner to pick.
- History sparklines, charts or trend lines (no charting library, and AGENTS.md rules out charting dependencies).
- Order-insensitive array matching in Expected / Actual (first release compares arrays by index; see its section).
- Live run progress (chatcn's eval-run-progress) and per-case improved/regressed splits (experiment-summary). Both need case-level data and are separate backlog items.
- Response Feedback, Multi-response Compare, confusion matrix, calibration chart, run diff.

## Anti-goals (a failure even if it works)

- A component that guesses a figure it wasn't given: a duration, a pass-rate formula, a baseline, a mean.
- Any red/green or color-only verdict. Every verdict is in words.
- A rubric that the builder accepts but the scorer rejects, or the reverse. There is one `validateRubric`.
- Missing values shown as `0`, `""`, `NaN` or a zero-width anything.
- Silent repair of invalid input: clamping, trimming, coercing `"1"` to `1`.

## Constraints (binding, from AGENTS.md and the existing code)

- Installable source in `registry/evalcn/ui/`. Targets `@components/evalcn/<file>`. A published target never changes.
- No installed file is shared between components. A **block** may install the files of the components it wraps, unchanged and at their own paths (AGENTS.md as of a705248). The Workbench already does this.
- Shared judgment props: `mode`, `value`/`onValueChange`, `disabled`, `submitting`, `showValidation`, `onSubmit`, `onError`, `get<X>Completion()`, `get<X>Decision()`. Mode-only props are `never` in the other mode. Display components document why they have no mode, as Eval Matrix does.
- The decision helper returns `null` when the input isn't complete. This matches `getRubricScorerDecision`.
- Each registry file opens with the MIT header. State files open with `export {};` above it; `.tsx` files put it below `"use client"`.
- No runtime dependencies for any of the five. Native HTML first: native tables, native radios, native buttons. No drag and drop library.
- `@container` queries, never viewport media queries. shadcn tokens only. Extra colors ship as `cssVars` in the item that needs them.
- One Playwright spec per item: keyboard-only completion, a 320px container, dark theme and axe. `pnpm smoke` installs every item. Registry JSON is generated with `shadcn build`.
- Docs page per item with live example, install, usage, props, keyboard table, States, Motion, accessibility notes, "What your app still has to do", and known limitations. Synthetic fixtures are labeled synthetic.
- Model output is plain text. No `dangerouslySetInnerHTML`.

## Approaches considered

### Sharing logic between components (affects Score Delta, Rubric Builder, Eval Run Summary)

1. **Duplicate the logic in each item.** Keeps every item standalone. Risks drift: a rubric the builder accepts and the scorer rejects is exactly the anti-goal.
2. **Add an AGENTS.md exception so a component can install another component's helper file.** Works, but widens a rule the owner set deliberately.
3. **Make the composing item a block.** The block installs the wrapped component's files unchanged at their own paths, which AGENTS.md already allows. Rubric Builder wraps Rubric Scorer (it shows test results with `RubricScorerResult` and validates with `validateRubric`). Eval Run Summary wraps Score Delta (it renders a `ScoreDelta` per metric).

**Picked: 3 (my call).** It's the one the rules already allow, and it removes duplication for the two items that need it. The owner approved "Rubric Builder depends on rubric-scorer and runs its validateRubric"; this is that, done through the existing block rule.

### Files per component

Every existing item has a pure `*-state.ts` (or `*-scoring.ts`) beside its `.tsx`. **Picked: keep that split for all five (my call)**, so pure logic is tested without React and the file layout is uniform.

## Release and work-package structure

| WP | Branch prefix | PR contents | Depends on |
| --- | --- | --- | --- |
| WP-8 | `claude/backlog-agents-rules-*` | AGENTS.md: roadmap entries, fixed requirements and dependency lines for the five | this design merged |
| WP-9 | `claude/score-delta-*` | Score Delta | WP-8 |
| WP-10 | `claude/expected-actual-*` | Expected / Actual | WP-8 |
| WP-11a | `claude/rubric-scorer-issue-locations-*` | Rubric Scorer: issue locations and empty-label rejection | WP-8 |
| WP-11 | `claude/rubric-builder-*` | Rubric Builder block | WP-11a merged |
| WP-12 | `claude/confidence-rating-*` | Confidence Rating | WP-8 |
| WP-13 | `claude/eval-run-summary-*` | Eval Run Summary block | WP-9 merged |

WP-9 to WP-12 are independent of each other and can run in parallel worktrees. They do touch the same shared files (`registry.json`, `app/docs/content.tsx`, `app/examples/[slug]/page.tsx`, `app/page.tsx`, `README.md`, `tests/unit/registry-items.test.ts`). Lesson from PRs #16 to #19: when several green PRs touch shared names, merge them one at a time and rebase the rest, or test them merged together before calling the order irrelevant.

`meta.since`: "0.6.0" for Score Delta and Expected / Actual, "0.7.0" for Rubric Builder and Confidence Rating, "0.8.0" for Eval Run Summary. The repo has no tags yet. Tagging stays with the owner.

---

## 1. Score Delta (`score-delta`)

**What it is.** A display component that shows one metric's value against a baseline: the value, the change and a verdict in words. It has two layouts: `inline` (inside a sentence or table cell) and `tile` (a small card).

**Files.** `score-delta-state.ts` (types, validation, `getScoreDelta`), `score-delta.tsx`.

**Inputs.**

```ts
type ScoreDeltaKind = "share" | "number";
type ScoreDeltaDirection = "higher-is-better" | "lower-is-better" | "neutral";

interface ScoreDeltaProps {
  label: string;                         // the metric's name, e.g. "Accuracy"
  value: number | null;
  baseline: number | null;
  kind: ScoreDeltaKind;
  direction: ScoreDeltaDirection;
  format?: (value: number) => string;    // required when kind is "number"; share defaults to a percent
  formatChange?: (delta: number) => string; // number only; default uses format on the absolute delta with a sign
  tolerance?: number;                    // finite, >= 0, default 0, in the value's own units
  precision?: number;                    // share only: decimal places of points, default 1
  showRelative?: boolean;                // number only; default false
  baselineLabel?: string;                // default "baseline"
  layout?: "inline" | "tile";            // default "inline"
  className?: string;
}
```

`kind: "number"` without `format` fails to compile (a discriminated union on `kind`). `showRelative` and `formatChange` are `never` when `kind` is `"share"`, and `precision` is `never` when it is `"number"`.

**Rules.**

- `share` values are fractions in [0, 1]. The change is shown in percentage points ("+3.2 pts"), never as a relative percentage, because a relative change of a share misleads.
- `number` values can show a relative change when `showRelative` is set. It is `delta / |baseline|`. When the baseline is 0, the relative change is `null` and reads "No relative change (baseline is 0)".
- Verdict: `|delta| <= tolerance` is `unchanged`. Otherwise the direction decides: `better` or `worse`, or for `neutral` metrics `higher` or `lower`. Words, not color, carry the verdict. The verdict word is **visible** in both layouts (my call: an arrow alone can't say "better" when lower is better, and color can't either).
- Glyph: ▲ for an increase, ▼ for a decrease, = for unchanged. Decorative, `aria-hidden`.
- Tint: better and worse get a subtle tint from two `cssVars` shipped in the item (`--evalcn-delta-better`, `--evalcn-delta-worse`, with light and dark values). Neutral, higher and lower get no tint.
- For `share`, a displayed change that rounds to zero at `precision` while the verdict isn't `unchanged` shows as "<0.1 pts" (the smallest unit at that precision), with its sign. It never shows "+0.0 pts, better". For `number`, the component can't know what `format` rounds to, so it applies no such rule. The docs tell consumers to set `tolerance` at least as large as the smallest change their format shows. **(my call, from the builder check)**
- Missing data: `value: null` reads "No result". `baseline: null` reads the value and "No baseline". There is no change and no verdict in either case.
- Invalid input is rejected and shown as text in place of the delta, with the reason: a non-finite value or baseline, a share outside [0, 1], an invalid tolerance or precision, or an empty label. Inline layout uses a `<span>` with the reason. Tile layout uses `role="alert"`.
- Accessible text: one readable sentence per delta, e.g. "Accuracy 82.0%, up 3.2 points from baseline 78.8%, better". In inline layout the visible text already reads that way. No hidden-only meaning.

**Pure exports.** `validateScoreDelta(input)`, `describeScoreDeltaError(error)`, `getScoreDelta(input)` → `{ status: "invalid", errors } | { status: "no-value" } | { status: "no-baseline", value } | { status: "compared", value, baseline, delta, relative: number | null, verdict }`.

**No mode.** It collects no judgment. The docs say so, as Eval Matrix's do.

**States.** No value; no baseline; unchanged within tolerance; lower-is-better improvement; neutral metric; invalid (share above 1); narrow 320px tile.

## 2. Expected / Actual (`expected-actual`)

**What it is.** A display component that compares an expected JSON value with an actual one, field by field, in a native table. Each row says in words whether that field matches.

**Files.** `expected-actual-state.ts` (JSON validation, structural comparison), `expected-actual.tsx`.

**Inputs.**

```ts
type JsonValue = null | boolean | number | string | readonly JsonValue[] | { readonly [key: string]: JsonValue };

interface ExpectedActualProps {
  label: string;                // table caption
  expected: JsonValue;
  actual: JsonValue;
  tolerance?: number;           // absolute, numbers only, finite, >= 0, default 0
  defaultShowMatches?: boolean; // default false: show only differences, with a toggle
  className?: string;
}
```

**Rules.**

- **JSON `null` is a value here, not "missing".** Missing means a key that isn't there. The docs say this plainly, because elsewhere in evalcn `null` means missing.
- Object key order is ignored. Arrays compare by index. Order-insensitive arrays are out of scope for the first release, and the limitation is documented.
- Leaves compare with `===` (so `0` and `-0` match) and the same type. `1` against `"1"` is Different, and the row shows both values as JSON so the quotes are visible. Numbers match within `tolerance`. Strings are compared exactly, with no trimming, case folding or Unicode normalization.
- Row statuses: `match`, `different`, `missing` (in expected, not in actual), `unexpected` (in actual, not in expected; reads "Not expected"). A structural mismatch (object against array, or a container against a primitive) is one Different row at that path. The comparison doesn't descend into it. A missing or unexpected subtree is one row at the subtree's root, showing the subtree as compact JSON.
- Empty objects and arrays are leaves (`{}` against `{}` matches).
- Row identity is the JSON Pointer (RFC 6901, with `~0` and `~1` escaping). The displayed path is readable: `user.name`, `items[0]`, `["first name"]` for keys that aren't identifiers, and "(root)" for the root.
- Keys are read with `Object.keys` and kept in a `Map`, so `__proto__` and `constructor` are ordinary keys.
- Invalid input is rejected with the path where it breaks: `undefined`, functions, symbols, bigints, `NaN` and `±Infinity`, non-plain objects (Date, Map, class instances), cycles, nesting deeper than 100, or an invalid tolerance. The component shows the reasons in an alert and no table.
- **Verdict in words:** "Matches" or "Doesn't match", then a summary: "3 differences: 1 different, 1 missing, 1 not expected. 12 fields match."
- Table: `<caption>` is the label. Columns: Field (`<th scope="row">`), Expected, Actual, Result. The Result cell holds the status word and a decorative glyph (`=`, `≠`, `−`, `+`). Non-matching rows get a neutral `muted` tint (my call: the words carry the verdict, and no red/green).
- A "Show matching fields (12)" toggle button with `aria-pressed`. Presentation state only, so it's internal, seeded by `defaultShowMatches`.
- Long values wrap (`whitespace-pre-wrap`, `break-words`). The table scrolls horizontally inside its container at 320px, with the Field column sticky.

**Pure exports.** `validateJsonValue(value)`, `compareExpectedActual(expected, actual, options)` → `{ status: "invalid", issues } | { status: "compared", rows, counts, matches: boolean }`, where each row is a union by status (a `missing` row has no `actual`, an `unexpected` row has no `expected`). Also `formatJsonPath(pointer)` and `describeExpectedActualIssue(issue)`.

**No mode.** Display only.

**States.** Matches; mixed differences; type mismatch (`1` against `"1"`); missing and unexpected subtrees; JSON `null` against a missing key; invalid input (a cycle, `NaN`); narrow 320px.

## 3. Rubric Builder (`rubric-builder`, a block)

**What it is.** A judgment-style editor that a person uses to write or revise a `Rubric`, the type Rubric Scorer consumes. It has form and embedded modes. A test run is optional.

**Files installed.** `rubric-builder.tsx`, `rubric-builder-state.ts`, plus Rubric Scorer's `rubric-scorer.tsx` and `rubric-scorer-scoring.ts`, unchanged at their own paths.

**Why the value is a draft, not a `Rubric`.** Someone editing types "-" before "-1", or clears a weight to retype it. A `Rubric` can't hold those states (its numbers are numbers). So the controlled `value` is a `RubricBuilderValue` draft whose numeric fields are strings. The payload, built by `getRubricBuilderDecision(value)`, is a real `Rubric`. This follows the shared convention: value is the draft, decision is the payload. A local text buffer would break `getRubricBuilderCompletion`, which has to be pure. **(my call)**

```ts
interface RubricBuilderValue {
  id: string;
  label: string;
  criteria: readonly CriterionDraft[];
}

type CriterionDraft = {
  key: string;            // stable React and focus identity, never in the payload
  origin: "existing" | "new";
  id: string;
  label: string;
  description: string;
  weight: string;         // default "1"
  required: boolean;
  allowNotApplicable: boolean;
} & (
  | { kind: "numeric"; min: string; max: string; step: string; direction: "higher-is-better" | "lower-is-better";
      anchors: readonly { key: string; value: string; label: string; description: string }[] }
  | { kind: "boolean"; trueLabel: string; falseLabel: string; trueDescription: string; falseDescription: string;
      scored: boolean; trueScore: string; falseScore: string }
  | { kind: "categorical"; scored: boolean;
      options: readonly { key: string; origin: "existing" | "new"; value: string; label: string; description: string; score: string }[] }
);
```

Helpers: `rubricToBuilderValue(rubric)` (every criterion marked `existing`), `emptyRubricBuilderValue()`, `newCriterionDraft(kind)`, `getRubricBuilderCompletion(value)`, `getRubricBuilderDecision(value): Rubric | null`, `getWeightShares(value)`.

**Rules.**

- **One validator.** Completion first parses the draft (a number field that isn't a finite number becomes a `not-a-number` issue on that field). Then it converts the draft to a `Rubric` and runs Rubric Scorer's `validateRubric`. Each `RubricIssue` maps back to the criterion's `key`, and through WP-11a's location fields to the exact field and anchor or option. A duplicate id maps to every criterion that carries it.
- Boolean labels: when both are empty, `labels` is omitted and the scorer's defaults ("Yes" / "No") apply. When only one is filled, `labels` is passed with the other as `""`, which WP-11a's `validateRubric` rejects on that field.
- Conversion: empty optional text (`description`, `step`) is omitted, never kept as `""`. A boolean or categorical criterion that isn't `scored` has no mapping, so it doesn't join the aggregate, as AGENTS.md requires. When it is scored, every option needs a score.
- **Stable ids (owner decision 3).** A criterion that came from an existing rubric (`origin: "existing"`) shows its id read-only, and so does each categorical option that came from it (options carry `origin` too). Saved decisions store both: the criterion id, and the option value as `answer.value`. An existing id or option value that is empty or duplicated stays editable, so the person can fix it. Removing an existing criterion or option, or changing an existing criterion's kind, goes through the usual confirmation, whose text adds "Saved scores reference this criterion" (or "this option"). The rubric id stays editable. The docs say that versioning, such as changing the rubric id when old scores stop being comparable, is the consumer's job. A new criterion's id is editable, and when it's empty it is filled from the label (lowercase, hyphenated) when the label field loses focus. **(my call: the slug)**
- **Weights as shares.** Each criterion shows "Weight 2, 40% of the total". The docs say this is the share when every criterion is scored and applicable. A total of 0 shows the text "No criterion has weight, so the score will be empty."
- **Editing.** "Add criterion" offers the three kinds. Each criterion has Move up and Move down buttons (no drag and drop), and focus stays on the moved criterion's button. A polite live region announces "Moved Accuracy to position 2 of 5". Anchors and options can be added, removed and reordered the same way.
- **Destructive edits confirm inline.** Removing a criterion, anchor or option that isn't blank, or changing a criterion's kind (which drops its kind-specific fields), shows a non-modal `role="alertdialog"` with "Keep" (focused) and "Remove" or "Change type". It's the same pattern as Review Queue's draft guard. Removing a blank item needs no confirmation. Focus then goes to the next criterion, or to "Add criterion" when none is left. **(my call)**
- **Validation display.** Each field with an issue gets `aria-invalid` and an `aria-describedby` message. Rubric-level issues and a count go in a summary at the top. Form mode shows issues after the first submit attempt. Embedded mode shows them when `showValidation` is set. Same timing as Rubric Scorer.
- **Test run (optional).** With `onTest` and `testSamples: readonly { id: string; label: string; content: string }[]`, a "Test rubric" control appears: a sample picker (native `<select>`) and a button. It is enabled only while the draft is complete. `onTest(rubric, sampleId)` returns `Promise<{ criteria: readonly { criterionId: string; answer: CriterionAnswer; rationale?: string }[] }>`. The builder turns that into a `RubricScorerValue` and renders `RubricScorerResult`, so the aggregate is computed by the scorer's own code. An answer the scorer rejects shows its issues in words. A rejected `onTest` shows its message in a `role="alert"`. One test runs at a time. A result that arrives after the draft changed is labeled "This result is for an earlier version of the rubric." Nothing updates after unmount. The test result is announced politely once ("Test finished. Score 0.72, provisional.").
- **Form mode:** `onSubmit(rubric: Rubric)`, button "Save rubric" ("Saving…" while pending), `submitting`, `onError`. A rejected save keeps the draft. **Embedded mode:** no form, no submit, `showValidation`. Nesting rules as everywhere else.

**Keyboard.** All native controls in a logical order. Ctrl+Enter or Cmd+Enter submits in form mode, as Pairwise Compare does. No single-character shortcuts.

**States.** Empty (new rubric); editing an existing rubric with locked ids; invalid (duplicate id, max not above min, partial mapping); pending kind change confirmation; test result; test result for an earlier version; rejected test; rejected save; narrow 320px.

## 4. Confidence Rating (`confidence-rating`)

**What it is.** A small judgment component for a reviewer's confidence in their **own** judgment, with an optional reason. It's built mainly to sit in embedded mode beside Pairwise Compare or Rubric Scorer inside a Review Queue item. It does not mark a model's uncertainty, which is chatcn's "low confidence" and a different job.

**Files.** `confidence-rating-state.ts`, `confidence-rating.tsx`.

**Inputs.**

```ts
interface ConfidenceLevel { value: string; label: string; description?: string }

interface ConfidenceRatingValue { level: string | null; reason: string }

type ConfidenceReasonRule =
  | "off" | "optional" | "required"
  | { requiredAtOrBelow: string };   // a level value

interface ConfidenceRatingBaseProps {
  scale?: readonly ConfidenceLevel[];  // ordered least to most confident; default DEFAULT_CONFIDENCE_SCALE
  value: ConfidenceRatingValue;
  onValueChange: (value: ConfidenceRatingValue) => void;
  label?: string;                      // legend; default "How confident are you in this judgment?"
  required?: boolean;                  // default true
  reason?: ConfidenceReasonRule;       // default "optional"
  disabled?: boolean;
  className?: string;
}
// plus the form / embedded union, exactly as RubricScorerFormProps / RubricScorerEmbeddedProps
```

- `DEFAULT_CONFIDENCE_SCALE` has five levels: "Not confident", "Slightly confident", "Fairly confident", "Very confident", "Certain". `THREE_LEVEL_CONFIDENCE_SCALE` is also exported. The words are evalcn's own.
- The scale is ordinal. The decision carries the level's `value`, its 1-based `position` and the scale's `size`, and no invented number on an interval scale: `{ level: string; position: number; size: number; reason?: string }`. **(my call)**
- `{ requiredAtOrBelow }` makes a reason required when the chosen level is at or below that level, for example "explain anything below Fairly confident".
- Validation (rejected and shown in an alert): fewer than 2 levels, more than 7 levels, an empty or duplicate level value, an empty label, a `requiredAtOrBelow` that names no level, a `value.level` not in the scale.
- UI: a `<fieldset>` and `<legend>` with native radios laid out as a row of segments (they wrap in a narrow container), each with its label and optional description. Arrow keys come from native radios. When `required` is false, a "Clear" button appears once a level is picked. The reason is a `<textarea>` labeled "Why?" or "Why? (required)". It isn't trimmed or rewritten. The trimmed reason goes in the decision only when it is non-empty.
- No shortcuts. Review Queue's shortcuts already ignore keys while focus is in an input, so the two don't conflict.
- Helpers: `getConfidenceRatingCompletion({ scale, value, required, reason })` → `{ status: "complete" } | { status: "incomplete", missing: readonly ("level" | "reason")[] } | { status: "invalid", issues }`. `getConfidenceRatingDecision(...)` → decision or `null`. When `required` is false and no level is picked, the decision is `{ level: null }`.

**States.** Unrated; reason required at a low level; optional and cleared; invalid scale; three-level scale; embedded beside Rubric Scorer in a Review Queue item; narrow 320px.

## 5. Eval Run Summary (`eval-run-summary`, a block)

**What it is.** A display block that summarizes one evaluation run, optionally against a baseline run: case counts, pass rate and the consumer's metrics, each with a Score Delta.

**Files installed.** `eval-run-summary.tsx`, `eval-run-summary-state.ts`, plus Score Delta's two files, unchanged at their own paths.

**Inputs.**

```ts
interface EvalRunCounts { passed: number; failed: number; errored: number; skipped: number }
interface EvalRunMetric {
  id: string; label: string; value: number | null;
  kind: "share" | "number"; direction: "higher-is-better" | "lower-is-better" | "neutral";
  format?: (value: number) => string;   // required for "number", as in Score Delta
  tolerance?: number;                   // passed to its Score Delta; default 0
  precision?: number;                   // share only, passed to its Score Delta
}
interface EvalRun { id: string; label: string; counts: EvalRunCounts | null; metrics: readonly EvalRunMetric[] }

interface EvalRunSummaryProps {
  label: string;
  run: EvalRun;
  baseline?: EvalRun | null;
  erroredCases: "count-as-failed" | "exclude";   // required: the pass-rate formula is the consumer's choice
  passRateTolerance?: number;                    // passed to the pass rate's Score Delta; default 0
  className?: string;
}
```

**Rules.**

- **Nothing is guessed.** Duration, cost and mean score appear only as metrics the consumer supplies. The block computes exactly one figure, the pass rate, and only with the formula the consumer picked through the required `erroredCases`. The formula is stated in text under the figure, e.g. "Pass rate counts errored cases as failed. 2 skipped cases are not counted." **(my call: required, because either default would invent a methodology.)**
- Pass rate = `passed / (passed + failed + errored)` or `passed / (passed + failed)`. It's `null` when that denominator is 0 ("No pass rate"). `counts: null` reads "No case counts".
- Counts must be non-negative integers. Anything else is rejected with a reason.
- Baseline: each run metric is paired with the baseline metric of the same `id`. A baseline metric whose `kind` or `direction` differs is a configuration error, because comparing them would be meaningless. A metric the baseline lacks shows "No baseline". A metric only the baseline has is listed under "Only in baseline". The pass rate gets a Score Delta too.
- Verdict words describe direction only ("better" means the number moved the way the metric prefers). The block makes no significance claim. Consumers who want small changes read as "unchanged" set `tolerance` per metric and `passRateTolerance`. The docs say both. **(my call, from the builder check)**
- **Different case sets are visible.** When the two runs' total cases differ, a note says so: "This run has 180 cases and the baseline has 200, so the pass rates cover different cases." That's the same idea as the leaderboard's differing sample counts.
- Validation: empty or duplicate metric ids within a run, the same run id for run and baseline, and everything Score Delta rejects. Shown in an alert in place of the summary.
- Layout: a heading, a counts list (`<dl>`), a decorative proportional bar (`aria-hidden`; passed, failed, errored and skipped segments differ by pattern as well as tint, and each count is in the text list), then a grid of metric tiles that reflows by container width. Each tile is a `ScoreDelta` with `layout="tile"`.

**No mode.** Display only.

**States.** No baseline; with baseline and differing case counts; errored cases excluded; no counts; a metric missing on one side; mismatched metric kind (invalid); empty run (0 cases); narrow 320px.

---

## Rubric Scorer changes (WP-11a)

WP-11a is its own pull request, before Rubric Builder, because it changes a published component. It owns `registry/evalcn/ui/rubric-scorer-scoring.ts`, its tests, and Rubric Scorer's docs entry.

- `RubricIssue` gains optional `criterionIndex?: number` (the criterion's position, on every criterion-level issue, because two blank ids can't be told apart by id), `field?: RubricIssueField` and `index?: number` (the anchor's or option's position). `RubricIssueField` is `"id" | "label" | "weight" | "min" | "max" | "step" | "anchor-value" | "anchor-label" | "option-value" | "option-label" | "option-score" | "true-label" | "false-label" | "true-score" | "false-score"`. The number of issues each existing code emits doesn't change. Existing fields and codes don't change, so consumers who read only `code`, `criterionId` and `message` are unaffected.
- A new code, `empty-label`, applies to a blank criterion label, anchor label, option label, or a boolean `labels.true` or `labels.false`. A rubric's own `label` stays optional.
- Workbench fixtures and every docs fixture are checked for blank labels. The Rubric Scorer docs page notes the change under known limitations, with the version it landed in.
- The Human Review Workbench block installs this file, so its tests run in the same PR.

## Docs site navigation

PR #25 (site redesign, open as of 2026-12-13) moves the component list into grouped `componentGroups` in `components/docs/component-nav.tsx`, with a one-line blurb per component in `components/docs/landing/component-index.tsx`. Unit tests fail when a documented slug is missing from them. Each component's docs task adds its entry there if #25 has merged, and to `app/page.tsx`'s roadmap if it hasn't. Placement **(my call)**:

- A new first group, "Write the rubric": Rubric Builder. It tells the story in order: write the rubric, judge, review, measure.
- Judge: Confidence Rating, after Rubric Scorer.
- Measure: Score Delta, Expected / Actual and Eval Run Summary, after Model Leaderboard.

## AGENTS.md changes (WP-8)

WP-8 adds, before any component work starts:

- Under Component Roadmap: the five, their order, and the releases v0.6 to v0.8. The backlog sentence is updated to remove these five from "not started".
- Under Fixed requirements: a short block for each of the five, condensed from the Rules above (only what must hold, not the UI details). The Rubric Scorer block gains "Labels must be non-empty" and the issue-location fields from WP-11a.
- Under Dependency Policy: "none" for each of the five.
- Under Architecture: nothing new. Both blocks use the existing block rule.

## What's left to the builder

- Exact visual styling within shadcn tokens, spacing and tile proportions.
- Error copy wording, as long as it names what is wrong and where.
- The id-from-label slug rule's details (characters allowed, collapse of repeats).
- Fixture content, as long as it's synthetic, labeled, and covers every listed state.
- Internal component structure and helper naming beyond the exports listed here.
