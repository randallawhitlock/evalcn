import Link from "next/link";

import { PairwiseCompareHeroDemo } from "@/components/demos/pairwise-compare-demo";
import { CopyButton } from "@/components/docs/copy-button";

import { frameClass, linkClass } from "./frame";

const installCommand =
  "pnpm dlx shadcn@4.24.0 add http://localhost:3000/r/pairwise-compare.json";

const facts: ReadonlyArray<[string, string]> = [
  [
    "Keyboard first.",
    "Every control works without a mouse and keeps focus visible.",
  ],
  [
    "No backend required.",
    "Plain props in, typed callbacks out. Your API stays yours.",
  ],
  [
    "Yours to edit.",
    "The shadcn CLI copies the source into your repo under MIT.",
  ],
];

export function Hero() {
  return (
    <section
      aria-labelledby="hero-heading"
      className={`${frameClass} pt-10 pb-14 @3xl/page:pt-14 @3xl/page:pb-18`}
    >
      <div className="grid gap-6 @5xl/page:grid-cols-[minmax(0,1fr)_27rem] @5xl/page:items-end @5xl/page:gap-10">
        <div className="max-w-[38rem]">
          <p className="inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 font-mono text-xs text-muted-foreground shadow-2xs">
            <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
            shadcn registry · MIT · React &amp; TypeScript
          </p>
          <h1
            id="hero-heading"
            className="display-face mt-4 text-[clamp(2rem,3.8cqi,3.125rem)] leading-[1.04] text-balance"
          >
            Which answer is better?
          </h1>
          <p className="mt-3 text-base leading-relaxed text-muted-foreground @3xl/page:text-[1.0625rem]">
            Accessible React components for comparing, annotating, and measuring
            model output, installed directly into your own repo.
          </p>
        </div>

        <div className="space-y-2.5 rounded-xl border bg-card p-3.5 shadow-2xs">
          <div className="flex items-center justify-between gap-3">
            <p className="font-mono text-xs font-semibold text-muted-foreground">
              Install Pairwise Compare
            </p>
            <Link
              href="/docs/pairwise-compare"
              className={`${linkClass} text-xs`}
            >
              Read docs
            </Link>
          </div>
          <pre className="rounded-md border bg-muted/60 px-3 py-2 font-mono text-xs leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">
            <code>{installCommand}</code>
          </pre>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CopyButton text={installCommand} label="Copy command" />
            <p className="text-xs text-muted-foreground">
              Run <code>pnpm dev</code> locally first · adds <code>diff</code>
            </p>
          </div>
        </div>
      </div>

      <div className="stage-grid mt-8 rounded-2xl border p-3 @3xl/page:p-6">
        <div className="mx-auto max-w-[54rem]">
          <PairwiseCompareHeroDemo />
        </div>
      </div>

      <ul className="mt-8 grid gap-6 border-t pt-6 text-sm leading-relaxed @3xl/page:grid-cols-3 @3xl/page:gap-8">
        {facts.map(([lead, text]) => (
          <li key={lead}>
            <strong className="font-semibold text-foreground">{lead}</strong>{" "}
            <span className="text-muted-foreground">{text}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
