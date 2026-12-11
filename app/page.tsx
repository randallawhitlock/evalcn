import Link from "next/link";

import { PairwiseCompareHeroDemo } from "@/components/demos/pairwise-compare-demo";
import { InstallCommand } from "@/components/docs/install-command";
import { SiteShell } from "@/components/docs/site-shell";

const installCommand =
  "pnpm dlx shadcn@4.24.0 add http://localhost:3000/r/pairwise-compare.json";

type RoadmapItem = { name: string; summary: string } & (
  | { status: "preview"; href: string }
  | { status: "planned" }
);

const roadmap: ReadonlyArray<{
  release: string;
  items: readonly RoadmapItem[];
}> = [
  {
    release: "Public launch",
    items: [
      {
        name: "Pairwise Compare",
        summary:
          "Choose the better of two responses, with neutral differences and a rationale.",
        status: "preview",
        href: "/docs/pairwise-compare",
      },
      {
        name: "Rubric Scorer",
        summary: "Score one response against weighted criteria.",
        status: "preview",
        href: "/docs/rubric-scorer",
      },
      {
        name: "Review Queue",
        summary:
          "Work through a batch of items, with flags kept apart from completion.",
        status: "preview",
        href: "/docs/review-queue",
      },
      {
        name: "Human Review Workbench",
        summary: "Pairs and rubrics in one queue, with one save button.",
        status: "preview",
        href: "/docs/human-review-workbench",
      },
    ],
  },
  {
    release: "Second wave",
    items: [
      {
        name: "Eval Matrix",
        summary: "Scores for every model and test case in one table.",
        status: "preview",
        href: "/docs/eval-matrix",
      },
      {
        name: "Model Leaderboard",
        summary: "Models listed by the ranks you give them, with intervals and sample counts.",
        status: "preview",
        href: "/docs/model-leaderboard",
      },
    ],
  },
  {
    release: "Third wave",
    items: [
      {
        name: "Span Annotator",
        summary: "Tag ranges of text inside a response, with the mouse or the keyboard.",
        status: "preview",
        href: "/docs/span-annotator",
      },
    ],
  },
];

const primaryLinkClass =
  "font-semibold text-primary underline underline-offset-[0.2em] hover:decoration-2";

export default function HomePage() {
  return (
    <SiteShell current="home">
      <div className="mx-auto max-w-[76rem] px-4 @3xl/page:px-8">
        <div className="grid gap-12 pt-6 pb-14 @3xl/page:pt-10 @3xl/page:pb-16 @5xl/page:grid-cols-[minmax(0,1fr)_20rem] @5xl/page:gap-14">
          {/* The live component comes first: usable before any copy. */}
          <section aria-label="Live demo" className="min-w-0">
            <PairwiseCompareHeroDemo />
          </section>

          <div className="max-w-[40rem] space-y-6 @5xl/page:pt-9">
            <h1 className="text-[2.5rem] leading-[1.02] font-bold tracking-[-0.02em] text-balance @xl/page:text-[3.25rem] @3xl/page:text-[4rem] @5xl/page:text-[3rem]">
              The missing UI layer for AI evaluation.
            </h1>
            <p className="text-lg leading-relaxed">
              Accessible React components for comparing, scoring, reviewing
              and annotating model output. You install the source with the
              shadcn CLI, so your models, data and backend stay yours.
            </p>

            <section aria-labelledby="install-heading" className="space-y-3 pt-2">
              <h2 id="install-heading" className="text-lg font-bold">
                Install Pairwise Compare
              </h2>
              <InstallCommand command={installCommand} />
              <p className="text-sm leading-relaxed text-muted-foreground">
                The registry runs locally until the first deployment: start
                it with <code>pnpm dev</code> in the evalcn repository. The
                command copies one source file into your project and adds{" "}
                <code>diff</code> to your dependencies.
              </p>
            </section>

            <p className="text-lg leading-relaxed">
              <Link href="/docs/pairwise-compare" className={primaryLinkClass}>
                Read the Pairwise Compare docs
              </Link>
            </p>
          </div>
        </div>

        <section
          aria-labelledby="roadmap-heading"
          className="space-y-6 border-t pt-12 pb-20 @3xl/page:pt-14"
        >
          <div className="max-w-[75ch] space-y-3">
            <h2
              id="roadmap-heading"
              className="text-[1.625rem] leading-tight font-bold tracking-[-0.01em]"
            >
              Roadmap
            </h2>
            <p className="leading-relaxed">
              Six components, released in three waves. Each one installs on
              its own and works without the others.
            </p>
          </div>

          <ol className="max-w-[60rem] border-b">
            {roadmap.map((wave) => (
              <li
                key={wave.release}
                className="grid gap-2 border-t py-5 @3xl/page:grid-cols-[11rem_minmax(0,1fr)] @3xl/page:gap-6"
              >
                <h3 className="text-[1.0625rem] font-bold">{wave.release}</h3>
                <ul className="space-y-4 @3xl/page:space-y-3">
                  {wave.items.map((item) => (
                    <li
                      key={item.name}
                      className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-6 gap-y-1 [grid-template-areas:'name_status'_'summary_summary'] @xl/page:grid-cols-[11rem_minmax(0,1fr)_5.5rem] @xl/page:[grid-template-areas:'name_summary_status']"
                    >
                      <p className="font-medium [grid-area:name]">
                        {item.status === "preview" ? (
                          <Link href={item.href} className={primaryLinkClass}>
                            {item.name}
                          </Link>
                        ) : (
                          item.name
                        )}
                      </p>
                      <p className="leading-relaxed text-muted-foreground [grid-area:summary]">
                        {item.summary}
                      </p>
                      <p className="pt-0.5 text-right text-sm [grid-area:status]">
                        {item.status === "preview" ? (
                          <span className="font-semibold">Preview</span>
                        ) : (
                          <span className="text-muted-foreground">Planned</span>
                        )}
                      </p>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </SiteShell>
  );
}
