import Link from "next/link";

import { getComponentDoc } from "@/app/docs/content";

/**
 * The docs sidebar, grouped the way the landing page tells the story: judge
 * one response, review many, measure the results. Every documented slug
 * appears exactly once; a unit test fails when one is missing.
 */
export const componentGroups: ReadonlyArray<{
  title: string;
  slugs: readonly string[];
}> = [
  {
    title: "Judge",
    slugs: ["pairwise-compare", "rubric-scorer", "span-annotator"],
  },
  {
    title: "Review at volume",
    slugs: ["review-queue", "human-review-workbench"],
  },
  {
    title: "Measure",
    slugs: ["eval-matrix", "model-leaderboard"],
  },
];

const linkClass = [
  "-ml-3 flex min-h-11 items-center rounded-md border-l-[3px] border-transparent px-3 py-1.5 text-[0.9375rem]",
  "hover:bg-muted @5xl/page:min-h-9",
  "aria-[current=page]:border-primary aria-[current=page]:bg-primary/10 aria-[current=page]:font-bold",
].join(" ");

/**
 * The component list. `idPrefix` keeps the group label ids unique when the
 * sidebar and the narrow-width disclosure are both in the document.
 */
export function ComponentNav({
  current,
  idPrefix,
}: {
  current: string;
  idPrefix: string;
}) {
  return (
    <nav aria-label="Components" className="space-y-6">
      {componentGroups.map((group, index) => {
        const labelId = `${idPrefix}-group-${index}`;
        return (
          <div key={group.title}>
            <p
              id={labelId}
              className="mb-1 text-sm font-bold text-muted-foreground"
            >
              {group.title}
            </p>
            <ul aria-labelledby={labelId}>
              {group.slugs.map((slug) => (
                <li key={slug}>
                  <Link
                    href={`/docs/${slug}`}
                    aria-current={slug === current ? "page" : undefined}
                    className={linkClass}
                  >
                    {getComponentDoc(slug)?.title ?? slug}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

/** The same list, folded into a disclosure for containers too narrow for a sidebar. */
export function ComponentNavDisclosure({ current }: { current: string }) {
  return (
    <details className="rounded-lg border">
      <summary className="min-h-11 cursor-pointer px-4 py-2.5 font-semibold">
        All components
      </summary>
      <div className="border-t px-4 pt-3 pb-4">
        <ComponentNav current={current} idPrefix="menu" />
      </div>
    </details>
  );
}
