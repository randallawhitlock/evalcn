import {
  act,
  fireEvent,
  getDefaultNormalizer,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { Suspense, useLayoutEffect, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  SpanAnnotator,
  createSpan,
  describeSpanConfigIssue,
  describeSpanIssue,
  getSpanAnnotatorDecision,
  sortSpans,
  validateSpans,
  type Span,
  type SpanAnnotatorProps,
  type SpanAnnotatorValue,
  type SpanSource,
  type SpanTag,
} from "../../registry/evalcn/ui/span-annotator";

// Invented test data: the response and the tags are made up for these tests.
const family = "\u{1F468}\u200D\u{1F469}\u200D\u{1F467}";

const source: SpanSource = {
  id: "reply-1",
  revision: "r2",
  label: "Assistant reply",
  text: `  The museum opened in 1990. Its cafe\u0301 serves ${family} meals.\r\n\tTickets cost $5.  `,
};

const tags: readonly SpanTag[] = [
  { id: "unsupported", label: "Unsupported claim", code: "UNS", marker: "solid" },
  { id: "error", label: "Factual error", code: "ERR", marker: "dashed" },
  { id: "unclear", label: "Unclear", code: "UNC", marker: "wavy" },
];

const overlapMessage =
  "This overlaps a tagged span. Remove that span first, or change the selection.";

function spanOver(quote: string, tagId: string): Span {
  const start = source.text.indexOf(quote);
  if (start === -1) throw new Error(`"${quote}" is not in the source text`);
  return createSpan(source, { start, end: start + quote.length }, tagId);
}

type Overrides = Partial<SpanAnnotatorProps> & {
  initial?: SpanAnnotatorValue;
  onChange?: (value: SpanAnnotatorValue) => void;
};

function Harness({ initial = [], onChange, ...rest }: Overrides) {
  const [value, setValue] = useState<SpanAnnotatorValue>(initial);
  const props = {
    source,
    tags,
    onSubmit: () => {},
    ...rest,
    value,
    onValueChange: (next: SpanAnnotatorValue) => {
      onChange?.(next);
      setValue(next);
    },
  } as SpanAnnotatorProps;
  return <SpanAnnotator {...props} />;
}

const noop = () => {};

const tagButton = (name: string) => screen.getByRole("button", { name });
const submit = () =>
  screen.getByRole("button", { name: /submit annotations|submitting/i });

function theForm(): HTMLFormElement {
  const form = screen.getByRole("form", { name: "Assistant reply" });
  if (!(form instanceof HTMLFormElement)) throw new Error("not a form");
  return form;
}

/** Match text exactly, without trimming or collapsing whitespace. */
const exact = { normalizer: getDefaultNormalizer({ trim: false, collapseWhitespace: false }) };

/**
 * A paragraph found by its whole text, exactly as written. The status line
 * keeps its quote in a bdi element, and getByText's own matching reads only an
 * element's direct text, so it can't match the line in one piece.
 */
function statusLine(text: string): HTMLElement {
  return screen.getByText(
    (_, element) => element?.tagName === "P" && element.textContent === text,
  );
}

function textBlock(container: HTMLElement): HTMLElement {
  const block = container.querySelector<HTMLElement>("[data-span-text]");
  if (!block) throw new Error("no [data-span-text] block");
  return block;
}

/** The text of an element with every decoration removed. */
function withoutDecorations(element: Element): string {
  const clone = element.cloneNode(true);
  if (!(clone instanceof Element)) throw new Error("not an element");
  clone.querySelectorAll("[data-span-decoration]").forEach((node) => node.remove());
  return clone.textContent ?? "";
}

/** A DOM point inside the source-text node that holds `needle`. */
function pointAt(block: HTMLElement, needle: string, offset = 0): [Node, number] {
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.parentElement?.closest("[data-span-decoration]")) continue;
    const index = node.nodeValue?.indexOf(needle) ?? -1;
    if (index !== -1) return [node, index + offset];
  }
  throw new Error(`"${needle}" is not in a source-text node`);
}

function textIn(element: Element | null): Text {
  const node = [...(element?.childNodes ?? [])].find(
    (child): child is Text => child.nodeType === Node.TEXT_NODE,
  );
  if (!node) throw new Error("no text node");
  return node;
}

/** Make a document selection the way a mouse drag would, and report it. */
async function select(start: [Node, number], end: [Node, number]) {
  await act(async () => {
    const range = document.createRange();
    range.setStart(...start);
    range.setEnd(...end);
    const selection = document.getSelection();
    if (!selection) throw new Error("no selection");
    selection.removeAllRanges();
    selection.addRange(range);
    document.dispatchEvent(new Event("selectionchange"));
    // jsdom also queues its own selectionchange; let it run inside act.
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

const keyboardHint =
  "Move with the arrow keys and hold Shift to select. Press Enter to choose a tag, or Escape when you're done.";

const keyboardToggle = () => screen.getByRole("button", { name: "Select with the keyboard" });

function responseTextarea(): HTMLTextAreaElement {
  const textarea = screen.getByRole("textbox", { name: "Response text" });
  if (!(textarea instanceof HTMLTextAreaElement)) throw new Error("not a textarea");
  return textarea;
}

/**
 * Select in the textarea by offsets into its own value, where every "\r\n" is
 * "\n", the way Shift and the arrow keys would. React reads a textarea's
 * selection on a key or selection event while it has focus, so fire select,
 * which focuses the textarea and sends one.
 */
function selectInTextarea(textarea: HTMLTextAreaElement, start: number, end: number) {
  act(() => {
    textarea.setSelectionRange(start, end);
  });
  fireEvent.select(textarea);
}

describe("SpanAnnotator", () => {
  it("renders the exact source text, keeping whitespace, CRLF and combining marks", () => {
    const { container } = render(
      <Harness initial={[spanOver("1990", "error"), spanOver(`cafe\u0301`, "unclear")]} />,
    );
    const block = textBlock(container);

    expect(withoutDecorations(block)).toBe(source.text);
    expect(withoutDecorations(block)).toContain("\r\n\t");
    expect(block).toHaveClass("whitespace-pre-wrap", "break-words");
  });

  it("marks each span with hidden tag text and a visible code that sits outside the selectable text", () => {
    const first = spanOver("1990", "error");
    const second = spanOver("meals", "unclear");
    const { container } = render(<Harness initial={[second, first]} />);
    const block = textBlock(container);

    const marks = [...block.querySelectorAll("mark[data-span-id]")];
    expect(marks.map((mark) => mark.getAttribute("data-span-id"))).toEqual([first.id, second.id]);

    const [mark, other] = marks;
    expect(withoutDecorations(mark!)).toBe("1990");
    expect(mark).toHaveClass(
      "bg-accent",
      "text-accent-foreground",
      "underline",
      "decoration-2",
      "underline-offset-4",
      "decoration-dashed",
    );
    expect(other).toHaveClass("decoration-wavy");

    const label = mark!.firstElementChild;
    expect(mark!.firstChild).toBe(label);
    expect(label).toHaveAttribute("data-span-decoration");
    expect(label).toHaveClass("sr-only", "select-none");
    expect(label!.textContent).toBe("Factual error: ");

    const chip = mark!.nextElementSibling;
    expect(mark!.contains(chip)).toBe(false);
    expect(chip).toHaveAttribute("data-span-decoration");
    expect(chip).toHaveAttribute("aria-hidden", "true");
    expect(chip).toHaveClass("select-none");
    expect(chip).not.toHaveClass("sr-only");
    expect(chip!.textContent).toBe("ERR");

    const end = chip!.nextElementSibling;
    expect(end).toHaveAttribute("data-span-decoration");
    expect(end).toHaveClass("sr-only", "select-none");
    expect(end!.textContent).toBe(" (end of Factual error)");

    const decorations = block.querySelectorAll("[data-span-decoration]");
    expect(decorations).toHaveLength(6);
    decorations.forEach((decoration) => expect(decoration).toHaveClass("select-none"));
  });

  it("tags a mouse selection with the chosen tag and the exact quote", async () => {
    const user = userEvent.setup();
    const existing = spanOver("1990", "error");
    const onChange = vi.fn();
    const { container } = render(<Harness initial={[existing]} onChange={onChange} />);
    const block = textBlock(container);

    expect(screen.getByText("Select some text to tag it.")).toBeInTheDocument();
    expect(tagButton("UNC Unclear")).toBeDisabled();

    // Start between "e" and its combining accent, end inside the family emoji:
    // both ends grow outward to whole graphemes.
    await select(pointAt(block, "e\u0301", 1), pointAt(block, family, 3));
    const start = source.text.indexOf("e\u0301");
    const end = source.text.indexOf(family) + family.length;
    const quote = source.text.slice(start, end);
    expect(quote).toBe(`e\u0301 serves ${family}`);
    expect(statusLine(`Selected: “${quote}”`)).toBeInTheDocument();

    // A selection somewhere else on the page leaves the pending range alone.
    const heading = screen.getByRole("heading", { name: "Assistant reply" });
    await select([textIn(heading), 0], [textIn(heading), 4]);
    expect(statusLine(`Selected: “${quote}”`)).toBeInTheDocument();

    await user.click(tagButton("UNC Unclear"));

    const added = createSpan(source, { start, end }, "unclear");
    expect(added.quote).toBe(quote);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(sortSpans([existing, added]));
    expect(screen.getByText(`Tagged “${quote}” as Unclear.`)).toBeInTheDocument();
    // The text selection is gone. Focus moved to the keyboard toggle, where
    // jsdom puts a collapsed selection.
    expect(keyboardToggle()).toHaveFocus();
    expect(document.getSelection()?.isCollapsed).toBe(true);
    expect(screen.getByText("Select some text to tag it.")).toBeInTheDocument();

    // A collapsed selection inside the text clears the pending range, and so does Clear selection.
    await select(pointAt(block, "Tickets"), pointAt(block, "Tickets", 7));
    expect(statusLine("Selected: “Tickets”")).toBeInTheDocument();
    await select(pointAt(block, "Tickets", 2), pointAt(block, "Tickets", 2));
    expect(screen.getByText("Select some text to tag it.")).toBeInTheDocument();

    await select(pointAt(block, "Tickets"), pointAt(block, "Tickets", 7));
    await user.click(screen.getByRole("button", { name: "Clear selection" }));
    expect(screen.getByText("Select some text to tag it.")).toBeInTheDocument();
    expect(tagButton("UNC Unclear")).toBeDisabled();
  });

  it("never puts decoration characters in a quote when the selection crosses a highlight", async () => {
    const user = userEvent.setup();
    const existing = spanOver("1990", "error");
    const onChange = vi.fn();
    const { container } = render(<Harness initial={[existing]} onChange={onChange} />);
    const block = textBlock(container);
    const decorationText = ["Factual error", "ERR", "(end of", "Unclear", "UNC"];

    // From inside the visible code, then the hidden end text, after the highlight, into the text after it.
    const mark = block.querySelector(`mark[data-span-id="${existing.id}"]`);
    const chip = mark!.nextElementSibling;
    const endText = chip!.nextElementSibling;
    await select(pointAt(block, "museum"), pointAt(block, "museum", 6));
    expect(statusLine("Selected: “museum”")).toBeInTheDocument();

    // A selection of decoration text alone selects no source text, so nothing is pending.
    await select([textIn(chip), 0], [textIn(endText), 4]);
    expect(screen.getByText("Select some text to tag it.")).toBeInTheDocument();

    await select([textIn(chip), 1], pointAt(block, ". Its", 5));
    expect(statusLine("Selected: “. Its”")).toBeInTheDocument();
    await select([textIn(endText), 3], pointAt(block, ". Its", 5));
    expect(statusLine("Selected: “. Its”")).toBeInTheDocument();
    await user.click(tagButton("UNC Unclear"));

    const after = createSpan(source, { start: existing.end, end: existing.end + 5 }, "unclear");
    expect(onChange).toHaveBeenLastCalledWith([existing, after]);

    // From the text before the highlight into its hidden label.
    const label = block.querySelector(`mark[data-span-id="${existing.id}"] [data-span-decoration]`);
    await select(pointAt(block, "opened"), [textIn(label), 4]);
    expect(statusLine("Selected: “opened in ”")).toBeInTheDocument();
    await user.click(tagButton("UNS Unsupported claim"));

    const before = createSpan(
      source,
      { start: source.text.indexOf("opened"), end: existing.start },
      "unsupported",
    );
    expect(onChange).toHaveBeenLastCalledWith([before, existing, after]);

    for (const [value] of onChange.mock.calls as [SpanAnnotatorValue][]) {
      for (const span of value) {
        expect(span.quote).toBe(source.text.slice(span.start, span.end));
        for (const text of decorationText) expect(span.quote).not.toContain(text);
      }
    }
  });

  it("clamps a selection that starts outside the text", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container } = render(<Harness onChange={onChange} />);
    const block = textBlock(container);

    // From inside the heading, which comes before the text.
    const heading = screen.getByRole("heading", { name: "Assistant reply" });
    await select([textIn(heading), 3], pointAt(block, "museum", 6));
    const end = source.text.indexOf("museum") + 6;
    expect(statusLine("Selected: “  The museum”")).toBeInTheDocument();
    await user.click(tagButton("UNC Unclear"));

    const first = createSpan(source, { start: 0, end }, "unclear");
    expect(first.quote).toBe("  The museum");
    expect(onChange).toHaveBeenLastCalledWith([first]);

    // Into the toolbar, which comes after the text: the end clamps to the text's length.
    // Across the whole text, the status line cuts the quote to 60 graphemes.
    const clear = screen.getByRole("button", { name: "Clear selection" });
    await select([textIn(heading), 0], [textIn(clear), 2]);
    const graphemes = Array.from(
      new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(source.text),
      ({ segment }) => segment,
    );
    expect(graphemes.length).toBeGreaterThan(60);
    expect(
      statusLine(`Selected: “${graphemes.slice(0, 60).join("")}…”`),
    ).toBeInTheDocument();
    expect(screen.getByText(overlapMessage)).toBeInTheDocument();

    await select(pointAt(block, "$5"), [textIn(clear), 2]);
    expect(statusLine("Selected: “$5.  ”")).toBeInTheDocument();
    await user.click(tagButton("ERR Factual error"));

    const last = createSpan(
      source,
      { start: source.text.indexOf("$5"), end: source.text.length },
      "error",
    );
    expect(last.quote).toBe("$5.  ");
    expect(onChange).toHaveBeenLastCalledWith([first, last]);
  });

  it("doesn't make a new Intl.Segmenter for each selection", async () => {
    const original = Object.getOwnPropertyDescriptor(Intl, "Segmenter");
    const Real = Intl.Segmenter;
    let made = 0;
    class Counting extends Real {
      constructor(...args: ConstructorParameters<typeof Intl.Segmenter>) {
        super(...args);
        made += 1;
      }
    }
    Object.defineProperty(Intl, "Segmenter", { value: Counting, configurable: true, writable: true });
    try {
      const { container } = render(<Harness />);
      const block = textBlock(container);
      await select(pointAt(block, "museum"), pointAt(block, "museum", 6));
      expect(statusLine("Selected: “museum”")).toBeInTheDocument();
      const afterFirst = made;

      // Each selection snaps to graphemes and shortens its quote for the status line.
      await select(pointAt(block, "opened"), pointAt(block, "opened", 6));
      await select(pointAt(block, "Tickets"), pointAt(block, "Tickets", 7));
      expect(statusLine("Selected: “Tickets”")).toBeInTheDocument();
      expect(made).toBe(afterFirst);
    } finally {
      if (original) Object.defineProperty(Intl, "Segmenter", original);
    }
    expect(Intl.Segmenter).toBe(Real);
  });

  it("refuses a selection that overlaps a span, and allows one that touches it", async () => {
    const user = userEvent.setup();
    const existing = spanOver("1990", "error");
    const onChange = vi.fn();
    const { container } = render(<Harness initial={[existing]} onChange={onChange} />);
    const block = textBlock(container);
    const quoteNode = () => textIn(block.querySelector(`mark[data-span-id="${existing.id}"]`));

    await select(pointAt(block, "opened"), [quoteNode(), 2]);
    expect(screen.getByText(overlapMessage)).toBeInTheDocument();
    for (const tag of tags) expect(tagButton(`${tag.code} ${tag.label}`)).toBeDisabled();

    // Ending exactly where the span starts touches it, which is allowed.
    await select(pointAt(block, "opened"), [quoteNode(), 0]);
    expect(screen.queryByText(overlapMessage)).not.toBeInTheDocument();
    expect(statusLine("Selected: “opened in ”")).toBeInTheDocument();
    await user.click(tagButton("UNC Unclear"));

    const before = createSpan(
      source,
      { start: source.text.indexOf("opened"), end: existing.start },
      "unclear",
    );
    expect(onChange).toHaveBeenLastCalledWith([before, existing]);

    // Starting exactly where the span ends touches it too.
    await select([quoteNode(), 4], pointAt(block, ". Its", 5));
    expect(screen.queryByText(overlapMessage)).not.toBeInTheDocument();
    await user.click(tagButton("UNS Unsupported claim"));

    const after = createSpan(source, { start: existing.end, end: existing.end + 5 }, "unsupported");
    expect(onChange).toHaveBeenLastCalledWith([before, existing, after]);
  });

  it("draws the keyboard textarea with the same input border as other controls", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: /select with the keyboard/i }));
    expect(screen.getByRole("textbox")).toHaveClass("border-input");
  });

  it("shows an alert, not a crash, when the source text isn't a string", () => {
    for (const bad of [undefined, null, 42]) {
      const { unmount } = render(<Harness source={{ ...source, text: bad as unknown as string }} />);
      expect(screen.getByRole("alert")).toHaveTextContent("The source text has to be a string.");
      unmount();
    }
  });

  it("shows span issues in an alert, draws no highlights and blocks submit", async () => {
    const user = userEvent.setup();
    const stale: Span = { ...spanOver("1990", "error"), revision: "r1" };
    const onSubmit = vi.fn();
    const onChange = vi.fn();
    const { container } = render(
      <Harness initial={[stale]} onSubmit={onSubmit} onChange={onChange} />,
    );
    const block = textBlock(container);

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("These spans can't be used:");
    expect(
      within(alert).getByText(
        describeSpanIssue({
          code: "stale-revision",
          spanId: stale.id,
          spanRevision: "r1",
          revision: "r2",
        }),
      ),
    ).toBeInTheDocument();
    expect(alert.compareDocumentPosition(block) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    expect(block.querySelector("mark")).toBeNull();
    expect(block.querySelector("[data-span-decoration]")).toBeNull();
    expect(block.textContent).toBe(source.text);

    await select(pointAt(block, "museum"), pointAt(block, "museum", 6));
    for (const tag of tags) expect(tagButton(`${tag.code} ${tag.label}`)).toBeDisabled();
    expect(screen.getByRole("button", { name: "Remove span 1, Factual error" })).toBeDisabled();
    expect(keyboardToggle()).toBeDisabled();
    expect(submit()).toBeDisabled();

    act(() => {
      theForm().requestSubmit();
    });
    await user.click(submit());
    expect(onSubmit).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("shows config issues and nothing else", () => {
    const broken: readonly SpanTag[] = [
      { id: "a", label: "First", code: "X", marker: "solid" },
      { id: "a", label: "Second", code: "X", marker: "dotted" },
    ];
    const { container } = render(<Harness tags={broken} initial={[spanOver("1990", "a")]} />);

    const root = screen.getByRole("form", { name: "Assistant reply" });
    const heading = screen.getByRole("heading", { name: "Assistant reply" });
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("This annotator can't be used:");
    expect(
      within(alert).getByText(describeSpanConfigIssue({ code: "duplicate-tag-id", tagId: "a" })),
    ).toBeInTheDocument();
    expect(
      within(alert).getByText(describeSpanConfigIssue({ code: "duplicate-tag-code", tagCode: "X" })),
    ).toBeInTheDocument();

    expect(root.textContent).toBe(`${heading.textContent}${alert.textContent}`);
    expect(container.querySelector("[data-span-text]")).toBeNull();
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });

  it("removes a span and moves focus to the next Remove button", async () => {
    const user = userEvent.setup();
    const museum = spanOver("museum", "unclear");
    const year = spanOver("1990", "error");
    const meals = spanOver("meals", "unsupported");
    const onChange = vi.fn();
    render(<Harness initial={[meals, museum, year]} onChange={onChange} />);

    const list = screen.getByRole("list", { name: "Tagged spans" });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent("UNC");
    expect(items[0]).toHaveTextContent("Unclear");
    expect(items[0]).toHaveTextContent("“museum”");

    await user.click(screen.getByRole("button", { name: "Remove span 1, Unclear" }));
    expect(onChange).toHaveBeenLastCalledWith([meals, year]);
    expect(screen.getByRole("button", { name: "Remove span 1, Factual error" })).toHaveFocus();
    expect(screen.getByText("Removed the Unclear span “museum”.")).toBeInTheDocument();

    // With no next item, focus goes to the previous one.
    await user.click(screen.getByRole("button", { name: "Remove span 2, Unsupported claim" }));
    expect(onChange).toHaveBeenLastCalledWith([year]);
    expect(screen.getByRole("button", { name: "Remove span 1, Factual error" })).toHaveFocus();

    // With no items left, focus goes to the heading.
    await user.click(screen.getByRole("button", { name: "Remove span 1, Factual error" }));
    expect(onChange).toHaveBeenLastCalledWith([]);
    expect(screen.getByRole("heading", { name: "Tagged spans" })).toHaveFocus();
    expect(screen.getByText("No spans tagged yet.")).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Tagged spans" })).not.toBeInTheDocument();
  });

  it("submits the decision once and keeps the value when the save fails", async () => {
    const user = userEvent.setup();
    const existing = spanOver("1990", "error");
    const failure = new Error("down");
    let reject: (error: unknown) => void = () => {};
    const onSubmit = vi
      .fn<(decision: unknown) => Promise<void>>()
      .mockImplementationOnce(() => new Promise<void>((_, fail) => (reject = fail)))
      .mockResolvedValueOnce(undefined);
    const onError = vi.fn();
    const onChange = vi.fn();
    render(
      <Harness initial={[existing]} onSubmit={onSubmit} onError={onError} onChange={onChange} />,
    );
    expect(screen.getByText("1 span tagged")).toBeInTheDocument();

    const form = theForm();
    submit().focus();
    act(() => {
      form.requestSubmit();
      form.requestSubmit();
    });
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith(getSpanAnnotatorDecision(source, tags, [existing]));
    // The payload as a backend would store it: each span names its source.
    expect(JSON.parse(JSON.stringify(onSubmit.mock.calls[0]?.[0]))).toEqual({
      sourceId: "reply-1",
      revision: "r2",
      spans: [
        {
          id: existing.id,
          sourceId: "reply-1",
          start: existing.start,
          end: existing.end,
          quote: "1990",
          revision: "r2",
          tagId: "error",
        },
      ],
    });
    expect(submit()).toHaveTextContent("Submitting...");
    expect(submit()).toBeDisabled();

    await act(async () => reject(failure));

    expect(await screen.findByRole("alert")).toHaveTextContent("Could not submit. Try again.");
    expect(onError).toHaveBeenCalledWith(failure);
    expect(onChange).not.toHaveBeenCalled();
    expect(
      within(screen.getByRole("list", { name: "Tagged spans" })).getAllByRole("listitem"),
    ).toHaveLength(1);
    expect(submit()).toHaveTextContent("Submit annotations");
    expect(submit()).toBeEnabled();
    expect(submit()).toHaveFocus();

    await user.click(submit());
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(2));
    expect(onSubmit).toHaveBeenLastCalledWith(getSpanAnnotatorDecision(source, tags, [existing]));
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
  });

  it("asks for a span when required, in form and embedded modes", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const { unmount } = render(<Harness required onSubmit={onSubmit} />);

    expect(screen.getByText("No spans tagged")).toBeInTheDocument();
    expect(screen.queryByText("Tag at least one span.")).not.toBeInTheDocument();
    await user.click(submit());

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Tag at least one span.");
    expect(submit().getAttribute("aria-describedby")?.split(" ")).toContain(alert.id);
    expect(onSubmit).not.toHaveBeenCalled();
    unmount();

    const embedded = (props: Partial<SpanAnnotatorProps>) =>
      ({
        mode: "embedded",
        source,
        tags,
        value: [],
        onValueChange: noop,
        ...props,
      }) as SpanAnnotatorProps;

    const { container, rerender } = render(<SpanAnnotator {...embedded({ required: true })} />);
    expect(container.querySelector("form")).toBeNull();
    expect(screen.getByRole("group", { name: "Assistant reply" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /submit/i })).not.toBeInTheDocument();
    expect(screen.queryByText("Tag at least one span.")).not.toBeInTheDocument();

    rerender(<SpanAnnotator {...embedded({ required: true, showValidation: true })} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Tag at least one span.");

    rerender(
      <SpanAnnotator
        {...embedded({ required: true, showValidation: true, value: [spanOver("1990", "error")] })}
      />,
    );
    expect(screen.queryByText("Tag at least one span.")).not.toBeInTheDocument();

    rerender(<SpanAnnotator {...embedded({ showValidation: true })} />);
    expect(screen.queryByText("Tag at least one span.")).not.toBeInTheDocument();
  });

  it("disables tagging, removal and submit when disabled", async () => {
    const { container } = render(<Harness initial={[spanOver("1990", "error")]} disabled />);
    const block = textBlock(container);

    await select(pointAt(block, "museum"), pointAt(block, "museum", 6));
    expect(statusLine("Selected: “museum”")).toBeInTheDocument();
    for (const tag of tags) expect(tagButton(`${tag.code} ${tag.label}`)).toBeDisabled();
    expect(screen.getByRole("button", { name: "Clear selection" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Remove span 1, Factual error" })).toBeDisabled();
    expect(keyboardToggle()).toBeDisabled();
    expect(submit()).toBeDisabled();
  });

  it("names each tag button by its visible code and its label", () => {
    const { container } = render(<Harness initial={[spanOver("1990", "error")]} />);

    for (const tag of tags) {
      const button = tagButton(`${tag.code} ${tag.label}`);
      expect(within(button).getByText(tag.code)).not.toHaveAttribute("aria-hidden");
    }
    // Chips that aren't part of a control stay hidden: the mark and the list item name the tag.
    const markChip = textBlock(container).querySelector("mark + [data-span-decoration]");
    expect(markChip).toHaveAttribute("aria-hidden", "true");
    const item = within(screen.getByRole("list", { name: "Tagged spans" })).getByRole("listitem");
    expect(within(item).getByText("ERR")).toHaveAttribute("aria-hidden", "true");
  });

  it("maps every range when the browser splits a selection around decorations", async () => {
    const existing = spanOver("1990", "error");
    const { container } = render(<Harness initial={[existing]} />);
    const block = textBlock(container);
    const heading = screen.getByRole("heading", { name: "Assistant reply" });

    const rangeOf = (start: [Node, number], end: [Node, number]) => {
      const range = document.createRange();
      range.setStart(...start);
      range.setEnd(...end);
      return range;
    };
    const [before] = pointAt(block, "opened");
    // Firefox splits a drag across user-select: none content into one range per side,
    // here with a third range outside the text, which is ignored.
    const ranges = [
      rangeOf([textIn(heading), 0], [textIn(heading), 4]),
      rangeOf(pointAt(block, "opened"), [before, before.nodeValue?.length ?? 0]),
      rangeOf(pointAt(block, ". Its"), pointAt(block, ". Its", 5)),
    ];
    const selection = document.getSelection();
    if (!selection) throw new Error("no selection");
    const rangeCount = vi.spyOn(selection, "rangeCount", "get").mockReturnValue(ranges.length);
    const getRangeAt = vi.spyOn(selection, "getRangeAt").mockImplementation((index) => {
      const range = ranges[index];
      if (!range) throw new Error(`no range ${index}`);
      return range;
    });
    try {
      act(() => {
        document.dispatchEvent(new Event("selectionchange"));
      });
    } finally {
      rangeCount.mockRestore();
      getRangeAt.mockRestore();
    }

    expect(statusLine("Selected: “opened in 1990. Its”")).toBeInTheDocument();
    expect(screen.getByText(overlapMessage)).toBeInTheDocument();
    for (const tag of tags) expect(tagButton(`${tag.code} ${tag.label}`)).toBeDisabled();
  });

  it("announces the submission outside the form, then success, and clears it on a value change", async () => {
    const user = userEvent.setup();
    let resolve: () => void = () => {};
    const onSubmit = vi.fn(() => new Promise<void>((done) => (resolve = done)));
    render(<Harness initial={[spanOver("1990", "error")]} onSubmit={onSubmit} />);

    await user.click(submit());
    const outcome = screen.getByText("Submitting annotations.");
    expect(outcome).toHaveAttribute("role", "status");
    expect(theForm().contains(outcome)).toBe(false);
    expect(screen.queryByText("Annotations submitted.")).not.toBeInTheDocument();

    await act(async () => resolve());
    expect(await screen.findByText("Annotations submitted.")).toBe(outcome);
    expect(screen.queryByText("Submitting annotations.")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Remove span 1, Factual error" }));
    expect(outcome).toBeEmptyDOMElement();
  });

  it("never claims success after a rejection", async () => {
    const user = userEvent.setup();
    render(
      <Harness
        initial={[spanOver("1990", "error")]}
        onSubmit={() => Promise.reject(new Error("down"))}
      />,
    );

    await user.click(submit());
    await screen.findByText("Could not submit. Try again.");
    expect(screen.queryByText("Annotations submitted.")).not.toBeInTheDocument();
    expect(screen.queryByText("Submitting annotations.")).not.toBeInTheDocument();
  });

  it("submits with Ctrl+Enter or Cmd+Enter in form mode, once per press", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const year = [spanOver("1990", "error")];
    render(<Harness initial={year} onSubmit={onSubmit} />);

    // From the keyboard textarea, where a plain Enter moves to the tag buttons instead.
    await user.click(keyboardToggle());
    const textarea = responseTextarea();
    await user.keyboard("{Control>}{Enter}{/Control}");
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith(getSpanAnnotatorDecision(source, tags, year));
    expect(await screen.findByText("Annotations submitted.")).toBeInTheDocument();
    expect(textarea).toHaveFocus();

    // A held key repeats, and the repeats don't submit again.
    let handled = true;
    await act(async () => {
      handled = fireEvent.keyDown(textarea, { key: "Enter", ctrlKey: true, repeat: true });
    });
    expect(handled).toBe(true);
    expect(onSubmit).toHaveBeenCalledTimes(1);

    // From the submit button, Cmd+Enter submits once: the button doesn't also press itself.
    act(() => submit().focus());
    await act(async () => {
      handled = fireEvent.keyDown(submit(), { key: "Enter", metaKey: true });
    });
    expect(handled).toBe(false);
    await user.keyboard("{Meta>}{Enter}{/Meta}");
    expect(onSubmit).toHaveBeenCalledTimes(3);
  });

  it("leaves Ctrl+Enter alone with Alt or Shift, while composing, once handled, and when submit is off", async () => {
    const onSubmit = vi.fn();
    const year = [spanOver("1990", "error")];
    const { rerender } = render(<Harness initial={year} onSubmit={onSubmit} />);
    const toggle = keyboardToggle();
    act(() => toggle.focus());

    const leftAlone = [
      { key: "Enter", ctrlKey: true, altKey: true },
      { key: "Enter", ctrlKey: true, shiftKey: true },
      { key: "Enter", metaKey: true, altKey: true },
      { key: "Enter", metaKey: true, shiftKey: true },
      { key: "Enter", ctrlKey: true, isComposing: true },
      // Safari reports the keydown that ends IME composition as 229.
      { key: "Enter", ctrlKey: true, keyCode: 229 },
      { key: "Enter", ctrlKey: true, repeat: true },
      { key: "Enter", metaKey: true, repeat: true },
    ];
    for (const init of leftAlone) {
      expect(fireEvent.keyDown(toggle, init), JSON.stringify(init)).toBe(true);
    }

    // A handler closer to the key already took it.
    const takeKey = (event: Event) => event.preventDefault();
    toggle.addEventListener("keydown", takeKey);
    fireEvent.keyDown(toggle, { key: "Enter", ctrlKey: true });
    toggle.removeEventListener("keydown", takeKey);

    // Submit is off while the annotator is disabled, and so is the shortcut.
    rerender(<Harness initial={year} onSubmit={onSubmit} disabled />);
    const listHeading = screen.getByRole("heading", { name: "Tagged spans" });
    expect(fireEvent.keyDown(listHeading, { key: "Enter", ctrlKey: true })).toBe(true);

    await act(async () => {});
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("has no Ctrl+Enter or Cmd+Enter shortcut in embedded mode", () => {
    const hostSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());
    render(
      <form aria-label="Host form" onSubmit={hostSubmit}>
        <SpanAnnotator
          mode="embedded"
          source={source}
          tags={tags}
          value={[spanOver("1990", "error")]}
          onValueChange={noop}
        />
      </form>,
    );
    fireEvent.click(keyboardToggle());
    const textarea = responseTextarea();
    expect(fireEvent.keyDown(textarea, { key: "Enter", ctrlKey: true })).toBe(true);
    expect(fireEvent.keyDown(textarea, { key: "Enter", metaKey: true })).toBe(true);
    expect(textarea).toHaveFocus();
    expect(hostSubmit).not.toHaveBeenCalled();
  });

  it("hides a failed submit's error while submitting is set, and shows it again once it clears", async () => {
    const user = userEvent.setup();
    const year = [spanOver("1990", "error")];
    const onSubmit = () => Promise.reject(new Error("down"));
    const { rerender } = render(<Harness initial={year} onSubmit={onSubmit} />);
    await user.click(submit());
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not submit. Try again.");

    // The consumer's own save is pending: pending wins over the earlier error.
    rerender(<Harness initial={year} onSubmit={onSubmit} submitting />);
    expect(submit()).toHaveTextContent("Submitting...");
    expect(submit()).toBeDisabled();
    expect(screen.getByText("Submitting annotations.")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByText("Could not submit. Try again.")).not.toBeInTheDocument();

    rerender(<Harness initial={year} onSubmit={onSubmit} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Could not submit. Try again.");
    expect(submit()).toHaveTextContent("Submit annotations");
  });

  it("announces a repeated message again, as a new node in the same live region", async () => {
    const user = userEvent.setup();
    render(<Harness source={{ ...source, text: "Paris is big. Paris is old." }} />);
    const region = screen
      .getAllByRole("status")
      .find((element) => element.classList.contains("sr-only"));
    if (!region) throw new Error("no announcement region");

    // What a screen reader is handed: each node added to the live region.
    const announced: string[] = [];
    const collect = (records: MutationRecord[]) => {
      for (const record of records) {
        for (const node of record.addedNodes) announced.push(node.textContent ?? "");
      }
    };
    const observer = new MutationObserver(collect);
    observer.observe(region, { childList: true, subtree: true, characterData: true });

    // The same quote with the same tag, twice: "Paris" at 0-5 and at 14-19.
    const message = "Tagged “Paris” as Factual error.";
    await user.click(keyboardToggle());
    const textarea = responseTextarea();
    selectInTextarea(textarea, 0, 5);
    await user.click(tagButton("ERR Factual error"));
    const first = screen.getByText(message);
    selectInTextarea(textarea, 14, 19);
    await user.click(tagButton("ERR Factual error"));
    const second = screen.getByText(message);
    expect(screen.getByText("2 spans tagged")).toBeInTheDocument();
    collect(observer.takeRecords());
    expect(announced).toEqual([message, message]);
    expect(second).not.toBe(first);
    expect(first).not.toBeInTheDocument();
    expect(region).toContainElement(second);

    // Two removals with the same label and quote are both announced too.
    const removed = "Removed the Factual error span “Paris”.";
    await user.click(screen.getByRole("button", { name: "Remove span 1, Factual error" }));
    await user.click(screen.getByRole("button", { name: "Remove span 1, Factual error" }));
    expect(screen.getByText("No spans tagged")).toBeInTheDocument();
    collect(observer.takeRecords());
    observer.disconnect();
    expect(announced).toEqual([message, message, removed, removed]);
    expect(region).toContainElement(screen.getByText(removed));
  });

  it("has no axe violations with spans, with issues and empty", async () => {
    const withSpans = render(
      <Harness initial={[spanOver("1990", "error"), spanOver("meals", "unclear")]} />,
    );
    const block = textBlock(withSpans.container);
    await select(pointAt(block, "museum"), pointAt(block, "museum", 6));
    expect(await axe(withSpans.container)).toHaveNoViolations();
    withSpans.unmount();

    const stale: Span = { ...spanOver("1990", "error"), revision: "r1" };
    const withIssues = render(<Harness initial={[stale]} />);
    expect(await axe(withIssues.container)).toHaveNoViolations();
    withIssues.unmount();

    const empty = render(<Harness source={{ ...source, text: "" }} />);
    expect(screen.getByText("Empty response")).toHaveClass("text-muted-foreground");
    expect(await axe(empty.container)).toHaveNoViolations();
  });

  it("switches to a read-only textarea holding the exact text and moves focus into it", async () => {
    const user = userEvent.setup();
    const { container } = render(<Harness initial={[spanOver("1990", "error")]} />);
    // The same font and size as the rendered text, with its whitespace kept.
    const shared = ["text-sm", "leading-7", "whitespace-pre-wrap"];
    expect(textBlock(container)).toHaveClass(...shared);

    // The label says the state, so the toggle has no aria-pressed.
    const toggle = keyboardToggle();
    expect(toggle).not.toHaveAttribute("aria-pressed");
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Select the whole sentence" }),
    ).not.toBeInTheDocument();

    await user.click(toggle);

    const textarea = responseTextarea();
    expect(textarea).toHaveFocus();
    // Read-only in code, not with readonly (see "SpanAnnotator keyboard textarea").
    expect(textarea).not.toHaveAttribute("readonly");
    expect(textarea).toHaveAttribute("aria-readonly", "true");
    // The markup holds the source text as given; the value the browser reports
    // turns every "\r\n" into "\n".
    expect(textarea.defaultValue).toBe(source.text);
    expect(textarea.value).toBe(source.text.replace(/\r\n|\r/g, "\n"));
    expect(textarea).toHaveClass(...shared, "resize-y");

    // A visible label and a visible description.
    const label = screen.getByText("Response text");
    expect(label.tagName).toBe("LABEL");
    expect(label).not.toHaveClass("sr-only");
    const hint = screen.getByText(keyboardHint);
    expect(hint).not.toHaveClass("sr-only");
    expect(textarea).toHaveAccessibleDescription(keyboardHint);

    // The rendered text and its highlights are gone; the list of spans stays.
    expect(container.querySelector("[data-span-text]")).toBeNull();
    expect(container.querySelector("mark")).toBeNull();
    expect(
      within(screen.getByRole("list", { name: "Tagged spans" })).getAllByRole("listitem"),
    ).toHaveLength(1);

    expect(toggle).toHaveAccessibleName("Done selecting");
    expect(toggle).not.toHaveAttribute("aria-pressed");
    expect(screen.getByRole("button", { name: "Select the whole sentence" })).toBeEnabled();

    // Pressing it again brings the rendered text back and keeps focus on the toggle.
    await user.click(toggle);
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(withoutDecorations(textBlock(container))).toBe(source.text);
    expect(toggle).toHaveAccessibleName("Select with the keyboard");
    expect(toggle).not.toHaveAttribute("aria-pressed");
    expect(toggle).toHaveFocus();
  });

  it("tags a keyboard selection with source offsets across CRLF", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    await user.click(keyboardToggle());
    const textarea = responseTextarea();
    const { value } = textarea;

    // From between "e" and its combining accent to inside the family emoji:
    // both ends grow outward to whole graphemes.
    selectInTextarea(textarea, value.indexOf("e\u0301") + 1, value.indexOf(family) + 3);
    const snapped = `e\u0301 serves ${family}`;
    expect(statusLine(`Selected: “${snapped}”`)).toBeInTheDocument();

    // A collapsed selection clears the pending range.
    selectInTextarea(textarea, value.indexOf("serves"), value.indexOf("serves"));
    expect(screen.getByText("Select some text to tag it.")).toBeInTheDocument();
    expect(tagButton("UNS Unsupported claim")).toBeDisabled();

    // Clear selection collapses the textarea's selection too, so focusing the
    // textarea again doesn't bring the cleared range back.
    selectInTextarea(textarea, value.indexOf("serves"), value.indexOf("serves") + 6);
    expect(statusLine("Selected: “serves”")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Clear selection" }));
    expect(screen.getByText("Select some text to tag it.")).toBeInTheDocument();
    expect(textarea.selectionStart).toBe(textarea.selectionEnd);
    fireEvent.select(textarea);
    expect(screen.getByText("Select some text to tag it.")).toBeInTheDocument();

    // "meals.\r\n\tTickets" in the source is "meals.\n\tTickets" in the textarea.
    const start = value.indexOf("meals.");
    const end = value.indexOf("Tickets") + "Tickets".length;
    expect(value.slice(start, end)).toBe("meals.\n\tTickets");
    selectInTextarea(textarea, start, end);

    const sourceStart = source.text.indexOf("meals.");
    const sourceEnd = source.text.indexOf("Tickets") + "Tickets".length;
    const quote = source.text.slice(sourceStart, sourceEnd);
    expect(quote).toBe("meals.\r\n\tTickets");
    expect(sourceStart).toBe(start);
    expect(sourceEnd).toBe(end + 1);
    expect(statusLine(`Selected: “${quote}”`)).toBeInTheDocument();

    // Enter moves to the first tag button, and Enter there tags.
    expect(fireEvent.keyDown(textarea, { key: "Enter" })).toBe(false);
    expect(tagButton("UNS Unsupported claim")).toHaveFocus();
    await user.keyboard("{Enter}");

    const added = createSpan(source, { start: sourceStart, end: sourceEnd }, "unsupported");
    expect(added.quote).toBe(quote);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith([added]);
    expect(screen.getByText(`Tagged “${quote}” as Unsupported claim.`, exact)).toBeInTheDocument();
  });

  it("selects the whole sentence around the caret", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    await user.click(keyboardToggle());
    const textarea = responseTextarea();
    const { value } = textarea;

    // The caret sits inside the second sentence, which ends after "\r\n".
    const caret = value.indexOf("serves");
    selectInTextarea(textarea, caret, caret);
    await user.click(screen.getByRole("button", { name: "Select the whole sentence" }));

    expect(textarea).toHaveFocus();
    expect(textarea.selectionStart).toBe(value.indexOf("Its"));
    expect(textarea.selectionEnd).toBe(value.indexOf("\tTickets"));

    const start = source.text.indexOf("Its");
    const end = source.text.indexOf("\tTickets");
    const quote = source.text.slice(start, end);
    expect(quote).toBe(`Its cafe\u0301 serves ${family} meals.\r\n`);
    expect(statusLine(`Selected: “${quote}”`)).toBeInTheDocument();

    fireEvent.keyDown(textarea, { key: "Enter" });
    await user.keyboard("{Enter}");
    expect(onChange).toHaveBeenLastCalledWith([createSpan(source, { start, end }, "unsupported")]);

    // With the caret at the very start, it's the first sentence, leading spaces and all.
    selectInTextarea(textarea, 0, 0);
    await user.click(screen.getByRole("button", { name: "Select the whole sentence" }));
    expect(statusLine("Selected: “  The museum opened in 1990. ”")).toBeInTheDocument();
    expect(textarea.selectionStart).toBe(0);
    expect(textarea.selectionEnd).toBe(value.indexOf("Its"));
  });

  it("leaves Shift+Enter, Alt+Enter and composing Enter alone", () => {
    render(<Harness />);
    fireEvent.click(keyboardToggle());
    const textarea = responseTextarea();
    selectInTextarea(textarea, 2, 5);
    expect(statusLine("Selected: “The”")).toBeInTheDocument();

    // Ctrl+Enter and Cmd+Enter are the form's submit shortcut, tested above;
    // in embedded mode they are left alone too.
    const leftAlone = [
      { key: "Enter", shiftKey: true },
      { key: "Enter", altKey: true },
      { key: "Enter", isComposing: true },
      { key: "Escape", isComposing: true },
      { key: "Process" },
      // Safari reports the keydown that ends IME composition as 229.
      { key: "Enter", keyCode: 229 },
      // No other key is handled.
      { key: "a" },
      { key: " " },
      { key: "Tab" },
      { key: "ArrowRight", shiftKey: true },
      { key: "a", ctrlKey: true },
    ];
    for (const init of leftAlone) {
      expect(fireEvent.keyDown(textarea, init), JSON.stringify(init)).toBe(true);
      expect(textarea).toHaveFocus();
    }
    expect(responseTextarea()).toBe(textarea);

    // A plain Enter with a taggable range is handled.
    expect(fireEvent.keyDown(textarea, { key: "Enter" })).toBe(false);
    expect(tagButton("UNS Unsupported claim")).toHaveFocus();
  });

  it("returns focus to the textarea after tagging, and to the toggle on Escape", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    await user.click(keyboardToggle());
    const textarea = responseTextarea();
    const { value } = textarea;

    // "Tickets" comes after the "\r\n", so its textarea offsets are one less than its source offsets.
    const start = value.indexOf("Tickets");
    const end = start + "Tickets".length;
    selectInTextarea(textarea, start, end);

    fireEvent.keyDown(textarea, { key: "Enter" });
    expect(tagButton("UNS Unsupported claim")).toHaveFocus();

    // Escape on a tag button goes back to the textarea, keeping the selection.
    await user.keyboard("{Escape}");
    expect(textarea).toHaveFocus();
    expect(textarea.selectionStart).toBe(start);
    expect(textarea.selectionEnd).toBe(end);
    expect(statusLine("Selected: “Tickets”")).toBeInTheDocument();

    fireEvent.keyDown(textarea, { key: "Enter" });
    await user.tab();
    expect(tagButton("ERR Factual error")).toHaveFocus();
    await user.keyboard("{Enter}");

    const sourceStart = source.text.indexOf("Tickets");
    const added = createSpan(
      source,
      { start: sourceStart, end: sourceStart + "Tickets".length },
      "error",
    );
    expect(onChange).toHaveBeenLastCalledWith([added]);
    expect(screen.getByText("Tagged “Tickets” as Factual error.")).toBeInTheDocument();

    // Back in the textarea, with the caret at the span's end.
    expect(textarea).toHaveFocus();
    expect(textarea.selectionStart).toBe(end);
    expect(textarea.selectionEnd).toBe(end);
    expect(screen.getByText("Select some text to tag it.")).toBeInTheDocument();

    // A selection that overlaps the new span can't be tagged, so Enter stays put.
    selectInTextarea(textarea, start - 2, start + 2);
    expect(screen.getByText(overlapMessage)).toBeInTheDocument();
    expect(fireEvent.keyDown(textarea, { key: "Enter" })).toBe(true);
    expect(textarea).toHaveFocus();

    // Escape in the textarea leaves keyboard mode and returns focus to the toggle.
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(keyboardToggle()).toHaveFocus();
    expect(keyboardToggle()).toHaveAccessibleName("Select with the keyboard");
  });

  it("moves focus to the keyboard toggle after tagging from a focused tag button", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container } = render(<Harness onChange={onChange} />);
    const block = textBlock(container);

    await select(pointAt(block, "museum"), pointAt(block, "museum", 6));
    act(() => tagButton("UNC Unclear").focus());
    await user.keyboard("{Enter}");

    const museum = spanOver("museum", "unclear");
    expect(onChange).toHaveBeenLastCalledWith([museum]);
    expect(tagButton("UNC Unclear")).toBeDisabled();
    expect(keyboardToggle()).toHaveFocus();

    // Where a click doesn't focus the button (Safari), focus stays where it was.
    await select(pointAt(block, "Tickets"), pointAt(block, "Tickets", 7));
    act(() => keyboardToggle().blur());
    expect(document.body).toHaveFocus();
    fireEvent.click(tagButton("ERR Factual error"));
    expect(onChange).toHaveBeenLastCalledWith([museum, spanOver("Tickets", "error")]);
    expect(document.body).toHaveFocus();
  });

  it("keeps keyboard selection working without the sentence button when Intl.Segmenter is missing", async () => {
    const original = Object.getOwnPropertyDescriptor(Intl, "Segmenter");
    Object.defineProperty(Intl, "Segmenter", { value: undefined, configurable: true, writable: true });
    try {
      const user = userEvent.setup();
      const onChange = vi.fn();
      render(<Harness onChange={onChange} />);
      const toggle = keyboardToggle();
      await user.click(toggle);
      expect(toggle).toHaveAccessibleName("Done selecting");
      expect(
        screen.queryByRole("button", { name: "Select the whole sentence" }),
      ).not.toBeInTheDocument();

      const textarea = responseTextarea();
      const start = textarea.value.indexOf("Tickets");
      selectInTextarea(textarea, start, start + "Tickets".length);
      expect(statusLine("Selected: “Tickets”")).toBeInTheDocument();
      fireEvent.keyDown(textarea, { key: "Enter" });
      await user.keyboard("{Enter}");
      expect(onChange).toHaveBeenLastCalledWith([spanOver("Tickets", "unsupported")]);
    } finally {
      if (original) Object.defineProperty(Intl, "Segmenter", original);
    }
    expect(typeof Intl.Segmenter).toBe("function");
  });

  it("leaves keyboard mode when the annotator becomes disabled, invalid or empty", () => {
    const year = spanOver("1990", "error");
    const { rerender, unmount } = render(<Harness initial={[year]} />);
    const enter = () => {
      fireEvent.click(keyboardToggle());
      expect(responseTextarea()).toHaveFocus();
    };

    enter();
    rerender(<Harness initial={[year]} disabled />);
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(keyboardToggle()).toBeDisabled();
    expect(keyboardToggle()).toHaveAccessibleName("Select with the keyboard");
    // It stays off once the annotator is enabled again.
    rerender(<Harness initial={[year]} />);
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(keyboardToggle()).toBeEnabled();

    // A text that no longer matches the existing span makes it invalid. The
    // revision stays the same: a new source or revision ends keyboard mode on
    // its own (see "SpanAnnotator when the source changes").
    enter();
    rerender(
      <Harness initial={[year]} source={{ ...source, text: source.text.replace("1990", "1991") }} />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("These spans can't be used:");
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(keyboardToggle()).toBeDisabled();

    // A new text in the same revision replaces the textarea's text, and
    // keyboard mode stays on.
    unmount();
    const next = render(<Harness />);
    enter();
    const other: SpanSource = { ...source, text: "A new reply.\r\nOn two lines." };
    next.rerender(<Harness source={other} />);
    expect(responseTextarea().defaultValue).toBe(other.text);
    expect(responseTextarea().value).toBe("A new reply.\nOn two lines.");

    // An empty response has nothing to select.
    next.rerender(<Harness source={{ ...other, text: "" }} />);
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.getByText("Empty response")).toBeInTheDocument();
    expect(keyboardToggle()).toBeDisabled();
  });

  it("doesn't let a held Enter press a tag button", async () => {
    const onChange = vi.fn();
    const { container } = render(<Harness onChange={onChange} />);

    // Keyboard mode: Enter in the textarea moves focus to the first tag button,
    // where the key's auto-repeat would land.
    fireEvent.click(keyboardToggle());
    const textarea = responseTextarea();
    selectInTextarea(textarea, 2, 5);
    // A repeat in the textarea is left alone: not handled, and focus stays put.
    expect(fireEvent.keyDown(textarea, { key: "Enter", repeat: true })).toBe(true);
    expect(textarea).toHaveFocus();
    expect(fireEvent.keyDown(textarea, { key: "Enter" })).toBe(false);
    const first = tagButton("UNS Unsupported claim");
    expect(first).toHaveFocus();
    expect(first).toBeEnabled();

    expect(fireEvent.keyDown(first, { key: "Enter", repeat: true })).toBe(false);
    expect(fireEvent.keyDown(first, { key: "Enter" })).toBe(true);
    expect(first).toHaveFocus();
    expect(onChange).not.toHaveBeenCalled();
    expect(statusLine("Selected: “The”")).toBeInTheDocument();

    // Mouse mode too.
    fireEvent.keyDown(textarea, { key: "Escape" });
    await select(pointAt(textBlock(container), "museum"), pointAt(textBlock(container), "museum", 6));
    const unclear = tagButton("UNC Unclear");
    act(() => unclear.focus());
    expect(fireEvent.keyDown(unclear, { key: "Enter", repeat: true })).toBe(false);
    expect(fireEvent.keyDown(unclear, { key: "Enter" })).toBe(true);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("has no axe violations in keyboard mode", async () => {
    const { container } = render(
      <Harness initial={[spanOver("1990", "error"), spanOver("meals", "unclear")]} />,
    );
    fireEvent.click(keyboardToggle());
    selectInTextarea(responseTextarea(), 2, 5);
    expect(statusLine("Selected: “The”")).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("gives a new span a free id when its positional id is already taken", async () => {
    const user = userEvent.setup();
    // The consumer kept the id "0-10" when this span moved to offsets 20 to 30.
    const moved: Span = { ...createSpan(source, { start: 20, end: 30 }, "error"), id: "0-10" };
    const onChange = vi.fn();
    const { container } = render(<Harness initial={[moved]} onChange={onChange} />);
    const block = textBlock(container);

    await select(pointAt(block, "  The museum"), pointAt(block, "  The museum", 10));
    expect(statusLine("Selected: “  The muse”")).toBeInTheDocument();
    await user.click(tagButton("UNC Unclear"));

    expect(onChange).toHaveBeenCalledTimes(1);
    const [next] = onChange.mock.calls[0] as [SpanAnnotatorValue];
    expect(next.map((span) => span.id)).toEqual(["0-10-2", "0-10"]);
    expect(next[0]).toEqual({
      ...createSpan(source, { start: 0, end: 10 }, "unclear"),
      id: "0-10-2",
    });
    expect(validateSpans(source, tags, next)).toEqual([]);

    // Nothing is locked: no alert, and removing and submitting still work.
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove span 1, Unclear" })).toBeEnabled();
    expect(submit()).toBeEnabled();
  });

  it("moves focus from Clear selection to the keyboard toggle", async () => {
    const user = userEvent.setup();
    const { container } = render(<Harness />);
    const block = textBlock(container);
    const clear = () => screen.getByRole("button", { name: "Clear selection" });

    await select(pointAt(block, "museum"), pointAt(block, "museum", 6));
    await user.click(clear());
    expect(screen.getByText("Select some text to tag it.")).toBeInTheDocument();
    expect(clear()).toBeDisabled();
    expect(keyboardToggle()).toHaveFocus();

    // Where focus wasn't on the button (Safari doesn't focus a clicked button), it stays put.
    await select(pointAt(block, "museum"), pointAt(block, "museum", 6));
    act(() => submit().focus());
    fireEvent.click(clear());
    expect(screen.getByText("Select some text to tag it.")).toBeInTheDocument();
    expect(submit()).toHaveFocus();
  });

  it("moves focus from Clear selection to the Tagged spans heading while spans are invalid", async () => {
    const user = userEvent.setup();
    const stale: Span = { ...spanOver("1990", "error"), revision: "r1" };
    const { container } = render(<Harness initial={[stale]} />);
    const block = textBlock(container);

    await select(pointAt(block, "museum"), pointAt(block, "museum", 6));
    expect(keyboardToggle()).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Clear selection" }));
    expect(screen.getByRole("heading", { name: "Tagged spans" })).toHaveFocus();
  });

  it("announces a selection once it settles, not each step of it", async () => {
    const user = userEvent.setup();
    const { container } = render(<Harness initial={[spanOver("1990", "error")]} />);
    const announced: string[] = [];
    const collect = (records: MutationRecord[]) => {
      for (const { target, addedNodes } of records) {
        const element = target instanceof Element ? target : target.parentElement;
        if (!element?.closest('[role="status"]')) continue;
        if (target instanceof Text) announced.push(target.data);
        for (const node of addedNodes) announced.push(node.textContent ?? "");
      }
    };
    const observer = new MutationObserver(collect);
    observer.observe(container, { childList: true, subtree: true, characterData: true });

    await user.click(keyboardToggle());
    const textarea = responseTextarea();
    for (const end of [3, 4, 5]) selectInTextarea(textarea, 2, end);
    expect(statusLine("Selected: “The”")).toBeInTheDocument();
    await screen.findByText("Selected “The”.");
    collect(observer.takeRecords());
    expect(announced).toEqual(["Selected “The”."]);

    // An overlap turns the tag buttons off, so the reason is announced too.
    const start = textarea.value.indexOf("1990");
    selectInTextarea(textarea, start, start + 4);
    await screen.findByText(
      "Selected “1990”. This overlaps a tagged span. Remove that span first, or change the selection.",
    );

    await user.click(screen.getByRole("button", { name: "Clear selection" }));
    expect(screen.getByText("Selection cleared.").closest('[role="status"]')).not.toBeNull();
    expect(screen.queryByText(/^Selected “/)).not.toBeInTheDocument();
    observer.disconnect();
  });

  describe("with a selection that hasn't settled", () => {
    const settled = () => screen.queryByText(/^Selected “/)?.textContent ?? null;
    const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

    beforeEach(() => {
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it("waits again when the selection comes back to the last one announced", () => {
      render(<Harness />);
      fireEvent.click(keyboardToggle());
      const textarea = responseTextarea();
      selectInTextarea(textarea, 2, 5);
      wait(499);
      expect(settled()).toBeNull();
      wait(1);
      expect(settled()).toBe("Selected “The”.");

      selectInTextarea(textarea, 2, 4);
      expect(settled()).toBeNull();
      selectInTextarea(textarea, 2, 5);
      wait(499);
      expect(settled()).toBeNull();
      wait(1);
      expect(settled()).toBe("Selected “The”.");
    });

    it("waits again for the same range of a new response", () => {
      const { rerender } = render(<Harness />);
      fireEvent.click(keyboardToggle());
      selectInTextarea(responseTextarea(), 2, 5);
      wait(500);
      expect(settled()).toBe("Selected “The”.");

      rerender(<Harness source={{ ...source, id: "another-response" }} />);
      fireEvent.click(keyboardToggle());
      selectInTextarea(responseTextarea(), 2, 5);
      expect(settled()).toBeNull();
      wait(500);
      expect(settled()).toBe("Selected “The”.");
    });

    it("doesn't announce a selection that is tagged first", () => {
      render(<Harness />);
      fireEvent.click(keyboardToggle());
      selectInTextarea(responseTextarea(), 2, 5);
      wait(400);
      fireEvent.click(tagButton("ERR Factual error"));
      wait(1000);
      expect(settled()).toBeNull();
      expect(screen.getByText("Tagged “The” as Factual error.")).toBeInTheDocument();
    });

    it("keeps a removal announced while the selection settles", () => {
      render(<Harness initial={[spanOver("1990", "error")]} />);
      fireEvent.click(keyboardToggle());
      selectInTextarea(responseTextarea(), 2, 5);
      wait(400);
      fireEvent.click(screen.getByRole("button", { name: "Remove span 1, Factual error" }));
      wait(500);
      expect(settled()).toBe("Selected “The”.");
      expect(screen.getByText("Removed the Factual error span “1990”.")).toBeInTheDocument();
    });

    it("drops the last message once a new selection is announced", () => {
      render(<Harness />);
      fireEvent.click(keyboardToggle());
      selectInTextarea(responseTextarea(), 2, 5);
      fireEvent.click(screen.getByRole("button", { name: "Clear selection" }));
      expect(screen.getByText("Selection cleared.")).toBeInTheDocument();
      selectInTextarea(responseTextarea(), 2, 4);
      wait(500);
      expect(settled()).toBe("Selected “Th”.");
      expect(screen.queryByText("Selection cleared.")).not.toBeInTheDocument();
    });
  });

  it("moves focus from Clear selection back to the textarea in keyboard mode", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(keyboardToggle());
    const textarea = responseTextarea();
    const clear = () => screen.getByRole("button", { name: "Clear selection" });

    // "Tickets" comes after the "\r\n", so its textarea offset is one less than its source offset.
    const start = textarea.value.indexOf("Tickets");
    expect(source.text.indexOf("Tickets")).toBe(start + 1);
    selectInTextarea(textarea, start, start + "Tickets".length);
    expect(statusLine("Selected: “Tickets”")).toBeInTheDocument();
    await user.click(clear());

    expect(screen.getByText("Select some text to tag it.")).toBeInTheDocument();
    expect(textarea).toHaveFocus();
    // Collapsed, with the caret where the selection started.
    expect(textarea.selectionStart).toBe(start);
    expect(textarea.selectionEnd).toBe(start);

    // Where focus wasn't on the button, it stays put.
    selectInTextarea(textarea, start, start + "Tickets".length);
    act(() => submit().focus());
    fireEvent.click(clear());
    expect(screen.getByText("Select some text to tag it.")).toBeInTheDocument();
    expect(submit()).toHaveFocus();
  });

  it("lets the text set its own direction, and keeps tag text out of it", async () => {
    const user = userEvent.setup();
    const { container } = render(<Harness initial={[spanOver("1990", "error")]} />);
    const block = textBlock(container);
    expect(block).toHaveAttribute("dir", "auto");

    // The auto-direction algorithm skips elements with a dir of their own, so
    // a hidden label or a code never decides the text's direction.
    const decorations = block.querySelectorAll("[data-span-decoration]");
    expect(decorations).toHaveLength(3);
    decorations.forEach((decoration) => expect(decoration).toHaveAttribute("dir", "auto"));

    // Quotes in the status line and the span list are isolated in bdi elements.
    await select(pointAt(block, "museum"), pointAt(block, "museum", 6));
    const status = statusLine("Selected: “museum”");
    expect(within(status).getByText("museum").tagName).toBe("BDI");
    const item = within(screen.getByRole("list", { name: "Tagged spans" })).getByRole("listitem");
    expect(within(item).getByText("1990").tagName).toBe("BDI");
    expect(item).toHaveTextContent("“1990”");

    await user.click(keyboardToggle());
    expect(responseTextarea()).toHaveAttribute("dir", "auto");
  });

  it("keeps decoration text out of quotes in a right-to-left response with a span at offset 0", async () => {
    const user = userEvent.setup();
    // Invented Hebrew test text: "This answer was invented for the test. It has no real facts."
    const hebrew: SpanSource = {
      id: "reply-he",
      revision: "r1",
      label: "Hebrew reply",
      text: "התשובה הזאת הומצאה לבדיקה. אין בה עובדות אמיתיות.",
    };
    const first = createSpan(hebrew, { start: 0, end: "התשובה".length }, "unclear");
    const onChange = vi.fn();
    const { container } = render(
      <Harness source={hebrew} initial={[first]} onChange={onChange} />,
    );
    const block = textBlock(container);
    expect(block).toHaveAttribute("dir", "auto");
    expect(withoutDecorations(block)).toBe(hebrew.text);

    // The span's hidden "Unclear: " label is the block's first text, ahead of
    // the Hebrew. Its own dir keeps it out of the block's direction.
    const mark = block.querySelector(`mark[data-span-id="${first.id}"]`);
    expect(block.firstElementChild).toBe(mark);
    const label = mark!.firstElementChild;
    expect(label!.textContent).toBe("Unclear: ");
    expect(label).toHaveAttribute("dir", "auto");
    const chip = mark!.nextElementSibling;
    const endText = chip!.nextElementSibling;
    expect(chip).toHaveAttribute("dir", "auto");
    expect(endText).toHaveAttribute("dir", "auto");

    const item = within(screen.getByRole("list", { name: "Tagged spans" })).getByRole("listitem");
    expect(within(item).getByText(first.quote).tagName).toBe("BDI");

    // From inside the hidden end text to the end of the first sentence.
    const end = hebrew.text.indexOf(" אין");
    const quote = hebrew.text.slice(first.end, end);
    await select([textIn(endText), 2], pointAt(block, " אין"));
    const status = statusLine(`Selected: “${quote}”`);
    expect(within(status).getByText(quote, exact).tagName).toBe("BDI");
    await user.click(tagButton("ERR Factual error"));

    const added = createSpan(hebrew, { start: first.end, end }, "error");
    expect(onChange).toHaveBeenLastCalledWith([first, added]);
    for (const span of [first, added]) {
      expect(span.quote).toBe(hebrew.text.slice(span.start, span.end));
      for (const text of ["Unclear", "UNC", "ERR", "(end of"]) {
        expect(span.quote).not.toContain(text);
      }
    }
  });

  it("treats a selection that can't be compared with the text, as in another shadow root, as outside it", async () => {
    const { container } = render(<Harness />);
    const block = textBlock(container);
    await select(pointAt(block, "museum"), pointAt(block, "museum", 6));
    expect(statusLine("Selected: “museum”")).toBeInTheDocument();

    // comparePoint throws when the point is in a different tree from the text block.
    const errors: unknown[] = [];
    const onError = (event: ErrorEvent) => {
      errors.push(event.error);
      event.preventDefault();
    };
    window.addEventListener("error", onError);
    const comparePoint = vi.spyOn(Range.prototype, "comparePoint").mockImplementation(() => {
      throw new DOMException("The points are in different trees.", "WrongDocumentError");
    });
    try {
      await select(pointAt(block, "Tickets"), pointAt(block, "Tickets", 7));
      expect(comparePoint).toHaveBeenCalled();
    } finally {
      comparePoint.mockRestore();
      window.removeEventListener("error", onError);
    }

    expect(errors).toEqual([]);
    // The pending range is left alone.
    expect(statusLine("Selected: “museum”")).toBeInTheDocument();
  });
});

describe("SpanAnnotator when the source changes", () => {
  // Another response with exactly the same text, as two models can give.
  const twin: SpanSource = { ...source, id: "reply-2", label: "Assistant reply" };
  const other: SpanSource = { ...source, id: "reply-3", text: "A different reply. It has two sentences." };

  /** A consumer that keeps spans per source and revision, as the docs advise. */
  function PerSource({ current }: { current: SpanSource }) {
    const [values, setValues] = useState<ReadonlyMap<string, SpanAnnotatorValue>>(new Map());
    const key = JSON.stringify([current.id, current.revision]);
    return (
      <>
        <p>Notes above the response.</p>
        <SpanAnnotator
          source={current}
          tags={tags}
          value={values.get(key) ?? []}
          onValueChange={(next) => setValues((map) => new Map(map).set(key, next))}
          onSubmit={noop}
        />
        <button type="button">Outside</button>
        <p>Notes in another panel.</p>
      </>
    );
  }

  const anySelected = () =>
    screen.queryByText(
      (_, element) => element?.tagName === "P" && (element.textContent ?? "").startsWith("Selected:"),
    );

  function expectNothingPending() {
    expect(anySelected()).not.toBeInTheDocument();
    expect(screen.getByText("Select some text to tag it.")).toBeInTheDocument();
    for (const tag of tags) expect(tagButton(`${tag.code} ${tag.label}`)).toBeDisabled();
    expect(screen.getByRole("button", { name: "Clear selection" })).toBeDisabled();
  }

  async function selectMuseum(container: HTMLElement) {
    const block = textBlock(container);
    await select(pointAt(block, "museum"), pointAt(block, "museum", 6));
    expect(statusLine("Selected: “museum”")).toBeInTheDocument();
  }

  it("drops the selection on a response with the same text but another id", async () => {
    const { container, rerender } = render(<PerSource current={source} />);
    await selectMuseum(container);

    rerender(<PerSource current={twin} />);
    expect(withoutDecorations(textBlock(container))).toBe(twin.text);
    expectNothingPending();
  });

  it("drops the selection when the revision changes, even with the same id and text", async () => {
    const { container, rerender } = render(<PerSource current={source} />);
    await selectMuseum(container);

    rerender(<PerSource current={{ ...source, revision: "r3" }} />);
    expectNothingPending();
  });

  it("drops the selection when the text changes, and doesn't bring it back when the text returns", async () => {
    const corrected = { ...source, text: source.text.replace("1990", "1991") };
    const { container, rerender } = render(<PerSource current={source} />);
    await selectMuseum(container);

    // The same id and revision throughout; only the text changes.
    rerender(<PerSource current={corrected} />);
    expectNothingPending();
    rerender(<PerSource current={source} />);
    expect(withoutDecorations(textBlock(container))).toBe(source.text);
    expectNothingPending();
  });

  it("clears the page selection in the text, so a later selectionchange can't bring it back", async () => {
    const { container, rerender } = render(<PerSource current={source} />);
    await selectMuseum(container);

    // The text is the same, so React keeps the text node the selection is in.
    rerender(<PerSource current={twin} />);
    await act(async () => {
      document.dispatchEvent(new Event("selectionchange"));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expectNothingPending();

    const selection = document.getSelection();
    if (!selection) throw new Error("no selection");
    const block = textBlock(container);
    for (let index = 0; index < selection.rangeCount; index += 1) {
      expect(selection.getRangeAt(index).intersectsNode(block)).toBe(false);
    }
    expect(selection.toString()).toBe("");
  });

  it("clears a selection that runs out of the text or into it", async () => {
    const { container, rerender } = render(<PerSource current={source} />);
    const above = textIn(screen.getByText("Notes above the response."));
    const below = textIn(screen.getByText("Notes in another panel."));

    // From "museum" out of the text, into the notes below it.
    await select(pointAt(textBlock(container), "museum"), [below, 5]);
    expect(anySelected()).toBeInTheDocument();
    rerender(<PerSource current={twin} />);
    expect(document.getSelection()?.toString()).toBe("");
    expectNothingPending();

    // From the notes above into the text, up to the end of "museum".
    await select([above, 0], pointAt(textBlock(container), "museum", 6));
    expect(anySelected()).toBeInTheDocument();
    rerender(<PerSource current={source} />);
    expect(document.getSelection()?.toString()).toBe("");
    expectNothingPending();
  });

  it("leaves a selection elsewhere on the page alone", async () => {
    const { rerender } = render(<PerSource current={source} />);
    const notes = textIn(screen.getByText("Notes in another panel."));
    await select([notes, 0], [notes, 5]);

    rerender(<PerSource current={twin} />);
    expect(document.getSelection()?.toString()).toBe("Notes");
    expectNothingPending();
  });

  it("doesn't bring the selection back on returning to the first response", async () => {
    const { container, rerender } = render(<PerSource current={source} />);
    await selectMuseum(container);

    rerender(<PerSource current={other} />);
    expectNothingPending();
    rerender(<PerSource current={source} />);
    expectNothingPending();

    // The same with two responses whose text is the same.
    await selectMuseum(container);
    rerender(<PerSource current={twin} />);
    rerender(<PerSource current={source} />);
    expectNothingPending();
  });

  it("leaves keyboard mode and moves focus from the textarea to the toggle", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<PerSource current={source} />);
    await user.click(keyboardToggle());
    const textarea = responseTextarea();
    expect(textarea).toHaveFocus();
    selectInTextarea(textarea, 2, 5);
    expect(statusLine("Selected: “The”")).toBeInTheDocument();

    rerender(<PerSource current={twin} />);
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Done selecting" })).not.toBeInTheDocument();
    expect(keyboardToggle()).toHaveAccessibleName("Select with the keyboard");
    expect(document.activeElement).toBe(keyboardToggle());
    expectNothingPending();

    // Turning keyboard mode on again starts with a caret at the start, not the old range.
    await user.click(keyboardToggle());
    expect(responseTextarea().selectionStart).toBe(0);
    expect(responseTextarea().selectionEnd).toBe(0);
  });

  it("moves focus to the Tagged spans heading when the toggle can't take it", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<PerSource current={source} />);
    await user.click(keyboardToggle());
    expect(responseTextarea()).toHaveFocus();

    rerender(<PerSource current={{ ...twin, text: "" }} />);
    expect(screen.getByText("Empty response")).toBeInTheDocument();
    expect(keyboardToggle()).toBeDisabled();
    expect(screen.getByRole("heading", { name: "Tagged spans" })).toHaveFocus();
  });

  it("doesn't move focus that was outside the annotator", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<PerSource current={source} />);
    await user.click(keyboardToggle());
    const outside = screen.getByRole("button", { name: "Outside" });
    act(() => outside.focus());

    rerender(<PerSource current={twin} />);
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(outside).toHaveFocus();

    act(() => outside.blur());
    expect(document.activeElement).toBe(document.body);
    rerender(<PerSource current={source} />);
    expect(document.activeElement).toBe(document.body);
  });

  /** Focus on a control, then change the revision and keep the same id and text. */
  it.each([
    [
      "a tag button, which turns off with the dropped selection",
      async (container: HTMLElement) => {
        await selectMuseum(container);
        return tagButton("UNC Unclear");
      },
    ],
    [
      "Clear selection, which turns off with the dropped selection",
      async (container: HTMLElement) => {
        await selectMuseum(container);
        return screen.getByRole("button", { name: "Clear selection" });
      },
    ],
    [
      "Select the whole sentence, which goes away with keyboard mode",
      async () => {
        fireEvent.click(keyboardToggle());
        return screen.getByRole("button", { name: "Select the whole sentence" });
      },
    ],
  ])("moves focus to the toggle from %s", async (_, focusOn) => {
    const { container, rerender } = render(<PerSource current={source} />);
    const control = await focusOn(container);
    expect(control).toBeEnabled();
    act(() => control.focus());
    expect(control).toHaveFocus();

    rerender(<PerSource current={{ ...source, revision: "r3" }} />);
    expect(keyboardToggle()).toHaveFocus();
    expectNothingPending();
  });

  it("moves focus to the annotator's heading when the new source's configuration is invalid", () => {
    const { rerender } = render(<PerSource current={source} />);
    const heading = () => screen.getByRole("heading", { name: "Assistant reply" });
    // Focusable from code, as the Tagged spans heading is, but never a Tab stop.
    expect(heading()).toHaveAttribute("tabindex", "-1");
    act(() => keyboardToggle().focus());

    rerender(<PerSource current={{ ...twin, revision: " " }} />);
    expect(screen.getByRole("alert")).toHaveTextContent("The source text needs a revision.");
    expect(screen.queryByRole("button", { name: "Select with the keyboard" })).not.toBeInTheDocument();
    expect(heading()).toHaveFocus();

    // A valid source again: focus is on a live element, so it stays.
    rerender(<PerSource current={source} />);
    expect(heading()).toHaveFocus();
    expect(heading()).toHaveAttribute("tabindex", "-1");
  });

  it("keeps the heading focusable after a blur, as when the person switches windows and back", () => {
    const { rerender } = render(<PerSource current={source} />);
    act(() => keyboardToggle().focus());
    rerender(<PerSource current={{ ...twin, revision: " " }} />);
    const heading = screen.getByRole("heading", { name: "Assistant reply" });
    expect(heading).toHaveFocus();

    // Switching windows blurs the heading without focusing anything else on
    // the page. Coming back focuses it again.
    act(() => {
      heading.dispatchEvent(new FocusEvent("blur"));
      heading.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
    });
    expect(heading).toHaveAttribute("tabindex", "-1");
    act(() => screen.getByRole("button", { name: "Outside" }).focus());
    act(() => heading.focus());
    expect(heading).toHaveFocus();
  });

  it("keeps focus in the annotator when a new text replaces the keyboard textarea", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<PerSource current={source} />);
    await user.click(keyboardToggle());
    expect(responseTextarea()).toHaveFocus();

    // The same id and revision, with another text: keyboard mode stays on, and
    // the textarea is a new element.
    rerender(<PerSource current={{ ...source, text: "A corrected reply. It has two sentences." }} />);
    expect(document.activeElement).not.toBe(document.body);
    expect(screen.getByRole("button", { name: "Done selecting" })).toHaveFocus();
  });

  it("leaves focus that was outside the annotator, even when it drops to the page", () => {
    function WithNext({ current, showNext }: { current: SpanSource; showNext: boolean }) {
      return (
        <>
          <PerSource current={current} />
          {showNext && <button type="button">Next response</button>}
        </>
      );
    }

    const { rerender } = render(<WithNext current={source} showNext />);
    const outside = screen.getByRole("button", { name: "Outside" });
    act(() => outside.focus());
    rerender(<WithNext current={{ ...twin, revision: " " }} showNext />);
    expect(outside).toHaveFocus();

    // The host's own Next button goes away in the same render as the change.
    // Focus drops to the page, and the annotator leaves it there.
    rerender(<WithNext current={source} showNext />);
    act(() => screen.getByRole("button", { name: "Next response" }).focus());
    rerender(<WithNext current={twin} showNext={false} />);
    expect(document.activeElement).toBe(document.body);
  });

  it("clears the last announcement", async () => {
    const user = userEvent.setup();
    const { container, rerender } = render(<PerSource current={source} />);
    await selectMuseum(container);
    await user.click(tagButton("UNC Unclear"));
    expect(screen.getByText("Tagged “museum” as Unclear.")).toBeInTheDocument();

    rerender(<PerSource current={twin} />);
    expect(screen.queryByText("Tagged “museum” as Unclear.")).not.toBeInTheDocument();
    expect(screen.getByText("No spans tagged yet.")).toBeInTheDocument();
  });

  it("keeps the selection when the same source comes back as a new object", async () => {
    const { container, rerender } = render(<PerSource current={source} />);
    await selectMuseum(container);

    rerender(<PerSource current={{ ...source }} />);
    expect(statusLine("Selected: “museum”")).toBeInTheDocument();
    expect(tagButton("UNC Unclear")).toBeEnabled();
  });

  it("doesn't finish a change again when a Suspense boundary hides the annotator and shows it again", async () => {
    // Suspends by throwing its promise, because React 18 has no `use`.
    let blocked: Promise<void> | null = null;
    function Blocker() {
      if (blocked !== null) throw blocked;
      return null;
    }
    function Host({ current }: { current: SpanSource }) {
      return (
        <Suspense fallback={<p>Loading</p>}>
          <PerSource current={current} />
          <Blocker />
        </Suspense>
      );
    }

    // A committed change of revision, then a new selection in the text.
    const revised = { ...source, revision: "r3" };
    const { container, rerender } = render(<Host current={source} />);
    rerender(<Host current={revised} />);
    await selectMuseum(container);
    expect(document.getSelection()?.toString()).toBe("museum");

    // A sibling suspends in an urgent update. React hides the content that is
    // already shown, which removes its layout effects, and creates them again
    // when it shows the content again.
    let resolve: () => void = () => {};
    const promise = new Promise<void>((done) => (resolve = done));
    blocked = promise;
    await act(async () => {
      rerender(<Host current={revised} />);
    });
    expect(screen.getByText("Loading")).toBeInTheDocument();
    await act(async () => {
      blocked = null;
      resolve();
      await promise;
    });
    expect(screen.queryByText("Loading")).not.toBeInTheDocument();

    // The revision change was finished once, when it was committed. Showing
    // the annotator again leaves the new selection alone.
    expect(document.getSelection()?.toString()).toBe("museum");
    expect(statusLine("Selected: “museum”")).toBeInTheDocument();
    expect(tagButton("UNC Unclear")).toBeEnabled();
  });

  /**
   * Where focus is just before the change decides what happens: focus inside
   * that the change takes away moves to the toggle, and focus anywhere else
   * stays where it is.
   */
  describe("focus when only the text changes", () => {
    // The same id and revision, with another text.
    const corrected: SpanSource = { ...source, text: source.text.replace("1990", "1991") };

    it("moves focus from a control the change turns off to the toggle", async () => {
      const { container, rerender } = render(<PerSource current={source} />);
      await selectMuseum(container);
      act(() => tagButton("UNC Unclear").focus());

      rerender(<PerSource current={corrected} />);
      expectNothingPending();
      expect(keyboardToggle()).toHaveFocus();
    });

    it("leaves focus that was outside, even when the host removes it in the same render", async () => {
      function WithNext({ current, showNext }: { current: SpanSource; showNext: boolean }) {
        return (
          <>
            <PerSource current={current} />
            {showNext && <button type="button">Next response</button>}
          </>
        );
      }

      const { container, rerender } = render(<WithNext current={source} showNext />);
      await selectMuseum(container);
      const outside = screen.getByRole("button", { name: "Outside" });
      act(() => outside.focus());
      rerender(<WithNext current={corrected} showNext />);
      expectNothingPending();
      expect(outside).toHaveFocus();

      act(() => screen.getByRole("button", { name: "Next response" }).focus());
      rerender(<WithNext current={source} showNext={false} />);
      expect(document.activeElement).toBe(document.body);
    });

    it("leaves focus that went from the annotator to the page before the change", () => {
      const { rerender } = render(<PerSource current={source} />);
      // As a click on empty page space does.
      act(() => keyboardToggle().focus());
      act(() => keyboardToggle().blur());
      expect(document.activeElement).toBe(document.body);

      rerender(<PerSource current={corrected} />);
      expect(document.activeElement).toBe(document.body);
    });

    it("leaves focus that dropped to the page when an earlier render removed the focused textarea", () => {
      const { rerender } = render(<Harness />);
      fireEvent.click(keyboardToggle());
      expect(responseTextarea()).toHaveFocus();
      // Disabling ends keyboard mode and removes the textarea. No blur event fires.
      rerender(<Harness disabled />);
      expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
      expect(document.activeElement).toBe(document.body);

      rerender(<Harness source={corrected} />);
      expect(keyboardToggle()).toBeEnabled();
      expect(document.activeElement).toBe(document.body);
    });

    it("still moves focus that was inside when the window lost focus before the change", async () => {
      const user = userEvent.setup();
      const { rerender } = render(<PerSource current={source} />);
      await user.click(keyboardToggle());
      const textarea = responseTextarea();
      expect(textarea).toHaveFocus();

      // Switching windows blurs the textarea, and it stays the page's active element.
      act(() => {
        textarea.dispatchEvent(new FocusEvent("blur"));
        textarea.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
      });
      expect(textarea).toHaveFocus();

      // The new text replaces the textarea. Keyboard mode stays on.
      rerender(<PerSource current={{ ...source, text: "A corrected reply. It has two sentences." }} />);
      expect(screen.getByRole("button", { name: "Done selecting" })).toHaveFocus();
    });
  });
});

describe("SpanAnnotator keyboard textarea", () => {
  // The value the textarea reports: every "\r\n" and lone "\r" is "\n".
  const shown = source.text.replace(/\r\n|\r/g, "\n");

  /** Keyboard mode on, with "The" selected. */
  function selectTheInKeyboardMode(): HTMLTextAreaElement {
    fireEvent.click(keyboardToggle());
    const textarea = responseTextarea();
    selectInTextarea(textarea, 2, 5);
    expect(statusLine("Selected: “The”")).toBeInTheDocument();
    return textarea;
  }

  function expectTheStillSelected(textarea: HTMLTextAreaElement) {
    expect(textarea.value).toBe(shown);
    expect(textarea.selectionStart).toBe(2);
    expect(textarea.selectionEnd).toBe(5);
    expect(statusLine("Selected: “The”")).toBeInTheDocument();
    expect(tagButton("UNS Unsupported claim")).toBeEnabled();
  }

  it("is read-only in code and to assistive tech, not with readonly", () => {
    render(<Harness />);
    fireEvent.click(keyboardToggle());
    const textarea = responseTextarea();
    // WebKit won't move or extend the caret with the arrow keys in a readonly
    // field, so Shift and the arrow keys would select nothing.
    expect(textarea).not.toHaveAttribute("readonly");
    expect(textarea.readOnly).toBe(false);
    expect(textarea).toHaveAttribute("aria-readonly", "true");
    // No on-screen keyboard, and nothing that would offer to change the text.
    expect(textarea).toHaveAttribute("inputmode", "none");
    expect(textarea).toHaveAttribute("autocapitalize", "off");
    expect(textarea).toHaveAttribute("autocorrect", "off");
    expect(textarea).toHaveAttribute("spellcheck", "false");
    expect(textarea).toHaveAttribute("dir", "auto");
    expect(textarea).toHaveAccessibleDescription(keyboardHint);
  });

  it("ignores typing, deleting and pasting, and keeps the selection", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    const textarea = selectTheInKeyboardMode();

    await user.type(textarea, "x", { skipClick: true });
    expectTheStillSelected(textarea);
    await user.keyboard("{Backspace}{Delete}");
    expectTheStillSelected(textarea);
    await user.paste("pasted");
    expectTheStillSelected(textarea);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("cancels every beforeinput", () => {
    render(<Harness />);
    const textarea = selectTheInKeyboardMode();
    const inputTypes = [
      "insertText",
      "insertLineBreak",
      "deleteContentBackward",
      "deleteContentForward",
      "deleteWordBackward",
      "insertFromPaste",
      "deleteByCut",
      "insertFromDrop",
      "deleteByDrag",
      "insertReplacementText",
      "historyUndo",
      "historyRedo",
      "formatBold",
    ];
    for (const inputType of inputTypes) {
      const event = new InputEvent("beforeinput", {
        inputType,
        data: inputType === "insertText" ? "x" : null,
        bubbles: true,
        cancelable: true,
      });
      textarea.dispatchEvent(event);
      expect(event.defaultPrevented, inputType).toBe(true);
    }
    expectTheStillSelected(textarea);
  });

  it("puts back the value and the last selection after an edit it couldn't cancel", () => {
    render(<Harness />);
    const textarea = selectTheInKeyboardMode();

    act(() => {
      textarea.value = "Changed by something that couldn't be cancelled.";
    });
    fireEvent.input(textarea);
    expectTheStillSelected(textarea);
  });

  it("waits for IME composition to end before putting the value back", () => {
    render(<Harness />);
    const textarea = selectTheInKeyboardMode();

    fireEvent.compositionStart(textarea);
    act(() => {
      textarea.value = `${shown.slice(0, 2)}あ${shown.slice(5)}`;
      textarea.setSelectionRange(3, 3);
    });
    fireEvent.input(textarea, { isComposing: true });
    // Mid-composition, the IME's text stays, and the pending selection isn't
    // worked out from it.
    expect(textarea.value).not.toBe(shown);
    fireEvent.select(textarea);
    expect(statusLine("Selected: “The”")).toBeInTheDocument();

    fireEvent.compositionEnd(textarea);
    expectTheStillSelected(textarea);
  });

  it("leaves copying, select all and caret movement alone", () => {
    render(<Harness />);
    const textarea = selectTheInKeyboardMode();
    expect(fireEvent.copy(textarea)).toBe(true);
    for (const init of [
      { key: "c", ctrlKey: true },
      { key: "c", metaKey: true },
      { key: "a", metaKey: true },
      { key: "ArrowLeft" },
      { key: "ArrowDown", shiftKey: true },
      { key: "Home", shiftKey: true },
      { key: "End" },
    ]) {
      expect(fireEvent.keyDown(textarea, init), JSON.stringify(init)).toBe(true);
    }
    expectTheStillSelected(textarea);
  });

  it("still selects with Shift and the arrow keys", async () => {
    // jsdom doesn't extend a selection with Shift and the arrow keys, so each
    // press is set as the selection it would make, as the tests above do. The
    // e2e spec presses the real keys.
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(keyboardToggle());
    const textarea = responseTextarea();
    selectInTextarea(textarea, 2, 2);
    expect(statusLine("Select some text to tag it.")).toBeInTheDocument();
    for (const [end, quote] of [
      [3, "T"],
      [4, "Th"],
      [5, "The"],
    ] as const) {
      selectInTextarea(textarea, 2, end);
      expect(statusLine(`Selected: “${quote}”`)).toBeInTheDocument();
    }
    expect(tagButton("UNS Unsupported claim")).toBeEnabled();
  });
});

describe("SpanAnnotator with a consumer's own submitting state", () => {
  it("never claims success when onSubmit returns nothing", async () => {
    const user = userEvent.setup();
    let finish: () => void = () => {};
    function Driven() {
      const [submitting, setSubmitting] = useState(false);
      useLayoutEffect(() => {
        finish = () => setSubmitting(false);
      }, []);
      return (
        <Harness
          initial={[]}
          submitting={submitting}
          onSubmit={() => setSubmitting(true)}
        />
      );
    }
    render(<Driven />);
    await user.click(submit());
    await waitFor(() => expect(submit()).toBeDisabled());
    // The consumer's save failed. The component was never told.
    await act(async () => finish());
    expect(submit()).toBeEnabled();
    expect(screen.queryByText("Annotations submitted.")).not.toBeInTheDocument();
  });
});
