# evalcn

Accessible React components for LLM evaluation and human review, distributed as a shadcn registry.

## Status

Early development, pre-release. Pairwise Compare (v0.1) and Rubric Scorer (v0.2) are the components so far, and both are still being hardened. Nothing is deployed yet, so there is no public registry URL.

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

- `/`: the landing page. It opens with a live Pairwise Compare on one synthetic case, followed by the install command and the roadmap.
- `/docs/rubric-scorer`: the Rubric Scorer documentation, with a live example on synthetic rubrics. Install it with `pnpm dlx shadcn@4.24.0 add http://localhost:3000/r/rubric-scorer.json`; it writes `components/evalcn/rubric-scorer.tsx` and `components/evalcn/rubric-scorer-scoring.ts` and adds no dependencies.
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
- Responsive styles use viewport breakpoints rather than container width, and highlighted differences are not yet announced to screen readers. Both are being fixed next.

## Roadmap

1. v0.1 preview: Pairwise Compare.
2. v0.2: Rubric Scorer.
3. Public launch: Review Queue joins Pairwise Compare and Rubric Scorer.
4. Second wave: Eval Matrix and Model Leaderboard.
5. Third wave: Span Annotator.
6. v1.0: API freeze.

## Accessibility

evalcn targets WCAG 2.2 AA. It makes no conformance claim until manual testing has been carried out and logged.

## Development

Requires Node 22 and pnpm (the version is pinned in `package.json`).

| Script                | What it does                                                       |
| --------------------- | ------------------------------------------------------------------ |
| `pnpm dev`            | Start the docs site with the dev server.                           |
| `pnpm build`          | Build the registry into `public/r`, then the Next.js site.         |
| `pnpm start`          | Serve the production build.                                        |
| `pnpm typecheck`      | Type-check the project with `tsc --noEmit`.                        |
| `pnpm lint`           | Lint the whole repository with ESLint; any warning fails.          |
| `pnpm test`           | Run the Vitest unit tests.                                         |
| `pnpm e2e`            | Run Playwright browser tests. None exist yet.                      |
| `pnpm registry:build` | Generate the registry JSON in `public/r` with the shadcn CLI.      |
| `pnpm smoke`          | Install every registry item into a fresh app. Not implemented yet. |

Contributors and coding agents should read [AGENTS.md](AGENTS.md) first. It holds the project's engineering rules.

## Data

All fixtures in `fixtures/` are synthetic and labeled as such. The repository contains no real benchmark results yet.

## License

[MIT](LICENSE)
