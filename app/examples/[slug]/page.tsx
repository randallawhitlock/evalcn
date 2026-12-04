import type { Metadata } from "next";
import { notFound } from "next/navigation";

import type { PairwiseCompareProps } from "../../../registry/evalcn/ui/pairwise-compare";
import { edgeCasePairs } from "../../../fixtures/edge-cases";
import { pairwiseFixtures } from "../../../fixtures/evaluations";
import {
  PairwiseCompareExample,
  type ExamplePair,
} from "../pairwise-compare-example";

/**
 * Bare test harness: one component on synthetic fixtures, without site
 * chrome. Used by the Playwright specs in tests/e2e/.
 *
 * Query parameters (an invalid value is a 404, so a typo in a test fails
 * loudly instead of silently testing the defaults):
 *   layout=auto|stacked|side-by-side   default auto
 *   width=<px>                          container width; default fills the page
 *   diff=1                              show differences
 *   blind=1                             hide response labels
 *   theme=dark|light                    default light
 *   fixture=<id>                        an id from fixtures/evaluations.ts or
 *                                       fixtures/edge-cases.ts; default is the
 *                                       first case in fixtures/evaluations.ts
 */

const slugs = ["pairwise-compare"] as const;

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

  const themeParam = single(query, "theme") ?? "light";

  if (
    layout === undefined ||
    pair === undefined ||
    (themeParam !== "light" && themeParam !== "dark")
  ) {
    notFound();
  }

  const dark = themeParam === "dark";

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
        width={parseWidth(single(query, "width"))}
      />
    </main>
  );
}
