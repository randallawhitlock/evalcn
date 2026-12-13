import Link from "next/link";

import { PairwiseCompareHeroDemo } from "@/components/demos/pairwise-compare-demo";
import { CopyButton } from "@/components/docs/copy-button";

import {
  frameClass,
  linkClass,
  sectionGridClass,
} from "./frame";

const installCommand =
  "pnpm dlx shadcn@4.24.0 add http://localhost:3000/r/pairwise-compare.json";

/** The install line at the foot of the live demo. */
function InstallRow() {
  return (
    <div className="space-y-3">
      <p className="text-sm font-semibold">Install Pairwise Compare</p>
      <pre className="rounded-md border bg-background px-3 py-2.5 font-mono text-[0.8125rem] leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">
        <code>{installCommand}</code>
      </pre>
      <div className="flex flex-wrap items-start gap-x-5 gap-y-3">
        <CopyButton text={installCommand} label="Copy command" />
        <p className="min-w-0 flex-1 basis-64 text-[0.8125rem] leading-relaxed text-muted-foreground">
          The registry runs locally until the first deployment: start it with{" "}
          <code>pnpm dev</code> in the evalcn repository. The command copies
          one source file into your project and adds <code>diff</code> to your
          dependencies.
        </p>
      </div>
    </div>
  );
}

/** What every component shares, said once beside the demo. */
const facts: ReadonlyArray<[string, string]> = [
  [
    "Keyboard first.",
    "Every control works without a mouse and shows where focus is.",
  ],
  [
    "No backend required.",
    "Plain props in, typed callbacks out. Your API stays yours.",
  ],
  [
    "Yours to edit.",
    "The shadcn CLI copies the source into your repo, under the MIT license.",
  ],
];

/**
 * Compare: the question the site opens with, set across the whole frame,
 * then the live Pairwise Compare demo with its install line.
 */
export function Hero() {
  return (
    <section
      aria-labelledby="hero-heading"
      className={`${frameClass} pt-12 pb-20 @3xl/page:pt-16 @3xl/page:pb-24`}
    >
      <h1
        id="hero-heading"
        className="display-face text-[clamp(2.75rem,6.4cqi,6.25rem)] leading-[0.95] [word-spacing:0.06em] text-balance"
      >
        Which answer is better?
      </h1>

      {/*
       * Three grid items in reading order: the lede, the demo, then the facts.
       * Narrow, they stack in that order, so the demo comes right after the
       * lede. Wide, the facts move up under the lede, beside the demo.
       */}
      <div
        className={`mt-8 @3xl/page:mt-12 ${sectionGridClass} @5xl/page:grid-rows-[auto_1fr]`}
      >
        <div className="@5xl/page:col-start-1 @5xl/page:row-start-1">
          <p className="text-xl leading-relaxed">
            Accessible React components for the people who judge model output.
            Compare, mark up and measure, with the source in your own repo.
          </p>
          <p className="mt-5 leading-relaxed text-muted-foreground">
            The comparison here is live. Pick an answer and submit it to see the
            decision your <code>onSubmit</code> handler would receive.
          </p>
          <p className="mt-6">
            <Link href="/docs/pairwise-compare" className={linkClass}>
              Read the Pairwise Compare docs
            </Link>
          </p>
        </div>

        <div className="@5xl/page:col-start-2 @5xl/page:row-span-2 @5xl/page:row-start-1">
          <PairwiseCompareHeroDemo footer={<InstallRow />} />
        </div>

        <ul className="space-y-4 border-t pt-6 text-[0.9375rem] leading-relaxed @5xl/page:col-start-1 @5xl/page:row-start-2 @5xl/page:self-start">
          {facts.map(([lead, text]) => (
            <li key={lead}>
              <strong className="font-semibold">{lead}</strong>{" "}
              <span className="text-muted-foreground">{text}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
