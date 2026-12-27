# v0.7 Rubric Builder and Confidence Rating Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give Rubric Scorer's issues exact locations and reject empty labels (WP-11a). Then ship the Rubric Builder block (WP-11) and the Confidence Rating component (WP-12).

**Architecture:** WP-11a changes one published file, `rubric-scorer-scoring.ts`, additively except for the new `empty-label` rejection. Rubric Builder is a `registry:block` that installs its own two files plus Rubric Scorer's two files unchanged, the way the Human Review Workbench does. Its controlled value is a string-typed draft, and `getRubricBuilderDecision` turns that draft into a real `Rubric`. It also compares a revised rubric with the published one, using the scorer's own math to say which changes affect saved scores. Confidence Rating is a standard judgment component with form and embedded modes. WP-12 is independent of WP-11a and WP-11.

**Tech Stack:** React 19, strict TypeScript, Next.js 15 App Router, Tailwind CSS v4 with shadcn tokens, Vitest with Testing Library and jest-axe, Playwright with @axe-core/playwright, shadcn CLI 4.24, pnpm.

**Spec:** `docs/superpowers/specs/2026-12-12-backlog-wave-design.md`, sections 3 and 4, "Rubric Scorer changes (WP-11a)" and the owner decisions at the top, including the parts marked "(revised 2026-12-13)". AGENTS.md (after WP-8) wins any disagreement.

**Revised 2026-12-13.** This plan follows the owner's rulings on the first external review. The WP-11 tasks gained number syntax, overflow-safe weight shares, revision comparison and sample identity for test results. The WP-12 tasks gained the reason-rule timing and `scaleId`. Two tasks were split so that each stays one implementer's work: Task 2 is now 2a (draft model) and 2b (revision comparison), and Task 3 is now 3a (editor) and 3b (changes from the published rubric). Tasks 4 to 11 keep their numbers.

## Global Constraints

- Everything in the v0.6 plan's Global Constraints applies here too (`docs/superpowers/plans/2026-12-13-v06-score-delta-expected-actual.md`): file headers, no dependencies, `null` for missing, explicit rejection, visible words, `@container`, Playwright rules, smoke, generated registry JSON, synthetic fixtures, en-US number grouping in copy, docs navigation, no third-party content, copy.
- Shared judgment props are exactly `mode?: "form" | "embedded"`, `value`, `onValueChange`, `disabled`, `submitting` (form), `showValidation` (embedded), `onSubmit` (form), `onError` (form). Mode-only props are `never` in the other mode. Model the union on `RubricScorerFormProps` / `RubricScorerEmbeddedProps` in `registry/evalcn/ui/rubric-scorer.tsx`.
- Decision helpers return `null` when the value isn't complete, as `getRubricScorerDecision` does.
- `onError` is called after the component has settled its own submit state. If it throws, report with `globalThis.reportError` (falling back to `console.error`), as Rubric Scorer does.
- Form mode: Ctrl+Enter or Cmd+Enter submits from anywhere inside the form. No single-character shortcuts in either component.
- Blocks list the wrapped component's files at their existing paths in `registry.json`, unchanged. `tests/unit/registry-items.test.ts` already checks that every relative import resolves inside the item.
- The Human Review Workbench installs `rubric-scorer-scoring.ts`, so every WP-11a change runs the Workbench's unit tests and Playwright spec as well.
- Docs navigation (if PR #25 has merged): Rubric Builder goes in a new first group titled "Write the rubric". Confidence Rating goes in Judge, after Rubric Scorer.

**Lessons from the 2026-12-13 review of shipped components.** That review found these bugs in components that have already shipped. Their fixes are on separate PRs, and this plan's components must not repeat them.

- Records keyed by a consumer-supplied id are read through own keys only, with `Object.prototype.hasOwnProperty.call` or a `Map`, never a bare `obj[id]`. This covers Rubric Builder's issue mapping and duplicate-id checks (Task 2a), revision matching (Task 2b) and test answers (Task 5), and Confidence Rating's level lookup (Task 8). Tests use the ids "constructor", "toString", "__proto__" (built with `JSON.parse` wherever it is an object key) and "hasOwnProperty".
- No library API that a consumer on `lib` ES2021 can't typecheck, without a documented requirement: for example no `Object.hasOwn`, `Array.prototype.at`, `Array.prototype.findLast`, `toSorted`, `Object.groupBy` or `Intl.Segmenter`.
- A blank-text check treats any non-string as blank: `typeof v !== "string" || v.trim() === ""`. An untyped caller gets an explicit issue, never a TypeError. This covers WP-11a's new `empty-label` checks (Task 1), every draft field and `parseDraftNumber` (Task 2a), and Confidence Rating's level values, labels, `scaleId` and reason (Task 8).
- A `type="number"` input never gets `String(number)` as its value. Bind the number itself, or the typed string draft. Rubric Builder's number fields are text inputs bound to the draft string (Task 3a), and its tests type "1.05" and "-0.5" one character at a time.
- Ctrl/Cmd+Enter submit uses Pairwise's event guards plus the `!isDisabled` half of its `canSubmit` (`handleKeyDown` and `canSubmit` in `pairwise-compare.tsx`). It ignores `repeat`, `altKey`, `shiftKey`, `isComposing`, `keyCode === 229` and an event that is already `defaultPrevented`, and it calls nothing while `disabled`, `submitting` or a submit is pending. Unlike Pairwise's `canSubmit` (`!isDisabled && completion.complete`, and Rubric Scorer's equivalent), completeness isn't part of the guard, because the builder and the rating show their issues after a submit attempt. So Save stays enabled while incomplete, and an incomplete submit shows the issues and calls nothing. A held key submits once (Tasks 3a and 9).
- A submit error is hidden while `submitting` is true or the component's own submit is pending, and shows again once both clear. Pending wins, as in Pairwise Compare (Tasks 3a and 9).
- A live-region announcement is keyed (`{ text, key }`, rendered as `<p key={key}>` inside a stable live region, as Review Queue does), so an identical message repeated back to back is announced again. This covers Rubric Builder's move, removal and test announcements (Tasks 3a, 4 and 5) and Confidence Rating's reason notice (Task 9).
- Each repeated control's accessible name is distinct, for example "Remove criterion 2, Accuracy" rather than a bare "Remove". Rubric Builder's per-criterion, per-anchor and per-option controls follow Task 3a's naming rule.
- Completion and payload helpers agree for every input, including an untouched draft (`emptyRubricBuilderValue()`, `EMPTY_CONFIDENCE_VALUE`). Tasks 2a and 8 test that the payload is non-null exactly when completion is complete. A composition with no draft for an item falls back to the same empty value in its completion and in its save (Tasks 10 and 11).
- Every landmark across a docs page's example and its states has a unique role and name. PR #27's `docs-landmarks.test.tsx` checks this for every slug. Give each state's component, and any wrapped `RubricScorerResult` rubric, its own label (Tasks 7 and 11).

## Review Focus

1. A rubric whose two criteria both have blank ids. Expected: the scorer reports each issue with its own `criterionIndex`, and the builder marks each criterion's own id field, not just the first. Pinned in Tasks 1 and 2a.
2. A numeric field left as "-" or "" while other fields are valid. Expected: one `not-a-number` issue on that field only. There's no duplicate `non-finite-bound` issue for it, the decision is `null`, and Save is blocked with the summary. Pinned in Task 2a.
3. A test result that resolves after the draft changed, after the picked sample changed, or after the builder unmounted. Expected: the result says "Tested on: {label}", with "This result is for an earlier version of the rubric." or "This result is for {label}, not the sample now selected." as they apply, and after unmount no state update and no console error. Pinned in Task 5.
4. `rubricToBuilderValue` on an incoming rubric with duplicate criterion ids or a duplicate option value. Expected: those ids and values come in editable (not locked), so the person can fix them, while valid existing ones stay locked. The lock is set at load time, so a new criterion that copies a locked id gets the duplicate issue and the locked one stays locked. Pinned in Task 2a.
5. Confidence Rating with `reason: { requiredAtOrBelow: "fair" }` when the level changes from "fair" to "very" after a reason was typed. Expected: the reason is kept in the value, it's no longer required, completion becomes complete, and the decision includes it. Pinned in Task 8.
6. A published rubric with Accuracy on 1-5, against a draft with 1-10, against one whose only change is the step, and against one that adds a categorical option. Expected: the first is a breaking `criterion-score` change, "Accuracy's range changed from 1-5 to 1-10.". The other two are `presentation` changes, because the scorer neither rejects off-step values nor normalizes an option against the others. Pinned in Task 2b.
7. Number fields holding "0x10", "1,000", "1e999" and " 4 ". Expected: the first three are `not-a-number` with "Enter a decimal number, such as 4, -1 or 0.5.", and the last parses to 4 while the field still shows " 4 ". Pinned in Task 2a.
8. Confidence Rating with `required: false`, `reason: "required"` and the value `{ level: null, reason: "" }`. Expected: complete, with the decision `{ level: null }`. Pinned in Task 8.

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

`empty-label` (message copy: "{Criterion|Anchor|Option} {n} of "{criterion label or id}" has no label." / "The {yes|no} label of "{criterion}" is empty.") applies to a blank (not a string, or `trim() === ""`) criterion label (`label`), anchor label (`anchor-label` + `index`), option label (`option-label` + `index`), and `labels.true` / `labels.false` when `labels` is given (`true-label` / `false-label`). A rubric's own `label` is still optional.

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
it("treats a non-string label as empty instead of throwing", () => {
  // a criterion label of undefined, null or 5 (cast through unknown) gives one empty-label issue, field label.
});
it("still accepts a rubric with no label of its own", () => {});
it("emits the same number of issues per existing code as before", () => {
  // run the existing invalid-rubric fixtures from this file and compare codes with a snapshot taken before the change
});
```

- [ ] **Step 2: Run them and see them fail.** `pnpm vitest run tests/unit/rubric-scorer-scoring.test.ts`
- [ ] **Step 3: Implement.** Extend the internal `report` callback to `report(code, message, location?: { field?: RubricIssueField; index?: number })`, and add `criterionIndex` in `validateRubric`'s criterion loop. Add the label checks to each kind's validator. They use a blank check that treats any non-string as blank. The Rubric Scorer review fix makes `isBlank` do that, and if it hasn't merged yet, these checks guard the type themselves.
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
| `registry/evalcn/ui/rubric-builder-state.ts` (create) | Draft types, keys, number parsing, conversion, completion, decision, issue mapping, weight shares, id slug, locking, revision comparison. No React. |
| `registry/evalcn/ui/rubric-builder.tsx` (create) | `RubricBuilder`. Re-exports the state module. Imports `validateRubric`, `scoreRubric` and types from `./rubric-scorer-scoring`, and `RubricScorerResult` from `./rubric-scorer`. |
| `tests/unit/rubric-builder-state.test.ts`, `tests/unit/rubric-builder-revisions.test.ts`, `tests/unit/rubric-builder.test.tsx`, `tests/unit/rubric-builder.types.test.tsx` (create) | Tests. |
| `fixtures/rubric-builder.ts` (create) | A synthetic existing rubric (one of each kind, one locked categorical option), test samples, and a deterministic fake `onTest`. |
| `app/examples/rubric-builder-example.tsx`, `tests/e2e/rubric-builder.spec.ts` (create), `app/examples/[slug]/page.tsx` (modify) | Harness and spec. |
| `components/demos/rubric-builder-demo.tsx`, `components/demos/states/rubric-builder-states.tsx` (create) | Docs. |
| `registry.json`, `scripts/smoke/rubric-builder.tsx`, `tests/unit/registry-items.test.ts`, `app/docs/content.tsx`, docs nav, `README.md`, `tests/unit/docs-states.test.tsx` | As usual. The item lists four files, and `meta.since` is "0.7.0". |

### Task 2a: Rubric Builder draft model

**Files:**
- Create: `registry/evalcn/ui/rubric-builder-state.ts`
- Test: `tests/unit/rubric-builder-state.test.ts`

**Interfaces:**
- Consumes: `Rubric`, `RubricCriterion`, `RubricIssue`, `RubricIssueCode`, `RubricIssueField` and `validateRubric` from `./rubric-scorer-scoring`.
- Produces:

```ts
export type DraftOrigin = "existing" | "new";
export interface AnchorDraft { key: string; value: string; label: string; description: string }
export interface OptionDraft {
  key: string; origin: DraftOrigin; value: string; label: string; description: string; score: string;
  /** Set by rubricToBuilderValue when the value was non-blank and unique at load time. Edits never change it. */
  valueLocked: boolean;
}
interface CriterionDraftBase {
  key: string; origin: DraftOrigin; id: string; label: string; description: string;
  weight: string; required: boolean; allowNotApplicable: boolean;
  /** Set by rubricToBuilderValue when the id was non-blank and unique at load time. Edits never change it. */
  idLocked: boolean;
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
/** The number a draft field holds, or null when it doesn't match the decimal syntax or isn't finite. */
export function parseDraftNumber(text: string): number | null;
export function getRubricBuilderCompletion(value: RubricBuilderValue): RubricBuilderCompletion;
export function getRubricBuilderDecision(value: RubricBuilderValue): Rubric | null;
/** Per criterion key, the weight's share of the total over the numeric criteria and the scored boolean or
 *  categorical ones, whatever their weight, or null when the criterion isn't counted, its weight doesn't parse,
 *  or the total is 0. */
export function getWeightShares(value: RubricBuilderValue): ReadonlyMap<string, number | null>;
/** The criterion's idLocked flag. */
export function isIdLocked(value: RubricBuilderValue, criterionKey: string): boolean;
/** The option's valueLocked flag. */
export function isOptionValueLocked(criterion: CriterionDraft, optionKey: string): boolean;
export function slugFromLabel(label: string): string;
```

Rules the tests pin:
- Defaults for `newCriterionDraft`:
  - Common: `weight: "1"`, `required: true`, `allowNotApplicable: false`, `origin: "new"`, `idLocked: false`, and empty `id`, `label` and `description`. New options have `valueLocked: false`.
  - Numeric: `min: "1"`, `max: "5"`, `step: ""`, `direction: "higher-is-better"`, no anchors.
  - Boolean: empty labels and descriptions, `scored: false`, `trueScore: "1"`, `falseScore: "0"`.
  - Categorical: two blank new options, `scored: false`.
- Number syntax (`parseDraftNumber`). The syntax is defined here, not inherited from `Number()`.
  - Trim surrounding whitespace, then accept only `/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/`. Parse the trimmed text with `Number`, and the result must be finite.
  - Accepted: "4", "-1", "+2", "0.5", ".5", "5.", "1e3", and " 4 " (as 4).
  - Rejected (`null`): "0x10", "0b1", "0o7", "Infinity", "-Infinity", "NaN", "", " ", "-", ".", "1e", "1,000", "1_000", "1e999".
  - The draft field keeps exactly what was typed. Only the parse ignores surrounding whitespace.
  - A non-string, from an untyped caller, is `null` too. It never throws.
- Parsing the draft. A required number (`min`, `max`, `weight`, an anchor's value, or a score when `scored`) that `parseDraftNumber` rejects fails as `not-a-number` on that field, with the message "Enter a decimal number, such as 4, -1 or 0.5." A blank `step` means no step, and a non-blank `step` that doesn't parse is `not-a-number` too. A failed field is passed to `validateRubric` as `NaN`, and any `validateRubric` issue on a field that already has a `not-a-number` issue is dropped.
- Conversion:
  - Empty `description` is omitted. `step` is omitted when blank.
  - A boolean with both labels blank omits `labels`. Otherwise `labels` is passed with both strings as typed, so a single blank label reaches `validateRubric`'s `empty-label`.
  - Descriptions are optional per side. A blank one is omitted (`{ true: "…" }`), and `descriptions` is omitted when both are blank.
  - `scores` is passed only when `scored`. A categorical criterion that is `scored` puts `score` on every option, and one that isn't puts it on none.
  - The rubric's `label` is omitted when blank.
  - Rubric-level "rubric-id" maps from `empty-rubric-id`.
- Mapping: `criterionIndex` gives the criterion key by position, and `index` gives the anchor or option key by position. `field` carries over.
- Ids are counted in a `Map`, never in a plain object keyed by id, for duplicate marking and for the load-time locks. So "constructor", "toString", "__proto__" and "hasOwnProperty" are ordinary ids.
- A duplicate id goes on every criterion that carries it, except a locked one. So when a new criterion copies a locked id, only the new criterion gets `duplicate-criterion-id`. Option values work the same way within a criterion.
- A draft field that isn't a string, from an untyped caller, is blank, and never a TypeError. A number field gets `not-a-number`. A blank optional text field is omitted, and a blank required one reaches `validateRubric`, whose blank checks report it.
- `rubricToBuilderValue`:
  - Every criterion and option is `origin: "existing"`, and every number becomes `String(n)`.
  - `idLocked` is true for a criterion whose id is non-blank and unique in the incoming rubric. `valueLocked` is true for an option whose value is non-blank and unique within its criterion.
  - Boolean `scored` is `scores !== undefined`. Categorical `scored` is whether every option has a `score`.
  - The round trip `getRubricBuilderDecision(rubricToBuilderValue(r))` deep-equals `r` for every valid rubric in `fixtures/rubrics.ts`, apart from optional fields that were `undefined`. `String(n)` always matches the decimal syntax for a finite `n`, including exponent forms such as "1e+21".
- Locking is decided at load time, by origin and validity, and never recomputed from the current draft. `isIdLocked` and `isOptionValueLocked` return the stored flags. So typing a new criterion's id to match a locked one can't unlock it, which is owner decision 3.
- `slugFromLabel`: lowercase it, replace each run of characters outside `[a-z0-9]` with "-", trim leading and trailing "-", and cut it to 64 characters. So "Factual accuracy (strict)" becomes "factual-accuracy-strict", and "" stays "".
- `getWeightShares` counts only criteria that are numeric, or boolean or categorical with `scored`. This set isn't Task 2b's "can join the aggregate", which also needs a weight above 0. Every other criterion's share is `null`, and the zero-total note in Task 3a uses the same set. Weight doesn't decide membership, so a counted weight of 0 has a share of 0.
- `getWeightShares` is overflow-safe. Among the counted criteria, a valid weight is one that `parseDraftNumber` accepts and that is at least 0. Divide every valid weight by the largest valid weight before summing, the same way `scoreRubric` does. Each valid weight's share is its scaled weight over the scaled sum. When there is no valid weight, or the largest is 0, every share is `null`. An invalid weight's share is `null`.

- [ ] **Step 1: Write the failing tests**, one `it` per rule above, with the exact values given. Add:

```ts
it("reports a blank min once, as not-a-number, and no non-finite-bound", () => {
  const value = withCriterion(numericDraft({ min: "" }));
  const issues = invalid(getRubricBuilderCompletion(value));
  expect(issues.filter((i) => i.criterionKey === value.criteria[0].key).map((i) => [i.code, i.field, i.message]))
    .toEqual([["not-a-number", "min", "Enter a decimal number, such as 4, -1 or 0.5."]]);
  expect(getRubricBuilderDecision(value)).toBeNull();
});
it("accepts only decimal numbers", () => {
  for (const [text, n] of [["4", 4], ["-1", -1], ["+2", 2], ["0.5", 0.5], [".5", 0.5], ["5.", 5], ["1e3", 1000], [" 4 ", 4]] as const) {
    expect(parseDraftNumber(text)).toBe(n);
  }
  for (const text of ["0x10", "0b1", "0o7", "Infinity", "-Infinity", "NaN", "", " ", "-", ".", "1e", "1,000", "1_000", "1e999"]) {
    expect(parseDraftNumber(text)).toBeNull();
  }
});
it("reports a hex weight as not-a-number and keeps the typed text", () => {
  const value = withCriterion(numericDraft({ weight: "0x10" }));
  expect(invalid(getRubricBuilderCompletion(value)).map((i) => [i.code, i.field])).toEqual([["not-a-number", "weight"]]);
  expect(value.criteria[0].weight).toBe("0x10");
});
it("computes weight shares without overflow", () => {
  const max = String(Number.MAX_VALUE);
  expect([...getWeightShares(withWeights([max, max])).values()]).toEqual([0.5, 0.5]);
  expect([...getWeightShares(withWeights([max, "0"])).values()]).toEqual([1, 0]);
  expect([...getWeightShares(withWeights(["1", "1", "2"])).values()]).toEqual([0.25, 0.25, 0.5]);
  expect([...getWeightShares(withWeights(["0", "0"])).values()]).toEqual([null, null]);
  expect([...getWeightShares(withWeights(["2", "-1"])).values()]).toEqual([1, null]);
});
it("leaves an unscored boolean criterion out of the shares", () => {
  // numeric weight "2" plus an unscored boolean weight "3":
  expect([...getWeightShares(withCriteria([numericDraft({ weight: "2" }), booleanDraft({ weight: "3" })])).values()])
    .toEqual([1, null]);
});
it("marks both criteria when two share an id", () => {});
it("leaves duplicate incoming ids unlocked and unique ones locked", () => {});
it("keeps an existing id locked when a new criterion copies it", () => {
  // rubricToBuilderValue of a rubric with "accuracy", then add newCriterionDraft("numeric") with id "accuracy":
  // the existing criterion is still locked and has no issue; only the new one gets duplicate-criterion-id on id.
});
it("round-trips every valid fixture rubric", () => {});
it("treats ids that name Object.prototype members as ordinary ids", () => {
  // rubricToBuilderValue of a valid rubric whose criteria have the ids "constructor", "toString",
  // "__proto__" and "hasOwnProperty": each id is locked, completion is complete, and the decision keeps all four.
  // Two existing criteria both with id "constructor": both get duplicate-criterion-id, and neither is locked.
});
it("treats a non-string draft field as blank instead of throwing", () => {
  for (const text of [undefined, null, 5]) expect(parseDraftNumber(text as unknown as string)).toBeNull();
  // a numeric draft with weight undefined (cast): one not-a-number issue on weight, no TypeError.
  // a draft with label null (cast): one empty-label issue on label.
});
it("returns a decision exactly when the draft is complete", () => {
  // for emptyRubricBuilderValue(), a value with one untouched newCriterionDraft of each kind,
  // rubricToBuilderValue of each valid fixture rubric, and every invalid draft built in this file:
  // (getRubricBuilderDecision(v) !== null) === (getRubricBuilderCompletion(v).status === "complete").
});
```

  `withCriterion`, `withCriteria`, `numericDraft`, `booleanDraft` and `withWeights` are local helpers that build drafts from `newCriterionDraft`. `invalid(...)` returns an `invalid` completion's issues.
- [ ] **Step 2: Run them and see them fail.** `pnpm vitest run tests/unit/rubric-builder-state.test.ts`
- [ ] **Step 3: Implement the module.** `createDraftKey` uses `globalThis.crypto?.randomUUID?.()` and falls back to a module counter (`"draft-" + n`). Keys never reach the decision.
- [ ] **Step 4: Run the tests.** Expect PASS.
- [ ] **Step 5: Commit.** `feat(rubric-builder): add draft model, number syntax, conversion, validation mapping and locking`

### Task 2b: Rubric revision comparison

**Files:**
- Modify: `registry/evalcn/ui/rubric-builder-state.ts`
- Test: `tests/unit/rubric-builder-revisions.test.ts`

**Interfaces:**
- Consumes: `Rubric`, `RubricCriterion`, `RubricIssue`, `validateRubric` and `DEFAULT_WEIGHT` from `./rubric-scorer-scoring`.
- Produces:

```ts
export type RubricRevisionScope = "criterion-score" | "aggregate" | "presentation";
export type RubricRevisionChangeCode =
  // scope "criterion-score"
  | "criterion-removed" | "kind-changed" | "range-changed" | "direction-changed"
  | "mapping-added" | "mapping-removed" | "score-changed" | "option-removed" | "not-applicable-removed"
  // scope "aggregate"
  | "weight-changed" | "scored-criterion-added"
  // scope "presentation"
  | "criterion-added" | "option-added" | "not-applicable-added" | "required-changed" | "step-changed"
  | "anchors-changed" | "wording-changed" | "criteria-reordered" | "options-reordered"
  | "rubric-label-changed" | "rubric-id-changed";
export interface RubricRevisionChange {
  code: RubricRevisionChangeCode;
  /** Absent for rubric-level changes and for criteria-reordered. */
  criterionId?: string;
  /** The categorical option's value, or "true" / "false" for a boolean criterion's side. */
  optionValue?: string;
  scope: RubricRevisionScope;
  message: string;
}
export type RubricRevisionComparison =
  | { status: "invalid"; side: "previous" | "next"; issues: readonly RubricIssue[] }
  | { status: "compared"; comparable: boolean;
      breakingChanges: readonly RubricRevisionChange[];     // scope criterion-score or aggregate
      nonBreakingChanges: readonly RubricRevisionChange[] }; // scope presentation
export function compareRubricRevisions(previous: Rubric, next: Rubric): RubricRevisionComparison;
```

Why each change is classified the way it is (from the spec, which cites `rubric-scorer-scoring.ts`): a change is breaking when an answer valid under `previous` becomes invalid or normalizes to a different `s`, or when the weighted, eligible criteria or their weights change. Two classifications depend on the scorer's code, and the code decides them:
- `normalizeScoredAnswer` never checks `step` (the type says "UI only, never validates an answer"), so a step change is `presentation`.
- A categorical answer normalizes to its own option's `score` (`option.score ?? null`), independent of the other options, so an added option is `presentation`.

Rules:
- Validate `previous`, then `next`, with `validateRubric`. If `previous` is invalid, return `{ status: "invalid", side: "previous", issues }`, whether or not `next` is too. Otherwise, if `next` is invalid, return side `"next"`.
- Match criteria by `id` and options by `value`, each through a `Map`. A changed id or value is a removal plus an addition.
- Compare effective values: weight `?? DEFAULT_WEIGHT` (1), `required ?? true`, `allowNotApplicable ?? false`, `step ?? 1`, boolean labels `?? "Yes"` / `?? "No"`. So `weight: undefined` against `weight: 1` is no change.
- A criterion "can join the aggregate" when its effective weight is above 0 and it is numeric, or boolean with `scores`, or categorical with scores on its options.
- When a criterion's kind changes, report `kind-changed` and the common-field changes (weight, `required`, `allowNotApplicable`, wording), and skip the kind-specific checks.
- Order: `rubric-id-changed`, `rubric-label-changed`, then each criterion of `previous` in its order (`criterion-removed`, or its changes with the codes in the table's order, and within an option-level code, such as `score-changed` or `option-removed`, the options in `previous`'s order and then the added ones in `next`'s order), then each criterion only in `next`, in `next`'s order, then `criteria-reordered`. Split the list by scope into the two arrays, keeping that order.
- `comparable` is `breakingChanges.length === 0`.
- Criteria order and option order count as changed when the ids (or values) present in both, taken in `previous`'s order, aren't in the same order in `next`.

The changes (exact message copy; `{label}` is the criterion's label in `next`, or in `previous` when it was removed; `{option}` is the option's label, or the boolean side's effective label; numbers are `String(n)`):

| Code | Scope | When | Message |
| --- | --- | --- | --- |
| `criterion-removed` | criterion-score | an id in `previous` isn't in `next` | "{label} was removed." |
| `kind-changed` | criterion-score | same id, different `kind` | "{label}'s type changed from {Number scale\|Yes / No\|Choice} to {Number scale\|Yes / No\|Choice}." |
| `range-changed` | criterion-score | numeric `min` or `max` differs | "{label}'s range changed from {min}-{max} to {min}-{max}." When either bound of either range is negative: "{label}'s range changed from {min} to {max}, and is now {min} to {max}." |
| `direction-changed` | criterion-score | numeric `direction` differs | "{label}'s direction changed: {higher\|lower} is now better." |
| `mapping-added` | criterion-score | boolean gains `scores`, or categorical options gain scores | "{label} now counts toward the score." |
| `mapping-removed` | criterion-score | the reverse | "{label} no longer counts toward the score." |
| `score-changed` | criterion-score | both mapped, and `scores.true`, `scores.false` or a common option's `score` differs; one change per side or option | "{label}'s score for {option} changed from {s} to {s}." |
| `option-removed` | criterion-score | an option value in `previous` isn't in `next` | "{label}'s option {option} was removed." |
| `not-applicable-removed` | criterion-score | `allowNotApplicable` true to false | "{label} no longer allows not applicable." |
| `weight-changed` | aggregate | effective weight differs | "{label}'s weight changed from {w} to {w}." |
| `scored-criterion-added` | aggregate | an id only in `next` that can join the aggregate | "{label} was added, and it counts toward the score." |
| `criterion-added` | presentation | an id only in `next` that can't | "{label} was added. It doesn't count toward the score." |
| `option-added` | presentation | an option value only in `next` | "{label} has a new option, {option}." |
| `not-applicable-added` | presentation | `allowNotApplicable` false to true | "{label} now allows not applicable." |
| `required-changed` | presentation | effective `required` differs | "{label} is now {required\|optional}." |
| `step-changed` | presentation | effective `step` differs | "{label}'s step changed from {step} to {step}." |
| `anchors-changed` | presentation | the anchors' values, labels or descriptions, in order, differ | "{label}'s anchors changed." |
| `wording-changed` | presentation | the criterion's label or description, or its Yes / No labels or descriptions, differ; or, with `optionValue`, a common option's label or description differs | "{label}'s wording changed." / "The wording of {label}'s option {option} changed." |
| `options-reordered` | presentation | common options are in a different order | "{label}'s options are in a new order." |
| `criteria-reordered` | presentation | common criteria are in a different order | "The criteria are in a new order." |
| `rubric-label-changed` | presentation | the rubric's `label` differs | "The rubric's name changed." |
| `rubric-id-changed` | presentation | the rubric's `id` differs, for information only | "The rubric id changed from {id} to {id}." |

A weight change counts as breaking even on a criterion that can't join the aggregate, and even when every weight was scaled by the same factor. That over-reports on the safe side. Task 7's docs say so.

- [ ] **Step 1: Write the failing tests**

```ts
const accuracy = { id: "accuracy", label: "Accuracy", kind: "numeric", min: 1, max: 5, direction: "higher-is-better" } as const;
const tone = {
  id: "tone", label: "Tone", kind: "categorical",
  options: [
    { value: "warm", label: "Warm", score: 1 },
    { value: "flat", label: "Flat", score: 0 },
    { value: "neutral", label: "Neutral", score: 0.5 },
  ],
} as const;
const previous: Rubric = { id: "helpfulness-v1", criteria: [accuracy, tone] };
const revise = (criteria: Rubric["criteria"]): Rubric => ({ ...previous, criteria });

it("calls a widened range a breaking criterion-score change", () => {
  expect(compareRubricRevisions(previous, revise([{ ...accuracy, max: 10 }, tone]))).toEqual({
    status: "compared", comparable: false,
    breakingChanges: [{ code: "range-changed", criterionId: "accuracy", scope: "criterion-score",
      message: "Accuracy's range changed from 1-5 to 1-10." }],
    nonBreakingChanges: [],
  });
});
it("writes a range with a negative bound with words, not a hyphen", () => {
  expect(breaking(compareRubricRevisions(previous, revise([{ ...accuracy, min: -5, max: 5 }, tone]))))
    .toEqual([{ code: "range-changed", criterionId: "accuracy", scope: "criterion-score",
      message: "Accuracy's range changed from 1 to 5, and is now -5 to 5." }]);
});
it("calls a direction flip breaking", () => {
  expect(breaking(compareRubricRevisions(previous, revise([{ ...accuracy, direction: "lower-is-better" }, tone]))))
    .toEqual([{ code: "direction-changed", criterionId: "accuracy", scope: "criterion-score",
      message: "Accuracy's direction changed: lower is now better." }]);
});
it("scopes a weight change to the aggregate, with the default weight applied", () => {
  expect(breaking(compareRubricRevisions(previous, revise([{ ...accuracy, weight: 2 }, tone]))))
    .toEqual([{ code: "weight-changed", criterionId: "accuracy", scope: "aggregate",
      message: "Accuracy's weight changed from 1 to 2." }]);
  expect(compareRubricRevisions(previous, revise([{ ...accuracy, weight: 1 }, tone])))
    .toEqual({ status: "compared", comparable: true, breakingChanges: [], nonBreakingChanges: [] });
});
it("keeps a label-only change comparable", () => {
  expect(compareRubricRevisions(previous, revise([{ ...accuracy, label: "Factual accuracy" }, tone]))).toEqual({
    status: "compared", comparable: true, breakingChanges: [],
    nonBreakingChanges: [{ code: "wording-changed", criterionId: "accuracy", scope: "presentation",
      message: "Factual accuracy's wording changed." }],
  });
});
it("reports the invalid side, previous first", () => {
  const blank: Rubric = { ...previous, id: "" };
  expect(compareRubricRevisions(blank, previous)).toMatchObject({ status: "invalid", side: "previous" });
  expect(compareRubricRevisions(blank, blank)).toMatchObject({ status: "invalid", side: "previous" });
  expect(compareRubricRevisions(previous, blank)).toEqual({
    status: "invalid", side: "next", issues: invalidIssues(validateRubric(blank)),
  });
});
it("doesn't break on a step change, because the scorer never checks the step", () => {
  const r = compareRubricRevisions(previous, revise([{ ...accuracy, step: 0.5 }, tone]));
  expect(r).toMatchObject({ comparable: true });
  expect(nonBreaking(r)).toEqual([{ code: "step-changed", criterionId: "accuracy", scope: "presentation",
    message: "Accuracy's step changed from 1 to 0.5." }]);
});
it("doesn't break on an added option, because each option's score stands alone", () => {
  const withCurt = { ...tone, options: [...tone.options, { value: "curt", label: "Curt", score: 0.25 }] };
  expect(nonBreaking(compareRubricRevisions(previous, revise([accuracy, withCurt]))))
    .toEqual([{ code: "option-added", criterionId: "tone", optionValue: "curt", scope: "presentation",
      message: "Tone has a new option, Curt." }]);
});
it("breaks on a removed option, a changed option score and a disallowed not-applicable", () => {
  // tone without "flat" (warm and neutral remain, so the rubric stays valid) → option-removed
  // "Tone's option Flat was removed.", criterion-score.
  // flat score 0 → 0.25 → score-changed, optionValue "flat", "Tone's score for Flat changed from 0 to 0.25."
  // accuracy allowNotApplicable true in previous, false in next → not-applicable-removed; the reverse is
  // not-applicable-added, presentation.
});
it("classifies added criteria by whether they can join the aggregate", () => {
  // a numeric criterion with default weight → scored-criterion-added, aggregate.
  // a boolean without scores, or any criterion with weight 0 → criterion-added, presentation.
});
it("treats required and order changes as presentation", () => {
  // accuracy required false → required-changed "Accuracy is now optional."; [tone, accuracy] → criteria-reordered.
});
it("matches ids and option values that name Object.prototype members as ordinary ids", () => {
  // criteria with ids "constructor", "toString", "__proto__" and "hasOwnProperty", and a categorical option
  // with value "toString": compared with itself, comparable with no changes.
  // next without "toString": one criterion-removed for it. previous without "constructor", a numeric criterion
  // with the default weight: one scored-criterion-added.
});
```

  `breaking(...)` and `nonBreaking(...)` are local helpers that return a `compared` result's two lists. `invalidIssues(...)` returns an invalid validation's issues, like the helper in Task 1's tests.
- [ ] **Step 2: Run them and see them fail.** `pnpm vitest run tests/unit/rubric-builder-revisions.test.ts`
- [ ] **Step 3: Implement `compareRubricRevisions`.** It is pure and reads only the two rubrics. It never imports from `rubric-builder.tsx`.
- [ ] **Step 4: Run the tests.** Expect PASS.
- [ ] **Step 5: Commit.** `feat(rubric-builder): compare rubric revisions by the scorer's own math`

### Task 3a: Rubric Builder editor (fields, add, move, validation, submit)

**Files:**
- Create: `registry/evalcn/ui/rubric-builder.tsx`
- Test: `tests/unit/rubric-builder.test.tsx`, `tests/unit/rubric-builder.types.test.tsx`

**Interfaces:**
- Consumes: Tasks 2a and 2b.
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
  /** The version saved scores were made against. Task 3b shows the changes from it. */
  publishedRubric?: Rubric;
  disabled?: boolean;
  className?: string;
}
type RubricBuilderTestProps =
  | { onTest: (rubric: Rubric, sample: RubricTestSample) => Promise<RubricTestResult>; testSamples: readonly RubricTestSample[] }
  | { onTest?: never; testSamples?: never };
export type RubricBuilderFormProps = RubricBuilderBaseProps & RubricBuilderTestProps & {
  mode?: "form";
  /** revision is compareRubricRevisions(publishedRubric, rubric), or null without a publishedRubric. */
  onSubmit: (rubric: Rubric, revision: RubricRevisionComparison | null) => void | Promise<void>;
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
- Number fields are `<input type="text">` with no `inputMode`, so the browser never rewrites what was typed, and Task 2a's syntax decides what parses. A decimal keypad can lack "-" and "e", and in some locales offers "," but no ".", so it couldn't type every number the syntax accepts. The default text keyboard can.
- The weight line under Weight reads "{p}% of the total" from `getWeightShares`, with one decimal and trailing ".0" dropped. A Yes / No or Choice criterion that isn't scored reads "Doesn't count toward the score" instead. Any other null share reads "No share yet". When every counted criterion's weight parses and their total is 0, or no criterion counts, a note at the top reads "No criterion has weight, so the score will be empty."
- Per criterion: the buttons "Move up", "Move down" (disabled at the ends) and "Remove criterion". Anchors and options get the same buttons, named for them. Below the last criterion: "Add criterion", a `<select>` for the type plus a button. Focus goes to the new criterion's Label field.
- Every repeated control has a distinct accessible name. It keeps its visible text and adds a visually hidden suffix that names the item by position:
  - Criterion buttons: "Move up criterion 2, Accuracy", "Move down criterion 2, Accuracy" and "Remove criterion 2, Accuracy", with "Untitled" for a blank label.
  - Anchor and option buttons: "Move up option 1 of criterion 2", "Remove anchor 3 of criterion 2", and so on.
  - Fields, checkboxes, radios and selects: ", criterion {n}" after the visible label ("Weight, criterion 2"), or ", {anchor|option} {m} of criterion {n}" ("Score, option 1 of criterion 2").
  - Tests find fields by these full names, or `within` the criterion's fieldset.
- After a move, focus stays on the same button of the moved criterion. If that button is now disabled because the criterion is at an end, focus goes to the other move button. A polite live region says "Moved {label or "Untitled"} to position {n} of {total}."
- The live region stays mounted, and its message is `{ text, key }`, rendered as `<p key={key}>`, as Review Queue does. So the same message twice in a row is announced twice. Tasks 4 and 5 use the same region.
- Validation shows after the first submit attempt (form) or while `showValidation` is set (embedded). Each issue goes on its field: `aria-invalid="true"` and `aria-describedby` pointing at the message under the field. A summary `role="alert"` at the top reads "{n} problems to fix before saving" and lists rubric-level issues, plus one link-style button per criterion with issues, which focuses that criterion's first invalid field.
- Form submit: "Save rubric", or "Saving…" while pending or while `submitting`. It calls `onSubmit(rubric, publishedRubric === undefined ? null : compareRubricRevisions(publishedRubric, rubric))`. A second submit while pending does nothing. A rejected `onSubmit` keeps the draft and shows "Couldn't save the rubric. Your changes are still here." in an alert, then calls `onError`. Pending wins: the alert is hidden while `submitting` is true or a submit is pending, and shows again once both clear.
- Ctrl+Enter or Cmd+Enter calls `requestSubmit()` on the form, with Pairwise Compare's guards: nothing happens on `repeat`, with `altKey` or `shiftKey`, during composition (`isComposing` or `keyCode === 229`), or when the event is already `defaultPrevented`.
- `disabled` disables every control. Nothing is removed from the DOM.
- While `disabled`, `submitting` or a submit is pending, the controls and Save are disabled, and neither Ctrl+Enter nor the submit handler calls `onSubmit`. This is the `!isDisabled` half of Pairwise Compare's `canSubmit`. Unlike Pairwise's `canSubmit`, completeness isn't part of this guard, because the builder shows its issues after a submit attempt. So Save stays enabled while the draft is incomplete, and an incomplete submit shows the issues and calls nothing.

Removal and kind change in this task go straight through. Task 4 puts them behind confirmation. The "Changes from the published rubric" section is Task 3b's.

**Props table** (for Task 7's docs): `value`, `onValueChange`, `label`, `publishedRubric`, `mode`, `onSubmit` (with its `revision` argument), `onError`, `submitting`, `showValidation`, `onTest` (receives the whole sample), `testSamples`, `disabled`, `className`.

- [ ] **Step 1: Write the failing behavior tests**

```tsx
it("edits a criterion through native controls and reports each change", async () => {
  // type into Label → onValueChange with that criterion's label updated, others untouched (same references).
});
it("fills a blank id from the label on blur, and never overwrites a typed id", async () => {});
it("shows a locked id as read-only with the reason", () => {});
it("shows each weight's share of the total", () => {
  // weights 2, 3 → "40% of the total", "60% of the total"
  // a numeric weight 2 plus an unscored Yes / No weight 3 → "100% of the total" and "Doesn't count toward the score"
});
it("adds a criterion of the chosen type and focuses its label", async () => {});
it("moves a criterion, keeps focus on the moved criterion, and announces it", async () => {});
it("announces the same message again when it repeats", async () => {
  // three criteria, the first two both labelled "Accuracy": move criterion 1 down, then the Accuracy now at
  // position 1 down. Both say "Moved Accuracy to position 2 of 3.", and the second is a new <p> in the region.
});
it("gives every repeated control a distinct accessible name", () => {
  // two untitled numeric criteria with two anchors each, and a scored categorical with two options:
  // the names of all buttons, textboxes, checkboxes, radios and comboboxes have no duplicates.
});
it("keeps a typed decimal exactly as typed, one character at a time", async () => {
  // a stateful wrapper around the builder. Type "1.05" into "Weight, criterion 1": after each key the field
  // shows "1", "1.", "1.0", "1.05", and the last onValueChange holds weight "1.05".
  // Type "-0.5" into "Lowest, criterion 1": "-", "-0", "-0.", "-0.5", and min "-0.5".
});
it("shows no issues until submit, then marks each invalid field and summarizes", async () => {
  // blank Highest: after clicking Save, that input has aria-invalid and the message
  // "Enter a decimal number, such as 4, -1 or 0.5."; alert counts problems; onSubmit not called.
});
it("keeps a typed hex value as typed and marks it invalid", async () => {
  // type "0x10" into Weight: the input shows "0x10"; after Save, aria-invalid with the decimal-number message.
});
it("submits the converted rubric once, with a null revision, even on a double submit", async () => {
  // no publishedRubric: onSubmit called once with (rubric, null).
});
it("passes the revision comparison when a published rubric is given", async () => {
  // publishedRubric with Accuracy 1-5, draft 1-10: onSubmit's second argument has status "compared",
  // comparable false, and the range-changed change.
});
it("keeps the draft after a rejected save and calls onError", async () => {});
it("hides the save error while a submit is pending", async () => {
  // reject once: the alert shows. Rerender with submitting: no alert, and the button reads "Saving…".
  // Rerender without submitting: the alert is back. Submit again with a deferred onSubmit: no alert while pending.
});
it("submits with Ctrl+Enter from a field", async () => {});
it("calls nothing on Ctrl+Enter while submitting or disabled", async () => {
  // a complete draft rendered with submitting: Ctrl+Enter fired on the form → onSubmit not called, and the form's
  // submit event doesn't call it either. The same with disabled, where the fields can't take focus.
});
it("submits once for a held Ctrl+Enter, and ignores modified or composing presses", async () => {
  // keydown Ctrl+Enter, then two with repeat: true → onSubmit called once.
  // Ctrl+Alt+Enter, Ctrl+Shift+Enter, isComposing: true, or keyCode 229 → not called.
});
it("renders no form and no submit button in embedded mode, and shows issues with showValidation", () => {});
it("has no axe violations, valid and invalid", async () => {});
```

- [ ] **Step 2: Write the type contract.** Use `@ts-expect-error` for: `onTest` without `testSamples` and the reverse; an `onTest` whose second parameter is a `string`; `showValidation` in form mode; `onSubmit` in embedded mode; `submitting` in embedded mode; a missing `onValueChange`; form mode without `onSubmit`. Add a valid form render whose `onSubmit` takes only `(rubric)`, since a one-parameter function is assignable.
- [ ] **Step 3: Run both and see them fail.**
- [ ] **Step 4: Implement `RubricBuilder`.** Updates replace one criterion (or one anchor or option) by key, and keep the other objects' references. Kind changes build the new criterion with `newCriterionDraft(kind)` and copy the common fields over.
- [ ] **Step 5: Run the tests and `pnpm check`.** Expect PASS.
- [ ] **Step 6: Commit.** `feat(rubric-builder): add editor with locked ids, weight shares, moves, validation and revision-aware submit`

### Task 3b: Rubric Builder changes from the published rubric

**Files:**
- Modify: `registry/evalcn/ui/rubric-builder.tsx`
- Test: `tests/unit/rubric-builder.test.tsx`

**Interfaces:**
- Consumes: Task 2b's `compareRubricRevisions` and Task 3a's `publishedRubric` prop.

Rules (exact copy):
- With `publishedRubric`, a `<section aria-labelledby>` sits after the criteria (and after the test group, when there is one), before the submit button. Its heading is an `<h3>`, "Changes from the published rubric". Under it, a `<p role="status">` holds only the summary sentence. It is polite and never `role="alert"`. Any list, and the line about other changes, render right after it, outside the live region. So typing in a field re-reads at most the summary, never the whole list.
- The summary sentence, and what follows it, by case:
  - The draft isn't complete: "Fix the problems above to compare with the published rubric."
  - The comparison is `invalid` with side `previous`: "The published rubric isn't valid, so the changes can't be listed." Then, outside the region, a list of its issue messages. (Side `next` can't happen here, because the draft is complete.)
  - No changes at all: "No changes from the published rubric."
  - Breaking changes: "{k} changes affect scores saved against the published rubric:" ("1 change affects …"). Then, outside the region, a `<ul>` with each breaking change's `message`, then "{n} other changes don't affect saved scores." ("1 other change doesn't …"), left out when `n` is 0.
  - Only non-breaking changes: "{n} changes don't affect scores saved against the published rubric." ("1 change doesn't …").
- The section never blocks saving. It adds no `aria-invalid`, no entry in the validation summary, and no disabled state. Save works whatever it says.
- Without `publishedRubric`, nothing renders.

- [ ] **Step 1: Write the failing tests.** One `it` per rule. They include:
  - Published Accuracy 1-5 and a draft with 1-10: the status element's text is "1 change affects scores saved against the published rubric:", and the list after it holds "Accuracy's range changed from 1-5 to 1-10.". No alert role is in the section.
  - Editing Highest from "10" to "100" changes the list to "Accuracy's range changed from 1-5 to 1-100." and leaves the status element's text as it was. Clicking Save calls `onSubmit` with a `compared`, `comparable: false` revision.
  - A label-only change: "1 change doesn't affect scores saved against the published rubric."
  - An incomplete draft: the hint, and no list.
  - An invalid published rubric: the sentence and its issue messages.
  - No `publishedRubric`: no "Changes from the published rubric" heading.
  - axe passes with breaking changes listed.
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement.** Compute the comparison from `getRubricBuilderDecision(value)`, memoized on `publishedRubric` and `value`. Never compare drafts, which hold keys.
- [ ] **Step 4: Run the tests and `pnpm check`.** Expect PASS.
- [ ] **Step 5: Commit.** `feat(rubric-builder): report changes from the published rubric under a polite status summary`

### Task 4: Rubric Builder confirmations for destructive edits

**Files:**
- Modify: `registry/evalcn/ui/rubric-builder.tsx`
- Test: `tests/unit/rubric-builder.test.tsx`

**Interfaces:**
- Consumes: Task 3a.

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
- These confirmations are owner decision 3, and the revision comparison doesn't replace them. Task 3b's section reports the same removal or type change as a breaking change once it is confirmed.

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
- Consumes: Task 3a's `RubricTestSample` and `RubricTestResult`, plus `scoreRubric`, `RubricScorerValue` and `RubricScorerResult`.
- Internal state, not exported: `interface TestRecord { requestId: number; rubric: Rubric; sample: RubricTestSample; response: RubricTestResult }`.

Rules (exact copy):
- With `onTest`, a "Test the rubric" group sits under the criteria:
  - "Sample", a native `<select>` of `testSamples` by label.
  - "Run test", a `type="button"` button.
  - With no samples it reads "Add a sample to test with." and the button is disabled.
  - The button is also disabled while the draft is incomplete, with the hint "Fix the problems above to run a test." in `aria-describedby`.
- One test at a time. While it runs, the button reads "Testing…" and is disabled. A ref guard backs this up, so two activations before React re-renders start one request. The Sample select stays enabled while a test is pending.
- Starting a test: copy the decision `Rubric` and the picked sample's `{ id, label, content }` into snapshots, take the next value of an internal request counter, and call `onTest(rubricSnapshot, sampleSnapshot)`.
- A response, or a rejection, is applied only when its `requestId` is the latest and the builder is still mounted. Anything else is ignored.
- On success: map the response to a `RubricScorerValue`. A `criterionId` that appears twice is an error: "The test returned two answers for "{id}"." Detect repeats with a `Set`, and build the value with `Object.fromEntries`, never `value[id] = …`, so "__proto__" stays an own key. Run `scoreRubric(record.rubric, value)`.
  - When it's `invalid-answers`, show each issue's message in an alert under "The test answers don't fit the rubric."
  - Otherwise render "Tested on: {record.sample.label}", a `<details>` whose `<summary>` reads "Tested content" and which holds `record.sample.content` as plain text (`whitespace-pre-wrap`), and then `<RubricScorerResult rubric={record.rubric} value={value} />`. Don't pass `response`, because `RubricScorerResult` would show the content a second time.
  - Announce politely, through Task 3a's keyed live region: "Test finished. Score {aggregate formatted to 2 decimals, or "No score"}{", provisional" when provisional}."
- Labels above the result, each its own line, in this order, any that apply:
  - The current decision isn't structurally equal to `record.rubric` (an incomplete draft counts as different): "This result is for an earlier version of the rubric."
  - A current sample with `record.sample.id` exists and its `content` differs from the snapshot's: "This result is for an earlier version of this sample."
  - The picked sample's id isn't `record.sample.id`: "This result is for {record.sample.label}, not the sample now selected."
- On rejection: an alert reading "The test failed: {error.message, or "no reason given"}". The draft is untouched.
- After unmount: no state update, and no announcement.

- [ ] **Step 1: Write the failing tests.** One `it` per rule. They use a deferred promise for `onTest`. They include:
  - `onTest` receives the sample object `{ id, label, content }`, not an id.
  - Changing the sample while a test is pending: pick "Sample A", run, pick "Sample B" (the select is enabled), resolve. The result says "Tested on: Sample A" and "This result is for Sample A, not the sample now selected.", and the `<details>` holds A's content.
  - Changing the sample's content after a result: rerender with A's content edited. The result says "This result is for an earlier version of this sample.", and the `<details>` still holds the old content.
  - A result arriving after an edit to the draft says "This result is for an earlier version of the rubric."
  - A late response from a superseded request. While a test is pending, the button is disabled and the ref guard holds, so a second request can only start after the first settles. Fire two `click()` calls on "Run test" inside one `act` and expect `onTest` to have been called once. Then resolve it, and expect exactly one result and one announcement. Then unmount with a second request pending, resolve it, and expect no update.
  - A rejection shows "The test failed: …".
  - Resolving after unmount: spy on `console.error` and expect no calls.
  - The aggregate shown equals `scoreRubric`'s.
  - Running the same test twice with the same response announces "Test finished. …" twice, the second time as a new `<p>`.
  - A rubric whose criteria have the ids "constructor", "toString", "__proto__" and "hasOwnProperty", with a response that answers all four, renders a result with all four answers.
  - The same rubric with "constructor" optional and left unanswered: the result shows it as "Not scored" and nothing throws. Today's `RubricScorerResult` reads `value[criterionId]`, which finds `Object.prototype.constructor` here, so this case needs PR #30, the Rubric Scorer review fix for own-key reads in `rubric-scorer.tsx`. If PR #30 hasn't merged, this task waits for it.
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement.** Use a mounted ref, a pending ref and the request counter. Never compare by `JSON.stringify` of the draft, because it holds keys. Put a code comment on the counter's check: the pending ref already stops a second request while one is in flight, so the branch that ignores an earlier response is a defensive guard that no test can reach, and it has none on purpose.
- [ ] **Step 4: Run the tests and `pnpm check`.** Expect PASS.
- [ ] **Step 5: Commit.** `feat(rubric-builder): add optional test run scored by Rubric Scorer's own code, tied to its sample`

### Task 6: Rubric Builder registry block, fixtures, harness and Playwright spec

**Files:** the registry, fixture, harness and spec rows of the WP-11 file structure.

**Interfaces:**
- Produces:
  - `rubricBuilderMetadata`.
  - `existingRubricFixture`, a valid `Rubric` with one criterion of each kind, a scored categorical criterion with three options, and two anchors.
  - `rubricTestSamples`, three synthetic responses.
  - `fakeRubricTest(rubric, sample)`, which resolves after 300 ms with deterministic answers for each criterion and rejects for the sample id `"fails"`.
  - Route `/examples/rubric-builder` with `start=empty|existing`, `mode=form|embedded`, `test=1`, `published=1` (passes `publishedRubric={existingRubricFixture}`), `width`, `theme`. The harness shows the last saved rubric as JSON in `data-testid="saved-rubric"`, and the revision it was saved with in `data-testid="saved-revision"`.

- [ ] **Step 1: Add the registry block.** `name` is "rubric-builder", `type` is `registry:block`, and `files` lists `rubric-builder.tsx`, `rubric-builder-state.ts`, `rubric-scorer.tsx` and `rubric-scorer-scoring.ts`, each at its `@components/evalcn/<file>` target. Use `meta.since` "0.7.0". Add it to `tests/unit/registry-items.test.ts`.
- [ ] **Step 2: Write the smoke template, fixtures and harness.**
- [ ] **Step 3: Write the spec**

```ts
test("writes a two-criterion rubric and saves it from the keyboard alone at 320px", async ({ page }) => {
  // start=empty, width=320: fill rubric id; fill criterion 1 (number scale 1 to 5, label); add a Yes / No criterion
  // with the type select and button; move it up; Ctrl+Enter; saved-rubric JSON has both criteria in the new order
  // with ids slugged from their labels, and saved-revision is null. No sideways page scroll.
});
test("confirms a type change on an existing criterion, names the saved-score impact, and lists it as breaking", async ({ page }) => {
  // start=existing&published=1: change the categorical criterion to Yes / No, confirm. A Yes / No criterion with blank
  // labels and no scores is complete, so the draft stays complete. The "Changes from the published rubric" section
  // lists "{label}'s type changed from Choice to Yes / No."; Save still works and saved-revision has comparable false.
});
test("runs a test, names the sample, and marks the result stale after an edit", async ({ page }) => {
  // test=1: "Tested on: {label}"; edit a label → "This result is for an earlier version of the rubric."
});
test("has no axe violations in light and dark themes, with issues showing", async ({ page }) => {});
```

- [ ] **Step 4: Run** the registry test, `pnpm registry:build`, this spec plus the Rubric Scorer and Workbench specs, and `pnpm smoke`. Expect PASS. The smoke app installs both the scorer and the builder, so the scoring file is written twice with identical content.
- [ ] **Step 5: Commit.** `feat(rubric-builder): publish block with smoke template, fixtures, harness and spec`

### Task 7: Rubric Builder docs page

**Files:** the docs rows of the WP-11 file structure, plus the docs-page block in `tests/e2e/rubric-builder.spec.ts`.

**Interfaces:**
- Produces:
  - `RubricBuilderDemo`, which shows the builder and, beside it, the saved rubric rendered in a `RubricScorer` so the reader can see the result in use.
  - The states `RubricBuilderEmptyState`, `RubricBuilderExistingState`, `RubricBuilderInvalidState`, `RubricBuilderConfirmState`, `RubricBuilderPublishedChangesState`, `RubricBuilderTestResultState`, `RubricBuilderStaleTestState`, `RubricBuilderRejectedTestState`, `RubricBuilderRejectedSaveState` and `RubricBuilderNarrowState`.
  - A `"rubric-builder"` entry in `componentDocs`.

- [ ] **Step 1: Write the failing state tests.** Each state's promise is asserted inside its container. The published-changes state shows a breaking change and the count of the others. The stale-test state shows all three labels: "This result is for an earlier version of the rubric.", "This result is for an earlier version of this sample." and "This result is for {label}, not the sample now selected.". Each passes axe, and each state has its own `label`, so headings and landmarks are unique. Each test-result state's rubric has its own `label` too, and so does the demo's `RubricScorer`, because `RubricScorerResult` is a region named by its rubric's label. Only `RubricBuilderPublishedChangesState` passes `publishedRubric`, so the page has one "Changes from the published rubric" region.
  Also add a `test.describe("Rubric Builder docs page")` block to `tests/e2e/rubric-builder.spec.ts`. It visits `/docs/rubric-builder` and runs axe in light and dark (`page.emulateMedia`), like the "Rubric Scorer docs page" block in `tests/e2e/rubric-scorer.spec.ts`. It fails until this task adds the page, and passes once it does.
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Write the demo and the states.** The builder keeps its pending confirmation and its test record as internal state, so the confirm and stale-test states need small wrappers. After mount, the confirm wrapper clicks an existing criterion's "Remove criterion" button through a ref, so the confirmation is already open on first view. The stale-test wrapper runs a test against an instant fake `onTest`, then edits the draft and the sample's content, and picks another sample.
- [ ] **Step 4: Add the docs entry.**
  - Props: the rows listed under Task 3a's props table.
  - Install note: the block installs Rubric Scorer's two files too, so if you edited your copy of them, merge by hand.
  - Usage notes:
    - Why the value is a draft.
    - `rubricToBuilderValue` and `getRubricBuilderDecision`.
    - Number fields accept decimal numbers only ("Enter a decimal number, such as 4, -1 or 0.5."), and keep what was typed.
    - Locked ids and option values, decided when the rubric is loaded.
    - Weight shares count only numeric criteria and Yes / No or Choice criteria with a score per option, whatever their weight, and assume each counted criterion is scored and applicable. A Yes / No or Choice criterion that isn't scored reads "Doesn't count toward the score".
    - `publishedRubric` and `compareRubricRevisions`: what counts as breaking, and that `comparable: false` (in the section, or in `onSubmit`'s `revision`) is the cue to issue a new rubric id or version.
    - `onTest` receives the whole sample, and the result says which sample and which version it was for.
  - Keyboard rows: Tab order, Ctrl+Enter, Escape in a confirmation.
  - Motion: "This component doesn't animate."
  - What your app still has to do: version your rubrics (when the comparison says `comparable: false`, issue a new id or version, because old scores stop being comparable), store drafts, and run the test against your own judge.
  - Known limitations:
    - No drag and drop, no undo history, and one test at a time.
    - The comparison matches criteria by id and options by value, so a changed id reads as a removal and an addition.
    - A weight change is reported as breaking even on a criterion that can't join the aggregate, and even when every weight is scaled by the same factor, which leaves the aggregate unchanged.
    - A step change isn't breaking, because the scorer never checks the step. It can change which values Rubric Scorer offers as radios, so a saved off-step answer may have no matching radio when it is reopened. Its score doesn't change.
- [ ] **Step 5: Docs navigation and README.**
- [ ] **Step 6: Run `pnpm check`, `tests/unit/docs-page.test.tsx`, and the "Rubric Builder docs page" block of `tests/e2e/rubric-builder.spec.ts`, by name.** Commit `docs(rubric-builder): add docs page, demo, states and navigation entry`, push, and open the PR.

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
  | { type: "empty-level-label"; index: number } | { type: "empty-scale-id" }
  | { type: "unknown-reason-level"; value: string } | { type: "unknown-level"; value: string };
export interface ConfidenceRatingInput {
  scale?: readonly ConfidenceLevel[]; value: ConfidenceRatingValue;
  required?: boolean; reason?: ConfidenceReasonRule;
  /** Names the scale's configuration. Non-empty when given. Copied into every decision. */
  scaleId?: string;
}
export type ConfidenceRatingCompletion =
  | { status: "complete" }
  | { status: "incomplete"; missing: readonly ("level" | "reason")[] }
  | { status: "invalid"; issues: readonly ConfidenceConfigIssue[] };
export type ConfidenceRatingDecision =
  | { level: string; position: number; size: number; scaleId?: string; reason?: string }
  | { level: null; scaleId?: string };
export function validateConfidenceRating(input: ConfidenceRatingInput): readonly ConfidenceConfigIssue[];
export function describeConfidenceIssue(issue: ConfidenceConfigIssue): string;
export function isReasonRequired(input: ConfidenceRatingInput): boolean;
export function getConfidenceRatingCompletion(input: ConfidenceRatingInput): ConfidenceRatingCompletion;
export function getConfidenceRatingDecision(input: ConfidenceRatingInput): ConfidenceRatingDecision | null;
```

Default labels (exact):
- Five levels: "Not confident", "Slightly confident", "Fairly confident", "Very confident", "Certain".
- Three levels: "Low", "Medium", "High".

Rules:
- The scale has 2 to 7 levels. A reason counts as given when it is a string and `reason.trim() !== ""`.
- A level value or label is blank when it isn't a string or trims to "" (`empty-level-value`, `empty-level-label`). Levels are found by value through a `Map` or an array search, never a plain object keyed by value. So "constructor" isn't on the default scale.
- Reason rules apply only once a level is chosen. While `level` is `null`, `isReasonRequired` is false for every rule. So an unrated value with `required: true` is missing only `"level"`, and `missing` never lists both.
- Once a level is chosen: `"required"` requires a reason. `{ requiredAtOrBelow: v }` requires one when the chosen level's position is at or below `v`'s. `"optional"` and `"off"` never do.
- With `required: false` and `level: null`, completion is `complete` whatever the reason rule says, and the decision is `{ level: null }`, plus `scaleId` when given. It never carries a reason, even when one was typed.
- With a level, the decision is `{ level, position, size }`, plus `scaleId` when given, plus `reason` (the trimmed text) only when it is non-empty and the rule isn't `"off"`.
- `scaleId`, when given (anything but `undefined`), must not be blank: a non-string, or `trim() === ""`, is `empty-scale-id`. It is copied into every decision exactly as given.
- Validation order: the scale's issues, then `empty-scale-id`, then `unknown-reason-level`, then `unknown-level`.
- The value is never rewritten.

Issue copy for the new issue (exact): "The scale id can't be empty."

- [ ] **Step 1: Write the failing tests**, covering each rule, with these among them:

```ts
it("keeps a typed reason when the level rises above the threshold, and stops requiring it", () => {
  const input = { value: { level: "very", reason: " unsure about dates " }, reason: { requiredAtOrBelow: "fair" } } as const;
  expect(isReasonRequired(input)).toBe(false);
  expect(getConfidenceRatingDecision(input)).toEqual({ level: "very", position: 4, size: 5, reason: "unsure about dates" });
});
it("asks only for the level while none is chosen, even when the rule requires a reason", () => {
  expect(getConfidenceRatingCompletion({ value: EMPTY_CONFIDENCE_VALUE, reason: "required" }))
    .toEqual({ status: "incomplete", missing: ["level"] });
  expect(getConfidenceRatingCompletion({ value: { level: "fair", reason: "" }, reason: "required" }))
    .toEqual({ status: "incomplete", missing: ["reason"] });
});
it("is complete when optional and cleared, whatever the reason rule", () => {
  const input = { required: false, reason: "required", value: { level: null, reason: "" } } as const;
  expect(isReasonRequired(input)).toBe(false);
  expect(getConfidenceRatingCompletion(input)).toEqual({ status: "complete" });
  expect(getConfidenceRatingDecision(input)).toEqual({ level: null });
});
it("never puts a reason in a null decision", () => {
  expect(getConfidenceRatingDecision({ required: false, value: { level: null, reason: "typed anyway" } }))
    .toEqual({ level: null });
});
it("copies scaleId into every decision, and rejects a blank one", () => {
  expect(getConfidenceRatingDecision({ scaleId: "confidence-5@1", value: { level: "very", reason: "" } }))
    .toEqual({ level: "very", position: 4, size: 5, scaleId: "confidence-5@1" });
  expect(getConfidenceRatingDecision({ scaleId: "confidence-5@1", required: false, value: EMPTY_CONFIDENCE_VALUE }))
    .toEqual({ level: null, scaleId: "confidence-5@1" });
  expect(validateConfidenceRating({ scaleId: " ", value: EMPTY_CONFIDENCE_VALUE })).toEqual([{ type: "empty-scale-id" }]);
});
it("rejects a level that isn't on the scale instead of treating it as unrated", () => {});
it("rejects 1 or 8 levels, blank and duplicate values, blank labels and an unknown threshold", () => {});
it("finds levels by own value only", () => {
  // a scale whose values are "constructor", "toString", "__proto__" and "hasOwnProperty":
  // level "toString" gives position 2 of 4.
  // the default scale: level "constructor" is unknown-level, and { requiredAtOrBelow: "toString" } is unknown-reason-level.
});
it("treats non-string text from untyped callers as blank instead of throwing", () => {
  // casts through unknown: a level value null → empty-level-value; a label 5 → empty-level-label;
  // scaleId null → empty-scale-id; { level: "fair", reason: undefined } with reason "required" → missing ["reason"].
});
it("returns a decision exactly when the value is complete", () => {
  // every combination of required true / false, each reason rule, level null / "slight" / "very",
  // reason "" / "x", scaleId absent / "s", plus each invalid config above:
  // (getConfidenceRatingDecision(input) !== null) === (getConfidenceRatingCompletion(input).status === "complete").
});
```

- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the tests.** Expect PASS.
- [ ] **Step 5: Commit.** `feat(confidence-rating): add scales, validation, completion and ordinal decision with scale identity`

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
  /** Non-empty when given. Copied into every decision. */
  scaleId?: string;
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
- Reason: a `<textarea>` labelled "Why?" or "Why? (required)". It is hidden only when the rule is "off", and stays visible with no level chosen. The "(required)" marker follows `isReasonRequired`, so it reflects the current level: with `reason="required"` and no level, the label is "Why?". When it becomes required, a polite live region says "A reason is needed for this level." The region stays mounted, and its message is `{ text, key }`, rendered as `<p key={key}>`, so the notice is announced again each time a reason becomes required.
- Validation messages: "Pick a level." and "Add a reason." under the fieldset and the textarea, with `aria-invalid` and `aria-describedby`. They show after the first submit (form) or while `showValidation` is set (embedded). "Add a reason." can only show once a level is chosen.
- Invalid config: an alert with each issue's text, and no radios.
- Form mode: `<form noValidate>`, a "Save" button ("Saving…" while pending), and one submit at a time. A rejection keeps the value, shows "Couldn't save. Your rating is still here." in an alert, then calls `onError`. Pending wins: the alert is hidden while `submitting` is true or a submit is pending, and shows again once both clear.
- Ctrl+Enter or Cmd+Enter calls `requestSubmit()` on the form, with Pairwise Compare's guards: nothing happens on `repeat`, with `altKey` or `shiftKey`, during composition (`isComposing` or `keyCode === 229`), or when the event is already `defaultPrevented`.
- While `disabled`, `submitting` or a submit is pending, the controls and Save are disabled, and neither Ctrl+Enter nor the submit handler calls `onSubmit`. This is the `!isDisabled` half of Pairwise Compare's `canSubmit`. Unlike Pairwise's `canSubmit`, completeness isn't part of this guard, because the rating shows its issues after a submit attempt. So Save stays enabled while the value is incomplete, and an incomplete submit shows the issues and calls nothing.

**Props table** (for Task 11's docs): `scale`, `value`, `onValueChange`, `label`, `required`, `reason`, `scaleId`, `mode`, `onSubmit`, `onError`, `submitting`, `showValidation`, `disabled`, `className`.

- [ ] **Step 1: Write the failing behavior tests.** Cover:
  - The radios are a group named by the legend, and arrow keys move between them (native behavior, checked with `user.keyboard("{ArrowRight}")`).
  - The reason is labelled "Why? (required)" only once a level that needs a reason is chosen, at or below the threshold. With `reason="required"`, it reads "Why?" with no level and "Why? (required)" after one is picked.
  - Clear sets the level to `null` and keeps the reason.
  - With `required={false}` and `reason="required"`, picking a level and pressing Clear lets Save submit `{ level: null }`, with no "Add a reason." message, even with a reason typed.
  - With `scaleId="confidence-5@1"`, the submitted decision carries it.
  - Validation timing in both modes.
  - The double-submit guard.
  - Ctrl+Enter submits. A held Ctrl+Enter (one keydown, then two with `repeat: true`) submits once. Ctrl+Alt+Enter, Ctrl+Shift+Enter, `isComposing: true` and `keyCode` 229 don't submit.
  - A rejected save keeps the value.
  - Ctrl+Enter fired on the form with `submitting` calls nothing, and neither does the form's submit event. The same with `disabled`.
  - The save error is hidden while `submitting` is true, and while a second, deferred submit is pending. It shows again once both clear.
  - With `reason={{ requiredAtOrBelow: "fair" }}`: pick "Fairly confident", then "Very confident", then "Slightly confident". "A reason is needed for this level." is announced twice, the second time as a new `<p>`.
  - Embedded mode has no form element.
  - axe passes in each state.
- [ ] **Step 2: Write the type contract.** Use `@ts-expect-error` for the mode-only props in the wrong mode, `value={{ level: null }}` (no `reason`), `reason={{ requiredAtOrBelow: 3 }}` and `scaleId={1}`.
- [ ] **Step 3: Run both and see them fail.**
- [ ] **Step 4: Implement `ConfidenceRating`.**
- [ ] **Step 5: Run the tests and `pnpm check`.** Expect PASS.
- [ ] **Step 6: Commit.** `feat(confidence-rating): add Confidence Rating with native radios, reason rules and both modes`

### Task 10: Confidence Rating registry item, fixtures, harness and Playwright spec

**Files:** the registry, fixture, harness and spec rows of the WP-12 file structure.

**Interfaces:**
- Produces:
  - `confidenceMetadata` and `confidenceQueueItems`: three synthetic responses, each with a two-criterion rubric. The third item's rubric has only optional criteria, and its rating is optional (`required={false}`).
  - Route `/examples/confidence-rating`:
    - `layout=alone` renders form mode with `reason={{ requiredAtOrBelow: "fair" }}` and `scaleId="evalcn-confidence-5"`.
    - `layout=queue` renders a `ReviewQueue` whose `renderItem` shows an embedded `RubricScorer` and an embedded `ConfidenceRating`. Its `getCompletion` needs both to be complete, and its saves are shown in `data-testid="saved"`. For an item with no draft, `getCompletion` and the save both fall back to `{}` for the rubric and `EMPTY_CONFIDENCE_VALUE` for the rating, so the two can't disagree.
    - Also `width` and `theme`.

- [ ] **Step 1: Add the registry item and its test entries.** One `registry:component` with its two files.
- [ ] **Step 2: Write the smoke template, fixtures and harness.** Only the harness imports Review Queue and Rubric Scorer, which keeps the installed item standalone.
- [ ] **Step 3: Write the spec**

```ts
test("rates confidence with a required reason from the keyboard alone at 320px", async ({ page }) => {
  // layout=alone: Tab to the radios, ArrowRight to "Slightly confident", reason label says required,
  // type a reason, Ctrl+Enter; saved decision shows level slight, position 2, size 5, scaleId evalcn-confidence-5.
});
test("completes a queue item only when the rubric and the confidence are both done", async ({ page }) => {
  // layout=queue: Save with only the rubric answered shows the queue's incomplete message; after rating, it saves and advances.
});
test("saves an all-optional item untouched", async ({ page }) => {
  // layout=queue, on the third item: Save without touching anything saves, with no error alert. data-testid="saved"
  // holds the rubric decision for {} and the rating decision { level: null }.
});
test("has no axe violations in light and dark themes", async ({ page }) => {});
```

- [ ] **Step 4: Run** the registry test, `pnpm registry:build`, the spec and `pnpm smoke`. Expect PASS.
- [ ] **Step 5: Commit.** `feat(confidence-rating): publish registry item with smoke template, fixtures, harness and spec`

### Task 11: Confidence Rating docs page

**Files:** the docs rows of the WP-12 file structure, plus the docs-page block in `tests/e2e/confidence-rating.spec.ts`.

**Interfaces:**
- Produces: `ConfidenceRatingDemo` (the queue layout from Task 10, with the same fallbacks for an item with no draft), `ConfidenceUnratedState`, `ConfidenceReasonRequiredState`, `ConfidenceOptionalClearedState`, `ConfidenceClearedRequiredReasonState`, `ConfidenceInvalidScaleState`, `ConfidenceThreeLevelState`, `ConfidenceNarrowState`, and a `"confidence-rating"` entry in `componentDocs`.

- [ ] **Step 1: Write the failing state tests**, each asserting its promise in its own container, plus axe. `ConfidenceClearedRequiredReasonState` is optional, cleared, with `reason="required"`: the textarea is labelled "Why?" (no "(required)"), and its completion is `complete`.
  Also add a `test.describe("Confidence Rating docs page")` block to `tests/e2e/confidence-rating.spec.ts`. It visits `/docs/confidence-rating` and runs axe in light and dark (`page.emulateMedia`), like the "Rubric Scorer docs page" block in `tests/e2e/rubric-scorer.spec.ts`. It fails until this task adds the page, and passes once it does.
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Write the demo and the states.**
- [ ] **Step 4: Add the docs entry.**
  - Props: the rows listed under Task 9's props table.
  - Usage notes:
    - It rates the reviewer's own confidence, not the model's.
    - The decision is ordinal, so don't average positions across scales of different sizes. Positions from differently configured scales aren't comparable, and `scaleId` is how you tell them apart.
    - Reason rules apply only once a level is chosen, so an optional rating that's cleared is complete whatever the rule says, and its decision carries no reason.
    - Composing it in a Review Queue item with `getCompletion` combining both helpers.
  - Keyboard: Tab into the group, the arrow keys, Space, Ctrl+Enter.
  - Motion: "This component doesn't animate."
  - What your app still has to do: keep one scale across a study so the ratings can be compared, and give each scale configuration its own `scaleId`.
  - Known limitations: no numeric mapping, and the Workbench doesn't include it yet.
- [ ] **Step 5: Docs navigation and README.**
- [ ] **Step 6: Run `pnpm check`, `tests/unit/docs-page.test.tsx`, and the "Confidence Rating docs page" block of `tests/e2e/confidence-rating.spec.ts`, by name.** Commit `docs(confidence-rating): add docs page, demo, states and navigation entry`, push, and open the PR.
