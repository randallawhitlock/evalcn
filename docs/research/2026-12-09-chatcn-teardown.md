# chatcn teardown: how it works and what evalcn takes from it

Date of research: 2026-12-09. Target: https://chatcn.dev, its public docs, its public registry index and the public pages of its Pro items.

This is a functional teardown. It records what chatcn's components do, how the kit is packaged and shipped, and which of those behaviors evalcn should match, extend or deliberately reject. It is the spec input for `docs/superpowers/plans/2026-12-09-chatcn-informed-roadmap.md`.

## 1. Ground rules: license and clean room

chatcn is not open source. Its license (https://chatcn.dev/docs/license) lets people use and modify installed components inside their own products. It forbids redistributing the kit or a large part of it as a component library, publishing its components to a public registry, and building a competing product with its code. Pro source is private and only installs with a paid license token. The site's robots.txt disallows `/r/pro/`, `/api/`, `/md/` and `/preview`.

evalcn is an MIT-licensed public registry of evaluation components, which is exactly the kind of product that license is written about. So:

1. No chatcn source enters this repository. Nobody working on evalcn installs a chatcn item, fetches an item file (`https://chatcn.dev/r/{name}.json`, or any namespaced or Pro form of it, which are the files that carry component source), or reads component code out of the site's JavaScript bundles. That goes for free items as well as Pro ones. The one file under `/r/` read for this document is the public index `/r/registry.json`, which lists metadata and inlines no file contents (see below).
2. What we use is functional: what a component does, its states, its keyboard map, its accessibility behavior and the shape of its inputs. All of that comes from public documentation. Ideas and behavior aren't protected by copyright, and evalcn's own rules already pin most of these behaviors more tightly than chatcn does.
3. We don't copy docs prose, demo content, fixture stories, icons or visual design. evalcn writes its own copy and its own synthetic fixtures.
4. Where our names match theirs (review-queue, leaderboard, span-annotator), it's because they're the generic names for those jobs. Several of them were already in AGENTS.md before this research.
5. This is not legal advice. If evalcn starts to look like a feature-for-feature clone of chatcn's evals section, the owner should take that question to someone qualified.

What was read for this document: `/llms.txt`, `/llms-full.txt` (the docs as plain text), the HTML of a few docs pages, `/robots.txt`, `/sitemap.xml`, and the public registry index `/r/registry.json`. From the index, only metadata was read (names, descriptions, categories, dependencies, `meta`, file targets). The index does not inline file contents, and no item file was fetched.

## 2. Method and evidence

The investigation followed the reverse-engineer-anything (REA) skill, version 63, from https://github.com/morluto/rea (MIT), with the `rea-agents` 7.0.0 CLI.

- Static evidence: the documentation above. Every claim in this document that describes chatcn behavior is **documented**, meaning chatcn's own docs state it. None of it is **observed**.
- Runtime evidence: REA's `capture-browser-scenario` was set up to drive the docs pages' live demos headlessly and record the accessibility tree and keyboard behavior. The container can't start Chromium with its sandbox on, and starting it without the sandbox was refused by this session's permission policy. So no runtime observation was made. The demos' actual focus order, announcements and timing are **unknown** beyond what the docs claim.
- Inference: section 5's mapping onto evalcn's roadmap is our judgment, labeled as such.

Evidence index (all fetched 2026-12-09):

| Id | Source | What it established |
| --- | --- | --- |
| E1 | https://chatcn.dev/llms.txt | Full catalog: 752 components (224 free, 528 Pro) and 95 microinteractions (30 free, 65 Pro), each with a one-line description and Pro flag |
| E2 | https://chatcn.dev/llms-full.txt | Per-component docs: usage, props, keyboard, accessibility, motion |
| E3 | https://chatcn.dev/r/registry.json | 326 public items (239 ui, 42 hooks, 21 lib, 14 blocks, 10 themes); item `meta` and dependency structure |
| E4 | https://chatcn.dev/docs/license | License terms in section 1 |
| E5 | https://chatcn.dev/docs/chatcn-pro | Private registry mechanics |
| E6 | https://chatcn.dev/docs/installation | Namespace, `{style}` placeholder, theme item |
| E7 | https://chatcn.dev/docs/agents | llms.txt, Markdown twins, MCP endpoint, agent skill |
| E8 | https://chatcn.dev/docs/data-contract | Message types and scripted streams |
| E9 | https://chatcn.dev/docs/guides/accessibility | Test method and per-kind guarantees |
| E10 | https://chatcn.dev/robots.txt | Disallowed paths |

## 3. How chatcn is built and shipped

### 3.1 Registry layout

- Every item is a shadcn registry item served at `/r/{name}.json`. There's also a namespaced form, `@chatcn` → `https://chatcn.dev/r/{style}/{name}.json`, where `{style}` picks a Base UI or a Radix build of the same component (E6). Each item's `meta` declares `version`, `since`, a data `contract` version and the `bases` it ships for (E3).
- Files install to `@ui/chatcn/<name>.tsx`, shared libraries to `@lib/` and hooks to `@hooks/` (E3).
- Components lean heavily on shared installed files. A typical item lists `utils`, a `chatcn-theme` item, an icon item and kit primitives (button, spinner, copy button, cost display, Markdown, and so on) as absolute-URL `registryDependencies` (E3). Installing one component pulls in a small slice of the kit.
- Theming ships as a `registry:theme` item that adds namespaced `--chatcn-*` OKLCH variables and maps them into Tailwind v4 through `cssVars.theme`. It never overwrites the consumer's shadcn tokens, and dark mode follows the `.dark` class (E3, E6).

### 3.2 Pro distribution

- Pro is a second namespace, `@chatcn-pro`, pointing at `https://chatcn.dev/r/pro/{style}/{name}.json`, with an `Authorization: Bearer ${CHATCN_PRO_TOKEN}` header in `components.json`. The shadcn CLI expands the variable from the environment, so the token never lands in the repo (E5).
- Tokens are created per machine or CI environment, shown once, stored hashed, rate limited and revocable. A 401 means missing, wrong or revoked (E5).
- Pro previews are public. Only the source is gated (E5).

### 3.3 Discovery for people and agents

- `/llms.txt` is a one-line-per-page index. `/llms-full.txt` holds the whole documentation as plain text. Every docs URL has a Markdown twin with `.md` appended (E7).
- An HTTP MCP endpoint at `/api/mcp` lists components, reads docs and searches icons. Installs go through shadcn's own MCP server once the namespace is in `components.json` (E7).
- A published agent skill teaches coding agents which component fits which job and how to wire it (E7).
- `shadcn search @chatcn -q <term>` works because of the namespace (E6).

### 3.4 Data contract and test doubles

- Whole-message components read one message type that structurally mirrors AI SDK `UIMessage` parts without importing AI SDK. A type test fails the build when the two drift (E8).
- A scripted-stream library plays deterministic scripts (text deltas, partial tool input, approvals that wait until resolved) with an injectable clock. Every demo runs on it, with no API key. A mock transport exists for tests (E3, E8).

### 3.5 Documentation pattern

Every component page has the same skeleton (E2): a one-line summary, a live example, install command, usage, an "Examples" section that always ends in a **States** preview (loading, empty, error, narrow, finished), a props table, a keyboard table, accessibility notes and a **Motion** section that gives a reason for each animation and its reduced-motion behavior.

### 3.6 Accessibility practice (documented, not verified)

- axe runs against every preview route in light and dark themes with WCAG 2.0, 2.1 and 2.2 A and AA rules. Serious and critical findings fail the run (E9).
- Browser tests cover the keyboard paths that matter, including IME composition. Visual tests run with reduced motion (E9).
- Patterns that recur across the eval components (E2): state is always a word or glyph as well as a color; deltas carry a hidden "better" or "worse"; each figure that a chart draws is also text; charts carry a table alternative; streaming content is announced once on completion, never per token; actions triggered from the keyboard don't animate.

## 4. The evaluation components

chatcn has a full evaluation section, almost all of it Pro, plus a few free pieces. Descriptions below are paraphrased from E1 and E2.

### 4.1 Map onto evalcn

"Counterpart" is our inference. "Release" refers to AGENTS.md.

| chatcn item | Tier | What it does | evalcn counterpart | Release |
| --- | --- | --- | --- | --- |
| pairwise-vote | Pro | A vs B with tie and both-bad, number keys 1 to 4, blind by default, names revealed after the vote | Pairwise Compare | v0.1 (shipped) |
| response-compare | Free | Two to four responses side by side, parallel streaming, blind mode, synced scrolling, tabs below a container width | Pairwise Compare (two only) | v0.1 (shipped) |
| compare-responses | Pro | In-thread A/B choice that settles the kept answer into the conversation | none (chat surface, out of scope) | n/a |
| preference-pair | Pro | Image preference queue with 1/2/T/S/Z keys and progress toward a goal | Review Queue + Pairwise Compare | v0.3 |
| judge-rubric-editor | Pro | Weighted rubric editing with a scale and a test run on one sample | Rubric Builder (backlog) | owner go-ahead |
| review-queue | Pro | Labeling queue with shortcut keys, skip, flag, undo and progress | Review Queue | v0.3 |
| eval-platform-app (review tab) | Pro | Queue, blind pairwise vote and span tagging on one screen, with bad answers sent to a dataset | Human Review Workbench block | v0.3 |
| heatmap-chart | Pro | Two categories against each other with value as shade; missing cells hatched, never zero; table alternative | Eval Matrix | v0.4 |
| eval-results | Free | Run summary (pass rate, average score, cost, duration) against a baseline, plus a case table with filter, sort and expandable rows | Eval Matrix (case view) / backlog | v0.4 / backlog |
| eval-results-table | Pro | A column per scorer, baseline deltas, regressions sorted first | Eval Matrix | v0.4 |
| confusion-matrix | Pro | Classification counts, recall or precision views, drill into the cases behind a cell | backlog | owner go-ahead |
| leaderboard | Pro | Ranked models with interval whiskers, shared ranks, task filter, rank change | Model Leaderboard | v0.4 |
| span-annotator | Pro | Select spans in an output and tag them; tags differ by underline shape | Span Annotator | v0.5 |
| score-delta | Pro | A score against a baseline: inline, as a tile with history, or metric by metric | Score Delta (backlog) | owner go-ahead |
| expected-vs-actual | Pro | Structural, order-insensitive field-by-field diff with Different, Missing and Not expected | Expected / Actual (backlog) | owner go-ahead |
| low-confidence | Pro | Marks uncertain parts of an answer with a reason, and a summary that steps through them | Confidence Rating (backlog, related) | owner go-ahead |
| calibration-chart | Pro | Reliability diagram with expected calibration error | backlog | owner go-ahead |
| experiment-summary | Pro | Aggregate metrics with change, and the improved, unchanged and regressed split | backlog | owner go-ahead |
| eval-run-progress | Pro | Live pass, fail and error tally per case, as dots, a bar or a ring per suite | backlog | owner go-ahead |
| run-diff | Pro | Two runs aligned step by step (longest common subsequence), with time, token and cost deltas | backlog | owner go-ahead |
| dataset-table | Pro | Eval dataset edited in place, with tags, splits and import | out of scope (data management) | n/a |
| traces-to-dataset | Pro | Map trace fields into dataset cases; traces missing a mapped field are counted and skipped | out of scope | n/a |
| message-feedback | Free | Thumbs up and down, reasons after thumbs down, thank-you | backlog (lightweight judgment) | owner go-ahead |
| rating-widget | Pro | Stars with named meanings or a 0 to 10 scale, then reasons and a comment | backlog | owner go-ahead |

The rest of the catalog (chat threads, composers, tool calls, voice, image and video studios, billing, marketing frames, effects) is outside evalcn's purpose and wasn't analyzed further.

### 4.2 Behaviors per roadmap item

**Pairwise (pairwise-vote, response-compare, preference-pair).** Four outcomes: A, B, tie, both bad. Model names stay hidden until the vote, then swap in. Number keys pick an outcome, scoped to focus by default; one variant has an opt-in page-wide mode. Voting stays closed until every response has finished streaming. Below a container width, columns turn into a two-way toggle or tabs. Scrolling can be linked across columns by position ratio, so answers of different lengths stay aligned. The winner is marked with a word and a check, never color alone. The preference queue variant keeps every choice (skips included) in a callback, has an undo callback, and preloads the next pair.

**Review queue.** Items are `{ id, input, output, meta? }`. Labels are a controlled map from item id to label, with `null` clearing one. Fixed single-letter keys apply good, bad, flag and skip, plus Z to undo, and they work only while focus is inside the queue. Labeling moves on to the next unlabeled item. Every shortcut is also a button. Progress is a polite live region. In the platform block, answers marked bad or flagged go to a dataset in one step, and a `readOnly` viewer can see everything but change nothing.

**Rubric editing (judge-rubric-editor).** Criteria carry weights that display as shares of the total while you edit. A test run sends the rubric and one sample to a consumer callback, which returns a score and the judge's reason per criterion; a rejection shows its message. Results are a polite live region.

**Matrix-like views (heatmap-chart, eval-results, eval-results-table, confusion-matrix).** Missing values are hatched and read "no data", never drawn as zero. Cases without a figure sort last whichever way you sort. Sorting by score starts with the worst and by latency with the slowest. Run duration is never guessed: it's shown only if passed in. Rows open in place with `aria-expanded`. Sortable headers are buttons inside a header cell that carries `aria-sort`. A confusion matrix is an ARIA grid with one tab stop, roving focus, and each cell named in full. Charts get a table alternative.

**Leaderboard.** Each entry has a score with an interval (`score`, `lo`, `hi`) per task, plus an optional previous rank. chatcn **computes** ranks itself: one plus the number of models that beat this one with no interval overlap, so models it can't separate share a rank. Rank change shows as an arrow and a number, and a model with no previous rank shows "New". Hovering or focusing a row draws its interval as a band down the plot and dims the models outside it. A helper that does the ranking is exported for consumers' own tables.

**Span annotator.** Input is the output text, a tag set `{ id, label, tone }`, and annotations `{ id, start, end, tag }` described as character offsets. Tags are told apart by underline shape as well as tint. Selections have their edge whitespace trimmed. A sentence picker lets keyboard users tag a whole sentence. Tagged spans carry their tag in hidden text.

**Score delta, expected vs actual, and the rest of the backlog.** Score delta separates `share` (percent, change in points) from `number`, and flips colors and words when `higherIsBetter` is false. Its changes carry hidden "better", "worse" or "unchanged". Expected vs actual is a real table with row headers, compares JSON structurally (key order ignored) and labels each row Different, Missing or Not expected.

## 5. Where evalcn deliberately differs

Each row is a place where adopting chatcn's behavior would break a rule in AGENTS.md. These are product decisions, not gaps.

| Topic | chatcn | evalcn | Rule |
| --- | --- | --- | --- |
| Leaderboard ranking | The component computes ranks from interval overlap | Ranks, scores and intervals come from the consumer. Ties use competition ranking (1, 2, 2, 4). No significance claim is made or implied | "The component never invents a ranking method or a significance claim" |
| Blind labels | Real names are passed in as props and revealed after the vote | Labels are optional. Docs recommend sending identities to the browser only after the decision is saved, and say plainly that hiding a label isn't a security boundary | Evaluation Integrity |
| Shortcut scope | Opt-in page-wide hotkeys exist | Shortcuts are always focus-scoped, off by default and remappable. Never page-wide | WCAG 2.1.4, Review Queue spec |
| Review queue labels | A fixed good/bad/flag/skip label set | Generic over the item through `renderItem`. Judgment comes from embedded evalcn components or the consumer's own UI | Review Queue spec |
| Queue concurrency | Not documented | Each completion is tied to the id it was started for; a stale resolution never moves the queue; one completion in flight per item; a rejection keeps the draft and the active item | Review Queue spec |
| Span offsets | "Character offsets", selection edges trimmed | UTF-16 code-unit offsets, revision and exact quote on every span, stale revisions rejected, selections snapped to grapheme boundaries, no normalization of source text, overlaps rejected in the first release | Span Annotator spec |
| Diff color | Red and green tints for added and removed text | Neutral highlighting for response differences, because added or removed isn't inherently right or wrong. Expected vs actual (if approved) states the verdict in words | Evaluation Integrity |
| Installed file sharing | Components share kit primitives and a theme item | No installed file is shared between components. Extra colors ship as `cssVars` in the item that needs them | Architecture |
| Builds | Base UI and Radix builds per item | One build. Native elements first; Base UI only where a native control can't do the job | Technology Stack, Dependency Policy |
| Motion | Short, purposeful animations throughout | Little to none: reduced motion respected, nothing animates on keyboard actions | Accessibility |

## 6. What evalcn should adopt

These fit inside AGENTS.md as written. The plan turns them into work, mostly in WP-3, with the fake backend in WP-1.

1. A **States** example on every docs page (loading where relevant, empty, error, invalid configuration, narrow container, finished, read-only), backed by fixtures. This maps directly onto the testing priorities in AGENTS.md.
2. A **Keyboard** table and a **Motion** note on every docs page. Motion can be one line saying the component doesn't animate.
3. Hidden comparative words wherever a number is compared with a baseline ("better", "worse", "unchanged"), and missing values written out as text ("No result"). evalcn already requires the second; the first applies once Score Delta or the matrix shows deltas.
4. A deterministic **fake async backend** for demos and tests (a deferred promise you can resolve or reject on command, and a controllable clock). It lives in `fixtures/` and `tests/`, never in an installed file.
5. Agent-friendly docs: a generated `/llms.txt`, `/llms-full.txt` and a `.md` twin for each component page, built from `app/docs/content.tsx`. It's small, it keeps doc infrastructure minimal, and it lets coding agents use evalcn without scraping. The `@evalcn` namespace (already planned in the README) gives shadcn search and the shadcn MCP server for free.
6. Per-item `meta.since` in `registry.json`, so the v1.0 API freeze can say which version each item first shipped in.
7. A short "what your app still has to do" list in the accessibility docs (page language, unique labels when several components share a page, real blinding on the server).

Not adopted: a private or paid registry, an MCP server of our own, an agent skill of our own, a shared theme item, dual Base UI and Radix builds, an icon set, generative UI, and any chat, voice or media component.

## 7. Open questions and unknowns

- Runtime behavior of chatcn's demos wasn't observed (section 2). If the owner wants to confirm focus order or announcements, rerun REA's browser scenario on a machine where Chromium can run sandboxed, and keep the capture to accessibility and keyboard evidence.
- chatcn doesn't document what its review queue does when a save fails, how it handles drafts, or how its span offsets treat surrogate pairs. evalcn's spec settles all three itself, so none of them blocks anything.
- Whether evalcn should support more than two responses in one comparison (chatcn's free response-compare does two to four) is an owner decision. It's listed in the plan's backlog section.
