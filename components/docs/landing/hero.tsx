import Link from "next/link";

import { PairwiseCompareHeroDemo } from "@/components/demos/pairwise-compare-demo";
import { InstallCommand } from "@/components/docs/install-command";

import { frameClass, linkClass } from "./frame";

const installCommand =
  "pnpm dlx shadcn@4.24.0 add http://localhost:3000/r/pairwise-compare.json";

/**
 * Compare: the question the site opens with, the install command, and the
 * live Pairwise Compare demo on a stage split into the A and B colors.
 */
export function Hero() {
  return (
    <section
      aria-labelledby="hero-heading"
      className={`${frameClass} pt-8 pb-16 @3xl/page:pt-14 @3xl/page:pb-20`}
    >
      <div className="grid gap-8 @5xl/page:grid-cols-[minmax(0,1fr)_24rem] @5xl/page:items-end @5xl/page:gap-12">
        <h1
          id="hero-heading"
          className="display-face text-[2.75rem] leading-[0.95] text-balance @xl/page:text-[4rem] @5xl/page:text-[4.75rem] @7xl/page:text-[5.75rem]"
        >
          Which answer is better?
        </h1>

        <div className="space-y-4">
          <p className="text-lg leading-relaxed text-muted-foreground">
            Accessible React components for the people who judge model output.
            Compare, mark up and measure, with the source in your own repo.
          </p>
          <InstallCommand command={installCommand} />
          <p className="text-sm leading-relaxed text-muted-foreground">
            The registry runs locally until the first deployment: start it with{" "}
            <code>pnpm dev</code> in the evalcn repository. The command copies
            one source file into your project and adds <code>diff</code> to your
            dependencies.
          </p>
          <p>
            <Link href="/docs/pairwise-compare" className={linkClass}>
              Read the Pairwise Compare docs
            </Link>
          </p>
        </div>
      </div>

      <div className="relative mt-10 overflow-hidden rounded-3xl border @3xl/page:mt-12">
        {/* The split backdrop and the giant letters are decoration. */}
        <div aria-hidden="true" className="absolute inset-0 grid grid-cols-2">
          <div className="bg-[var(--duel-a-soft)]" />
          <div className="bg-[var(--duel-b-soft)]" />
        </div>
        <span
          aria-hidden="true"
          className="display-face absolute top-6 left-8 hidden text-[13rem] leading-none text-[var(--duel-a)] select-none @6xl/page:block"
        >
          A
        </span>
        <span
          aria-hidden="true"
          className="display-face absolute right-8 bottom-6 hidden text-[13rem] leading-none text-[var(--duel-b)] select-none @6xl/page:block"
        >
          B
        </span>

        <div className="relative mx-auto max-w-[50rem] px-3 py-5 @3xl/page:px-6 @3xl/page:py-10">
          <PairwiseCompareHeroDemo />
        </div>
      </div>
    </section>
  );
}
