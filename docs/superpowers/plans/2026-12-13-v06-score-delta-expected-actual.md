# v0.6 Score Delta and Expected / Actual Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Write the backlog wave's rules into AGENTS.md (WP-8). Then ship Score Delta (WP-9) and Expected / Actual (WP-10), each as an independent registry item with docs, states, one Playwright spec and a smoke install.

**Architecture:** Three work packages, three branches, three PRs. WP-8 is docs-only and merges first. WP-9 and WP-10 don't depend on each other. Each component is a pure `*-state.ts` (types, validation, computation; no React) plus a `.tsx` that re-exports it. Both are display components: no `mode`, no `value`/`onValueChange`, no completion or decision helper. That's a documented deviation, as for Eval Matrix.

**Tech Stack:** React 19, strict TypeScript, Next.js 15 App Router, Tailwind CSS v4 with shadcn tokens, Vitest with Testing Library and jest-axe, Playwright with @axe-core/playwright, shadcn CLI 4.24, pnpm.

**Spec:** `docs/superpowers/specs/2026-12-12-backlog-wave-design.md`, sections 1 and 2 and "AGENTS.md changes". AGENTS.md wins any disagreement once WP-8 has merged.

## Global Constraints

- Installable source in `registry/evalcn/ui/`. Targets are `@components/evalcn/<file>`. No installed file is shared between components. Each component exports its own types, so `MetricDirection`-like unions are re-declared, not imported.
- State files open with `export {};` above the MIT header (copy it from `registry/evalcn/ui/eval-matrix-state.ts`). `.tsx` files put the header below `"use client"`. Header titles: "Score Delta, from evalcn" and "Expected / Actual, from evalcn".
- No runtime dependencies. `dependencies: []`, `registryDependencies: ["utils"]`.
- Missing data is `null` and renders as text: "No result", "No baseline". `NaN` and `Infinity` never render.
- Invalid input is rejected with a reason in words and never coerced, clamped or trimmed.
- No color-only meaning. Every verdict is a visible word.
- `@container` queries only. shadcn tokens. Score Delta's two extra colors ship as `cssVars` in its registry item. This is the first item to ship any, so the smoke run checks that they land.
- One Playwright spec per item: keyboard-only use, a 320px container, dark theme, axe in light and dark. Run locally with `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome pnpm e2e <spec> --trace off`. Specs never rely on Tab wrapping (Firefox doesn't wrap), and never call `evaluateAll` on role-`region` locators (Firefox crashes).
- `pnpm smoke` needs `scripts/smoke/<item>.tsx` importing `@/registry/evalcn/ui/<item>`. Use `EVALCN_SMOKE_OFFLINE_INIT=1` where ui.shadcn.com is unreachable.
- Registry JSON is generated with `shadcn build`. `public/r/` is never edited or committed.
- Synthetic fixtures say plainly that the numbers are invented and aren't benchmark results.
- Docs navigation: if PR #25 (site redesign) has merged, add the slug to `componentGroups` in `components/docs/component-nav.tsx` (Measure group, after Model Leaderboard) and a blurb in `components/docs/landing/component-index.tsx`. Otherwise add a `status: "preview"` entry to `app/page.tsx`'s roadmap. Either way, add the README line.
- After adding docs states, run the docs-page e2e and `tests/unit/docs-page.test.tsx`. Duplicate landmark names and duplicate React keys have broken docs pages before.
- Clean room: no chatcn source, prose, demo content or fixtures.
- Copy reads like a person talking.

## Review Focus

1. Floating-point noise in Score Delta: `value: 0.3`, `baseline: 0.1 + 0.2` with `tolerance: 0`. Expected: the verdict isn't `unchanged` (exact rule), but the share display shows "<0.1 pts" with a sign, never "+0.0 pts" or "-0.0 pts". Pinned in Task 2.
2. A share of exactly 0 or 1, and a baseline of 0 with `showRelative`. Expected: 0 and 1 are valid, and a 0 baseline gives "No relative change (baseline is 0)", never "Infinity%". Pinned in Tasks 2 and 3.
3. Expected / Actual objects with keys `__proto__`, `constructor`, `""`, `a/b` and `a~b`. Expected: each is an ordinary field. Pointers escape `/` and `~`. The empty key displays as `[""]`. Nothing throws. Pinned in Task 6.
4. A deeply nested or cyclic value passed to Expected / Actual. Expected: a cycle is rejected as `cycle` and depth past 100 as `too-deep`, each with its readable path, before any comparison runs and without a stack overflow. Pinned in Task 6.
5. `NaN` in both expected and actual at the same path. Expected: rejected as `non-finite-number`, never reported as a match or a difference. Pinned in Task 6.

---

# WP-8: AGENTS.md rules for the backlog wave

**Branch:** `claude/backlog-agents-rules-<suffix>`, off `main` after this plan merges.

### Task 1: AGENTS.md roadmap, fixed requirements and dependency lines

**Files:**
- Modify: `AGENTS.md`

- [ ] **Step 1: Component Roadmap.** After the six-item list and the releases line, add: "Backlog wave, approved 2026-12-12: 7. score-delta, 8. expected-actual, 9. rubric-builder (block), 10. confidence-rating, 11. eval-run-summary (block). Releases: v0.6 Score Delta and Expected / Actual, v0.7 Rubric Builder and Confidence Rating, v0.8 Eval Run Summary." In the backlog sentence, remove Score Delta, Confidence Rating, Expected / Actual and Rubric Builder from the list, so that it names Response Feedback, Multi-response Compare and "others in the project packet".
- [ ] **Step 2: Fixed requirements.** Add one block for each of the five, each a lead sentence plus bullets, condensed from the spec's Rules sections. Include only what must hold:
  - Score Delta: share versus number, points not relative for shares, tolerance and verdict rule, visible verdict word, `null` handling, rejection list.
  - Expected / Actual: JSON `null` is a value and missing means an absent key, key order ignored, arrays by index, strict typed leaf equality, no string normalization, the four statuses, one row per structural mismatch or missing subtree, JSON Pointer identity, the rejection list.
  - Rubric Builder: the draft value, one validator, locked existing ids and option values, weights as shares, test-run rules, inline confirmation for destructive edits.
  - Confidence Rating: own-judgment confidence, ordinal decision with `position` and `size`, 2 to 7 levels, reason rules.
  - Eval Run Summary: computes only the pass rate, required `erroredCases`, the formula in text, differing case totals visible, mismatched metric kind or direction rejected, no significance claim.
  Add to the Rubric Scorer block: "Criterion, anchor, option and boolean labels are non-empty. Issues carry an optional field and index."
- [ ] **Step 3: Dependency Policy.** Add "Score Delta: none", "Expected / Actual: none", "Rubric Builder: none", "Confidence Rating: none" and "Eval Run Summary: none".
- [ ] **Step 4: Check.** Run `pnpm lint` and expect a pass (Markdown isn't linted, but the run catches a stray file). Read the diff and check that every rule in the spec's Rules sections that is a "must" appears, and that no UI detail (glyphs, tints, copy) does.
- [ ] **Step 5: Commit, push, open the PR.** Commit message: `docs(agents): add the backlog wave's roadmap, fixed requirements and dependency lines`.

---

# WP-9: Score Delta

**Branch:** `claude/score-delta-<suffix>`, off `main` after WP-8 merges.

## File structure

| File | Responsibility |
| --- | --- |
| `registry/evalcn/ui/score-delta-state.ts` (create) | Types, validation, `getScoreDelta`, error copy. |
| `registry/evalcn/ui/score-delta.tsx` (create) | `ScoreDelta`. Re-exports the state module. |
| `tests/unit/score-delta-state.test.ts`, `tests/unit/score-delta.test.tsx`, `tests/unit/score-delta.types.test.tsx` (create) | Unit, behavior, type contract. |
| `fixtures/score-deltas.ts` (create) | Synthetic metrics covering every state. |
| `app/examples/score-delta-example.tsx` (create), `app/examples/[slug]/page.tsx` (modify) | Harness. |
| `tests/e2e/score-delta.spec.ts` (create) | The one spec. |
| `components/demos/score-delta-demo.tsx`, `components/demos/states/score-delta-states.tsx` (create) | Docs demo and states. |
| `registry.json`, `scripts/smoke/score-delta.tsx`, `tests/unit/registry-items.test.ts` (modify, create, modify) | Registry item, smoke template, expected item list and `SINCE`. |
| `app/docs/content.tsx`, docs nav or `app/page.tsx`, `README.md`, `tests/unit/docs-states.test.tsx` (modify) | Docs. |

### Task 2: Score Delta state module

**Files:**
- Create: `registry/evalcn/ui/score-delta-state.ts`
- Test: `tests/unit/score-delta-state.test.ts`

**Interfaces:**
- Produces:

```ts
export type ScoreDeltaKind = "share" | "number";
export type ScoreDeltaDirection = "higher-is-better" | "lower-is-better" | "neutral";
export type ScoreDeltaVerdict = "better" | "worse" | "higher" | "lower" | "unchanged";
export interface ScoreDeltaInput {
  label: string;
  value: number | null;
  baseline: number | null;
  kind: ScoreDeltaKind;
  direction: ScoreDeltaDirection;
  tolerance?: number;   // default 0
  precision?: number;   // share only, integer 0 to 4, default 1
}
export type ScoreDeltaError =
  | { type: "empty-label" }
  | { type: "non-finite"; field: "value" | "baseline" }
  | { type: "share-out-of-range"; field: "value" | "baseline" }
  | { type: "invalid-tolerance" }
  | { type: "invalid-precision" };
export type ScoreDeltaResult =
  | { status: "invalid"; errors: readonly ScoreDeltaError[] }
  | { status: "no-value" }
  | { status: "no-baseline"; value: number }
  | { status: "compared"; value: number; baseline: number; delta: number;
      /** delta / |baseline|; null when baseline is 0. */
      relative: number | null; verdict: ScoreDeltaVerdict;
      /** Share only: |delta| in points rounds to 0 at `precision` while the verdict isn't unchanged. */
      belowPrecision: boolean };
export function validateScoreDelta(input: ScoreDeltaInput): readonly ScoreDeltaError[];
export function describeScoreDeltaError(error: ScoreDeltaError, label: string): string;
export function getScoreDelta(input: ScoreDeltaInput): ScoreDeltaResult;
```

Error copy (exact): "The metric has no name." / "The {value|baseline} for {label} isn't a finite number." / "The {value|baseline} for {label} is a share, so it has to be between 0 and 1." / "The tolerance for {label} has to be a finite number of 0 or more." / "The precision for {label} has to be a whole number from 0 to 4."

- [ ] **Step 1: Write the failing tests**

```ts
describe("getScoreDelta", () => {
  it("reports no value before no baseline", () => {
    expect(getScoreDelta(share({ value: null, baseline: null }))).toEqual({ status: "no-value" });
    expect(getScoreDelta(share({ value: 0.8, baseline: null }))).toEqual({ status: "no-baseline", value: 0.8 });
  });
  it("calls a rise better when higher is better and worse when lower is better", () => {
    expect(verdict(share({ value: 0.82, baseline: 0.788 }))).toBe("better");
    expect(verdict(num({ value: 120, baseline: 100, direction: "lower-is-better" }))).toBe("worse");
  });
  it("says higher or lower for a neutral metric", () => {
    expect(verdict(num({ value: 90, baseline: 100, direction: "neutral" }))).toBe("lower");
  });
  it("counts a change within tolerance as unchanged, inclusive", () => {
    expect(verdict(num({ value: 101, baseline: 100, tolerance: 1 }))).toBe("unchanged");
    expect(verdict(num({ value: 101.01, baseline: 100, tolerance: 1 }))).toBe("better");
  });
  it("flags a share change that rounds to zero points but isn't unchanged", () => {
    const r = getScoreDelta(share({ value: 0.3, baseline: 0.1 + 0.2 }));
    expect(r).toMatchObject({ status: "compared", belowPrecision: true });
    expect(r.status === "compared" && r.verdict).not.toBe("unchanged");
  });
  it("gives a null relative change for a zero baseline", () => {
    expect(getScoreDelta(num({ value: 5, baseline: 0 }))).toMatchObject({ relative: null });
  });
  it("accepts shares of exactly 0 and 1", () => {
    expect(getScoreDelta(share({ value: 1, baseline: 0 })).status).toBe("compared");
  });
});

describe("validateScoreDelta", () => {
  it("rejects every invalid field, in field order", () => {
    expect(validateScoreDelta(share({ label: " ", value: NaN, baseline: 1.2, tolerance: -1, precision: 1.5 }))).toEqual([
      { type: "empty-label" },
      { type: "non-finite", field: "value" },
      { type: "share-out-of-range", field: "baseline" },
      { type: "invalid-tolerance" },
      { type: "invalid-precision" },
    ]);
  });
  it("ignores precision for numbers", () => {
    expect(validateScoreDelta(num({ value: 1, baseline: 1, precision: 9 }))).toEqual([]);
  });
});

it("describes errors in words", () => {
  expect(describeScoreDeltaError({ type: "share-out-of-range", field: "baseline" }, "Accuracy"))
    .toBe("The baseline for Accuracy is a share, so it has to be between 0 and 1.");
});
```

`share(...)` and `num(...)` are local helpers that fill `label: "Accuracy"`, the kind, and `direction: "higher-is-better"`. `verdict(...)` returns the result's verdict.

- [ ] **Step 2: Run them and see them fail.** Run `pnpm vitest run tests/unit/score-delta-state.test.ts` and expect module-not-found.
- [ ] **Step 3: Implement the module.** The verdict compares `Math.abs(delta) <= tolerance`. `belowPrecision` compares `Math.round(Math.abs(delta) * 100 * 10 ** precision) === 0`, and only for shares. Invalid input returns `invalid` before any other status.
- [ ] **Step 4: Run the tests.** Same command, expect PASS.
- [ ] **Step 5: Commit.** `feat(score-delta): add state module with verdicts, tolerance and validation`

### Task 3: Score Delta component

**Files:**
- Create: `registry/evalcn/ui/score-delta.tsx`
- Test: `tests/unit/score-delta.test.tsx`, `tests/unit/score-delta.types.test.tsx`

**Interfaces:**
- Consumes: everything from Task 2.
- Produces:

```ts
export * from "./score-delta-state";
interface ScoreDeltaCommonProps {
  label: string; value: number | null; baseline: number | null;
  direction: ScoreDeltaDirection; tolerance?: number;
  baselineLabel?: string;           // default "baseline"
  layout?: "inline" | "tile";       // default "inline"
  className?: string;
}
export type ScoreDeltaProps = ScoreDeltaCommonProps & (
  | { kind: "share"; precision?: number; format?: (value: number) => string;
      formatChange?: never; showRelative?: never }
  | { kind: "number"; format: (value: number) => string;
      formatChange?: (delta: number) => string; showRelative?: boolean; precision?: never }
);
export function ScoreDelta(props: ScoreDeltaProps): React.JSX.Element;
```

Rendering (exact copy in quotes):
- The share default format is a percent with `precision` decimals ("82.0%"). The share change is "+3.2 pts" or "−3.2 pts" (U+2212 for the minus sign). Below precision it is "<0.1 pts" with the sign of the delta, at that precision.
- The number change defaults to the sign followed by `format(Math.abs(delta))`, and uses `formatChange(delta)` when given. The relative change is " (+12.5%)", with one decimal.
- The verdict word is visible: "better", "worse", "higher", "lower" or "unchanged". With "unchanged", the change text reads "no change".
- The glyph ▲, ▼ or = is in an `aria-hidden` span.
- Inline, the layout reads as one sentence, e.g. "Accuracy 82.0%, +3.2 pts from baseline 78.8%, better". No baseline reads "Accuracy 82.0%, No baseline". No value reads "Accuracy: No result".
- Tile: a `<section aria-labelledby>` with the label as its heading, the value large, the change line with glyph and verdict, and a line "Baseline 78.8%".
- Tint: `better` uses `text-[var(--evalcn-delta-better)]` and `worse` uses `text-[var(--evalcn-delta-worse)]` on the change line. The other verdicts have no tint.
- Invalid: inline renders `<span>` "Can't show {label}: {first error}". The tile renders `role="alert"` holding every error.

- [ ] **Step 1: Write the failing behavior tests**

```tsx
it("reads as one sentence inline, with the verdict visible", () => {
  render(<ScoreDelta label="Accuracy" kind="share" value={0.82} baseline={0.788} direction="higher-is-better" />);
  expect(screen.getByText(/Accuracy 82\.0%, \+3\.2 pts from baseline 78\.8%, better/)).toBeVisible();
});
it("never shows +0.0 pts", () => {
  // value 0.3, baseline 0.1 + 0.2: text contains "<0.1 pts", and not "0.0 pts".
});
it("shows no value and no baseline as text, never 0 or NaN", () => {});
it("shows a relative change only for numbers with showRelative, and explains a zero baseline", () => {
  // baseline 0: "No relative change (baseline is 0)"; no "Infinity".
});
it("says no change and unchanged within tolerance", () => {});
it("hides the glyph from assistive tech", () => {});
it("renders the tile as a labelled section with the baseline line", () => {
  // getByRole("region", { name: "Accuracy" }) contains "Baseline 78.8%".
});
it("shows invalid input as text inline and as an alert in a tile", () => {});
it("has no axe violations in both layouts", async () => {});
```

- [ ] **Step 2: Write the type contract.** Use `@ts-expect-error` for: `kind="number"` without `format`; `kind="share"` with `showRelative`; `kind="share"` with `formatChange`; `kind="number"` with `precision`; `value={undefined}`. Add one valid render for each kind.
- [ ] **Step 3: Run both and see them fail.** `pnpm vitest run tests/unit/score-delta.test.tsx tests/unit/score-delta.types.test.tsx`
- [ ] **Step 4: Implement `ScoreDelta`.**
- [ ] **Step 5: Run the tests and `pnpm check`.** Expect PASS.
- [ ] **Step 6: Commit.** `feat(score-delta): add inline and tile Score Delta with visible verdicts`

### Task 4: Score Delta registry item, fixtures, harness and Playwright spec

**Files:**
- Modify: `registry.json`, `tests/unit/registry-items.test.ts`, `app/examples/[slug]/page.tsx`
- Create: `scripts/smoke/score-delta.tsx`, `fixtures/score-deltas.ts`, `app/examples/score-delta-example.tsx`, `tests/e2e/score-delta.spec.ts`

**Interfaces:**
- Consumes: Task 3's exports.
- Produces: `scoreDeltaMetadata` (`{ source: "synthetic", note }`) and `scoreDeltaFixtures`, a readonly array of `ScoreDeltaProps` with stable `id`s: accuracy-up (share), latency-down (number, ms, lower-is-better), refusal-flat (share, within tolerance), length (neutral), no-baseline, no-value. Route `/examples/score-delta` with `width`, `theme` and `layout=tile|inline`.

- [ ] **Step 1: Add the registry item.** Name "score-delta", type `registry:component`, title "Score Delta", both files, `categories: ["evaluation", "ai"]`, `meta: { "since": "0.6.0" }`. Add `cssVars`:

```json
"cssVars": {
  "light": { "evalcn-delta-better": "oklch(0.45 0.12 150)", "evalcn-delta-worse": "oklch(0.5 0.17 27)" },
  "dark":  { "evalcn-delta-better": "oklch(0.78 0.13 150)", "evalcn-delta-worse": "oklch(0.72 0.15 27)" }
}
```

  Check each pair against `--card` for 4.5:1 contrast in both themes with the axe run in Step 4, and darken or lighten it if axe flags it. Add "score-delta" to the expected item list (at the end) and to `SINCE` in `tests/unit/registry-items.test.ts`.
- [ ] **Step 2: Write the smoke template.** A `"use client"` default export that renders one inline delta and one tile, each with inline data.
- [ ] **Step 3: Write the fixtures and harness**, following `fixtures/matrix.ts` and `app/examples/eval-matrix-example.tsx`.
- [ ] **Step 4: Write the spec**

```ts
test("reads every state at 320px with no sideways scroll", async ({ page }) => {
  // layout=tile, width=320: each fixture's verdict word or missing-data text is visible;
  // document.scrollingElement.scrollWidth <= viewport width.
});
test("has no axe violations in light and dark themes, inline and tile", async ({ page }) => {});
```

  Score Delta has nothing to operate, so "keyboard-only completion" means a test that tabs through the page and checks that focus never lands inside a delta (it has no interactive parts).
- [ ] **Step 5: Run the checks.** Run `pnpm vitest run tests/unit/registry-items.test.ts`, `pnpm registry:build`, the e2e spec, then `pnpm smoke`. Expect `[smoke] PASS`, and in the smoke app's `globals.css`, `--evalcn-delta-better` under `:root` and `.dark`. Add that grep as an assertion in `scripts/smoke-install.sh` only if the script already checks installed files. Otherwise check by hand and say so in the PR.
- [ ] **Step 6: Commit.** `feat(score-delta): publish registry item with cssVars, smoke template, fixtures, harness and spec`

### Task 5: Score Delta docs page

**Files:**
- Create: `components/demos/score-delta-demo.tsx`, `components/demos/states/score-delta-states.tsx`
- Modify: `app/docs/content.tsx`, docs nav (see Global Constraints), `README.md`, `tests/unit/docs-states.test.tsx`

**Interfaces:**
- Consumes: Tasks 3 and 4, and `StateDoc` from `app/docs/content.tsx`.
- Produces: `ScoreDeltaDemo`, `ScoreDeltaNoValueState`, `ScoreDeltaNoBaselineState`, `ScoreDeltaUnchangedState`, `ScoreDeltaLowerIsBetterState`, `ScoreDeltaNeutralState`, `ScoreDeltaInvalidState`, `ScoreDeltaNarrowState`, and a `"score-delta"` entry in `componentDocs`.

- [ ] **Step 1: Write the failing tests** in `tests/unit/docs-states.test.tsx`. Each state renders what it promises: "No result"; "No baseline"; "no change" with "unchanged"; "better" on a drop in latency; "lower" with no tint class; the error text; a 320px tile. Each passes axe. The demo says its numbers are invented.
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Write the demo and the states.** The demo is a small run report: three tiles plus an inline sentence.
- [ ] **Step 4: Add the docs entry.** Fill every `ComponentDoc` field:
  - Usage notes: why there's no mode; points versus relative change for shares; the tolerance advice for `number` ("set `tolerance` at least as large as the smallest change your format shows").
  - Keyboard: one row saying it has no controls.
  - Motion: "This component doesn't animate."
  - What your app still has to do: where the baseline comes from, and that a "better" verdict is about direction, not significance.
  - Known limitations: no history or sparkline, and one metric per component.
- [ ] **Step 5: Docs navigation and README** (see Global Constraints).
- [ ] **Step 6: Run `pnpm check`, `tests/unit/docs-page.test.tsx` and the docs-page e2e.** Then commit `docs(score-delta): add docs page, demo, states and navigation entry`, push, and open the PR.

---

# WP-10: Expected / Actual

**Branch:** `claude/expected-actual-<suffix>`, off `main` after WP-8 merges.

## File structure

| File | Responsibility |
| --- | --- |
| `registry/evalcn/ui/expected-actual-state.ts` (create) | `JsonValue`, validation, comparison, path formatting, issue copy. |
| `registry/evalcn/ui/expected-actual.tsx` (create) | `ExpectedActual`. Re-exports the state module. |
| `tests/unit/expected-actual-state.test.ts`, `tests/unit/expected-actual.test.tsx`, `tests/unit/expected-actual.types.test.tsx` (create) | Tests. |
| `fixtures/expected-actual.ts` (create) | Synthetic extraction outputs: an invoice-like object, a tool call's arguments, a classification label. |
| `app/examples/expected-actual-example.tsx`, `tests/e2e/expected-actual.spec.ts` (create), `app/examples/[slug]/page.tsx` (modify) | Harness and spec. |
| `components/demos/expected-actual-demo.tsx`, `components/demos/states/expected-actual-states.tsx` (create) | Docs. |
| `registry.json`, `scripts/smoke/expected-actual.tsx`, `tests/unit/registry-items.test.ts`, `app/docs/content.tsx`, docs nav, `README.md`, `tests/unit/docs-states.test.tsx` | As in WP-9. |

### Task 6: Expected / Actual state module

**Files:**
- Create: `registry/evalcn/ui/expected-actual-state.ts`
- Test: `tests/unit/expected-actual-state.test.ts`

**Interfaces:**
- Produces:

```ts
export type JsonValue = null | boolean | number | string | readonly JsonValue[] | { readonly [key: string]: JsonValue };
export type ExpectedActualIssue =
  | { type: "not-json"; side: "expected" | "actual"; path: string; found: "undefined" | "function" | "symbol" | "bigint" | "object" }
  | { type: "non-finite-number"; side: "expected" | "actual"; path: string }
  | { type: "cycle"; side: "expected" | "actual"; path: string }
  | { type: "too-deep"; side: "expected" | "actual"; path: string }
  | { type: "invalid-tolerance" };
export type ExpectedActualRow =
  | { pointer: string; path: string; status: "match" | "different"; expected: JsonValue; actual: JsonValue }
  | { pointer: string; path: string; status: "missing"; expected: JsonValue }
  | { pointer: string; path: string; status: "unexpected"; actual: JsonValue };
export interface ExpectedActualCounts { match: number; different: number; missing: number; unexpected: number }
export type ExpectedActualResult =
  | { status: "invalid"; issues: readonly ExpectedActualIssue[] }
  | { status: "compared"; rows: readonly ExpectedActualRow[]; counts: ExpectedActualCounts; matches: boolean };
export const MAX_JSON_DEPTH = 100;
export function validateJsonValue(value: unknown, side: "expected" | "actual"): readonly ExpectedActualIssue[];
export function compareExpectedActual(expected: unknown, actual: unknown, options?: { tolerance?: number }): ExpectedActualResult;
/** Numbers are array indices, strings are object keys. A pointer alone can't tell index 0 from key "0". */
export function formatJsonPath(segments: readonly (string | number)[]): string;
export function describeExpectedActualIssue(issue: ExpectedActualIssue): string;
```

Rules the code must follow (from the spec):
- A "plain object" has `Object.getPrototypeOf(v)` equal to `Object.prototype` or `null`. Anything else that is an object and not an array is `not-json` with `found: "object"`.
- Keys come from `Object.keys`, and lookups use `Object.prototype.hasOwnProperty.call`.
- Rows are in document order: expected's keys in their order, then the keys only `actual` has, in actual's order. Array indices run in ascending order, and the indices past the shorter array are missing or unexpected.
- Equal means the same JSON type and `===`. For two numbers it means `Math.abs(a - b) <= tolerance`.
- Containers of different kinds (object against array, or a container against a primitive) make one `different` row. Two empty containers of the same kind make one `match` row.
- Pointers follow RFC 6901: the root is `""`, and `~` and `/` are escaped as `~0` and `~1`.
- `formatJsonPath` (each row's `path`, built during the walk): the root is "(root)". Identifier keys (`/^[A-Za-z_$][\w$]*$/`) join with `.`. Other keys use `["…"]` with JSON string escaping. Indices use `[n]`.

Issue copy (exact; `{path}` is the issue's `path`, already formatted): "The {side} value at {path} isn't JSON: it's {a function|undefined|a symbol|a bigint|an object that isn't plain data}." / "The {side} value at {path} is a number that isn't finite." / "The {side} value refers back to itself at {path}." / "The {side} value is nested more than 100 levels deep at {path}." / "The tolerance has to be a finite number of 0 or more."

- [ ] **Step 1: Write the failing tests**

```ts
it("ignores key order", () => {
  expect(compareExpectedActual({ a: 1, b: 2 }, { b: 2, a: 1 })).toMatchObject({ matches: true, counts: { match: 2 } });
});
it("compares arrays by index and reports the extra items", () => {
  const r = compareExpectedActual([1, 2], [2, 1, 3]);
  // rows: /0 different, /1 different, /2 unexpected
});
it("treats JSON null as a value and a missing key as missing", () => {
  expect(rows(compareExpectedActual({ a: null }, {}))).toEqual([{ pointer: "/a", status: "missing", expected: null }]);
  expect(rows(compareExpectedActual({ a: null }, { a: null }))[0].status).toBe("match");
});
it("never matches 1 and \"1\"", () => {});
it("matches 0 and -0, and numbers within tolerance", () => {});
it("compares strings exactly, with no trimming or normalization", () => {
  // "café" (precomposed) vs "café": different. "a " vs "a": different.
});
it("reports one row for a type mismatch and for a missing subtree", () => {
  // { a: { b: 1, c: 2 } } vs { a: [1] }: one /a different row.
  // { a: { b: 1, c: 2 } } vs {}: one /a missing row whose expected is { b: 1, c: 2 }.
});
it("treats __proto__, constructor, the empty key, a/b and a~b as ordinary keys", () => {
  const value = JSON.parse('{"__proto__":1,"constructor":2,"":3,"a/b":4,"a~b":5}');
  // pointers "/__proto__", "/constructor", "/", "/a~1b", "/a~0b"; all match against a copy.
});
it("rejects cycles, depth past 100, NaN, undefined, functions and class instances with their paths", () => {
  // const cyclic: Record<string, unknown> = {}; cyclic.self = cyclic → cycle at path "self".
  // depth 101 built iteratively → too-deep; { a: NaN } on both sides → two non-finite-number issues, no rows.
  // new Date() → not-json found "object".
});
it("formats paths for people", () => {
  expect(formatJsonPath([])).toBe("(root)");
  expect(formatJsonPath(["user", "first name", 0])).toBe('user["first name"][0]');
  expect(formatJsonPath(["items", 0, "sku"])).toBe("items[0].sku");
  expect(formatJsonPath(["0"])).toBe('["0"]');
});
```

- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement the module.** Validation runs before comparison and walks with an explicit stack, not recursion, tracking ancestors for cycle detection, so that depth 101 can't overflow. Comparison may recurse, because validation has already capped the depth at 100.
- [ ] **Step 4: Run the tests.** Expect PASS.
- [ ] **Step 5: Commit.** `feat(expected-actual): add structural JSON comparison with typed rows and validation`

### Task 7: Expected / Actual component

**Files:**
- Create: `registry/evalcn/ui/expected-actual.tsx`
- Test: `tests/unit/expected-actual.test.tsx`, `tests/unit/expected-actual.types.test.tsx`

**Interfaces:**
- Consumes: Task 6.
- Produces:

```ts
export * from "./expected-actual-state";
export interface ExpectedActualProps {
  label: string;
  expected: JsonValue;
  actual: JsonValue;
  tolerance?: number;
  defaultShowMatches?: boolean;   // default false
  className?: string;
}
export function ExpectedActual(props: ExpectedActualProps): React.JSX.Element;
```

Rendering (exact copy):
- Above the table: a verdict line, "Matches" or "Doesn't match", in bold. Then the summary, "{n} differences: {d} different, {m} missing, {u} not expected. {k} fields match." Zero counts are left out of the list, and "1 difference" and "1 field matches" are singular.
- A toggle, `<button aria-pressed>`, labelled "Show matching fields ({k})". It's hidden when `k` is 0. When everything matches and the toggle is off, the table area reads "Every field matches." instead of an empty table.
- `<table>` with `<caption>` holding the label. Columns are "Field", "Expected", "Actual" and "Result". The Field cells are `<th scope="row">` holding the path and are sticky on the left. Values are `JSON.stringify(value, null, 2)` in a `<pre>` with wrapping. A missing side reads "Not present".
- Result words: "Match", "Different", "Missing", "Not expected". Glyphs `=`, `≠`, `−`, `+` sit in `aria-hidden` spans. Non-match rows get `bg-muted/60`.
- Invalid input: the label as a heading and `role="alert"` with each issue's text. No table.
- The wrapper is `overflow-x-auto`. It is `role="region"`, `aria-labelledby` the caption and `tabIndex={0}`, because the table holds no controls (the same rule as Eval Matrix).

- [ ] **Step 1: Write the failing behavior tests**

```tsx
it("states the verdict and the counts in words", () => {
  // "Doesn't match" and "3 differences: 1 different, 1 missing, 1 not expected. 2 fields match."
});
it("hides matching rows until the toggle is pressed", async () => {
  // rows exclude matches; click "Show matching fields (2)" → aria-pressed true, match rows present.
});
it("says every field matches instead of an empty table", () => {});
it("shows a missing side as Not present and JSON strings with their quotes", () => {
  // 1 vs "1": cells read 1 and "1".
});
it("uses row headers for fields", () => {
  // getAllByRole("rowheader") names equal the displayed paths.
});
it("shows invalid input as an alert and no table", () => {});
it("has no axe violations, toggled and untoggled", async () => {});
```

- [ ] **Step 2: Write the type contract.** Use `@ts-expect-error` for `expected={undefined}`, `actual={new Date()}`, `actual={() => 1}`, and a missing `label`. Add one valid render with nested data.
- [ ] **Step 3: Run both and see them fail.**
- [ ] **Step 4: Implement `ExpectedActual`.** Rows are keyed by `pointer`.
- [ ] **Step 5: Run the tests and `pnpm check`.** Expect PASS.
- [ ] **Step 6: Commit.** `feat(expected-actual): add Expected / Actual table with verdict, summary and match toggle`

### Task 8: Expected / Actual registry item, fixtures, harness and Playwright spec

**Files:** as in the WP-10 file structure.

**Interfaces:**
- Produces: `expectedActualMetadata`. `expectedActualFixtures` with ids:
  - `invoice`: nested objects and arrays, one different, one missing, one not expected
  - `tool-call`: arguments that match except `1` against `"1"`
  - `label`: two strings that match
  - `null-vs-missing`
  - `long-text`: a 2,000-character string on both sides that differs by one word

  Route `/examples/expected-actual` with `fixture`, `width`, `theme` and `matches=1` (sets `defaultShowMatches`).

- [ ] **Step 1: Add the registry item** (`expected-actual`, `meta.since` "0.6.0", no cssVars). Add it to `tests/unit/registry-items.test.ts`.
- [ ] **Step 2: Write the smoke template, fixtures and harness.**
- [ ] **Step 3: Write the spec**

```ts
test("shows and hides matching fields from the keyboard alone at 320px", async ({ page }) => {
  // fixture=invoice, width=320: Tab reaches the toggle, Enter or Space flips aria-pressed and the match rows;
  // Tab then reaches the scroll region (focusable), ArrowRight scrolls it; the page itself doesn't scroll sideways.
});
test("wraps a long value without widening the page", async ({ page }) => {});
test("has no axe violations in light and dark themes", async ({ page }) => {});
```

- [ ] **Step 4: Run** the registry test, `pnpm registry:build`, the spec and `pnpm smoke`. Expect PASS.
- [ ] **Step 5: Commit.** `feat(expected-actual): publish registry item with smoke template, fixtures, harness and spec`

### Task 9: Expected / Actual docs page

**Files:** the docs rows of the WP-10 file structure.

**Interfaces:**
- Produces: `ExpectedActualDemo`, `ExpectedActualMatchesState`, `ExpectedActualMixedState`, `ExpectedActualTypeMismatchState`, `ExpectedActualSubtreeState`, `ExpectedActualNullState`, `ExpectedActualInvalidState`, `ExpectedActualNarrowState`, and an `"expected-actual"` entry in `componentDocs`.

- [ ] **Step 1: Write the failing state tests.** Each asserts its promise inside its own container: "Every field matches."; the summary line; `1` and `"1"`; one row for the subtree; "Missing" for `null` against an absent key; the alert text; 320px. Each passes axe, and each state has its own label, so no two tables share a name.
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Write the demo** (the invoice fixture, with a fixture picker made of native radio buttons) **and the states.**
- [ ] **Step 4: Add the docs entry.**
  - Usage notes: JSON `null` against missing, key order, arrays by index, strict types, no string normalization, tolerance.
  - Keyboard: Tab to the toggle, Space or Enter, and the scroll region with the arrow keys.
  - Motion: "This component doesn't animate."
  - What your app still has to do: parse the JSON yourself and show parse errors; decide what "expected" means for your task.
  - Known limitations: no order-insensitive arrays, no inline word diff in long strings (use Pairwise Compare for prose), and a large input renders every differing row.
- [ ] **Step 5: Docs navigation and README.**
- [ ] **Step 6: Run `pnpm check`, the docs-page unit test and the docs-page e2e.** Commit `docs(expected-actual): add docs page, demo, states and navigation entry`, push, and open the PR.
