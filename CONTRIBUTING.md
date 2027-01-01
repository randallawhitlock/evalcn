# Contributing

Thanks for helping. Read [AGENTS.md](AGENTS.md) before you change code. It holds the project's engineering rules, and they apply to people and coding agents alike.

## Before you start

- **New components need the owner's agreement first.** Open an issue and describe what you'd like to add before you build it. The [roadmap](docs/superpowers/plans/2026-12-23-roadmap-to-v1.md) lists the ideas so far.
- **One work package per branch and pull request.** A work package is one piece of work that can be reviewed on its own, such as a fix or a component. Change only the files it needs.
- To report a security problem, follow [SECURITY.md](SECURITY.md) instead of opening an issue.

## Set up

You need Node 22 and pnpm. The pnpm version is pinned in `package.json`.

```bash
pnpm install
pnpm dev
```

The site is then at `http://localhost:3000`.

## Scripts

| Script | What it does |
| --- | --- |
| `pnpm dev` | Start the docs site with the dev server. |
| `pnpm build` | Build the registry into `public/r`, then the Next.js site. |
| `pnpm start` | Serve the production build. |
| `pnpm check` | Run `typecheck`, `lint`, `test` and `registry:build`, in that order. |
| `pnpm typecheck` | Typecheck the project, then the installable files on their own, without Next.js's types and with stricter settings. Then do that again at ES2020, apart from Span Annotator. |
| `pnpm lint` | Lint the whole repository with ESLint. Any warning fails. |
| `pnpm test` | Run the Vitest unit tests. One of them asks for `\| undefined` in the type of every optional property you can pass in. |
| `pnpm e2e` | Run the Playwright browser tests, one spec per component. |
| `pnpm registry:build` | Generate the registry JSON in `public/r` with the shadcn CLI. |
| `pnpm smoke` | Install every component into a new Next.js app, then typecheck the app, lint the components and build it. |

Before you open a pull request, run `pnpm check` and the browser tests for what you changed, such as `pnpm e2e pairwise-compare`. If you changed what gets installed, run `pnpm smoke` too.

- `pnpm e2e` uses Chromium only. Install it once with `pnpm exec playwright install chromium`. CI also runs Firefox and WebKit, which you can do with `PLAYWRIGHT_ALL_BROWSERS=1` once they're installed.
- `pnpm smoke` uses port 3000 and builds the site, so stop the dev server first. The settings it takes are listed at the top of [scripts/smoke-install.sh](scripts/smoke-install.sh).

## Try your change in another project

The install commands in the README fetch the code from the docs site, or from GitHub for a pinned release. To install your local copy instead, build the registry and start the site:

```bash
pnpm registry:build
pnpm dev
```

Then, in a project that has a shadcn `components.json`:

```bash
pnpm dlx shadcn@4.24.0 add http://localhost:3000/r/pairwise-compare.json
```

After each change, run `pnpm registry:build` and the `add` command again, and answer yes when the CLI asks to overwrite. Don't edit or commit the files in `public/r`, because they're generated.

## Where things are

| Path | What's there |
| --- | --- |
| `registry/evalcn/ui/` | The components people install. |
| `registry.json` | The list of components, with the files and packages each one needs. |
| `app/docs/content.tsx` | The text of the docs, one record per component. `app/docs/[slug]/page.tsx` renders it. |
| `app/examples/` | Pages for the browser tests. They ask search engines not to index them. |
| `components/demos/` | The live examples on the docs pages. |
| `components/docs/` | The building blocks of the site. |
| `fixtures/` | Synthetic data for the demos and tests. Keep it labeled as synthetic. |
| `tests/unit/`, `tests/e2e/` | The unit tests and the browser tests. |
| `scripts/smoke/` | One small example per component, which `pnpm smoke` builds. |

Only the files in `registry/evalcn/ui/` get installed, so they must never import from the site, the demos or the fixtures.

## The site

- `/` is the landing page. It has three parts, compare, mark up and measure, with live examples on synthetic data, and then lists every component.
- `/docs/<name>`, such as `/docs/pairwise-compare`, is the page for one component. It has a live example, installation, usage, props, keyboard interaction, accessibility notes and known limitations.

The site follows the operating system's light or dark setting. A `dark` or `light` class on `<html>` overrides it. The fonts are Archivo for titles, Atkinson Hyperlegible Next for text and Atkinson Hyperlegible Mono for code, loaded with `next/font`. The colors are shadcn tokens in `app/globals.css`.

The components carry no branding of their own. They use whatever theme the app they're installed in defines.
