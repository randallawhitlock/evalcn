import Link from "next/link";
import type { ReactNode } from "react";

export const repositoryUrl = "https://github.com/randallawhitlock/evalcn";

const navLinkClass = [
  "inline-flex min-h-11 items-center rounded-md px-3 text-[0.9375rem]",
  "text-muted-foreground underline-offset-[0.4em] hover:text-foreground hover:underline",
  "aria-[current=true]:text-foreground aria-[current=true]:underline",
  "aria-[current=true]:decoration-2",
].join(" ");

/**
 * The evalcn wordmark: two joined tiles, A and B, then the name. The tiles
 * are decoration; the name is the text.
 */
function Wordmark() {
  return (
    <>
      <span aria-hidden="true" className="inline-flex font-mono text-[0.6875rem] font-bold">
        <span className="grid h-6 w-5 place-items-center rounded-l-[0.3rem] bg-primary text-primary-foreground">
          A
        </span>
        <span className="grid h-6 w-5 place-items-center rounded-r-[0.3rem] border border-l-0 border-border bg-card text-foreground">
          B
        </span>
      </span>
      <span className="display-face text-[1.1875rem] leading-none">evalcn</span>
    </>
  );
}

/**
 * Site chrome shared by the landing page and the docs: skip link, header,
 * main landmark and footer. Kept out of the root layout so that bare example
 * pages render only the component they demonstrate.
 *
 * `skipTo` is the id the skip link moves focus to. Docs pages point it past
 * their component sidebar, at the page header.
 */
export function SiteShell({
  current,
  skipTo = "main",
  children,
}: {
  current: "home" | "docs";
  skipTo?: string;
  children: ReactNode;
}) {
  // Docs pages carry a sidebar and an "On this page" column, so they get the
  // wider frame.
  const frame = current === "docs" ? "max-w-[90rem]" : "max-w-[76rem]";

  return (
    <div className="@container/page relative flex min-h-dvh flex-col">
      <a
        href={`#${skipTo}`}
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2.5 focus:font-semibold focus:text-primary-foreground"
      >
        Skip to content
      </a>

      {/* Sticky: globals.css keeps anchor targets and focus below it. */}
      <header
        data-site-header
        className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur-md"
      >
        <div
          className={`mx-auto flex ${frame} items-center justify-between gap-4 px-4 py-2 @3xl/page:px-8`}
        >
          <Link
            href="/"
            aria-current={current === "home" ? "page" : undefined}
            className="-ml-1 inline-flex min-h-11 items-center gap-2.5 rounded-md px-1"
          >
            <Wordmark />
          </Link>

          <nav aria-label="Site">
            <ul className="-mr-3 flex items-center">
              <li>
                <Link
                  href="/docs/pairwise-compare"
                  // "true", not "page": this link is the docs section, and the
                  // sidebar marks the page itself.
                  aria-current={current === "docs" ? "true" : undefined}
                  className={navLinkClass}
                >
                  Docs
                </Link>
              </li>
              <li>
                <a href={repositoryUrl} className={navLinkClass}>
                  GitHub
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
        <div
          className={`mx-auto ${frame} space-y-1 px-4 py-8 text-sm text-muted-foreground @3xl/page:px-8`}
        >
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
