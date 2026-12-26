# evalcn — Engineering Instructions

## Project Overview

evalcn is an MIT-licensed, open-source collection of accessible React components for LLM evaluation, human review, model comparison, scoring and annotation.

Components are distributed as editable source code through the shadcn registry.

The project is a component registry, not a hosted evaluation platform.

## Technology Stack

- React
- Strict TypeScript
- Next.js App Router
- Tailwind CSS v4
- Base UI
- shadcn registry
- pnpm

Use existing project conventions. Do not replace established tooling without a demonstrated technical requirement.

## Product Principles

1. Consumers own their components, data and application state.
2. Components must work independently.
3. Components must be backend-agnostic.
4. Accessibility is a core requirement.
5. Prefer simple, maintainable implementations.
6. Minimize runtime dependencies.
7. Ship working components incrementally.
8. Never require a specific LLM provider or evaluation framework.

## Component Roadmap

Implement in the following order:

1. pairwise-compare
2. rubric-scorer
3. review-queue
4. eval-matrix
5. model-leaderboard
6. span-annotator

Publish a preview after the first component is complete.

The initial public launch consists of Pairwise Compare, Rubric Scorer and Review Queue.

Matrix and Leaderboard constitute the second release wave.

Span Annotator constitutes the third release wave.

Releases: v0.1 preview (Pairwise Compare), v0.2 Rubric Scorer, v0.3 public launch (Review Queue and a Human Review Workbench block), v0.4 Eval Matrix and Model Leaderboard, v0.5 Span Annotator, v0.6 Score Delta and Expected / Actual, v0.7 Confidence Rating and Rubric Builder, v0.8 Eval Run Summary and the first tagged release (install from GitHub), v0.9 Next.js 16 (the docs site goes online when it is ready, without its own release), v0.10 screen reader pass and known gaps closed, v1.0 stable API. The details are in `docs/superpowers/plans/2026-12-23-roadmap-to-v1.md`.

Backlog wave, approved 2026-12-12: 7. score-delta, 8. expected-actual, 9. rubric-builder (block), 10. confidence-rating, 11. eval-run-summary (block).

Approved 2026-12-26: 12. response-feedback, for v0.10.

Do not implement future components prematurely. Backlog components (Multi-response Compare and others in the project packet) are not started without the owner's go-ahead.

### Shared API conventions

Every component that collects a judgment uses the same prop names. Deviate only with a documented reason.

| Responsibility | Convention |
| --- | --- |
| Rendering mode | `mode?: "form" \| "embedded"` (default `"form"`) |
| Controlled state | `value`, `onValueChange` |
| Disabled state | `disabled` |
| External pending state | `submitting` (form mode only) |
| Validation visibility | `showValidation` (embedded mode only) |
| Submission | `onSubmit` (form mode only) |
| Submission failure | `onError` (form mode only) |
| Completion helper | `get<Component>Completion()` |
| Payload helper | `get<Component>Decision()` |

Props that only make sense in one mode are `never` in the other, enforced by a discriminated union. Prop combinations that cannot work, such as a list of criteria without its value and change handler, must fail to compile.

Missing data is `null`, never `0`, `""` or `NaN`, in every component. Missing values render as text, such as "No result", and never as a number.

### Composition and submission ownership

- Every judgment component offers a form mode and an embedded mode. Embedded mode has no `<form>` and no submit button. Each component exports pure completion and payload helpers that use the same logic as its own submit.
- When components are composed, the outer component owns the single form and submit. Forms are never nested.
- Invalid configuration, such as duplicate or empty ids, is rejected explicitly. It never produces an apparently valid result.

### Fixed requirements for upcoming components

**Rubric Scorer.** A human completes an existing rubric. Rubric building is a separate component.

- Each answer is a discriminated state, never a sentinel value:

  ```ts
  type CriterionAnswer =
    | { status: "unscored" }
    | { status: "not-applicable" }
    | { status: "scored"; value: number | boolean | string };
  ```

- Criteria types:
  - Numeric criteria declare `min`, `max` and a direction. `min` and `max` must be finite, with `max > min`.
  - Boolean and categorical criteria join the aggregate only through an explicit numeric mapping that covers every option.
- Weights must be finite and nonnegative. Rubric ids must be unique and non-empty.
- Criterion, anchor, option and boolean labels, when given, are non-empty. Issues carry optional `criterionIndex`, `field` and `index` locations.
- Reject an invalid rubric explicitly, and say why. Never repair it silently.
- Aggregation:
  - Score each eligible criterion as `s = (x - min) / (max - min)`. When lower is better, use `1 - s`.
  - The aggregate is `sum(w * s) / sum(w)`.
  - Eligible means scored, applicable and with weight above 0.
  - A score outside its range, or a categorical answer with no mapping, is invalid. It is reported, never clamped or skipped.
  - The aggregate is `null` when there are no eligible criteria.
  - The result is marked provisional, in text, while any required criterion is unscored.
- Also required: descriptive anchors, required and optional criteria, a clearable answer for optional criteria, per-criterion rationale, keyboard-first completion and a read-only result mode.

**Review Queue.** Generic over the item via `renderItem`. Items and the active id are controlled.

- Navigation: previous, next, skip and revisit. A flag is independent of the item's status.
- Concurrency:
  - Every completion is tied to the stable id of the item it was started for.
  - A completion that resolves after the active item has changed never moves the queue.
  - One completion per item can be in flight at a time.
  - A rejected save keeps the draft and the active item.
  - The queue advances only from the item that was saved, and only to the item after it.
- Unsaved drafts are protected when navigating away.
- Undo reverts the last local action: navigation, skip or flag. Undoing a judgment that is already persisted is the consumer's decision. The queue calls `onUndo` with the item id and action, and never assumes the backend reverted anything.
- Shortcuts are off by default, apply only while focus is inside the queue and outside text fields, and can be remapped.

**Eval Matrix.** Rows and columns have stable ids, and the component exposes `onCellSelect`.

- A missing value is `null`, never 0, and is shown as text.
- Thresholds are shown in text as well as color.
- Use a native table first.

**Model Leaderboard.** Ranks, scores and confidence intervals come from the consumer. The component never invents a ranking method or a significance claim.

- Ties use competition ranking: 1, 2, 2, 4.
- A missing interval shows no interval. It is never shown as a zero-width interval.
- Sample counts are shown per row, and differing counts are visible.
- Each metric declares its direction and its formatter.
- Missing metrics sort last in either direction.

**Span Annotator.** Spans are stored as UTF-16 code-unit offsets: zero-based, start inclusive and end exclusive, integers within the text, and non-empty.

- Each span carries the response revision and the exact quote, and `text.slice(start, end) === quote` must hold.
- Reject spans against a stale revision.
- Never normalize or trim the source text: keep its whitespace and Unicode form.
- Selections snap to grapheme boundaries.
- Overlapping spans are rejected in the first release, and that policy is documented.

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

**Response Feedback.** A judgment component for a reviewer's thumbs up or down on one response, with reasons after a thumbs down.

- The verdict is `"good"`, `"bad"`, or `null` while nothing is picked. Native radios with visible words, no single-key shortcuts. It never saves on the first click.
- The consumer supplies the reasons, each with a unique, non-empty `id` and a non-empty `label`. The reason rule is `"off"`, `"optional"` (default) or `"required"`. Required means at least one picked reason, never only a comment. A required rule without a `reasons` prop must fail to compile.
- Reasons and the comment show only after a thumbs down. Changing the verdict keeps them in the value. A `"good"` decision never carries them.
- The decision is `{ responseId, verdict: "good" }` or `{ responseId, verdict: "bad", reasonIds?, comment? }`. `reasonIds` follows the order of the consumer's list. It is absent when reasons weren't asked for (rule `"off"`, or no list), and `[]` when they were and none was picked. The comment is trimmed, and present only when non-empty and the rule isn't `"off"`.
- A new `responseId` resets the component's own state. A save that settles late never shows its result on another response.
- Reject: a blank `responseId`, an unknown rule or verdict, a `reasons` that isn't an array, a required rule with no reasons, blank or duplicate reason ids, blank labels, a malformed value, a picked id that isn't in the list.

## Architecture

Installable component source belongs in registry/evalcn/.

Each component exports its public types from its own file. No installed file is shared between components. A block may install the files of the components it wraps, unchanged and at their own paths. Types used only by fixtures and demos live in `fixtures/types.ts`.

Registry files install under `@components/evalcn/`. A published file's target path never changes.

Documentation examples belong in components/demos/.

Synthetic evaluation fixtures belong in fixtures/.

Documentation and demo code must never become runtime dependencies of installed components.

Use controlled component APIs for externally meaningful state.

Internal React state is acceptable for transient presentation state, pending interactions and error messages.

Expose typed callbacks rather than coupling components to APIs, databases or application services.

Do not require global context, Redux, Zustand or another application state management library.

Avoid unnecessary abstractions. Introduce shared utilities only when they solve actual problems.

## Dependency Policy

Prefer native browser APIs and semantic HTML.

Approved additional component dependencies:

- Pairwise Compare: diff
- Rubric Scorer: none
- Review Queue: none
- Evaluation Matrix: none initially
- Model Leaderboard: none initially
- Span Annotator: none initially
- Score Delta: none
- Expected / Actual: none
- Rubric Builder: none
- Confidence Rating: none
- Eval Run Summary: none
- Response Feedback: none

Use native HTML tables before introducing TanStack Table.

Do not introduce Zod, charting libraries, animation libraries, global state libraries or large utility libraries into registry components without a specific requirement.

Development and testing dependencies are permitted when justified.

Use pnpm exclusively. Maintain one lockfile.

## TypeScript Standards

- Enable strict mode.
- Avoid any.
- Export public component prop interfaces.
- Use stable identifiers for evaluation records.
- Use readonly arrays for inputs that should not be mutated.
- Represent missing scores as null, not zero.
- Keep review flagging independent of completion status.
- Keep component props narrowly scoped to their requirements.
- Avoid unsafe type assertions.
- Use discriminated unions where appropriate.
- Do not mutate incoming props.

## Accessibility

Target WCAG 2.2 AA.

Do not claim full compliance until appropriate testing has been completed.

Every component must support:

- Keyboard-only operation.
- Visible focus indicators.
- Semantic HTML.
- Accessible names and labels.
- Logical focus order.
- Screen reader compatibility.
- Responsive layouts.
- Light and dark themes.
- Non-color indicators for meaningful states.
- Reduced-motion preferences where applicable.

Prefer native controls before implementing custom ARIA widgets.

Single-character keyboard shortcuts must be focus-scoped, remappable or disableable in accordance with WCAG 2.1.4.

Do not intercept typing, IME composition or standard browser shortcuts.

Do not use color alone to communicate correctness, preference, selection or evaluation results.

Layout responds to container width, never viewport width.

Highlighted differences carry visually hidden text. `<mark>` alone is not announced.

## Evaluation Integrity

Blind comparison ordering is controlled by the consumer.

Never randomize response order during rendering.

Hiding a model label is not a security boundary. Truly blinded evaluations must not expose model identities to reviewers through browser data.

Use neutral diff highlighting. Added or removed text is not inherently correct or incorrect.

Preserve stable response identifiers in evaluation submissions.

Use deterministic scoring calculations.

Keep synthetic demo data clearly labeled.

Never present fabricated scores as real benchmark results.

Real benchmark data appears only under `app/demo/` and `fixtures/real/`, with source, license and retrieval date shown on the page.

## Security

Treat all model-generated output as untrusted.

Render plain text initially.

Never use dangerouslySetInnerHTML for model output.

Future rich-text rendering must use appropriate sanitization.

Do not expose credentials, private evaluation data or proprietary datasets in public fixtures.

## Styling

Use Tailwind CSS v4 and existing shadcn semantic theme tokens.

Registry components must inherit consumer themes.

Support light and dark mode without separate component implementations.

Avoid hardcoded brand colors in reusable components.

Prefer responsive, information-dense layouts with clear visual hierarchy.

Colors a component needs beyond shadcn tokens ship as `cssVars` in its registry item.

## Testing

Test observable behavior instead of implementation details.

Prioritize:

- Controlled state behavior.
- Keyboard navigation.
- Screen reader semantics.
- Empty and long responses.
- Invalid or incomplete evaluation inputs.
- Submission failure and recovery.
- Duplicate submission prevention.
- Blind evaluation label handling.
- Stable response identifiers.
- Registry installation in a clean application.

Run relevant checks before declaring work complete.

Do not claim that tests passed unless they were executed.

Each component has one Playwright spec: keyboard-only completion, a 320px container, dark theme and axe.

`pnpm smoke` installs every registry item into a fresh Next.js app, then runs `tsc --noEmit`, ESLint on the installed files and `next build`. CI runs it. Installed files carry no ESLint disable comments: a comment that names a rule the consumer's ESLint doesn't have is itself an error.

The docs site is `https://evalcn.vercel.app`. Vercel deploys `main` to it. `SITE_URL` in `components/docs/site.ts` holds the address. Once a week, `.github/workflows/live-site.yml` checks that the site serves the registry on `main` and that every item installs from it, and opens an issue when that fails.

## Registry Distribution

Every published component must have a corresponding registry.json entry.

Include all required files and dependencies.

Registry targets must respect the consumer's configured shadcn aliases.

Verify installation into an independent project.

Generate registry artifacts using the shadcn CLI.

Do not manually edit generated registry JSON files.

## Documentation

Each component page must provide:

- Live example.
- Installation command.
- Basic usage.
- Public props.
- Accessibility notes.
- Known limitations.

Keep documentation infrastructure minimal.

The initial website requires only a landing page and a dynamic component documentation route.

## Definition of Done

A component is complete when:

- It implements its agreed scope.
- It has a typed public API.
- It can be installed independently.
- It handles relevant empty and error states.
- It supports keyboard-only interaction.
- It inherits consumer theme tokens.
- It has a working documentation example.
- It passes relevant tests.
- It introduces no unnecessary dependencies.

Release checklist for every component (all required before it ships):

1. TypeScript public API with compile-time contract tests (`@ts-expect-error` for invalid prop combinations).
2. Unit tests for behavior and edge cases.
3. Browser E2E tests for core interactions in its single Playwright spec.
4. Keyboard navigation and focus recovery.
5. Accessibility checks (axe) in light and dark themes.
6. Responsive layout driven by container width.
7. Installation into a fresh shadcn project via `pnpm smoke`.
8. Documentation with realistic synthetic fixtures.
9. Tests for controlled state and payload serialization.
10. No unnecessary runtime dependencies.

## Explicitly Out of Scope

Do not implement the following during the initial release:

- Authentication
- Billing
- Hosted evaluation services
- Required databases
- Live LLM API integration
- Team management
- Collaborative review
- Custom CLI
- Vue support
- Advanced documentation playgrounds
- Screenshot comparison
- Interactive iframe evaluation
- Rich-text span annotation

These features may be considered after the core registry has been released.

## Agent Workflow

Before changing code, inspect existing implementation and configuration.

Make the smallest coherent change that satisfies the requirement.

Preserve unrelated user changes.

Do not create speculative infrastructure.

Prefer incremental, independently testable implementations.

Report completed work, executed checks, known limitations and unresolved issues.

Never fabricate implementation status or test results.

One work package per branch and pull request. Edit only the files your package owns.
