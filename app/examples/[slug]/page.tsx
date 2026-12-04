import type { Metadata } from "next";
import { notFound } from "next/navigation";

import type { PairwiseCompareProps } from "../../../registry/evalcn/ui/pairwise-compare";
import { criteriaPairFixtures } from "../../../fixtures/criteria-pairs";
import { edgeCasePairs } from "../../../fixtures/edge-cases";
import { pairwiseFixtures } from "../../../fixtures/evaluations";
import {
  PairwiseCompareExample,
  type ExamplePair,
} from "../pairwise-compare-example";
import {
  PairwiseCompareListExample,
  type ExampleListPair,
} from "../pairwise-compare-list-example";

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
 */

const slugs = ["pairwise-compare", "pairwise-compare-list"] as const;

// Only the slugs above exist; any other path is a 404.
export const dynamicParams = false;

export function generateStaticParams() {
  return slugs.map((slug) => ({ slug }));
}

export const metadata: Metadata = {
  title: "Pairwise Compare example",
  robots: { index: false, follow: false },
};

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

export default async function ExamplePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const { slug } = await params;
  const query = await searchParams;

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
        width={width}
      />
    </main>
  );
}
