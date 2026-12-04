# evalcn

**The missing UI layer for AI evaluation.**

evalcn is an open-source collection of accessible React components for building LLM evaluation, human review, annotation and model comparison interfaces.

Bring your own models, data and evaluation framework.

## Why evalcn?

Running AI evaluations is increasingly straightforward. Building the interfaces that humans use to inspect, score and review those evaluations remains a significant engineering challenge.

evalcn provides reusable, independently installable components that solve this problem.

## Features

- Editable component source through the shadcn registry
- Fully typed React component APIs
- Controlled state
- Backend-independent architecture
- Keyboard-first interactions
- Light and dark theme compatibility
- Minimal runtime dependencies
- MIT license

## Component Roadmap

| Component         | Release |
| ----------------- | ------- |
| Pairwise Compare  | Preview |
| Rubric Scorer     | Planned |
| Review Queue      | Planned |
| Evaluation Matrix | Planned |
| Model Leaderboard | Planned |
| Span Annotator    | Planned |

## Getting Started

This project uses pnpm.

Install dependencies with `pnpm install`.

Generate the component registry with `pnpm registry:build`.

Start the development server with `pnpm dev`.

Open [http://localhost:3000](http://localhost:3000) to explore the demonstration.

## Installation

With the local registry running:

`pnpm dlx shadcn@latest add http://localhost:3000/r/pairwise-compare.json`

Public installation instructions will be added when the registry is deployed.

## Architecture

Components receive evaluation data through typed props and communicate changes through callbacks.

evalcn does not require a database, API, application state management library or specific LLM provider.

The consuming application owns evaluation state and persistence.

## Accessibility

evalcn targets WCAG 2.2 AA and prioritizes native semantic controls, keyboard navigation, visible focus indicators and screen reader compatibility.

Accessibility auditing is ongoing.

## Demo Data

The initial demonstration uses synthetic evaluation fixtures. These examples do not represent actual model benchmark results.

## Contributing

Contributions are welcome.

Read AGENTS.md for the project's engineering principles, architectural decisions and accessibility requirements.

## License

MIT
