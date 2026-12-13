# Site redesign: landing page and docs chrome

Date: 2026-12-12. Status: the owner approved the combined landing mockup and the
docs mockup in chat on 2026-12-12 ("no, please continue and go ahead").

## Update, 2026-12-13

After the build merged, the owner rejected the landing page as built: the
spacing, content that did not fit the screen, blocky full-width bands, and no
path for the eye. The landing page was reworked, and these parts of this spec
no longer hold:

- The display face is Archivo at its normal width, not width 125, which read
  as squashed at headline sizes.
- No split A/B stage and no giant decorative A and B: the live demo sits in one
  frame with its synthetic-data note, reset button and install command inside.
- No full-width bands. Every section sits on the page background and shares
  one grid: title and text in a narrow column, figures in a wide one.
- Every figure shares one frame with a header strip naming it and saying the
  data is synthetic. The rubric result is a footer strip on its figure.
- The Measure figures use one blue scale instead of amber and blue, and the
  duel and band colors are gone.

## Goal

Make the evalcn site look like something a developer or an LLM trainer wants
to use the moment they land on it. The site tells one story in three parts,
compare, mark up and measure, and every part leads to a component they can
install.

## Scope

Site code only: `app/layout.tsx`, `app/globals.css`, `app/page.tsx`,
`app/docs/[slug]/page.tsx`, `components/docs/*` and new files under
`components/docs/`. Tests under `tests/unit/`.

Out of scope: every file in `registry/`, the `/examples/*` pages, the docs
prose in `app/docs/content.tsx` (beyond data the new navigation needs), a docs
index route, search, a theme toggle, scroll tracking for "On this page", and
deployment.

## Constraints

- Registry components stay theme-neutral and are not edited. They pick up the
  new site tokens on the docs pages, which shows that theming works.
- No new runtime dependencies. Fonts come from `next/font/google`.
- WCAG 2.2 AA in light and dark. Layout responds to container width only.
- Nothing on the page looks clickable unless it is. Static figures contain no
  buttons, radios or inputs.
- Every evaluation example is labelled synthetic, as now. No figure presents a
  score as a real result.
- The install command shown is the one that works today: the local registry
  URL, with the note that explains it. No `@evalcn/...` namespace until the
  registry is deployed.
- No motion is added, so there is nothing for reduced motion to turn off.

## Type

- Display: Archivo, variable, width 125 ("expanded"), weight 800, tracking
  -0.03em. Loaded with `next/font/google` using the `wdth` axis, exposed as
  `--font-display`. Used for the wordmark, page titles, landing section titles
  and docs section titles, plus a few large figures on the landing page: the
  decorative A and B, the rubric's overall score and the leaderboard ranks.
- Body: Atkinson Hyperlegible Next (unchanged).
- Code: Atkinson Hyperlegible Mono (unchanged).

## Color

Site tokens in `app/globals.css`, light then dark. The values were checked in
the mockups with axe color-contrast in light and dark at 1440px and 390px: no
failures.

| Token | Light | Dark |
| --- | --- | --- |
| background | #ffffff | #10131c |
| foreground | #141826 | #eceef4 |
| muted (second surface) | #f3f5f9 | #161a26 |
| muted-foreground | #4c5470 | #aab1c4 |
| card | #ffffff | #1b2030 |
| border | #dde1ea | #2f3546 |
| primary | #2447d8 | #8ea4ff |
| primary-foreground | #ffffff | #0c1330 |
| accent (diff highlight) | #fff0a8 | #5a4a0e |

`input` and `ring` keep at least 3:1 against background; the implementation
records the measured ratios in the palette comment, as the file does now.

Site-only tokens, used by the landing page and nowhere in `registry/`:

- Duel: A `#2447d8` on `#e8edff` (dark `#8ea4ff` on `#1f2a55`); B `#0b6e52`
  on `#e1f4ec` (dark `#5fd3ab` on `#123d31`).
- Highlighter tags: accurate `#b9f0d8`, unsupported `#ffd2e6`, vague `#ffe9a3`
  (dark `#1f5a45`, `#6a2447`, `#5f4c12`), each with a note rule color.
- Band, the same in both themes: `#0f1834` background (`#0c1330` in dark
  mode), `#16214a` panel, `#edf0fa` text, `#aab4d6` secondary text, `#2b3a72`
  rules, amber `#f2b84b` for the interval point.
- Heat scale for the static matrix: `#233a8a`, `#2f5bb5`, `#3768b0`,
  `#c9a24a`, `#f2b84b`, with text `#1a1300` on the two light steps.

## Wordmark

Two joined tiles, "A" on cobalt and "B" on green, then "evalcn" in the display
face. The tiles are decorative (`aria-hidden`); the link's name stays
"evalcn".

## Landing page

Top to bottom:

1. **Compare.** The title "Which answer is better?", a lede ("Accessible React
   components for the people who judge model output. Compare, mark up and
   measure, with the source in your own repo."), the install command with its
   local registry note, and a link to the Pairwise Compare docs. Below it, the
   live `PairwiseCompareHeroDemo`, unchanged, on a stage split into the A and
   B tints, with a giant decorative "A" and "B" behind it (`aria-hidden`). The
   title now comes before the demo in reading order, at every width, because
   the title is the hook. Today the demo comes first.
2. **Mark up.** On the muted surface: the title "Mark up what your model
   wrote.", one paragraph, links to Span Annotator and Rubric Scorer, and a
   static figure: a response with three highlighted passages, numbered notes
   in the margin (accurate, unsupported, vague) and a rubric summary with a
   provisional aggregate. Highlights are `<mark>` with visually hidden text
   naming the tag and note number. The figure is a `<figure>` with a caption
   that says it is a synthetic example.
3. **Measure.** A band that is dark in both themes: the title "Show every
   score, and how sure it is.", one paragraph, links to Model Leaderboard and
   Eval Matrix, and two static figures in native tables. The leaderboard shows
   competition ranks (1, 2, 2, 4), an interval drawn per row with the values in
   visually hidden text, "No interval given" for a missing one, and sample
   counts with the different one called out in text. The matrix shows "No
   result" as text and thresholds as text in the cell ("Below target", "Too
   slow"). Both panels say "Synthetic data".
4. **Index.** The title "Install only what you need.", one line saying every
   component is in preview, and a two-column list of all seven docs pages with
   a one-line summary each. This replaces the Roadmap section.

Landing section titles are `h2`, figure titles are not headings. Each section
is a `<section>` labelled by its title.

## Docs pages

- Header: wordmark, then site nav: "Docs" and "GitHub" (renamed from
  "Source"). On docs pages "Docs" carries `aria-current="true"`, because the
  sidebar marks the page itself with `aria-current="page"`.
- The skip link on docs pages goes to the page header, past the sidebar.
- A component sidebar, shown beside the content from the `@5xl/page`
  container width. Three groups, each a labelled list: Judge (Pairwise
  Compare, Rubric Scorer, Span Annotator), Review at volume (Review Queue,
  Human Review Workbench), Measure (Eval Matrix, Model Leaderboard). The
  current page has `aria-current="page"`, bold text, a left rule and a tint,
  so it doesn't rely on color. Below that width, the sidebar becomes a
  `<details>` disclosure, "All components", before the page title.
- The group lists live in one module, by slug. Titles come from the docs
  content. A test fails if a documented slug is missing from the groups or
  appears twice.
- Page header: the title in the display face, the summary, and the status
  line, restyled.
- "On this page" moves to a right-hand column from `@7xl/page` and stays an
  inline list above the content below that. No current-section tracking.
- Section titles use the display face at a smaller size.
- The main example sits on a muted stage with rounded corners, so the live
  component reads as separate from the documentation around it.
- No install command in the page header: until the registry is deployed the
  command needs the note that sits beside it in Installation.

## Testing

- Unit (`tests/unit/home-page.test.tsx`): the landing page renders with no
  jest-axe violations, has one `h1`, links to every documented slug, and
  labels each figure as synthetic.
- Unit (`tests/unit/docs-page.test.tsx`, extended): every documented slug
  appears exactly once in the sidebar, the current page has
  `aria-current="page"`, and the existing key-warning check still passes.
- Browser, scripted and reported in the PR: axe (all rules) on `/` and every
  `/docs/*` page in light and dark, at 1440px and 390px, and screenshots.
- `pnpm check`, `pnpm build`, and the existing Playwright specs that open docs
  pages (Rubric Scorer, Human Review Workbench) in Chromium.

## Risks

- `next/font` may not expose Archivo's `wdth` axis. Fallback: load Archivo
  without the axis and use `font-stretch` only where the browser has the
  wide face; if that fails, ship weight 800 at normal width and say so in the
  PR.
- New tokens change how every component looks on the docs pages. Check each
  docs page in both themes before calling it done.
