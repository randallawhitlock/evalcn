# Site Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restyle the evalcn site (landing page and docs chrome) to the approved combined design, without touching registry components.

**Architecture:** New site tokens and a display face in `app/globals.css` and `app/layout.tsx`; a shared wordmark in the site shell; a docs sidebar driven by one slug-grouping module; a landing page assembled from small section components under `components/docs/landing/`. Static figures are plain semantic HTML.

**Tech Stack:** Next.js 15 App Router, React 19, Tailwind CSS v4 container queries, next/font/google, Vitest + Testing Library + jest-axe, Playwright + @axe-core/playwright.

**Spec:** `docs/superpowers/specs/2026-12-12-site-redesign-design.md`

## Global Constraints

- Do not edit anything under `registry/`, `public/r/`, `app/examples/` or `components/demos/`.
- No new dependencies in `package.json`.
- Container queries (`@container/page`, `@5xl/page`, `@7xl/page`), never viewport media queries.
- Every token pair used for text meets 4.5:1 (3:1 for large text and for control boundaries and focus rings), light and dark.
- Static figures contain no interactive controls and are labelled synthetic.
- The install command on the landing page stays `pnpm dlx shadcn@4.24.0 add http://localhost:3000/r/pairwise-compare.json` with its local-registry note.
- Exact colors, copy and group names are in the spec; use them verbatim.

## Review Focus

- A docs slug added later without a sidebar entry: the sidebar test must fail, not the page silently omit it.
- Dark band on a light page: text inside the band must use band tokens, not `foreground`, or it vanishes in light mode.
- Long words and long install commands at 320px: nothing may scroll the page sideways.
- Keyboard: the `<details>` disclosure, sidebar links and skip link keep a visible focus ring on both the light page and the dark band.
- Screen readers: highlighted passages in the Mark up figure announce their tag; interval whiskers announce their values.

---

### Task 1: Tokens, display face and wordmark

**Files:**
- Modify: `app/layout.tsx`, `app/globals.css`, `components/docs/site-shell.tsx`

- [ ] **Step 1:** Load Archivo in `app/layout.tsx` with `Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-archivo", display: "swap" })` and add its variable class to `<html>`. Update `themeColor` to `#ffffff` light and `#10131c` dark.
- [ ] **Step 2:** In `app/globals.css`, replace the palette in `:root`, `.dark` and the `prefers-color-scheme` block with the spec's table; measure and record `input` and `ring` ratios in the comment. Add `--font-display: var(--font-archivo)` to `@theme inline`, the site-only tokens from the spec, and `@utility display-face { font-family: var(--font-display); font-stretch: 125%; font-weight: 800; letter-spacing: -0.03em; }`.
- [ ] **Step 3:** In `site-shell.tsx`, render the A/B tiles (`aria-hidden`) before "evalcn" in `display-face`, rename "Source" to "GitHub", and keep the skip link, `aria-current` and footer text.
- [ ] **Step 4:** Run `pnpm typecheck && pnpm lint && pnpm build`. Expected: all pass; build output lists `/` and the seven `/docs/*` pages.
- [ ] **Step 5:** Commit `feat(site): new palette, display face and wordmark`.

### Task 2: Docs sidebar and page chrome

**Files:**
- Create: `components/docs/component-nav.tsx`
- Modify: `app/docs/[slug]/page.tsx`
- Test: `tests/unit/docs-page.test.tsx`

**Interfaces:**
- Produces: `export const componentGroups: ReadonlyArray<{ title: string; slugs: readonly string[] }>` and `export function ComponentNav({ current }: { current: string })` rendering one `<nav aria-label="Components">` with a labelled `<ul>` per group, and `export function ComponentNavDisclosure({ current }: { current: string })` wrapping the same lists in `<details><summary>All components</summary>`.

- [ ] **Step 1: Write the failing tests** in `docs-page.test.tsx`:

```tsx
it("groups every documented slug exactly once", () => {
  const listed = componentGroups.flatMap((group) => group.slugs);
  expect([...listed].sort()).toEqual([...componentSlugs].sort());
});

it.each(componentSlugs)("marks %s as the current page in the sidebar", async (slug) => {
  render(await ComponentPage({ params: Promise.resolve({ slug }) }));
  const nav = screen.getAllByRole("navigation", { name: "Components" })[0];
  const current = within(nav).getByRole("link", { current: "page" });
  expect(current).toHaveAttribute("href", `/docs/${slug}`);
});
```

- [ ] **Step 2:** Run `pnpm vitest run tests/unit/docs-page.test.tsx`. Expected: FAIL, `componentGroups` not exported.
- [ ] **Step 3:** Implement `component-nav.tsx` with the spec's three groups; titles from `getComponentDoc(slug).title`. Current link: `aria-current="page"`, bold, 3px left rule in `primary`, `bg-primary/10`-style tint.
- [ ] **Step 4:** In `page.tsx`: grid `@5xl/page:grid-cols-[14rem_minmax(0,1fr)]`, adding `@7xl/page:grid-cols-[14rem_minmax(0,1fr)_11rem]` with "On this page" in the right column; below `@5xl/page`, `ComponentNavDisclosure` before the `h1` and "On this page" as the inline list. Title `display-face` at 2.5rem, 3.75rem from `@3xl/page`; section `h2` `display-face` at 2rem. Wrap `doc.example` in `rounded-2xl bg-muted p-3 @3xl/docs:p-6`.
- [ ] **Step 5:** Run the test file. Expected: PASS, including the existing key-warning test.
- [ ] **Step 6:** Commit `feat(docs): component sidebar and restyled page chrome`.

### Task 3: Landing page

**Files:**
- Create: `components/docs/landing/hero.tsx`, `markup-figure.tsx`, `measure-band.tsx`, `component-index.tsx`
- Modify: `app/page.tsx`
- Test: `tests/unit/home-page.test.tsx`

**Interfaces:**
- Consumes: `componentGroups`, `getComponentDoc` (Task 2), `InstallCommand`, `PairwiseCompareHeroDemo`.
- Produces: `Hero`, `MarkupSection`, `MeasureBand`, `ComponentIndex`, each a server component with no props.

- [ ] **Step 1: Write the failing test** `tests/unit/home-page.test.tsx`:

```tsx
it("has one h1 and no axe violations", async () => {
  const { container } = render(<HomePage />);
  expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  expect(await axe(container)).toHaveNoViolations();
});

it("links to every docs page from the index", () => {
  render(<HomePage />);
  const index = screen.getByRole("region", { name: "Install only what you need." });
  for (const slug of componentSlugs) {
    expect(within(index).getByRole("link", { name: getComponentDoc(slug)!.title })).toHaveAttribute("href", `/docs/${slug}`);
  }
});

it("labels every static figure as synthetic", () => {
  render(<HomePage />);
  for (const figure of screen.getAllByRole("figure")) {
    expect(figure).toHaveTextContent(/synthetic/i);
  }
});

it("names each highlight's tag for screen readers", () => {
  render(<HomePage />);
  const marks = document.querySelectorAll("figure mark");
  expect(marks.length).toBe(3);
  for (const mark of marks) expect(mark).toHaveTextContent(/\((accurate|unsupported|vague), note \d\)/i);
});
```

- [ ] **Step 2:** Run it. Expected: FAIL (old heading, no figures).
- [ ] **Step 3:** Build the four sections from the spec and `d-combined.html` mockup. The band root carries the band tokens directly (not `.dark`). Interval rows: whisker and dot `aria-hidden`, plus `sr-only` "Win rate 0.69, 95% interval 0.58 to 0.80". Matrix: native `<table>` with `<caption>`, threshold text in the cell.
- [ ] **Step 4:** Run the test. Expected: PASS.
- [ ] **Step 5:** Commit `feat(site): landing page in three parts`.

### Task 4: Verify and open the PR

- [ ] **Step 1:** `pnpm check` and `pnpm build`. Expected: pass.
- [ ] **Step 2:** `pnpm exec playwright test tests/e2e/rubric-scorer.spec.ts tests/e2e/human-review-workbench.spec.ts --project=chromium --trace off`. Expected: pass.
- [ ] **Step 3:** Scripted axe (all rules) on `/` and every `/docs/*` page, light and dark, 1440px and 390px, against `pnpm start`. Expected: 0 violations. Check no horizontal scroll at 320px. Take screenshots.
- [ ] **Step 4:** Fresh reviewer on the whole branch; fix what it finds.
- [ ] **Step 5:** Push and open the PR with screenshots and check results; subscribe to it.
