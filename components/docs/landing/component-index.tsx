import Link from "next/link";

import { componentGroups } from "@/components/docs/component-nav";

import { frameClass, linkClass } from "./frame";

/** One line per component. A unit test checks that every component has one. */
const blurbs: Readonly<Record<string, string>> = {
  "pairwise-compare": "Pick the better of two responses.",
  "rubric-scorer": "Score a response against weighted criteria.",
  "span-annotator": "Tag ranges of text with the mouse or the keyboard.",
  "review-queue": "Work through a batch, with skip, flag and undo.",
  "human-review-workbench": "Pairs and rubrics in one queue, with one save.",
  "eval-matrix": "Every model against every test case, in one table.",
  "model-leaderboard": "Your ranks, with intervals and sample counts.",
  "score-delta": "One metric against its baseline, with the verdict in words.",
};

/** Index: every component, linked to its docs, in the sidebar's order. */
export function ComponentIndex() {
  const items = componentGroups.flatMap((group) => group.items);

  return (
    <section
      aria-labelledby="index-heading"
      className={`${frameClass} grid gap-10 py-16 @3xl/page:py-20 @5xl/page:grid-cols-[21rem_minmax(0,1fr)] @5xl/page:gap-14`}
    >
      <div>
        <h2
          id="index-heading"
          className="display-face text-[2.25rem] leading-none text-balance @3xl/page:text-[2.75rem]"
        >
          Install only what you need.
        </h2>
        <p className="mt-5 leading-relaxed text-muted-foreground">
          Each one installs on its own with the shadcn CLI. Use one, or put them
          together into a full review tool. Every component is in preview, so
          its API may still change.
        </p>
      </div>

      <ul className="grid content-start gap-x-10 @3xl/page:grid-cols-2">
        {items.map((item) => (
          <li key={item.slug} className="border-b py-4">
            <Link
              href={`/docs/${item.slug}`}
              className={`${linkClass} text-lg`}
            >
              {item.title}
            </Link>
            <p className="mt-0.5 text-[0.9375rem] text-muted-foreground">
              {blurbs[item.slug]}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
