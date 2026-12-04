import Link from "next/link";

import {
  PairwiseCompareDemo,
} from "../components/demos/pairwise-compare-demo";

export default function HomePage() {
  return (
    <main className="mx-auto max-w-5xl px-5 py-12 sm:py-20">
      <header className="flex items-center justify-between gap-4">
        <Link
          href="/"
          className="text-xl font-bold tracking-tight"
        >
          evalcn
        </Link>

        <Link
          href="/docs/pairwise-compare"
          className="text-sm text-muted-foreground hover:text-foreground"
        >
          Documentation
        </Link>
      </header>

      <section className="space-y-6 py-16 sm:py-24">
        <p className="text-sm font-medium text-muted-foreground">
          Open-source evaluation components
        </p>

        <h1 className="max-w-3xl text-4xl font-bold tracking-tight sm:text-6xl">
          The missing UI layer for AI evaluation.
        </h1>

        <p className="max-w-2xl text-lg leading-relaxed text-muted-foreground">
          Accessible, composable React components for comparing,
          scoring, annotating and reviewing AI outputs.
          Bring your own models, data and evaluation framework.
        </p>

        <Link
          href="/docs/pairwise-compare"
          className="inline-flex min-h-11 items-center rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          Explore the first component
        </Link>

        <p className="text-xs text-muted-foreground">
          MIT licensed · TypeScript · Tailwind CSS · shadcn registry
        </p>
      </section>

      <section className="space-y-6">
        <div className="space-y-2">
          <h2 className="text-2xl font-semibold tracking-tight">
            Pairwise Compare
          </h2>

          <p className="text-muted-foreground">
            Compare two responses, inspect their differences
            and submit a human preference.
          </p>
        </div>

        <PairwiseCompareDemo />
      </section>

      <footer className="mt-16 border-t py-6 text-sm text-muted-foreground">
        evalcn — Your data. Your components.
        Your evaluation workflow.
      </footer>
    </main>
  );
}
