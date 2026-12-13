# v0.6 Score Delta and Expected / Actual Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Write the backlog wave's rules into AGENTS.md (WP-8). Then ship Score Delta (WP-9) and Expected / Actual (WP-10), each as an independent registry item with docs, states, one Playwright spec and a smoke install.

**Architecture:** Three work packages, three branches, three PRs. WP-8 is docs-only and merges first. WP-9 and WP-10 don't depend on each other. Each component is a pure `*-state.ts` (types, validation, computation; no React) plus a `.tsx` that re-exports it. Both are display components: no `mode`, no `onValueChange`, no completion or decision helper. That's a documented deviation, as for Eval Matrix. Score Delta does take a `value` prop, which is the metric's number, not a judgment. Expected / Actual has no `value` at all.

**Tech Stack:** React 19, strict TypeScript, Next.js 15 App Router, Tailwind CSS v4 with shadcn tokens, Vitest with Testing Library and jest-axe, Playwright with @axe-core/playwright, shadcn CLI 4.24, pnpm.

**Spec:** `docs/superpowers/specs/2026-12-12-backlog-wave-design.md`, sections 1 and 2 and "AGENTS.md changes", including the parts marked "(revised 2026-12-13)". AGENTS.md wins any disagreement once WP-8 has merged.

**Revised 2026-12-13.** This plan follows the owner's rulings on the first external review and on the WP-8 final review. Task 1's AGENTS.md text, Tasks 2 to 5 (Score Delta) and Tasks 6a to 9 (Expected / Actual) changed. Task 6 is now two tasks, 6a (validation and limits) and 6b (comparison), because the input boundary and the node limit made it too large for one implementer.

## Global Constraints

- Installable source in `registry/evalcn/ui/`. Targets are `@components/evalcn/<file>`. No installed file is shared between components. Each component exports its own types, so `MetricDirection`-like unions are re-declared, not imported.
- State files open with `export {};` above the MIT header (copy it from `registry/evalcn/ui/eval-matrix-state.ts`). `.tsx` files put the header below `"use client"`. Header titles: "Score Delta, from evalcn" and "Expected / Actual, from evalcn".
- No runtime dependencies. `dependencies: []`, `registryDependencies: ["utils"]`.
- Missing data is `null` and renders as text: "No result", "No baseline". `NaN` and `Infinity` never render, and that includes a relative change.
- Invalid input is rejected with a reason in words and never coerced, clamped or trimmed. Derived values (a change, a relative change) are validated as well as the inputs.
- No color-only meaning. Every verdict is a visible word.
- `@container` queries only. shadcn tokens. Score Delta's two extra colors ship as `cssVars` in its registry item. This is the first item to ship any, so the smoke run checks that they land.
- One Playwright spec per item: keyboard-only use, a 320px container, dark theme, axe in light and dark. Run locally with `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome pnpm e2e <spec> --trace off`. Specs never rely on Tab wrapping (Firefox doesn't wrap), and never call `evaluateAll` on role-`region` locators (Firefox crashes).
- `pnpm smoke` needs `scripts/smoke/<item>.tsx` importing `@/registry/evalcn/ui/<item>`. Use `EVALCN_SMOKE_OFFLINE_INIT=1` where ui.shadcn.com is unreachable.
- Registry JSON is generated with `shadcn build`. `public/r/` is never edited or committed.
- Synthetic fixtures say plainly that the numbers are invented and aren't benchmark results.
- Numbers in copy use en-US digit grouping ("10,000", "2,340"). Format them with `Intl.NumberFormat("en-US")`, never the reader's locale, so tests are deterministic.
- Docs navigation: if PR #25 (site redesign) has merged, add the slug to `componentGroups` in `components/docs/component-nav.tsx` (Measure group, after Model Leaderboard) and a blurb in `components/docs/landing/component-index.tsx`. Otherwise add a `status: "preview"` entry to `app/page.tsx`'s roadmap. Either way, add the README line.
- After adding docs states, run `tests/unit/docs-page.test.tsx` and the `/docs/<slug>` block of the component's own Playwright spec (each docs task, Tasks 5 and 9, adds it with the page). Duplicate landmark names and duplicate React keys have broken docs pages before.
- Clean room: no chatcn source, prose, demo content or fixtures.
- Copy reads like a person talking.

**Lessons from the 2026-12-13 review of shipped components.** That review found these bugs in components that have already shipped. Their fixes are on separate PRs, and this plan's components must not repeat them.

- Records keyed by a consumer-supplied key are read through own keys only, with `Object.prototype.hasOwnProperty.call` or a `Map`, never a bare `obj[key]`. Expected / Actual already does this (Task 6a). Task 6b tests it with the keys "constructor", "toString", "__proto__" (built with `JSON.parse`) and "hasOwnProperty".
- No library API that a consumer on `lib` ES2021 can't typecheck, without a documented requirement: for example no `Object.hasOwn`, `Array.prototype.at`, `Array.prototype.findLast`, `toSorted`, `Object.groupBy` or `Intl.Segmenter`. Task 7's surrogate-safe cut needs only `charCodeAt`.
- A blank-text check treats any non-string as blank: `typeof v !== "string" || v.trim() === ""`. An untyped caller gets the explicit issue, such as Score Delta's `empty-label`, never a TypeError (Task 2).
- Every landmark across a docs page's example and its states has a unique role and name. PR #27's `docs-landmarks.test.tsx` checks this for every slug. Give each state's component its own label. A Score Delta tile is a `role="group"`, not a landmark, so repeated tile labels such as "Accuracy" don't collide (Task 3).

## Review Focus

1. Floating-point noise in Score Delta: `value: 0.3`, `baseline: 0.1 + 0.2` with `tolerance: 0`. Expected: the verdict isn't `unchanged` (exact rule), and the delta is negative, so the share display shows "−<0.1 pts" (U+2212), never "+0.0 pts" or "-0.0 pts". Pinned in Tasks 2 and 3.
2. A share of exactly 0 or 1, and a baseline of 0 with `showRelative`. Expected: 0 and 1 are valid, and a 0 baseline gives a relative change of `{ status: "unavailable", reason: "zero-baseline" }`, shown as "Relative change unavailable (zero baseline)", never "Infinity%". Pinned in Tasks 2 and 3.
3. Expected / Actual objects with keys `__proto__`, `constructor`, `""`, `a/b` and `a~b`. Expected: each is an ordinary field. Pointers escape `/` and `~`. The empty key displays as `[""]`. Nothing throws. Pinned in Task 6b.
4. A deeply nested or cyclic value passed to Expected / Actual. Expected: a cycle is rejected as `cycle` and depth past 100 as `too-deep`, each with its readable path, before any comparison runs and without a stack overflow. Pinned in Task 6a.
5. `NaN` in both expected and actual at the same path. Expected: rejected as `non-finite-number`, never reported as a match or a difference. Pinned in Task 6a.
6. Score Delta with `value: 1`, `baseline: Number.MIN_VALUE`, with `Number.MAX_VALUE / 10` against `1`, with `1e20` against `1`, and with `Number.MAX_VALUE` against `-Number.MAX_VALUE`. Expected: the first three are compared, with relative `{ status: "unavailable", reason: "out-of-range" }` ("Relative change unavailable (too large to show)"). In the second the ratio is finite but its percentage isn't. In the third the percentage is finite but 1e21 or more, where `toFixed` switches to exponent form. The fourth is invalid with `change-out-of-range` ("The change between the value and the baseline is too large to show."). None renders "Infinity" or exponent form. Pinned in Tasks 2 and 3.
7. Expected / Actual given a getter that throws, a sparse array, and an object with 20,000 keys. Expected: the getter is `accessor-property` and never runs, the hole is `sparse-array` at its index, and the wide object is `too-large` without the walk going past `maxNodes`. Pinned in Tasks 6a and 6b.

---

# WP-8: AGENTS.md rules for the backlog wave

**Branch:** `claude/backlog-agents-rules-<suffix>`, off `main` after this plan merges.

### Task 1: AGENTS.md roadmap, fixed requirements and dependency lines

**Files:**
- Modify: `AGENTS.md`

- [ ] **Step 1: Component Roadmap.** After the six-item list and the releases line, add: "Backlog wave, approved 2026-12-12: 7. score-delta, 8. expected-actual, 9. rubric-builder (block), 10. confidence-rating, 11. eval-run-summary (block). Releases: v0.6 Score Delta and Expected / Actual, v0.7 Rubric Builder and Confidence Rating, v0.8 Eval Run Summary." In the backlog sentence, remove Score Delta, Confidence Rating, Expected / Actual and Rubric Builder from the list, so that it names Response Feedback, Multi-response Compare and "others in the project packet".
- [ ] **Step 2: Fixed requirements.** In the Rubric Scorer block, after "Weights must be finite and nonnegative. Rubric ids must be unique and non-empty.", add this bullet:

```markdown
- Criterion, anchor, option and boolean labels, when given, are non-empty. Issues carry optional `criterionIndex`, `field` and `index` locations.
```

  Then add these five blocks after the Span Annotator block, exactly as written:

```markdown
**Score Delta.** A display component that shows one metric's value against a baseline, with the change and a verdict in words. It has a `value` prop (the metric's number). It has no `mode`, no `onValueChange` and no completion or decision helper, because it collects no judgment. Its docs say why, as Eval Matrix's do.

- `kind` is `"share"` or `"number"`. A share is a fraction in [0, 1]. A number needs a `format`, and omitting it must fail to compile.
- `tolerance` is in the value's own units (a fraction for shares), finite and >= 0. Verdict: `|delta| <= tolerance` is `unchanged`. Otherwise the metric's direction decides: better or worse, or higher or lower for a neutral metric. The verdict is a visible word in every layout, never color or a glyph alone.
- A share's change is in percentage points, never a relative percentage. A share's change that rounds to zero at `precision` decimal places of points, while the verdict isn't `unchanged`, shows as less than the smallest step at that precision (0.1 points by default), with the delta's sign. It is never shown as a signed zero. Number changes get no such rule.
- A number's relative change is `delta / |baseline|`. It is computed for every number, shown only on request, and is a discriminated state, never a nullable number: available, unavailable because the baseline is 0, unavailable because the ratio, as a percentage, isn't finite or is 1e21 or more in magnitude, or not applicable for a share. An unavailable relative change reads as text, never `Infinity`, `NaN` or exponent form.
- A `null` value reads "No result". A `null` baseline shows the value and "No baseline". Neither has a change or a verdict.
- Reject with a reason in words, in place of the delta: a non-finite value or baseline, a share outside [0, 1], an invalid tolerance or precision, an empty label, or a change (`value - baseline`) that isn't finite. Derived values are validated, not just the inputs. Never clamp or coerce.

**Expected / Actual.** A display component that compares an expected JSON value with an actual one, field by field, in a native table. It has no `mode`, no `value` or `onValueChange`, and no completion or decision helper, because it collects no judgment. Its docs say why.

- JSON `null` is a value. Missing means an absent key. The docs say so, because `null` means missing elsewhere in evalcn.
- Object key order is ignored. Arrays compare by index.
- Leaves compare strictly: same type, and `===` (so `0` and `-0` match). Numbers match within a finite, nonnegative `tolerance`. Strings compare exactly, with no trimming, case folding or Unicode normalization.
- Statuses are `match`, `different`, `missing` (in expected only) and `unexpected` (in actual only). Each is a word, not color.
- Two empty containers of the same kind match. A structural mismatch (object against array, or a container against a primitive) is one `different` row. A missing or unexpected subtree is one row at its root. The comparison does not descend into either.
- Row identity is the RFC 6901 JSON Pointer, with `~0` and `~1` escaping. Keys such as `__proto__` and `constructor` are ordinary keys.
- Input is read only through `Reflect.ownKeys` and own property descriptors, never `obj[key]`, so a getter never runs. Reject, with the path where it breaks, before any comparison runs: `undefined`, functions, symbols, bigints, `NaN` and infinities, non-plain objects, cycles, nesting deeper than 100, sparse arrays, arrays with extra properties, symbol keys, getters and setters, non-enumerable keys on plain objects, an invalid tolerance or limit. A cycle never overflows the stack. A `Proxy` can't be detected and is outside the supported contract.
- Size limits are explicit and configurable. `maxNodes` (default 10,000, counted across both values) bounds validation and comparison: past it the result is `too-large` and no rows are built. `maxRows` (default 500) and `maxValueLength` (default 2,000 characters) limit display only, and say in text what isn't shown. The verdict, the counts and matching always cover every row and full values.
- The verdict ("Matches" or "Doesn't match") and the counts are in text.

**Rubric Builder.** A block for writing or revising a `Rubric`, the type Rubric Scorer consumes. It installs Rubric Scorer's files unchanged. It has form and embedded modes.

- The controlled `value` is a draft whose numeric fields are strings, so a half-typed number is representable. `getRubricBuilderDecision` returns a real `Rubric`, or `null` when the draft is incomplete. Completion stays pure.
- There is one validator. Completion parses the draft, then runs Rubric Scorer's `validateRubric`. The builder never accepts a rubric the scorer rejects, or the reverse. Each issue maps back to its criterion and field.
- A criterion that came from an existing rubric keeps its id, and each existing categorical option keeps its value. They are read-only, unless they were empty or duplicated when the rubric was loaded, so a person can fix them. The lock is decided at load time, so a new id that copies a locked one is the duplicate, and never unlocks it. The rubric id stays editable. Versioning is the consumer's job.
- A boolean or categorical criterion that is not scored has no mapping, so it stays out of the aggregate. When it is scored, every option needs a score.
- Weights show as shares of the total over the numeric criteria and the boolean or categorical ones with a mapping, whatever their weight. The others say they don't count toward the score, and a total of 0 says so in text.
- An optional test run renders Rubric Scorer's own result, so the aggregate comes from the scorer's code. One test at a time. A result for an earlier draft is labeled. Nothing updates after unmount.
- Removing a non-blank item, or changing a criterion's kind, needs an inline, non-modal confirmation. When a saved score may reference the item, the confirmation says so. Ordering uses buttons, not drag and drop.
- A rejected save keeps the draft.
- `compareRubricRevisions(previous, next)` validates both rubrics and classifies each change by the scorer's own math. A change is breaking when an answer valid under `previous` becomes invalid or normalizes to a different `s`, or when the weighted, eligible criteria or their weights change. `comparable` means no breaking change. Given a `publishedRubric`, the builder reports the breaking changes under a polite status summary without blocking saving, and form-mode `onSubmit` receives the comparison. Issuing a new rubric id or version stays the consumer's job.

**Confidence Rating.** A judgment component for a reviewer's confidence in their own judgment. It is not a marker of model uncertainty.

- The scale is ordinal, ordered least to most confident, with 2 to 7 levels. The decision is `{ level, position, size, scaleId?, reason? }`: the level's `value`, its 1-based `position` and the scale's `size`. It never carries an invented interval number.
- Reject: fewer than 2 or more than 7 levels, an empty or duplicate level value, an empty label, a blank `scaleId`, a reason rule that names no level, a `value.level` that is not in the scale.
- The reason rule is `"off"`, `"optional"`, `"required"`, or required at or below a named level. The reason field is never trimmed or rewritten. The decision carries the trimmed reason, and only when it is non-empty and the rule isn't `"off"`.
- Reason rules apply only once a level is chosen. When `required` is false and no level is chosen, completion is complete whatever the reason rule says, and the decision is `{ level: null }` (with `scaleId` when given). It never carries a reason.
- An optional `scaleId`, non-empty when given, is copied into every decision. Positions from differently configured scales aren't comparable, and `scaleId` is how a consumer tells them apart.
- Native radios, no shortcuts.

**Eval Run Summary.** A display block that summarizes one run, optionally against a baseline run. It installs Score Delta's files unchanged. It has no `mode`.

- It computes exactly one figure, the pass rate. Duration, cost and mean score appear only as metrics the consumer supplies.
- `erroredCases` is required (`"count-as-failed"` or `"exclude"`), because either default would invent a methodology. The formula is stated in text next to the figure.
- Pass rate is `passed / (passed + failed + errored)` with `"count-as-failed"` and `passed / (passed + failed)` with `"exclude"`. Skipped cases are never in the denominator. It is `null` when its denominator is 0. `counts: null` reads as text.
- Counts must be nonnegative safe integers, and their total and the pass-rate denominator must be safe integers too. Otherwise the counts are rejected.
- Metrics pair with the baseline's by `id`. A pair whose `kind` or `direction` differs is a configuration error. A metric the baseline lacks shows "No baseline", unless the runs' datasets differ, when it reads as not compared like every other metric. A baseline-only metric is listed.
- A `number` metric declares a non-empty `unit`, and any metric may declare a non-empty `methodId`. A pair whose unit or method differs, including a method given on one side only, is shown but not compared, with the reason in text. A kind or direction mismatch contradicts the consumer's own metric definition. A unit or method change can be real history.
- A run may declare a non-empty `datasetId`. With a baseline, the summary says in text whether the datasets are the same, different or not confirmed. When both are given and differ, nothing is compared: no metric delta and no pass-rate delta.
- Run ids and metric ids are non-empty, metric ids are unique within a run, and a run and its baseline must not share an id. Anything Score Delta rejects is rejected too.
- When the total cases differ between run and baseline, a visible note says the figures cover different cases.
- Verdict words describe direction only. The block makes no significance claim.
```

- [ ] **Step 3: Dependency Policy.** Add "Score Delta: none", "Expected / Actual: none", "Rubric Builder: none", "Confidence Rating: none" and "Eval Run Summary: none".
- [ ] **Step 4: Check.** Run `pnpm lint` and expect a pass (Markdown isn't linted, but the run catches a stray file). Read the diff against the text dictated in Step 2, which goes in exactly as written: check that all of it is there, word for word, and remove nothing from it. Then read it against the spec's Rules sections, including the parts marked "(revised 2026-12-13)", and check that every rule that is a "must" appears.
- [ ] **Step 5: Commit, push, open the PR.** Commit message: `docs(agents): add the backlog wave's roadmap, fixed requirements and dependency lines`.

---

# WP-9: Score Delta

**Branch:** `claude/score-delta-<suffix>`, off `main` after WP-8 merges.

## File structure

| File | Responsibility |
| --- | --- |
| `registry/evalcn/ui/score-delta-state.ts` (create) | Types, validation, `getScoreDelta`, `formatShare`, error copy. |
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
  tolerance?: number;   // default 0, in the value's own units (a fraction for shares)
  precision?: number;   // share only, integer 0 to 4, default 1
}
export type ScoreDeltaError =
  | { type: "empty-label" }
  | { type: "non-finite"; field: "value" | "baseline" }
  | { type: "share-out-of-range"; field: "value" | "baseline" }
  | { type: "invalid-tolerance" }
  | { type: "invalid-precision" }
  /** value and baseline are finite, but value - baseline isn't. Only kind "number" can reach it. */
  | { type: "change-out-of-range" };
export type ScoreDeltaRelative =
  | { status: "available"; value: number }
  | { status: "unavailable"; reason: "zero-baseline" | "out-of-range" }
  | { status: "not-applicable" };   // kind "share"
export type ScoreDeltaResult =
  | { status: "invalid"; errors: readonly ScoreDeltaError[] }
  | { status: "no-value" }
  | { status: "no-baseline"; value: number }
  | { status: "compared"; value: number; baseline: number; delta: number;
      /** delta / |baseline| for kind "number", computed whether or not the component shows it. */
      relative: ScoreDeltaRelative; verdict: ScoreDeltaVerdict;
      /** Share only: |delta| in points rounds to 0 at `precision` while the verdict isn't unchanged. */
      belowPrecision: boolean };
export function validateScoreDelta(input: ScoreDeltaInput): readonly ScoreDeltaError[];
export function describeScoreDeltaError(error: ScoreDeltaError, label: string): string;
/** The share default format: a percent with `precision` decimals (default 1), e.g. 0.82 → "82.0%". */
export function formatShare(value: number, precision?: number): string;
export function getScoreDelta(input: ScoreDeltaInput): ScoreDeltaResult;
```

Error copy (exact): "The metric has no name." / "The {value|baseline} for {label} isn't a finite number." / "The {value|baseline} for {label} is a share, so it has to be between 0 and 1." / "The tolerance for {label} has to be a finite number of 0 or more." / "The precision for {label} has to be a whole number from 0 to 4." / "The change between the value and the baseline is too large to show."

Rules the tests pin:
- The label is empty when it isn't a string or trims to "", so an untyped caller gets `empty-label`, never a TypeError.
- `ScoreDeltaInput` has no `showRelative`. The relative change is computed for every `number` result, and Task 3 decides whether to show it.
- `change-out-of-range` is checked last, and only when `value` and `baseline` are both non-null finite numbers: `!Number.isFinite(value - baseline)`. Shares are in [0, 1], so a share can't reach it.
- Relative change: `not-applicable` for shares. For numbers, `baseline === 0` (true for -0 too) is `unavailable` with `zero-baseline`. Otherwise `r = delta / Math.abs(baseline)`. When `r` and `r * 100` are both finite and `Math.abs(r * 100) < 1e21`, it is `available`. Anything else is `unavailable` with `out-of-range`, so a ratio whose percentage overflows never renders as "Infinity%", and a percentage of 1e21 or more, where `toFixed` switches to exponent form, never renders as "1e+22%".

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
  it("doesn't flag a tiny share change that is within tolerance", () => {
    expect(getScoreDelta(share({ value: 0.3, baseline: 0.1 + 0.2, tolerance: 0.001 })))
      .toMatchObject({ status: "compared", verdict: "unchanged", belowPrecision: false });
  });
  it("accepts shares of exactly 0 and 1", () => {
    expect(getScoreDelta(share({ value: 1, baseline: 0 })).status).toBe("compared");
  });
});

describe("relative change", () => {
  it("divides by |baseline|, so a negative baseline keeps the delta's sign", () => {
    expect(relative(num({ value: 120, baseline: 100 }))).toEqual({ status: "available", value: 0.2 });
    expect(relative(num({ value: -80, baseline: -100 }))).toEqual({ status: "available", value: 0.2 });
    expect(relative(num({ value: -120, baseline: -100 }))).toEqual({ status: "available", value: -0.2 });
  });
  it("is unavailable for a zero baseline, including -0", () => {
    expect(relative(num({ value: 5, baseline: 0 }))).toEqual({ status: "unavailable", reason: "zero-baseline" });
    expect(relative(num({ value: 5, baseline: -0 }))).toEqual({ status: "unavailable", reason: "zero-baseline" });
  });
  it("is unavailable when the ratio overflows over a tiny baseline", () => {
    expect(relative(num({ value: 1, baseline: Number.MIN_VALUE })))
      .toEqual({ status: "unavailable", reason: "out-of-range" });
  });
  it("is unavailable when the ratio is finite but its percentage isn't", () => {
    expect(relative(num({ value: Number.MAX_VALUE / 10, baseline: 1 })))
      .toEqual({ status: "unavailable", reason: "out-of-range" });
  });
  it("is unavailable when the percentage would print in exponent form", () => {
    expect(relative(num({ value: 1e20, baseline: 1 })))
      .toEqual({ status: "unavailable", reason: "out-of-range" });
  });
  it("doesn't apply to shares", () => {
    expect(relative(share({ value: 0.82, baseline: 0.788 }))).toEqual({ status: "not-applicable" });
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
  it("treats a non-string label as empty instead of throwing", () => {
    for (const label of [undefined, null, 5]) {
      expect(validateScoreDelta(share({ label: label as unknown as string, value: 0.8, baseline: 0.7 })))
        .toEqual([{ type: "empty-label" }]);
    }
  });
  it("rejects a change too large to represent", () => {
    expect(getScoreDelta(num({ value: Number.MAX_VALUE, baseline: -Number.MAX_VALUE })))
      .toEqual({ status: "invalid", errors: [{ type: "change-out-of-range" }] });
  });
  it("checks the change only when both numbers are finite", () => {
    expect(validateScoreDelta(num({ value: Infinity, baseline: -Number.MAX_VALUE })))
      .toEqual([{ type: "non-finite", field: "value" }]);
  });
});

it("describes errors in words", () => {
  expect(describeScoreDeltaError({ type: "share-out-of-range", field: "baseline" }, "Accuracy"))
    .toBe("The baseline for Accuracy is a share, so it has to be between 0 and 1.");
  expect(describeScoreDeltaError({ type: "change-out-of-range" }, "Requests"))
    .toBe("The change between the value and the baseline is too large to show.");
});

it("formats shares as a percent at the given precision", () => {
  expect(formatShare(0.82)).toBe("82.0%");
  expect(formatShare(0.82, 0)).toBe("82%");
  expect(formatShare(1, 2)).toBe("100.00%");
});
```

`share(...)` and `num(...)` are local helpers that fill `label: "Accuracy"`, the kind, and `direction: "higher-is-better"`. `verdict(...)` returns the result's verdict, and `relative(...)` returns the `compared` result's `relative`.

- [ ] **Step 2: Run them and see them fail.** Run `pnpm vitest run tests/unit/score-delta-state.test.ts` and expect module-not-found.
- [ ] **Step 3: Implement the module.** The verdict compares `Math.abs(delta) <= tolerance`. `belowPrecision` is `Math.round(Math.abs(delta) * 100 * 10 ** precision) === 0 && verdict !== "unchanged"`, and only for shares. `formatShare` is `` `${(value * 100).toFixed(precision)}%` ``. Invalid input returns `invalid` before any other status, and the relative change follows the rules above.
- [ ] **Step 4: Run the tests.** Same command, expect PASS.
- [ ] **Step 5: Commit.** `feat(score-delta): add state module with verdicts, tolerance, relative change and validation`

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
  label: string;
  /** The metric's number. Not a judgment: Score Delta has no mode and no onValueChange. */
  value: number | null;
  baseline: number | null;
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
- The share default format is `formatShare(value, precision)` ("82.0%"). The share change is "+3.2 pts" or "−3.2 pts" (U+2212 for the minus sign). Below precision it is "+<0.1 pts" or "−<0.1 pts", with the delta's sign before the "<" and the same U+2212 minus sign, and the step at that precision ("+<0.01 pts" at precision 2).
- The number change defaults to the sign followed by `format(Math.abs(delta))`, and uses `formatChange(delta)` when given.
- Relative change, only with `showRelative` and a verdict other than "unchanged":
  - Available: it follows the change as " (+12.5%)", signed, with one decimal. Task 2 keeps an available percentage below 1e21 in magnitude, so `toFixed(1)` never gives exponent form.
  - Unavailable: it is its own sentence after the verdict, "Relative change unavailable (zero baseline)" or "Relative change unavailable (too large to show)". Inline that reads "Requests 5, +5 from baseline 0, higher. Relative change unavailable (zero baseline)". In a tile it is a line under the change line.
- The verdict word is visible: "better", "worse", "higher", "lower" or "unchanged". With "unchanged", the change text reads "no change".
- The glyph ▲, ▼ or = is in an `aria-hidden` span.
- Inline, the layout reads as one sentence, e.g. "Accuracy 82.0%, +3.2 pts from baseline 78.8%, better". No baseline reads "Accuracy 82.0%, No baseline". No value reads "Accuracy: No result".
- Tile: a `<div role="group" aria-labelledby>` with the label as its heading, the value large, the change line with glyph and verdict, and a line "Baseline 78.8%". It is a group, not a `<section>`, because a named `<section>` is a `region` landmark: a page with several tiles of the same label, such as Eval Run Summary's docs page, would repeat landmark names. This follows Review Queue, Rubric Scorer and Span Annotator, which use `role="group"` for labelled clusters.
- Tint: `better` uses `text-[var(--evalcn-delta-better)]` and `worse` uses `text-[var(--evalcn-delta-worse)]` on the change line. The other verdicts have no tint.
- Invalid: inline renders `<span>` "Can't show {label}: {first error}". The tile renders `role="alert"` holding every error. A change too large to show reads "Can't show Requests: The change between the value and the baseline is too large to show."

**Props table** (for Task 5's docs): `label`, `value`, `baseline`, `kind`, `direction`, `format`, `formatChange`, `tolerance` (in the value's own units, a fraction for shares), `precision`, `showRelative` (display only: the relative change is always computed), `baselineLabel`, `layout`, `className`.

- [ ] **Step 1: Write the failing behavior tests**

```tsx
it("reads as one sentence inline, with the verdict visible", () => {
  render(<ScoreDelta label="Accuracy" kind="share" value={0.82} baseline={0.788} direction="higher-is-better" />);
  expect(screen.getByText(/Accuracy 82\.0%, \+3\.2 pts from baseline 78\.8%, better/)).toBeVisible();
});
it("never shows +0.0 pts", () => {
  // value 0.3, baseline 0.1 + 0.2: the delta is negative, so the text contains "−<0.1 pts" (U+2212),
  // and not "0.0 pts".
  // value 0.3 + 1e-12, baseline 0.3: "+<0.1 pts".
});
it("shows no value and no baseline as text, never 0 or NaN", () => {});
it("shows a relative change only for numbers with showRelative", () => {
  // kind number, format String, value 120, baseline 100, showRelative: text contains " (+20.0%)".
  // The same without showRelative: no "%" anywhere.
});
it("says why a relative change is unavailable, and never shows Infinity", () => {
  // value 5, baseline 0, showRelative: "Relative change unavailable (zero baseline)".
  // value 1, baseline Number.MIN_VALUE, showRelative: "Relative change unavailable (too large to show)".
  // Neither contains "Infinity" or "NaN".
});
it("rejects a change too large to show", () => {
  // label "Requests", kind number, value Number.MAX_VALUE, baseline -Number.MAX_VALUE, inline:
  // "Can't show Requests: The change between the value and the baseline is too large to show."
  // As a tile, the same sentence is in role="alert".
});
it("says no change and unchanged within tolerance", () => {});
it("hides the glyph from assistive tech", () => {});
it("renders the tile as a labelled group with the baseline line", () => {
  // getByRole("group", { name: "Accuracy" }) contains "Baseline 78.8%", and there is no role "region".
});
it("shows invalid input as text inline and as an alert in a tile", () => {});
it("has no axe violations in both layouts", async () => {});
```

- [ ] **Step 2: Write the type contract.** Use `@ts-expect-error` for: `kind="number"` without `format`; `kind="share"` with `showRelative`; `kind="share"` with `formatChange`; `kind="number"` with `precision`; `value={undefined}`; `mode="form"`; `onValueChange`. Add one valid render for each kind.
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
- Produces: `scoreDeltaMetadata` (`{ source: "synthetic", note }`) and `scoreDeltaFixtures`, a readonly array of `ScoreDeltaProps` with stable `id`s: accuracy-up (share), latency-down (number, ms, lower-is-better), refusal-flat (share, within tolerance), length (neutral), requests-from-zero (number, `showRelative`, baseline 0), no-baseline, no-value. Route `/examples/score-delta` with `width`, `theme` and `layout=tile|inline`.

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
  // layout=tile, width=320: each fixture's verdict word or missing-data text is visible, and requests-from-zero
  // shows "Relative change unavailable (zero baseline)"; document.scrollingElement.scrollWidth <= viewport width.
});
test("has no axe violations in light and dark themes, inline and tile", async ({ page }) => {});
```

  Score Delta has nothing to operate, so "keyboard-only completion" means a test that tabs through the page and checks that focus never lands inside a delta (it has no interactive parts).
- [ ] **Step 5: Run the checks.** Run `pnpm vitest run tests/unit/registry-items.test.ts`, `pnpm registry:build`, the e2e spec, then `pnpm smoke`. Expect `[smoke] PASS`, and in the smoke app's `globals.css`, `--evalcn-delta-better` under `:root` and `.dark`. Add that grep as an assertion in `scripts/smoke-install.sh` only if the script already checks installed files. Otherwise check by hand and say so in the PR.
- [ ] **Step 6: Commit.** `feat(score-delta): publish registry item with cssVars, smoke template, fixtures, harness and spec`

### Task 5: Score Delta docs page

**Files:**
- Create: `components/demos/score-delta-demo.tsx`, `components/demos/states/score-delta-states.tsx`
- Modify: `app/docs/content.tsx`, docs nav (see Global Constraints), `README.md`, `tests/unit/docs-states.test.tsx`, `tests/e2e/score-delta.spec.ts`

**Interfaces:**
- Consumes: Tasks 3 and 4, and `StateDoc` from `app/docs/content.tsx`.
- Produces: `ScoreDeltaDemo`, `ScoreDeltaNoValueState`, `ScoreDeltaNoBaselineState`, `ScoreDeltaUnchangedState`, `ScoreDeltaLowerIsBetterState`, `ScoreDeltaNeutralState`, `ScoreDeltaZeroBaselineState`, `ScoreDeltaInvalidState`, `ScoreDeltaNarrowState`, and a `"score-delta"` entry in `componentDocs`.

- [ ] **Step 1: Write the failing tests** in `tests/unit/docs-states.test.tsx`. Each state renders what it promises: "No result"; "No baseline"; "no change" with "unchanged"; "better" on a drop in latency; "lower" with no tint class; "Relative change unavailable (zero baseline)"; the error text; a 320px tile. Each passes axe. The demo says its numbers are invented.
  Also add a `test.describe("Score Delta docs page")` block to `tests/e2e/score-delta.spec.ts`. It visits `/docs/score-delta` and runs axe in light and dark (`page.emulateMedia`), like the "Rubric Scorer docs page" block in `tests/e2e/rubric-scorer.spec.ts`. It fails until this task adds the page, and passes once it does.
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Write the demo and the states.** The demo is a small run report: three tiles plus an inline sentence.
- [ ] **Step 4: Add the docs entry.** Fill every `ComponentDoc` field:
  - Props: the rows listed under Task 3's props table.
  - Types: `ScoreDeltaResult`, `ScoreDeltaRelative`, and `formatShare(value, precision?)`, the share default format, used by Eval Run Summary.
  - Usage notes:
    - Why there's no mode: `value` is the metric's number, and nothing here is a judgment, so there's no `onValueChange` and no completion or decision helper, as for Eval Matrix.
    - Points versus relative change for shares.
    - The relative change for numbers is `delta / |baseline|`. It is always computed, `showRelative` only shows it, and it reads "Relative change unavailable (zero baseline)" or "Relative change unavailable (too large to show)" when it can't be given.
    - A change too large to represent is rejected rather than shown as `Infinity`.
    - The tolerance advice for `number` ("set `tolerance` at least as large as the smallest change your format shows").
    - `formatShare` is exported, so a share shown without a comparison can match Score Delta's default format.
  - Keyboard: one row saying it has no controls.
  - Motion: "This component doesn't animate."
  - What your app still has to do: where the baseline comes from, and that a "better" verdict is about direction, not significance.
  - Known limitations: no history or sparkline, and one metric per component.
- [ ] **Step 5: Docs navigation and README** (see Global Constraints).
- [ ] **Step 6: Run `pnpm check`, `tests/unit/docs-page.test.tsx`, and the "Score Delta docs page" block of `tests/e2e/score-delta.spec.ts`, by name.** Then commit `docs(score-delta): add docs page, demo, states and navigation entry`, push, and open the PR.

---

# WP-10: Expected / Actual

**Branch:** `claude/expected-actual-<suffix>`, off `main` after WP-8 merges.

## File structure

| File | Responsibility |
| --- | --- |
| `registry/evalcn/ui/expected-actual-state.ts` (create) | `JsonValue`, the input boundary, limits, validation, comparison, path formatting, issue copy. |
| `registry/evalcn/ui/expected-actual.tsx` (create) | `ExpectedActual`. Re-exports the state module. |
| `tests/unit/expected-actual-state.test.ts`, `tests/unit/expected-actual.test.tsx`, `tests/unit/expected-actual.types.test.tsx` (create) | Tests. |
| `fixtures/expected-actual.ts` (create) | Synthetic extraction outputs: an invoice-like object, a tool call's arguments, a classification label, and the long and large inputs for the limits. |
| `app/examples/expected-actual-example.tsx`, `tests/e2e/expected-actual.spec.ts` (create), `app/examples/[slug]/page.tsx` (modify) | Harness and spec. |
| `components/demos/expected-actual-demo.tsx`, `components/demos/states/expected-actual-states.tsx` (create) | Docs. |
| `registry.json`, `scripts/smoke/expected-actual.tsx`, `tests/unit/registry-items.test.ts`, `app/docs/content.tsx`, docs nav, `README.md`, `tests/unit/docs-states.test.tsx` | As in WP-9. |

### Task 6a: Expected / Actual validation, input boundary and limits

**Files:**
- Create: `registry/evalcn/ui/expected-actual-state.ts`
- Test: `tests/unit/expected-actual-state.test.ts`

**Interfaces:**
- Produces:

```ts
export type JsonValue = null | boolean | number | string | readonly JsonValue[] | { readonly [key: string]: JsonValue };
export type JsonSide = "expected" | "actual";
export type ExpectedActualLimitName = "maxNodes" | "maxRows" | "maxValueLength";
export interface ExpectedActualLimits { maxNodes?: number; maxRows?: number; maxValueLength?: number }
export const DEFAULT_EXPECTED_ACTUAL_LIMITS: Readonly<Required<ExpectedActualLimits>>;
// { maxNodes: 10_000, maxRows: 500, maxValueLength: 2_000 }
export type ExpectedActualIssue =
  | { type: "not-json"; side: JsonSide; path: string; found: "undefined" | "function" | "symbol" | "bigint" | "object" }
  | { type: "non-finite-number"; side: JsonSide; path: string }
  | { type: "cycle"; side: JsonSide; path: string }
  | { type: "too-deep"; side: JsonSide; path: string }
  /** An array index with no own property. path is the hole's index. */
  | { type: "sparse-array"; side: JsonSide; path: string }
  /** An array with own keys other than its indices and length. path is the array. */
  | { type: "array-extra-property"; side: JsonSide; path: string }
  /** An object or array with an own symbol key. path is that container. */
  | { type: "symbol-key"; side: JsonSide; path: string }
  /** An own property defined by a getter or setter, never called. path is the property. */
  | { type: "accessor-property"; side: JsonSide; path: string }
  /** An own non-enumerable string key on a plain object. path is the property. */
  | { type: "hidden-property"; side: JsonSide; path: string }
  | { type: "invalid-tolerance" }
  | { type: "invalid-limit"; limit: ExpectedActualLimitName };
export type JsonValidation =
  | { status: "valid" }
  | { status: "invalid"; issues: readonly ExpectedActualIssue[] }
  | { status: "too-large"; nodes: "more-than"; maxNodes: number };
export const MAX_JSON_DEPTH = 100;
export function validateJsonValue(value: unknown, side: JsonSide, options?: { maxNodes?: number }): JsonValidation;
/** Numbers are array indices, strings are object keys. A pointer alone can't tell index 0 from key "0". */
export function formatJsonPath(segments: readonly (string | number)[]): string;
export function describeExpectedActualIssue(issue: ExpectedActualIssue): string;
```

Rules the code must follow (from the spec):
- **The input boundary.** Properties are read only through `Reflect.ownKeys(v)` and `Object.getOwnPropertyDescriptor(v, key)`, never through `v[key]`, so a getter never runs. `Array.isArray` and `Object.getPrototypeOf` are the only other reads.
  - A "plain object" has `Object.getPrototypeOf(v)` equal to `Object.prototype` or `null`. Anything else that is an object and not an array is `not-json` with `found: "object"`.
  - Any own symbol key on an object or array gives one `symbol-key` issue at that container, and the symbol's value isn't read.
  - On a plain object, each own string key is read through its descriptor. A descriptor with `get` or `set` is `accessor-property` at that key's path and isn't descended into. A non-enumerable data property is `hidden-property` at that key's path.
  - On an array, the allowed own string keys are `length` and the canonical indices below `length`. Any other string key gives one `array-extra-property` issue at the array's path. Then each index from 0 to `length - 1` is read through its descriptor. No descriptor is `sparse-array` at that index's path, and a descriptor with `get` or `set` is `accessor-property` there.
  - Key order is `Reflect.ownKeys` order, which for string keys is the same as `Object.keys` order.
  - Call `Object.getOwnPropertyDescriptor` itself each time, not a reference cached at module load, so Task 6b's test can count the reads.
  - A `Proxy` can't be detected. It is outside the supported contract, and the docs say so.
- **Nodes.** Each value the walk visits is one node: the root, each own string-keyed property of an object, and each array index, including a hole. `maxNodes` counts nodes for this call. As soon as the count passes `maxNodes`, the walk stops and the result is `{ status: "too-large", nodes: "more-than", maxNodes }`, whatever issues it had found. Exactly `maxNodes` nodes is fine.
  - Before reading an array's keys, compare its `length` with the remaining budget. When the indices alone would pass `maxNodes`, stop with `too-large` without calling `Reflect.ownKeys` on that array, so a huge array costs nothing to reject.
- **Limits.** Each limit, when given, must be `Number.isSafeInteger(n) && n > 0`. Anything else is `invalid-limit` for that limit, and an invalid limit stops validation before the walk.
- The walk uses an explicit stack, not recursion, and tracks ancestors for cycle detection, so depth 101 can't overflow. Issues come out in document order.
- Write the walk once, as an internal function that takes a shared node budget. `validateJsonValue` uses it for one side, and Task 6b's `compareExpectedActual` uses it for both sides with one budget.
- `formatJsonPath` (each issue's and each row's `path`): the root is "(root)". Identifier keys (`/^[A-Za-z_$][\w$]*$/`) join with `.`. Other keys use `["…"]` with JSON string escaping. Indices use `[n]`.

Issue copy (exact; `{path}` is the issue's `path`, already formatted):
- "The {side} value at {path} isn't JSON: it's {a function|undefined|a symbol|a bigint|an object that isn't plain data}."
- "The {side} value at {path} is a number that isn't finite."
- "The {side} value refers back to itself at {path}."
- "The {side} value is nested more than 100 levels deep at {path}."
- "The {side} array has an empty slot at {path}."
- "The {side} array at {path} has properties besides its items."
- "The {side} value at {path} has a symbol key."
- "The {side} value at {path} is a getter or setter, so it wasn't read."
- "The {side} value at {path} is a hidden (non-enumerable) property."
- "The tolerance has to be a finite number of 0 or more."
- "The {maxNodes|maxRows|maxValueLength} limit has to be a whole number of 1 or more."

- [ ] **Step 1: Write the failing tests**

```ts
it("rejects cycles, depth past 100, NaN, undefined, functions and class instances with their paths", () => {
  // const cyclic: Record<string, unknown> = {}; cyclic.self = cyclic → cycle at path "self".
  // depth 101 built iteratively → too-deep; { a: NaN } → non-finite-number at "a".
  // new Date() → not-json found "object".
});
it("reads through descriptors and never runs a getter", () => {
  const value = {};
  Object.defineProperty(value, "total", { enumerable: true, get() { throw new Error("getter ran"); } });
  expect(validateJsonValue(value, "actual")).toEqual({
    status: "invalid", issues: [{ type: "accessor-property", side: "actual", path: "total" }],
  });
});
it("rejects holes, extra array properties, symbol keys and hidden keys at their paths", () => {
  const sparse: unknown[] = [1, 2, 3];
  delete sparse[1];
  expect(validateJsonValue(sparse, "expected")).toEqual({
    status: "invalid", issues: [{ type: "sparse-array", side: "expected", path: "[1]" }],
  });
  expect(issues(validateJsonValue(Object.assign([1, 2], { note: "x" }), "expected")))
    .toEqual([{ type: "array-extra-property", side: "expected", path: "(root)" }]);
  expect(issues(validateJsonValue({ a: 1, [Symbol("s")]: 2 }, "expected")))
    .toEqual([{ type: "symbol-key", side: "expected", path: "(root)" }]);
  expect(issues(validateJsonValue(Object.defineProperty({ a: 1 }, "b", { value: 2, enumerable: false }), "expected")))
    .toEqual([{ type: "hidden-property", side: "expected", path: "b" }]);
});
it("accepts an array's own length and a null-prototype object", () => {
  expect(validateJsonValue([1, 2], "expected")).toEqual({ status: "valid" });
  expect(validateJsonValue(Object.assign(Object.create(null), { a: 1 }), "expected")).toEqual({ status: "valid" });
});
it("counts nodes up to maxNodes, inclusive", () => {
  expect(validateJsonValue([1, 2], "expected", { maxNodes: 3 })).toEqual({ status: "valid" });
  expect(validateJsonValue([1, 2], "expected", { maxNodes: 2 }))
    .toEqual({ status: "too-large", nodes: "more-than", maxNodes: 2 });
});
it("counts holes, so a huge sparse array stops at the limit", () => {
  expect(validateJsonValue(new Array(1_000_000_000), "expected"))
    .toEqual({ status: "too-large", nodes: "more-than", maxNodes: 10_000 });
});
it("rejects a limit that isn't a positive safe integer", () => {
  for (const maxNodes of [0, -1, 1.5, Infinity, NaN, Number.MAX_SAFE_INTEGER + 1]) {
    expect(validateJsonValue(1, "expected", { maxNodes }))
      .toEqual({ status: "invalid", issues: [{ type: "invalid-limit", limit: "maxNodes" }] });
  }
});
it("formats paths for people", () => {
  expect(formatJsonPath([])).toBe("(root)");
  expect(formatJsonPath(["user", "first name", 0])).toBe('user["first name"][0]');
  expect(formatJsonPath(["items", 0, "sku"])).toBe("items[0].sku");
  expect(formatJsonPath(["0"])).toBe('["0"]');
});
it("describes each issue in words", () => {
  expect(describeExpectedActualIssue({ type: "accessor-property", side: "actual", path: "total" }))
    .toBe("The actual value at total is a getter or setter, so it wasn't read.");
  expect(describeExpectedActualIssue({ type: "invalid-limit", limit: "maxRows" }))
    .toBe("The maxRows limit has to be a whole number of 1 or more.");
});
```

  `issues(...)` is a local helper that returns an `invalid` result's issues.
- [ ] **Step 2: Run them and see them fail.** `pnpm vitest run tests/unit/expected-actual-state.test.ts`
- [ ] **Step 3: Implement validation.** Follow the rules above. The walk is iterative, budgeted and descriptor-based.
- [ ] **Step 4: Run the tests.** Expect PASS.
- [ ] **Step 5: Commit.** `feat(expected-actual): validate JSON input through descriptors, with node limits and path formatting`

### Task 6b: Expected / Actual comparison

**Files:**
- Modify: `registry/evalcn/ui/expected-actual-state.ts`
- Test: `tests/unit/expected-actual-state.test.ts`

**Interfaces:**
- Consumes: Task 6a.
- Produces:

```ts
export type ExpectedActualRow =
  | { pointer: string; path: string; status: "match" | "different"; expected: JsonValue; actual: JsonValue }
  | { pointer: string; path: string; status: "missing"; expected: JsonValue }
  | { pointer: string; path: string; status: "unexpected"; actual: JsonValue };
export interface ExpectedActualCounts { match: number; different: number; missing: number; unexpected: number }
export interface ExpectedActualOptions { tolerance?: number; limits?: ExpectedActualLimits }
export type ExpectedActualResult =
  | { status: "invalid"; issues: readonly ExpectedActualIssue[] }
  | { status: "too-large"; nodes: "more-than"; maxNodes: number }
  | { status: "compared"; rows: readonly ExpectedActualRow[]; counts: ExpectedActualCounts; matches: boolean };
export function compareExpectedActual(expected: unknown, actual: unknown, options?: ExpectedActualOptions): ExpectedActualResult;
```

Rules the code must follow (from the spec):
- Order of checks: the tolerance and all three limits first, and any problem there is `invalid` with no walk. Then Task 6a's walk runs over `expected` and then `actual`, with one node budget shared by both. Passing `maxNodes` anywhere makes the result `too-large`, and no rows are built. Otherwise any issue from either side makes it `invalid`. Only then does comparison run.
- `maxRows` and `maxValueLength` are validated here but don't change the result. `rows` always holds every row.
- Comparison reads the same descriptors validation read (`descriptor.value`). An own key is one with a descriptor.
- Rows are in document order: expected's keys in their order, then the keys only `actual` has, in actual's order. Array indices run in ascending order, and the indices past the shorter array are missing or unexpected.
- Equal means the same JSON type and `===`. For two numbers it means `Math.abs(a - b) <= tolerance`.
- Two empty containers of the same kind make one `match` row. Containers of different kinds (object against array, or a container against a primitive) make one `different` row, and the comparison doesn't descend.
- Pointers follow RFC 6901: the root is `""`, and `~` and `/` are escaped as `~0` and `~1`. Each row's `path` is `formatJsonPath` of its segments, built during the walk.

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
  expect(rows(compareExpectedActual({ a: null }, {}))).toEqual([{ pointer: "/a", path: "a", status: "missing", expected: null }]);
  expect(rows(compareExpectedActual({ a: null }, { a: null }))[0].status).toBe("match");
});
it("never matches 1 and \"1\"", () => {});
it("matches 0 and -0, and numbers within tolerance", () => {});
it("compares strings exactly, with no trimming or normalization", () => {
  // "café" (precomposed) vs "café": different. "a " vs "a": different.
});
it("matches two empty containers of the same kind, and not {} against []", () => {
  // {} vs {}: one "" match row. [] vs []: one "" match row. {} vs []: one "" different row.
});
it("reports one row for a type mismatch and for a missing subtree", () => {
  // { a: { b: 1, c: 2 } } vs { a: [1] }: one /a different row.
  // { a: { b: 1, c: 2 } } vs {}: one /a missing row whose expected is { b: 1, c: 2 }.
});
it("treats __proto__, constructor, toString, hasOwnProperty, the empty key, a/b and a~b as ordinary keys", () => {
  const value = JSON.parse('{"__proto__":1,"constructor":2,"toString":3,"hasOwnProperty":4,"":5,"a/b":6,"a~b":7}');
  // pointers "/__proto__", "/constructor", "/toString", "/hasOwnProperty", "/", "/a~1b", "/a~0b";
  // all match against a copy.
});
it("never finds an inherited member as a present key", () => {
  // JSON.parse('{"constructor":1}') vs {}: one /constructor missing row.
  // {} vs JSON.parse('{"toString":1,"hasOwnProperty":2,"__proto__":3}'): three not-expected rows,
  // /toString, /hasOwnProperty and /__proto__.
});
it("reports issues from both sides before any comparison", () => {
  // { a: NaN } on both sides → two non-finite-number issues, one per side, and no rows.
});
it("counts nodes across both sides, inclusive of the limit", () => {
  expect(compareExpectedActual([1], 1, { limits: { maxNodes: 3 } }).status).toBe("compared");
  expect(compareExpectedActual([1], [1], { limits: { maxNodes: 3 } }))
    .toEqual({ status: "too-large", nodes: "more-than", maxNodes: 3 });
});
it("returns too-large for 20,000 keys without walking past the limit or building rows", () => {
  const wide = Object.fromEntries(Array.from({ length: 20_000 }, (_, i) => [`k${i}`, i]));
  const reads = vi.spyOn(Object, "getOwnPropertyDescriptor");
  const result = compareExpectedActual(wide, {});
  const calls = reads.mock.calls.length;
  reads.mockRestore();
  expect(result).toEqual({ status: "too-large", nodes: "more-than", maxNodes: 10_000 });
  // Descriptor reads are the walk's contract (they're how a getter is never run), so they measure how far it went.
  expect(calls).toBeGreaterThan(0);
  expect(calls).toBeLessThanOrEqual(10_001);
});
it("rejects an invalid tolerance or limit before walking", () => {
  expect(compareExpectedActual(1, 1, { tolerance: -1, limits: { maxRows: 0, maxValueLength: 2.5 } })).toEqual({
    status: "invalid",
    issues: [
      { type: "invalid-tolerance" },
      { type: "invalid-limit", limit: "maxRows" },
      { type: "invalid-limit", limit: "maxValueLength" },
    ],
  });
});
it("returns every row whatever maxRows says", () => {
  // 3 differing items with limits { maxRows: 1 }: rows has 3 entries.
});
```

  `rows(...)` is a local helper that returns a `compared` result's rows.
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement `compareExpectedActual`.** Comparison may recurse, because validation has already capped the depth at 100 and the size at `maxNodes`.
- [ ] **Step 4: Run the tests.** Expect PASS.
- [ ] **Step 5: Commit.** `feat(expected-actual): add structural JSON comparison with typed rows and a shared node budget`

### Task 7: Expected / Actual component

**Files:**
- Create: `registry/evalcn/ui/expected-actual.tsx`
- Test: `tests/unit/expected-actual.test.tsx`, `tests/unit/expected-actual.types.test.tsx`

**Interfaces:**
- Consumes: Tasks 6a and 6b.
- Produces:

```ts
export * from "./expected-actual-state";
export interface ExpectedActualProps {
  label: string;
  expected: JsonValue;
  actual: JsonValue;
  tolerance?: number;
  defaultShowMatches?: boolean;   // default false
  /** Each a positive safe integer. Defaults: DEFAULT_EXPECTED_ACTUAL_LIMITS. */
  limits?: ExpectedActualLimits;
  className?: string;
}
export function ExpectedActual(props: ExpectedActualProps): React.JSX.Element;
```

Rendering (exact copy):
- Above the table: a verdict line, "Matches" or "Doesn't match", in bold. Then the summary, "{n} differences: {d} different, {m} missing, {u} not expected. {k} fields match." Zero counts are left out of the list, and "1 difference" and "1 field matches" are singular. The verdict and the summary always cover every row.
- A toggle, `<button aria-pressed>`, labelled "Show matching fields ({k})". It's hidden when `k` is 0, and `k` always counts every matching row. When everything matches and the toggle is off, the table area reads "Every field matches." instead of an empty table.
- `<table>` with `<caption>` holding the label. Columns are "Field", "Expected", "Actual" and "Result". The Field cells are `<th scope="row">` holding the path and are sticky on the left. Values are compact `JSON.stringify(value)` in a `<pre>` with `whitespace-pre-wrap` and `break-words`. A missing side reads "Not present".
- Cells serialize only validated values, which hold only enumerable data properties. So `JSON.stringify` reads what the descriptors read, and a non-callable `toJSON` key is ignored.
- Result words: "Match", "Different", "Missing", "Not expected". Glyphs `=`, `≠`, `−`, `+` sit in `aria-hidden` spans. Non-match rows get `bg-muted/60`.
- `maxRows`: when the current view (differences only, or every row with the toggle on) has more rows than `maxRows`, the table renders the first `maxRows`. Right after the table, a `<p>` reads "Showing the first {maxRows} of {view rows} rows."
- `maxValueLength`: a cell whose compact JSON is longer shows its first `maxValueLength` characters, then a separate span "… {k} more characters not shown" ("… 1 more character not shown" when `k` is 1). The text is in the DOM, not only visual. Characters are UTF-16 code units, and the cut moves back one when it would split a surrogate pair. Matching always used the full value.
- Too large: the label as a heading and `role="alert"` reading "Too large to compare here: more than {maxNodes} values. Raise `limits.maxNodes` or compare it elsewhere." (`limits.maxNodes` in a `<code>`). No table.
- Invalid input: the label as a heading and `role="alert"` with each issue's text. No table.
- Numbers in all of this copy use en-US grouping ("10,000").
- The wrapper is `overflow-x-auto`. It is `role="region"`, `aria-labelledby` the caption and `tabIndex={0}`, because the table holds no controls (the same rule as Eval Matrix).

**Props table** (for Task 9's docs): `label`, `expected`, `actual`, `tolerance`, `defaultShowMatches`, `limits` (with `maxNodes`, `maxRows` and `maxValueLength`, their defaults, and what each limits), `className`.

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
it("caps the rows at maxRows and says so, while the counts cover every row", () => {
  // limits { maxRows: 2 } with exactly 2 differing rows: 2 body rows, no "Showing the first" text.
  // limits { maxRows: 2 } with 3 differing rows: 2 body rows, "Showing the first 2 of 3 rows.",
  // and the summary still says "3 differences".
});
it("truncates a long value in the DOM and still matches on the full value", () => {
  // limits { maxValueLength: 5 }: "abc" vs "abd" shows "abc" and "abd" with quotes, whole (5 characters each).
  // "abcd" vs "abce": each cell shows "abcd (5 characters) and "… 1 more character not shown", Result "Different".
  // "abcdX" vs "abcdY": both cells show "abcd and "… 2 more characters not shown", Result "Different".
});
it("shows a too-large input as an alert with no table", () => {
  // limits { maxNodes: 3 }, expected [1], actual [1]: role="alert" reads
  // "Too large to compare here: more than 3 values. Raise limits.maxNodes or compare it elsewhere." No table.
});
it("shows invalid input as an alert and no table", () => {
  // actual with a getter: the accessor-property sentence; the getter never runs.
});
it("has no axe violations, toggled and untoggled", async () => {});
```

- [ ] **Step 2: Write the type contract.** Use `@ts-expect-error` for `expected={undefined}`, `actual={new Date()}`, `actual={() => 1}`, a missing `label`, `limits={{ maxCells: 1 }}`, and `mode="form"`. Add one valid render with nested data and `limits={{ maxRows: 10 }}`.
- [ ] **Step 3: Run both and see them fail.**
- [ ] **Step 4: Implement `ExpectedActual`.** Rows are keyed by `pointer`.
- [ ] **Step 5: Run the tests and `pnpm check`.** Expect PASS.
- [ ] **Step 6: Commit.** `feat(expected-actual): add Expected / Actual table with verdict, summary, match toggle and display limits`

### Task 8: Expected / Actual registry item, fixtures, harness and Playwright spec

**Files:** as in the WP-10 file structure.

**Interfaces:**
- Produces: `expectedActualMetadata`. `expectedActualFixtures` with ids:
  - `invoice`: nested objects and arrays, one different, one missing, one not expected
  - `tool-call`: arguments that match except `1` against `"1"`
  - `label`: two strings that match
  - `null-vs-missing`
  - `long-text`: a 1,500-character string on both sides that differs by one word, so it shows in full under the default `maxValueLength`
  - `truncated`: two 3,000-character strings that differ only after the 2,500th character
  - `many-rows`: two arrays of 2,340 numbers that differ at every index

  Route `/examples/expected-actual` with `fixture`, `width`, `theme` and `matches=1` (sets `defaultShowMatches`).

- [ ] **Step 1: Add the registry item** (`expected-actual`, `meta.since` "0.6.0", no cssVars). Add it to `tests/unit/registry-items.test.ts`.
- [ ] **Step 2: Write the smoke template, fixtures and harness.**
- [ ] **Step 3: Write the spec**

```ts
test("shows and hides matching fields from the keyboard alone at 320px", async ({ page }) => {
  // fixture=invoice, width=320: Tab reaches the toggle, Enter or Space flips aria-pressed and the match rows;
  // Tab then reaches the scroll region (focusable), ArrowRight scrolls it; the page itself doesn't scroll sideways.
});
test("wraps a long value without widening the page", async ({ page }) => {
  // fixture=long-text, width=320: no "more characters not shown"; page scrollWidth <= viewport width.
});
test("caps rows and truncates values, and says so in text", async ({ page }) => {
  // fixture=many-rows: 500 body rows and "Showing the first 500 of 2,340 rows."
  // fixture=truncated: Result "Different", and each value cell ends with "… 1,002 more characters not shown".
});
test("has no axe violations in light and dark themes", async ({ page }) => {});
```

- [ ] **Step 4: Run** the registry test, `pnpm registry:build`, the spec and `pnpm smoke`. Expect PASS.
- [ ] **Step 5: Commit.** `feat(expected-actual): publish registry item with smoke template, fixtures, harness and spec`

### Task 9: Expected / Actual docs page

**Files:** the docs rows of the WP-10 file structure, plus the docs-page block in `tests/e2e/expected-actual.spec.ts`.

**Interfaces:**
- Produces: `ExpectedActualDemo`, `ExpectedActualMatchesState`, `ExpectedActualMixedState`, `ExpectedActualTypeMismatchState`, `ExpectedActualSubtreeState`, `ExpectedActualNullState`, `ExpectedActualInvalidState`, `ExpectedActualTooLargeState`, `ExpectedActualCappedState`, `ExpectedActualNarrowState`, and an `"expected-actual"` entry in `componentDocs`.

- [ ] **Step 1: Write the failing state tests.** Each asserts its promise inside its own container:
  - "Every field matches."
  - the summary line
  - `1` and `"1"`
  - one row for the subtree
  - "Missing" for `null` against an absent key
  - the alert text, for a cycle, for `NaN` and for a getter
  - "Too large to compare here" with `limits={{ maxNodes: 20 }}`, so the state stays small
  - "Showing the first 3 of" and "more characters not shown" with `limits={{ maxRows: 3, maxValueLength: 40 }}`
  - 320px

  Each passes axe, and each state has its own label, so no two tables share a name.
  Also add a `test.describe("Expected / Actual docs page")` block to `tests/e2e/expected-actual.spec.ts`. It visits `/docs/expected-actual` and runs axe in light and dark (`page.emulateMedia`), like the "Rubric Scorer docs page" block in `tests/e2e/rubric-scorer.spec.ts`. It fails until this task adds the page, and passes once it does.
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Write the demo** (the invoice fixture, with a fixture picker made of native radio buttons) **and the states.**
- [ ] **Step 4: Add the docs entry.**
  - Props: the rows listed under Task 7's props table.
  - Usage notes:
    - JSON `null` against missing, key order, arrays by index, strict types, no string normalization, tolerance.
    - Why there's no mode: it collects no judgment, so there's no `value`, no `onValueChange` and no completion or decision helper.
    - The input boundary: properties are read through descriptors, so a getter never runs, and sparse arrays, extra array properties, symbol keys, getters and setters and hidden keys are rejected with their paths.
    - The three limits, their defaults, and that the verdict and counts always cover everything.
  - Keyboard: Tab to the toggle, Space or Enter, and the scroll region with the arrow keys.
  - Motion: "This component doesn't animate."
  - What your app still has to do: parse the JSON yourself and show parse errors; decide what "expected" means for your task; raise `limits.maxNodes` deliberately if your values are large.
  - Known limitations:
    - No order-insensitive arrays.
    - No inline word diff in long strings (use Pairwise Compare for prose).
    - Inputs with more than `limits.maxNodes` values aren't compared at all.
    - The table shows at most `limits.maxRows` rows, and each value up to `limits.maxValueLength` characters.
    - A `Proxy` can't be detected, and it's outside the supported contract.
- [ ] **Step 5: Docs navigation and README.**
- [ ] **Step 6: Run `pnpm check`, `tests/unit/docs-page.test.tsx`, and the "Expected / Actual docs page" block of `tests/e2e/expected-actual.spec.ts`, by name.** Commit `docs(expected-actual): add docs page, demo, states and navigation entry`, push, and open the PR.
