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

### Composition and submission ownership

- Components that collect a judgment offer a form mode and an embedded mode (`mode: "embedded"`): no `<form>` and no submit button, plus exported pure helpers for completeness and payload, as in Pairwise Compare's `getPairwiseCompletion` and `getPairwiseDecision`.
- When components are composed, the outer component owns the single form and submit. Never nest forms.
- Review Queue never advances before a completion resolves, and never discards unsaved input.

### Fixed requirements for upcoming components

- Rubric Scorer: a human completes an existing rubric; building rubrics belongs to a separate component.
  - Criteria are numeric (each with its own min, max and direction), boolean or categorical. Boolean and categorical criteria join the aggregate only through an explicit numeric mapping.
  - `null` means unscored and `"na"` means not applicable. They are distinct states.
  - Aggregate: normalize each scored, applicable criterion to `(x - min) / (max - min)`, use `1 - s` when lower is better, then take the weighted mean `sum(w * s) / sum(w)` over those criteria. N/A is excluded. The result is marked provisional in text while required criteria are unscored.
  - Supports descriptive anchors, required and optional criteria, per-criterion rationale, keyboard-first completion and a read-only result mode.
- Review Queue: generic `renderItem`; controlled items and active id; previous, next, skip and revisit; undo of the last action; flag independent of status; async-safe completion; unsaved-draft protection; focus-scoped, remappable shortcuts that are off by default.
- Eval Matrix: stable row and column ids and `onCellSelect`. Missing is distinct from zero. Thresholds are shown as text. Use a native table first.
- Model Leaderboard: ranks, scores and confidence intervals are supplied by the consumer. Never invent a ranking method. Show sample counts and the direction of each metric.
- Span Annotator: UTF-16 offsets tied to a response revision plus the exact quote, with `text.slice(start, end) === quote`. Selections snap to grapheme boundaries.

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
