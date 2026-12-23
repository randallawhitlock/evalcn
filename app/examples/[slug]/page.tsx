import type { Metadata } from "next";
import { notFound } from "next/navigation";

import type { PairwiseCompareProps } from "../../../registry/evalcn/ui/pairwise-compare";
import { criteriaPairFixtures } from "../../../fixtures/criteria-pairs";
import { edgeCasePairs } from "../../../fixtures/edge-cases";
import { pairwiseFixtures } from "../../../fixtures/evaluations";
import {
  reviewQueueFixtures,
  reviewQueueStatusFixtures,
} from "../../../fixtures/review-items";
import { rubricFixtures, rubricHarnessFixtures } from "../../../fixtures/rubrics";
import {
  workbenchItems,
  workbenchNumberItems,
  workbenchOptionalItems,
} from "../../../fixtures/workbench-items";
import {
  spanInitialValues,
  spanSources,
  spanTags,
} from "../../../fixtures/spans";
import {
  PairwiseCompareExample,
  type ExamplePair,
} from "../pairwise-compare-example";
import {
  PairwiseCompareListExample,
  type ExampleListPair,
} from "../pairwise-compare-list-example";
import { HumanReviewWorkbenchExample } from "../human-review-workbench-example";
import { EvalMatrixExample } from "../eval-matrix-example";
import { EvalRunSummaryExample } from "../eval-run-summary-example";
import { ScoreDeltaExample } from "../score-delta-example";
import { ExpectedActualExample } from "../expected-actual-example";
import { expectedActualFixtures } from "../../../fixtures/expected-actual";
import { ConfidenceRatingExample } from "../confidence-rating-example";
import { RubricBuilderExample } from "../rubric-builder-example";
import { ModelLeaderboardExample } from "../model-leaderboard-example";
import { ReviewQueueExample } from "../review-queue-example";
import { RubricScorerExample } from "../rubric-scorer-example";
import { SpanAnnotatorExample } from "../span-annotator-example";

/**
 * Bare test harnesses on synthetic fixtures, without site chrome. Used by
 * the Playwright specs in tests/e2e/.
 *
 * /examples/pairwise-compare renders one component in form mode.
 * /examples/pairwise-compare-list renders the pairs of
 * fixtures/criteria-pairs.ts in embedded mode, with their criteria, in one
 * parent form with a Submit all button.
 *
 * Query parameters (an invalid value is a 404, so a typo in a test fails
 * loudly instead of silently testing the defaults):
 *   width=<px>                          container width; default fills the page
 *   theme=dark|light                    default light
 * Single component only:
 *   layout=auto|stacked|side-by-side   default auto
 *   diff=1                              show differences
 *   blind=1                             hide response labels
 *   fixture=<id>                        an id from fixtures/evaluations.ts or
 *                                       fixtures/edge-cases.ts; default is the
 *                                       first case in fixtures/evaluations.ts
 *   after=keep|next                     submitting takes a moment, then keeps
 *                                       the answers, or clears them and shows
 *                                       the same content under new response ids;
 *                                       default submits at once
 *
 * rubric-scorer accepts width, theme and:
 *   fixture=<id>                        an id from fixtures/rubrics.ts;
 *                                       default is the first rubric
 *   readonly=1                          show the read-only result
 *   after=keep|next|slow                as for pairwise-compare; slow is keep
 *                                       with a 600ms submit
 *   swap=1                              an "evalcn:next-response" event on
 *                                       window changes the response id alone
 *
 * review-queue accepts width, theme and:
 *   state=fresh|partly-done|finished|empty|invalid
 *                                       starting statuses, or an empty or
 *                                       invalid (duplicate ids) item list;
 *                                       default fresh
 *   shortcuts=1                         turn the keyboard shortcuts on
 *   fail=<itemId>                       the fake backend rejects this item's
 *                                       save; an id from fixtures/review-items.ts
 *   long=1                              a long unbroken queue label and
 *                                       not-complete message
 *   plus=1                              add a button to each item that counts
 *                                       its own presses
 *   dirty=1                             report an item as dirty while its
 *                                       draft differs from what was last saved
 *
 * human-review-workbench accepts width, theme and:
 *   state=fresh|finished                starting statuses; finished starts
 *                                       every item completed; default fresh
 *   items=optional                      two rubric items with no required
 *                                       criterion, from workbenchOptionalItems
 *   instant=1                           save at once, not after a moment
 *   items=number                        two items sharing a rubric with an
 *                                       optional typed number, from
 *                                       workbenchNumberItems
 *   fail=<itemId>                       the fake backend rejects this item's
 *                                       save; an id from fixtures/workbench-items.ts
 *
 * eval-matrix accepts width, theme and:
 *   select=1                            wire onCellSelect; the selected cell's
 *                                       ids show in data-testid="selected-cell"
 *   sort=1                              wire sorting
 *   recover=1                           expose window.__evalMatrixClearFocusedCell,
 *                                       which sets the focused cell to null; only
 *                                       valid together with select=1
 *
 * model-leaderboard accepts width, theme and:
 *   sort=1                              wire sorting
 *   plot=1                              show the win-rate interval plot
 *
 * expected-actual accepts width, theme and:
 *   fixture=<id>                        an id from fixtures/expected-actual.ts;
 *                                       default is the first case
 *   matches=1                           start with the matching fields shown
 *
 * span-annotator accepts width, theme and:
 *   source=<index>                      an index into spanSources in
 *                                       fixtures/spans.ts (0 is plain text, 1
 *                                       has emoji and a combining accent, 2 has
 *                                       CRLF line endings); default 0. Each
 *                                       source starts with its own spans.
 *   required=1                          require at least one span to submit
 *   instant=1                           submit at once, not after a moment
 *   fail=1                              the first submit rejects; later ones
 *                                       succeed
 *   revise=1                            a CustomEvent "evalcn:span-revision"
 *                                       on window sets the source's revision
 *                                       to its detail, a string, without
 *                                       moving focus or the selection. Spans
 *                                       are kept per revision.
 * The submitted decision shows as JSON in data-testid="last-decision",
 * empty until a submit succeeds.
 *
 * score-delta accepts width, theme and:
 *   layout=tile|inline                  how every fixture in
 *                                       fixtures/score-deltas.ts renders;
 *                                       default inline
 *
 * confidence-rating accepts width, theme and:
 *   layout=alone|queue                  alone is form mode with a reason
 *                                       required at "fair" or below; queue is a
 *                                       Review Queue pairing an embedded Rubric
 *                                       Scorer with an embedded Confidence
 *                                       Rating; default alone
 *   scale=default|described|long|invalid
 *                                       alone only: the default five-level
 *                                       scale, one whose levels carry
 *                                       descriptions, one with long unbroken
 *                                       labels, or an invalid one with a long
 *                                       label; default default
 *   slow=1                              alone only: saving takes a moment
 * Saved decisions show as JSON in data-testid="saved".
 *
 * rubric-builder accepts width, theme and:
 *   start=empty|existing                an empty draft, or the existing rubric
 *                                       of fixtures/rubric-builder.ts; default empty
 *   mode=form|embedded                  embedded has no form or Save, and shows
 *                                       its problems; default form
 *   test=1                              adds the test group with a fake judge
 *   published=1                         passes the existing rubric as the
 *                                       published one
 * The last saved rubric shows as JSON in data-testid="saved-rubric", the
 * revision it was saved with in data-testid="saved-revision", and the number
 * of saves in data-testid="save-count".
 *
 * eval-run-summary accepts width, theme and:
 *   baseline=0|1                        whether the run has a baseline; default 1
 *   errored=fail|exclude                the erroredCases policy; default fail
 *   dataset=same|different|unconfirmed  same keeps both dataset ids, different
 *                                       changes the baseline's, unconfirmed
 *                                       removes it; default same
 * Fixtures are in fixtures/eval-runs.ts.
 */

const slugs = [
  "pairwise-compare",
  "pairwise-compare-list",
  "rubric-scorer",
  "review-queue",
  "human-review-workbench",
  "eval-matrix",
  "model-leaderboard",
  "expected-actual",
  "span-annotator",
  "score-delta",
  "confidence-rating",
  "rubric-builder",
  "eval-run-summary",
] as const;

// Only the slugs above exist; any other path is a 404.
export const dynamicParams = false;

export function generateStaticParams() {
  return slugs.map((slug) => ({ slug }));
}

const titles: Record<(typeof slugs)[number], string> = {
  "pairwise-compare": "Pairwise Compare example",
  "pairwise-compare-list": "Pairwise Compare list example",
  "rubric-scorer": "Rubric Scorer example",
  "review-queue": "Review Queue example",
  "human-review-workbench": "Human Review Workbench example",
  "eval-matrix": "Eval Matrix example",
  "model-leaderboard": "Model Leaderboard example",
  "expected-actual": "Expected / Actual example",
  "span-annotator": "Span Annotator example",
  "score-delta": "Score Delta example",
  "confidence-rating": "Confidence Rating example",
  "rubric-builder": "Rubric Builder example",
  "eval-run-summary": "Eval Run Summary example",
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const title = slugs.find((item) => item === slug);

  return {
    title: title === undefined ? undefined : titles[title],
    robots: { index: false, follow: false },
  };
}

type Layout = NonNullable<PairwiseCompareProps["layout"]>;

const layouts: readonly Layout[] = ["auto", "stacked", "side-by-side"];

const pairs: readonly ExamplePair[] = [
  ...pairwiseFixtures.map((fixture) => ({
    id: fixture.id,
    prompt: fixture.testCase.prompt,
    responseA: fixture.responseA,
    responseB: fixture.responseB,
  })),
  ...edgeCasePairs.map((pair) => ({
    id: pair.id,
    prompt: pair.prompt,
    responseA: pair.responseA,
    responseB: pair.responseB,
  })),
];

const listPairs: readonly ExampleListPair[] = criteriaPairFixtures.map(
  (fixture, index, all) => ({
    id: fixture.id,
    title: `Comparison ${index + 1} of ${all.length}: ${fixture.testCase.category}`,
    prompt: fixture.testCase.prompt,
    responseA: fixture.responseA,
    responseB: fixture.responseB,
    criteria: fixture.criteria,
  })
);

const maxWidth = 4000;

type SearchParams = Record<string, string | string[] | undefined>;

function single(params: SearchParams, key: string): string | undefined {
  const value = params[key];
  return Array.isArray(value) ? value[0] : value;
}

function parseFlag(value: string | undefined): boolean {
  if (value === undefined || value === "0") return false;
  if (value === "1") return true;
  notFound();
}

function parseWidth(value: string | undefined): number | null {
  if (value === undefined) return null;
  const width = /^\d+$/.test(value) ? Number(value) : NaN;
  if (!(width >= 1 && width <= maxWidth)) notFound();
  return width;
}

function parseAfter(value: string | undefined): "keep" | "next" | undefined {
  if (value === undefined || value === "keep" || value === "next") return value;
  notFound();
}

export default async function ExamplePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const { slug } = await params;
  const query = await searchParams;

  if (slug === "rubric-scorer") return <RubricScorerPage query={query} />;
  if (slug === "review-queue") return <ReviewQueuePage query={query} />;
  if (slug === "human-review-workbench") return <WorkbenchPage query={query} />;
  if (slug === "eval-matrix") return <EvalMatrixPage query={query} />;
  if (slug === "model-leaderboard") return <ModelLeaderboardPage query={query} />;
  if (slug === "expected-actual") return <ExpectedActualPage query={query} />;
  if (slug === "span-annotator") return <SpanAnnotatorPage query={query} />;
  if (slug === "score-delta") return <ScoreDeltaPage query={query} />;
  if (slug === "confidence-rating") return <ConfidenceRatingPage query={query} />;
  if (slug === "rubric-builder") return <RubricBuilderPage query={query} />;
  if (slug === "eval-run-summary") return <EvalRunSummaryPage query={query} />;

  const themeParam = single(query, "theme") ?? "light";
  if (themeParam !== "light" && themeParam !== "dark") notFound();
  const dark = themeParam === "dark";
  const width = parseWidth(single(query, "width"));

  if (slug === "pairwise-compare-list") {
    return (
      <main
        data-testid="example"
        className={`${dark ? "dark " : ""}min-h-screen bg-background p-4 text-foreground`}
        style={{ colorScheme: dark ? "dark" : "light" }}
      >
        <h1 className="sr-only">Pairwise Compare list example</h1>

        <p className="mb-4 text-xs text-muted-foreground">
          Synthetic fixtures from criteria-pairs. Not real model output.
        </p>

        <PairwiseCompareListExample pairs={listPairs} width={width} />
      </main>
    );
  }

  if (slug !== "pairwise-compare") notFound();

  const layoutParam = single(query, "layout");
  const layout =
    layoutParam === undefined
      ? "auto"
      : layouts.find((item) => item === layoutParam);

  const fixtureParam = single(query, "fixture");
  const pair =
    fixtureParam === undefined
      ? pairs[0]
      : pairs.find((item) => item.id === fixtureParam);

  if (layout === undefined || pair === undefined) notFound();

  return (
    <main
      data-testid="example"
      className={`${dark ? "dark " : ""}min-h-screen bg-background p-4 text-foreground`}
      style={{ colorScheme: dark ? "dark" : "light" }}
    >
      <h1 className="sr-only">Pairwise Compare example</h1>

      <p className="mb-4 text-xs text-muted-foreground">
        Synthetic fixture {pair.id}. Not real model output.
      </p>

      <PairwiseCompareExample
        key={pair.id}
        pair={pair}
        layout={layout}
        showDiff={parseFlag(single(query, "diff"))}
        blind={parseFlag(single(query, "blind"))}
        after={parseAfter(single(query, "after"))}
        width={width}
      />
    </main>
  );
}

function RubricScorerPage({ query }: { query: SearchParams }) {
  const fixtureParam = single(query, "fixture");
  const fixture =
    fixtureParam === undefined
      ? rubricFixtures[0]
      : [...rubricFixtures, ...rubricHarnessFixtures].find(
          (item) => item.id === fixtureParam
        );

  const themeParam = single(query, "theme") ?? "light";

  if (fixture === undefined || (themeParam !== "light" && themeParam !== "dark")) {
    notFound();
  }

  const dark = themeParam === "dark";

  return (
    <main
      data-testid="example"
      className={`${dark ? "dark " : ""}min-h-screen bg-background p-4 text-foreground`}
      style={{ colorScheme: dark ? "dark" : "light" }}
    >
      <h1 className="sr-only">Rubric Scorer example</h1>

      <p className="mb-4 text-xs text-muted-foreground">
        Synthetic rubric {fixture.id}. Not real model output.
      </p>

      <RubricScorerExample
        key={fixture.id}
        fixture={fixture}
        width={parseWidth(single(query, "width"))}
        readOnly={parseFlag(single(query, "readonly"))}
        after={
          single(query, "after") === "slow"
            ? "slow"
            : parseAfter(single(query, "after"))
        }
        swap={parseFlag(single(query, "swap"))}
      />
    </main>
  );
}

const reviewQueueStates = [
  "fresh",
  "partly-done",
  "finished",
  "empty",
  "invalid",
] as const;

function ReviewQueuePage({ query }: { query: SearchParams }) {
  const stateParam = single(query, "state") ?? "fresh";
  const state = reviewQueueStates.find((item) => item === stateParam);

  const failParam = single(query, "fail");
  const failIds: string[] = [];
  if (failParam !== undefined) {
    if (!reviewQueueFixtures.some((item) => item.id === failParam)) notFound();
    failIds.push(failParam);
  }

  const themeParam = single(query, "theme") ?? "light";

  if (state === undefined || (themeParam !== "light" && themeParam !== "dark")) {
    notFound();
  }

  const dark = themeParam === "dark";

  const items =
    state === "empty"
      ? []
      : state === "invalid"
        ? // A repeated id, which the queue rejects.
          [reviewQueueFixtures[0], reviewQueueFixtures[0]]
        : reviewQueueFixtures;

  const initialStatuses =
    state === "empty" || state === "invalid"
      ? {}
      : reviewQueueStatusFixtures[state];

  return (
    <main
      data-testid="example"
      className={`${dark ? "dark " : ""}min-h-screen bg-background p-4 text-foreground`}
      style={{ colorScheme: dark ? "dark" : "light" }}
    >
      <h1 className="sr-only">Review Queue example</h1>

      <p className="mb-4 text-xs text-muted-foreground">
        Synthetic items from review-items. Not real model output.
      </p>

      <ReviewQueueExample
        // A new state starts a fresh queue.
        key={`${state}-${failIds.join()}`}
        items={items}
        initialStatuses={initialStatuses}
        width={parseWidth(single(query, "width"))}
        shortcuts={parseFlag(single(query, "shortcuts"))}
        failIds={failIds}
        trackDirty={parseFlag(single(query, "dirty"))}
        longText={parseFlag(single(query, "long"))}
        plusButton={parseFlag(single(query, "plus"))}
      />
    </main>
  );
}

const workbenchStates = ["fresh", "finished"] as const;

function WorkbenchPage({ query }: { query: SearchParams }) {
  const stateParam = single(query, "state") ?? "fresh";
  const state = workbenchStates.find((item) => item === stateParam);

  const itemsParam = single(query, "items");
  const items =
    itemsParam === undefined
      ? workbenchItems
      : itemsParam === "optional"
        ? workbenchOptionalItems
        : itemsParam === "number"
          ? workbenchNumberItems
          : notFound();

  const failParam = single(query, "fail");
  const failIds: string[] = [];
  if (failParam !== undefined) {
    if (!items.some((item) => item.id === failParam)) notFound();
    failIds.push(failParam);
  }

  const themeParam = single(query, "theme") ?? "light";

  if (state === undefined || (themeParam !== "light" && themeParam !== "dark")) {
    notFound();
  }

  const dark = themeParam === "dark";

  const initialStatuses =
    state === "finished"
      ? Object.fromEntries(
          items.map((item) => [item.id, "completed" as const])
        )
      : {};

  return (
    <main
      data-testid="example"
      className={`${dark ? "dark " : ""}min-h-screen bg-background p-4 text-foreground`}
      style={{ colorScheme: dark ? "dark" : "light" }}
    >
      <h1 className="sr-only">Human Review Workbench example</h1>

      <p className="mb-4 text-xs text-muted-foreground">
        Synthetic items from workbench-items. Not real model output.
      </p>

      <HumanReviewWorkbenchExample
        // A new state starts a fresh workbench.
        key={`${state}-${itemsParam ?? ""}-${failIds.join()}`}
        items={items}
        initialStatuses={initialStatuses}
        width={parseWidth(single(query, "width"))}
        failIds={failIds}
        instant={parseFlag(single(query, "instant"))}
      />
    </main>
  );
}

function EvalMatrixPage({ query }: { query: SearchParams }) {
  const themeParam = single(query, "theme") ?? "light";
  if (themeParam !== "light" && themeParam !== "dark") notFound();
  const dark = themeParam === "dark";

  const select = parseFlag(single(query, "select"));
  const recover = parseFlag(single(query, "recover"));
  if (recover && !select) notFound();

  return (
    <main
      data-testid="example"
      className={`${dark ? "dark " : ""}min-h-screen bg-background p-4 text-foreground`}
      style={{ colorScheme: dark ? "dark" : "light" }}
    >
      <h1 className="sr-only">Eval Matrix example</h1>

      <p className="mb-4 text-xs text-muted-foreground">
        Synthetic results from matrix. Not benchmark results.
      </p>

      <EvalMatrixExample
        width={parseWidth(single(query, "width"))}
        select={select}
        sort={parseFlag(single(query, "sort"))}
        recover={recover}
      />
    </main>
  );
}

function ScoreDeltaPage({ query }: { query: SearchParams }) {
  const themeParam = single(query, "theme") ?? "light";
  if (themeParam !== "light" && themeParam !== "dark") notFound();
  const dark = themeParam === "dark";

  const layoutParam = single(query, "layout") ?? "inline";
  if (layoutParam !== "inline" && layoutParam !== "tile") notFound();

  return (
    <main
      data-testid="example"
      className={`${dark ? "dark " : ""}min-h-screen bg-background p-4 text-foreground`}
      style={{ colorScheme: dark ? "dark" : "light" }}
    >
      <h1 className="sr-only">Score Delta example</h1>

      <ScoreDeltaExample
        width={parseWidth(single(query, "width"))}
        layout={layoutParam}
      />
    </main>
  );
}

function RubricBuilderPage({ query }: { query: SearchParams }) {
  const themeParam = single(query, "theme") ?? "light";
  if (themeParam !== "light" && themeParam !== "dark") notFound();
  const dark = themeParam === "dark";

  const startParam = single(query, "start") ?? "empty";
  if (startParam !== "empty" && startParam !== "existing") notFound();

  const modeParam = single(query, "mode") ?? "form";
  if (modeParam !== "form" && modeParam !== "embedded") notFound();

  return (
    <main
      data-testid="example"
      className={`${dark ? "dark " : ""}min-h-screen bg-background p-4 text-foreground`}
      style={{ colorScheme: dark ? "dark" : "light" }}
    >
      <h1 className="sr-only">Rubric Builder example</h1>

      <RubricBuilderExample
        width={parseWidth(single(query, "width"))}
        start={startParam}
        mode={modeParam}
        test={parseFlag(single(query, "test"))}
        published={parseFlag(single(query, "published"))}
      />
    </main>
  );
}

function EvalRunSummaryPage({ query }: { query: SearchParams }) {
  const themeParam = single(query, "theme") ?? "light";
  if (themeParam !== "light" && themeParam !== "dark") notFound();
  const dark = themeParam === "dark";

  const baselineParam = single(query, "baseline") ?? "1";
  if (baselineParam !== "0" && baselineParam !== "1") notFound();

  const erroredParam = single(query, "errored") ?? "fail";
  if (erroredParam !== "fail" && erroredParam !== "exclude") notFound();

  const datasetParam = single(query, "dataset") ?? "same";
  if (datasetParam !== "same" && datasetParam !== "different" && datasetParam !== "unconfirmed") notFound();

  return (
    <main
      data-testid="example"
      className={`${dark ? "dark " : ""}min-h-screen bg-background p-4 text-foreground`}
      style={{ colorScheme: dark ? "dark" : "light" }}
    >
      <h1 className="sr-only">Eval Run Summary example</h1>

      <EvalRunSummaryExample
        width={parseWidth(single(query, "width"))}
        baseline={baselineParam === "1"}
        errored={erroredParam === "fail" ? "count-as-failed" : "exclude"}
        dataset={datasetParam}
      />
    </main>
  );
}

function ConfidenceRatingPage({ query }: { query: SearchParams }) {
  const themeParam = single(query, "theme") ?? "light";
  if (themeParam !== "light" && themeParam !== "dark") notFound();
  const dark = themeParam === "dark";

  const layoutParam = single(query, "layout") ?? "alone";
  if (layoutParam !== "alone" && layoutParam !== "queue") notFound();

  const scaleParam = single(query, "scale") ?? "default";
  if (
    scaleParam !== "default" &&
    scaleParam !== "described" &&
    scaleParam !== "long" &&
    scaleParam !== "invalid"
  ) {
    notFound();
  }
  if (scaleParam !== "default" && layoutParam !== "alone") notFound();

  return (
    <main
      data-testid="example"
      className={`${dark ? "dark " : ""}min-h-screen bg-background p-4 text-foreground`}
      style={{ colorScheme: dark ? "dark" : "light" }}
    >
      <h1 className="sr-only">Confidence Rating example</h1>

      <ConfidenceRatingExample
        // A new layout or scale starts from empty state.
        key={`${layoutParam}-${scaleParam}`}
        width={parseWidth(single(query, "width"))}
        layout={layoutParam}
        scale={scaleParam}
        slow={parseFlag(single(query, "slow"))}
      />
    </main>
  );
}

function ModelLeaderboardPage({ query }: { query: SearchParams }) {
  const themeParam = single(query, "theme") ?? "light";
  if (themeParam !== "light" && themeParam !== "dark") notFound();
  const dark = themeParam === "dark";

  return (
    <main
      data-testid="example"
      className={`${dark ? "dark " : ""}min-h-screen bg-background p-4 text-foreground`}
      style={{ colorScheme: dark ? "dark" : "light" }}
    >
      <h1 className="sr-only">Model Leaderboard example</h1>

      <p className="mb-4 text-xs text-muted-foreground">
        Synthetic standings from leaderboard. Not benchmark results.
      </p>

      <ModelLeaderboardExample
        width={parseWidth(single(query, "width"))}
        sort={parseFlag(single(query, "sort"))}
        plot={parseFlag(single(query, "plot"))}
      />
    </main>
  );
}

function ExpectedActualPage({ query }: { query: SearchParams }) {
  const themeParam = single(query, "theme") ?? "light";
  if (themeParam !== "light" && themeParam !== "dark") notFound();
  const dark = themeParam === "dark";

  const fixtureParam = single(query, "fixture");
  const fixture =
    fixtureParam === undefined
      ? expectedActualFixtures[0]
      : expectedActualFixtures.find((item) => item.id === fixtureParam);
  if (fixture === undefined) notFound();

  return (
    <main
      data-testid="example"
      className={`${dark ? "dark " : ""}min-h-screen bg-background p-4 text-foreground`}
      style={{ colorScheme: dark ? "dark" : "light" }}
    >
      <h1 className="sr-only">Expected / Actual example</h1>

      {/* The example renders the fixtures' synthetic-data note itself. */}
      <ExpectedActualExample
        key={fixture.id}
        fixture={fixture}
        width={parseWidth(single(query, "width"))}
        showMatches={parseFlag(single(query, "matches"))}
      />
    </main>
  );
}

function SpanAnnotatorPage({ query }: { query: SearchParams }) {
  const themeParam = single(query, "theme") ?? "light";
  if (themeParam !== "light" && themeParam !== "dark") notFound();
  const dark = themeParam === "dark";

  const sourceParam = single(query, "source") ?? "0";
  const index = /^\d+$/.test(sourceParam) ? Number(sourceParam) : NaN;
  const source = spanSources[index];
  const initialValue = spanInitialValues[index];
  if (source === undefined || initialValue === undefined) notFound();

  return (
    <main
      data-testid="example"
      className={`${dark ? "dark " : ""}min-h-screen bg-background p-4 text-foreground`}
      style={{ colorScheme: dark ? "dark" : "light" }}
    >
      <h1 className="sr-only">Span Annotator example</h1>

      <p className="mb-4 text-xs text-muted-foreground">
        Synthetic response {source.id}. Not real model output.
      </p>

      <SpanAnnotatorExample
        // A new source starts from its own spans.
        key={source.id}
        width={parseWidth(single(query, "width"))}
        source={source}
        tags={spanTags}
        initialValue={initialValue}
        required={parseFlag(single(query, "required"))}
        fail={parseFlag(single(query, "fail"))}
        instant={parseFlag(single(query, "instant"))}
        revise={parseFlag(single(query, "revise"))}
      />
    </main>
  );
}
