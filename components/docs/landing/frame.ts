/** The landing page's content frame, matching the site header's width. */
export const frameClass = "mx-auto max-w-[78rem] px-4 @3xl/page:px-8";

export const linkClass =
  "font-semibold text-primary underline underline-offset-[0.2em] hover:decoration-2";

/** A component name inside running text, kept on one line. */
export const inlineLinkClass = `${linkClass} whitespace-nowrap`;

/**
 * Every landing section below the headline shares one grid: a narrow column
 * for the section's title and text, and a wide one for its demo or figures.
 * The narrow column stays in view while its figures scroll past.
 */
export const sectionGridClass =
  "grid gap-10 @5xl/page:grid-cols-[minmax(0,19rem)_minmax(0,1fr)] @5xl/page:gap-x-16";

export const sectionTextClass =
  "@5xl/page:sticky @5xl/page:top-10 @5xl/page:self-start";

/** Each section after the hero opens with a rule inside the frame. */
export const sectionRuleClass = "border-t pt-14 pb-20 @3xl/page:pt-16 @3xl/page:pb-24";

export const sectionTitleClass =
  "display-face text-[2.25rem] leading-[1.02] text-balance @3xl/page:text-[2.75rem]";

export const sectionLedeClass =
  "mt-5 text-[1.0625rem] leading-relaxed text-muted-foreground";

/** A static figure: one frame with a header strip naming it. */
export const figureClass = "min-w-0 overflow-hidden rounded-xl border bg-card";

export const figureHeadClass =
  "flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b px-4 py-3 text-sm @3xl/page:px-6";
