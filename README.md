# evalcn

Accessible React components for LLM evaluation and human review, distributed as a shadcn registry.

## Status

Early development, pre-release. Pairwise Compare (v0.1), Rubric Scorer (v0.2), Review Queue, the Human Review Workbench block, Eval Matrix, Model Leaderboard, Span Annotator, Score Delta, Expected / Actual, Confidence Rating, Rubric Builder and Eval Run Summary are the components with docs pages so far, and all of them are still being hardened. Nothing is deployed yet, so there is no public registry URL.

## What Pairwise Compare does today

- Controlled preference: `a`, `b`, `tie` or `neither`, with `null` before a choice.
- Controlled rationale, optional by default or required with `requireRationale`.
- Blind mode hides response labels on screen.
- Neutral differences: highlighted, dotted-underlined text with a note that differences do not indicate correctness.
  - Word diff while both responses together are at most `DIFF_WORD_LIMIT` (20,000) characters.
  - Line diff up to `DIFF_LINE_LIMIT` (200,000) characters, with a notice.
  - Above that, no diff is computed. Each diff gets `DIFF_TIMEOUT_MS` (50 ms); when differences are not shown, the original text renders with a notice.
- Async submission: `onSubmit` may return a promise. Duplicate submits are ignored while it is pending, and a rejection shows an error alert while the form stays usable for a retry.
- Ctrl+Enter or Cmd+Enter submits from inside the form.
- Submissions carry the stable `responseAId` and `responseBId`.
- Model output renders as plain text. It is never parsed as HTML.

## Install

Only a local registry exists for now. In this repository:

```bash
pnpm install
pnpm registry:build
pnpm dev
```

Then, in a project that has a shadcn `components.json`:

```bash
pnpm dlx shadcn@4.24.0 add http://localhost:3000/r/pairwise-compare.json
```

With the default aliases this writes `components/evalcn/pairwise-compare.tsx` and adds `diff` to your dependencies. A public registry URL and the `@evalcn` namespace will follow deployment.

## Site

`pnpm dev`, or `pnpm build` followed by `pnpm start`, serves the site at `http://localhost:3000`:

- `/`: the landing page. It tells one story in three parts, compare, mark up and measure, with live examples on synthetic data, then lists every component.
- `/docs/rubric-scorer`: the Rubric Scorer documentation, with a live example on synthetic rubrics. Install it with `pnpm dlx shadcn@4.24.0 add http://localhost:3000/r/rubric-scorer.json`; it writes `components/evalcn/rubric-scorer.tsx` and `components/evalcn/rubric-scorer-scoring.ts` and adds no dependencies.
- `/docs/review-queue`: the Review Queue documentation, with a live example on synthetic response pairs. Install it with `pnpm dlx shadcn@4.24.0 add http://localhost:3000/r/review-queue.json`; it writes `components/evalcn/review-queue.tsx` and `components/evalcn/review-queue-state.ts` and adds no dependencies.
- `/docs/human-review-workbench`: the Human Review Workbench documentation, with a live example on synthetic pairs and rubric items. Install it with `pnpm dlx shadcn@4.24.0 add http://localhost:3000/r/human-review-workbench.json`; it writes `human-review-workbench.tsx`, `review-queue.tsx`, `review-queue-state.ts`, `pairwise-compare.tsx`, `rubric-scorer.tsx` and `rubric-scorer-scoring.ts` into `components/evalcn/` and adds the `diff` package.
- `/docs/eval-matrix`: the Eval Matrix documentation, with a live example on synthetic scores. Install it with `pnpm dlx shadcn@4.24.0 add http://localhost:3000/r/eval-matrix.json`; it writes `components/evalcn/eval-matrix.tsx` and `components/evalcn/eval-matrix-state.ts` and adds no dependencies.
- `/docs/model-leaderboard`: the Model Leaderboard documentation, with a live example on synthetic standings. Install it with `pnpm dlx shadcn@4.24.0 add http://localhost:3000/r/model-leaderboard.json`; it writes `components/evalcn/model-leaderboard.tsx` and `components/evalcn/model-leaderboard-state.ts` and adds no dependencies.
- `/docs/score-delta`: the Score Delta documentation, with a live example on synthetic numbers. Install it with `pnpm dlx shadcn@4.24.0 add http://localhost:3000/r/score-delta.json`; it writes `components/evalcn/score-delta.tsx` and `components/evalcn/score-delta-state.ts`, adds no dependencies and adds two colors to your CSS variables.
- `/docs/expected-actual`: the Expected / Actual documentation, with a live example on synthetic JSON cases. Install it with `pnpm dlx shadcn@4.24.0 add http://localhost:3000/r/expected-actual.json`; it writes `components/evalcn/expected-actual.tsx` and `components/evalcn/expected-actual-state.ts` and adds no dependencies.
- `/docs/rubric-builder`: the Rubric Builder documentation, with a live example on a synthetic rubric. Install it with `pnpm dlx shadcn@4.24.0 add http://localhost:3000/r/rubric-builder.json`; it writes `components/evalcn/rubric-builder.tsx` and `components/evalcn/rubric-builder-state.ts` plus Rubric Scorer's two files unchanged, and adds no dependencies.
- `/docs/confidence-rating`: the Confidence Rating documentation, with a live example on synthetic review items. Install it with `pnpm dlx shadcn@4.24.0 add http://localhost:3000/r/confidence-rating.json`; it writes `components/evalcn/confidence-rating.tsx` and `components/evalcn/confidence-rating-state.ts` and adds no dependencies.
- `/docs/eval-run-summary`: the Eval Run Summary documentation, with a live example on synthetic runs. Install it with `pnpm dlx shadcn@4.24.0 add http://localhost:3000/r/eval-run-summary.json`; it writes `components/evalcn/eval-run-summary.tsx` and `components/evalcn/eval-run-summary-state.ts` plus Score Delta's two files, adds no dependencies and adds two colors to your CSS variables.
- `/docs/span-annotator`: the Span Annotator documentation, with a live example on synthetic responses. Install it with `pnpm dlx shadcn@4.24.0 add http://localhost:3000/r/span-annotator.json`; it writes `components/evalcn/span-annotator.tsx` and `components/evalcn/span-annotator-state.ts` and adds no dependencies.
- `/docs/pairwise-compare`: the component documentation. It has a live example with every synthetic fixture and edge case, plus installation, usage, props, keyboard interaction, accessibility notes and known limitations.

Documentation content lives in `app/docs/content.tsx`, one record per component, and `app/docs/[slug]/page.tsx` renders it. Demos live in `components/demos/` and the docs building blocks in `components/docs/`; none of them is installed by the registry.

The site follows the operating system's light or dark preference (a `dark` or `light` class on `<html>` overrides it) and uses Atkinson Hyperlegible Next and Atkinson Hyperlegible Mono through `next/font`. Its palette is defined as shadcn tokens in `app/globals.css`. Registry components carry no branding of their own: they inherit whatever theme tokens the consuming app defines.

## Usage

The component is fully controlled. Your application owns preference, rationale and persistence.

```tsx
"use client";

import { useState } from "react";

import {
  PairwiseCompare,
  type CompareResponse,
  type PairwiseDecision,
  type Preference,
} from "@/components/evalcn/pairwise-compare";

interface Pair {
  id: string;
  prompt: string;
  responseA: CompareResponse;
  responseB: CompareResponse;
}

function ReviewPair({
  pair,
  onDecision,
}: {
  pair: Pair;
  onDecision: (decision: PairwiseDecision) => Promise<void>;
}) {
  const [preference, setPreference] = useState<Preference | null>(null);
  const [rationale, setRationale] = useState("");

  return (
    <PairwiseCompare
      prompt={pair.prompt}
      responseA={pair.responseA}
      responseB={pair.responseB}
      value={preference}
      onValueChange={setPreference}
      rationale={rationale}
      onRationaleChange={setRationale}
      onSubmit={onDecision}
      blind
      showDiff
    />
  );
}

// Key by pair id so preference, rationale and pending state reset.
export function ReviewScreen({
  pair,
  saveDecision,
}: {
  pair: Pair;
  saveDecision: (decision: PairwiseDecision) => Promise<void>;
}) {
  return <ReviewPair key={pair.id} pair={pair} onDecision={saveDecision} />;
}
```

## Known limitations

- Blind mode is presentation-only. Labels passed as props still reach the browser, so a truly blind evaluation must not send model identities to the client.
- When the response pair changes, reset or re-associate the controlled preference and rationale, and key the component (or its state owner) by the pair id.
- The component renders its own `<form>`. Do not nest it inside another form.

## Review Queue usage

`ReviewQueue` walks a reviewer through a list of items. You pass the items, the active id, the per-item statuses and the flagged ids, and the queue calls back when something changes. It renders each item through `renderItem`, so it works with any item type, including Pairwise Compare or Rubric Scorer in embedded mode.

There is no `mode` prop. The queue owns the single `<form>` and the save button, and the judgment components you put inside it should be in embedded mode so forms never nest.

```tsx
"use client";

import { useState } from "react";

import { ReviewQueue, type ReviewStatuses } from "@/components/evalcn/review-queue";

interface Ticket {
  id: string;
  summary: string;
}

function TicketReview({
  tickets,
  saveReview,
}: {
  tickets: readonly Ticket[];
  saveReview: (ticketId: string) => Promise<void>;
}) {
  const [activeId, setActiveId] = useState<string | null>(tickets[0]?.id ?? null);
  const [statuses, setStatuses] = useState<ReviewStatuses>({});

  return (
    <ReviewQueue
      label="Ticket review"
      items={tickets}
      activeId={activeId}
      onActiveIdChange={(id) => setActiveId(id)}
      statuses={statuses}
      renderItem={(ticket) => <p>{ticket.summary}</p>}
      getCompletion={() => ({ complete: true })}
      onComplete={async (ticket) => {
        await saveReview(ticket.id);
        setStatuses((current) => ({ ...current, [ticket.id]: "completed" }));
      }}
    />
  );
}
```

Flagging and skipping are opt-in: pass `flagged` with `onFlaggedChange`, and `onSkip`. A flag is separate from an item's status. If `onComplete` rejects, the draft and the active item stay put so the reviewer can retry. Keyboard shortcuts are off unless you set `shortcuts`. See `/docs/review-queue` for every prop.

## Roadmap

Shipped (docs pages and registry items, still being hardened):

1. Pairwise Compare (v0.1), Rubric Scorer (v0.2).
2. Review Queue and the Human Review Workbench.
3. Eval Matrix and Model Leaderboard.
4. Span Annotator.
5. Score Delta, Expected / Actual and Confidence Rating.
6. Rubric Builder and Eval Run Summary.

Then: v1.0, the API freeze.

## Accessibility

evalcn targets WCAG 2.2 AA. It makes no conformance claim until manual testing has been carried out and logged.

## Development

Requires Node 22 and pnpm (the version is pinned in `package.json`).

| Script                | What it does                                                               |
| --------------------- | -------------------------------------------------------------------------- |
| `pnpm dev`            | Start the docs site with the dev server.                                   |
| `pnpm build`          | Build the registry into `public/r`, then the Next.js site.                 |
| `pnpm start`          | Serve the production build.                                                |
| `pnpm typecheck`      | Type-check the project with `tsc --noEmit`.                                |
| `pnpm lint`           | Lint the whole repository with ESLint; any warning fails.                  |
| `pnpm test`           | Run the Vitest unit tests.                                                 |
| `pnpm e2e`            | Run the Playwright browser tests, one spec per component.                  |
| `pnpm registry:build` | Generate the registry JSON in `public/r` with the shadcn CLI.              |
| `pnpm smoke`          | Install every registry item into a fresh app, then typecheck and build it. |

Contributors and coding agents should read [AGENTS.md](AGENTS.md) first. It holds the project's engineering rules.

## Data

All fixtures in `fixtures/` are synthetic and labeled as such. The repository contains no real benchmark results yet.

## License

[MIT](LICENSE)
