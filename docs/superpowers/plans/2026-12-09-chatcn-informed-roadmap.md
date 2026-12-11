# evalcn Roadmap and Review Queue Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship evalcn's remaining roadmap (v0.3 to v0.5) with the functionality a mature commercial kit offers for human evaluation, built clean-room and held to evalcn's stricter integrity rules. Part B covers the next work package, Review Queue, task by task.

**Architecture:** Each component is one self-contained registry item under `registry/evalcn/ui/`, with pure logic split into a sibling `*-state.ts` or `*-scoring.ts` file where it's worth testing on its own. Judgment components run in form or embedded mode. Container components (Review Queue, the Workbench block) own the single form and compose embedded judgment components through render props. Every behavior borrowed from chatcn arrives as a functional requirement from `docs/research/2026-12-09-chatcn-teardown.md`. No chatcn code, prose or fixtures are used.

**Tech Stack:** React 19, strict TypeScript, Next.js 15 App Router, Tailwind CSS v4 with shadcn tokens, native HTML first (Base UI only where native can't do the job), Vitest with Testing Library and jest-axe, Playwright with @axe-core/playwright, the shadcn CLI 4.24 registry build, pnpm.

**Spec:** `AGENTS.md` (binding rules) and `docs/research/2026-12-09-chatcn-teardown.md` (the functional teardown this plan argues from). When the two disagree, AGENTS.md wins. Section 5 of the teardown lists every such case.

## Global Constraints

- Clean room: no chatcn source, docs prose, demo content or fixtures enter the repo. Implementers don't install chatcn items, open `chatcn.dev/r/` files or read its bundles.
- Installable source in `registry/evalcn/`. Files install under `@components/evalcn/`. A published file's target path never changes.
- No installed file is shared between components. Each component exports its public types from its own file.
- Review Queue, Rubric Scorer, Evaluation Matrix, Model Leaderboard and Span Annotator take no runtime dependencies. Pairwise Compare may use `diff`.
- Shared props: `mode?: "form" | "embedded"` (default `"form"`), `value`/`onValueChange`, `disabled`, `submitting` (form only), `showValidation` (embedded only), `onSubmit` and `onError` (form only), `get<Component>Completion()`, `get<Component>Decision()`. Deviate only with a documented reason.
- Props that can't work together fail to compile (discriminated unions, `never`).
- Missing data is `null`, never `0`, `""` or `NaN`, and renders as text such as "No result".
- Invalid configuration (duplicate or empty ids and the like) is rejected explicitly and visibly. It never produces an apparently valid result.
- Forms are never nested. When components are composed, the outer component owns the one form and submit.
- Single-character shortcuts are focus-scoped, remappable and can be turned off. They never intercept typing, IME composition or browser shortcuts.
- No color-only meaning. Layout responds to container width (`@container`), never viewport width. Light and dark themes come from consumer tokens.
- Model output is plain text. No `dangerouslySetInnerHTML`.
- Each component has one Playwright spec: keyboard-only completion, a 320px container, dark theme and axe. `pnpm smoke` installs every registry item into a fresh Next.js app.
- Registry JSON is generated with `shadcn build`, never edited by hand.
- Synthetic fixtures are labeled synthetic. No fabricated benchmark results.
- One work package per branch and pull request. Each package edits only the files it owns.

## Review Focus

Items 1 to 5 apply to Part B (Review Queue), and each one is pinned by a test in the task named. Item 6 applies to the WP-2 Workbench.

1. The item list changes while a save is in flight (the saved item is removed or reordered). Expected: when the save resolves, the queue advances only if the saved item is still active and still in the list. It doesn't crash, and any error stays keyed to the item id. Pinned in Task 3.
2. Two submits in a row on the same item (Enter in a field plus a click, or Ctrl+Enter twice). Expected: `onComplete` is called once. Pinned in Task 3.
3. A shortcut letter typed into an embedded rationale textarea, or arriving during IME composition, or with Ctrl, Alt or Meta held. Expected: no queue action, and the character reaches the field. Pinned in Task 6.
4. The queue unmounts while a save is pending. Expected: no state update after unmount and no navigation call. Pinned in Task 3.
5. Saving the last item. Expected: no advance, the progress text updates, and "All items reviewed" is announced only once every item is completed. Pinned in Task 3.
6. WP-2 Workbench. An in-flight save combined with the draft guard: navigating away from an item that is saving never prompts, and Discard never runs for a saving item.

---

# Part A: Roadmap

Every package below is its own branch and pull request, and goes through the 10-point release checklist in AGENTS.md before it ships. "From chatcn" lists the functional ideas each package takes from the teardown. "Not taken" lists the ones it rejects and why.

## WP-0: Teardown and plan (this branch)

Adds `docs/research/2026-12-09-chatcn-teardown.md` and this plan. No code.

## WP-1 (v0.3): Review Queue

Detailed in Part B.

From chatcn: every shortcut is also a visible button; progress lives in a polite live region; undo; flag and skip are separate controls; the finished queue gets its own designed state; picks made from the keyboard aren't animated.

Not taken: a fixed good/bad label set (the item is generic and judgment comes from `renderItem`); moving to the "next unlabeled" item (AGENTS.md says the queue advances only to the item after the one saved); shortcuts on by default.

## WP-2 (v0.3): Human Review Workbench block

A `registry:block` named `human-review-workbench` that installs `@components/evalcn/human-review-workbench.tsx` and declares `registryDependencies` on `review-queue`, `pairwise-compare` and `rubric-scorer`. Each item is either a pair or a single response with a rubric. The block keeps a draft per item id, renders the matching judgment component in embedded mode inside the queue's form, uses that component's completion helper as `getCompletion`, and in `onComplete` builds the payload with `getPairwiseDecision` or `getRubricScorerDecision` and passes `{ itemId, kind, decision }` to the consumer's `onSaveJudgment`. Items, statuses, flags and the active id stay controlled by the consumer.

From chatcn: one screen for queue, blind pairwise and scoring; flagged items easy to collect afterwards (the consumer reads `flagged`).

Not taken: sending items to a dataset (no data management in scope); span tagging (that arrives in v0.5 and joins the block then).

Acceptance: keyboard-only completion of a mixed queue of three pairs and two rubric items in the Playwright spec; a rejected save keeps both the draft and the active item; `pnpm smoke` installs the block and its three dependencies.

## WP-3 (v0.3 docs): Docs pattern upgrade

Applies to Pairwise Compare, Rubric Scorer and Review Queue in `app/docs/content.tsx`:

- A **States** example per page: empty, invalid configuration, error after a rejected submit, narrow container, finished, read-only where one exists. Each state is a fixture in `fixtures/`.
- A **Keyboard** table and a one-line **Motion** note ("This component doesn't animate" is a valid note).
- A "What your app still has to do" list in each page's accessibility notes: real blinding on the server, unique titles when several components share a page, page language.
- Generated plain-text docs: `app/llms.txt/route.ts`, `app/llms-full.txt/route.ts` and `app/docs/[slug]/md/route.ts` (or a `.md` rewrite in `next.config.ts`), all built from `componentDocs`, so docs have one source.
- `meta: { "since": "0.1.0" }` and so on for each item in `registry.json`.

Owner decision needed: the plain-text docs routes are new infrastructure, and AGENTS.md asks for minimal docs infrastructure. They're about 100 lines and have no dependencies.

## WP-4 (v0.4): Eval Matrix

Native `<table>`. Rows and columns have stable ids. Cells take `value: number | null`. Each column declares `format(value: number) => string`, `direction: "higher-is-better" | "lower-is-better"` and an optional `threshold: { value: number; label: string }`. `onCellSelect(rowId, columnId)` fires from a button in each selectable cell. Arrow keys move focus between cell buttons with a roving `tabIndex`, so the table is one tab stop and keeps native table semantics. A `null` cell renders "No result" and can't be selected unless `selectEmpty` is set. A cell under its threshold shows the threshold label as text as well as a tint.

From chatcn: missing values read as "no data" and never as zero; values that sort missing go last in both directions; the threshold reads in words; the row header stays put while columns scroll horizontally inside the container; a summary line names the range ("Scores from 0.42 to 0.91").

Not taken: the ARIA grid pattern (AGENTS.md says native table first); heat shading as the only signal; an isometric or decorative chart.

Pure helpers in `eval-matrix-state.ts`: `validateEvalMatrix(rows, columns, cells)` (duplicate or empty ids, cells pointing at unknown rows or columns, non-finite numbers rejected rather than coerced) and `sortEvalMatrixRows(rows, cells, columnId, direction)` with nulls last.

## WP-5 (v0.4): Model Leaderboard

Entries: `{ id, label, rank, sampleCount, metrics: Record<metricId, { value: number | null; interval: { lower: number; upper: number } | null }>, previousRank?: number | null }`. The component never computes a rank. `validateLeaderboard` rejects ranks that aren't a competition ranking of the supplied order (1, 2, 2, 4 is valid; 1, 2, 2, 3 and 0-based ranks are invalid) and says which entry broke it. Each metric declares `direction`, `format` and `label`. Sorting by a metric other than rank is a view-only reordering: missing values go last either way, and rank numbers don't change. Each row shows its sample count, and when counts differ, a note above the table says so with the range. A missing interval shows no whisker and the text "No interval". It's never drawn at zero width.

From chatcn: interval whiskers on one shared axis, drawn as a decorative SVG with every number also in text; ties marked in text ("2, tied"); rank change shown as an arrow, a number and a word, with "New" when there's no previous rank; each row named in full for screen readers.

Not taken: computing ranks from interval overlap, and any wording that implies a statistical significance claim. The docs say plainly that ranking method and significance are the consumer's responsibility.

## WP-6 (v0.5): Span Annotator

Spans: `{ id, start, end, quote, revision, tagId }` in UTF-16 code units, start inclusive and end exclusive. `validateSpans(text, revision, spans)` rejects non-integers, out-of-range or empty spans, `text.slice(start, end) !== quote`, stale revisions and overlaps, each with its reason. The source text is rendered exactly, with no trim or normalization. Mouse selection is snapped to grapheme boundaries with `Intl.Segmenter` (native, no dependency). Keyboard path: a focusable "Select text" mode where arrow keys step by word (`Intl.Segmenter` with word granularity), Shift plus arrow extends, and Enter opens the tag picker. Each tag has a non-color marker (underline style plus a short text code) and hidden text naming the tag around each span.

From chatcn: tags differ by underline shape as well as tint; a whole-sentence shortcut for keyboard users (sentence granularity from the same segmenter); hidden text naming the tag.

Not taken: trimming whitespace at selection edges by default. It changes what the reviewer selected. If wanted later, it'd be an opt-in that still reports the exact quote.

## WP-7: Backlog proposals (each needs the owner's go-ahead)

In suggested order, with the teardown's evidence for demand:

1. **Score Delta.** A value against a baseline: `share` versus `number`, `direction`, a hidden "better", "worse" or "unchanged", and `null` baseline shown as "No baseline". Small, and reused by the matrix and leaderboard.
2. **Expected / Actual.** A structural comparison of JSON values or strings. Key order is ignored. Rows read Different, Missing or Not expected as text in a real table with row headers. The verdict is words, not red and green.
3. **Rubric Builder.** Edits the `Rubric` type that Rubric Scorer already consumes, and runs the same `validateRubric`. Weights show as shares of the total. An optional `onTest(rubric, sample)` returns per-criterion results; a rejection's message shows in an alert.
4. **Confidence Rating.** A reviewer's confidence in their own judgment, as an embedded-mode judgment component that composes into the queue. chatcn's "low confidence" marks the model's uncertainty, which is a different job and not proposed.
5. **Eval Run Summary.** Pass rate, mean score and case counts against an optional baseline. Figures that aren't supplied are never guessed (duration in particular). Could fold into the matrix.
6. **Response Feedback.** Thumbs up or down with reasons after a thumbs down, as a lightweight judgment component.
7. **Multi-response Compare.** Three or four responses. It would be a new component, not a Pairwise Compare option, because the decision payload changes shape.
8. Later candidates: confusion matrix, calibration chart, run diff.

Out of scope for good: dataset editing, traces to dataset, playgrounds, prompt versioning, any chat, voice or media surface, a paid registry.

---

# Part B: Review Queue (WP-1)

**Branch:** `claude/review-queue` (or whatever name the owner prefers), off `main` after WP-0 merges.

## File structure

| File | Responsibility |
| --- | --- |
| `registry/evalcn/ui/review-queue-state.ts` (create) | Public types and pure helpers: validation, progress, neighbor lookup, shortcut resolution and matching. No React. |
| `registry/evalcn/ui/review-queue.tsx` (create) | The `ReviewQueue` component. Re-exports the public types. |
| `tests/unit/review-queue-state.test.ts` (create) | Unit tests for the pure helpers. |
| `tests/unit/review-queue.test.tsx` (create) | Behavior tests for the component. |
| `tests/unit/review-queue.types.test.tsx` (create) | Compile-time prop contract (`@ts-expect-error`). |
| `fixtures/review-items.ts` (create) | Synthetic review items and statuses, labeled synthetic. |
| `fixtures/fake-review-backend.ts` (create) | A deterministic fake save for the demo and example: resolves after a delay, or rejects when the item id is in a fail set. |
| `components/demos/review-queue-demo.tsx` (create) | Docs demo. |
| `app/examples/review-queue-example.tsx` (create) | Bare Playwright harness. |
| `app/examples/[slug]/page.tsx` (modify) | Add the `review-queue` slug and its query parameters. |
| `app/docs/content.tsx` (modify) | Add the `review-queue` docs record. |
| `registry.json` (modify) | Add the `review-queue` item with both files. |
| `scripts/smoke/review-queue.tsx` (create) | Smoke template that imports `@/registry/evalcn/ui/review-queue`. |
| `tests/e2e/review-queue.spec.ts` (create) | The one Playwright spec. |
| `app/page.tsx`, `README.md` (modify) | Landing roadmap and README status. |

Both registry files carry the same MIT header as the Rubric Scorer files. In `review-queue.tsx` the header goes below `"use client"`. In `review-queue-state.ts` the file opens with `export {};` above the header, as `rubric-scorer-scoring.ts` does.

## Decisions this plan fixes

- **No `mode` prop.** The queue is a container that owns the one form, so `mode`, `value`, `onValueChange`, `showValidation` and `onSubmit` don't apply. The docs say so. The judgment payload belongs to the embedded component, so there's no `getReviewQueueDecision`.
- **Controlled state:** `items`, `activeId`, `statuses` and (if used) `flagged`. The queue holds only transient state: the in-flight set, per-item error messages, which items have shown validation, the undo stack and a pending draft confirmation.
- **Advance rule:** after a successful save of item X, and only if X is still the active item, the queue calls `onActiveIdChange(itemAfterX, "advance")`, where `itemAfterX` is the next entry in `items` order whatever its status. If X is last, nothing moves. It also requires that the active item never changed while the save was in flight, whether the reviewer or the consumer changed it.
- **Draft protection:** if `isDirty(activeItem)` is true, navigation by next, previous, select, skip or undo first shows an inline confirmation (`role="alertdialog"`, not modal) with two buttons: "Keep editing", which gets focus, and "Discard changes". Discard calls `onDraftDiscard?.(itemId)` and then carries out the navigation. Advancing after a save never asks. Leaving an item whose save is in flight never asks, because that draft is the one being saved, and Discard never runs for it.
- **Undo:** a local stack of up to 50 records. Undoing a navigation calls `onActiveIdChange(previousId, "undo")`. Undoing a flag calls `onFlaggedChange(itemId, previousFlagged)`. Undoing a skip or a completion calls `onUndo({ itemId, action })` and moves back to that item. The queue never assumes the consumer reverted anything. `onUndo` is also called for navigation and flag undos, for the record.
- **Shortcuts:** off unless `shortcuts` is `true` or an object. Defaults are `{ next: "j", previous: "k", skip: "s", flag: "f", undo: "z" }`. An object overrides per action, and `null` turns one action off. Matching is case-insensitive. Keys pressed with Ctrl, Alt or Meta, during IME composition, after `defaultPrevented`, or with focus in an `input`, `textarea`, `select` or `[contenteditable]` element never match. The listener sits on the queue root, so focus has to be inside. Ctrl+Enter or Cmd+Enter submits from anywhere in the form, as Pairwise Compare does.
- **Accessible structure:** `<section aria-labelledby>` with an `<h2>` holding `label`, and the form named by the same heading. A toolbar of native buttons: Previous, Next, Skip, Flag (`aria-pressed`), Undo. The item region holds `renderItem` output. A submit button reads "Save and continue", or "Saving…" while that item's save is in flight. An item list sits in a `<details>` element whose summary reads "All items (N)", with one button per item named like "Item 3: completed, flagged" and `aria-current="true"` on the active one. Progress text reads like "3 of 10 completed, 1 skipped, 2 flagged" and sits in a polite live region along with save confirmations. Errors use `role="alert"`.

## Task 1: Pure state module

**Files:**
- Create: `registry/evalcn/ui/review-queue-state.ts`
- Test: `tests/unit/review-queue-state.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type ReviewItemStatus = "pending" | "completed" | "skipped";
  export interface ReviewQueueItem { readonly id: string }
  export type ReviewStatuses = Readonly<Record<string, ReviewItemStatus | undefined>>;
  export type ReviewNavigationReason = "next" | "previous" | "select" | "skip" | "advance" | "undo";
  export type ReviewUndoAction = "navigate" | "skip" | "flag" | "complete";
  export interface ReviewUndoEntry { itemId: string; action: ReviewUndoAction }
  export type ReviewShortcutAction = "next" | "previous" | "skip" | "flag" | "undo";
  export type ReviewShortcuts = Readonly<Partial<Record<ReviewShortcutAction, string | null>>>;
  export type ResolvedReviewShortcuts = Readonly<Record<ReviewShortcutAction, string | null>>;
  export const DEFAULT_REVIEW_SHORTCUTS: Readonly<Record<ReviewShortcutAction, string>>;
  export type ReviewQueueConfigError =
    | { type: "invalid-item-id"; index: number }
    | { type: "duplicate-item-id"; itemId: string }
    | { type: "unknown-active-id"; activeId: string }
    | { type: "invalid-shortcut"; action: ReviewShortcutAction }
    | { type: "duplicate-shortcut"; key: string; actions: readonly ReviewShortcutAction[] };
  export interface ReviewQueueCompletion {
    complete: boolean; total: number; completed: number; skipped: number; pending: number;
  }
  export function getItemStatus(statuses: ReviewStatuses, id: string): ReviewItemStatus;
  export function validateReviewQueue(input: {
    items: readonly ReviewQueueItem[]; activeId: string | null; shortcuts?: boolean | ReviewShortcuts;
  }): readonly ReviewQueueConfigError[];
  export function getReviewQueueCompletion(input: {
    items: readonly ReviewQueueItem[]; statuses: ReviewStatuses;
  }): ReviewQueueCompletion;
  export function adjacentItemId(
    items: readonly ReviewQueueItem[], fromId: string, step: 1 | -1
  ): string | null;
  export function resolveReviewShortcuts(
    shortcuts: boolean | ReviewShortcuts | undefined
  ): ResolvedReviewShortcuts | null;
  export function isTextEntryTarget(target: EventTarget | null): boolean;
  export function matchReviewShortcut(
    event: Pick<KeyboardEvent, "key" | "ctrlKey" | "altKey" | "metaKey" | "isComposing" | "defaultPrevented" | "target">,
    shortcuts: ResolvedReviewShortcuts
  ): ReviewShortcutAction | null;
  ```

- [ ] **Step 1: Write the failing tests**

```ts
describe("validateReviewQueue", () => {
  it("accepts unique ids and a known active id", () => {
    expect(validateReviewQueue({ items: [{ id: "a" }, { id: "b" }], activeId: "b" })).toEqual([]);
  });
  it("rejects blank and duplicate ids and an unknown active id, in that order", () => {
    expect(
      validateReviewQueue({ items: [{ id: "a" }, { id: " " }, { id: "a" }], activeId: "zz" })
    ).toEqual([
      { type: "invalid-item-id", index: 1 },
      { type: "duplicate-item-id", itemId: "a" },
      { type: "unknown-active-id", activeId: "zz" },
    ]);
  });
  it("accepts a null active id", () => {
    expect(validateReviewQueue({ items: [{ id: "a" }], activeId: null })).toEqual([]);
  });
  it("rejects an empty shortcut and two actions on one key, ignoring case", () => {
    expect(
      validateReviewQueue({ items: [], activeId: null, shortcuts: { next: "", flag: "J" } })
    ).toEqual([
      { type: "invalid-shortcut", action: "next" },
    ]);
    expect(
      validateReviewQueue({ items: [], activeId: null, shortcuts: { skip: "J" } })
    ).toEqual([{ type: "duplicate-shortcut", key: "j", actions: ["next", "skip"] }]);
  });
});

describe("getReviewQueueCompletion", () => {
  it("counts a missing status as pending and is complete only when every item is completed", () => {
    const items = [{ id: "a" }, { id: "b" }, { id: "c" }];
    expect(getReviewQueueCompletion({ items, statuses: { a: "completed", b: "skipped" } })).toEqual({
      complete: false, total: 3, completed: 1, skipped: 1, pending: 1,
    });
    expect(
      getReviewQueueCompletion({ items, statuses: { a: "completed", b: "completed", c: "completed" } }).complete
    ).toBe(true);
  });
  it("is not complete when there are no items", () => {
    expect(getReviewQueueCompletion({ items: [], statuses: {} })).toEqual({
      complete: false, total: 0, completed: 0, skipped: 0, pending: 0,
    });
  });
});

describe("adjacentItemId", () => {
  const items = [{ id: "a" }, { id: "b" }, { id: "c" }];
  it("returns neighbors by list order and null at the ends or for an unknown id", () => {
    expect(adjacentItemId(items, "b", 1)).toBe("c");
    expect(adjacentItemId(items, "b", -1)).toBe("a");
    expect(adjacentItemId(items, "c", 1)).toBeNull();
    expect(adjacentItemId(items, "a", -1)).toBeNull();
    expect(adjacentItemId(items, "gone", 1)).toBeNull();
  });
});

describe("resolveReviewShortcuts", () => {
  it("is off by default and when false", () => {
    expect(resolveReviewShortcuts(undefined)).toBeNull();
    expect(resolveReviewShortcuts(false)).toBeNull();
  });
  it("uses the defaults for true and merges overrides, with null turning one action off", () => {
    expect(resolveReviewShortcuts(true)).toEqual({ next: "j", previous: "k", skip: "s", flag: "f", undo: "z" });
    expect(resolveReviewShortcuts({ next: "n", undo: null })).toEqual({
      next: "n", previous: "k", skip: "s", flag: "f", undo: null,
    });
  });
});

describe("matchReviewShortcut", () => {
  const keys = resolveReviewShortcuts(true)!;
  const base = { ctrlKey: false, altKey: false, metaKey: false, isComposing: false, defaultPrevented: false, target: document.body };
  it("matches case-insensitively", () => {
    expect(matchReviewShortcut({ ...base, key: "J" }, keys)).toBe("next");
  });
  it("never matches with a modifier, during composition, after preventDefault or in a text field", () => {
    const textarea = document.createElement("textarea");
    expect(matchReviewShortcut({ ...base, key: "j", ctrlKey: true }, keys)).toBeNull();
    expect(matchReviewShortcut({ ...base, key: "j", isComposing: true }, keys)).toBeNull();
    expect(matchReviewShortcut({ ...base, key: "j", defaultPrevented: true }, keys)).toBeNull();
    expect(matchReviewShortcut({ ...base, key: "j", target: textarea }, keys)).toBeNull();
  });
});
```

- [ ] **Step 2: Run the tests and confirm they fail**

Run: `pnpm test tests/unit/review-queue-state.test.ts`
Expected: FAIL, the module can't be resolved.

- [ ] **Step 3: Implement the module**

Validation order is item ids (blank or non-string ids by index, then duplicates by first repeated id), then the active id, then shortcuts. Shortcut keys are compared lowercased, and `duplicate-shortcut.actions` follows the order of `ReviewShortcutAction` as declared. `isTextEntryTarget` is true for `input` (except type button, checkbox, radio, submit, reset), `textarea`, `select` and any element inside `[contenteditable]` other than `"false"`.

- [ ] **Step 4: Run the tests and confirm they pass**

Run: `pnpm test tests/unit/review-queue-state.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add registry/evalcn/ui/review-queue-state.ts tests/unit/review-queue-state.test.ts
git commit -m "feat(review-queue): pure state helpers"
```

## Task 2: Rendering, navigation and revisit

**Files:**
- Create: `registry/evalcn/ui/review-queue.tsx`
- Test: `tests/unit/review-queue.test.tsx`

**Interfaces:**
- Consumes: everything Task 1 produces.
- Produces:
  ```ts
  export interface ReviewItemContext {
    index: number;          // 0-based
    total: number;
    status: ReviewItemStatus;
    flagged: boolean;
    saving: boolean;        // this item's save is in flight
    showValidation: boolean;
    disabled: boolean;      // queue disabled, submitting, or this item saving
  }
  export type ReviewCompletion = { complete: true } | { complete: false; message: string };

  interface ReviewQueueBaseProps<T extends ReviewQueueItem> {
    label: string;
    items: readonly T[];
    activeId: string | null;
    onActiveIdChange: (id: string, reason: ReviewNavigationReason) => void;
    statuses: ReviewStatuses;
    renderItem: (item: T, context: ReviewItemContext) => React.ReactNode;
    getCompletion: (item: T) => ReviewCompletion;
    onComplete: (item: T) => void | Promise<void>;
    onError?: (error: unknown, itemId: string) => void;
    submitting?: boolean;
    isDirty?: (item: T) => boolean;
    onDraftDiscard?: (itemId: string) => void;
    onUndo?: (entry: ReviewUndoEntry) => void;
    shortcuts?: boolean | ReviewShortcuts;
    disabled?: boolean;
    className?: string;
  }
  type ReviewQueueFlagProps =
    | { flagged: readonly string[]; onFlaggedChange: (id: string, flagged: boolean) => void }
    | { flagged?: never; onFlaggedChange?: never };
  type ReviewQueueSkipProps =
    | { onSkip: (id: string) => void }
    | { onSkip?: never };
  export type ReviewQueueProps<T extends ReviewQueueItem> =
    ReviewQueueBaseProps<T> & ReviewQueueFlagProps & ReviewQueueSkipProps;
  export function ReviewQueue<T extends ReviewQueueItem>(props: ReviewQueueProps<T>): React.JSX.Element;
  ```
  The file also re-exports every type and helper from `review-queue-state.ts`.

- [ ] **Step 1: Write the failing tests**

Use a `Harness` that keeps `activeId`, `statuses` and `flagged` in state (flags and skip are wired by default, and `withFlags={false}` or `withSkip={false}` leave them out), records every callback in arrays returned by a `renderHarness` helper (`calls`, `skips`, `flagChanges`, `undos`, plus `setItems` and `setStatuses`), and keeps the last `ReviewItemContext` per item id for a `lastContext(id)` helper. Items are `[{ id: "a", text: "First" }, { id: "b", text: "Second" }, { id: "c", text: "Third" }]` and `renderItem={(item, ctx) => <p>{item.text} ({ctx.index + 1} of {ctx.total}, {ctx.status})</p>}`.

```tsx
it("renders the active item through renderItem with its context", () => {
  render(<Harness initialActiveId="b" statuses={{ a: "completed" }} />);
  expect(screen.getByRole("heading", { level: 2, name: "Review queue" })).toBeInTheDocument();
  expect(screen.getByText("Second (2 of 3, pending)")).toBeInTheDocument();
  expect(screen.getByText("1 of 3 completed, 0 skipped, 0 flagged")).toBeInTheDocument();
  expect(screen.getByRole("region", { name: "Item 2 of 3" })).toBeInTheDocument();
});
it("moves with Previous and Next and reports the reason", async () => {
  const { calls } = renderHarness({ initialActiveId: "b" });
  await user.click(screen.getByRole("button", { name: "Next item" }));
  await user.click(screen.getByRole("button", { name: "Previous item" }));
  expect(calls).toEqual([["c", "next"], ["b", "previous"]]);
});
it("disables Previous on the first item and Next on the last", () => {
  render(<Harness initialActiveId="a" />);
  expect(screen.getByRole("button", { name: "Previous item" })).toBeDisabled();
});
it("revisits any item from the item list, marking the active one", async () => {
  const { calls } = renderHarness({ initialActiveId: "c", statuses: { a: "completed" } });
  await user.click(screen.getByText("All items (3)"));
  expect(screen.getByRole("button", { name: "Item 3: pending" })).toHaveAttribute("aria-current", "true");
  await user.click(screen.getByRole("button", { name: "Item 1: completed" }));
  expect(calls).toEqual([["a", "select"]]);
});
it("says so when there are no items, and when nothing is selected", () => {
  const { rerender } = render(<Harness items={[]} initialActiveId={null} />);
  expect(screen.getByText("No items to review.")).toBeInTheDocument();
  rerender(<Harness initialActiveId={null} />);
  expect(screen.getByText("No item selected.")).toBeInTheDocument();
});
it("shows configuration errors in an alert and renders no item or controls", () => {
  render(<Harness items={[{ id: "a", text: "A" }, { id: "a", text: "B" }]} initialActiveId="a" />);
  expect(screen.getByRole("alert")).toHaveTextContent('Two items share the id "a".');
  expect(screen.queryByRole("button", { name: "Save and continue" })).not.toBeInTheDocument();
});
it("never mutates items or statuses", () => {
  const items = Object.freeze([Object.freeze({ id: "a", text: "A" })]);
  const statuses = Object.freeze({});
  expect(() => render(<Harness items={items} statuses={statuses} initialActiveId="a" />)).not.toThrow();
});
it("has no axe violations", async () => {
  const { container } = render(<Harness initialActiveId="a" />);
  expect(await axe(container)).toHaveNoViolations();
});
```

- [ ] **Step 2: Run the tests and confirm they fail**

Run: `pnpm test tests/unit/review-queue.test.tsx`
Expected: FAIL, the module can't be resolved.

- [ ] **Step 3: Implement rendering, toolbar navigation, the item list, empty and error states**

Configuration error messages: `invalid-item-id` reads `Item ${index + 1} has no id.`; `duplicate-item-id` reads `Two items share the id "${itemId}".`; `unknown-active-id` reads `The active item "${activeId}" is not in the queue.`; `invalid-shortcut` reads `The ${action} shortcut is empty.`; `duplicate-shortcut` reads `"${key}" is assigned to more than one action.`. Item list names follow `Item ${n}: ${status}` with `, flagged` appended when flagged. Progress text is `${completed} of ${total} completed, ${skipped} skipped`, with `, ${flagged} flagged` appended when flagging is wired. Root classes include `@container`. Toolbar buttons wrap at narrow widths.

- [ ] **Step 4: Run the tests and confirm they pass**

Run: `pnpm test tests/unit/review-queue.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add registry/evalcn/ui/review-queue.tsx tests/unit/review-queue.test.tsx
git commit -m "feat(review-queue): render items, navigate and revisit"
```

## Task 3: Saving, concurrency and advancing

**Files:**
- Modify: `registry/evalcn/ui/review-queue.tsx`
- Test: `tests/unit/review-queue.test.tsx`

**Interfaces:**
- Consumes: `getCompletion`, `onComplete`, `onError`, `submitting` and `ReviewItemContext.saving` / `showValidation` from Task 2.
- Produces: the behavior below. No new exports.

- [ ] **Step 1: Write the failing tests**

Use a local `deferred()` helper like the one in `tests/unit/pairwise-compare.test.tsx`.

```tsx
it("blocks an incomplete item, shows why, and turns on showValidation", async () => {
  const onComplete = vi.fn();
  renderHarness({ initialActiveId: "a", getCompletion: () => ({ complete: false, message: "Choose a preference." }), onComplete });
  await user.click(screen.getByRole("button", { name: "Save and continue" }));
  expect(onComplete).not.toHaveBeenCalled();
  expect(screen.getByRole("alert")).toHaveTextContent("Item 1 is not complete: Choose a preference.");
  expect(lastContext("a").showValidation).toBe(true);
});
it("saves once however many times submit fires while pending", async () => {
  const pending = deferred();
  const onComplete = vi.fn(() => pending.promise);
  renderHarness({ initialActiveId: "a", onComplete });
  await user.click(screen.getByRole("button", { name: "Save and continue" }));
  await user.keyboard("{Control>}{Enter}{/Control}");
  expect(onComplete).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled();
});
it("advances to the item after the saved one when the save resolves", async () => {
  const pending = deferred();
  const { calls } = renderHarness({ initialActiveId: "a", onComplete: () => pending.promise });
  await user.click(screen.getByRole("button", { name: "Save and continue" }));
  await act(async () => pending.resolve());
  expect(calls).toEqual([["b", "advance"]]);
});
it("does not move when the reviewer navigated away before the save resolved", async () => {
  const pending = deferred();
  const { calls } = renderHarness({ initialActiveId: "a", onComplete: () => pending.promise });
  await user.click(screen.getByRole("button", { name: "Save and continue" }));
  await user.click(screen.getByRole("button", { name: "Next item" }));
  await user.click(screen.getByRole("button", { name: "Next item" }));
  await act(async () => pending.resolve());
  expect(calls).toEqual([["b", "next"], ["c", "next"]]);
});
it("allows a second item to save while the first is still pending", async () => {
  const first = deferred();
  const second = deferred();
  const onComplete = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
  renderHarness({ initialActiveId: "a", onComplete });
  await user.click(screen.getByRole("button", { name: "Save and continue" }));
  await user.click(screen.getByRole("button", { name: "Next item" }));
  await user.click(screen.getByRole("button", { name: "Save and continue" }));
  expect(onComplete.mock.calls.map(([item]) => item.id)).toEqual(["a", "b"]);
});
it("keeps the active item and reports a rejected save", async () => {
  const pending = deferred();
  const onError = vi.fn();
  const { calls } = renderHarness({ initialActiveId: "a", onComplete: () => pending.promise, onError });
  await user.click(screen.getByRole("button", { name: "Save and continue" }));
  await act(async () => pending.reject(new Error("offline")));
  expect(calls).toEqual([]);
  expect(screen.getByRole("alert")).toHaveTextContent("Item 1 was not saved. Your answers are kept, so you can try again.");
  expect(onError).toHaveBeenCalledWith(new Error("offline"), "a");
  expect(screen.getByRole("button", { name: "Save and continue" })).toBeEnabled();
});
it("does not move when the saved item left the list before the save resolved", async () => {
  const pending = deferred();
  const { calls, setItems } = renderHarness({ initialActiveId: "a", onComplete: () => pending.promise });
  await user.click(screen.getByRole("button", { name: "Save and continue" }));
  act(() => setItems([{ id: "b", text: "Second" }, { id: "c", text: "Third" }]));
  await act(async () => pending.resolve());
  expect(calls.filter(([, reason]) => reason === "advance")).toEqual([]);
});
it("makes no call and no state update after unmount", async () => {
  const pending = deferred();
  const consoleError = vi.spyOn(console, "error");
  const { calls, unmount } = renderHarness({ initialActiveId: "a", onComplete: () => pending.promise });
  await user.click(screen.getByRole("button", { name: "Save and continue" }));
  unmount();
  await act(async () => pending.resolve());
  expect(calls).toEqual([]);
  expect(consoleError).not.toHaveBeenCalled();
});
it("stays on the last item after saving it and announces the queue is done only when every item is completed", async () => {
  const { calls, setStatuses } = renderHarness({ initialActiveId: "c", statuses: { a: "completed", b: "completed" }, onComplete: async () => setStatuses({ a: "completed", b: "completed", c: "completed" }) });
  await user.click(screen.getByRole("button", { name: "Save and continue" }));
  expect(calls).toEqual([]);
  expect(await screen.findByText("All items reviewed.")).toBeInTheDocument();
});
it("disables saving while submitting is true", () => {
  render(<Harness initialActiveId="a" submitting />);
  expect(screen.getByRole("button", { name: "Save and continue" })).toBeDisabled();
});
it("moves focus to the new item when focus was inside the item that was saved", async () => {
  renderHarness({ initialActiveId: "a", onComplete: async () => {}, renderItem: (item) => <label>Note for {item.id}<input /></label> });
  screen.getByRole("textbox", { name: "Note for a" }).focus();
  await user.keyboard("{Control>}{Enter}{/Control}");
  await waitFor(() => expect(screen.getByRole("region", { name: "Item 2 of 3" })).toHaveFocus());
});
it("leaves focus on the submit button when the save started there", async () => {
  renderHarness({ initialActiveId: "a", onComplete: async () => {} });
  await user.click(screen.getByRole("button", { name: "Save and continue" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Save and continue" })).toHaveFocus());
});
```

- [ ] **Step 2: Run the tests and confirm they fail**

Run: `pnpm test tests/unit/review-queue.test.tsx`
Expected: the new tests FAIL.

- [ ] **Step 3: Implement the submit path**

Keep `activeIdRef`, `itemsRef` and a `mountedRef` current on every render. Keep the in-flight set in a ref and mirror it into state for rendering. Capture `startedId` before awaiting. After the save resolves: if unmounted, return; remove `startedId` from the in-flight set; on success, clear its error, push `{ action: "complete", itemId: startedId, previousActiveId: startedId }` onto the undo stack, announce `Saved item ${n}.`, and advance only if `activeIdRef.current === startedId` and `startedId` is still in `itemsRef.current`. On failure, set the error message and call `onError` inside try/catch, reporting a throw with `globalThis.reportError` or `console.error`, as the other components do. Wrap a synchronous throw from `onComplete` the same way.

Focus recovery applies to every change of the active item, not only to advancing. The item region is a `role="region"` element with `tabIndex={-1}`, named `Item ${n} of ${total}`. Before the active id changes, record whether `document.activeElement` is inside that region. After the change renders, focus the new region if it was. Focus on toolbar buttons and the submit button stays where it is, since those stay mounted.

- [ ] **Step 4: Run the tests and confirm they pass**

Run: `pnpm test tests/unit/review-queue.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add registry/evalcn/ui/review-queue.tsx tests/unit/review-queue.test.tsx
git commit -m "feat(review-queue): saves tied to their item, with one in flight per item"
```

## Task 4: Skip, flag and undo

**Files:**
- Modify: `registry/evalcn/ui/review-queue.tsx`
- Test: `tests/unit/review-queue.test.tsx`

**Interfaces:**
- Consumes: `onSkip`, `flagged`/`onFlaggedChange` and `onUndo` from Task 2's props. Navigation from Task 2. The undo record from Task 3.
- Produces: the internal `UndoRecord = { action: ReviewUndoAction; itemId: string; previousActiveId: string | null; previousFlagged?: boolean }`, capped at 50 entries.

- [ ] **Step 1: Write the failing tests**

```tsx
it("hides Skip without onSkip and Flag without onFlaggedChange", () => {
  render(<Harness initialActiveId="a" withSkip={false} withFlags={false} />);
  expect(screen.queryByRole("button", { name: "Skip item" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Flag item" })).not.toBeInTheDocument();
});
it("skips the active item and moves to the next one", async () => {
  const { calls, skips } = renderHarness({ initialActiveId: "a" });
  await user.click(screen.getByRole("button", { name: "Skip item" }));
  expect(skips).toEqual(["a"]);
  expect(calls).toEqual([["b", "skip"]]);
});
it("toggles a flag without touching the status", async () => {
  const { flagChanges } = renderHarness({ initialActiveId: "a", statuses: { a: "completed" } });
  await user.click(screen.getByRole("button", { name: "Flag item" }));
  expect(flagChanges).toEqual([["a", true]]);
  expect(screen.getByRole("button", { name: "Flag item" })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByText(/1 flagged/)).toBeInTheDocument();
});
it("undoes navigation, flag, skip and completion in reverse order", async () => {
  const pending = deferred();
  const { calls, flagChanges, undos } = renderHarness({ initialActiveId: "a", onComplete: () => pending.promise });
  await user.click(screen.getByRole("button", { name: "Save and continue" }));  // a saved, advance to b
  await act(async () => pending.resolve());
  await user.click(screen.getByRole("button", { name: "Flag item" }));          // flag b
  await user.click(screen.getByRole("button", { name: "Skip item" }));          // skip b, go to c
  await user.click(screen.getByRole("button", { name: "Previous item" }));      // back to b
  const undo = screen.getByRole("button", { name: "Undo" });
  await user.click(undo); await user.click(undo); await user.click(undo); await user.click(undo);
  expect(undos).toEqual([
    { itemId: "c", action: "navigate" },
    { itemId: "b", action: "skip" },
    { itemId: "b", action: "flag" },
    { itemId: "a", action: "complete" },
  ]);
  expect(flagChanges.at(-1)).toEqual(["b", false]);
  expect(calls.at(-1)).toEqual(["a", "undo"]);
  expect(undo).toBeDisabled();
});
```

- [ ] **Step 2: Run the tests and confirm they fail**

Run: `pnpm test tests/unit/review-queue.test.tsx`
Expected: the new tests FAIL.

- [ ] **Step 3: Implement skip, flag and the undo stack**

A navigation record's `itemId` is the item that was active before the move, and `previousActiveId` is the same id. Undo pops one record: navigate calls `onActiveIdChange(record.previousActiveId, "undo")`; flag calls `onFlaggedChange(record.itemId, record.previousFlagged)`; skip and complete call `onActiveIdChange(record.itemId, "undo")` when that isn't already active. Every undo calls `onUndo({ itemId, action })`. A record whose item has left `items` is dropped without effect, and the next one is tried. Skipping on the last item calls `onSkip` and records the skip, but doesn't move. The undo button is named "Undo" and is disabled when the stack is empty.

- [ ] **Step 4: Run the tests and confirm they pass**

Run: `pnpm test tests/unit/review-queue.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add registry/evalcn/ui/review-queue.tsx tests/unit/review-queue.test.tsx
git commit -m "feat(review-queue): skip, independent flags and local undo"
```

## Task 5: Draft protection

**Files:**
- Modify: `registry/evalcn/ui/review-queue.tsx`
- Test: `tests/unit/review-queue.test.tsx`

**Interfaces:**
- Consumes: `isDirty`, `onDraftDiscard`. Navigation entry points from Tasks 2 and 4.
- Produces: an internal `requestNavigation(targetId, reason, record)` that every user-initiated move goes through.

- [ ] **Step 1: Write the failing tests**

```tsx
it("asks before leaving an item with unsaved changes, and Keep editing stays", async () => {
  const { calls } = renderHarness({ initialActiveId: "a", isDirty: (item) => item.id === "a" });
  await user.click(screen.getByRole("button", { name: "Next item" }));
  const dialog = screen.getByRole("alertdialog", { name: "Unsaved changes" });
  expect(dialog).toHaveTextContent("Item 1 has unsaved changes.");
  expect(within(dialog).getByRole("button", { name: "Keep editing" })).toHaveFocus();
  await user.click(within(dialog).getByRole("button", { name: "Keep editing" }));
  expect(calls).toEqual([]);
  expect(screen.getByRole("button", { name: "Next item" })).toHaveFocus();
});
it("Discard changes reports the discard, then moves", async () => {
  const onDraftDiscard = vi.fn();
  const { calls } = renderHarness({ initialActiveId: "a", isDirty: () => true, onDraftDiscard });
  await user.click(screen.getByRole("button", { name: "Skip item" }));
  await user.click(screen.getByRole("button", { name: "Discard changes" }));
  expect(onDraftDiscard).toHaveBeenCalledWith("a");
  expect(calls).toEqual([["b", "skip"]]);
});
it("Escape in the confirmation keeps editing", async () => {
  renderHarness({ initialActiveId: "a", isDirty: () => true });
  await user.click(screen.getByRole("button", { name: "Next item" }));
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
});
it("never asks when advancing after a save", async () => {
  const { calls } = renderHarness({ initialActiveId: "a", isDirty: () => true, onComplete: async () => {} });
  await user.click(screen.getByRole("button", { name: "Save and continue" }));
  await waitFor(() => expect(calls).toEqual([["b", "advance"]]));
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
});
```

- [ ] **Step 2: Run the tests and confirm they fail**

Run: `pnpm test tests/unit/review-queue.test.tsx`
Expected: the new tests FAIL.

- [ ] **Step 3: Implement the inline confirmation**

`role="alertdialog"`, named by a "Unsaved changes" heading and described by the message. It renders above the item region. Focus moves to "Keep editing" when it opens and returns to the control that opened it when it closes. While it's open, the toolbar and submit are disabled.

- [ ] **Step 4: Run the tests and confirm they pass**

Run: `pnpm test tests/unit/review-queue.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add registry/evalcn/ui/review-queue.tsx tests/unit/review-queue.test.tsx
git commit -m "feat(review-queue): protect unsaved drafts when navigating away"
```

## Task 6: Shortcuts

**Files:**
- Modify: `registry/evalcn/ui/review-queue.tsx`
- Test: `tests/unit/review-queue.test.tsx`

**Interfaces:**
- Consumes: `resolveReviewShortcuts`, `matchReviewShortcut` (Task 1). The toolbar actions from Tasks 2 and 4.
- Produces: visible key hints. When shortcuts are on, each toolbar button gets `aria-keyshortcuts` and a `<kbd>` hint.

- [ ] **Step 1: Write the failing tests**

```tsx
it("ignores letters while shortcuts are off, which is the default", async () => {
  const { calls } = renderHarness({ initialActiveId: "a" });
  screen.getByRole("button", { name: "Next item" }).focus();
  await user.keyboard("j");
  expect(calls).toEqual([]);
});
it("runs mapped actions only while focus is inside the queue", async () => {
  const { calls } = renderHarness({ initialActiveId: "a", shortcuts: true });
  screen.getByRole("button", { name: "Next item" }).focus();
  await user.keyboard("j");
  expect(calls).toEqual([["b", "next"]]);
  document.body.focus();
  await user.keyboard("j");
  expect(calls).toHaveLength(1);
});
it("lets letters reach text fields inside items", async () => {
  const { calls } = renderHarness({ initialActiveId: "a", shortcuts: true, renderItem: () => <label>Rationale<textarea /></label> });
  await user.type(screen.getByRole("textbox", { name: "Rationale" }), "jfks");
  expect(screen.getByRole("textbox", { name: "Rationale" })).toHaveValue("jfks");
  expect(calls).toEqual([]);
});
it("respects remapping and turned-off actions, and shows the keys", async () => {
  const { calls } = renderHarness({ initialActiveId: "a", shortcuts: { next: "n", previous: null } });
  const next = screen.getByRole("button", { name: "Next item" });
  expect(next).toHaveAttribute("aria-keyshortcuts", "N");
  expect(screen.getByRole("button", { name: "Previous item" })).not.toHaveAttribute("aria-keyshortcuts");
  next.focus();
  await user.keyboard("j");
  await user.keyboard("n");
  expect(calls).toEqual([["b", "next"]]);
});
it("leaves browser shortcuts alone", async () => {
  const { calls } = renderHarness({ initialActiveId: "a", shortcuts: true });
  screen.getByRole("button", { name: "Next item" }).focus();
  await user.keyboard("{Control>}j{/Control}");
  expect(calls).toEqual([]);
});
```

- [ ] **Step 2: Run the tests and confirm they fail**

Run: `pnpm test tests/unit/review-queue.test.tsx`
Expected: the new tests FAIL.

- [ ] **Step 3: Implement the root `onKeyDown` handler**

On a match, call `preventDefault()` and run the same function the button runs, so draft protection and disabled state apply. Ignore the key while the draft confirmation is open, or when the action's button would be disabled. `aria-keyshortcuts` is the uppercased key.

- [ ] **Step 4: Run the tests and confirm they pass**

Run: `pnpm test tests/unit/review-queue.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add registry/evalcn/ui/review-queue.tsx tests/unit/review-queue.test.tsx
git commit -m "feat(review-queue): focus-scoped, remappable shortcuts, off by default"
```

## Task 7: Compile-time prop contract

**Files:**
- Create: `tests/unit/review-queue.types.test.tsx`

**Interfaces:**
- Consumes: `ReviewQueue` and its props from Task 2.

- [ ] **Step 1: Write the contract test**

Follow the shape of `tests/unit/rubric-scorer.types.test.tsx`, using items typed `{ id: string; prompt: string }`.

```tsx
<ReviewQueue label="q" items={items} activeId="a" onActiveIdChange={noop} statuses={{}}
  renderItem={(item) => item.prompt} getCompletion={() => ({ complete: true })} onComplete={noop} />;
// @ts-expect-error renderItem gets the item type, which has no "nope"
<ReviewQueue {...base} renderItem={(item) => item.nope} />;
// @ts-expect-error flagged needs onFlaggedChange
<ReviewQueue {...base} flagged={[]} />;
// @ts-expect-error onFlaggedChange needs flagged
<ReviewQueue {...base} onFlaggedChange={noop} />;
// @ts-expect-error the queue owns its form and has no mode
<ReviewQueue {...base} mode="embedded" />;
// @ts-expect-error activeId needs onActiveIdChange
<ReviewQueue {...withoutOnActiveIdChange} />;
// @ts-expect-error unknown shortcut action
<ReviewQueue {...base} shortcuts={{ approve: "a" }} />;
// @ts-expect-error an incomplete completion needs a message
<ReviewQueue {...base} getCompletion={() => ({ complete: false })} />;
```

- [ ] **Step 2: Run the type check**

Run: `pnpm typecheck`
Expected: PASS. If any line marked `@ts-expect-error` compiles, the check fails with "Unused '@ts-expect-error' directive", and the props type needs fixing.

- [ ] **Step 3: Commit**

```bash
git add tests/unit/review-queue.types.test.tsx
git commit -m "test(review-queue): compile-time prop contract"
```

## Task 8: Registry item, fixtures, harness, demo and docs

**Files:**
- Create: `fixtures/review-items.ts`, `fixtures/fake-review-backend.ts`, `app/examples/review-queue-example.tsx`, `components/demos/review-queue-demo.tsx`, `scripts/smoke/review-queue.tsx`
- Modify: `registry.json`, `app/examples/[slug]/page.tsx`, `app/docs/content.tsx`

**Interfaces:**
- Consumes: `ReviewQueue` and its types. `PairwiseCompare` in embedded mode with `getPairwiseCompletion` and `getPairwiseDecision`, for the demo's items.
- Produces:
  - `fixtures/review-items.ts`: `export const reviewQueueFixtures: readonly ReviewFixtureItem[]` with at least six synthetic pairs, one with a long response and one with an empty response, each marked synthetic in a `source: "synthetic"` field, plus `export const reviewQueueStatusFixtures: Readonly<Record<string, ReviewStatuses>>` for the states (`"fresh"`, `"partly-done"`, `"finished"`).
  - `fixtures/fake-review-backend.ts`: `export function createFakeReviewBackend(options: { delayMs: number; failIds?: ReadonlySet<string> }): { save(itemId: string): Promise<void> }`. No randomness.
  - The example route `/examples/review-queue` takes `width`, `theme`, `state=fresh|partly-done|finished|empty|invalid`, `shortcuts=1`, `fail=<itemId>` and `dirty=1`. An invalid value is a 404, as in the existing harness.

- [ ] **Step 1: Add the registry item to `registry.json`**

```json
{
  "name": "review-queue",
  "type": "registry:component",
  "title": "Review Queue",
  "author": "evalcn",
  "description": "Accessible human review queue: controlled items and active item, save tied to its item, skip, independent flags, local undo, unsaved-draft protection and optional focus-scoped shortcuts.",
  "dependencies": [],
  "registryDependencies": ["utils"],
  "files": [
    { "path": "registry/evalcn/ui/review-queue.tsx", "type": "registry:component", "target": "@components/evalcn/review-queue.tsx" },
    { "path": "registry/evalcn/ui/review-queue-state.ts", "type": "registry:component", "target": "@components/evalcn/review-queue-state.ts" }
  ],
  "categories": ["evaluation", "human-review", "ai"]
}
```

- [ ] **Step 2: Build the registry**

Run: `pnpm registry:build`
Expected: `public/r/review-queue.json` exists and contains both files.

- [ ] **Step 3: Write the fixtures, fake backend, harness, demo, smoke template and docs record**

The docs record follows the existing `componentDocs` shape and adds the sections from WP-3: live example, install command (`pnpm dlx shadcn@4.24.0 add http://localhost:3000/r/review-queue.json` until the public URL exists), basic usage, props table, a keyboard table (Tab order; Ctrl/Cmd+Enter saves; J, K, S, F and Z only when `shortcuts` is on), accessibility notes, a "doesn't animate" motion note, a States example, and known limitations. The limitations are: no virtualization (lists of a few thousand items render in full), the item list is a disclosure rather than a sidebar, and drafts belong to the consumer, so the queue can only warn about them.

- [ ] **Step 4: Run every check**

Run: `pnpm check`
Expected: typecheck, lint, unit tests and registry build all pass.

- [ ] **Step 5: Commit**

```bash
git add registry.json fixtures/review-items.ts fixtures/fake-review-backend.ts app/examples components/demos/review-queue-demo.tsx scripts/smoke/review-queue.tsx app/docs/content.tsx
git commit -m "feat(review-queue): registry item, fixtures, example, demo and docs"
```

## Task 9: Playwright spec

**Files:**
- Create: `tests/e2e/review-queue.spec.ts`

**Interfaces:**
- Consumes: `/examples/review-queue` and its query parameters (Task 8). The hydration marker `data-hydrated="true"` on `example-container`, as in the other harnesses.

- [ ] **Step 1: Write the spec**

Tests, each named as below:
- `completes the whole queue with the keyboard alone`: Tab into the first item, answer it with arrow keys, press Ctrl+Enter, repeat to the end, and expect "All items reviewed." in the live region and every item reading "completed" in the item list.
- `keeps the draft and the item when a save fails`: `?fail=item-2`, save item 2, expect the alert text from Task 3, the chosen preference still checked, and "Item 2" still active.
- `uses shortcuts only when enabled and only inside the queue`: `?shortcuts=1`, press `j` with focus on the page body (nothing happens), focus inside the queue, press `j` (moves), type `j` into a rationale field (the text arrives).
- `fits a 320px container`: `?width=320`, no horizontal scroll on the queue root (`scrollWidth <= clientWidth`), and every toolbar button visible.
- `has no axe violations in light and dark, empty, invalid and finished`: run AxeBuilder on `?theme=light`, `?theme=dark`, `?state=empty`, `?state=invalid` and `?state=finished`. Apply the same Firefox axe skip with the same comment as `tests/e2e/rubric-scorer.spec.ts`, only if the crash reproduces.

- [ ] **Step 2: Run the spec**

Run: `pnpm e2e tests/e2e/review-queue.spec.ts --trace off`
Expected: every test passes in Chromium. In CI, `PLAYWRIGHT_ALL_BROWSERS=1` adds Firefox and WebKit.

- [ ] **Step 3: Commit**

```bash
git add tests/e2e/review-queue.spec.ts
git commit -m "test(review-queue): Playwright spec"
```

## Task 10: Smoke install, landing page and README

**Files:**
- Modify: `app/page.tsx` (roadmap entry), `README.md` (status, the Review Queue usage section, and the stale "None exist yet" and "Not implemented yet" rows in the scripts table)

- [ ] **Step 1: Run the smoke install**

Run: `pnpm smoke` (or `EVALCN_SMOKE_OFFLINE_INIT=1 pnpm smoke` on a machine that can't reach ui.shadcn.com)
Expected: the script ends with the success line, after `tsc --noEmit` and `next build` pass in the fresh app with all three items installed.

- [ ] **Step 2: Update the landing roadmap and README**

- [ ] **Step 3: Run every check once more**

Run: `pnpm check && pnpm e2e --trace off`
Expected: PASS.

- [ ] **Step 4: Commit and push**

```bash
git add app/page.tsx README.md
git commit -m "docs(review-queue): landing roadmap and README"
git push -u origin <branch>
```

---

# Part C: Decisions for the owner

1. Approve or reject the plain-text docs routes in WP-3 (`/llms.txt`, `/llms-full.txt` and `.md` twins).
2. Pick which backlog items in WP-7 to start after v0.5, if any.
3. Confirm the advance rule in Part B: the item after the saved one in list order, whatever its status. The alternative, the next pending item, is closer to chatcn's behavior, but AGENTS.md's wording points to list order.
4. Confirm that skipped items keep `getReviewQueueCompletion(...).complete` false. The alternative counts a queue with no pending items as complete.
