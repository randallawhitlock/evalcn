import {
  act,
  getDefaultNormalizer,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import {
  SpanAnnotator,
  createSpan,
  describeSpanConfigIssue,
  describeSpanIssue,
  getSpanAnnotatorDecision,
  sortSpans,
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
    expect(screen.getByText(`Selected: “${quote}”`)).toBeInTheDocument();

    // A selection somewhere else on the page leaves the pending range alone.
    const heading = screen.getByRole("heading", { name: "Assistant reply" });
    await select([textIn(heading), 0], [textIn(heading), 4]);
    expect(screen.getByText(`Selected: “${quote}”`)).toBeInTheDocument();

    await user.click(tagButton("UNC Unclear"));

    const added = createSpan(source, { start, end }, "unclear");
    expect(added.quote).toBe(quote);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(sortSpans([existing, added]));
    expect(screen.getByText(`Tagged “${quote}” as Unclear.`)).toBeInTheDocument();
    expect(document.getSelection()?.rangeCount).toBe(0);
    expect(screen.getByText("Select some text to tag it.")).toBeInTheDocument();

    // A collapsed selection inside the text clears the pending range, and so does Clear selection.
    await select(pointAt(block, "Tickets"), pointAt(block, "Tickets", 7));
    expect(screen.getByText("Selected: “Tickets”")).toBeInTheDocument();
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
    expect(screen.getByText("Selected: “museum”")).toBeInTheDocument();

    // A selection of decoration text alone selects no source text, so nothing is pending.
    await select([textIn(chip), 0], [textIn(endText), 4]);
    expect(screen.getByText("Select some text to tag it.")).toBeInTheDocument();

    await select([textIn(chip), 1], pointAt(block, ". Its", 5));
    expect(screen.getByText("Selected: “. Its”")).toBeInTheDocument();
    await select([textIn(endText), 3], pointAt(block, ". Its", 5));
    expect(screen.getByText("Selected: “. Its”")).toBeInTheDocument();
    await user.click(tagButton("UNC Unclear"));

    const after = createSpan(source, { start: existing.end, end: existing.end + 5 }, "unclear");
    expect(onChange).toHaveBeenLastCalledWith([existing, after]);

    // From the text before the highlight into its hidden label.
    const label = block.querySelector(`mark[data-span-id="${existing.id}"] [data-span-decoration]`);
    await select(pointAt(block, "opened"), [textIn(label), 4]);
    expect(screen.getByText("Selected: “opened in ”")).toBeInTheDocument();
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
    expect(screen.getByText("Selected: “  The museum”", exact)).toBeInTheDocument();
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
      screen.getByText(`Selected: “${graphemes.slice(0, 60).join("")}…”`, exact),
    ).toBeInTheDocument();
    expect(screen.getByText(overlapMessage)).toBeInTheDocument();

    await select(pointAt(block, "$5"), [textIn(clear), 2]);
    expect(screen.getByText("Selected: “$5.  ”", exact)).toBeInTheDocument();
    await user.click(tagButton("ERR Factual error"));

    const last = createSpan(
      source,
      { start: source.text.indexOf("$5"), end: source.text.length },
      "error",
    );
    expect(last.quote).toBe("$5.  ");
    expect(onChange).toHaveBeenLastCalledWith([first, last]);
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
    expect(screen.getByText("Selected: “opened in ”")).toBeInTheDocument();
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
    expect(screen.getByText("Selected: “museum”")).toBeInTheDocument();
    for (const tag of tags) expect(tagButton(`${tag.code} ${tag.label}`)).toBeDisabled();
    expect(screen.getByRole("button", { name: "Clear selection" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Remove span 1, Factual error" })).toBeDisabled();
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

    expect(screen.getByText("Selected: “opened in 1990. Its”")).toBeInTheDocument();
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
});
