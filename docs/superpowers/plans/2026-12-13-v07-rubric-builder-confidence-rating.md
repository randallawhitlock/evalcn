# v0.7 Rubric Builder and Confidence Rating Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give Rubric Scorer's issues exact locations and reject empty labels (WP-11a). Then ship the Rubric Builder block (WP-11) and the Confidence Rating component (WP-12).

**Architecture:** WP-11a changes one published file, `rubric-scorer-scoring.ts`, additively except for the new `empty-label` rejection. Rubric Builder is a `registry:block` that installs its own two files plus Rubric Scorer's two files unchanged, the way the Human Review Workbench does. Its controlled value is a string-typed draft, and `getRubricBuilderDecision` turns that draft into a real `Rubric`. Confidence Rating is a standard judgment component with form and embedded modes. WP-12 is independent of WP-11a and WP-11.

**Tech Stack:** React 19, strict TypeScript, Next.js 15 App Router, Tailwind CSS v4 with shadcn tokens, Vitest with Testing Library and jest-axe, Playwright with @axe-core/playwright, shadcn CLI 4.24, pnpm.

**Spec:** `docs/superpowers/specs/2026-12-12-backlog-wave-design.md`, sections 3 and 4, "Rubric Scorer changes (WP-11a)" and the owner decisions at the top. AGENTS.md (after WP-8) wins any disagreement.

## Global Constraints

- Everything in the v0.6 plan's Global Constraints applies here too (`docs/superpowers/plans/2026-12-13-v06-score-delta-expected-actual.md`): file headers, no dependencies, `null` for missing, explicit rejection, visible words, `@container`, Playwright rules, smoke, generated registry JSON, synthetic fixtures, docs navigation, clean room, copy.
- Shared judgment props are exactly `mode?: "form" | "embedded"`, `value`, `onValueChange`, `disabled`, `submitting` (form), `showValidation` (embedded), `onSubmit` (form), `onError` (form). Mode-only props are `never` in the other mode. Model the union on `RubricScorerFormProps` / `RubricScorerEmbeddedProps` in `registry/evalcn/ui/rubric-scorer.tsx`.
- Decision helpers return `null` when the value isn't complete, as `getRubricScorerDecision` does.
- `onError` is called after the component has settled its own submit state. If it throws, report with `globalThis.reportError` (falling back to `console.error`), as Rubric Scorer does.
- Form mode: Ctrl+Enter or Cmd+Enter submits from anywhere inside the form. No single-character shortcuts in either component.
- Blocks list the wrapped component's files at their existing paths in `registry.json`, unchanged. `tests/unit/registry-items.test.ts` already checks that every relative import resolves inside the item.
- The Human Review Workbench installs `rubric-scorer-scoring.ts`, so every WP-11a change runs the Workbench's unit tests and Playwright spec as well.
- Docs navigation (if PR #25 has merged): Rubric Builder goes in a new first group titled "Write the rubric". Confidence Rating goes in Judge, after Rubric Scorer.

## Review Focus

1. A rubric whose two criteria both have blank ids. Expected: the scorer reports each issue with its own `criterionIndex`, and the builder marks each criterion's own id field, not just the first. Pinned in Tasks 1 and 2.
2. A numeric field left as "-" or "" while other fields are valid. Expected: one `not-a-number` issue on that field only. There's no duplicate `non-finite-bound` issue for it, the decision is `null`, and Save is blocked with the summary. Pinned in Task 2.
3. A test result that resolves after the draft changed, or after the builder unmounted. Expected: shown with "This result is for an earlier version of the rubric." in the first case, with no state update and no console error in the second. Pinned in Task 5.
4. `rubricToBuilderValue` on an incoming rubric with duplicate criterion ids or a duplicate option value. Expected: those ids and values come in editable (not locked), so the person can fix them, while valid existing ones stay locked. Pinned in Task 2.
5. Confidence Rating with `reason: { requiredAtOrBelow: "fair" }` when the level changes from "fair" to "very" after a reason was typed. Expected: the reason is kept in the value, it's no longer required, completion becomes complete, and the decision includes it. Pinned in Task 8.

---

# WP-11a: Rubric Scorer issue locations and empty labels

**Branch:** `claude/rubric-scorer-issue-locations-<suffix>`, off `main` after WP-8 merges.

### Task 1: Locations and `empty-label` in `validateRubric`

**Files:**
- Modify: `registry/evalcn/ui/rubric-scorer-scoring.ts`, `app/docs/content.tsx` (Rubric Scorer limitations and types), `README.md` only if it lists issue codes
- Test: `tests/unit/rubric-scorer-scoring.test.ts`

**Interfaces:**
- Produces (added to the existing exports; nothing removed or renamed):

```ts
export type RubricIssueField =
  | "id" | "label" | "weight" | "min" | "max" | "step"
  | "anchor-value" | "anchor-label" | "option-value" | "option-label" | "option-score"
  | "true-label" | "false-label" | "true-score" | "false-score";
export type RubricIssueCode = /* existing codes */ | "empty-label";
export interface RubricIssue {
  code: RubricIssueCode;
  criterionId: string | null;
  message: string;
  /** Position in rubric.criteria. Present on every criterion-level issue. */
  criterionIndex?: number;
  field?: RubricIssueField;
  /** Position of the anchor or option the issue is about. */
  index?: number;
}
```

Location per code: `empty-criterion-id`, `duplicate-criterion-id` → `id`; `non-finite-bound` → `min` or `max`; `max-not-above-min` and `range-too-wide` → `max`; `invalid-step` → `step`; `invalid-weight` → `weight`; `invalid-anchor` → `anchor-value` plus `index`; `too-few-options` → no field; `empty-option-value` and `duplicate-option-value` → `option-value` plus `index`; `partial-mapping` → `option-score` plus the `index` of the first option without a score; `mapping-out-of-range` → `option-score` plus `index`, or `true-score` / `false-score`. Rubric-level codes have no location.

`empty-label` (message copy: "{Criterion|Anchor|Option} {n} of "{criterion label or id}" has no label." / "The {yes|no} label of "{criterion}" is empty.") applies to a blank (`trim() === ""`) criterion label (`label`), anchor label (`anchor-label` + `index`), option label (`option-label` + `index`), and `labels.true` / `labels.false` when `labels` is given (`true-label` / `false-label`). A rubric's own `label` is still optional.

- [ ] **Step 1: Write the failing tests**

```ts
it("locates every criterion-level issue by position", () => {
  const rubric = rubricOf([numeric({ id: "", min: 0, max: 0 }), numeric({ id: "" })]);
  const issues = invalidIssues(validateRubric(rubric));
  expect(issues.filter((i) => i.code === "empty-criterion-id").map((i) => i.criterionIndex)).toEqual([0, 1]);
  expect(issues.find((i) => i.code === "max-not-above-min")).toMatchObject({ criterionIndex: 0, field: "max" });
});
it("points option and anchor issues at their index", () => {
  // categorical with options [{value:"a"},{value:"a"}] → duplicate-option-value, field option-value, index 1
  // numeric anchor at 11 in 1..5 → invalid-anchor, field anchor-value, index of that anchor
});
it("rejects empty labels on criteria, anchors, options and boolean labels", () => {
  // each case gives one empty-label issue with the field and index above
});
it("still accepts a rubric with no label of its own", () => {});
it("emits the same number of issues per existing code as before", () => {
  // run the existing invalid-rubric fixtures from this file and compare codes with a snapshot taken before the change
});
```

- [ ] **Step 2: Run them and see them fail.** `pnpm vitest run tests/unit/rubric-scorer-scoring.test.ts`
- [ ] **Step 3: Implement.** Extend the internal `report` callback to `report(code, message, location?: { field?: RubricIssueField; index?: number })`, and add `criterionIndex` in `validateRubric`'s criterion loop. Add the label checks to each kind's validator.
- [ ] **Step 4: Fix fixtures that now fail.** Run `pnpm test`. Any fixture or test rubric with a blank label (search `fixtures/`, `tests/unit/`, `components/demos/`, `scripts/smoke/`) gets a real label. That's a fixture fix, not a code change. The invalid-rubric docs state should still show the issue it was built for.
- [ ] **Step 5: Docs.** In Rubric Scorer's `componentDocs` entry:
  - Show the new fields in `types`.
  - Add a limitation line: "From 0.7.0, labels on criteria, anchors, options and Yes / No labels must not be empty. A rubric that left one blank used to render a control with no name. It's now rejected with `empty-label`."
- [ ] **Step 6: Run** `pnpm check`, then the Rubric Scorer and Human Review Workbench specs and `pnpm smoke`. Expect PASS.
- [ ] **Step 7: Commit, push, open the PR.** `feat(rubric-scorer): locate rubric issues by field and position, and reject empty labels`

---

# WP-11: Rubric Builder block

**Branch:** `claude/rubric-builder-<suffix>`, off `main` after WP-11a merges.

## File structure

| File | Responsibility |
| --- | --- |
| `registry/evalcn/ui/rubric-builder-state.ts` (create) | Draft types, keys, conversion, completion, decision, issue mapping, weight shares, id slug, locking. No React. |
| `registry/evalcn/ui/rubric-builder.tsx` (create) | `RubricBuilder`. Re-exports the state module. Imports `validateRubric`, `scoreRubric` and types from `./rubric-scorer-scoring`, and `RubricScorerResult` from `./rubric-scorer`. |
| `tests/unit/rubric-builder-state.test.ts`, `tests/unit/rubric-builder.test.tsx`, `tests/unit/rubric-builder.types.test.tsx` (create) | Tests. |
| `fixtures/rubric-builder.ts` (create) | A synthetic existing rubric (one of each kind, one locked categorical option), test samples, and a deterministic fake `onTest`. |
| `app/examples/rubric-builder-example.tsx`, `tests/e2e/rubric-builder.spec.ts` (create), `app/examples/[slug]/page.tsx` (modify) | Harness and spec. |
| `components/demos/rubric-builder-demo.tsx`, `components/demos/states/rubric-builder-states.tsx` (create) | Docs. |
| `registry.json`, `scripts/smoke/rubric-builder.tsx`, `tests/unit/registry-items.test.ts`, `app/docs/content.tsx`, docs nav, `README.md`, `tests/unit/docs-states.test.tsx` | As usual. The item lists four files, and `meta.since` is "0.7.0". |

### Task 2: Rubric Builder state module

**Files:**
- Create: `registry/evalcn/ui/rubric-builder-state.ts`
- Test: `tests/unit/rubric-builder-state.test.ts`

**Interfaces:**
- Consumes: `Rubric`, `RubricCriterion`, `RubricIssue`, `RubricIssueCode`, `RubricIssueField` and `validateRubric` from `./rubric-scorer-scoring`.
- Produces:

```ts
export type DraftOrigin = "existing" | "new";
export interface AnchorDraft { key: string; value: string; label: string; description: string }
export interface OptionDraft { key: string; origin: DraftOrigin; value: string; label: string; description: string; score: string }
interface CriterionDraftBase {
  key: string; origin: DraftOrigin; id: string; label: string; description: string;
  weight: string; required: boolean; allowNotApplicable: boolean;
}
export type CriterionDraft = CriterionDraftBase & (
  | { kind: "numeric"; min: string; max: string; step: string;
      direction: "higher-is-better" | "lower-is-better"; anchors: readonly AnchorDraft[] }
  | { kind: "boolean"; trueLabel: string; falseLabel: string; trueDescription: string;
      falseDescription: string; scored: boolean; trueScore: string; falseScore: string }
  | { kind: "categorical"; scored: boolean; options: readonly OptionDraft[] }
);
export interface RubricBuilderValue { id: string; label: string; criteria: readonly CriterionDraft[] }

export type RubricBuilderField = RubricIssueField | "rubric-id" | "rubric-label" | "description";
export interface RubricBuilderIssue {
  code: RubricIssueCode | "not-a-number";
  /** null for rubric-level issues. */
  criterionKey: string | null;
  field: RubricBuilderField | null;
  /** The anchor's or option's key, when the issue is about one. */
  itemKey: string | null;
  message: string;
}
export type RubricBuilderCompletion =
  | { status: "complete" }
  | { status: "invalid"; issues: readonly RubricBuilderIssue[] };

export function createDraftKey(): string;
export function emptyRubricBuilderValue(): RubricBuilderValue;          // id "", label "", one new numeric criterion
export function newCriterionDraft(kind: CriterionDraft["kind"]): CriterionDraft;
export function rubricToBuilderValue(rubric: Rubric): RubricBuilderValue;
export function getRubricBuilderCompletion(value: RubricBuilderValue): RubricBuilderCompletion;
export function getRubricBuilderDecision(value: RubricBuilderValue): Rubric | null;
/** Per criterion key, the weight's share of the total, or null when its weight doesn't parse or the total is 0. */
export function getWeightShares(value: RubricBuilderValue): ReadonlyMap<string, number | null>;
export function isIdLocked(value: RubricBuilderValue, criterionKey: string): boolean;
export function isOptionValueLocked(criterion: CriterionDraft, optionKey: string): boolean;
export function slugFromLabel(label: string): string;
```

Rules the tests pin:
- Defaults for `newCriterionDraft`:
  - Common: `weight: "1"`, `required: true`, `allowNotApplicable: false`, `origin: "new"`, and empty `id`, `label` and `description`.
  - Numeric: `min: "1"`, `max: "5"`, `step: ""`, `direction: "higher-is-better"`, no anchors.
  - Boolean: empty labels and descriptions, `scored: false`, `trueScore: "1"`, `falseScore: "0"`.
  - Categorical: two blank new options, `scored: false`.
- Parsing: a numeric string field parses with `Number(text)` only when `text.trim() !== ""` and the result is finite. A blank required number (`min`, `max`, `weight`, an anchor's value, or a score when `scored`) fails as `not-a-number` with copy "{Field name} has to be a number." A blank `step` means no step. A failed field is passed to `validateRubric` as `NaN`, and any `validateRubric` issue on a field that already has a `not-a-number` issue is dropped.
- Conversion:
  - Empty `description` is omitted. `step` is omitted when blank.
  - A boolean with both labels blank omits `labels`, and the same goes for `descriptions`. Otherwise `labels` is passed with both strings as typed, so a single blank label reaches `validateRubric`'s `empty-label`.
  - `scores` is passed only when `scored`. A categorical criterion that is `scored` puts `score` on every option, and one that isn't puts it on none.
  - The rubric's `label` is omitted when blank.
  - Rubric-level "rubric-id" maps from `empty-rubric-id`.
- Mapping: `criterionIndex` gives the criterion key by position, and `index` gives the anchor or option key by position. `field` carries over.
- `rubricToBuilderValue`:
  - Every criterion and option is `origin: "existing"`, and every number becomes `String(n)`.
  - Boolean `scored` is `scores !== undefined`. Categorical `scored` is whether every option has a `score`.
  - The round trip `getRubricBuilderDecision(rubricToBuilderValue(r))` deep-equals `r` for every valid rubric in `fixtures/rubrics.ts`, apart from optional fields that were `undefined`.
- Locking: `isIdLocked` is true when the criterion is `existing`, its id is non-blank, and no other criterion in `value` has the same id. `isOptionValueLocked` is the same, within the criterion's options.
- `slugFromLabel`: lowercase it, replace each run of characters outside `[a-z0-9]` with "-", trim leading and trailing "-", and cut it to 64 characters. So "Factual accuracy (strict)" becomes "factual-accuracy-strict", and "" stays "".
- `getWeightShares`: the denominator is the sum of the weights that parse and are at least 0.

- [ ] **Step 1: Write the failing tests**, one `it` per rule above, with the exact values given. Add:

```ts
it("reports a blank min once, as not-a-number, and no non-finite-bound", () => {
  const value = withCriterion(numericDraft({ min: "" }));
  const issues = invalid(getRubricBuilderCompletion(value));
  expect(issues.filter((i) => i.criterionKey === value.criteria[0].key).map((i) => [i.code, i.field]))
    .toEqual([["not-a-number", "min"]]);
  expect(getRubricBuilderDecision(value)).toBeNull();
});
it("marks both criteria when two share an id", () => {});
it("leaves duplicate incoming ids unlocked and unique ones locked", () => {});
it("round-trips every valid fixture rubric", () => {});
```

- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement the module.** `createDraftKey` uses `globalThis.crypto?.randomUUID?.()` and falls back to a module counter (`"draft-" + n`). Keys never reach the decision.
- [ ] **Step 4: Run the tests.** Expect PASS.
- [ ] **Step 5: Commit.** `feat(rubric-builder): add draft model, conversion, validation mapping and locking`

### Task 3: Rubric Builder editor (fields, add, move, validation, submit)

**Files:**
- Create: `registry/evalcn/ui/rubric-builder.tsx`
- Test: `tests/unit/rubric-builder.test.tsx`, `tests/unit/rubric-builder.types.test.tsx`

**Interfaces:**
- Consumes: Task 2.
- Produces:

```ts
export * from "./rubric-builder-state";
export interface RubricTestSample { id: string; label: string; content: string }
export interface RubricTestResult {
  criteria: readonly { criterionId: string; answer: CriterionAnswer; rationale?: string }[];
}
interface RubricBuilderBaseProps {
  value: RubricBuilderValue;
  onValueChange: (value: RubricBuilderValue) => void;
  /** Heading. Default "Rubric". */
  label?: string;
  disabled?: boolean;
  className?: string;
}
type RubricBuilderTestProps =
  | { onTest: (rubric: Rubric, sampleId: string) => Promise<RubricTestResult>; testSamples: readonly RubricTestSample[] }
  | { onTest?: never; testSamples?: never };
export type RubricBuilderFormProps = RubricBuilderBaseProps & RubricBuilderTestProps & {
  mode?: "form"; onSubmit: (rubric: Rubric) => void | Promise<void>;
  onError?: (error: unknown) => void; submitting?: boolean; showValidation?: never;
};
export type RubricBuilderEmbeddedProps = RubricBuilderBaseProps & RubricBuilderTestProps & {
  mode: "embedded"; showValidation?: boolean; onSubmit?: never; onError?: never; submitting?: never;
};
export type RubricBuilderProps = RubricBuilderFormProps | RubricBuilderEmbeddedProps;
export function RubricBuilder(props: RubricBuilderProps): React.JSX.Element;
```

Structure (exact copy in quotes):
- Root: `<form noValidate>` in form mode, `<section>` in embedded mode, either one `aria-labelledby` an `<h2>` that holds `label`. Under the heading come the rubric id ("Rubric id") and label ("Rubric name (optional)") fields.
- Each criterion is a `<fieldset>`. Its `<legend>` reads "Criterion {n}: {label or "Untitled"}". The fields are:
  - Type: a native `<select>` with "Number scale", "Yes / No" and "Choice".
  - "Id": read-only when `isIdLocked`, with the hint "Saved scores use this id, so it can't change." When it's empty and the label field blurs, it's filled with `slugFromLabel`.
  - "Label", "Description (optional)", "Weight", "Required" and "Allow not applicable".
  - Number scale: "Lowest", "Highest", "Step (optional)", "Better is" (radios "Higher", "Lower"), and the anchor rows.
  - Yes / No: "Yes label", "No label", the two descriptions, the checkbox "Counts toward the score", then "Score for yes" and "Score for no".
  - Choice: the option rows, each with "Value", "Label", "Description" and "Score" (shown when "Counts toward the score" is checked). A locked option value is read-only with the hint "Saved scores use this value, so it can't change."
- The weight line under Weight reads "{p}% of the total" from `getWeightShares`, with one decimal and trailing ".0" dropped. When the share is null it reads "No share yet". When every weight parses and the total is 0, a note at the top reads "No criterion has weight, so the score will be empty."
- Per criterion: the buttons "Move up", "Move down" (disabled at the ends) and "Remove criterion". Anchors and options get the same buttons, named for them. Below the last criterion: "Add criterion", a `<select>` for the type plus a button. Focus goes to the new criterion's Label field.
- After a move, focus stays on the same button of the moved criterion. If that button is now disabled because the criterion is at an end, focus goes to the other move button. A polite live region says "Moved {label or "Untitled"} to position {n} of {total}."
- Validation shows after the first submit attempt (form) or while `showValidation` is set (embedded). Each issue goes on its field: `aria-invalid="true"` and `aria-describedby` pointing at the message under the field. A summary `role="alert"` at the top reads "{n} problems to fix before saving" and lists rubric-level issues, plus one link-style button per criterion with issues, which focuses that criterion's first invalid field.
- Form submit: "Save rubric", or "Saving…" while pending or while `submitting`. A second submit while pending does nothing. A rejected `onSubmit` keeps the draft and shows "Couldn't save the rubric. Your changes are still here." in an alert, then calls `onError`.
- `disabled` disables every control. Nothing is removed from the DOM.

Removal and kind change in this task go straight through. Task 4 puts them behind confirmation.

- [ ] **Step 1: Write the failing behavior tests**

```tsx
it("edits a criterion through native controls and reports each change", async () => {
  // type into Label → onValueChange with that criterion's label updated, others untouched (same references).
});
it("fills a blank id from the label on blur, and never overwrites a typed id", async () => {});
it("shows a locked id as read-only with the reason", () => {});
it("shows each weight's share of the total", () => {
  // weights 2, 3 → "40% of the total", "60% of the total"
});
it("adds a criterion of the chosen type and focuses its label", async () => {});
it("moves a criterion, keeps focus on the moved criterion, and announces it", async () => {});
it("shows no issues until submit, then marks each invalid field and summarizes", async () => {
  // blank Highest: after clicking Save, that input has aria-invalid and its message; alert counts problems;
  // onSubmit not called.
});
it("submits the converted rubric once, even on a double submit", async () => {});
it("keeps the draft after a rejected save and calls onError", async () => {});
it("submits with Ctrl+Enter from a field", async () => {});
it("renders no form and no submit button in embedded mode, and shows issues with showValidation", () => {});
it("has no axe violations, valid and invalid", async () => {});
```

- [ ] **Step 2: Write the type contract.** Use `@ts-expect-error` for: `onTest` without `testSamples` and the reverse; `showValidation` in form mode; `onSubmit` in embedded mode; `submitting` in embedded mode; a missing `onValueChange`; form mode without `onSubmit`.
- [ ] **Step 3: Run both and see them fail.**
- [ ] **Step 4: Implement `RubricBuilder`.** Updates replace one criterion (or one anchor or option) by key, and keep the other objects' references. Kind changes build the new criterion with `newCriterionDraft(kind)` and copy the common fields over.
- [ ] **Step 5: Run the tests and `pnpm check`.** Expect PASS.
- [ ] **Step 6: Commit.** `feat(rubric-builder): add editor with locked ids, weight shares, moves and validation`

### Task 4: Rubric Builder confirmations for destructive edits

**Files:**
- Modify: `registry/evalcn/ui/rubric-builder.tsx`
- Test: `tests/unit/rubric-builder.test.tsx`

**Interfaces:**
- Consumes: Task 3.

Rules:
- A criterion is blank when its label, id and description are empty and its kind-specific fields still equal `newCriterionDraft(kind)`'s, ignoring keys. An anchor or option is blank when all of its text fields are empty. Removing a blank item needs no confirmation.
- Otherwise "Remove criterion", "Remove anchor", "Remove option" and changing the Type open a confirmation inside that criterion's fieldset. It's a `role="alertdialog"`, `aria-labelledby` its question and `aria-describedby` its detail, and not modal.
  - Questions: "Remove {label}?", or "Change {label} to {type}?".
  - Detail for a type change: "Its {range and anchors | Yes / No labels and scores | options} will be removed."
  - When the criterion or option is `existing`, the detail adds: "Saved scores reference this criterion." or "Saved scores reference this option."
  - Buttons: "Keep" (focused when it opens) and "Remove" or "Change type".
- Escape is the same as Keep. On Keep, focus goes back to the control that opened the confirmation. While it's open, the Type `<select>` shows the new type only after confirming. It shows the old value until then.
- After a removal, focus goes to the next criterion's legend region (its first field), then the previous one, then "Add criterion". The live region says "Removed {label}."
- One confirmation at a time. Opening another one replaces it.

- [ ] **Step 1: Write the failing tests.** One `it` per rule. They include:
  - Removing a blank criterion is immediate.
  - Removing an existing criterion shows "Saved scores reference this criterion."
  - Escape keeps the criterion and restores focus.
  - A type change confirmed drops the anchors, and a type change kept leaves the select's value unchanged.
  - Focus after removing the last criterion lands on "Add criterion".
  - axe passes with a confirmation open.
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement.** The pending confirmation is internal state: `{ criterionKey, itemKey: string | null, action: "remove" | { changeKind: CriterionDraft["kind"] }, opener: HTMLElement | null }`.
- [ ] **Step 4: Run the tests and `pnpm check`.** Expect PASS.
- [ ] **Step 5: Commit.** `feat(rubric-builder): confirm removals and type changes inline, naming saved-score impact`

### Task 5: Rubric Builder test run

**Files:**
- Modify: `registry/evalcn/ui/rubric-builder.tsx`
- Test: `tests/unit/rubric-builder.test.tsx`

**Interfaces:**
- Consumes: Task 3's `RubricTestSample` and `RubricTestResult`, plus `scoreRubric`, `RubricScorerValue` and `RubricScorerResult`.

Rules (exact copy):
- With `onTest`, a "Test the rubric" group sits under the criteria:
  - "Sample", a native `<select>` of `testSamples` by label.
  - "Run test", a `type="button"` button.
  - With no samples it reads "Add a sample to test with." and the button is disabled.
  - The button is also disabled while the draft is incomplete, with the hint "Fix the problems above to run a test." in `aria-describedby`.
- One test at a time. While it runs, the button reads "Testing…" and is disabled.
- The snapshot is the decision `Rubric` when the test started, compared with the current decision by structural equality. Each test also carries a counter, so only the newest result is kept.
- On success: map the result to a `RubricScorerValue`. A `criterionId` that appears twice is an error: "The test returned two answers for "{id}"." Run `scoreRubric(snapshot, value)`.
  - When it's `invalid-answers`, show each issue's message in an alert under "The test answers don't fit the rubric."
  - Otherwise render `<RubricScorerResult rubric={snapshot} value={value} response={sample} />`.
  - Announce politely: "Test finished. Score {aggregate formatted to 2 decimals, or "No score"}{", provisional" when provisional}."
- When the current decision differs from the snapshot, a line above the result reads "This result is for an earlier version of the rubric."
- On rejection: an alert reading "The test failed: {error.message, or "no reason given"}". The draft is untouched.
- After unmount: no state update, and no announcement.

- [ ] **Step 1: Write the failing tests.** One `it` per rule. They use a deferred promise for `onTest` to cover a result arriving after an edit, a rejection, and resolving after unmount (spy on `console.error` and expect no calls). They also check that the aggregate shown equals `scoreRubric`'s.
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement.** Use a mounted ref and a request counter. Never compare by `JSON.stringify` of the draft, because it holds keys.
- [ ] **Step 4: Run the tests and `pnpm check`.** Expect PASS.
- [ ] **Step 5: Commit.** `feat(rubric-builder): add optional test run scored by Rubric Scorer's own code`

### Task 6: Rubric Builder registry block, fixtures, harness and Playwright spec

**Files:** the registry, fixture, harness and spec rows of the WP-11 file structure.

**Interfaces:**
- Produces:
  - `rubricBuilderMetadata`.
  - `existingRubricFixture`, a valid `Rubric` with one criterion of each kind, a scored categorical criterion with three options, and two anchors.
  - `rubricTestSamples`, three synthetic responses.
  - `fakeRubricTest(rubric, sampleId)`, which resolves after 300 ms with deterministic answers for each criterion and rejects for the sample id `"fails"`.
  - Route `/examples/rubric-builder` with `start=empty|existing`, `mode=form|embedded`, `test=1`, `width`, `theme`. The harness shows the last saved rubric as JSON in `data-testid="saved-rubric"`.

- [ ] **Step 1: Add the registry block.** `name` is "rubric-builder", `type` is `registry:block`, and `files` lists `rubric-builder.tsx`, `rubric-builder-state.ts`, `rubric-scorer.tsx` and `rubric-scorer-scoring.ts`, each at its `@components/evalcn/<file>` target. Use `meta.since` "0.7.0". Add it to `tests/unit/registry-items.test.ts`.
- [ ] **Step 2: Write the smoke template, fixtures and harness.**
- [ ] **Step 3: Write the spec**

```ts
test("writes a two-criterion rubric and saves it from the keyboard alone at 320px", async ({ page }) => {
  // start=empty, width=320: fill rubric id; fill criterion 1 (number scale 1 to 5, label); add a Yes / No criterion
  // with the type select and button; move it up; Ctrl+Enter; saved-rubric JSON has both criteria in the new order
  // with ids slugged from their labels. No sideways page scroll.
});
test("confirms a type change on an existing criterion and names the saved-score impact", async ({ page }) => {});
test("runs a test and marks the result stale after an edit", async ({ page }) => {});
test("has no axe violations in light and dark themes, with issues showing", async ({ page }) => {});
```

- [ ] **Step 4: Run** the registry test, `pnpm registry:build`, this spec plus the Rubric Scorer and Workbench specs, and `pnpm smoke`. Expect PASS. The smoke app installs both the scorer and the builder, so the scoring file is written twice with identical content.
- [ ] **Step 5: Commit.** `feat(rubric-builder): publish block with smoke template, fixtures, harness and spec`

### Task 7: Rubric Builder docs page

**Files:** the docs rows of the WP-11 file structure.

**Interfaces:**
- Produces:
  - `RubricBuilderDemo`, which shows the builder and, beside it, the saved rubric rendered in a `RubricScorer` so the reader can see the result in use.
  - The states `RubricBuilderEmptyState`, `RubricBuilderExistingState`, `RubricBuilderInvalidState`, `RubricBuilderConfirmState`, `RubricBuilderTestResultState`, `RubricBuilderStaleTestState`, `RubricBuilderRejectedTestState`, `RubricBuilderRejectedSaveState` and `RubricBuilderNarrowState`.
  - A `"rubric-builder"` entry in `componentDocs`.

- [ ] **Step 1: Write the failing state tests.** Each state's promise is asserted inside its container. Each passes axe, and each state has its own `label`, so headings and landmarks are unique.
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Write the demo and the states.** The builder keeps its pending confirmation as internal state, so the confirm state needs a small wrapper. After mount, the wrapper clicks an existing criterion's "Remove criterion" button through a ref, so the confirmation is already open on first view.
- [ ] **Step 4: Add the docs entry.**
  - Install note: the block installs Rubric Scorer's two files too, so if you edited your copy of them, merge by hand.
  - Usage notes: why the value is a draft; `rubricToBuilderValue` and `getRubricBuilderDecision`; locked ids and option values; weight shares assume every criterion is scored.
  - Keyboard rows: Tab order, Ctrl+Enter, Escape in a confirmation.
  - Motion: "This component doesn't animate."
  - What your app still has to do: version your rubrics (change the id when old scores stop being comparable), store drafts, and run the test against your own judge.
  - Known limitations: no drag and drop, no undo history, and one test at a time.
- [ ] **Step 5: Docs navigation and README.**
- [ ] **Step 6: Run `pnpm check`, the docs-page unit test and the docs-page e2e.** Commit `docs(rubric-builder): add docs page, demo, states and navigation entry`, push, and open the PR.

---

# WP-12: Confidence Rating

**Branch:** `claude/confidence-rating-<suffix>`, off `main` after WP-8 merges.

## File structure

| File | Responsibility |
| --- | --- |
| `registry/evalcn/ui/confidence-rating-state.ts` (create) | Types, default scales, validation, completion, decision. |
| `registry/evalcn/ui/confidence-rating.tsx` (create) | `ConfidenceRating`. Re-exports the state module. |
| `tests/unit/confidence-rating-state.test.ts`, `tests/unit/confidence-rating.test.tsx`, `tests/unit/confidence-rating.types.test.tsx` (create) | Tests. |
| `fixtures/confidence.ts` (create) | Synthetic review items for a queue that pairs Rubric Scorer with Confidence Rating. |
| `app/examples/confidence-rating-example.tsx`, `tests/e2e/confidence-rating.spec.ts` (create), `app/examples/[slug]/page.tsx` (modify) | Harness and spec. |
| `components/demos/confidence-rating-demo.tsx`, `components/demos/states/confidence-rating-states.tsx` (create) | Docs. |
| `registry.json`, `scripts/smoke/confidence-rating.tsx`, `tests/unit/registry-items.test.ts`, `app/docs/content.tsx`, docs nav, `README.md`, `tests/unit/docs-states.test.tsx` | As usual. `meta.since` is "0.7.0". |

### Task 8: Confidence Rating state module

**Files:**
- Create: `registry/evalcn/ui/confidence-rating-state.ts`
- Test: `tests/unit/confidence-rating-state.test.ts`

**Interfaces:**
- Produces:

```ts
export interface ConfidenceLevel { value: string; label: string; description?: string }
export interface ConfidenceRatingValue { level: string | null; reason: string }
export type ConfidenceReasonRule = "off" | "optional" | "required" | { requiredAtOrBelow: string };
export const DEFAULT_CONFIDENCE_SCALE: readonly ConfidenceLevel[];        // values: not, slight, fair, very, certain
export const THREE_LEVEL_CONFIDENCE_SCALE: readonly ConfidenceLevel[];    // values: low, medium, high
export const EMPTY_CONFIDENCE_VALUE: ConfidenceRatingValue;              // { level: null, reason: "" }
export type ConfidenceConfigIssue =
  | { type: "too-few-levels" } | { type: "too-many-levels" }
  | { type: "empty-level-value"; index: number } | { type: "duplicate-level-value"; value: string }
  | { type: "empty-level-label"; index: number } | { type: "unknown-reason-level"; value: string }
  | { type: "unknown-level"; value: string };
export interface ConfidenceRatingInput {
  scale?: readonly ConfidenceLevel[]; value: ConfidenceRatingValue;
  required?: boolean; reason?: ConfidenceReasonRule;
}
export type ConfidenceRatingCompletion =
  | { status: "complete" }
  | { status: "incomplete"; missing: readonly ("level" | "reason")[] }
  | { status: "invalid"; issues: readonly ConfidenceConfigIssue[] };
export type ConfidenceRatingDecision =
  | { level: string; position: number; size: number; reason?: string }
  | { level: null };
export function validateConfidenceRating(input: ConfidenceRatingInput): readonly ConfidenceConfigIssue[];
export function describeConfidenceIssue(issue: ConfidenceConfigIssue): string;
export function isReasonRequired(input: ConfidenceRatingInput): boolean;
export function getConfidenceRatingCompletion(input: ConfidenceRatingInput): ConfidenceRatingCompletion;
export function getConfidenceRatingDecision(input: ConfidenceRatingInput): ConfidenceRatingDecision | null;
```

Default labels (exact):
- Five levels: "Not confident", "Slightly confident", "Fairly confident", "Very confident", "Certain".
- Three levels: "Low", "Medium", "High".

The scale has 2 to 7 levels. A reason counts as given when `reason.trim() !== ""`. `{ requiredAtOrBelow: v }` requires a reason when the chosen level's position is at or below `v`'s, and never when no level is chosen. `"off"` means the decision never includes a reason, even if the value holds one. The decision's `reason` is the trimmed text, included only when non-empty and the rule isn't `"off"`. `{ level: null }` is returned only when `required` is false and no level is chosen. The value is never rewritten.

- [ ] **Step 1: Write the failing tests**, covering each rule, with these among them:

```ts
it("keeps a typed reason when the level rises above the threshold, and stops requiring it", () => {
  const input = { value: { level: "very", reason: " unsure about dates " }, reason: { requiredAtOrBelow: "fair" } } as const;
  expect(isReasonRequired(input)).toBe(false);
  expect(getConfidenceRatingDecision(input)).toEqual({ level: "very", position: 4, size: 5, reason: "unsure about dates" });
});
it("asks for both level and reason in order when nothing is filled and both are required", () => {
  expect(getConfidenceRatingCompletion({ value: EMPTY_CONFIDENCE_VALUE, reason: "required" }))
    .toEqual({ status: "incomplete", missing: ["level", "reason"] });
});
it("rejects a level that isn't on the scale instead of treating it as unrated", () => {});
it("rejects 1 or 8 levels, blank and duplicate values, blank labels and an unknown threshold", () => {});
```

- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the tests.** Expect PASS.
- [ ] **Step 5: Commit.** `feat(confidence-rating): add scales, validation, completion and ordinal decision`

### Task 9: Confidence Rating component

**Files:**
- Create: `registry/evalcn/ui/confidence-rating.tsx`
- Test: `tests/unit/confidence-rating.test.tsx`, `tests/unit/confidence-rating.types.test.tsx`

**Interfaces:**
- Consumes: Task 8.
- Produces:

```ts
export * from "./confidence-rating-state";
interface ConfidenceRatingBaseProps {
  scale?: readonly ConfidenceLevel[];
  value: ConfidenceRatingValue;
  onValueChange: (value: ConfidenceRatingValue) => void;
  label?: string;     // default "How confident are you in this judgment?"
  required?: boolean; // default true
  reason?: ConfidenceReasonRule; // default "optional"
  disabled?: boolean;
  className?: string;
}
export interface ConfidenceRatingFormProps extends ConfidenceRatingBaseProps {
  mode?: "form"; onSubmit: (decision: ConfidenceRatingDecision) => void | Promise<void>;
  onError?: (error: unknown) => void; submitting?: boolean; showValidation?: never;
}
export interface ConfidenceRatingEmbeddedProps extends ConfidenceRatingBaseProps {
  mode: "embedded"; showValidation?: boolean; onSubmit?: never; onError?: never; submitting?: never;
}
export type ConfidenceRatingProps = ConfidenceRatingFormProps | ConfidenceRatingEmbeddedProps;
export function ConfidenceRating(props: ConfidenceRatingProps): React.JSX.Element;
```

Rendering (exact copy):
- A `<fieldset>` with a `<legend>` holding `label`, plus " (required)" when `required`. One native radio per level, all with the same `name` from `useId`, each label showing the level label and its description.
- Segments sit in a row that wraps, and become a single column below `@xs`. The chosen segment has a 2px border and a check glyph, as well as a background.
- When `required` is false and a level is chosen, there's a "Clear" button after the radios. It sets `level` to `null`, keeps `reason`, and moves focus to the first radio.
- Reason: a `<textarea>` labelled "Why?" or "Why? (required)", hidden when the rule is "off". When it becomes required, a polite live region says "A reason is needed for this level."
- Validation messages: "Pick a level." and "Add a reason." under the fieldset and the textarea, with `aria-invalid` and `aria-describedby`. They show after the first submit (form) or while `showValidation` is set (embedded).
- Invalid config: an alert with each issue's text, and no radios.
- Form mode: `<form noValidate>`, a "Save" button ("Saving…" while pending), and one submit at a time. A rejection keeps the value, shows "Couldn't save. Your rating is still here." in an alert, then calls `onError`.

- [ ] **Step 1: Write the failing behavior tests.** Cover:
  - The radios are a group named by the legend, and arrow keys move between them (native behavior, checked with `user.keyboard("{ArrowRight}")`).
  - The reason is labelled "Why? (required)" only at or below the threshold.
  - Clear sets the level to `null` and keeps the reason.
  - Validation timing in both modes.
  - The double-submit guard.
  - Ctrl+Enter submits.
  - A rejected save keeps the value.
  - Embedded mode has no form element.
  - axe passes in each state.
- [ ] **Step 2: Write the type contract.** Use `@ts-expect-error` for the mode-only props in the wrong mode, `value={{ level: null }}` (no `reason`), and `reason={{ requiredAtOrBelow: 3 }}`.
- [ ] **Step 3: Run both and see them fail.**
- [ ] **Step 4: Implement `ConfidenceRating`.**
- [ ] **Step 5: Run the tests and `pnpm check`.** Expect PASS.
- [ ] **Step 6: Commit.** `feat(confidence-rating): add Confidence Rating with native radios, reason rules and both modes`

### Task 10: Confidence Rating registry item, fixtures, harness and Playwright spec

**Files:** the registry, fixture, harness and spec rows of the WP-12 file structure.

**Interfaces:**
- Produces:
  - `confidenceMetadata` and `confidenceQueueItems`: three synthetic responses, each with a two-criterion rubric.
  - Route `/examples/confidence-rating`:
    - `layout=alone` renders form mode with `reason={{ requiredAtOrBelow: "fair" }}`.
    - `layout=queue` renders a `ReviewQueue` whose `renderItem` shows an embedded `RubricScorer` and an embedded `ConfidenceRating`. Its `getCompletion` needs both to be complete, and its saves are shown in `data-testid="saved"`.
    - Also `width` and `theme`.

- [ ] **Step 1: Add the registry item and its test entries.** One `registry:component` with its two files.
- [ ] **Step 2: Write the smoke template, fixtures and harness.** Only the harness imports Review Queue and Rubric Scorer, which keeps the installed item standalone.
- [ ] **Step 3: Write the spec**

```ts
test("rates confidence with a required reason from the keyboard alone at 320px", async ({ page }) => {
  // layout=alone: Tab to the radios, ArrowRight to "Slightly confident", reason label says required,
  // type a reason, Ctrl+Enter; saved decision shows level slight, position 2, size 5.
});
test("completes a queue item only when the rubric and the confidence are both done", async ({ page }) => {
  // layout=queue: Save with only the rubric answered shows the queue's incomplete message; after rating, it saves and advances.
});
test("has no axe violations in light and dark themes", async ({ page }) => {});
```

- [ ] **Step 4: Run** the registry test, `pnpm registry:build`, the spec and `pnpm smoke`. Expect PASS.
- [ ] **Step 5: Commit.** `feat(confidence-rating): publish registry item with smoke template, fixtures, harness and spec`

### Task 11: Confidence Rating docs page

**Files:** the docs rows of the WP-12 file structure.

**Interfaces:**
- Produces: `ConfidenceRatingDemo` (the queue layout from Task 10), `ConfidenceUnratedState`, `ConfidenceReasonRequiredState`, `ConfidenceOptionalClearedState`, `ConfidenceInvalidScaleState`, `ConfidenceThreeLevelState`, `ConfidenceNarrowState`, and a `"confidence-rating"` entry in `componentDocs`.

- [ ] **Step 1: Write the failing state tests**, each asserting its promise in its own container, plus axe.
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Write the demo and the states.**
- [ ] **Step 4: Add the docs entry.**
  - Usage notes: it rates the reviewer's own confidence, not the model's; the decision is ordinal, so don't average positions across scales of different sizes; composing it in a Review Queue item with `getCompletion` combining both helpers.
  - Keyboard: Tab into the group, the arrow keys, Space, Ctrl+Enter.
  - Motion: "This component doesn't animate."
  - What your app still has to do: keep one scale across a study so the ratings can be compared.
  - Known limitations: no numeric mapping, and the Workbench doesn't include it yet.
- [ ] **Step 5: Docs navigation and README.**
- [ ] **Step 6: Run `pnpm check`, the docs-page unit test and the docs-page e2e.** Commit `docs(confidence-rating): add docs page, demo, states and navigation entry`, push, and open the PR.
