# Roadmap to v1.0 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Only Phase 1 is broken into tasks. Each later work package gets its own plan in this folder before anyone starts it.

**Goal:** Get evalcn from "built" to "people can install it, trust it and rely on its API", and keep one ordered list of everything else.

**Architecture:** Five phases. Phase 1 makes the components installable from the public GitHub repository and cuts the first tagged release. Phase 2 moves to Next.js 16 and puts the site online. Phase 3 closes the quality gaps, Phase 4 freezes the API as v1.0, and Phase 5 is for adoption work that can run alongside Phase 3.

**Tech Stack:** React 19, strict TypeScript, Next.js 15.5 (16 after Phase 2), Tailwind v4, shadcn CLI 4.24.0, pnpm 10.28.0, Vitest, Playwright.

**Spec:** `AGENTS.md`. There's no separate design doc for Phase 1; the decisions are below.

## Where things stand (2026-12-23, main at 4fbea35)

All 12 registry items are built, documented and merged, from Pairwise Compare to Eval Run Summary. CI passes in Chromium, Firefox and WebKit. No pull requests or issues are open.

What's missing is everything around the components:

- **The docs send people to `localhost`.** Every install command points at `http://localhost:3000`, so a visitor has to clone the repo and run it first. There's no release tag and no hosted site.
- **They don't have to.** The shadcn CLI installs straight from a public GitHub repo with a root `registry.json`. I tried it: `shadcn add randallawhitlock/evalcn/<name>#<commit>` installed all 12 items, 22 files, into an empty project. The files match the repo except for one comment line the CLI is known to drop.
- **Next.js 15 is close to the end of its support.** Security releases stop on 31 January 2027, according to the [Next.js support policy](https://nextjs.org/support-policy).
- **A new Next.js app will lint our code and complain.** The current Next.js lint rules report 5 errors in 4 files that we install into people's projects.
- **No one has tested with a real screen reader.** Until someone does, the README can't claim WCAG conformance.

## Phases at a glance

| Phase | Outcome | Release | Needs from the owner |
| --- | --- | --- | --- |
| 1. Installable | Anyone can install any component with one command | v0.8.0 | Go-ahead to tag and publish; two GitHub settings |
| 2. Online and current | Next.js 16, a public docs site, the `@evalcn` namespace | v0.9.0 | A hosting account and address |
| 3. Trustworthy | Screen reader pass, React 18 answer, stricter types, known gaps closed | v0.10.0 | Someone to run the screen reader script |
| 4. Stable | API reviewed and frozen | v1.0.0 | Sign-off on the API review |
| 5. Adoption | Docs for coding agents, a real-data demo, new components | v1.x | Which backlog items to start |

Phases 1 to 4 run in order. Phase 5 can start any time after Phase 2.

Sizes used below: **S** is one task, **M** is two to four tasks, **L** needs its own design first.

## Global Constraints

- One work package per branch and pull request. Edit only the files the package owns.
- A subagent reviews every pull request adversarially, and its findings are fixed, before a merge is offered.
- Use pnpm only, with one lockfile. Never edit or commit `public/r/`.
- No new runtime dependencies in registry components. `diff` in Pairwise Compare stays the only one.
- A published file's target path never changes.
- Never skip, disable or quarantine a test to get green.
- Synthetic data stays labeled as synthetic. No accessibility conformance claim before the manual pass is logged.
- Backlog components aren't started without the owner's go-ahead.

## Review Focus

Things that could bite a person installing for the first time, and where each is pinned:

1. A component is added to `registry.json` but its docs page still shows an old or wrong command (Task 1, first test).
2. Someone already has their own `lib/utils.ts`, and our command overwrites it. Without `--overwrite` the CLI asks first (Task 1, `--overwrite` test).
3. The files on GitHub install differently from the ones our local smoke test covers (Task 2).
4. The person's project keeps its code under `src/` (Task 2, second run).
5. Someone pins a version and gets main instead (Task 4, install from the tag).

---

# Phase 1: Installable (v0.8.0)

Two work packages. WP-14 is Tasks 1 and 2. WP-15 is Task 3. Task 4 is the release, after both merge.

**Decisions:**

- The documented command is the GitHub one, without a version: `pnpm dlx shadcn@4.24.0 add randallawhitlock/evalcn/<name>`. It installs from main, which is what the docs describe. This replaces the earlier decision to keep the `localhost` command until the registry is hosted.
- Pinning is explained once per page: add `#v0.8.0` to the address.
- The first release is v0.8.0, because `registry.json` already says components arrived in 0.1.0 to 0.8.0.
- The Human Review Workbench keeps shipping copies of the files it needs. The shadcn docs say a pinned version doesn't carry over to dependencies, so splitting them would mix versions.

### Task 1: One source for install commands

**Files:**
- Create: `components/docs/install.ts`
- Modify: `app/docs/content.tsx` (12 commands, 12 notes, the workbench limitation near line 3015), `components/docs/landing/hero.tsx`, `tests/unit/home-page.test.tsx`
- Test: `tests/unit/install-commands.test.ts`

**Interfaces:**
- Produces: `REPOSITORY = "randallawhitlock/evalcn"`, `SHADCN_VERSION = "4.24.0"`, `RELEASE_TAG = "v0.8.0"`, `installCommand(name: string): string`

- [ ] **Step 1: Write the failing test**

```ts
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { componentDocs } from "@/app/docs/content";
import { installCommand, SHADCN_VERSION } from "@/components/docs/install";
import packageJson from "@/package.json";
import registry from "@/registry.json";

describe("install commands", () => {
  it("documents every registry item with its own command", () => {
    const documented = Object.fromEntries(
      Object.entries(componentDocs).map(([slug, doc]) => [slug, doc.install.command])
    );
    const expected = Object.fromEntries(
      registry.items.map(({ name }) => [name, installCommand(name)])
    );
    expect(documented).toEqual(expected);
  });

  it("installs from GitHub and never overwrites without asking", () => {
    expect(installCommand("score-delta")).toBe(
      "pnpm dlx shadcn@4.24.0 add randallawhitlock/evalcn/score-delta"
    );
    expect(installCommand("score-delta")).not.toContain("--overwrite");
  });

  it("uses the shadcn version this repository builds with", () => {
    expect(packageJson.devDependencies.shadcn).toBe(`^${SHADCN_VERSION}`);
  });

  it.each(["app/docs/content.tsx", "components/docs/landing/hero.tsx"])(
    "%s has no localhost registry address",
    (file) => {
      expect(readFileSync(file, "utf8")).not.toContain("localhost:3000/r");
    }
  );
});
```

- [ ] **Step 2: Run it and see it fail**

Run: `pnpm vitest run tests/unit/install-commands.test.ts`
Expected: FAIL, `@/components/docs/install` can't be resolved.

- [ ] **Step 3: Create `components/docs/install.ts`** with the four exports above.

- [ ] **Step 4: Use it everywhere.** Each `install.command` becomes `installCommand("<slug>")`, and so does the hero's. In each `install.note`, replace the "The registry runs locally until the first deployment…" sentence with: "To pin a release, add its tag to the address: `randallawhitlock/evalcn/<slug>#v0.8.0`." Build that address from `REPOSITORY` and `RELEASE_TAG`. Keep the rest of each note. In the hero, "Run `pnpm dev` locally first · adds `diff`" becomes "Adds `diff`". In the workbench limitation, replace the reason "because there is no public registry host yet for the block to point at" with "so a pinned install gets one matching set", and drop any sentence that promises a change once a host exists.

- [ ] **Step 5: Update `tests/unit/home-page.test.tsx`.** Rename the test to "shows the GitHub install command" and expect `pnpm dlx shadcn@4.24.0 add randallawhitlock/evalcn/pairwise-compare`.

- [ ] **Step 6: Run the checks**

Run: `pnpm check`
Expected: exit 0.

- [ ] **Step 7: Commit** as `docs: install components straight from GitHub`.

### Task 2: Prove the GitHub install in CI

**Files:**
- Modify: `scripts/smoke-install.sh` (header comment, settings, step 4), `.github/workflows/ci.yml`

**Interfaces:**
- Produces: `EVALCN_SMOKE_GITHUB_REF=<full commit SHA or tag>`. When it's set, step 4 installs `randallawhitlock/evalcn/$name#$ref` instead of the local URL. When it's empty, nothing changes.

- [ ] **Step 1: Add the setting.** Use `readonly GITHUB_REF_TO_TEST="${EVALCN_SMOKE_GITHUB_REF:-}"`, and choose the address inside the existing step 4 loop. Print the address that's used. Everything after step 4 runs unchanged, so the installed files get the same license, import, typecheck and build checks. The checkout has to be at the same ref, because step 6 compares against the local `registry.json`; say so in the header comment.

- [ ] **Step 2: Run it against main, from a checkout of main plus this change**

Run: `EVALCN_SMOKE_PORT=3190 EVALCN_SMOKE_GITHUB_REF="$(git rev-parse origin/main)" pnpm smoke`
Expected: 12 "shadcn add randallawhitlock/evalcn/…" lines, then the script's usual success. In the cloud sandbox, add `EVALCN_SMOKE_OFFLINE_INIT=1` if `shadcn init` can't run.

- [ ] **Step 3: Check that it can fail.** Run it with a commit that predates Eval Run Summary, `EVALCN_SMOKE_GITHUB_REF="$(git rev-list -1 --before=2026-12-12 origin/main)"`.
Expected: a non-zero exit in step 4 that names a missing item.

- [ ] **Step 4: Add two CI steps to the smoke job,** both with `if: github.event_name == 'push'` and `EVALCN_SMOKE_GITHUB_REF: ${{ github.sha }}`; the second also sets `EVALCN_SMOKE_SRC_DIR: "1"`. They run on main only, because a fork's commits aren't in this repository. Raise the job's `timeout-minutes` from 20 to 35.

- [ ] **Step 5: Run the plain smoke test, to show the default path still works**

Run: `EVALCN_SMOKE_PORT=3190 pnpm smoke`
Expected: exit 0, with `http://localhost:3190/r/` addresses.

- [ ] **Step 6: Commit** as `ci: install every component from GitHub on main`.

### Task 3: The project's front door

**Files:**
- Create: `CHANGELOG.md`, `CONTRIBUTING.md`, `SECURITY.md`
- Modify: `README.md`, `package.json` (`version` to `0.8.0`), `tests/unit/install-commands.test.ts`
- Delete: `public/file.svg`, `public/globe.svg`, `public/next.svg`, `public/vercel.svg`, `public/window.svg` (starter files that nothing under `app/` or `components/` uses; search the rest of the repo before deleting)

- [ ] **Step 1: Add the failing tests** to `install-commands.test.ts`: `README.md` contains `installCommand(name)` for every registry item; it doesn't contain `localhost:3000/r`; and `packageJson.version` equals `RELEASE_TAG` without its `v`.

- [ ] **Step 2: Run them.** Expected: FAIL on all three.

- [ ] **Step 3: Rewrite `README.md`** in this order: what evalcn is, in two sentences; one install command and how to pin it; a table of the 12 components (name, what it's for, command); one short Pairwise Compare example; data and accessibility statements, kept word for word; links to CONTRIBUTING, CHANGELOG, SECURITY, LICENSE and this roadmap. Move the "Development" section and the local registry steps to `CONTRIBUTING.md`. Remove the per-component usage and limitation sections that the docs pages already cover.

- [ ] **Step 4: Write the other three files.**
  - `CHANGELOG.md`: one section per version, 0.8.0 down to 0.1.0, listing the items whose `meta.since` matches. The 0.7.0 section carries an upgrade note for Rubric Scorer's `empty-label` check. The 0.8.0 section lists the hydration id fix.
  - `CONTRIBUTING.md`: setup, the scripts table, local registry testing, the one-work-package rule, and that new components need the owner's agreement first.
  - `SECURITY.md`: supported version (the latest release), and to report through GitHub's private vulnerability reporting. No email address.

- [ ] **Step 5: Run `pnpm check`.** Expected: exit 0.

- [ ] **Step 6: Commit** as `docs: README, changelog, contributing and security for the first release`.

### Task 4: Cut the release

This publishes things, so it waits for the owner's go-ahead. It runs after WP-14 and WP-15 have merged and CI is green on main.

- [ ] **Step 1: Repository settings.** Replace the description, which is currently a pasted prompt repeated twice, with "Accessible, keyboard-first React components for LLM evaluation and human review. Install them with the shadcn CLI." Turn on private vulnerability reporting, which `SECURITY.md` relies on and is off today.
- [ ] **Step 2: Create the GitHub release** `v0.8.0` on main's head commit, as a pre-release, with the 0.8.0 changelog section as its notes.
- [ ] **Step 3: Install from the tag.** From a checkout of the tag, run `EVALCN_SMOKE_GITHUB_REF=v0.8.0 pnpm smoke`. Expected: exit 0.

**Phase 1 is done when** a person with a shadcn project and no copy of this repo can install any component from the README's command, and CI proves it on every push to main.

---

# Phase 2: Online and current (v0.9.0)

### WP-16: Next.js 16, React 19.3 and the new lint rules (M)

This goes first because Next.js 15 stops getting security releases on 31 January 2027.

I tried the upgrade in a throwaway copy (Next.js 16.5.3, React 19.3.1). The typecheck and production build pass. 1,520 of 1,521 unit tests pass. The browser tests and smoke test weren't tried. What needs doing:

- `eslint.config.mjs` crashes and needs the new flat config from `eslint-config-next`.
- Lint then reports 27 errors: 13 in `app/examples`, 8 in `tests/unit`, 1 in a demo and 5 in installed files (`human-review-workbench.tsx`, `pairwise-compare.tsx`, `review-queue.tsx` and two in `rubric-builder.tsx`).
- The failing unit test, "doesn't put a draft's random key in any attribute", masks React's old id format (`«r1»`). React now writes `_r_1_`. The component is fine; the mask needs both formats.
- The smoke test should create a Next.js 16 app, and also lint it, so installed files stay clean under the rules people get by default.

**Done when** all CI jobs pass on Next.js 16, the smoke app lints with no errors in `components/evalcn/`, and each fix in an installed file has a test showing its behavior didn't change. Fix the code where a rule is right. Where it's wrong, a one-line disable comment needs a reason next to it.

### WP-17: Put the site online (M, needs the owner)

- Host the site. **Recommendation: Vercel**, because it runs `pnpm build` as is, and that builds the registry files too. The owner creates the project and picks the address.
- Add the site address in one place. Use it for page metadata, a sitemap, a share image, `registry.json`'s `homepage` and the GitHub homepage field.
- Decide which `/examples` pages should be public. They're built for tests and already ask search engines not to index them.
- Look at the live site at 320px and 1440px, in light and dark, before announcing it.

**Done when** `https://<address>/r/score-delta.json` installs into a clean project, and a scheduled weekly check confirms it still does.

### WP-18: The `@evalcn` namespace (S, after WP-17)

- Document `"@evalcn": "https://<address>/r/{name}.json"` for `components.json`, and switch the commands to `@evalcn/<name>`. Task 1's helper makes that a one-line change.
- Submit evalcn to shadcn's public registry directory, so the name works without setup. No entry in the directory starts with `@eval` today, and our built `registry.json` already meets the published rules (flat, open source, no file contents in the index). It's a pull request to another project, so the owner sends it or approves it.

---

# Phase 3: Trustworthy (v0.10.0)

| WP | Work | Size | Done when |
| --- | --- | --- | --- |
| 19 | **Screen reader pass.** Write a script of about ten minutes per component for NVDA, JAWS and VoiceOver. A person runs it and logs the results in `docs/accessibility/`. Fix what it finds. | L | Every component has a dated log, and each problem is fixed or listed as a known limitation |
| 20 | **React 18.** Run the unit tests and a smoke app on React 18. Then either support it in CI or say "React 19 only" in the docs. | S or M | The docs state a range that CI tests |
| 21 | **Stricter TypeScript.** With `noUncheckedIndexedAccess` on, 64 errors appear in installed files, 30 of them in Review Queue. With `exactOptionalPropertyTypes`, 30 appear. People who use those settings see them in their own build. | M | Both settings are on for `registry/`, with no new type assertions |
| 22 | **Older TypeScript targets.** Span Annotator needs `lib` ES2022; the other items don't today. Add a check that keeps it that way. | S | CI typechecks the other 11 items against ES2020 |
| 23 | **Input typed before the page finishes loading.** When React's ids don't match on load, text typed before that moment is lost. | M | Tests show early input survives, or the docs state the limit |
| 24 | **Touch selection in Span Annotator.** It's never been tested on a touch device. | M | It works in mobile emulation and on one real phone, or the docs name what to use instead |
| 25 | **Small fixes from earlier reviews** (listed below), one pull request per component. | M | Each one is fixed with a test, or closed with a reason |

**WP-25 list.** These come from earlier review notes, so confirm each still happens before fixing it:

- Rubric Scorer and Builder: when two sibling fields have the same problem, only the first is reported.
- Span Annotator: focus has nowhere to go after Clear while spans are invalid; the status line announces on every selection change.
- Score Delta: very large relative changes have no thousands separators; long labels can overflow at 320px.
- Human Review Workbench: untyped bad data can show two alerts; tests for props passed through to the inner components are missing.
- Review Queue: multi-character shortcut keys such as `ArrowDown` are accepted, though the docs warn against them. Reject them like other invalid configuration.
- Rubric Builder: there's no lasting test for "Add criterion" being the first click on the page.
- Eval Run Summary, Score Delta and Expected / Actual: the untested cases named in their pull requests.

---

# Phase 4: Stable (v1.0.0)

### WP-26: API review (M)

Read all 12 public APIs side by side and settle everything that would be a breaking change later:

- Prop names, callback shapes and error types follow the table in `AGENTS.md`, or the exception is written down.
- Review Queue: after a save, does it go to the next item in the list (today, and the rule in `AGENTS.md`) or the next unfinished one?
- Review Queue: do skipped items keep a queue "not complete" (today)?
- Every exported type is meant to be public. Remove the rest now.

The output is a short decision document for the owner, then one pull request per breaking change with an upgrade note.

### WP-27: Freeze and release (S)

Write down the versioning promise: what counts as breaking for code that people copy and edit, how a deprecation works, and how to see what changed between two tags. Add a test that fails when a public export disappears. Then release v1.0.0.

**v1.0 is ready when** Phases 1 to 3 are done, the screen reader logs exist, no known bug loses a reviewer's work, and the owner has signed off the API review.

---

# Phase 5: Adoption (v1.x)

| WP | Work | Size | Note |
| --- | --- | --- | --- |
| 28 | **Docs for coding agents**: `/llms.txt`, `/llms-full.txt` and a plain-text version of each page, built from `app/docs/content.tsx` | S | Needs the owner's yes, because `AGENTS.md` asks for minimal docs infrastructure. I'd do it: about 100 lines and no dependencies |
| 29 | **A real-data demo** at `app/demo/` using one openly licensed evaluation dataset, with source, license and retrieval date on the page | M | The strongest way to show the pieces working together. The license needs checking first |
| 30 | **Landing page polish** | M | Start with screenshots for the owner. Known issues: the diff highlight is faint (about 1.16:1 against the card), and Submit is below the fold at 1440×900 |
| 31 | **Announcement** | S | After WP-17 and WP-30. The owner posts it |

---

# Backlog

Ordered by value for the effort. Nothing here starts without the owner's go-ahead.

### New components

| # | Component | Why | Size |
| --- | --- | --- | --- |
| 1 | **Run Comparison**: which cases improved, regressed or stayed the same between two runs | The first question after changing a prompt or model. Eval Run Summary gives only totals. Reuses the Score Delta rules | L |
| 2 | **Response Feedback**: thumbs up or down, with reasons after a thumbs down | The most common way to collect judgments, and small | M |
| 3 | **Multi-response Compare**: three or four answers, picked or ranked | Common in preference collection. It's a separate component because the saved answer has a different shape | L |
| 4 | **Confusion Matrix**: a judge's labels against human labels | Shows whether an automated judge can be trusted | M |
| 5 | **Reviewer Agreement**: where two reviewers disagree, using figures the consumer supplies | Natural next step after Review Queue | L |
| 6 | **Run Progress**: live pass, fail and error counts | Useful, but easy to build from Eval Run Summary's parts | M |
| 7 | **Calibration Chart** | A narrower audience | M |

### Additions to existing components

| # | Addition | Component | Size |
| --- | --- | --- | --- |
| 1 | Confidence Rating inside the workbench | Human Review Workbench | M |
| 2 | Span tagging inside the workbench | Human Review Workbench | L |
| 3 | Show Score Delta inside cells | Eval Matrix, Model Leaderboard | M |
| 4 | Row filtering | Eval Matrix, Model Leaderboard | M |
| 5 | Compare arrays without regard to order | Expected / Actual | M |
| 6 | Large lists that stay fast (virtualization), once someone reports a real size | Review Queue, Eval Matrix | L |
| 7 | Overlapping spans | Span Annotator | L |
| 8 | Rationale per criterion | Pairwise Compare | S |
| 9 | Undo and starting with criteria closed | Rubric Builder | M |
| 10 | Adjustable heading levels | All with fixed headings | M |

### Not planned

Everything under "Explicitly Out of Scope" in `AGENTS.md`, plus dataset editing, prompt playgrounds, prompt versioning, chat or voice interfaces and a paid registry.

---

# Decisions for the owner

| Decision | Needed for | My recommendation |
| --- | --- | --- |
| Install from GitHub now, rather than waiting for hosting | Phase 1 | Yes. It works today |
| Publish v0.8.0 and fix the repo description | Task 4 | Yes, once WP-14 and WP-15 merge |
| Where to host, and at what address | WP-17 | Vercel, on its free address until there's a domain |
| Who runs the screen reader script | WP-19 | You for VoiceOver if you have a Mac; ask for help with NVDA and JAWS |
| Plain-text docs for coding agents | WP-28 | Yes |
| Where the queue goes after a save | WP-26 | Keep it as is. `AGENTS.md` fixes the rule, and your app controls the active item, so it can jump elsewhere itself |
| Whether skipped items block "complete" | WP-26 | Keep as is. A skipped item hasn't been judged |
| First new component | Backlog | Run Comparison |
