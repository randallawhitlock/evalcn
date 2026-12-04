import Link from "next/link";
import type { ReactNode } from "react";

export const repositoryUrl = "https://github.com/randallawhitlock/evalcn";

const navLinkClass = [
  "inline-flex min-h-11 items-center rounded-md px-3 text-[0.9375rem]",
  "text-muted-foreground underline-offset-[0.4em] hover:text-foreground hover:underline",
  "aria-[current=page]:text-foreground aria-[current=page]:underline",
  "aria-[current=page]:decoration-2",
].join(" ");

/**
 * Site chrome shared by the landing page and the docs: skip link, header,
 * main landmark and footer. Kept out of the root layout so that bare example
 * pages render only the component they demonstrate.
 */
export function SiteShell({
  current,
  children,
}: {
  current: "home" | "docs";
  children: ReactNode;
}) {
  return (
    <div className="@container/page relative flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2.5 focus:font-semibold focus:text-primary-foreground"
      >
        Skip to content
      </a>

      <header className="border-b">
        <div className="mx-auto flex max-w-[76rem] items-center justify-between gap-4 px-4 py-2 @3xl/page:px-8">
          <Link
            href="/"
            aria-current={current === "home" ? "page" : undefined}
            className="-ml-1 inline-flex min-h-11 items-center rounded-md px-1 text-xl font-bold tracking-[-0.01em]"
          >
            evalcn
          </Link>

          <nav aria-label="Site">
            <ul className="-mr-3 flex items-center">
              <li>
                <Link
                  href="/docs/pairwise-compare"
                  aria-current={current === "docs" ? "page" : undefined}
                  className={navLinkClass}
                >
                  Docs
                </Link>
              </li>
              <li>
                <a href={repositoryUrl} className={navLinkClass}>
                  Source
                </a>
              </li>
            </ul>
          </nav>
        </div>
      </header>

      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        {children}
      </main>

      <footer className="border-t">
        <div className="mx-auto max-w-[76rem] space-y-1 px-4 py-8 text-sm text-muted-foreground @3xl/page:px-8">
          <p>
            evalcn is open source under the{" "}
            <a
              href={`${repositoryUrl}/blob/main/LICENSE`}
              className="text-foreground underline underline-offset-[0.2em] hover:decoration-2"
            >
              MIT license
            </a>
            . Read the{" "}
            <a
              href={repositoryUrl}
              className="text-foreground underline underline-offset-[0.2em] hover:decoration-2"
            >
              source on GitHub
            </a>
            .
          </p>
          <p>
            Every evaluation example on this site is synthetic: written for
            demonstration, not real model output or benchmark results.
          </p>
        </div>
      </footer>
    </div>
  );
}
