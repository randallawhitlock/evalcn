# v0.5 Span Annotator Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the third release wave. Span Annotator lets a reviewer select stretches of a model response and tag them ("Hallucination", "Unsupported claim"), as an independent registry item with docs, states, a Playwright spec and a smoke install.

**Architecture:** Two installable files. `span-annotator-state.ts` is pure: types, validation, grapheme snapping, sentence ranges, overlap checks, textarea offset mapping, and the completion and decision helpers. No React. `span-annotator.tsx` is the component and re-exports the state module. It's a judgment component, so it has form and embedded modes with the shared prop names. It offers two ways to select. Mouse and touch users select in the rendered text, which shows the tagged spans. Keyboard users switch to a read-only native `<textarea>` holding the same text, where the browser's own caret, word-jump and Shift-selection work, and screen readers announce the selection natively.

**Tech Stack:** React 19, strict TypeScript, Next.js 15 App Router, Tailwind CSS v4 with shadcn tokens, `Intl.Segmenter` (native), Vitest with Testing Library and jest-axe, Playwright with @axe-core/playwright, shadcn CLI 4.24, pnpm.

**Spec:** `AGENTS.md` ("Span Annotator" under Fixed requirements, the shared API conventions, Accessibility and Security) and WP-6 in Part A of `docs/superpowers/plans/2026-12-09-chatcn-informed-roadmap.md`. AGENTS.md wins any disagreement.

## Global Constraints

- Installable source lives in `registry/evalcn/ui/`. Files install under `@components/evalcn/`. No installed file is shared between components. Each registry file opens with the MIT header used in `registry/evalcn/ui/review-queue-state.ts` (state files open with `export {};` above it) or `review-queue.tsx` (below `"use client"`).
- No runtime dependencies. `Intl.Segmenter` is native.
- Spans are UTF-16 code-unit offsets: zero-based, start inclusive, end exclusive, integers within the text, non-empty. Each span carries the source revision and the exact quote, and `text.slice(start, end) === quote` must hold.
- Spans made against a stale revision are rejected. Overlapping spans are rejected in this release, and the docs say so. Spans that touch (one's `end` equals the next one's `start`) don't overlap.
- The source text is never trimmed or normalized. Whitespace, line endings and Unicode form stay exactly as given. Selections are never trimmed either.
- Selections snap outward to grapheme boundaries.
- Shared props: `mode?: "form" | "embedded"` (default `"form"`), `value`/`onValueChange`, `disabled`, `submitting` (form only), `showValidation` (embedded only), `onSubmit` and `onError` (form only), `getSpanAnnotatorCompletion()`, `getSpanAnnotatorDecision()`. Props that can't work together fail to compile.
- Invalid configuration or spans are rejected explicitly with a reason, and never repaired, skipped or drawn.
- Model output is plain text. No `dangerouslySetInnerHTML`.
- Each tag is told apart by an underline style and a short visible code as well as by name. No color-only meaning. Highlights carry visually hidden text, because `<mark>` alone isn't announced.
- Don't intercept typing, IME composition or browser shortcuts. The only keys the component handles itself are Enter and Escape inside the read-only selection textarea.
- Layout responds to container width (`@container`), never viewport width. Light and dark themes come from consumer tokens.
- One Playwright spec: keyboard-only completion, a 320px container, dark theme and axe. `pnpm smoke` needs `scripts/smoke/span-annotator.tsx`.
- Synthetic fixtures say plainly that the responses and tags are invented.
- Registry JSON is generated with `shadcn build`. `public/r/` is never edited or committed.
- Clean room: no chatcn source, prose, demo content or fixtures.
- Written copy reads like a person talking: plain words, no stock phrases.

## Review Focus

1. A selection that starts or ends inside a grapheme cluster: a surrogate pair, a family emoji joined with ZWJ, a flag, or a letter plus a combining accent. Expected: the range grows outward to whole graphemes, and the quote equals the slice. Pinned in Task 1.
2. Text with `\r\n` line endings, tabs and leading spaces, selected in the keyboard textarea, whose value the browser normalizes to `\n`. Expected: offsets refer to the source text, and the quote matches it byte for byte. Pinned in Tasks 1 and 3.
3. A selection that overlaps a tagged span, or touches one. Expected: overlap is refused with the reason in text, and touching is allowed. Pinned in Tasks 1 and 2.
4. A value holding a span from an older revision (the response was regenerated). Expected: an alert names it, nothing is drawn at its offsets, the decision is `null` and submit is blocked. Pinned in Tasks 1 and 2.
5. A mouse selection that starts outside the text, or runs across the hidden labels and visible codes around a highlight. Expected: offsets are clamped to the text, and no decoration character ever lands in a quote. Pinned in Task 2.

---

## Rulings this plan makes

- **The keyboard path is a read-only native textarea, not a custom word-stepping widget.** WP-6 sketched a custom "Select text" mode. AGENTS.md says to prefer native controls before custom ARIA widgets. A read-only textarea gives screen-reader users real character, word and line reading. It gives everyone the platform's own word jump (Ctrl or Option with the arrows) and Shift-selection, and its selection offsets are UTF-16 already. The cost is that the browser normalizes line endings in the textarea's value, which `textareaToSourceOffset` maps back. The sentence shortcut from WP-6 stays, as a button.
- **Span ids are positional.** A span the component creates gets the id `"{start}-{end}"`. Overlaps are rejected, so these ids are unique within a revision. Spans the consumer supplies may use any non-empty unique id.
- **`required` gives embedded validation something to show.** Tagging nothing is a valid answer by default ("no problems found"). With `required`, the reviewer must tag at least one span. That's the only incomplete state.
- **One issue per span.** Validation reports the first failing check for each span, then overlaps among the spans that passed. That keeps the alert short and every reason accurate.
- **No read-only result component and no per-span notes in this release.** Neither is in AGENTS.md. Consumers own the source and can add them.
- **`meta.since` is `"0.5.0"`.**

## File structure

| File | Responsibility |
| --- | --- |
| `registry/evalcn/ui/span-annotator-state.ts` (create) | Types, validation and its copy, grapheme snapping, sentence range, overlap, span creation, textarea offset mapping, completion and decision. |
| `registry/evalcn/ui/span-annotator.tsx` (create) | The `SpanAnnotator` component. Re-exports the state module. |
| `tests/unit/span-annotator-state.test.ts`, `tests/unit/span-annotator.test.tsx`, `tests/unit/span-annotator.types.test.tsx` (create) | Unit, behavior and type-contract tests. |
| `fixtures/spans.ts` (create) | Synthetic responses, tags and spans, including emoji, combining marks and `\r\n`. |
| `app/examples/span-annotator-example.tsx`, `app/examples/[slug]/page.tsx` (create, modify) | Playwright harness and its slug. |
| `tests/e2e/span-annotator.spec.ts` (create) | The one Playwright spec. |
| `components/demos/span-annotator-demo.tsx`, `components/demos/states/span-annotator-states.tsx` (create) | Docs demo and states. |
| `registry.json`, `scripts/smoke/span-annotator.tsx`, `app/docs/content.tsx`, `app/page.tsx`, `README.md`, `tests/unit/docs-states.test.tsx` (modify, create) | Publishing and docs. |

---

### Task 1: Span Annotator state module

**Files:**
- Create: `registry/evalcn/ui/span-annotator-state.ts`
- Test: `tests/unit/span-annotator-state.test.ts`

**Interfaces:**
- Produces (exact names; Tasks 2 to 5 use them):

```ts
export type SpanMarker = "solid" | "double" | "dotted" | "dashed" | "wavy";
export const SPAN_MARKERS: readonly SpanMarker[]; // in that order
export interface SpanTag { id: string; label: string; code: string; marker: SpanMarker; description?: string }
export interface SpanSource { id: string; text: string; revision: string; label?: string }
export interface Span { id: string; start: number; end: number; quote: string; revision: string; tagId: string }
export type SpanAnnotatorValue = readonly Span[];
export interface SpanRange { start: number; end: number }

export type SpanConfigIssue =
  | { code: "empty-source-id" } | { code: "empty-revision" } | { code: "no-tags" }
  | { code: "empty-tag-id"; index: number }
  | { code: "duplicate-tag-id"; tagId: string }
  | { code: "empty-tag-label"; tagId: string }
  | { code: "empty-tag-code"; tagId: string }
  | { code: "duplicate-tag-code"; tagCode: string }
  | { code: "unknown-marker"; tagId: string };
export type SpanIssue =
  | { code: "empty-span-id"; index: number }
  | { code: "duplicate-span-id"; spanId: string }
  | { code: "non-integer-offset"; spanId: string }
  | { code: "out-of-range"; spanId: string }
  | { code: "empty-span"; spanId: string }
  | { code: "stale-revision"; spanId: string; spanRevision: string; revision: string }
  | { code: "quote-mismatch"; spanId: string }
  | { code: "unknown-tag"; spanId: string; tagId: string }
  | { code: "overlap"; spanId: string; otherSpanId: string };

export function validateSpanConfig(source: SpanSource, tags: readonly SpanTag[]): readonly SpanConfigIssue[];
export function validateSpans(source: SpanSource, tags: readonly SpanTag[], spans: SpanAnnotatorValue): readonly SpanIssue[];
export function describeSpanConfigIssue(issue: SpanConfigIssue): string;
export function describeSpanIssue(issue: SpanIssue): string;
export function snapToGraphemes(text: string, range: SpanRange): SpanRange;
export function sentenceRangeAt(text: string, offset: number): SpanRange | null;
export function findOverlap(spans: SpanAnnotatorValue, range: SpanRange): Span | null;
export function createSpan(source: SpanSource, range: SpanRange, tagId: string): Span;
export function sortSpans(spans: SpanAnnotatorValue): Span[];
export function textareaToSourceOffset(text: string, textareaOffset: number): number;
export function sourceToTextareaOffset(text: string, sourceOffset: number): number;

export interface SpanAnnotatorOptions { required?: boolean }
export type SpanAnnotatorCompletion =
  | { status: "complete" }
  | { status: "incomplete" }
  | { status: "invalid-config"; issues: readonly SpanConfigIssue[] }
  | { status: "invalid-spans"; issues: readonly SpanIssue[] };
export interface SpanAnnotatorDecision { sourceId: string; revision: string; spans: readonly Span[] }
export function getSpanAnnotatorCompletion(source: SpanSource, tags: readonly SpanTag[], value: SpanAnnotatorValue, options?: SpanAnnotatorOptions): SpanAnnotatorCompletion;
export function getSpanAnnotatorDecision(source: SpanSource, tags: readonly SpanTag[], value: SpanAnnotatorValue, options?: SpanAnnotatorOptions): SpanAnnotatorDecision | null;
```

Rules:
- `validateSpanConfig` checks the source (empty id, then empty revision), then `no-tags`, then each tag in order: empty id, empty label (after trim), empty code (after trim), marker not in `SPAN_MARKERS`. Duplicate ids and codes are reported once each, at the second occurrence. A tag with an empty id gets only `empty-tag-id`.
- `validateSpans` checks each span in input order and reports the first failure: empty id, non-integer offset (`Number.isInteger` on both), out of range (`start < 0` or `end > text.length`), empty (`start >= end`), stale revision, quote mismatch, unknown tag. A duplicate id is reported at the second occurrence, and that span isn't checked further. Then, among the spans with no issue, sorted by start, each span that starts before the previous kept span's end gets `overlap` naming that previous span.
- `snapToGraphemes` moves `start` down to the grapheme boundary at or before it, and `end` up to the boundary at or after it, using `new Intl.Segmenter(undefined, { granularity: "grapheme" })`. Where `Intl.Segmenter` is missing, it only avoids splitting a surrogate pair. The input is clamped to `[0, text.length]` first, and `start <= end` holds on return.
- `sentenceRangeAt` returns the sentence segment (`granularity: "sentence"`) containing `offset`, with trailing whitespace included exactly as the segmenter gives it, or `null` for empty text. An offset equal to `text.length` belongs to the last sentence.
- `findOverlap` returns the first span with `span.start < range.end && range.start < span.end`.
- `createSpan` returns `{ id: \`${start}-${end}\`, start, end, quote: text.slice(start, end), revision: source.revision, tagId }`.
- `sortSpans` returns a new array sorted by start, then end, then id. It never mutates.
- `textareaToSourceOffset` maps an offset in the browser's textarea value, where every `\r\n` and lone `\r` became `\n`, back to the source text: a textarea offset just after a newline that was a `\r\n` maps to the source offset after the `\n`. `sourceToTextareaOffset` is its inverse, and a source offset between `\r` and `\n` maps to the textarea offset after the newline. Offsets outside the text clamp to its ends.
- Completion: config issues come first, then span issues, then `incomplete` when `required` is set and there are no spans, else `complete`. The decision is `null` unless complete, and otherwise holds `sortSpans(value)`.
- Exact copy (`{x}` is the field):
  - `empty-source-id`: "The source text needs an id."
  - `empty-revision`: "The source text needs a revision."
  - `no-tags`: "Add at least one tag to annotate with."
  - `empty-tag-id`: "Tag {index + 1} needs an id."
  - `duplicate-tag-id`: "Two tags share the id \"{tagId}\"."
  - `empty-tag-label`: "Tag \"{tagId}\" needs a label."
  - `empty-tag-code`: "Tag \"{tagId}\" needs a short code."
  - `duplicate-tag-code`: "Two tags share the code \"{tagCode}\"."
  - `unknown-marker`: "Tag \"{tagId}\" needs a marker: solid, double, dotted, dashed or wavy."
  - `empty-span-id`: "Span {index + 1} needs an id."
  - `duplicate-span-id`: "Two spans share the id \"{spanId}\"."
  - `non-integer-offset`: "Span \"{spanId}\" has offsets that aren't whole numbers."
  - `out-of-range`: "Span \"{spanId}\" runs past the edge of the text."
  - `empty-span`: "Span \"{spanId}\" is empty."
  - `stale-revision`: "Span \"{spanId}\" was made on revision \"{spanRevision}\", but the text is now revision \"{revision}\"."
  - `quote-mismatch`: "Span \"{spanId}\" doesn't match the text at its offsets."
  - `unknown-tag`: "Span \"{spanId}\" uses the tag \"{tagId}\", which isn't in the tag list."
  - `overlap`: "Span \"{spanId}\" overlaps span \"{otherSpanId}\". Overlapping spans aren't supported yet."

- [ ] **Step 1: Write the failing tests** in `tests/unit/span-annotator-state.test.ts`, one `it` per rule, each asserting exact values:

```ts
it("accepts a valid config and valid spans", () => {});           // [] and []
it("reports config issues in order with exact copy", () => {});    // empty source id + empty revision + duplicate tag id + duplicate code + bad marker; describe() strings equal the copy above
it("reports the first failing check per span, in input order", () => {}); // one fixture span per code; non-integer 1.5; out-of-range end = length + 1; empty start === end; stale before quote mismatch
it("reports a duplicate span id once, at the second occurrence", () => {});
it("reports overlaps but not touching spans", () => {});          // [0,5) and [3,8) -> overlap naming the first; [0,5) and [5,8) -> none
it("snaps to grapheme boundaries", () => {
  // "a👨‍👩‍👧b": a range starting inside the family emoji grows to cover all of it (end = 1 + "👨‍👩‍👧".length);
  // "éx" with range {1,3} -> {0,3}; "🇫🇷" with {1,3} -> {0,4}; a lone surrogate split is never returned;
  // out-of-range input {-3, 99} is clamped to {0, text.length}.
});
it("finds the sentence around an offset", () => {});             // "One. Two two. Three" at offset 7 -> range of "Two two. "; offset = length -> "Three"; "" -> null
it("creates a positional span with the exact quote", () => {});   // id "4-9", quote === text.slice(4, 9), revision copied
it("sorts without mutating", () => {});
it("maps textarea offsets back to source offsets across CRLF and lone CR", () => {
  // text "a\r\nb\rc": textarea value "a\nb\nc"; offsets 0..5 map to 0,1,3,4,5,6; round trip with sourceToTextareaOffset; source 2 (between \r and \n) -> textarea 2
});
it("orders completion: config, then spans, then required, then complete", () => {});
it("returns a sorted decision only when complete", () => {});      // null for each non-complete status; spans sorted
```

- [ ] **Step 2: Run** `pnpm vitest run tests/unit/span-annotator-state.test.ts` — expect FAIL (module not found).
- [ ] **Step 3: Implement** `registry/evalcn/ui/span-annotator-state.ts` to the interfaces and rules above.
- [ ] **Step 4: Run** the test file — expect PASS. Then `pnpm check`.
- [ ] **Step 5: Commit** — `git commit -m "feat(span-annotator): add state module with validation, grapheme snapping and offset mapping"`

---

### Task 2: Span Annotator component: rendering, mouse selection, tagging, form and embedded modes

**Files:**
- Create: `registry/evalcn/ui/span-annotator.tsx`
- Test: `tests/unit/span-annotator.test.tsx`, `tests/unit/span-annotator.types.test.tsx`

**Interfaces:**
- Consumes: everything from Task 1.
- Produces:

```ts
export * from "./span-annotator-state";
interface SpanAnnotatorBaseProps {
  source: SpanSource;
  tags: readonly SpanTag[];
  value: SpanAnnotatorValue;
  onValueChange: (value: SpanAnnotatorValue) => void;
  /** Ask for at least one span. Default false: tagging nothing is a valid answer. */
  required?: boolean;
  disabled?: boolean;
  className?: string;
}
export interface SpanAnnotatorFormProps extends SpanAnnotatorBaseProps {
  mode?: "form";
  onSubmit: (decision: SpanAnnotatorDecision) => void | Promise<void>;
  onError?: (error: unknown) => void;
  submitting?: boolean;
  showValidation?: never;
}
export interface SpanAnnotatorEmbeddedProps extends SpanAnnotatorBaseProps {
  mode: "embedded";
  showValidation?: boolean;
  onSubmit?: never; onError?: never; submitting?: never;
}
export type SpanAnnotatorProps = SpanAnnotatorFormProps | SpanAnnotatorEmbeddedProps;
export function SpanAnnotator(props: SpanAnnotatorProps): React.JSX.Element;
```

Rendering (exact copy in quotes):
- The root is a `@container` `<form>` in form mode and a `<div role="group">` in embedded mode, labelled by a heading holding `source.label ?? "Response"`.
- Config issues: the heading, then a `role="alert"` with "This annotator can't be used:" and a list of `describeSpanConfigIssue` lines. Nothing else, and no submit button.
- Span issues: a `role="alert"` with "These spans can't be used:" and a list of `describeSpanIssue` lines above the text. The text renders with no highlights. Tagging, removal and submit are disabled.
- The text block (`data-span-text`) is `whitespace-pre-wrap break-words`. It holds `source.text` split into plain runs and one `<mark data-span-id>` per span. Each mark has a neutral `bg-accent text-accent-foreground` tint and an underline in the tag's marker style (`underline decoration-2 underline-offset-4` plus `decoration-solid|double|dotted|dashed|wavy`). Inside it, before the quote, is a `sr-only` `"{tag label}: "`. After the mark comes a visible `aria-hidden` code chip (`{tag code}`) and a `sr-only` `" (end of {tag label})"`. Every decoration element has `data-span-decoration` and `select-none`. Empty text renders "Empty response" in muted text.
- Mouse selection: a `selectionchange` listener maps the document selection to source offsets. Walk the text nodes inside `[data-span-text]`, skipping anything under `[data-span-decoration]`. A boundary outside the text block clamps to 0 or `text.length` by document order. A boundary inside a decoration snaps to the decoration's nearer text edge. Then apply `snapToGraphemes`. A non-collapsed selection that touches the text block sets the pending range. A collapsed selection inside the text block clears it. A selection anywhere else leaves it alone, so clicking a tag button keeps it.
- Toolbar, below the text, in a `role="group"` labelled "Tag the selection": a status line in a polite live region. It reads "Select some text to tag it." with no pending range, or `Selected: “{quote}”` (quote cut to 60 graphemes plus "…"). When the range overlaps a span, it also reads "This overlaps a tagged span. Remove that span first, or change the selection." Next come one `<button type="button">` per tag, showing the code chip and the label, and a "Clear selection" button. Tag buttons are disabled with no pending range, when it overlaps, or when `disabled` is set.
- Tagging calls `onValueChange(sortSpans([...value, createSpan(source, range, tag.id)]))`, clears the pending range and the document selection, and announces `Tagged “{quote}” as {label}.` in a separate polite live region.
- Below the toolbar, a "Tagged spans" heading and an `<ol>` in `sortSpans` order. Each item shows the code chip, the label and the quote in quotation marks (pre-wrap). Each has a "Remove" button whose accessible name is `Remove span {n}, {label}`, using visible "Remove" plus `sr-only` text. With no spans the list is replaced by "No spans tagged yet." Removing calls `onValueChange` without that span, announces `Removed the {label} span “{quote}”.`, and moves focus to the next item's Remove button, else the previous one's, else the heading (`tabIndex={-1}`).
- Form mode: a summary line ("No spans tagged", "1 span tagged" or "{n} spans tagged") and a submit button, "Submit annotations" (or "Submitting..." while pending). Submitting follows RubricScorer's pattern: one submit in flight, `submitting` disables, a rejection keeps the value, shows "Could not submit. Try again." in an alert and calls `onError`. With `required` and no spans, submit shows "Tag at least one span." in an alert, linked by `aria-describedby`, and doesn't call `onSubmit`.
- Embedded mode: no `<form>`, no submit. "Tag at least one span." shows when `showValidation` and the completion is `incomplete`.

- [ ] **Step 1: Write the failing type tests** in `tests/unit/span-annotator.types.test.tsx`, with `@ts-expect-error` on: embedded with `onSubmit`, embedded with `submitting`, form with `showValidation`, form without `onSubmit`, missing `value`, missing `onValueChange`.
- [ ] **Step 2: Write the failing behavior tests** in `tests/unit/span-annotator.test.tsx`:

```tsx
it("renders the exact source text, keeping whitespace, CRLF and combining marks", () => {}); // textContent of [data-span-text] minus decorations === source.text
it("marks each span with hidden tag text and a visible code that sits outside the selectable text", () => {});
it("tags a mouse selection with the chosen tag and the exact quote", async () => {}); // set a DOM Range across text nodes, fire selectionchange, click tag -> onValueChange with createSpan result
it("never puts decoration characters in a quote when the selection crosses a highlight", async () => {});
it("clamps a selection that starts outside the text", async () => {});
it("refuses a selection that overlaps a span, and allows one that touches it", async () => {});
it("shows span issues in an alert, draws no highlights and blocks submit", async () => {}); // stale revision fixture
it("shows config issues and nothing else", () => {});
it("removes a span and moves focus to the next Remove button", async () => {});
it("submits the decision once and keeps the value when the save fails", async () => {});
it("asks for a span when required, in form and embedded modes", async () => {});
it("disables tagging, removal and submit when disabled", () => {});
it("has no axe violations with spans, with issues and empty", async () => {});
```

- [ ] **Step 3: Run** both files — expect FAIL.
- [ ] **Step 4: Implement** `registry/evalcn/ui/span-annotator.tsx`.
- [ ] **Step 5: Run** both files — expect PASS. Then `pnpm check`.
- [ ] **Step 6: Commit** — `git commit -m "feat(span-annotator): add component with mouse selection, tagging and form and embedded modes"`

---

### Task 3: Span Annotator keyboard selection

**Files:**
- Modify: `registry/evalcn/ui/span-annotator.tsx`
- Test: `tests/unit/span-annotator.test.tsx`

**Interfaces:**
- Consumes: Task 2's component, `textareaToSourceOffset`, `sourceToTextareaOffset`, `sentenceRangeAt`, `snapToGraphemes`.
- Produces: no new exports.

Behavior (exact copy in quotes):
- The toolbar gains a toggle button, "Select with the keyboard", with `aria-pressed`. Pressing it swaps the rendered text for a `<textarea readOnly>` with the same text, the same font and `whitespace-pre-wrap`. Focus moves into the textarea. While on, the button reads "Done selecting". The textarea's label is "Response text". Its description is visible: "Move with the arrow keys and hold Shift to select. Press Enter to choose a tag, or Escape when you're done."
- The textarea's `select` event sets the pending range from `selectionStart` and `selectionEnd`, mapped through `textareaToSourceOffset` and then `snapToGraphemes`. A collapsed selection clears the pending range.
- Enter in the textarea, with a pending range that can be tagged, moves focus to the first tag button and prevents the default. With no taggable range, Enter does nothing, and the live status line already says why. Escape turns the mode off and returns focus to the toggle. No other key is handled. Enter with Shift, Ctrl, Alt or Meta held, and any key during IME composition (`isComposing`), are left alone.
- A "Select the whole sentence" button sits beside the toggle and is shown only while the mode is on. It sets the textarea selection (through `sourceToTextareaOffset`) and the pending range to `sentenceRangeAt(text, caret)`, then returns focus to the textarea.
- After tagging from the keyboard mode, focus returns to the textarea with the caret at the tagged span's end. Escape from the tag buttons also returns focus to the textarea while the mode is on.
- Existing spans aren't drawn inside the textarea. The "Tagged spans" list stays visible below.

- [ ] **Step 1: Write the failing tests** (extend `tests/unit/span-annotator.test.tsx`):

```tsx
it("switches to a read-only textarea holding the exact text and moves focus into it", async () => {});
it("tags a keyboard selection with source offsets across CRLF", async () => {}); // set selectionRange on the textarea value, fire select, Enter -> first tag button focused, Enter -> span with the right source offsets and quote
it("selects the whole sentence around the caret", async () => {});
it("leaves Shift+Enter, Ctrl+Enter and composing Enter alone", () => {}); // fireEvent.keyDown returns true (not prevented)
it("returns focus to the textarea after tagging, and to the toggle on Escape", async () => {});
it("has no axe violations in keyboard mode", async () => {});
```

- [ ] **Step 2: Run** — expect FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — expect PASS. Then `pnpm check`.
- [ ] **Step 5: Commit** — `git commit -m "feat(span-annotator): add keyboard selection through a read-only textarea and a sentence shortcut"`

---

### Task 4: Span Annotator registry item, fixtures, harness and Playwright spec

**Files:**
- Modify: `registry.json`, `app/examples/[slug]/page.tsx`; Create: `scripts/smoke/span-annotator.tsx`, `fixtures/spans.ts`, `app/examples/span-annotator-example.tsx`, `tests/e2e/span-annotator.spec.ts`

**Interfaces:**
- Consumes: Tasks 1 to 3.
- Produces: `spanMetadata` (`{ source: "synthetic", note: string }`), `spanTags` (three tags with markers solid, dashed and wavy: "Unsupported claim" `UNS`, "Factual error" `ERR`, "Unclear" `UNC`), `spanSources` (at least one plain response, one with emoji and a combining accent, and one with `\r\n` line endings), `staleSpanValue` (a span on an older revision). Route `/examples/span-annotator` with `width`, `theme`, `source=<index>`, `required=1`, `fail=1` (the submit rejects once) and a `data-testid="last-decision"` element showing the submitted decision as JSON.

- [ ] **Step 1: Add the registry item**: `name` "span-annotator", `type` "registry:component", `title` "Span Annotator", `author` "evalcn", a one-sentence description, `dependencies: []`, `registryDependencies: ["utils"]`, both files with `target` `@components/evalcn/<file>`, `categories` `["evaluation", "ai"]`, `meta: { "since": "0.5.0" }`.
- [ ] **Step 2: Write the smoke template**: a `"use client"` default export `SpanAnnotatorSmoke` with value held in `useState` and data inline.
- [ ] **Step 3: Write the fixtures and harness**, following `fixtures/review-items.ts` and `app/examples/review-queue-example.tsx` (hydration flag, synthetic note, width wrapper with `maxWidth: 100%`, invalid query values are a 404, parameters documented in the slug page's top comment).
- [ ] **Step 4: Write the spec**:

```ts
test("tags a span and submits from the keyboard alone at 320px", async ({ page }) => {
  // Tab to "Select with the keyboard", Enter; focus is in the textarea; Shift+ArrowRight x5 (or Ctrl+Shift+ArrowRight);
  // Enter -> first tag button focused; Enter -> "Tagged ..." announced, the span listed; Tab to Submit, Enter;
  // last-decision JSON has the span with quote === text.slice(start, end); document width does not exceed the viewport.
});
test("keeps source offsets on CRLF text in the keyboard textarea", async ({ page }) => {});
test("tags a mouse selection without decoration text in the quote", async ({ page }) => {
  // select across an existing highlight's neighbour with page.mouse; the decision's quote equals the slice.
});
test("keeps the span list when a submit fails, then submits", async ({ page }) => {}); // fail=1
test("has no axe violations in light and dark themes", async ({ page }) => {});
```

- [ ] **Step 5: Run** `pnpm registry:build`, then `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome pnpm e2e tests/e2e/span-annotator.spec.ts --trace off` — expect PASS. Then `pnpm smoke` (or `EVALCN_SMOKE_OFFLINE_INIT=1 pnpm smoke`) — expect `[smoke] PASS` listing span-annotator.
- [ ] **Step 6: Commit** — `git commit -m "feat(span-annotator): publish registry item with smoke template, fixtures, harness and Playwright spec"`

---

### Task 5: Span Annotator docs page

**Files:**
- Create: `components/demos/span-annotator-demo.tsx`, `components/demos/states/span-annotator-states.tsx`
- Modify: `app/docs/content.tsx`, `app/page.tsx`, `README.md`, `tests/unit/docs-states.test.tsx`

**Interfaces:**
- Consumes: Tasks 1 to 4, `StateDoc` from `app/docs/content.tsx`.
- Produces: `SpanAnnotatorDemo`, `SpanAnnotatorEmptyState`, `SpanAnnotatorStaleState`, `SpanAnnotatorOverlapState`, `SpanAnnotatorUnicodeState`, `SpanAnnotatorNarrowState`, and a `"span-annotator"` entry in `componentDocs`.

- [ ] **Step 1: Write the failing tests** (extend `tests/unit/docs-states.test.tsx`): each state renders what it promises, asserted inside the component. Empty shows "Empty response". Stale shows the stale-revision line in an alert. Overlap shows the overlap line from `describeSpanIssue`. Unicode shows a highlight around an emoji whose mark text equals its quote. Narrow has a 320px wrapper. Each passes `expect(await axe(container)).toHaveNoViolations()`. The demo renders and says its data is synthetic.
- [ ] **Step 2: Run and see them fail** — `pnpm vitest run tests/unit/docs-states.test.tsx`.
- [ ] **Step 3: Write the demo** (form mode, the submitted decision shown as JSON below) **and the states.**
- [ ] **Step 4: Add the docs entry** with every `ComponentDoc` field including `states`, `motion` ("This component doesn't animate."), and `appResponsibilities`: pass the revision your backend stores, and regenerate it whenever the text changes; keep the source text exactly as stored, without trimming or normalizing it before passing it in; resolve spans that go stale yourself, because the component only rejects them; set the page language so the segmenter and screen readers use it; decide whether tagging nothing counts as an answer (`required`). Usage notes cover the offset model (UTF-16 code units, start inclusive, end exclusive), the overlap policy ("Overlapping spans are rejected in this release."), the positional ids, and why keyboard selection uses a read-only textarea. Keyboard rows cover the toggle, arrows, Shift and the arrows, Ctrl or Option word jumps, Enter, Escape, the sentence button and Remove.
- [ ] **Step 5: Landing and README**: set Span Annotator to `status: "preview"` with `href: "/docs/span-annotator"` in `app/page.tsx`, and add a README line in the same form as the others.
- [ ] **Step 6: Run `pnpm check`**, then commit — `git commit -m "docs(span-annotator): add docs page, demo, states and landing entry"`
