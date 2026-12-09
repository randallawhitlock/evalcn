# Rubric Scorer (v0.2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship Rubric Scorer as an installable evalcn registry component (v0.2), with its docs page, example harness, browser spec and smoke install, to the AGENTS.md release bar.

**Architecture:** One client component file at `registry/evalcn/ui/rubric-scorer.tsx` that exports the public types, the pure helpers (`validateRubric`, `getRubricCompletion`, `getRubricDecision`), `RubricScorer` (form and embedded modes) and `RubricResult` (read-only). It mirrors `registry/evalcn/ui/pairwise-compare.tsx` for its mode union, submission contract, focus handling and styling tokens. The site, docs, examples, smoke and e2e plumbing follow the existing Pairwise Compare files.

**Tech Stack:** React 19.1, strict TypeScript 5.9, Next.js 15.5 App Router, Tailwind CSS v4 container queries, shadcn 4.24 registry, Vitest 5 + Testing Library + jest-axe, Playwright 1.65 + @axe-core/playwright, pnpm 10.

**Spec:** `docs/superpowers/specs/2026-12-09-rubric-scorer-design.md`. Read it before any task. AGENTS.md wins where they differ.

## Global Constraints

- Installable source lives only in `registry/evalcn/ui/rubric-scorer.tsx`, installed at `@components/evalcn/rubric-scorer.tsx`. It imports only `react` and `cn` from `@/lib/utils`, and adds no npm dependency.
- Keep the MIT header block below `"use client"` exactly as in `pairwise-compare.tsx`, with the title line `Rubric Scorer, from evalcn`.
- Strict TypeScript: no `any`, no `as` casts except `as const`, readonly array inputs, discriminated unions, and props are never mutated.
- Missing is `null`, never `0`, `""` or `NaN`. A missing aggregate renders as the text "No result".
- Every consumer string (label, description, anchor, option, rationale) renders as a text node with `dir="auto"` and `[overflow-wrap:anywhere]`. No `dangerouslySetInnerHTML`.
- Render must be deterministic: no `Math.random`, `Date`, `Intl` or `toLocaleString`.
- Layout uses `@container` / `@min-[…]` variants only, never viewport breakpoints. Colors come only from shadcn tokens (`border-input`, `bg-accent`, `text-destructive`, `ring-ring`, `bg-card`, …).
- Every interactive target is at least 44px tall (`min-h-11`), with the focus ring classes used in `pairwise-compare.tsx`.
- Selection and validity are never shown by color alone: use the native checked state plus a heavier border, and text messages.
- No single-key shortcuts. Ctrl/Cmd+Enter is the only key handler. It ignores `isComposing`, `keyCode === 229`, `repeat` and `defaultPrevented`.
- Synthetic fixtures are labeled "Synthetic … Not real model output." wherever they are shown.
- Commit messages are conventional (`feat(rubric-scorer): …`, `test(…)`, `docs(…)`) and end with the session's attribution lines.
- Before claiming a task done, run `pnpm typecheck && pnpm lint && pnpm test` and paste the real tail of the output in the report.

## Review Focus

1. **Fractional steps** (`min 0, max 1, step 0.1`): `0.3` counts as on-step and the points render as `0, 0.1, … 1` with no `0.30000000000000004`. The test goes in Task 2, and the point labels in Task 3.
2. **Odd criterion ids** (`"tone & style"`, `"constructor"`, `"a b"`): answers stay separate, DOM ids stay valid, and nothing inherited is read. The tests go in Tasks 2 and 3.
3. **The item or rubric changes mid-submission:** a late resolve or reject for the old `targetId` never shows pending, error or a summary on the new one. The test goes in Task 4.
4. **Very long and right-to-left text in a 320px container:** labels, anchors and a 5,000-character rationale wrap with no horizontal overflow. Unit tests check the classes in Task 3, and the browser test checks layout in Task 7.
5. **IME composition in a rationale while pressing Ctrl+Enter:** it does not submit and does not swallow the keystroke. The test goes in Task 4.

---

### Task 1: Rubric types, `validateRubric` and fixtures

**Files:**
- Create: `registry/evalcn/ui/rubric-scorer.tsx` (types and `validateRubric` only, for now)
- Create: `fixtures/rubrics.ts`
- Test: `tests/unit/rubric-scorer-validate.test.ts`

**Interfaces:**
- Produces, exported from `registry/evalcn/ui/rubric-scorer.tsx`: `NumericCriterion`, `BooleanCriterion`, `CategoricalCriterion`, `RubricCriterion`, `Rubric`, `CriterionAnswer`, `RubricCriterionValue`, `RubricValue`, `RubricConfigError` and `validateRubric(rubric: Rubric): readonly RubricConfigError[]`. The shapes are copied verbatim from the spec's "Public API" section.
- Produces, exported from `fixtures/rubrics.ts`:
  - `supportAnswerRubric: Rubric`, id `"support-answer"` and version `"1"`, with these criteria in this order:
    - `accuracy`: numeric 1–5, higher-is-better, weight 2, anchors at 1 "Wrong", 3 "Partly right" and 5 "Fully correct".
    - `hallucination`: numeric 0–4, lower-is-better.
    - `cites-source`: boolean, scores `{ true: 1, false: 0 }`.
    - `safety`: categorical with options `safe` (1), `borderline` (0.5) and `unsafe` (0).
    - `tone`: categorical, optional, no scores, with options `formal`, `neutral` and `casual`.
    - `follow-up`: boolean, optional, `allowNotApplicable`, weight 0.
  - `longScaleRubric: Rubric`, id `"long-scale"`: `helpfulness`, numeric 0–100, step 5, higher-is-better, anchors at 0, 50 and 100; and `length-fit`, numeric 1–10, `allowNotApplicable`.
  - `invalidRubrics: ReadonlyArray<{ id: string; rubric: Rubric; expected: RubricConfigError["type"] }>`, with one entry per rule.
  - `scoredResponses: ReadonlyArray<{ id: string; prompt: string; content: string }>`, two synthetic support answers.
- `RubricConfigError` members. The names are fixed here so later tasks can match on them:
  - `{ type: "invalid-rubric-id" }`
  - `{ type: "no-criteria" }`
  - `{ type: "invalid-criterion-id"; index: number }`
  - `{ type: "duplicate-criterion-id"; criterionId: string }`
  - `{ type: "unknown-criterion-type"; index: number }`
  - `{ type: "invalid-range"; criterionId: string }`
  - `{ type: "invalid-step"; criterionId: string }`
  - `{ type: "invalid-anchor"; criterionId: string; value: unknown }`
  - `{ type: "invalid-weight"; criterionId: string }`
  - `{ type: "invalid-score"; criterionId: string }` (a boolean or categorical score that isn't finite or is outside [0, 1])
  - `{ type: "incomplete-scores"; criterionId: string }`
  - `{ type: "invalid-options"; criterionId: string }` (fewer than 2 options, or a blank or duplicate value)

- [ ] **Step 1: Write the failing tests** in `tests/unit/rubric-scorer-validate.test.ts`:
  - `it("accepts every valid fixture")`: `validateRubric(supportAnswerRubric)` and `validateRubric(longScaleRubric)` both equal `[]`.
  - `it.each(invalidRubrics)("rejects $id with $expected")`: the result contains an error whose `type` is `expected`.
  - `it("reports every problem in criteria order")`: a rubric whose criterion 0 has a blank id and whose criteria 1 and 2 share the id `"x"` gives `[{type:"invalid-criterion-id",index:0},{type:"duplicate-criterion-id",criterionId:"x"}]`, and the duplicate is reported once.
  - `it("rejects a non-whole step count")`: numeric 0–1 with step 0.3 gives `invalid-step`. Numeric 0–1 with step 0.1 gives `[]`, because `(1-0)/0.1` is within 1e-9 of 10.
  - `it("rejects off-step and duplicate anchors")`: 1–5 with an anchor at 2.5 gives `invalid-anchor`, and two anchors at 3 give `invalid-anchor`.
  - `it("treats weight 0 as valid and -1, NaN and Infinity as invalid")`.
  - `it("never mutates the rubric")`: `Object.freeze` the rubric deeply, call `validateRubric`, and expect no throw.
- [ ] **Step 2: Run** `pnpm vitest run tests/unit/rubric-scorer-validate.test.ts`. Expected: FAIL (the module is missing).
- [ ] **Step 3: Implement** the types and `validateRubric` in `registry/evalcn/ui/rubric-scorer.tsx`, then `fixtures/rubrics.ts` with the synthetic-data header comment used in `fixtures/criteria-pairs.ts`. Each check reads untrusted input defensively (`typeof`, `Number.isFinite`), because consumers may pass untyped JSON. Use the 1e-9 epsilon on step counts.
- [ ] **Step 4: Run** the same command. Expected: PASS. Then run `pnpm typecheck && pnpm lint`, which must exit 0.
- [ ] **Step 5: Commit** with `feat(rubric-scorer): rubric types, validation and synthetic fixtures`.

### Task 2: Answers, aggregation, completion and decision

**Files:**
- Modify: `registry/evalcn/ui/rubric-scorer.tsx`
- Test: `tests/unit/rubric-scorer-aggregate.test.ts`

**Interfaces:**
- Consumes: the Task 1 types and `validateRubric`, plus `supportAnswerRubric` and `longScaleRubric`.
- Produces:
  - `RubricAnswerError` members:
    - `{ type: "out-of-range"; criterionId; value: number }`
    - `{ type: "off-step"; criterionId; value: number }`
    - `{ type: "wrong-type"; criterionId }`
    - `{ type: "unknown-option"; criterionId; value: string }`
    - `{ type: "not-applicable-not-allowed"; criterionId }`
    - `{ type: "malformed-answer"; criterionId }`
  - `RubricCompletion`, `RubricDecision`, `RubricCompletionInput` and `RubricDecisionInput`, exactly as in the spec.
  - `getRubricCompletion(input: RubricCompletionInput): RubricCompletion` and `getRubricDecision(input: RubricDecisionInput): RubricDecision | null`.
  - An internal (not exported) `readEntry(value: RubricValue, criterionId: string): RubricCriterionValue`, which reads own keys only and returns `{ answer: { status: "unscored" } }` for a missing key. Tasks 3–5 use it.

- [ ] **Step 1: Write the failing tests** in `tests/unit/rubric-scorer-aggregate.test.ts`. Use a helper `scored(v)` returning `{ answer: { status: "scored", value: v } }`.
  - `it("computes the weighted mean of normalized scores")`: on `supportAnswerRubric` with accuracy 4, hallucination 1, cites-source true and safety `"borderline"`, `aggregate` is `toBeCloseTo((2*0.75 + 1*0.75 + 1*1 + 1*0.5) / 5, 12)`, which is 0.75, and `provisional` is false.
    - accuracy (weight 2): `(4-1)/4 = 0.75`
    - hallucination: `1 - 1/4 = 0.75`
    - cites-source: 1
    - safety: 0.5
  - `it("excludes N/A, weight 0, unscored optional and unscored-type criteria")`: follow-up N/A and tone `"casual"` leave the aggregate unchanged from the case above.
  - `it("is provisional while a required criterion is unscored")`: with only accuracy 5, `provisional` is true, `missing` is `["hallucination","cites-source","safety"]`, the aggregate is 1, and `complete` is false.
  - `it("returns null when nothing is eligible")`: with the value `{}`, the aggregate is `null` and never `0`. A rubric whose only criterion allows N/A and is answered N/A also gives `null`.
  - `it("reports out-of-range and off-step values and blocks the aggregate")`: accuracy 6 gives `out-of-range` with value 6; helpfulness 52 on the 0–100 step-5 scale gives `off-step`. In both cases the aggregate is null and the decision is null. The value 6 is never clamped to 5.
  - `it("accepts fractional steps")`: on a 0–1 step-0.1 criterion, the value 0.3 gives no answer error and its normalized value is `toBeCloseTo(0.3, 12)`.
  - `it("reports wrong-type, unknown-option, N/A where not allowed and malformed answers")`: `"4"` for numeric, `"great"` for safety, N/A for accuracy, and `{ status: "maybe" }` read through an untyped JSON value.
  - `it("reads own keys only and ignores ids not in the rubric")`: an `Object.create({ accuracy: scored(5) })` value leaves accuracy missing, and an extra `stale` key never appears in the decision.
  - `it("keeps answers apart for ids like 'constructor' and 'tone & style'")`.
  - `it("treats an invalid rubric as never complete")`: `invalidRubrics[0]` gives non-empty `configErrors`, `complete` false and a null decision.
  - `it("builds the decision in rubric order with trimmed rationale")`: with a complete value, the decision equals the full literal object, with `rubricId "support-answer"`, `rubricVersion "1"` and `targetId "resp-1"`. The rationale `"  ok  "` becomes `"ok"`, and an empty rationale is absent (not `""`). An unscored optional criterion has `answer {status:"unscored"}` and `normalized null`. `JSON.parse(JSON.stringify(decision))` deep-equals the decision.
- [ ] **Step 2: Run** `pnpm vitest run tests/unit/rubric-scorer-aggregate.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the helpers. `getRubricCompletion` calls `validateRubric` first and, when that returns errors, gives `aggregate null` and `complete false`, with `missing` and `answerErrors` empty. `getRubricDecision` returns null unless the completion is `complete`. The sums use `Number` arithmetic in rubric order, so results are deterministic.
- [ ] **Step 4: Run** the same command. Expected: PASS. Then run `pnpm typecheck && pnpm lint`.
- [ ] **Step 5: Commit** with `feat(rubric-scorer): answer checks, aggregation and decision helpers`.

### Task 3: `RubricScorer` rendering, controlled state and embedded mode

**Files:**
- Modify: `registry/evalcn/ui/rubric-scorer.tsx`
- Test: `tests/unit/rubric-scorer.test.tsx`

**Interfaces:**
- Consumes: the Task 2 helpers and `readEntry`, plus the fixtures.
- Produces: `RubricScorerFormModeProps`, `RubricScorerEmbeddedModeProps`, `RubricScorerProps` and `RubricScorer(props: RubricScorerProps)`, all as in the spec. Form mode in this task renders the form, the submit button and the hint, but submission logic arrives in Task 4. Until then, a submit calls `onSubmit` only when the form is complete.
- Fixed copy:
  - Default title: "Score with rubric".
  - Optional criteria: "(optional)".
  - Direction notes: "Higher is better" and "Lower is better".
  - Weight note: "Weight 2", shown only when the rubric's counted weights differ.
  - "Not counted in the score", for weight 0, or for a boolean or categorical criterion without scores.
  - Number field help: `` `${min} to ${max}` `` plus `` `, in steps of ${step}` `` when the step isn't 1.
  - "Not applicable".
  - Clear button: visible "Clear answer" plus sr-only " for {label}".
  - Rationale disclosure: summary "Add rationale" plus sr-only " for {label}". The textarea label is "Rationale for {label}".
  - Aggregate line: "Score: {formatted}".
  - Provisional line: "Provisional: {n} required criterion not scored yet" when n is 1, and "Provisional: {n} required criteria not scored yet" otherwise.
  - Null aggregate: "No result".
  - Inline validation messages: "Choose an answer for {label}." for radio groups, and "Enter a score for {label}." for number fields. An answer error shows its own sentence, for example "6 is outside 1 to 5." or "52 is not a step of 5 from 0.".
  - Configuration error: heading "Configuration error: this rubric cannot be scored." followed by one sentence per `RubricConfigError`.
  - Submit button: "Submit scores".
  - Keyboard hint: "Ctrl / Cmd + Enter to submit".
- Default `formatScore`: `` (s) => `${(Math.round(s * 1000) / 10).toString()}%` ``, so 0.75 → "75%", 2/3 → "66.7%" and 1 → "100%".
- Point values for radio scales come from `Number((min + i * step).toFixed(d))`, where `d` is the larger of the decimal places in `min` and in `step`. A scale uses radios when it has 7 points or fewer (`Math.round((max-min)/step) + 1 <= 7`). Larger scales use a number field.

- [ ] **Step 1: Write the failing tests** in `tests/unit/rubric-scorer.test.tsx`. Each one renders a small controlled wrapper (`useState<RubricValue>({})`) in embedded mode unless it says otherwise.
  - `it("renders one fieldset per criterion with its legend, description and notes")`: `getByRole("group", { name: /Accuracy/ })` exists, and "Lower is better", "Weight 2" and "Not counted in the score" appear as text.
  - `it("completes every input type by keyboard")`: using `userEvent` with keyboard only (Tab, arrows, typing), answer accuracy 4, hallucination 1, cites-source Yes and safety "Borderline". After that, `getRubricCompletion` over the wrapper's state reports `complete: true`, and "Score: 75%" is visible.
  - `it("renders radio points for small scales and a number field above 7 points")`: the radio group for 1–5 has 5 radios labelled 1–5, and point 1 includes "Wrong". `helpfulness` is a `spinbutton` described by "0 to 100, in steps of 5". A 0–1 step-0.5 scale renders the labels "0", "0.5" and "1".
  - `it("stores a typed out-of-range number as typed and shows its error")`: typing 140 into helpfulness puts `{status:"scored",value:140}` in state and shows "140 is outside 0 to 100." when `showValidation` is set. Clearing the field gives `{status:"unscored"}`.
  - `it("offers Not applicable as a radio, or as a checkbox next to a number field")`.
  - `it("clears an optional answer and moves focus to the first control")`.
  - `it("keeps the rationale and the answer independent")`: typing a rationale leaves the answer unchanged, and the disclosure stays open while the text isn't empty.
  - `it("calls onValueChange with a new object and never mutates value")`: a frozen `value` produces no throw, and the callback argument `!== value` and keeps the other keys.
  - `it("shows provisional and No result as text")`.
  - `it("hides the aggregate when showAggregate is false")`.
  - `it("uses formatScore when given")`.
  - `it("shows a configuration error instead of criteria for an invalid rubric")`: the alert text includes the heading, no `group` is rendered, the submit button is disabled in form mode, and `console.error` is called once across two renders.
  - `it("renders consumer strings as text")`: a label of `<img src=x onerror=alert(1)>` appears verbatim, and `container.querySelector("img")` is null.
  - `it("wraps long and right-to-left text")`: a 400-character Arabic label and anchor carry `dir="auto"` and the `[overflow-wrap:anywhere]` class.
  - `it("keeps DOM ids valid for ids with spaces and symbols")`: with criteria `"tone & style"` and `"a b"`, every `aria-describedby` and `htmlFor` resolves to an element.
  - `it("embedded mode renders no form and no submit button")`: `container.querySelector("form")` is null and no button named "Submit scores" exists. The section is named by its heading.
  - `it("marks missing criteria only when showValidation is set")`: `aria-invalid` and the inline message are absent without it and present with it.
  - `it("disables every control when disabled")`.
  - `it("has no axe violations")` in the empty, answered and validation states (`expect(await axe(container)).toHaveNoViolations()`).
  - `it("hydrates without a mismatch")`: `renderToString`, then `hydrateRoot` into the same markup, with no `console.error`.
  - Type contract block, modeled on the `@ts-expect-error` block in `tests/unit/pairwise-compare-criteria.test.tsx`. Each listed case must fail to compile:
    - embedded mode with `onSubmit`, `onError` or `submitting`
    - form mode without `onSubmit`, or with `showValidation`
    - no `value`, `onValueChange`, `rubric` or `targetId`
    - a numeric criterion without `direction`, `min` or `max`
    - a categorical criterion without `options`
- [ ] **Step 2: Run** `pnpm vitest run tests/unit/rubric-scorer.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement** `RubricScorer` by mirroring `pairwise-compare.tsx`:
  - Root: `@container` card. Form mode uses `<form aria-labelledby>`, and embedded mode uses `<section aria-labelledby>`.
  - Each criterion is a `<fieldset>` with a `<legend>`. DOM ids are built from the criterion index (`${useId()}-criterion-${index}`), never from the criterion id.
  - The option grid is `grid-cols-1 @min-[24rem]:grid-cols-2 @min-[40rem]:grid-cols-3`.
  - The number field's local "bad input" message ("Enter a number.") is the only internal state besides the disclosure.
  - In development, log configuration errors with the same once-per-message `useRef` guard as Pairwise Compare.
- [ ] **Step 4: Run** the same command. Expected: PASS. Then run `pnpm typecheck && pnpm lint`, which also checks the contract block.
- [ ] **Step 5: Commit** with `feat(rubric-scorer): controlled scorer with form and embedded modes`.

### Task 4: Form-mode submission and the error summary

**Files:**
- Modify: `registry/evalcn/ui/rubric-scorer.tsx`
- Test: `tests/unit/rubric-scorer-submit.test.tsx`

**Interfaces:**
- Consumes: `RubricScorer` from Task 3 and `getRubricDecision` from Task 2.
- Produces: the full form-mode contract. Later tasks depend on these:
  - The `data-slot` names: `rubric-scorer`, `rubric-scorer-criterion`, `rubric-scorer-error-summary`, `rubric-scorer-submit` and `rubric-scorer-error`.
  - The `data-state="pending"` attribute on the root.
- Fixed copy:
  - Summary heading: "{n} criterion needs attention" when n is 1, and "{n} criteria need attention" otherwise.
  - Summary links: "{label}: {inline message}".
  - Submit button while pending: "Submitting...".
  - Live region: "Submitting scores.".
  - Failure: "Could not submit. Try again.".

- [ ] **Step 1: Write the failing tests** in `tests/unit/rubric-scorer-submit.test.tsx`:
  - `it("opens the error summary and focuses it when submitting incomplete scores")`: clicking "Submit scores" with `{}` does not call `onSubmit`. `getByRole("heading", { name: "4 criteria need attention" })` is visible, the summary container has focus, and every missing fieldset has `aria-invalid="true"`.
  - `it("moves focus to the criterion's first control from a summary link")`.
  - `it("updates the summary as problems are fixed and removes it when none remain")`.
  - `it("lists answer errors in the summary")`: accuracy 6 gives the link "Accuracy: 6 is outside 1 to 5.".
  - `it("submits the decision once for a double click and a same-tick Enter")`: `onSubmit` returns a never-settling promise, and after a double click plus `fireEvent.submit` it has been called once with the decision from `getRubricDecision`.
  - `it("shows pending, then recovers from a rejection")`: during pending, the root has `data-state="pending"`, the form has `aria-busy="true"`, the controls are disabled and "Submitting scores." is in the live region. After the rejection, the alert reads "Could not submit. Try again.", the value is unchanged, and `onError` is called once with the error, after the alert is in the DOM.
  - `it("survives an onError that throws")`: `globalThis.reportError` is called, and no unhandled rejection occurs.
  - `it("returns focus to submit only when submission took it away")`.
  - `it("ignores a late resolution after targetId changes")`: start a submit for `"resp-1"`, rerender with `targetId "resp-2"` and `{}`, then reject the first promise. There is no alert, no pending state and no summary on resp-2, and a new submit for resp-2 is allowed.
  - `it("treats a new rubric version as a new item")`.
  - `it("honors the submitting prop")`: the controls are disabled and an earlier error stays hidden until the prop clears.
  - `it("submits with Ctrl+Enter and Cmd+Enter but not during IME composition")`: `keyDown` with `isComposing: true` (and separately `keyCode: 229`) in a rationale textarea doesn't call `requestSubmit`, and the event isn't `defaultPrevented`.
  - `it("has no axe violations with the summary open and after a failure")`.
- [ ] **Step 2: Run** `pnpm vitest run tests/unit/rubric-scorer-submit.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement** by porting Pairwise Compare's `Submission` generation, `submissionLock` ref, `settle`, `notifyError` and focus-recovery effect. The generation key is `JSON.stringify([rubric.id, rubric.version ?? null, targetId])`. An internal `attempted` flag, reset on a generation change, turns on inline validation after a failed submit. The summary is a `tabIndex={-1}` container labelled by its heading and focused in an effect after the failed submit. The submit button stays enabled unless `disabled`, pending or the rubric is invalid.
- [ ] **Step 4: Run** the same command, then all unit tests with `pnpm test`. Expected: PASS. Then run `pnpm typecheck && pnpm lint`.
- [ ] **Step 5: Commit** with `feat(rubric-scorer): async-safe submit with focused error summary`.

### Task 5: `RubricResult` read-only view

**Files:**
- Modify: `registry/evalcn/ui/rubric-scorer.tsx`
- Test: `tests/unit/rubric-result.test.tsx`

**Interfaces:**
- Consumes: `getRubricCompletion` and `readEntry`.
- Produces: `RubricResultProps` and `RubricResult(props: RubricResultProps)`, as in the spec. The root has `data-slot="rubric-result"`.
- Fixed copy:
  - Numeric answers: "{x} on a {min} to {max} scale", plus ", {anchor}" when an anchor sits exactly at x.
  - Boolean answers: the true or false label.
  - Categorical answers: the option label.
  - "Not applicable".
  - "Not scored".
  - "Not counted in the score".
  - The aggregate line, the provisional line and "No result", worded as in Task 3.

- [ ] **Step 1: Write the failing tests** in `tests/unit/rubric-result.test.tsx`:
  - `it("lists every criterion's answer, rationale and whether it counted")`, where accuracy 5 renders "5 on a 1 to 5 scale, Fully correct".
  - `it("shows the aggregate, provisional and No result as text")`.
  - `it("renders no form controls")`: `queryAllByRole("radio")`, `("spinbutton")`, `("textbox")` and `("button")` are all empty.
  - `it("shows configuration and answer errors as text, never a score")`: with accuracy 6, the text "6 is outside 1 to 5." appears and no "Score:" line does.
  - `it("renders consumer strings as text")`.
  - `it("has no axe violations")`.
- [ ] **Step 2: Run** `pnpm vitest run tests/unit/rubric-result.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement** it as a heading plus a `<dl>`, with one `<div>` group per criterion, inside the same `@container` card styling.
- [ ] **Step 4: Run** `pnpm test && pnpm typecheck && pnpm lint`. Expected: PASS.
- [ ] **Step 5: Commit** with `feat(rubric-scorer): read-only RubricResult`.

> Tasks 6 and 7 touch disjoint files and may run in parallel, in separate worktrees branched from the Task 5 commit. Merge Task 6 first, then Task 7.

### Task 6: Docs page, demo and site entry points

**Files:**
- Create: `components/demos/rubric-scorer-demo.tsx`
- Modify: `app/docs/content.tsx` (add the `"rubric-scorer"` entry)
- Modify: `app/docs/[slug]/page.tsx` (add a "Components" list linking every slug in `componentSlugs`, with `aria-current="page"` on the current one)
- Modify: `app/page.tsx` (Rubric Scorer `status: "preview"`, `href: "/docs/rubric-scorer"`)
- Test: `tests/unit/rubric-scorer-demo.test.tsx`

**Interfaces:**
- Consumes: `RubricScorer`, `RubricResult`, the helpers and types from the registry file, plus `supportAnswerRubric` and `scoredResponses` from `fixtures/rubrics.ts`.
- Produces: `RubricScorerDemo()`, the named export used by `content.tsx`.

- [ ] **Step 1: Write the failing tests** in `tests/unit/rubric-scorer-demo.test.tsx`:
  - `it("labels the response as synthetic")`.
  - `it("submits and shows the decision JSON, then the read-only result")`: complete the rubric by keyboard and press Submit. A `<pre>` contains `"rubricId": "support-answer"` and `"targetId"`, and `RubricResult` shows the same answers.
  - `it("has no axe violations")`.
  - `it("lists both components on each docs page")`: render the docs page for `"rubric-scorer"` and expect links named "Pairwise Compare" and "Rubric Scorer", with the latter carrying `aria-current="page"`. Follow `tests/unit/pairwise-compare-demo.test.tsx` for how a server page is rendered in tests. If that file has no such pattern, assert on `componentSlugs` and `getComponentDoc("rubric-scorer")` instead.
- [ ] **Step 2: Run** `pnpm vitest run tests/unit/rubric-scorer-demo.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement** the demo in the shape of `PairwiseCompareDemo`: a synthetic response card, then the scorer in form mode with a simulated 600 ms save, then the submitted JSON and `RubricResult`. Then write the docs entry, filling every `ComponentDoc` field:
  - status: "Preview. The API may still change before the first public release."
  - install command: `pnpm dlx shadcn@4.24.0 add http://localhost:3000/r/rubric-scorer.json`, with a note saying it writes `components/evalcn/rubric-scorer.tsx` and adds no dependencies.
  - usage: a form-mode example and an embedded-mode list example under one "Submit all", mirroring the Pairwise usage.
  - every public prop of `RubricScorer` and `RubricResult`.
  - types, with the spec's type block.
  - keyboard rows: Tab, arrows, Space, and Ctrl/Cmd+Enter.
  - accessibility notes: the error summary focus, text for state, and that it targets WCAG 2.2 AA with no conformance claim.
  - limitations:
    - No slider above 7 points.
    - It doesn't render the scored content.
    - No rubric building.
    - A running aggregate can anchor reviewers, which `showAggregate` hides.
    - It's plain text only.
- [ ] **Step 4: Run** `pnpm test && pnpm typecheck && pnpm lint && pnpm build`. Expected: PASS, and the build lists `/docs/rubric-scorer`.
- [ ] **Step 5: Commit** with `docs(rubric-scorer): docs page, demo and landing entry`.

### Task 7: Registry item, smoke template, example harness and browser spec

**Files:**
- Modify: `registry.json` (append the item)
- Create: `scripts/smoke/rubric-scorer.tsx` (default export `RubricScorerSmoke`, importing from `"@/registry/evalcn/ui/rubric-scorer"`)
- Create: `app/examples/rubric-scorer-example.tsx`
- Modify: `app/examples/[slug]/page.tsx` (add the `"rubric-scorer"` slug and its parameters)
- Create: `tests/e2e/rubric-scorer.spec.ts`

**Interfaces:**
- Consumes: the registry file's exports, the fixtures, and the `data-slot` names from Task 4.
- The registry item:

  ```json
  {
    "name": "rubric-scorer",
    "type": "registry:component",
    "title": "Rubric Scorer",
    "author": "evalcn",
    "description": "Accessible rubric scoring with numeric, yes/no and categorical criteria, anchors, N/A, rationale and a weighted aggregate.",
    "registryDependencies": ["utils"],
    "files": [{ "path": "registry/evalcn/ui/rubric-scorer.tsx", "type": "registry:component", "target": "@components/evalcn/rubric-scorer.tsx" }],
    "categories": ["evaluation", "human-review", "ai"]
  }
  ```

- Example parameters (an invalid value is a 404, as in the existing route):
  - `width=<px>`
  - `theme=light|dark`
  - `fixture=support-answer|long-scale` (default `support-answer`)
  - `mode=form|embedded` (default `form`)

  Embedded mode renders the scorer inside a parent form with a "Submit all" button that uses `getRubricCompletion` and `showValidation`. The harness root has `data-testid="example-container"` and `data-hydrated`, as `pairwise-compare-example.tsx` does.

- [ ] **Step 1: Write the failing spec** in `tests/e2e/rubric-scorer.spec.ts`:
  - `test("keyboard-only completion and submit")`: Tab and the arrow keys only, then Ctrl+Enter. The submitted JSON appears in the harness's `<pre>`.
  - `test("error summary takes focus on an incomplete submit")`.
  - `test("number field path on the long-scale fixture")`: typing 140 shows "140 is outside 0 to 100." after submit, and focus lands on the summary.
  - `test("fits a 320px container with no horizontal overflow")`, for light and dark, reusing the overflow helper pattern from `pairwise-compare.spec.ts`.
  - `test("embedded mode submits all from the parent form")`.
  - `test("axe: no violations")` for empty, validation and submitted states × light and dark, each on a fresh page (the Firefox crash note in `pairwise-compare.spec.ts`).
- [ ] **Step 2: Run** `pnpm e2e tests/e2e/rubric-scorer.spec.ts --trace off`. Expected: FAIL (404 on `/examples/rubric-scorer`).
- [ ] **Step 3: Implement** the registry item, the smoke template (one synthetic rubric of every type, in form mode), the example component and the route branch. Run `pnpm registry:build` and check that `public/r/rubric-scorer.json` exists. Don't commit `public/r/`, which is git-ignored.
- [ ] **Step 4: Run** the spec again (Chromium locally) and expect PASS. Then run `pnpm smoke` and `EVALCN_SMOKE_SRC_DIR=1 pnpm smoke`, and expect both to end with the script's success line for both items. If `ui.shadcn.com` is unreachable, rerun with `EVALCN_SMOKE_OFFLINE_INIT=1` and say so in the report.
- [ ] **Step 5: Commit** with `feat(rubric-scorer): registry item, smoke template, example harness and e2e spec`.

### Task 8: Release gate

**Files:** any, for fixes only. This task runs alone, after Tasks 6 and 7 are merged into the branch.

- [ ] **Step 1:** Run `pnpm check && pnpm build && pnpm smoke`, then `PLAYWRIGHT_ALL_BROWSERS=1 pnpm e2e --trace off` (or push and read CI's three-browser run). Every command must exit 0. Record the real output tails.
- [ ] **Step 2:** Walk the AGENTS.md 10-item release checklist and map each item to the test or file that satisfies it, in the PR description.
- [ ] **Step 3:** Run the final whole-branch review (subagent-driven-development `references/final-review.md`) on the most capable model, and fix what it finds in one wave.
- [ ] **Step 4:** Open the PR "WP-6: Rubric Scorer (v0.2)" from `claude/project-thread-tsbghw` to `main`, using the attribution header from the session context. Do not merge or tag: those wait for the owner.

## Execution notes (controller)

- **Branch:** all work lands on `claude/project-thread-tsbghw`. Tasks 1–5 run in order, one implementer at a time, because they share one file. Tasks 6 and 7 run in parallel worktrees (owner preference for parallel agents), then merge back in order. Task 8 runs alone.
- **Models:** implementers run on Opus 5.5 at xhigh effort (owner preference). Task reviewers run on Opus at default effort. The final review runs on the most capable model.
- **Long runs:** the three-browser e2e run and the smoke runs may pass 10 minutes. Ask the owner once where long runs go, as the session rules require, and keep going in the cloud meanwhile.
