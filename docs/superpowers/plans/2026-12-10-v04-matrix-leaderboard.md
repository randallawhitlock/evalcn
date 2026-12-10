# v0.4 Eval Matrix and Model Leaderboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the second release wave: Eval Matrix (scores for every model and test case in one native table) and Model Leaderboard (consumer-ranked models with intervals and sample counts), each as an independent registry item with docs, states, a Playwright spec and a smoke install.

**Architecture:** Each component is two installable files: a pure `*-state.ts` (types, validation, sorting, summaries; no React) and the `.tsx` component that re-exports it. Both are display components, not judgment components, so neither has `mode`, `value`/`onValueChange`, a completion helper or a decision helper (documented deviation). View state that a consumer may care about (sort order, selected cell) is controlled, with props that come in pairs.

**Tech Stack:** React 19, strict TypeScript, Next.js 15 App Router, Tailwind CSS v4 with shadcn tokens, Vitest with Testing Library and jest-axe, Playwright with @axe-core/playwright, shadcn CLI 4.24, pnpm.

**Spec:** `AGENTS.md` ("Eval Matrix" and "Model Leaderboard" under Fixed requirements) and WP-4 and WP-5 in Part A of `docs/superpowers/plans/2026-12-09-chatcn-informed-roadmap.md`. AGENTS.md wins any disagreement.

## Global Constraints

- Installable source lives in `registry/evalcn/ui/`. Files install under `@components/evalcn/`. A published file's target path never changes. No installed file is shared between components; each component exports its own types (so `MetricDirection` is declared in both state files).
- Each registry file opens with the MIT header used in `registry/evalcn/ui/review-queue-state.ts` (state files open with `export {};` above it) or `review-queue.tsx` (below `"use client"`).
- Eval Matrix and Model Leaderboard take no runtime dependencies. Native HTML tables, no TanStack Table, no charting library.
- Missing data is `null`, never `0`, `""` or `NaN`, and renders as text: "No result" for a value, "No interval" for an interval, "No count" for a sample count.
- Invalid configuration (empty or duplicate ids, non-finite numbers, cells pointing at unknown rows or columns, ranks that aren't a competition ranking) is rejected explicitly and visibly with a reason. It is never coerced or skipped.
- Thresholds are shown in text as well as color. No color-only meaning anywhere.
- Ties use competition ranking: 1, 2, 2, 4. The component never computes a rank, a ranking method or a significance claim.
- A missing interval shows no interval. It is never drawn as a zero-width interval.
- Sample counts are shown per row, and differing counts are visible.
- Each metric or column declares its direction and its formatter. Missing values sort last in either direction.
- Layout responds to container width (`@container`), never viewport width. Light and dark themes come from consumer tokens.
- Each component has one Playwright spec: keyboard-only use, a 320px container, dark theme and axe. `pnpm smoke` needs `scripts/smoke/<item>.tsx` importing `@/registry/evalcn/ui/<item>`.
- Synthetic fixtures say plainly that the scores are invented and are not benchmark results.
- Registry JSON is generated with `shadcn build`; `public/r/` is never edited or committed.
- Clean room: no chatcn source, prose, demo content or fixtures.
- Written copy reads like a person talking: plain words, no stock phrases.

## Review Focus

1. Every cell in a column is `null`, or a column has no cells at all. Expected: each cell reads "No result", the column summary reads "No results", sorting by it keeps the original row order, and nothing renders "NaN" or "0". Pinned in Tasks 1 and 2.
2. A value exactly equal to a threshold. Expected: it meets the threshold (no label) in both directions. Pinned in Task 1.
3. Arrow keys at the edge of the matrix, or across a row whose cells are all `null` and not selectable. Expected: focus skips cells that aren't buttons, stays put at an edge, and never lands on nothing. Pinned in Task 2.
4. Ranks supplied out of order, 0-based, or with a gap after a tie (1, 2, 2, 3). Expected: `validateLeaderboard` names the first entry that breaks the competition ranking, and the table is replaced by the error. Pinned in Task 5.
5. An interval with `lower > upper`, a non-finite bound, or an interval on a `null` value. Expected: rejected with a reason, never drawn. Pinned in Task 5.

---

## Rulings this plan makes

- **No form or embedded mode.** Neither component collects a judgment, so the shared judgment props don't apply. The docs say so, as they do for Review Queue.
- **Sorting is controlled and optional.** `sort` and `onSortChange` come together or not at all. Without them the headers are plain text and the order is the order given. Sorting never changes a displayed rank.
- **Cell selection is optional.** Without `onCellSelect`, cells are plain text and the scroll region is focusable instead. With it, each selectable cell holds one button, and the buttons form one tab stop with a roving `tabIndex`.
- **Threshold semantics.** A column's `threshold: { value, label }` marks a value that misses it: below `value` when higher is better, above `value` when lower is better. A value equal to `value` meets it. The `label` is the text shown on a cell that misses (for example "Below target").
- **The leaderboard plots one metric.** `plotMetricId` picks the metric drawn as interval whiskers on a shared axis. Without it there is no plot column.

## File structure

| File | Responsibility |
| --- | --- |
| `registry/evalcn/ui/eval-matrix-state.ts` (create) | Matrix types, validation, cell lookup, threshold check, sort, column summaries. |
| `registry/evalcn/ui/eval-matrix.tsx` (create) | The `EvalMatrix` component. Re-exports the state module. |
| `tests/unit/eval-matrix-state.test.ts`, `tests/unit/eval-matrix.test.tsx`, `tests/unit/eval-matrix.types.test.tsx` (create) | Unit, behavior and type-contract tests. |
| `fixtures/matrix.ts` (create) | Synthetic models, test cases and scores, with gaps and a threshold. |
| `app/examples/eval-matrix-example.tsx`, `app/examples/[slug]/page.tsx` (create, modify) | Playwright harness and its slug. |
| `tests/e2e/eval-matrix.spec.ts` (create) | The matrix's one Playwright spec. |
| `components/demos/eval-matrix-demo.tsx`, `components/demos/states/eval-matrix-states.tsx` (create) | Docs demo and states. |
| `registry/evalcn/ui/model-leaderboard-state.ts`, `registry/evalcn/ui/model-leaderboard.tsx` (create) | Leaderboard state module and component. |
| `tests/unit/model-leaderboard-state.test.ts`, `tests/unit/model-leaderboard.test.tsx`, `tests/unit/model-leaderboard.types.test.tsx` (create) | Leaderboard tests. |
| `fixtures/leaderboard.ts` (create) | Synthetic entries with a tie, a missing interval, differing sample counts and a new entry. |
| `app/examples/model-leaderboard-example.tsx` (create) | Leaderboard harness. |
| `tests/e2e/model-leaderboard.spec.ts` (create) | The leaderboard's one Playwright spec. |
| `components/demos/model-leaderboard-demo.tsx`, `components/demos/states/model-leaderboard-states.tsx` (create) | Docs demo and states. |
| `registry.json`, `scripts/smoke/eval-matrix.tsx`, `scripts/smoke/model-leaderboard.tsx` (modify, create) | Registry items (`meta.since` "0.4.0") and smoke templates. |
| `app/docs/content.tsx`, `app/page.tsx`, `README.md`, `tests/unit/docs-states.test.tsx` (modify) | Docs pages, landing status, README, state tests. |

---

### Task 1: Eval Matrix state module

**Files:**
- Create: `registry/evalcn/ui/eval-matrix-state.ts`
- Test: `tests/unit/eval-matrix-state.test.ts`

**Interfaces:**
- Produces:

```ts
export type MetricDirection = "higher-is-better" | "lower-is-better";
export type SortOrder = "ascending" | "descending";
export interface EvalMatrixRow { id: string; label: string; description?: string }
export interface EvalMatrixColumn {
  id: string;
  label: string;
  direction: MetricDirection;
  format: (value: number) => string;
  threshold?: { value: number; label: string };
}
export interface EvalMatrixCell { rowId: string; columnId: string; value: number | null }
export interface EvalMatrixSort { columnId: string; order: SortOrder }
export type EvalMatrixConfigError =
  | { type: "invalid-row-id"; index: number }
  | { type: "duplicate-row-id"; rowId: string }
  | { type: "invalid-column-id"; index: number }
  | { type: "duplicate-column-id"; columnId: string }
  | { type: "unknown-row"; rowId: string; columnId: string }
  | { type: "unknown-column"; rowId: string; columnId: string }
  | { type: "duplicate-cell"; rowId: string; columnId: string }
  | { type: "non-finite-value"; rowId: string; columnId: string }
  | { type: "invalid-threshold"; columnId: string }
  | { type: "unknown-sort-column"; columnId: string };
export function validateEvalMatrix(input: {
  rows: readonly EvalMatrixRow[];
  columns: readonly EvalMatrixColumn[];
  cells: readonly EvalMatrixCell[];
  sort?: EvalMatrixSort | null;
}): readonly EvalMatrixConfigError[];
export function describeEvalMatrixError(error: EvalMatrixConfigError): string;
/** A missing cell is null. */
export function getCellValue(cells: readonly EvalMatrixCell[], rowId: string, columnId: string): number | null;
export function missesThreshold(column: EvalMatrixColumn, value: number | null): boolean;
/** Stable; nulls last in both orders; does not mutate its input. */
export function sortEvalMatrixRows(
  rows: readonly EvalMatrixRow[],
  cells: readonly EvalMatrixCell[],
  sort: EvalMatrixSort | null,
): readonly EvalMatrixRow[];
export interface EvalMatrixColumnSummary { columnId: string; min: number | null; max: number | null; missing: number }
export function summarizeEvalMatrixColumn(
  rows: readonly EvalMatrixRow[],
  cells: readonly EvalMatrixCell[],
  columnId: string,
): EvalMatrixColumnSummary;
```

Error copy for `describeEvalMatrixError` (exact): "Row {index+1} has no id." / "Two rows share the id "{rowId}"." / "Column {index+1} has no id." / "Two columns share the id "{columnId}"." / "A cell points at a row that isn't in the matrix: "{rowId}"." / "A cell points at a column that isn't in the matrix: "{columnId}"." / "Two cells share row "{rowId}" and column "{columnId}"." / "The cell at row "{rowId}" and column "{columnId}" isn't a finite number." / "The threshold for column "{columnId}" isn't a finite number, or its label is empty." / "The matrix is sorted by a column that isn't in it: "{columnId}"."

An id is invalid when it is not a string or is blank after trimming. Validation reports every error, in this order: rows, columns, cells (in input order), sort.

- [ ] **Step 1: Write the failing tests**

```ts
describe("validateEvalMatrix", () => {
  it("accepts a valid matrix, including null values and missing cells", () => {
    expect(validateEvalMatrix({ rows, columns, cells })).toEqual([]);
  });
  it("rejects blank and duplicate row and column ids", () => {
    expect(validateEvalMatrix({ rows: [{ id: " ", label: "x" }, row("a"), row("a")], columns: [col(""), col("c"), col("c")], cells: [] }))
      .toEqual([
        { type: "invalid-row-id", index: 0 },
        { type: "duplicate-row-id", rowId: "a" },
        { type: "invalid-column-id", index: 0 },
        { type: "duplicate-column-id", columnId: "c" },
      ]);
  });
  it("rejects cells at unknown rows or columns, duplicate cells and non-finite values", () => {
    // NaN, Infinity and -Infinity each give non-finite-value; null is fine.
  });
  it("rejects a non-finite threshold or an empty threshold label", () => {});
  it("rejects a sort by an unknown column", () => {});
});

describe("missesThreshold", () => {
  it("treats a value equal to the threshold as meeting it in both directions", () => {
    expect(missesThreshold(higher(0.8), 0.8)).toBe(false);
    expect(missesThreshold(lower(200), 200)).toBe(false);
  });
  it("misses below when higher is better and above when lower is better", () => {
    expect(missesThreshold(higher(0.8), 0.79)).toBe(true);
    expect(missesThreshold(lower(200), 201)).toBe(true);
  });
  it("never marks a null value or a column without a threshold", () => {
    expect(missesThreshold(higher(0.8), null)).toBe(false);
    expect(missesThreshold(col("c"), 0)).toBe(false);
  });
});

describe("sortEvalMatrixRows", () => {
  it("sorts ascending and descending with nulls and missing cells last both ways", () => {
    // values a: 0.5, b: null, c: 0.9, d: (no cell), e: 0.5
    expect(ids(sortEvalMatrixRows(rows, cells, { columnId: "c1", order: "ascending" }))).toEqual(["a", "e", "c", "b", "d"]);
    expect(ids(sortEvalMatrixRows(rows, cells, { columnId: "c1", order: "descending" }))).toEqual(["c", "a", "e", "b", "d"]);
  });
  it("returns the given order for a null sort and for an all-null column, without mutating", () => {});
});

describe("summarizeEvalMatrixColumn", () => {
  it("gives min, max and the number of rows with no result", () => {
    expect(summarizeEvalMatrixColumn(rows, cells, "c1")).toEqual({ columnId: "c1", min: 0.5, max: 0.9, missing: 2 });
  });
  it("gives null min and max when every row is missing", () => {
    expect(summarizeEvalMatrixColumn(rows, [], "c1")).toEqual({ columnId: "c1", min: null, max: null, missing: 5 });
  });
});

it("describes every error in words", () => {
  expect(describeEvalMatrixError({ type: "duplicate-cell", rowId: "r", columnId: "c" }))
    .toBe('Two cells share row "r" and column "c".');
});
```

Fill in the empty bodies with the assertions their names state.

- [ ] **Step 2: Run them and see them fail** — `pnpm vitest run tests/unit/eval-matrix-state.test.ts`, expect module-not-found.
- [ ] **Step 3: Implement the module** (no React, no imports beyond types). `getCellValue` looks cells up by `rowId` and `columnId`; the component builds a `Map` keyed by row then column once per render rather than calling it per cell.
- [ ] **Step 4: Run the tests** — same command, expect PASS.
- [ ] **Step 5: Commit** — `git add registry/evalcn/ui/eval-matrix-state.ts tests/unit/eval-matrix-state.test.ts && git commit -m "feat(eval-matrix): add state module with validation, thresholds, sorting and summaries"`

---

### Task 2: Eval Matrix component

**Files:**
- Create: `registry/evalcn/ui/eval-matrix.tsx`
- Test: `tests/unit/eval-matrix.test.tsx`, `tests/unit/eval-matrix.types.test.tsx`

**Interfaces:**
- Consumes: everything from Task 1.
- Produces:

```ts
export * from "./eval-matrix-state";
export interface EvalMatrixCellRef { rowId: string; columnId: string }
export type EvalMatrixProps = {
  /** Table caption; also names the scroll region. */
  label: string;
  rows: readonly EvalMatrixRow[];
  columns: readonly EvalMatrixColumn[];
  cells: readonly EvalMatrixCell[];
  /** Header of the row-label column. Default "Model". */
  rowHeader?: string;
  className?: string;
} & (
  | { sort: EvalMatrixSort | null; onSortChange: (sort: EvalMatrixSort | null) => void }
  | { sort?: never; onSortChange?: never }
) & (
  | {
      onCellSelect: (rowId: string, columnId: string) => void;
      selectedCell?: EvalMatrixCellRef | null;
      /** Let null cells be selected too. Default false. */
      selectEmpty?: boolean;
    }
  | { onCellSelect?: never; selectedCell?: never; selectEmpty?: never }
);
export function EvalMatrix(props: EvalMatrixProps): React.JSX.Element;
```

Rendering (exact copy in quotes):
- Invalid configuration: a `<section>` with the label as heading and a `role="alert"` list of `describeEvalMatrixError` lines; no table.
- No rows or no columns: the label heading and "No results to show yet." as text; no table.
- Otherwise a `<table>` with `<caption>` = `label`, a header row (`<th scope="col">` for `rowHeader` and each column label), and one `<tr>` per row in `sortEvalMatrixRows` order with a `<th scope="row">` holding the row label. The row header column is `sticky left-0` with a solid card background. The table sits in a wrapper with `overflow-x-auto`; when there are no cell buttons the wrapper is `role="region"`, `aria-labelledby` the caption id and `tabIndex={0}`, so keyboard users can scroll it.
- A cell shows `column.format(value)`, or "No result" for `null`. A cell that `missesThreshold` also shows the threshold label as text on a second line, and a tint from the `destructive` token at low opacity.
- With sorting wired, each column header holds a `<button>` naming the column, and its `<th>` has `aria-sort` "ascending", "descending" or "none". Activating cycles: none, then "descending" when higher is better or "ascending" when lower is better (best first), then the other order, then none (`onSortChange(null)`).
- With `onCellSelect`, each selectable cell (non-null, or any with `selectEmpty`) holds one `<button type="button">` whose accessible name is `"{row label}, {column label}: {cell text}"` (with ", {threshold label}" appended when it misses), so the visible text is inside the name. The selected cell's button has `aria-current="true"` and a visible non-color marker (a border). Exactly one button has `tabIndex={0}`: the selected cell's, else the first selectable cell; the rest have `-1`. ArrowRight and ArrowLeft move to the nearest selectable cell in the row in that direction; ArrowDown and ArrowUp move to the nearest row in that direction with a selectable cell in the same column; Home and End go to the first and last selectable cell in the row; Ctrl+Home and Ctrl+End to the first and last in the table. At an edge nothing moves. Enter and Space select (native button behavior). Arrow keys pressed with Alt or Meta are left alone.
- Below the table, a list with one line per column: "{label}: from {format(min)} to {format(max)}" with ", {n} with no result" when `missing > 0`; "{label}: no results" when min is null.

- [ ] **Step 1: Write the failing behavior tests** in `tests/unit/eval-matrix.test.tsx`:

```tsx
it("renders a native table with a caption, column headers and row headers", () => {
  // getByRole("table", { name: label }); columnheader names include rowHeader and each column label;
  // rowheader names are the row labels in input order.
});
it("shows null and missing cells as No result, never 0 or NaN", () => {
  // cell text "No result" for both; document text has no "NaN".
});
it("shows the threshold label as text on cells that miss it", () => {});
it("shows configuration errors in an alert and renders no table", () => {});
it("says so when there are no rows or columns", () => {});
it("summarizes each column's range and missing count in text", () => {
  // "Accuracy: from 0.50 to 0.90, 2 with no result"; "Latency: no results"
});
it("sorts through header buttons with aria-sort, best first, and keeps nulls last", async () => {
  // click the Accuracy header button: onSortChange({ columnId, order: "descending" });
  // rerender with that sort: aria-sort="descending" on its th and rows reorder, nulls last;
  // click again: ascending; again: null.
});
it("makes the scroll region focusable only when there are no cell buttons", () => {});
it("selects a cell with a button whose name includes the row, column and value", async () => {
  // user.click(getByRole("button", { name: "Model A, Accuracy: 0.90" })) → onCellSelect("model-a", "accuracy")
});
it("does not offer a button for a null cell unless selectEmpty is set", () => {});
it("is one tab stop and moves with arrow keys, Home and End, skipping cells without buttons", async () => {
  // Tab into the table focuses the first selectable button; ArrowRight skips a null cell;
  // ArrowDown skips a row whose cell in that column is null; End goes to the row's last;
  // ArrowRight at the right edge stays; Ctrl+End goes to the last selectable cell.
});
it("marks the selected cell with aria-current and makes it the tab stop", () => {});
it("has no axe violations with and without selection and sorting", async () => {
  // expect(await axe(container)).toHaveNoViolations() for both renders.
});
```

Each comment states what the test asserts; write those assertions.

- [ ] **Step 2: Write the type contract** in `tests/unit/eval-matrix.types.test.tsx`: `@ts-expect-error` for `sort` without `onSortChange`, `onSortChange` without `sort`, `selectedCell` without `onCellSelect`, `selectEmpty` without `onCellSelect`, a column without `format`, a cell with `value: undefined`; plus one valid render with everything and one with nothing optional.
- [ ] **Step 3: Run both and see them fail** — `pnpm vitest run tests/unit/eval-matrix.test.tsx tests/unit/eval-matrix.types.test.tsx`.
- [ ] **Step 4: Implement `EvalMatrix`** with the MIT header (title "Eval Matrix, from evalcn") below `"use client"`. Focus movement uses refs to the cell buttons keyed by row and column id, never DOM queries by text.
- [ ] **Step 5: Run the tests and `pnpm check`** — expect PASS.
- [ ] **Step 6: Commit** — `git commit -m "feat(eval-matrix): add native-table Eval Matrix with thresholds, sorting and roving cell selection"`

---

### Task 3: Eval Matrix registry item, fixtures, harness and Playwright spec

**Files:**
- Modify: `registry.json`; Create: `scripts/smoke/eval-matrix.tsx`
- Create: `fixtures/matrix.ts`, `app/examples/eval-matrix-example.tsx`; Modify: `app/examples/[slug]/page.tsx`
- Create: `tests/e2e/eval-matrix.spec.ts`

**Interfaces:**
- Consumes: Task 2's exports.
- Produces: `matrixMetadata` (`{ source: "synthetic", note: string }`), `matrixRows` (four synthetic models), `matrixColumns` (Accuracy 0 to 1 higher-is-better formatted to two decimals with threshold `{ value: 0.8, label: "Below target" }`; Latency in ms lower-is-better formatted "{n} ms" with threshold `{ value: 800, label: "Too slow" }`; Refusal rate as a percentage lower-is-better, no threshold), `matrixCells` (at least one `null` and one missing cell). Route `/examples/eval-matrix` with `width`, `theme`, `select=1` (wire `onCellSelect` and show the selected cell's ids as text in `data-testid="selected-cell"`), `sort=1` (wire sorting).

- [ ] **Step 1: Add the registry item**: `name` "eval-matrix", `type` "registry:component", `title` "Eval Matrix", `author` "evalcn", a one-sentence description, `dependencies: []`, `registryDependencies: ["utils"]`, both files with `target` `@components/evalcn/<file>`, `categories` `["evaluation", "ai"]`, `meta: { "since": "0.4.0" }`.
- [ ] **Step 2: Write the smoke template**: a `"use client"` default export `EvalMatrixSmoke` that renders the matrix with sorting and selection wired through `useState`, data inline.
- [ ] **Step 3: Write the fixtures and harness**, following `fixtures/review-items.ts` and `app/examples/review-queue-example.tsx` (hydration flag, synthetic note, width wrapper with `maxWidth: 100%`).
- [ ] **Step 4: Write the spec**:

```ts
test("selects cells from the keyboard alone", async ({ page }) => {
  // select=1, 320px: Tab into the table, ArrowRight/ArrowDown/End move focus as specified,
  // Enter selects; selected-cell shows the row and column ids; the table scrolls inside its
  // container (document width does not exceed the viewport).
});
test("sorts from the keyboard with nulls last", async ({ page }) => {
  // sort=1: Tab to the Latency header button, Enter: rows ordered fastest first, the row with
  // no latency last; aria-sort reads "ascending".
});
test("has no axe violations in light and dark themes", async ({ page }) => {});
```

- [ ] **Step 5: Run** `pnpm vitest run tests/unit/registry-items.test.ts` (if present), `pnpm registry:build`, and `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome pnpm e2e tests/e2e/eval-matrix.spec.ts --trace off` — expect PASS. Then `pnpm smoke` (or `EVALCN_SMOKE_OFFLINE_INIT=1 pnpm smoke` where ui.shadcn.com is unreachable) — expect `[smoke] PASS` listing eval-matrix.
- [ ] **Step 6: Commit** — `git commit -m "feat(eval-matrix): publish registry item with smoke template, fixtures, harness and Playwright spec"`

---

### Task 4: Eval Matrix docs page

**Files:**
- Create: `components/demos/eval-matrix-demo.tsx`, `components/demos/states/eval-matrix-states.tsx`
- Modify: `app/docs/content.tsx`, `app/page.tsx`, `README.md`, `tests/unit/docs-states.test.tsx`

**Interfaces:**
- Consumes: Task 2's exports, Task 3's fixtures, `StateDoc` from `app/docs/content.tsx`.
- Produces: `EvalMatrixDemo`, `EvalMatrixEmptyState`, `EvalMatrixInvalidState`, `EvalMatrixMissingValuesState`, `EvalMatrixNarrowState`, and an `"eval-matrix"` entry in `componentDocs`.

- [ ] **Step 1: Write the failing tests** (extend `tests/unit/docs-states.test.tsx`): each state renders what it promises, asserted inside the component (the empty text, an alert line from `describeEvalMatrixError`, "No result" cells and the column summary, a 320px wrapper), and each passes `expect(await axe(container)).toHaveNoViolations()`; the demo renders the table and says its scores are synthetic.
- [ ] **Step 2: Run and see them fail** — `pnpm vitest run tests/unit/docs-states.test.tsx`.
- [ ] **Step 3: Write the demo** (sorting and selection wired; the selected cell's details shown in text below) **and the states.**
- [ ] **Step 4: Add the docs entry** with every `ComponentDoc` field including `states`, `motion` ("This component doesn't animate."), and `appResponsibilities` (where the scores come from and what they mean; don't present synthetic or partial runs as benchmark results; give each matrix its own label when several share a page; set the page language). Usage notes state the deviation (no form or embedded mode) and the threshold rule. Keyboard rows cover Tab, the arrows, Home/End, Ctrl+Home/End, Enter/Space and the sort buttons.
- [ ] **Step 5: Landing and README**: set Eval Matrix to `status: "preview"` with `href: "/docs/eval-matrix"` in `app/page.tsx`; add a README line in the same form as the Review Queue line.
- [ ] **Step 6: Run `pnpm check`**, then commit — `git commit -m "docs(eval-matrix): add docs page, demo, states and landing entry"`

---

### Task 5: Model Leaderboard state module

**Files:**
- Create: `registry/evalcn/ui/model-leaderboard-state.ts`
- Test: `tests/unit/model-leaderboard-state.test.ts`

**Interfaces:**
- Produces:

```ts
export type MetricDirection = "higher-is-better" | "lower-is-better";
export type SortOrder = "ascending" | "descending";
export interface LeaderboardMetric { id: string; label: string; direction: MetricDirection; format: (value: number) => string }
export interface LeaderboardInterval { lower: number; upper: number }
export interface LeaderboardMetricValue { value: number | null; interval: LeaderboardInterval | null }
export interface LeaderboardEntry {
  id: string;
  label: string;
  /** 1-based competition rank from the consumer: 1, 2, 2, 4. */
  rank: number;
  /** Non-negative integer, or null when unknown. */
  sampleCount: number | null;
  metrics: Readonly<Record<string, LeaderboardMetricValue | undefined>>;
  /** null: the entry is new. Omitted: unknown. */
  previousRank?: number | null;
}
export interface LeaderboardSort { metricId: string; order: SortOrder }
export type LeaderboardConfigError =
  | { type: "invalid-entry-id"; index: number }
  | { type: "duplicate-entry-id"; entryId: string }
  | { type: "invalid-metric-id"; index: number }
  | { type: "duplicate-metric-id"; metricId: string }
  | { type: "invalid-rank"; entryId: string; expected: readonly number[] }
  | { type: "invalid-previous-rank"; entryId: string }
  | { type: "invalid-sample-count"; entryId: string }
  | { type: "unknown-metric"; entryId: string; metricId: string }
  | { type: "non-finite-value"; entryId: string; metricId: string }
  | { type: "invalid-interval"; entryId: string; metricId: string }
  | { type: "interval-without-value"; entryId: string; metricId: string }
  | { type: "unknown-plot-metric"; metricId: string }
  | { type: "unknown-sort-metric"; metricId: string };
export function validateLeaderboard(input: {
  entries: readonly LeaderboardEntry[];
  metrics: readonly LeaderboardMetric[];
  plotMetricId?: string;
  sort?: LeaderboardSort | null;
}): readonly LeaderboardConfigError[];
export function describeLeaderboardError(error: LeaderboardConfigError): string;
/** Stable; null or absent values last in both orders; never touches rank. */
export function sortLeaderboardEntries(
  entries: readonly LeaderboardEntry[],
  sort: LeaderboardSort | null,
): readonly LeaderboardEntry[];
export function isTied(entries: readonly LeaderboardEntry[], entry: LeaderboardEntry): boolean;
export type RankChange =
  | { kind: "up"; by: number }
  | { kind: "down"; by: number }
  | { kind: "same" }
  | { kind: "new" }
  | { kind: "unknown" };
export function getRankChange(entry: LeaderboardEntry): RankChange;
export interface SampleCountSummary { min: number | null; max: number | null; differ: boolean; unknown: number }
export function summarizeSampleCounts(entries: readonly LeaderboardEntry[]): SampleCountSummary;
/** Shared axis for one metric: the smallest and largest of every value and bound; null when nothing is plotted. */
export function getPlotDomain(entries: readonly LeaderboardEntry[], metricId: string): { min: number; max: number } | null;
```

Rules:
- Ranks: entries arrive in rank order. Entry 0 must have rank 1. Entry i (i > 0) must have rank equal to entry i−1's (a tie) or to i + 1. The first entry that breaks this gets `invalid-rank` with `expected` holding the allowed ranks (`[1]` for entry 0, `[previous, i + 1]` otherwise, deduplicated), and later entries are not checked for rank. A rank that isn't a positive integer is also `invalid-rank`.
- `previousRank`, when a number, must be a positive integer. `sampleCount`, when a number, must be a non-negative integer.
- An interval is invalid when a bound is non-finite or `lower > upper`. An interval with a `null` value is `interval-without-value`.
- Error copy (exact): "Entry {index+1} has no id." / "Two entries share the id "{entryId}"." / "Metric {index+1} has no id." / "Two metrics share the id "{metricId}"." / "The rank of "{entryId}" should be {expected joined with " or "}, using competition ranking (1, 2, 2, 4)." / "The previous rank of "{entryId}" isn't a positive whole number." / "The sample count of "{entryId}" isn't a whole number of zero or more." / ""{entryId}" has a value for a metric that isn't listed: "{metricId}"." / "The value of "{metricId}" for "{entryId}" isn't a finite number." / "The interval of "{metricId}" for "{entryId}" is reversed or isn't finite." / ""{entryId}" has an interval for "{metricId}" but no value." / "The plot uses a metric that isn't listed: "{metricId}"." / "The leaderboard is sorted by a metric that isn't listed: "{metricId}"."

- [ ] **Step 1: Write the failing tests**

```ts
describe("validateLeaderboard ranks", () => {
  it.each([[[1, 2, 3]], [[1, 1, 3]], [[1, 2, 2, 4]], [[1, 1, 1, 4]]])("accepts %j", (ranks) => {
    expect(validateLeaderboard({ entries: entriesWithRanks(ranks), metrics })).toEqual([]);
  });
  it("rejects a gap after a tie and names the entry", () => {
    expect(validateLeaderboard({ entries: entriesWithRanks([1, 2, 2, 3]), metrics }))
      .toEqual([{ type: "invalid-rank", entryId: "e4", expected: [2, 4] }]);
  });
  it("rejects a 0-based first rank, a non-integer and out-of-order ranks", () => {
    expect(validateLeaderboard({ entries: entriesWithRanks([0, 1]), metrics })[0])
      .toEqual({ type: "invalid-rank", entryId: "e1", expected: [1] });
    // [1, 2.5] and [2, 1] each report the first entry that breaks the rule.
  });
});
it("rejects bad intervals, intervals without values, non-finite values and unknown metrics", () => {});
it("rejects invalid sample counts and previous ranks, and accepts null for both", () => {});
it("rejects a plot or sort metric that isn't listed", () => {});
it("describes errors in words", () => {
  expect(describeLeaderboardError({ type: "invalid-rank", entryId: "e4", expected: [2, 4] }))
    .toBe('The rank of "e4" should be 2 or 4, using competition ranking (1, 2, 2, 4).');
});
it("sorts by a metric with null and absent values last both ways, without changing ranks", () => {});
it("marks ties", () => {
  // ranks 1, 2, 2, 4: isTied true for both 2s, false for 1 and 4
});
it("works out rank change", () => {
  expect(getRankChange({ ...e, rank: 2, previousRank: 5 })).toEqual({ kind: "up", by: 3 });
  expect(getRankChange({ ...e, rank: 4, previousRank: 1 })).toEqual({ kind: "down", by: 3 });
  expect(getRankChange({ ...e, rank: 2, previousRank: 2 })).toEqual({ kind: "same" });
  expect(getRankChange({ ...e, rank: 2, previousRank: null })).toEqual({ kind: "new" });
  expect(getRankChange({ ...e, rank: 2 })).toEqual({ kind: "unknown" });
});
it("summarizes sample counts", () => {
  expect(summarizeSampleCounts(entriesWithCounts([500, 500]))).toEqual({ min: 500, max: 500, differ: false, unknown: 0 });
  expect(summarizeSampleCounts(entriesWithCounts([180, 500, null]))).toEqual({ min: 180, max: 500, differ: true, unknown: 1 });
});
it("gets a plot domain from values and bounds, ignoring missing ones", () => {});
```

Fill in empty bodies with the assertions their names state.

- [ ] **Step 2: Run and see them fail**; **Step 3: Implement** (no React); **Step 4: Run, expect PASS**; **Step 5: Commit** — `git commit -m "feat(model-leaderboard): add state module with competition-rank validation, sorting and summaries"`

---

### Task 6: Model Leaderboard component

**Files:**
- Create: `registry/evalcn/ui/model-leaderboard.tsx`
- Test: `tests/unit/model-leaderboard.test.tsx`, `tests/unit/model-leaderboard.types.test.tsx`

**Interfaces:**
- Consumes: everything from Task 5.
- Produces:

```ts
export * from "./model-leaderboard-state";
export type ModelLeaderboardProps = {
  label: string;
  entries: readonly LeaderboardEntry[];
  metrics: readonly LeaderboardMetric[];
  /** The metric drawn as interval whiskers on a shared axis. No plot column without it. */
  plotMetricId?: string;
  className?: string;
} & (
  | { sort: LeaderboardSort | null; onSortChange: (sort: LeaderboardSort | null) => void }
  | { sort?: never; onSortChange?: never }
);
export function ModelLeaderboard(props: ModelLeaderboardProps): React.JSX.Element;
```

Rendering (exact copy in quotes):
- Invalid configuration: heading plus a `role="alert"` list of `describeLeaderboardError` lines; no table. No entries: "No models to show yet."
- A sample-count note above the table, only when `summarizeSampleCounts` says `differ` or `unknown > 0`: "Sample counts differ, from {min} to {max} per model." and/or "{unknown} {model|models} {has|have} no sample count." Followed always by nothing else; ranks are the consumer's and the note makes no claim about them.
- A native `<table>` with `<caption>` = `label`. Columns: "Rank", "Model" (`<th scope="row">` per entry), "Change" (only when some entry's `previousRank` is not `undefined`), one per metric, "Samples", and the plot column when `plotMetricId` is set (header "{metric label} interval").
- Rank cell: the rank, plus ", tied" as text when `isTied`.
- Change cell: up → arrow "↑" (`aria-hidden`) then "Up {by}"; down → "↓" then "Down {by}"; same → "No change"; new → "New"; unknown → "Not known".
- Metric cell: `format(value)`, then "({format(lower)} to {format(upper)})" when there is an interval, or "No interval" as muted text when the interval is `null`; "No result" when the value is `null` or the metric is absent.
- Samples cell: the count, or "No count".
- Plot cell: an `aria-hidden` SVG on the shared `getPlotDomain` axis: a whisker from lower to upper with end caps and a point at the value; only a point when there's no interval (never a zero-width whisker); nothing when there's no value. The cell's text equivalent is the metric cell, so the SVG carries no information of its own. Colors from `currentColor` and tokens.
- Sorting, when wired: each metric header holds a button, `aria-sort` on its `<th>`, cycling none, best first (by direction), the other order, none. A "Rank" header button restores `onSortChange(null)`. Sorting reorders rows only; rank text never changes.

- [ ] **Step 1: Write the failing tests**

```tsx
it("renders ranks with ties in text, in the order given", () => {
  // rows' rank cells read "1", "2, tied", "2, tied", "4"
});
it("shows rank change as an arrow, a number and a word, and New or Not known", () => {
  // "Up 3", "Down 1", "No change", "New", "Not known"; the arrows are aria-hidden
});
it("hides the Change column when no entry has a previous rank", () => {});
it("shows intervals in text, No interval when missing, and No result for missing values", () => {});
it("never draws a zero-width whisker", () => {
  // the entry with a null interval renders a point and no line element in its plot SVG;
  // the SVG is aria-hidden
});
it("shows each row's sample count and a note when counts differ or are unknown", () => {
  // "Sample counts differ, from 180 to 500 per model." and "1 model has no sample count."; "No count" in that row
});
it("omits the sample note when every count is the same", () => {});
it("shows configuration errors in an alert and no table", () => {});
it("sorts by a metric through header buttons without changing ranks, nulls last", async () => {});
it("has no axe violations with and without sorting and the plot", async () => {
  // expect(await axe(container)).toHaveNoViolations() for both
});
```

Each comment states the assertion to write.

- [ ] **Step 2: Type contract**: `@ts-expect-error` for `sort` without `onSortChange`, `onSortChange` without `sort`, an entry without `rank`, a metric value without `interval`, a metric without `format`; plus a valid render with and without sorting.
- [ ] **Step 3: Run both and see them fail**; **Step 4: Implement** with the MIT header (title "Model Leaderboard, from evalcn"); **Step 5: Run the tests and `pnpm check`**; **Step 6: Commit** — `git commit -m "feat(model-leaderboard): add Model Leaderboard with tie text, rank change, intervals and sample counts"`

---

### Task 7: Model Leaderboard registry item, fixtures, harness and Playwright spec

**Files:**
- Modify: `registry.json`; Create: `scripts/smoke/model-leaderboard.tsx`
- Create: `fixtures/leaderboard.ts`, `app/examples/model-leaderboard-example.tsx`; Modify: `app/examples/[slug]/page.tsx`
- Create: `tests/e2e/model-leaderboard.spec.ts`

**Interfaces:**
- Consumes: Task 6's exports.
- Produces: `leaderboardMetadata` (`{ source: "synthetic", note: string }`), `leaderboardMetrics` (Win rate as a percentage higher-is-better; Latency "{n} ms" lower-is-better), `leaderboardEntries` (five synthetic models, ranks 1, 2, 2, 4, 5; one with a `null` win-rate interval; sample counts 500, 500, 480, 180, `null`; previous ranks covering up, down, same and `null`). Route `/examples/model-leaderboard` with `width`, `theme`, `sort=1`, `plot=1`.

- [ ] **Step 1: Registry item** as in Task 3 Step 1 with `name` "model-leaderboard", `title` "Model Leaderboard", both files, `meta.since` "0.4.0".
- [ ] **Step 2: Smoke template** `ModelLeaderboardSmoke` with sorting and the plot wired.
- [ ] **Step 3: Fixtures and harness**, labeled synthetic, saying the ranks and scores are invented.
- [ ] **Step 4: Spec**:

```ts
test("sorts from the keyboard without changing ranks", async ({ page }) => {
  // sort=1, plot=1, 320px: Tab to the Latency header button, Enter: rows fastest first, the
  // entry with no latency last, rank cells still read their original ranks; Tab to Rank, Enter:
  // original order back. The table scrolls inside its container.
});
test("reads ties, rank change, missing intervals and differing sample counts as text", async ({ page }) => {});
test("has no axe violations in light and dark themes", async ({ page }) => {});
```

- [ ] **Step 5: Run** the registry build, the spec in Chromium (as in Task 3 Step 5) and `pnpm smoke` — expect PASS listing model-leaderboard.
- [ ] **Step 6: Commit** — `git commit -m "feat(model-leaderboard): publish registry item with smoke template, fixtures, harness and Playwright spec"`

---

### Task 8: Model Leaderboard docs page

**Files:**
- Create: `components/demos/model-leaderboard-demo.tsx`, `components/demos/states/model-leaderboard-states.tsx`
- Modify: `app/docs/content.tsx`, `app/page.tsx`, `README.md`, `tests/unit/docs-states.test.tsx`

**Interfaces:**
- Produces: `ModelLeaderboardDemo`, `LeaderboardEmptyState`, `LeaderboardInvalidRanksState`, `LeaderboardMissingDataState`, `LeaderboardNarrowState`, and a `"model-leaderboard"` entry in `componentDocs`.

- [ ] **Step 1: Failing tests** in `tests/unit/docs-states.test.tsx`, as in Task 4 Step 1: the invalid-ranks state shows the `invalid-rank` sentence in an alert; the missing-data state shows "No interval", "No result" and "No count" inside the table and the sample note; each passes axe.
- [ ] **Step 2: Run and see them fail.**
- [ ] **Step 3: Demo and states.**
- [ ] **Step 4: Docs entry** with every field, including `motion` ("This component doesn't animate.") and `appResponsibilities`: compute ranks, intervals and any significance testing yourself and say how; use competition ranking; show where the numbers came from and when; don't present synthetic data as benchmark results. Usage notes say plainly that the component never computes a rank or makes a significance claim, and state the deviation (no form or embedded mode).
- [ ] **Step 5: Landing and README** — Model Leaderboard to `status: "preview"` with `href: "/docs/model-leaderboard"`; README line.
- [ ] **Step 6: Run `pnpm check`**, then commit — `git commit -m "docs(model-leaderboard): add docs page, demo, states and landing entry"`
