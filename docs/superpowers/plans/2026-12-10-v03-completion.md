# v0.3 Completion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Finish the v0.3 public launch: close the Review Queue follow-ups found in the final review, ship the Human Review Workbench block, and bring every docs page up to the states, motion and "what your app still has to do" pattern.

**Architecture:** The Workbench is one installable file, `registry/evalcn/ui/human-review-workbench.tsx`, that composes Review Queue (the outer form), Pairwise Compare and Rubric Scorer (both in embedded mode). Its pure helpers decide completion and build the payload with each component's own helpers, so the block never re-implements a rule. The docs pattern is three optional fields on `ComponentDoc` and one renderer change; each state is a small client demo fed by a fixture.

**Tech Stack:** React 19, strict TypeScript, Next.js 15 App Router, Tailwind CSS v4 with shadcn tokens, Vitest with Testing Library and jest-axe, Playwright with @axe-core/playwright, shadcn CLI 4.24, pnpm.

**Spec:** `AGENTS.md` (binding) and Part A of `docs/superpowers/plans/2026-12-09-chatcn-informed-roadmap.md` (WP-2 and WP-3). AGENTS.md wins any disagreement.

## Global Constraints

- Installable source lives in `registry/evalcn/ui/`. Files install under `@components/evalcn/`. A published file's target path never changes.
- Each registry file opens with the MIT header used in `registry/evalcn/ui/review-queue.tsx`, below `"use client"` where the file has one.
- Review Queue, Rubric Scorer and the Workbench take no runtime dependencies of their own. Pairwise Compare may use `diff`.
- Missing data is `null`, never `0`, `""` or `NaN`, and renders as text.
- Invalid configuration is rejected explicitly and visibly. It never produces an apparently valid result.
- Forms are never nested. The outer component owns the one form and submit. In the Workbench that is Review Queue.
- Props that can't work together fail to compile (discriminated unions, `never`).
- No color-only meaning. Layout responds to container width (`@container`), never viewport width. Themes come from consumer tokens.
- Model output is plain text. No `dangerouslySetInnerHTML`.
- Each component or block has one Playwright spec: keyboard-only completion, a 320px container, dark theme and axe.
- `pnpm smoke` installs every registry item into a fresh Next.js app and needs a template at `scripts/smoke/<item>.tsx` that imports `@/registry/evalcn/ui/<item>`.
- Registry JSON is generated with `shadcn build`. `public/r/` is never edited or committed.
- Synthetic fixtures say they are synthetic. No fabricated benchmark results.
- Clean room: no chatcn source, prose, demo content or fixtures.
- Written copy in docs and UI reads like a person talking: plain words, no stock phrases.

## Review Focus

1. A save resolves after the consumer, not the queue, moved the active item away and back (a router, a deep link, a list filter). Expected: the queue does not advance. Pinned in Task 1.
2. Undo is pressed twice after a save finished in the background while the reviewer had moved on. Expected: the second undo never calls `onActiveIdChange` with the item that is already active. Pinned in Task 1.
3. The same announcement is due twice in a row ("Saved item 1." after undo and save again). Expected: screen readers hear it both times. Pinned in Task 1.
4. A Workbench save is rejected. Expected: the draft and the active item stay, the alert shows, and saving again sends the same judgment. Pinned in Tasks 2 and 4.
5. A Workbench item's draft was started under one kind and the consumer later swaps the item for the other kind under the same id. Expected: the stale draft is ignored, never sent. Pinned in Task 2.

---

## Rulings this plan makes

- **Workbench files and dependencies.** There is no public registry host yet, so a `registryDependencies` entry can't name our own items by URL, and a bare name resolves against the shadcn registry. The block's `files` list therefore carries the files it composes (same `path` and `target` as their own items) plus its own file, with `dependencies: ["diff@^9.0.0"]` and `registryDependencies: ["utils"]`. Installing a component after the block overwrites a file with identical content. When a host exists, this becomes URL `registryDependencies` with no change to any target path.
- **Workbench drafts are internal.** Drafts are pending interaction state, which AGENTS.md allows inside a component. The consumer gets each finished judgment through `onSaveJudgment`, and owns items, statuses, flags and the active id.
- **Workbench helper names.** `getWorkbenchCompletion` and `getWorkbenchJudgment`. The payload wraps each component's own `…Decision`, so calling the wrapper a decision would give `decision.decision`.
- **No `mode`, `value` or `onValueChange` on the Workbench.** It is always the outer component, like Review Queue. The docs say so.
- **The plain-text docs routes (`llms.txt` and friends) are deferred.** AGENTS.md asks for minimal docs infrastructure and the owner hasn't decided.

## File structure

| File | Responsibility |
| --- | --- |
| `registry/evalcn/ui/review-queue.tsx` (modify) | Undo target recheck, consumer-move epoch, re-announced messages. |
| `tests/unit/review-queue.test.tsx` (modify) | Tests for the three fixes. |
| `docs/superpowers/plans/2026-12-09-chatcn-informed-roadmap.md` (modify) | Advance rule and draft protection lines in "Decisions this plan fixes". |
| `registry/evalcn/ui/human-review-workbench.tsx` (create) | The block: types, pure helpers, component. |
| `tests/unit/human-review-workbench.test.tsx` (create) | Helper and behavior tests. |
| `tests/unit/human-review-workbench.types.test.tsx` (create) | Compile-time prop contract. |
| `tests/unit/registry-items.test.ts` (create) | Every relative import in an item's files resolves inside that item; every item has `meta.since`. |
| `registry.json` (modify) | The block item; `meta.since` on every item. |
| `scripts/smoke/human-review-workbench.tsx` (create) | Smoke template. |
| `fixtures/workbench-items.ts` (create) | Three synthetic pairs and two synthetic rubric items. |
| `app/examples/human-review-workbench-example.tsx` (create) | Playwright harness. |
| `app/examples/[slug]/page.tsx` (modify) | `human-review-workbench` slug and its query parameters. |
| `tests/e2e/human-review-workbench.spec.ts` (create) | The block's one Playwright spec. |
| `components/demos/human-review-workbench-demo.tsx` (create) | Docs demo. |
| `app/docs/content.tsx` (modify) | Workbench page; `states`, `motion` and `appResponsibilities` on every page. |
| `app/docs/[slug]/page.tsx` (modify) | Renders States, Motion and "What your app still has to do". |
| `components/demos/states/*.tsx` (create) | One file of state demos per component. |
| `fixtures/states.ts` (create) | Data for the states that no existing fixture covers. |
| `tests/unit/docs-states.test.tsx` (create) | Each state demo renders its promised state and passes axe. |
| `app/page.tsx`, `README.md` (modify) | Landing roadmap entry and README status for the block. |

---

### Task 1: Review Queue follow-ups

**Files:**
- Modify: `registry/evalcn/ui/review-queue.tsx` (the `useLayoutEffect` that syncs refs near line 277; `resolveIntent` case `"undo"` near line 449; `undoLast` near line 562; the `announcement` state and the polite live region near line 928)
- Modify: `docs/superpowers/plans/2026-12-09-chatcn-informed-roadmap.md` ("Decisions this plan fixes")
- Modify: `app/docs/content.tsx` (the Review Queue usage note that begins "`onComplete` receives the item it was started for")
- Test: `tests/unit/review-queue.test.tsx`

**Interfaces:**
- Consumes: the existing harness in `tests/unit/review-queue.test.tsx` (`renderHarness`, `deferred`, `recorder.setActiveId`, `recorder.setItems`).
- Produces: no public API change.

- [ ] **Step 1: Write the failing tests** in `tests/unit/review-queue.test.tsx`

In `describe("ReviewQueue saving")`:

```tsx
it("does not advance when the consumer moved the active item away and back before the save resolved", async () => {
  const pending = deferred();
  const { user, calls, setActiveId } = renderHarness({
    initialActiveId: "a",
    onComplete: () => pending.promise,
  });
  await user.click(screen.getByRole("button", { name: "Save and continue" }));
  act(() => setActiveId("c"));
  act(() => setActiveId("a"));
  await act(async () => pending.resolve());
  expect(calls).toEqual([]);
  expect(screen.getByRole("region", { name: "Item 1 of 3" })).toBeInTheDocument();
});
```

In `describe("ReviewQueue skip, flag and undo")`:

```tsx
it("never asks the consumer to move to the item that is already active when undoing", async () => {
  // Save a, leave for b while it is in flight, let it finish, then undo twice:
  // the first undo returns to a ("complete"), the second consumes the
  // navigation record whose target is a, which is already active.
  const pending = deferred();
  const { user, calls, recorder } = renderHarness({
    initialActiveId: "a",
    onComplete: () => pending.promise,
  });
  await user.click(screen.getByRole("button", { name: "Save and continue" }));
  await user.click(screen.getByRole("button", { name: "Next item" }));
  await act(async () => pending.resolve());
  await user.click(screen.getByRole("button", { name: "Undo" }));
  await user.click(screen.getByRole("button", { name: "Undo" }));
  expect(calls).toEqual([
    ["b", "next"],
    ["a", "undo"],
  ]);
  expect(recorder.undos).toEqual([
    { itemId: "a", action: "complete" },
    { itemId: "a", action: "navigate" },
  ]);
});
```

In `describe("ReviewQueue draft protection")`:

```tsx
it("keeps the draft when an undo no longer leaves the item by the time the reviewer decides", async () => {
  // Undo would return to a; while the confirmation is open the consumer
  // moves to a, so the pending confirmation is dropped. Pressing Undo again
  // on a with a clean target runs without asking and without a move call.
  const onDraftDiscard = vi.fn();
  const { user, calls, setActiveId } = renderHarness({
    initialActiveId: "a",
    isDirty: (item) => item.id === "b",
    onDraftDiscard,
  });
  await user.click(screen.getByRole("button", { name: "Next item" }));
  await user.click(screen.getByRole("button", { name: "Undo" }));
  expect(screen.getByRole("alertdialog")).toBeInTheDocument();
  act(() => setActiveId("a"));
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Undo" }));
  expect(onDraftDiscard).not.toHaveBeenCalled();
  expect(calls).toEqual([["b", "next"]]);
});
```

In `describe("ReviewQueue saving")`:

```tsx
it("announces the same message again when it repeats", async () => {
  const { user } = renderHarness({ initialActiveId: "c" });
  const save = () => user.click(screen.getByRole("button", { name: "Save and continue" }));
  await save();
  const first = await screen.findByText("Saved item 3.");
  await user.click(screen.getByRole("button", { name: "Undo" }));
  await save();
  await waitFor(() => expect(screen.getByText("Saved item 3.")).not.toBe(first));
});
```

- [ ] **Step 2: Run them and see them fail**

Run: `pnpm vitest run tests/unit/review-queue.test.tsx`
Expected: the four new tests FAIL (an `advance` call; an extra `["a", "undo"]`; the same `<p>` node). The draft-protection test may already pass; keep it as the pin.

- [ ] **Step 3: Implement the fixes in `registry/evalcn/ui/review-queue.tsx`**

- Consumer moves: in the ref-sync `useLayoutEffect`, before assigning `activeIdRef.current = activeId`, add one to `navigationEpochRef.current` when `activeIdRef.current !== activeId`. A save then advances only if the active item never changed while it was in flight, whoever changed it. Update the comment on `navigationEpochRef`.
- Undo target: extract `undoTarget(record: UndoRecord | undefined): string | null` (null for no record or a flag record; `previousActiveId` for navigate; `itemId` for skip and complete) and use it in both `requestUndo` and `resolveIntent`'s `"undo"` case, which returns `null` when the target is null or equals `activeId`. That branch is defensive: no path through the UI is known to reach it while the confirmation is open (flagging is disabled then), so it has no test of its own beyond the one below.
- `undoLast`: the navigate branch calls `changeActiveId` only when `record.previousActiveId !== null && record.previousActiveId !== activeIdRef.current`. `onUndo` is still called for the record.
- Re-announcing: store the announcement as `{ text: string; key: number }` (key counts up on every set) and render `<p key={announcement.key}>`, so a repeated message is a new node in the live region.

- [ ] **Step 4: Run the Review Queue unit tests**

Run: `pnpm vitest run tests/unit/review-queue.test.tsx tests/unit/review-queue-state.test.ts`
Expected: all PASS.

- [ ] **Step 5: Update the written rules**

In the roadmap plan's "Decisions this plan fixes":
- Advance rule: append "It also requires that the active item never changed while the save was in flight, whether the reviewer or the consumer changed it."
- Draft protection: append "Leaving an item whose save is in flight never asks, because that draft is the one being saved, and Discard never runs for it."

In `app/docs/content.tsx`, change the usage note's second sentence to: "A save that resolves after the active item changed, even if it changed back, never moves the queue, and the queue advances only from the saved item to the one after it."

- [ ] **Step 6: Run the checks and commit**

Run: `pnpm check`
Expected: typecheck, lint, all unit tests and the registry build pass.

```bash
git add registry/evalcn/ui/review-queue.tsx tests/unit/review-queue.test.tsx docs/superpowers/plans/2026-12-09-chatcn-informed-roadmap.md app/docs/content.tsx
git commit -m "fix(review-queue): stop advance after consumer moves, recheck undo target, re-announce repeats"
```

---

### Task 2: Workbench helpers and component

**Files:**
- Create: `registry/evalcn/ui/human-review-workbench.tsx`
- Test: `tests/unit/human-review-workbench.test.tsx`
- Test: `tests/unit/human-review-workbench.types.test.tsx`

**Interfaces:**
- Consumes:
  - `./review-queue`: `ReviewQueue`, `ReviewQueueItem`, `ReviewCompletion`, `ReviewNavigationReason`, `ReviewStatuses`, `ReviewUndoEntry`, `ReviewShortcuts`.
  - `./pairwise-compare`: `PairwiseCompare`, `getPairwiseCompletion`, `getPairwiseDecision`, `CompareResponse`, `PairwiseCriterion`, `PairwiseCriteriaValues`, `PairwiseDecision`, `Preference`.
  - `./rubric-scorer`: `RubricScorer`, `RubricResponse`. `./rubric-scorer-scoring`: `getRubricScorerCompletion(rubric, value)`, `getRubricScorerDecision(rubric, value, { responseId })`, `Rubric`, `RubricScorerValue`, `RubricScorerDecision`.
- Produces (all exported from `human-review-workbench.tsx`):

```ts
export interface WorkbenchPairItem extends ReviewQueueItem {
  kind: "pairwise";
  id: string;
  title?: string;
  prompt?: string;
  responseA: CompareResponse;
  responseB: CompareResponse;
  criteria?: readonly PairwiseCriterion[];
  requireRationale?: boolean;
}
export interface WorkbenchRubricItem extends ReviewQueueItem {
  kind: "rubric";
  id: string;
  prompt?: string;
  response: RubricResponse;
  rubric: Rubric;
}
export type WorkbenchItem = WorkbenchPairItem | WorkbenchRubricItem;

export type WorkbenchDraft =
  | { kind: "pairwise"; value: Preference | null; rationale: string; criteriaValues: PairwiseCriteriaValues }
  | { kind: "rubric"; value: RubricScorerValue };

export type WorkbenchJudgment =
  | { itemId: string; kind: "pairwise"; decision: PairwiseDecision }
  | { itemId: string; kind: "rubric"; decision: RubricScorerDecision };

export function emptyWorkbenchDraft(item: WorkbenchItem): WorkbenchDraft;
/** A draft of the other kind counts as no draft. */
export function getWorkbenchCompletion(item: WorkbenchItem, draft: WorkbenchDraft | undefined): ReviewCompletion;
/** null while incomplete or invalid, or when the draft's kind doesn't match. */
export function getWorkbenchJudgment(item: WorkbenchItem, draft: WorkbenchDraft | undefined): WorkbenchJudgment | null;

export type HumanReviewWorkbenchProps = {
  label?: string; // default "Human review"
  items: readonly WorkbenchItem[];
  activeId: string | null;
  onActiveIdChange: (id: string, reason: ReviewNavigationReason) => void;
  statuses: ReviewStatuses;
  onSaveJudgment: (judgment: WorkbenchJudgment) => void | Promise<void>;
  onError?: (error: unknown, itemId: string) => void;
  onUndo?: (entry: ReviewUndoEntry) => void;
  blind?: boolean;
  showDiff?: boolean;
  shortcuts?: boolean | ReviewShortcuts;
  disabled?: boolean;
  submitting?: boolean;
  className?: string;
} & (
  | { flagged: readonly string[]; onFlaggedChange: (id: string, flagged: boolean) => void }
  | { flagged?: never; onFlaggedChange?: never }
) & ({ onSkip: (id: string) => void } | { onSkip?: never });

export function HumanReviewWorkbench(props: HumanReviewWorkbenchProps): React.JSX.Element;
```

Completion messages (exact copy). Each names what is still unanswered as a list joined "A", "A and B", "A, B and C", with the first letter capitalized, followed by " still needs an answer." for one part or " still need an answer." for more:
- Pair parts, in `getPairwiseCompletion`'s `missing` order: `criterion:<id>` → that criterion's `label`; `overall` → "the overall preference"; `rationale` → "the rationale".
- Rubric parts: the `label` of each id in `unscored`, in rubric order.
- Pair with criteria errors: "This pair's criteria are invalid, so it can't be saved."
- Rubric `invalid-rubric`: "This rubric is invalid, so it can't be saved."
- Rubric `invalid-answers`: "Some answers don't fit this rubric. Change them to save."
- Any other `kind` (untyped data): "This item's kind isn't supported, so it can't be saved." and the item renders that text in a `role="alert"` paragraph instead of a judgment component.

- [ ] **Step 1: Write the failing helper tests** in `tests/unit/human-review-workbench.test.tsx`, using small inline items (a pair with one required criterion labelled "Accuracy", a rubric with a required numeric criterion "Clarity" 1 to 5 and a required boolean "Cites a source" mapped `{ true: 1, false: 0 }`):

```tsx
describe("getWorkbenchCompletion", () => {
  it("names every missing pair answer in order", () => {
    expect(getWorkbenchCompletion({ ...pair, requireRationale: true }, undefined)).toEqual({
      complete: false,
      message: "Accuracy, the overall preference and the rationale still need an answer.",
    });
  });
  it("uses the singular for one missing answer", () => {
    const draft = { kind: "pairwise", value: null, rationale: "", criteriaValues: { accuracy: "a" } } as const;
    expect(getWorkbenchCompletion(pair, draft)).toEqual({
      complete: false,
      message: "The overall preference still needs an answer.",
    });
  });
  it("names unscored required rubric criteria by label", () => {
    expect(getWorkbenchCompletion(rubricItem, undefined)).toEqual({
      complete: false,
      message: "Clarity and Cites a source still need an answer.",
    });
  });
  it("rejects invalid pair criteria and an invalid rubric", () => {
    // pair with two criteria sharing id "accuracy"; rubric whose numeric max equals min
    expect(getWorkbenchCompletion(duplicateCriteriaPair, undefined).complete).toBe(false);
    expect(getWorkbenchCompletion(duplicateCriteriaPair, undefined)).toMatchObject({
      message: "This pair's criteria are invalid, so it can't be saved.",
    });
    expect(getWorkbenchCompletion(invalidRubricItem, undefined)).toMatchObject({
      message: "This rubric is invalid, so it can't be saved.",
    });
  });
  it("treats a draft of the other kind as no draft", () => {
    expect(getWorkbenchCompletion(rubricItem, completePairDraft).complete).toBe(false);
    expect(getWorkbenchJudgment(rubricItem, completePairDraft)).toBeNull();
  });
});

describe("getWorkbenchJudgment", () => {
  it("wraps getPairwiseDecision with the item id and kind", () => {
    expect(getWorkbenchJudgment(pair, completePairDraft)).toEqual({
      itemId: pair.id,
      kind: "pairwise",
      decision: getPairwiseDecision({ ...completePairDraft, criteria: pair.criteria, responseA: pair.responseA, responseB: pair.responseB }),
    });
  });
  it("wraps getRubricScorerDecision with the response id", () => {
    const judgment = getWorkbenchJudgment(rubricItem, completeRubricDraft);
    expect(judgment).toMatchObject({ itemId: rubricItem.id, kind: "rubric" });
    expect(judgment?.decision).toMatchObject({ responseId: rubricItem.response.id, rubricId: rubricItem.rubric.id });
  });
  it("returns null while incomplete", () => {
    expect(getWorkbenchJudgment(pair, emptyWorkbenchDraft(pair))).toBeNull();
  });
});
```

- [ ] **Step 2: Run them and see them fail**

Run: `pnpm vitest run tests/unit/human-review-workbench.test.tsx`
Expected: FAIL, module not found.

- [ ] **Step 3: Implement the types and helpers** in `registry/evalcn/ui/human-review-workbench.tsx` with the MIT header (title line "Human Review Workbench, from evalcn") below `"use client"`.

- [ ] **Step 4: Run the helper tests**

Run: `pnpm vitest run tests/unit/human-review-workbench.test.tsx`
Expected: PASS.

- [ ] **Step 5: Write the failing component tests** in the same file, with a controlled harness that owns `activeId`, `statuses` (set to `completed` when `onSaveJudgment` resolves), `flagged`, and records `onSaveJudgment` calls. Items: `[pair, rubricItem]`.

```tsx
describe("HumanReviewWorkbench", () => {
  it("renders the matching judgment component, in embedded mode, inside one form", () => {
    // pair active: the radio group for the overall preference is present,
    // there is exactly one <form> and exactly one submit button,
    // named "Save and continue".
  });
  it("blocks an incomplete item with the helper's message", async () => {
    // click Save and continue on the pair with nothing chosen:
    // alert text "Item 1 is not complete: Accuracy and the overall preference still need an answer."
  });
  it("sends the judgment for the item it was started for and advances", async () => {
    // answer the pair, save: onSaveJudgment called once with
    // getWorkbenchJudgment(pair, draft); the rubric item becomes active.
  });
  it("keeps the draft and the active item when the save is rejected, and sends the same judgment again", async () => {
    // onSaveJudgment rejects once: the pair stays active, the chosen
    // preference is still checked, the alert reads "Item 1 was not saved. ..."
    // A second save calls onSaveJudgment with an equal judgment.
  });
  it("asks before leaving an unsaved draft, never while that item is saving, and Discard clears the draft", async () => {
    // choose a preference, press Next item: alertdialog appears.
    // Discard changes: rubric item active; back on the pair nothing is checked.
    // Then choose again, save with a pending promise, press Next item while
    // in flight: no alertdialog, and the preference is still checked when
    // you come back after the save resolves.
  });
  it("does not ask after a successful save", async () => {
    // save the pair, go Previous, then Next: no alertdialog.
  });
  it("ignores a stale draft when an item changes kind under the same id", async () => {
    // answer the pair (id "x"), then the consumer replaces item "x" with a
    // rubric item: the rubric renders unscored and Save shows its
    // incomplete message; onSaveJudgment is never called.
  });
  it("hides response labels when blind", () => {
    // blind: neither response's label text is in the document.
  });
  it("shows an unsupported kind as an alert", () => {
    // an item with kind "matrix" cast through unknown renders
    // "This item's kind isn't supported, so it can't be saved." in role="alert".
  });
  it("has no axe violations", async () => {});
});
```

Each comment states the assertion the test makes. Use `@testing-library/user-event` and the `deferred()` pattern from `tests/unit/review-queue.test.tsx`.

- [ ] **Step 6: Write the type contract** in `tests/unit/human-review-workbench.types.test.tsx`:

```tsx
// @ts-expect-error flagged without onFlaggedChange
<HumanReviewWorkbench {...base} flagged={[]} />;
// @ts-expect-error onFlaggedChange without flagged
<HumanReviewWorkbench {...base} onFlaggedChange={() => {}} />;
// @ts-expect-error mode is not a Workbench prop
<HumanReviewWorkbench {...base} mode="embedded" />;
// @ts-expect-error a pair item needs responseB
const badPair: WorkbenchItem = { kind: "pairwise", id: "p", responseA: { id: "a", content: "" } };
// @ts-expect-error a rubric item needs its rubric
const badRubric: WorkbenchItem = { kind: "rubric", id: "r", response: { id: "x", content: "" } };
```

plus one valid render with flags and skip, and one without either.

- [ ] **Step 7: Implement `HumanReviewWorkbench`**

Drafts live in `useState<ReadonlyMap<string, WorkbenchDraft>>` and the ids changed since their last successful save in `useState<ReadonlySet<string>>` (a Map and a Set, never plain objects, so ids like `"constructor"` are safe). Pass to `ReviewQueue`: `getCompletion` from `getWorkbenchCompletion`; `onComplete` builds the judgment with `getWorkbenchJudgment`, awaits `onSaveJudgment`, then removes the id from the changed set; `isDirty` reads the changed set; `onDraftDiscard` removes the draft and the id; every other prop passes through. `renderItem` renders `PairwiseCompare mode="embedded"` (with `title`, `prompt`, `blind`, `showDiff`, `requireRationale` and the criteria trio only when the item has criteria) or `RubricScorer mode="embedded"` (with `prompt` and `response`), both with `showValidation={context.showValidation}` and `disabled={context.disabled}`.

- [ ] **Step 8: Run the Workbench tests and the full check**

Run: `pnpm vitest run tests/unit/human-review-workbench.test.tsx tests/unit/human-review-workbench.types.test.tsx && pnpm typecheck`
Expected: PASS.

- [ ] **Step 9: Commit**

```bash
git add registry/evalcn/ui/human-review-workbench.tsx tests/unit/human-review-workbench.test.tsx tests/unit/human-review-workbench.types.test.tsx
git commit -m "feat(workbench): add Human Review Workbench block with completion and judgment helpers"
```

---

### Task 3: Workbench registry item and install checks

**Files:**
- Modify: `registry.json`
- Create: `scripts/smoke/human-review-workbench.tsx`
- Create: `tests/unit/registry-items.test.ts`

**Interfaces:**
- Consumes: `HumanReviewWorkbench`, `WorkbenchItem`, `WorkbenchJudgment` from Task 2.
- Produces: the `human-review-workbench` registry item.

- [ ] **Step 1: Write the failing test** `tests/unit/registry-items.test.ts`, reading `registry.json` and each listed file from disk with `node:fs`:

```ts
it("resolves every relative import of an item's files inside that item", () => {
  // for each item, for each file: every `from "./x"` specifier maps to
  // registry/evalcn/ui/x.ts or x.tsx, and that path is in the same item's files.
});
it("gives every item a meta.since version", () => {
  // item.meta?.since matches /^\d+\.\d+\.\d+$/
  // pairwise-compare "0.1.0", rubric-scorer "0.2.0",
  // review-queue "0.3.0", human-review-workbench "0.3.0"
});
it("installs every file under @components/evalcn/ with the file's own name", () => {
  // target === `@components/evalcn/${basename(path)}`
});
it("lists the block as a registry:block with the diff dependency", () => {
  // type "registry:block", dependencies ["diff@^9.0.0"], registryDependencies ["utils"]
});
```

- [ ] **Step 2: Run it and see it fail**

Run: `pnpm vitest run tests/unit/registry-items.test.ts`
Expected: FAIL (no block item, no `meta`).

- [ ] **Step 3: Edit `registry.json`**

Add `"meta": { "since": "<version>" }` to each existing item with the versions above. Add the block item after `review-queue`: `name` "human-review-workbench", `type` "registry:block", `title` "Human Review Workbench", `author` "evalcn", a one-sentence `description`, the dependencies above, `categories` `["evaluation", "human-review", "ai"]`, `meta.since` "0.3.0", and `files` in this order: its own file, then `review-queue.tsx`, `review-queue-state.ts`, `pairwise-compare.tsx`, `rubric-scorer.tsx`, `rubric-scorer-scoring.ts`, each with `type` "registry:component" and the same `target` its own item uses.

- [ ] **Step 4: Write the smoke template** `scripts/smoke/human-review-workbench.tsx`, a `"use client"` default export `HumanReviewWorkbenchSmoke` that imports from `@/registry/evalcn/ui/human-review-workbench`, holds one pair and one rubric item inline, and wires every controlled prop with `useState`, so `tsc` checks the public types in the fresh app.

- [ ] **Step 5: Run the tests and the registry build**

Run: `pnpm vitest run tests/unit/registry-items.test.ts && pnpm registry:build && node -e "const r=require('./public/r/human-review-workbench.json');console.log(r.files.length, r.meta)"`
Expected: PASS, then `6 { since: '0.3.0' }`.

- [ ] **Step 6: Run the smoke install**

Run: `pnpm smoke` (or `EVALCN_SMOKE_OFFLINE_INIT=1 pnpm smoke` where ui.shadcn.com is unreachable)
Expected: ends with `[smoke] PASS: installed pairwise-compare rubric-scorer review-queue human-review-workbench ...`.

- [ ] **Step 7: Commit**

```bash
git add registry.json scripts/smoke/human-review-workbench.tsx tests/unit/registry-items.test.ts
git commit -m "feat(registry): publish human-review-workbench block and add meta.since to every item"
```

---

### Task 4: Workbench fixtures, harness and Playwright spec

**Files:**
- Create: `fixtures/workbench-items.ts`
- Create: `app/examples/human-review-workbench-example.tsx`
- Modify: `app/examples/[slug]/page.tsx`
- Create: `tests/e2e/human-review-workbench.spec.ts`

**Interfaces:**
- Consumes: Task 2's exports; `createFakeReviewBackend` from `fixtures/fake-review-backend.ts`.
- Produces:
  - `workbenchMetadata` (`{ source: "synthetic", note: string }`), `workbenchRubric: Rubric`, `workbenchItems: readonly WorkbenchItem[]` (ids `wb-pair-1`, `wb-pair-2`, `wb-pair-3`, `wb-rubric-1`, `wb-rubric-2`, in that order).
  - Route `/examples/human-review-workbench` with query `width`, `theme`, `state=fresh|finished`, `fail=<item id>` (unknown values 404, as the other slugs do).

- [ ] **Step 1: Write the fixtures**

Three pairs, all short and plainly invented, `wb-pair-2` with one required criterion. `workbenchRubric` (`id` "synthetic-answer-quality-v1", `label` "Answer quality (synthetic)"): a required numeric "clarity" 1 to 5 higher-is-better with anchors at 1 and 5, a required boolean "cites-source" mapped `{ true: 1, false: 0 }`, and an optional numeric "tone" 1 to 3. Both rubric items use it with different responses. The file's doc comment says every item is synthetic.

- [ ] **Step 2: Write the harness** `app/examples/human-review-workbench-example.tsx`

Mirror `app/examples/review-queue-example.tsx`: a client component owning `activeId`, `statuses`, `flagged`, wiring `onSkip` and `onUndo` (clearing a skipped status on undo), saving through `createFakeReviewBackend({ delayMs: 80, failIds })`, and printing saved judgments as JSON in `<pre data-testid="saved-judgments">`. A `data-hydrated` attribute on the container lets tests wait for hydration. `state=finished` starts every item `completed`.

- [ ] **Step 3: Add the slug** to `app/examples/[slug]/page.tsx`: `"human-review-workbench"` in `slugs` and `titles`, a `WorkbenchPage` like `ReviewQueuePage`, and the query parameters in the file's header comment.

- [ ] **Step 4: Write the spec** `tests/e2e/human-review-workbench.spec.ts`, following `tests/e2e/review-queue.spec.ts` for keyboard helpers and axe setup:

```ts
test("completes three pairs and two rubric items from the keyboard", async ({ page }) => {
  // 320px container. Tab and arrow keys only, no mouse. For each pair choose
  // a preference (and the criterion on wb-pair-2), for each rubric item
  // answer clarity and cites-source; save with Ctrl+Enter or the button by
  // keyboard. Finally "5 of 5 completed" and "All items reviewed." show, and
  // saved-judgments holds five entries whose itemId order is the fixture
  // order and whose kinds are pairwise x3 then rubric x2.
});
test("keeps the draft and the item after a rejected save, then saves on retry", async ({ page }) => {
  // fail=wb-rubric-1: answer it, save; the alert says it was not saved, the
  // region is still "Item 4 of 5" and the answers are still selected.
  // saved-judgments has no wb-rubric-1 entry.
});
test("has no axe violations in light and dark themes", async ({ page }) => {
  // fresh and finished states, theme=light and theme=dark.
});
```

- [ ] **Step 5: Run the spec**

Run: `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome pnpm e2e tests/e2e/human-review-workbench.spec.ts --trace off`
Expected: all PASS in Chromium.

- [ ] **Step 6: Commit**

```bash
git add fixtures/workbench-items.ts app/examples/human-review-workbench-example.tsx "app/examples/[slug]/page.tsx" tests/e2e/human-review-workbench.spec.ts
git commit -m "test(workbench): add synthetic fixtures, example harness and Playwright spec"
```

---

### Task 5: Workbench docs page

**Files:**
- Create: `components/demos/human-review-workbench-demo.tsx`
- Modify: `app/docs/content.tsx`
- Modify: `app/page.tsx`
- Modify: `README.md`
- Test: `tests/unit/human-review-workbench.test.tsx` (one demo test)

**Interfaces:**
- Consumes: Task 2's exports, Task 4's fixtures.
- Produces: `HumanReviewWorkbenchDemo()`, and a `"human-review-workbench"` entry in `componentDocs`.

- [ ] **Step 1: Write the failing demo test**

```tsx
it("renders the docs demo on synthetic items, saying they are synthetic", () => {
  render(<HumanReviewWorkbenchDemo />);
  expect(screen.getByText(/synthetic/i)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Save and continue" })).toBeInTheDocument();
});
```

- [ ] **Step 2: Run it and see it fail**

Run: `pnpm vitest run tests/unit/human-review-workbench.test.tsx -t "docs demo"`
Expected: FAIL, module not found.

- [ ] **Step 3: Write the demo** on `workbenchItems`, with a deterministic in-memory save (no fake delay needed beyond the backend's), a list of saved judgments below it, and a line saying the items are synthetic.

- [ ] **Step 4: Add the docs entry** with every `ComponentDoc` field: install command `pnpm dlx shadcn@4.24.0 add http://localhost:3000/r/human-review-workbench.json` and a note naming the six files it writes and the `diff` dependency; usage code for a consumer that saves judgments to its own endpoint; props table for every prop in `HumanReviewWorkbenchProps`; types block with `WorkbenchItem`, `WorkbenchDraft` and `WorkbenchJudgment`; keyboard rows (Review Queue's rows plus the embedded components' choice keys); accessibility notes; limitations (drafts live in the block, only pairs and rubrics, span tagging arrives with v0.5, no `mode` with the reason from the rulings, the files-not-registryDependencies ruling).

- [ ] **Step 5: Add the landing entry** "Human Review Workbench" (`status: "preview"`, `href: "/docs/human-review-workbench"`, summary "Pairs and rubrics in one queue, with one save button.") to the "Public launch" release in `app/page.tsx`, and a README line in the same form as the Review Queue line.

- [ ] **Step 6: Run the checks**

Run: `pnpm check`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add components/demos/human-review-workbench-demo.tsx app/docs/content.tsx app/page.tsx README.md tests/unit/human-review-workbench.test.tsx
git commit -m "docs(workbench): add Human Review Workbench page, demo and landing entry"
```

---

### Task 6: Docs pattern (renderer, motion, app responsibilities, Pairwise and Rubric states)

**Files:**
- Modify: `app/docs/content.tsx`
- Modify: `app/docs/[slug]/page.tsx`
- Create: `fixtures/states.ts`
- Create: `components/demos/states/pairwise-compare-states.tsx`
- Create: `components/demos/states/rubric-scorer-states.tsx`
- Test: `tests/unit/docs-states.test.tsx`

**Interfaces:**
- Produces, in `app/docs/content.tsx`:

```ts
export interface StateDoc {
  /** Unique within the page; used in the heading id. */
  id: string;
  title: string;
  description: ReactNode;
  example: ReactNode;
}
// added to ComponentDoc:
states?: readonly StateDoc[];
motion: ReactNode;
appResponsibilities: readonly ReactNode[];
```

  Demo exports: `PairwiseEmptyResponseState`, `PairwiseInvalidCriteriaState`, `PairwiseRejectedSubmitState`, `PairwiseNarrowState`, `PairwiseBlindState`, `RubricInvalidRubricState`, `RubricRejectedSubmitState`, `RubricProvisionalResultState`, `RubricReadOnlyResultState`, `RubricNarrowState`.

- [ ] **Step 1: Write the failing tests** in `tests/unit/docs-states.test.tsx`:

```tsx
it.each([
  ["PairwiseEmptyResponseState", /no text/i],          // the empty response's placeholder text
  ["PairwiseInvalidCriteriaState", /share the id/i],    // the duplicate-id alert
  ["PairwiseBlindState", /Response A/],                 // neutral names only
  ["RubricInvalidRubricState", /invalid/i],             // the rubric's alert
  ["RubricProvisionalResultState", /provisional/i],
  ["RubricReadOnlyResultState", /aggregate/i],
])("%s renders its state", (name, text) => {
  render(<StateComponents[name] />);
  expect(screen.getAllByText(text).length).toBeGreaterThan(0);
});
it("shows the error after a rejected submit, and keeps the answer", async () => {
  // PairwiseRejectedSubmitState: choose a preference, submit, then an alert
  // appears and the choice is still checked. Same for RubricRejectedSubmitState
  // with its answers.
});
it("puts the narrow examples in a 320px container", () => {
  // the wrapper's inline style width is "320px" for both narrow states.
});
it("has no axe violations in any state", async () => {});
it("gives every docs page a motion note and an app-responsibilities list", () => {
  // for each slug: doc.motion is set and doc.appResponsibilities.length >= 3
});
```

Before writing the text matchers, read each component's actual copy for these states (the empty-response placeholder, the duplicate-criterion alert, the provisional text) and use it verbatim.

- [ ] **Step 2: Run them and see them fail**

Run: `pnpm vitest run tests/unit/docs-states.test.tsx`
Expected: FAIL, modules not found.

- [ ] **Step 3: Write `fixtures/states.ts`** with only what existing fixtures lack: a pair whose criteria share an id, and a fully answered `supportReplyRubric` value for the read-only result. The empty response reuses `edge-empty` from `fixtures/edge-cases.ts`; the invalid rubric reuses `invalidRubric`; the provisional result reuses `rubricFixtures[0].partialValue`. The file says its data is synthetic.

- [ ] **Step 4: Write the state demos.** Each is a small `"use client"` component holding its own state. Rejected-submit demos use an `onSubmit` that rejects after a short delay with a plain `Error`, and say in a line above the component that submitting will fail on purpose. Narrow demos wrap the component in `<div style={{ width: "320px", maxWidth: "100%" }}>`.

- [ ] **Step 5: Render the new fields** in `app/docs/[slug]/page.tsx`:
  - A "States" section after "Example", listed in "On this page" only when `doc.states` is set. Each state is an `<h3>` (id `state-<id>`), its description, then its example.
  - In the Accessibility section, after the existing list: an `<h3>` "Motion" with `doc.motion` in a paragraph, then an `<h3>` "What your app still has to do" with `doc.appResponsibilities` as a list.

- [ ] **Step 6: Fill the fields** for all four pages:
  - `motion`: "This component doesn't animate." for every page (no registry file uses transitions).
  - `appResponsibilities`, at least: keep model identities out of the browser when a review must be truly blind (hiding a label isn't a security boundary; Pairwise Compare and the Workbench); give each component its own title when several share a page; set the page language with `<html lang>`; for Review Queue and the Workbench, persist statuses and judgments, and decide what undoing a persisted save means.
  - `states` for Pairwise Compare (empty response, invalid criteria, rejected submit, narrow, blind) and Rubric Scorer (invalid rubric, rejected submit, provisional result, read-only result, narrow).

- [ ] **Step 7: Run the checks and look at a page**

Run: `pnpm check`, then `pnpm build && pnpm start` and fetch `/docs/pairwise-compare` and `/docs/rubric-scorer` with `curl -s` to confirm the "States", "Motion" and "What your app still has to do" headings render.
Expected: PASS; all three headings present on both pages.

- [ ] **Step 8: Commit**

```bash
git add app/docs/content.tsx "app/docs/[slug]/page.tsx" fixtures/states.ts components/demos/states tests/unit/docs-states.test.tsx
git commit -m "docs: add states, motion notes and app responsibilities to component pages"
```

---

### Task 7: Review Queue and Workbench states

**Files:**
- Create: `components/demos/states/review-queue-states.tsx`
- Create: `components/demos/states/human-review-workbench-states.tsx`
- Modify: `app/docs/content.tsx`
- Modify: `tests/unit/docs-states.test.tsx`

**Interfaces:**
- Consumes: `StateDoc` from Task 6; `reviewQueueFixtures`, `reviewQueueStatusFixtures` from `fixtures/review-items.ts`; `workbenchItems` from Task 4; `createFakeReviewBackend`.
- Produces: `ReviewQueueEmptyState`, `ReviewQueueInvalidState`, `ReviewQueueRejectedSaveState`, `ReviewQueueFinishedState`, `ReviewQueueNarrowState`, `WorkbenchRejectedSaveState`, `WorkbenchFinishedState`, `WorkbenchNarrowState`.

- [ ] **Step 1: Write the failing tests** (extend `tests/unit/docs-states.test.tsx`):

```tsx
it.each([
  ["ReviewQueueEmptyState", /no items/i],               // the queue's empty text, verbatim
  ["ReviewQueueInvalidState", /share the id/i],
  ["ReviewQueueFinishedState", /All items reviewed\./],
  ["WorkbenchFinishedState", /All items reviewed\./],
])("%s renders its state", (name, text) => { /* as in Task 6 */ });
it("keeps the active item after a rejected save in the queue and the Workbench", async () => {
  // answer the first item, save; the alert "Item 1 was not saved. ..." shows
  // and the region is still "Item 1 of N".
});
```

- [ ] **Step 2: Run them and see them fail**

Run: `pnpm vitest run tests/unit/docs-states.test.tsx`
Expected: the new cases FAIL.

- [ ] **Step 3: Write the demos.** Rejected-save demos use `createFakeReviewBackend` with the first item's id in `failIds` and say above the component that saving that item fails on purpose. The invalid state passes the first fixture item twice. Finished states start every status `completed`.

- [ ] **Step 4: Add `states`** to the Review Queue page (empty, invalid configuration, rejected save, finished, narrow) and the Workbench page (rejected save, finished, narrow).

- [ ] **Step 5: Run the checks**

Run: `pnpm check`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add components/demos/states app/docs/content.tsx tests/unit/docs-states.test.tsx
git commit -m "docs: add Review Queue and Workbench states"
```
