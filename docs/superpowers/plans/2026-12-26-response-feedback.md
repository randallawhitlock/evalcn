# Response Feedback Implementation Plan

> **For agentic workers:** Tasks 1 to 3 are the owner's to write by hand. Don't implement them; review and help when asked. Task 4 uses superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A component where a reviewer gives one response a thumbs up or down, says what was wrong after a thumbs down, and saves it.

**Architecture:** `response-feedback-state.ts` holds the types and the logic, with no React. `response-feedback.tsx` draws it and handles saving. It's the same split as Confidence Rating, which is the file to keep open next to yours.

**Tech Stack:** React 19, strict TypeScript, Tailwind v4 with shadcn tokens, Vitest, Playwright. No new packages.

**Spec:** [the design](../specs/2026-12-26-response-feedback-design.md), and "Response Feedback" in `AGENTS.md`.

## Who does what

| Task | What | Who |
| --- | --- | --- |
| 1 | The logic file | Owner |
| 2 | The question, reasons and comment on screen | Owner |
| 3 | Saving | Owner |
| 4 | Registry entry, docs, demo, browser tests, final review | Claude |

The tests for Tasks 1 to 3 are already written and fail until the code exists, so CI on the pull request stays red until Task 3 is done. They were checked against a throwaway version, so they can all pass. If one looks wrong, say so instead of working around it.

## Global Constraints

- Text in quotes in the tests is exact, including the `…` in "Saving…".
- Installed files import only `react`, `@/lib/utils` and each other (`./response-feedback-state`).
- No `any`, no ESLint disable comments, and no new packages.
- Colors come from shadcn tokens such as `border-input` and `text-destructive`. Layout follows the container (`@container`, `@xs:`), never the screen.
- Start both files with the opening lines of the Confidence Rating file of the same kind, license included, and change the name. In the logic file, keep `export {};` above the license, because the shadcn CLI drops the license without it.

## Review Focus

Each of these has a test in the task named:

1. The reviewer moves to the next response while the last one is still saving. The next one must not say "Feedback saved." or stay locked (Task 3).
2. A reviewer picks reasons, then switches to thumbs up. The old reasons must not be saved (Task 1).
3. Someone holds Enter on Save. It saves once (Task 3).
4. An app reuses an old answer with a reason that's no longer in its list. It gets an error in words, not a silent drop (Task 1).
5. "None picked" and "never asked" must look different in saved data (Task 1).

---

### Task 1: The logic (owner)

**Files:**
- Create: `registry/evalcn/ui/response-feedback-state.ts`
- Test: `tests/unit/response-feedback-state.test.ts` (written)

**Interfaces.** Export these, with exactly these names:

```ts
type FeedbackVerdict = "good" | "bad";
type FeedbackReasonRule = "off" | "optional" | "required";
interface FeedbackReason { id: string; label: string }

interface ResponseFeedbackValue {
  verdict: FeedbackVerdict | null;
  reasonIds: readonly string[];
  comment: string;
}

interface ResponseFeedbackInput {
  responseId: string;
  value: ResponseFeedbackValue;
  reasons?: readonly FeedbackReason[];
  reasonRule?: FeedbackReasonRule; // default "optional"
}

type ResponseFeedbackIssue =
  | { type: "empty-response-id" }
  | { type: "unknown-reason-rule" }
  | { type: "invalid-reasons" }
  | { type: "no-reasons" }
  | { type: "empty-reason-id"; index: number }
  | { type: "duplicate-reason-id"; id: string }
  | { type: "empty-reason-label"; index: number }
  | { type: "invalid-value" }
  | { type: "unknown-verdict" }
  | { type: "unknown-reason"; id: string };

type ResponseFeedbackCompletion =
  | { status: "complete" }
  | { status: "incomplete"; missing: readonly ("verdict" | "reason")[] }
  | { status: "invalid"; issues: readonly ResponseFeedbackIssue[] };

type ResponseFeedbackDecision =
  | { responseId: string; verdict: "good" }
  | { responseId: string; verdict: "bad"; reasonIds?: readonly string[]; comment?: string };

const EMPTY_RESPONSE_FEEDBACK: ResponseFeedbackValue;
function validateResponseFeedback(input: ResponseFeedbackInput): readonly ResponseFeedbackIssue[];
function describeResponseFeedbackIssue(issue: ResponseFeedbackIssue): string;
function getResponseFeedbackCompletion(input: ResponseFeedbackInput): ResponseFeedbackCompletion;
function getResponseFeedbackDecision(input: ResponseFeedbackInput): ResponseFeedbackDecision | null;
```

- [ ] **Step 1: See the tests fail**

Run: `pnpm vitest run tests/unit/response-feedback-state.test.ts`
Expected: FAIL, because `response-feedback-state` doesn't exist.

- [ ] **Step 2: Write the types and `validateResponseFeedback`.** Check things in this order: response id, rule, reasons, value. Apps written in plain JavaScript can pass anything, so read reasons and the value as `unknown` first. `readField` in `confidence-rating-state.ts` shows how. When the value has the wrong shape, report `invalid-value` and stop there.

- [ ] **Step 3: Write `describeResponseFeedbackIssue`.** The exact sentences are in its test. A `switch` with no `default` makes TypeScript tell you if you miss one.

- [ ] **Step 4: Write completion, then the decision.** Build the decision from completion, so the two can't disagree. For `reasonIds`, go through the app's list and keep the picked ones: that gives the right order and drops repeats.

- [ ] **Step 5: See them pass.** Run the Step 1 command. Expected: every test passes.

- [ ] **Step 6: Commit and push**

```bash
git add registry/evalcn/ui/response-feedback-state.ts
git commit -m "feat: Response Feedback logic"
git push
```

### Task 2: The question, reasons and comment (owner)

**Files:**
- Create: `registry/evalcn/ui/response-feedback.tsx`
- Test: `tests/unit/response-feedback.test.tsx`, the "ResponseFeedback fields" group, and `tests/unit/response-feedback.types.test.tsx` (both written)

**Interfaces:**
- Consumes: everything from Task 1. Re-export it with `export * from "./response-feedback-state"`.
- Produces: `ResponseFeedback` and `ResponseFeedbackProps`, which is these three combined:
  - Always: `responseId`, `value`, `onValueChange`, and optional `label` (default "Was this response good?"), `disabled`, `className`.
  - Reasons: either `reasonRule: "required"` with `reasons` needed, or `reasonRule?: "off" | "optional"` with `reasons` optional.
  - Mode: form or embedded, with the same split as `ConfidenceRatingFormProps` and `ConfidenceRatingEmbeddedProps`.

- [ ] **Step 1: See the tests fail**

Run: `pnpm vitest run tests/unit/response-feedback.test.tsx -t "ResponseFeedback fields"`
Expected: FAIL, because `response-feedback` doesn't exist.

- [ ] **Step 2: Write the props and the wrapper.** `ResponseFeedback` only renders an inner component with `key={props.responseId}`. When the id changes, React throws the old one away, along with its saving state and messages. That covers item 1 in Review Focus.

- [ ] **Step 3: Write the fields.**
  - The question is a `<fieldset role="radiogroup">` with a `<legend>` and two radios. The reasons are a second `<fieldset>` of checkboxes. The comment is a `<textarea>`.
  - Hide icons from screen readers with `aria-hidden="true"`, so the radios are named just "Good" and "Bad".
  - Keep each radio, or a check mark, visible when it's picked. Color alone isn't enough.
  - Never change `value` directly. Call `onValueChange` with a new object.
  - Use Confidence Rating's `useId` and `idsDiffer` code for ids. It works around a React bug.
  - The polite live region is always on the page. Its text depends only on the current value and rule, so it needs no state.

- [ ] **Step 4: See them pass.** Run the Step 1 command, then `pnpm typecheck`. Expected: both pass.

- [ ] **Step 5: Commit and push** as `feat: Response Feedback fields`.

### Task 3: Saving (owner)

**Files:**
- Modify: `registry/evalcn/ui/response-feedback.tsx`
- Test: the "ResponseFeedback saving" and "ResponseFeedback on a new response" groups (written)

**Interfaces:**
- Consumes: `getResponseFeedbackDecision` from Task 1, the inner component from Task 2.

- [ ] **Step 1: See the tests fail**

Run: `pnpm vitest run tests/unit/response-feedback.test.tsx`
Expected: the fields group passes, and most of the other two groups fail.

- [ ] **Step 2: Write form mode.** Confidence Rating's `handleSubmit`, `handleKeyDown` and focus `useEffect` do the same job, so adapt them. Three things are easy to miss:
  - The lock against saving twice is a ref, not state, because state only changes on the next render.
  - Unlock before calling `onError`, so an error inside `onError` can't leave the form stuck.
  - The `role="status"` line goes outside the `<form>`.

- [ ] **Step 3: Compare answers for "Feedback saved."** It shows only while the current verdict, reasons and comment equal the saved ones. Compare what's in `reasonIds`, because the app may pass a new array with the same ids.

- [ ] **Step 4: See everything pass.** Run the Step 1 command, `pnpm typecheck` and `pnpm lint`. Expected: all pass.

- [ ] **Step 5: Commit and push** as `feat: save Response Feedback`. CI turns green here.

### Task 4: Everything around it (Claude, after Task 3)

**Files:**
- Create: `fixtures/response-feedback.ts`, `components/demos/response-feedback-demo.tsx`, `components/demos/states/response-feedback-states.tsx`, `app/examples/response-feedback-example.tsx`, `scripts/smoke/response-feedback.tsx`, `tests/e2e/response-feedback.spec.ts`
- Modify: `registry.json`, `app/docs/content.tsx`, `app/examples/[slug]/page.tsx`, `components/docs/component-nav.tsx`, `components/docs/landing/component-index.tsx`, `README.md`, `CHANGELOG.md`, `tests/unit/registry-items.test.ts`, `tests/unit/docs-states.test.tsx`, `tests/unit/hydration-ids.test.tsx`

**Interfaces:**
- Consumes: `ResponseFeedback` and the exports of Task 1, unchanged.

- [ ] **Step 1: Registry.** Add `response-feedback` after `confidence-rating`, as a `registry:component` with both files, no dependencies and `meta.since` `"0.10.0"`. Update the lists in `registry-items.test.ts` first and see them fail.
- [ ] **Step 2: Browser spec.** Cover keyboard-only completion, a 320px container with long reason labels, axe in light and dark, and focus returning to Save after a failed save. Unit tests can't show that last one, because their fake browser keeps focus on disabled buttons.
- [ ] **Step 3: Id test.** Add Response Feedback to `hydration-ids.test.tsx`.
- [ ] **Step 4: Docs.** A synthetic demo, states (nothing picked, reason required, no reasons list, failed save, invalid setup, narrow), props, keyboard, accessibility and limitations. Include how an app saves on one click with embedded mode.
- [ ] **Step 5: README and changelog.** Add the README row and add it to the "Don't nest forms" list. Add it to the changelog under "Unreleased".
- [ ] **Step 6: Check everything.** Run `pnpm check`, `pnpm e2e response-feedback` and `pnpm smoke`. Expected: all exit 0.
- [ ] **Step 7: Independent review.** A fresh reviewer goes through the whole branch. Problems in the two component files go to the owner as comments; the rest get fixed here. Merging is the owner's call.
