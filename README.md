# evalcn

evalcn is a set of accessible React components for LLM evaluation and human review: comparing responses, scoring them against a rubric, tagging text and showing results. You install them with the shadcn CLI, which copies the source into your project, so the code is yours to edit.

See them working at **[evalcn.vercel.app](https://evalcn.vercel.app)**.

It's still in preview, and a component's API may change before 1.0. The [changelog](CHANGELOG.md) says what changed.

## Install

You need:

- A project with a shadcn `components.json`.
- React 18.3 or 19, and Tailwind CSS v4. CI installs every component into a new Next.js 16.5 app with React 19.3, lints them and builds it. It also typechecks them without Next.js. On React 18.3, CI runs the typecheck and unit tests but not the browser tests, and server rendering in development prints a harmless `useLayoutEffect` warning. We haven't tested Tailwind CSS v3 or running the components in other frameworks.
- Git, because the CLI uses it to find the code on GitHub.

Then run this in your project:

```bash
pnpm dlx shadcn@4.24.0 add randallawhitlock/evalcn/pairwise-compare
```

That installs the current code on `main`. To pin a release, add its tag:

```bash
pnpm dlx shadcn@4.24.0 add randallawhitlock/evalcn/pairwise-compare#v0.9.0
```

What to expect:

- With the default aliases, the files go into `components/evalcn/`, or `src/components/evalcn/` if your project uses `src`.
- The CLI asks before it replaces a file you already have, such as `lib/utils.ts`. In a script, check that the files arrived: if nobody answers that question, the CLI stops without an error.
- Every component uses shadcn's `utils` helper. Pairwise Compare and Human Review Workbench also add the `diff` package. No other component adds a package of its own.
- Score Delta and Eval Run Summary add two colors, for better and worse, to your CSS variables.
- Span Annotator needs `lib` set to ES2022 or later in your `tsconfig.json`.

### Use a shorter name

You can set up `@evalcn` once per project. Run this in the folder that has your `components.json`:

```bash
pnpm dlx shadcn@4.24.0 registry add "@evalcn=https://evalcn.vercel.app/r/{name}.json"
```

That adds the address to your `components.json`. If `@evalcn` is already set there, the command leaves it as it is, so change an old address by hand. After that, a component's name is enough:

```bash
pnpm dlx shadcn@4.24.0 add @evalcn/pairwise-compare
```

This way you don't need Git. It installs what's on the docs site, which is the current code on `main`. The short name can't be pinned, and a tag added to the address in `components.json` is ignored. To pin a release, use the GitHub address with a tag.

## Components

| Component | What it's for | Install |
| --- | --- | --- |
| [Pairwise Compare](https://evalcn.vercel.app/docs/pairwise-compare) | Pick the better of two responses, with differences highlighted, your own questions and a rationale. | `pnpm dlx shadcn@4.24.0 add randallawhitlock/evalcn/pairwise-compare` |
| [Rubric Scorer](https://evalcn.vercel.app/docs/rubric-scorer) | Score a response against a rubric, with a weighted overall score. | `pnpm dlx shadcn@4.24.0 add randallawhitlock/evalcn/rubric-scorer` |
| [Review Queue](https://evalcn.vercel.app/docs/review-queue) | Work through a list of items one at a time, with skip, flags and undo. | `pnpm dlx shadcn@4.24.0 add randallawhitlock/evalcn/review-queue` |
| [Human Review Workbench](https://evalcn.vercel.app/docs/human-review-workbench) | Review pairs and rubric items in one queue. Includes Review Queue, Pairwise Compare and Rubric Scorer. | `pnpm dlx shadcn@4.24.0 add randallawhitlock/evalcn/human-review-workbench` |
| [Eval Matrix](https://evalcn.vercel.app/docs/eval-matrix) | Show scores for every model and test case in a table. | `pnpm dlx shadcn@4.24.0 add randallawhitlock/evalcn/eval-matrix` |
| [Model Leaderboard](https://evalcn.vercel.app/docs/model-leaderboard) | List models by the ranks you give them, with confidence intervals and sample counts. | `pnpm dlx shadcn@4.24.0 add randallawhitlock/evalcn/model-leaderboard` |
| [Span Annotator](https://evalcn.vercel.app/docs/span-annotator) | Tag parts of a response, such as an unsupported claim. | `pnpm dlx shadcn@4.24.0 add randallawhitlock/evalcn/span-annotator` |
| [Score Delta](https://evalcn.vercel.app/docs/score-delta) | Show how a metric changed from its baseline, in words. | `pnpm dlx shadcn@4.24.0 add randallawhitlock/evalcn/score-delta` |
| [Expected / Actual](https://evalcn.vercel.app/docs/expected-actual) | Compare an expected JSON value with the actual one, field by field. | `pnpm dlx shadcn@4.24.0 add randallawhitlock/evalcn/expected-actual` |
| [Confidence Rating](https://evalcn.vercel.app/docs/confidence-rating) | Ask reviewers how sure they are of their own judgment. | `pnpm dlx shadcn@4.24.0 add randallawhitlock/evalcn/confidence-rating` |
| [Rubric Builder](https://evalcn.vercel.app/docs/rubric-builder) | Write or revise a rubric, and see which changes affect saved scores. Includes Rubric Scorer. | `pnpm dlx shadcn@4.24.0 add randallawhitlock/evalcn/rubric-builder` |
| [Eval Run Summary](https://evalcn.vercel.app/docs/eval-run-summary) | Sum up one evaluation run, with an optional baseline to compare it with. Includes Score Delta. | `pnpm dlx shadcn@4.24.0 add randallawhitlock/evalcn/eval-run-summary` |

Each name links to its docs page, with a live example, every prop, the keyboard keys and the known limitations.

## Example

Your app holds the reviewer's answers and saves the decision. Pairwise Compare shows the pair and tells you what the reviewer did. The other components' examples are on their docs pages.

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

interface ReviewProps {
  pair: Pair;
  saveDecision: (decision: PairwiseDecision) => Promise<void>;
}

function ReviewPair({ pair, saveDecision }: ReviewProps) {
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
      onSubmit={saveDecision}
      blind
      showDiff
    />
  );
}

// The key gives each pair a fresh start, so no answer carries over.
export function ReviewScreen({ pair, saveDecision }: ReviewProps) {
  return <ReviewPair key={pair.id} pair={pair} saveDecision={saveDecision} />;
}
```

## Before you use it

- **Blind mode only hides labels on screen.** Labels passed as props still reach the browser, so a truly blind evaluation must not send model identities to the client.
- **Key components by item id.** When a new item takes the place of the last one, reset the answers you hold and give the component, or whatever holds its state, the item's id as its `key`. Otherwise answers can carry over.
- **Don't nest forms.** Pairwise Compare, Rubric Scorer, Confidence Rating, Span Annotator and Rubric Builder each render their own `<form>` by default. To put one inside a form of yours, set `mode="embedded"`. Review Queue and Human Review Workbench always render the form, so they can't go inside another one.
- **Treat model output as untrusted.** The components show it as plain text and never parse it as HTML. Do the same in anything you render yourself, such as Review Queue's `renderItem`.

## Data

All fixtures in `fixtures/` are synthetic and labeled as such. The repository contains no real benchmark results yet.

## Accessibility

evalcn targets WCAG 2.2 AA. It makes no conformance claim until manual testing has been carried out and logged.

## How it's built

I decided what to build and how each component should work. Claude Code wrote most of the code under my direction. I wrote some of it myself, reviewed changes before merging them and tested the components by hand in the browser.

## More

- [Changelog](CHANGELOG.md): what each version added and fixed.
- [Contributing](CONTRIBUTING.md): how to set up the repository and test a change.
- [Security](SECURITY.md): how to report a security problem privately.
- [Roadmap](docs/superpowers/plans/2026-12-23-roadmap-to-v1.md): what's planned up to 1.0.
- [License](LICENSE): MIT.
