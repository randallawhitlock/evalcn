# evalcn

evalcn is a set of accessible React components for LLM evaluation and human review: comparing responses, scoring them against a rubric, tagging text and showing results. You install them with the shadcn CLI, which copies the source into your project, so the code is yours to edit.

It's still in preview, and a component's API may change before 1.0. The [changelog](CHANGELOG.md) says what changed.

## Install

You need:

- A project with a shadcn `components.json`.
- React 19 and Tailwind CSS v4. CI installs every component into a new Next.js 16.5 app with React 19.3, lints them and builds it. It also typechecks them without Next.js. We haven't tested React 18, Tailwind CSS v3 or running the components in other frameworks.
- Git, because the CLI uses it to find the code on GitHub.

Then run this in your project:

```bash
pnpm dlx shadcn@4.24.0 add randallawhitlock/evalcn/pairwise-compare
```

That installs the current code on `main`. To pin a release, add its tag:

```bash
pnpm dlx shadcn@4.24.0 add randallawhitlock/evalcn/pairwise-compare#v0.8.0
```

What to expect:

- With the default aliases, the files go into `components/evalcn/`, or `src/components/evalcn/` if your project uses `src`.
- The CLI asks before it replaces a file you already have, such as `lib/utils.ts`. In a script, check that the files arrived: if nobody answers that question, the CLI stops without an error.
- Every component uses shadcn's `utils` helper. Pairwise Compare and Human Review Workbench also add the `diff` package. No other component adds a package of its own.
- Score Delta and Eval Run Summary add two colors, for better and worse, to your CSS variables.
- Span Annotator needs `lib` set to ES2022 or later in your `tsconfig.json`.

## Components

| Component | What it's for | Install |
| --- | --- | --- |
| Pairwise Compare | Pick the better of two responses, with differences highlighted, your own questions and a rationale. | `pnpm dlx shadcn@4.24.0 add randallawhitlock/evalcn/pairwise-compare` |
| Rubric Scorer | Score a response against a rubric, with a weighted overall score. | `pnpm dlx shadcn@4.24.0 add randallawhitlock/evalcn/rubric-scorer` |
| Review Queue | Work through a list of items one at a time, with skip, flags and undo. | `pnpm dlx shadcn@4.24.0 add randallawhitlock/evalcn/review-queue` |
| Human Review Workbench | Review pairs and rubric items in one queue. Includes Review Queue, Pairwise Compare and Rubric Scorer. | `pnpm dlx shadcn@4.24.0 add randallawhitlock/evalcn/human-review-workbench` |
| Eval Matrix | Show scores for every model and test case in a table. | `pnpm dlx shadcn@4.24.0 add randallawhitlock/evalcn/eval-matrix` |
| Model Leaderboard | List models by the ranks you give them, with confidence intervals and sample counts. | `pnpm dlx shadcn@4.24.0 add randallawhitlock/evalcn/model-leaderboard` |
| Span Annotator | Tag parts of a response, such as an unsupported claim. | `pnpm dlx shadcn@4.24.0 add randallawhitlock/evalcn/span-annotator` |
| Score Delta | Show how a metric changed from its baseline, in words. | `pnpm dlx shadcn@4.24.0 add randallawhitlock/evalcn/score-delta` |
| Expected / Actual | Compare an expected JSON value with the actual one, field by field. | `pnpm dlx shadcn@4.24.0 add randallawhitlock/evalcn/expected-actual` |
| Confidence Rating | Ask reviewers how sure they are of their own judgment. | `pnpm dlx shadcn@4.24.0 add randallawhitlock/evalcn/confidence-rating` |
| Rubric Builder | Write or revise a rubric, and see which changes affect saved scores. Includes Rubric Scorer. | `pnpm dlx shadcn@4.24.0 add randallawhitlock/evalcn/rubric-builder` |
| Eval Run Summary | Sum up one evaluation run, with an optional baseline to compare it with. Includes Score Delta. | `pnpm dlx shadcn@4.24.0 add randallawhitlock/evalcn/eval-run-summary` |

The full docs have a live example, every prop and the known limitations of each component. They aren't online yet. Until they are, clone this repository, run `pnpm install` and `pnpm dev`, and open `http://localhost:3000`.

## Example

Your app holds the reviewer's answers and saves the decision. Pairwise Compare shows the pair and tells you what the reviewer did.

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

## More about Pairwise Compare

- The preference is `a`, `b`, `tie` or `neither`, and `null` before the reviewer chooses.
- The rationale is optional unless you set `requireRationale`.
- `criteria` adds your own questions about the pair, answered with the same four choices.
- `mode="embedded"` leaves out the form and the submit button, so you can list many pairs under one button of yours. `getPairwiseCompletion` and `getPairwiseDecision` tell you what's missing and build each decision.
- `showDiff` highlights the text that differs and gives it a dotted underline, with a note that differences do not indicate correctness.
  - Up to 20,000 characters in both responses together (`DIFF_WORD_LIMIT`), it compares word by word.
  - Up to 200,000 characters (`DIFF_LINE_LIMIT`), it compares line by line and says so.
  - Above that, it doesn't compare. Each comparison also has a limit of 50 ms (`DIFF_TIMEOUT_MS`). When differences aren't shown, the reviewer sees the original text and a notice.
- `onSubmit` may return a promise. While it's pending, more submits are ignored. If it rejects, an error appears and the reviewer can try again.
- Ctrl+Enter or Cmd+Enter submits from inside the form.
- Each decision carries the ids of both responses, as `responseAId` and `responseBId`.

## More about Review Queue

Review Queue takes a reviewer through a list of items. You pass the items, the active id, the status of each item and the flagged ids, and the queue calls you back when something changes. It draws each item with your `renderItem`, so it works with any kind of item, including Pairwise Compare or Rubric Scorer in embedded mode.

The queue has no `mode` prop, because it always owns the one `<form>` and the save button. Use the embedded mode of any component you put inside it.

```tsx
"use client";

import { useState } from "react";

import { ReviewQueue, type ReviewStatuses } from "@/components/evalcn/review-queue";

interface Ticket {
  id: string;
  summary: string;
}

export function TicketReview({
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

- Flags and skipping are off until you pass `flagged` with `onFlaggedChange`, and `onSkip`. A flag is separate from an item's status.
- If `onComplete` rejects, the draft and the active item stay put so the reviewer can try again.
- Ctrl+Enter or Cmd+Enter saves the item. Single-key shortcuts are off unless you set `shortcuts`.

The docs page at `/docs/review-queue` covers every prop.

## Data

All fixtures in `fixtures/` are synthetic and labeled as such. The repository contains no real benchmark results yet.

## Accessibility

evalcn targets WCAG 2.2 AA. It makes no conformance claim until manual testing has been carried out and logged.

## More

- [Changelog](CHANGELOG.md): what each version added and fixed.
- [Contributing](CONTRIBUTING.md): how to set up the repository and test a change.
- [Security](SECURITY.md): how to report a security problem privately.
- [Roadmap](docs/superpowers/plans/2026-12-23-roadmap-to-v1.md): what's planned up to 1.0.
- [License](LICENSE): MIT.
