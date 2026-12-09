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

Releases: v0.1 preview (Pairwise Compare), v0.2 Rubric Scorer, v0.3 public launch (Review Queue and a Human Review Workbench block), v0.4 Eval Matrix and Model Leaderboard, v0.5 Span Annotator.

Do not implement future components prematurely. Backlog components (Score Delta, Confidence Rating, Expected / Actual, Rubric Builder and others in the project packet) are not started without the owner's go-ahead.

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

## Architecture

Installable component source belongs in registry/evalcn/.

Each component exports its public types from its own file. No installed file is shared between components. Types used only by fixtures and demos live in `fixtures/types.ts`.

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

`pnpm smoke` installs every registry item into a fresh Next.js app, then runs `tsc --noEmit` and `next build`. CI runs it.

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

## Agent skills

### Issue tracker

Issues live in this repo's GitHub Issues and are managed with the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default triage labels, unrenamed: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root, created when first needed. See `docs/agents/domain.md`.
