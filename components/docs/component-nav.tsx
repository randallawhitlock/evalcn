import Link from "next/link";

/**
 * The docs sidebar, grouped the way the landing page tells the story: write
 * the rubric, judge one response, review many, measure the results. Titles are kept here rather
 * than read from the docs content, so the landing page can list components
 * without loading every docs demo. Unit tests fail when a documented slug is
 * missing or a title differs from its docs page.
 */
export const componentGroups: ReadonlyArray<{
  title: string;
  items: ReadonlyArray<{ slug: string; title: string }>;
}> = [
  {
    title: "Write the rubric",
    items: [{ slug: "rubric-builder", title: "Rubric Builder" }],
  },
  {
    title: "Judge",
    items: [
      { slug: "pairwise-compare", title: "Pairwise Compare" },
      { slug: "rubric-scorer", title: "Rubric Scorer" },
      { slug: "confidence-rating", title: "Confidence Rating" },
      { slug: "span-annotator", title: "Span Annotator" },
    ],
  },
  {
    title: "Review at volume",
    items: [
      { slug: "review-queue", title: "Review Queue" },
      { slug: "human-review-workbench", title: "Human Review Workbench" },
    ],
  },
  {
    title: "Measure",
    items: [
      { slug: "eval-matrix", title: "Eval Matrix" },
      { slug: "model-leaderboard", title: "Model Leaderboard" },
      { slug: "score-delta", title: "Score Delta" },
      { slug: "expected-actual", title: "Expected / Actual" },
      { slug: "eval-run-summary", title: "Eval Run Summary" },
    ],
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
              {group.items.map((item) => (
                <li key={item.slug}>
                  <Link
                    href={`/docs/${item.slug}`}
                    aria-current={item.slug === current ? "page" : undefined}
                    className={linkClass}
                  >
                    {item.title}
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
