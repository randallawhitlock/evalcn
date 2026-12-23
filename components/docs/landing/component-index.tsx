import Link from "next/link";

import { componentGroups } from "@/components/docs/component-nav";

import {
  frameClass,
  sectionEyebrowClass,
  sectionLedeClass,
  sectionTitleClass,
  sectionWrapClass,
} from "./frame";

const blurbs: Readonly<Record<string, string>> = {
  "pairwise-compare": "Pick the better of two responses.",
  "rubric-scorer": "Score a response against weighted criteria.",
  "span-annotator": "Tag ranges of text with the mouse or the keyboard.",
  "review-queue": "Work through a batch, with skip, flag and undo.",
  "human-review-workbench": "Pairs and rubrics in one queue, with one save.",
  "eval-matrix": "Every model against every test case, in one table.",
  "model-leaderboard": "Your ranks, with intervals and sample counts.",
  "score-delta": "One metric against its baseline, with the verdict in words.",
  "expected-actual": "Two JSON values, field by field, in words.",
  "eval-run-summary": "A run's counts and metrics against a baseline.",
  "confidence-rating": "How sure the reviewer is, with a reason when it matters.",
  "rubric-builder": "Write the rubric, and see what a revision does to saved scores.",
};

export function ComponentIndex() {
  return (
    <section aria-labelledby="index-heading" className={frameClass}>
      <div className={sectionWrapClass}>
        <div className="max-w-[42rem]">
          <p className={sectionEyebrowClass}>03 / Registry</p>
          <h2 id="index-heading" className={sectionTitleClass}>
            Install only what you need.
          </h2>
          <p className={sectionLedeClass}>
            Each component installs on its own with the shadcn CLI. Use one, or
            compose them into a full review workflow.
          </p>
        </div>

        <div className="mt-10 grid gap-8 @3xl/page:grid-cols-2 @6xl/page:grid-cols-4">
          {componentGroups.map((group) => (
            <div key={group.title} className="space-y-3">
              <h3 className="font-mono text-xs font-semibold tracking-[0.08em] uppercase text-muted-foreground">
                {group.title}
              </h3>
              <ul className="space-y-3">
                {group.items.map((item) => (
                  <li
                    key={item.slug}
                    className="group rounded-xl border bg-card p-4 shadow-2xs transition-colors hover:border-primary/50"
                  >
                    <Link
                      href={`/docs/${item.slug}`}
                      className="font-semibold text-foreground underline-offset-[0.2em] group-hover:text-primary group-hover:underline"
                    >
                      {item.title}
                    </Link>
                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                      {blurbs[item.slug]}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
