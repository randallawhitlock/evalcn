import Link from "next/link";

import { componentGroups } from "@/components/docs/component-nav";

import {
  frameClass,
  linkClass,
  sectionGridClass,
  sectionLedeClass,
  sectionRuleClass,
  sectionTextClass,
  sectionTitleClass,
} from "./frame";

/** One line per component. A unit test checks that every component has one. */
const blurbs: Readonly<Record<string, string>> = {
  "pairwise-compare": "Pick the better of two responses.",
  "rubric-scorer": "Score a response against weighted criteria.",
  "span-annotator": "Tag ranges of text with the mouse or the keyboard.",
  "review-queue": "Work through a batch, with skip, flag and undo.",
  "human-review-workbench": "Pairs and rubrics in one queue, with one save.",
  "eval-matrix": "Every model against every test case, in one table.",
  "model-leaderboard": "Your ranks, with intervals and sample counts.",
};

/** Index: every component, linked to its docs, in the sidebar's order. */
export function ComponentIndex() {
  const items = componentGroups.flatMap((group) => group.items);

  return (
    <section aria-labelledby="index-heading" className={frameClass}>
      <div className={`${sectionRuleClass} ${sectionGridClass}`}>
        <div className={sectionTextClass}>
          <h2 id="index-heading" className={sectionTitleClass}>
            Install only what you need.
          </h2>
          <p className={sectionLedeClass}>
            Each one installs on its own with the shadcn CLI. Use one, or put
            them together into a full review tool. Every component is in
            preview, so its API may still change.
          </p>
        </div>

        <ul className="grid content-start gap-x-10 @3xl/page:grid-cols-2">
          {items.map((item) => (
            <li key={item.slug} className="border-b py-4 first:pt-0 @3xl/page:[&:nth-child(2)]:pt-0">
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
      </div>
    </section>
  );
}
