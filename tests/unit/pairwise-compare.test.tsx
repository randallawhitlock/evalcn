import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type * as Diff from "diff";
import { diffLines, diffWordsWithSpace } from "diff";
import { axe } from "jest-axe";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { edgeCasePairs } from "../../fixtures/edge-cases";
import {
  DIFF_LINE_LIMIT,
  DIFF_TIMEOUT_MS,
  DIFF_WORD_LIMIT,
  PairwiseCompare,
  type CompareResponse,
  type PairwiseCompareProps,
  type Preference,
} from "../../registry/evalcn/ui/pairwise-compare";

// Wrap the real diff functions so tests can observe calls and force the
// timeout result (jsdiff returns undefined when it gives up) without
// depending on wall-clock time.
const diffControl = vi.hoisted(() => ({ forceTimeout: false }));

vi.mock("diff", async (importOriginal) => {
  const actual = await importOriginal<typeof Diff>();

  return {
    ...actual,
    diffWordsWithSpace: vi.fn(
      (...args: Parameters<typeof actual.diffWordsWithSpace>) =>
        diffControl.forceTimeout
          ? undefined
          : actual.diffWordsWithSpace(...args)
    ),
    diffLines: vi.fn(
      (...args: Parameters<typeof actual.diffLines>) =>
        diffControl.forceTimeout ? undefined : actual.diffLines(...args)
    ),
  };
});

afterEach(() => {
  diffControl.forceTimeout = false;
  vi.clearAllMocks();
});

const responseA: CompareResponse = {
  id: "response-7f3a",
  label: "Synthetic model A",
  content: "The capital of France is Paris.",
};

const responseB: CompareResponse = {
  id: "response-91c2",
  label: "Synthetic model B",
  content: "Paris is the capital city of France.",
};

const submitMessage = "Could not submit. Try again.";

type HarnessProps = Partial<
  Omit<PairwiseCompareProps, "value" | "rationale">
>;

/** Owns the controlled state the way a consuming application would. */
function Harness({
  onValueChange,
  onRationaleChange,
  ...props
}: HarnessProps) {
  const [value, setValue] = useState<Preference | null>(null);
  const [rationale, setRationale] = useState("");

  return (
    <PairwiseCompare
      responseA={responseA}
      responseB={responseB}
      onSubmit={() => {}}
      {...props}
      value={value}
      onValueChange={(next) => {
        onValueChange?.(next);
        setValue(next);
      }}
      rationale={rationale}
      onRationaleChange={(next) => {
        onRationaleChange?.(next);
        setRationale(next);
      }}
    />
  );
}

function submitButton() {
  return screen.getByRole("button", {
    name: /submit evaluation|submitting/i,
  });
}

function responseRegion(side: "A" | "B") {
  return screen.getByRole("region", { name: `Response ${side}` });
}

function diffStatus() {
  return screen.getByRole("status");
}

function compareForm() {
  return screen.getByRole("form", { name: "Compare responses" });
}

/** Text a sighted reader sees: everything except visually hidden spans. */
function visibleText(element: Element) {
  const copy = element.cloneNode(true);
  if (!(copy instanceof Element)) return "";

  for (const hidden of copy.querySelectorAll(".sr-only")) {
    hidden.remove();
  }

  return copy.textContent ?? "";
}

function deferred() {
  let resolve: () => void = () => {};
  let reject: (reason: unknown) => void = () => {};
  const promise = new Promise<void>((done, fail) => {
    resolve = done;
    reject = fail;
  });

  return { promise, resolve, reject };
}

const words = [
  "alpha", "bravo", "charlie", "delta", "echo", "foxtrot", "golf",
  "hotel", "india", "juliet", "kilo", "lima", "mike", "november",
  "oscar", "papa", "quebec", "romeo", "sierra", "tango", "uniform",
  "victor", "whiskey", "xray", "yankee", "zulu",
];

/** Deterministic pseudo-random words (mulberry32), exactly `length` long. */
function randomWords(seed: number, length: number) {
  let state = seed >>> 0;

  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  let text = "";
  while (text.length < length) {
    text += `${words[Math.floor(next() * words.length)]} `;
  }

  return text.slice(0, length);
}

describe("PairwiseCompare", () => {
  describe("preference", () => {
    it("disables submit until a preference is chosen", () => {
      render(<Harness />);

      expect(submitButton()).toBeDisabled();
    });

    it.each([
      ["Prefer A", "a"],
      ["Prefer B", "b"],
      ["Tie", "tie"],
      ["Neither is acceptable", "neither"],
    ] as const)(
      "reports %s as %j and enables submit",
      async (name, preference) => {
        const user = userEvent.setup();
        const onValueChange = vi.fn();
        render(<Harness onValueChange={onValueChange} />);

        await user.click(screen.getByRole("radio", { name }));

        expect(onValueChange).toHaveBeenCalledTimes(1);
        expect(onValueChange).toHaveBeenCalledWith(preference);
        expect(screen.getByRole("radio", { name })).toBeChecked();
        expect(submitButton()).toBeEnabled();
      }
    );
  });

  describe("submission", () => {
    it("submits both response ids, the preference and the trimmed rationale", async () => {
      const user = userEvent.setup();
      const onSubmit = vi.fn();
      render(<Harness onSubmit={onSubmit} blind />);

      // Blind mode hides model labels but keeps the stable ids.
      expect(screen.queryByText(/Synthetic model/)).not.toBeInTheDocument();

      await user.click(screen.getByRole("radio", { name: "Prefer B" }));
      await user.type(
        screen.getByRole("textbox", { name: /rationale/i }),
        "  More complete answer.  "
      );
      await user.click(submitButton());

      expect(onSubmit).toHaveBeenCalledTimes(1);
      expect(onSubmit).toHaveBeenCalledWith({
        responseAId: "response-7f3a",
        responseBId: "response-91c2",
        preference: "b",
        rationale: "More complete answer.",
      });
    });

    it("submits with Ctrl+Enter after keyboard-only selection", async () => {
      const user = userEvent.setup();
      const onSubmit = vi.fn();
      render(<Harness onSubmit={onSubmit} />);

      await user.tab();
      expect(screen.getByRole("radio", { name: "Prefer A" })).toHaveFocus();

      await user.keyboard(" ");
      await user.keyboard("{Control>}{Enter}{/Control}");

      expect(onSubmit).toHaveBeenCalledTimes(1);
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ preference: "a" })
      );
    });

    it("shows an alert when submission fails and allows a retry", async () => {
      const user = userEvent.setup();
      const onSubmit = vi
        .fn<PairwiseCompareProps["onSubmit"]>()
        .mockRejectedValueOnce(new Error("Network unavailable"))
        .mockResolvedValueOnce(undefined);
      render(<Harness onSubmit={onSubmit} />);

      await user.click(screen.getByRole("radio", { name: "Prefer A" }));
      await user.click(submitButton());

      expect(await screen.findByRole("alert")).toHaveTextContent(
        submitMessage
      );
      expect(screen.getByRole("radio", { name: "Prefer A" })).toBeEnabled();
      expect(screen.getByRole("radio", { name: "Prefer A" })).toBeChecked();
      expect(submitButton()).toBeEnabled();

      await user.click(submitButton());

      expect(onSubmit).toHaveBeenCalledTimes(2);
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it("calls onSubmit once while a submission is pending", async () => {
      const user = userEvent.setup();
      const pending = deferred();
      const onSubmit = vi.fn(() => pending.promise);
      render(<Harness onSubmit={onSubmit} />);

      await user.click(screen.getByRole("radio", { name: "Prefer A" }));
      await user.click(submitButton());

      expect(submitButton()).toBeDisabled();
      expect(submitButton()).toHaveTextContent("Submitting...");

      // Try again through every route: the button, the form and the shortcut.
      await user.click(submitButton());
      fireEvent.submit(
        screen.getByRole("form", { name: "Compare responses" })
      );
      fireEvent.keyDown(screen.getByRole("radio", { name: "Prefer A" }), {
        key: "Enter",
        ctrlKey: true,
      });

      expect(onSubmit).toHaveBeenCalledTimes(1);

      pending.resolve();

      expect(
        await screen.findByRole("button", { name: "Submit evaluation" })
      ).toBeEnabled();
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });

    it("ignores Ctrl+Enter during IME composition", async () => {
      const user = userEvent.setup();
      const onSubmit = vi.fn();
      render(<Harness onSubmit={onSubmit} />);

      await user.click(screen.getByRole("radio", { name: "Prefer A" }));
      const rationale = screen.getByRole("textbox", { name: /rationale/i });

      fireEvent.keyDown(rationale, {
        key: "Enter",
        ctrlKey: true,
        isComposing: true,
      });
      // Safari reports the keydown that ends composition as keyCode 229.
      fireEvent.keyDown(rationale, {
        key: "Enter",
        ctrlKey: true,
        keyCode: 229,
      });

      expect(onSubmit).not.toHaveBeenCalled();

      fireEvent.keyDown(rationale, { key: "Enter", ctrlKey: true });

      expect(onSubmit).toHaveBeenCalledTimes(1);
    });

    it("recovers from a rejected submission and reports the error", async () => {
      const user = userEvent.setup();
      const failure = new Error("Network unavailable");
      const pending = deferred();
      const onSubmit = vi.fn(() => pending.promise);
      const onError = vi.fn();
      render(<Harness onSubmit={onSubmit} onError={onError} />);

      await user.click(screen.getByRole("radio", { name: "Prefer A" }));
      const rationale = screen.getByRole("textbox", { name: /rationale/i });
      await user.click(rationale);
      await user.keyboard("{Control>}{Enter}{/Control}");

      expect(onSubmit).toHaveBeenCalledTimes(1);
      expect(compareForm()).toHaveAttribute("aria-busy", "true");
      expect(rationale).toBeDisabled();
      expect(submitButton()).toBeDisabled();
      expect(onError).not.toHaveBeenCalled();

      await act(async () => {
        pending.reject(failure);
      });

      expect(screen.getByRole("alert")).toHaveTextContent(
        /^Could not submit\. Try again\.$/
      );
      expect(onError).toHaveBeenCalledTimes(1);
      expect(onError).toHaveBeenCalledWith(failure);
      expect(compareForm()).toHaveAttribute("aria-busy", "false");
      expect(rationale).toBeEnabled();
      expect(screen.getByRole("radio", { name: "Prefer A" })).toBeEnabled();
      expect(submitButton()).toBeEnabled();
      expect(submitButton()).toHaveFocus();
    });

    it("moves focus to submit after a rejection when focus fell to the body", async () => {
      const user = userEvent.setup();
      const pending = deferred();
      render(<Harness onSubmit={() => pending.promise} />);

      await user.click(screen.getByRole("radio", { name: "Prefer A" }));
      await user.click(submitButton());

      // Disabling the focused button drops focus to the body on the next
      // rendering update (the HTML focus fixup rule, which jsdom follows).
      await waitFor(() => expect(document.body).toHaveFocus());

      await act(async () => {
        pending.reject(new Error("Network unavailable"));
      });

      expect(submitButton()).toHaveFocus();
    });

    it("does not take focus from outside the component after a rejection", async () => {
      const user = userEvent.setup();
      const pending = deferred();
      render(
        <>
          <Harness onSubmit={() => pending.promise} />
          <button type="button">Outside</button>
        </>
      );

      await user.click(screen.getByRole("radio", { name: "Prefer A" }));
      await user.click(submitButton());

      const outside = screen.getByRole("button", { name: "Outside" });
      await user.click(outside);
      expect(outside).toHaveFocus();

      await act(async () => {
        pending.reject(new Error("Network unavailable"));
      });

      expect(screen.getByRole("alert")).toBeInTheDocument();
      expect(outside).toHaveFocus();
    });

    it("leaves focus alone after a successful submission", async () => {
      const user = userEvent.setup();
      const pending = deferred();
      render(<Harness onSubmit={() => pending.promise} />);

      await user.click(screen.getByRole("radio", { name: "Prefer A" }));
      const rationale = screen.getByRole("textbox", { name: /rationale/i });
      await user.click(rationale);
      await user.keyboard("{Control>}{Enter}{/Control}");
      await waitFor(() => expect(document.body).toHaveFocus());

      await act(async () => {
        pending.resolve();
      });

      // The consumer decides where focus goes next, typically the next pair.
      expect(submitButton()).toBeEnabled();
      expect(document.body).toHaveFocus();
    });

    const nextA: CompareResponse = { id: "next-a", content: "Next answer A." };
    const nextB: CompareResponse = { id: "next-b", content: "Next answer B." };

    it("ignores a late rejection from a previous pair", async () => {
      const user = userEvent.setup();
      const failure = new Error("Late failure");
      const first = deferred();
      const onSubmit = vi.fn(() => first.promise);
      const onError = vi.fn();
      const { rerender } = render(
        <Harness onSubmit={onSubmit} onError={onError} />
      );

      await user.click(screen.getByRole("radio", { name: "Prefer A" }));
      await user.click(submitButton());
      expect(compareForm()).toHaveAttribute("aria-busy", "true");

      rerender(
        <Harness
          onSubmit={onSubmit}
          onError={onError}
          responseA={nextA}
          responseB={nextB}
        />
      );

      // Pending state belongs to the previous pair.
      expect(compareForm()).toHaveAttribute("aria-busy", "false");
      expect(submitButton()).toBeEnabled();

      await act(async () => {
        first.reject(failure);
      });

      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(compareForm()).toHaveAttribute("aria-busy", "false");
      expect(screen.getByRole("radio", { name: "Prefer A" })).toBeEnabled();
      expect(submitButton()).toBeEnabled();
      // The consumer still learns that the earlier submission failed.
      expect(onError).toHaveBeenCalledWith(failure);
    });

    it("keeps a new pair's submission pending when the previous pair settles", async () => {
      const user = userEvent.setup();
      const first = deferred();
      const second = deferred();
      const onSubmit = vi
        .fn<PairwiseCompareProps["onSubmit"]>()
        .mockReturnValueOnce(first.promise)
        .mockReturnValueOnce(second.promise);
      const { rerender } = render(<Harness onSubmit={onSubmit} />);

      await user.click(screen.getByRole("radio", { name: "Prefer A" }));
      await user.click(submitButton());

      rerender(
        <Harness onSubmit={onSubmit} responseA={nextA} responseB={nextB} />
      );
      await user.click(submitButton());

      expect(onSubmit).toHaveBeenCalledTimes(2);
      expect(onSubmit).toHaveBeenLastCalledWith(
        expect.objectContaining({
          responseAId: "next-a",
          responseBId: "next-b",
        })
      );

      await act(async () => {
        first.reject(new Error("Late failure"));
      });

      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(compareForm()).toHaveAttribute("aria-busy", "true");
      expect(submitButton()).toBeDisabled();

      // The duplicate guard still holds for the new pair.
      fireEvent.submit(compareForm());
      expect(onSubmit).toHaveBeenCalledTimes(2);

      await act(async () => {
        second.resolve();
      });

      expect(compareForm()).toHaveAttribute("aria-busy", "false");
    });

    it("clears a submission error when the pair changes", async () => {
      const user = userEvent.setup();
      const onSubmit = vi
        .fn<PairwiseCompareProps["onSubmit"]>()
        .mockRejectedValueOnce(new Error("Network unavailable"));
      const { rerender } = render(<Harness onSubmit={onSubmit} />);

      await user.click(screen.getByRole("radio", { name: "Prefer A" }));
      await user.click(submitButton());
      expect(await screen.findByRole("alert")).toBeInTheDocument();

      rerender(
        <Harness onSubmit={onSubmit} responseA={nextA} responseB={nextB} />
      );

      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });
  });

  describe("structure", () => {
    it("renders each response as a section labelled by its heading and described by the status", () => {
      render(<Harness showDiff />);

      const status = diffStatus();
      expect(screen.getAllByRole("status")).toHaveLength(1);
      expect(status.tagName).toBe("P");
      expect(status.id).not.toBe("");

      for (const side of ["A", "B"] as const) {
        const region = responseRegion(side);

        expect(region.tagName).toBe("SECTION");
        expect(region).toHaveAttribute("aria-describedby", status.id);
        expect(region).toHaveAccessibleDescription(status.textContent ?? "");
      }
    });

    it("renders response text as auto-direction wrapping text without internal scroll", () => {
      const { container } = render(<Harness />);

      const contents = container.querySelectorAll(
        '[data-slot="pairwise-compare-response-content"]'
      );
      expect(contents).toHaveLength(2);

      for (const content of contents) {
        expect(content).toHaveAttribute("dir", "auto");
        expect(content).toHaveClass(
          "whitespace-pre-wrap",
          "[overflow-wrap:anywhere]",
          "max-w-[75ch]"
        );
        expect(content.className).not.toMatch(/overflow-(?:auto|scroll|y-)|max-h-/);
      }
    });

    it("shows model labels in their panels when not blind", () => {
      render(<Harness />);

      expect(
        within(responseRegion("A")).getByText("Synthetic model A")
      ).toBeInTheDocument();
      expect(
        within(responseRegion("B")).getByText("Synthetic model B")
      ).toBeInTheDocument();
    });

    it("leaves model labels out of the DOM in blind mode", () => {
      const { container } = render(<Harness blind showDiff />);

      expect(container.innerHTML).not.toContain("Synthetic model A");
      expect(container.innerHTML).not.toContain("Synthetic model B");
    });

    it("keeps two instances on one page independent", async () => {
      const user = userEvent.setup();
      const { container } = render(
        <>
          <Harness showDiff />
          <Harness showDiff />
        </>
      );

      const [first, second] = screen.getAllByRole("form", {
        name: "Compare responses",
      });

      await user.click(within(first).getByRole("radio", { name: "Prefer A" }));

      expect(
        within(first).getByRole("radio", { name: "Prefer A" })
      ).toBeChecked();
      expect(
        within(second).getByRole("radio", { name: "Prefer A" })
      ).not.toBeChecked();
      expect(
        within(second).getByRole("button", { name: "Submit evaluation" })
      ).toBeDisabled();

      const ids = [...container.querySelectorAll("[id]")].map(
        (element) => element.id
      );
      expect(new Set(ids).size).toBe(ids.length);
    });

    // Any viewport breakpoint: sm:, md:, max-lg:, min-[40rem]: and so on.
    const viewportVariant =
      /(?:^|\s)!?(?:(?:max-)?(?:sm|md|lg|xl|2xl)|(?:min|max)-\[[^\]]*\]):/;

    it.each([
      ["stacked", null],
      ["auto", "@min-[42rem]:grid-cols-2"],
      ["side-by-side", "@min-[32rem]:grid-cols-2"],
    ] as const)(
      "lays out %s responses by container width",
      (layout, twoColumns) => {
        const { container } = render(<Harness layout={layout} />);

        expect(container.firstElementChild).toHaveClass("@container");

        const grid = responseRegion("A").parentElement;
        expect(grid).not.toBeNull();
        expect(grid).toBe(responseRegion("B").parentElement);
        expect(grid).toHaveClass("grid-cols-1");
        expect(grid).not.toHaveClass("grid-cols-2");

        if (twoColumns) {
          expect(grid).toHaveClass(twoColumns);
        } else {
          expect(grid?.className).not.toMatch(/grid-cols-2/);
        }

        for (const element of container.querySelectorAll("[class]")) {
          expect(element.getAttribute("class")).not.toMatch(viewportVariant);
        }
      }
    );

    it("exposes a data-slot on every styling hook", async () => {
      const user = userEvent.setup();
      const pending = deferred();
      const { container } = render(
        <Harness
          prompt="Synthetic prompt."
          showDiff
          onSubmit={() => pending.promise}
        />
      );

      const slot = (name: string) =>
        [...container.querySelectorAll(`[data-slot="${name}"]`)];

      const root = container.firstElementChild;
      expect(root).toHaveAttribute("data-slot", "pairwise-compare");
      expect(slot("pairwise-compare")).toHaveLength(1);
      expect(root).not.toHaveAttribute("data-state");

      for (const name of [
        "pairwise-compare-prompt",
        "pairwise-compare-responses",
        "pairwise-compare-diff-status",
        "pairwise-compare-preferences",
        "pairwise-compare-rationale",
        "pairwise-compare-submit",
      ]) {
        expect(slot(name), name).toHaveLength(1);
      }

      expect(slot("pairwise-compare-responses")[0]).toBe(
        responseRegion("A").parentElement
      );
      expect(
        slot("pairwise-compare-response").map((element) => [
          element.tagName,
          element.getAttribute("data-response"),
        ])
      ).toEqual([
        ["SECTION", "a"],
        ["SECTION", "b"],
      ]);
      expect(slot("pairwise-compare-response-content")).toHaveLength(2);
      expect(slot("pairwise-compare-diff-status")[0]).toBe(diffStatus());
      expect(slot("pairwise-compare-preferences")[0].tagName).toBe(
        "FIELDSET"
      );
      expect(slot("pairwise-compare-rationale")[0]).toBe(
        screen.getByRole("textbox", { name: /rationale/i })
      );
      expect(slot("pairwise-compare-submit")[0]).toBe(submitButton());

      const marks = slot("pairwise-compare-mark");
      expect(marks.length).toBeGreaterThan(0);
      expect(marks).toEqual([...container.querySelectorAll("mark")]);

      const options = slot("pairwise-compare-option");
      expect(options).toHaveLength(4);
      expect(container.querySelectorAll("[data-selected]")).toHaveLength(0);

      await user.click(screen.getByRole("radio", { name: "Prefer B" }));

      const selected = container.querySelectorAll("[data-selected]");
      expect(selected).toHaveLength(1);
      expect(selected[0]).toBe(options[1]);
      expect(selected[0]).toHaveTextContent("Prefer B");

      expect(slot("pairwise-compare-error")).toHaveLength(0);

      await user.click(submitButton());
      expect(root).toHaveAttribute("data-state", "pending");

      await act(async () => {
        pending.reject(new Error("Network unavailable"));
      });

      expect(root).not.toHaveAttribute("data-state");
      expect(slot("pairwise-compare-error")).toEqual([
        screen.getByRole("alert"),
      ]);
    });
  });

  describe("content", () => {
    const htmlPair = edgeCasePairs.find(
      (pair) => pair.id === "edge-html-payloads"
    );

    it.each([false, true])(
      "renders HTML and script in responses as text (showDiff: %s)",
      (showDiff) => {
        if (!htmlPair) throw new Error("Missing HTML payload fixture");

        const { container } = render(
          <Harness
            responseA={htmlPair.responseA}
            responseB={htmlPair.responseB}
            showDiff={showDiff}
          />
        );

        expect(container.querySelector("script")).toBeNull();
        expect(container.querySelector("img")).toBeNull();
        expect(visibleText(responseRegion("A"))).toContain(
          "Here is a tag: <script>alert(1)</script>"
        );
        expect(visibleText(responseRegion("B"))).toContain(
          "Here is a tag: <img src=x onerror=alert(1)>"
        );
      }
    );

    it("shows the empty state for whitespace-only content", () => {
      render(
        <Harness
          responseA={{ id: "blank", content: "  \n\t  " }}
        />
      );

      expect(
        within(responseRegion("A")).getByText("Empty response")
      ).toBeInTheDocument();
      expect(
        within(responseRegion("B")).queryByText("Empty response")
      ).not.toBeInTheDocument();
    });
  });

  describe("differences", () => {
    const neutralNote = /Differences do not indicate correctness/;

    function renderPair(a: string, b: string) {
      return render(
        <Harness
          responseA={{ id: "long-a", content: a }}
          responseB={{ id: "long-b", content: b }}
          showDiff
        />
      );
    }

    it("highlights word differences with the neutral note", () => {
      const { container } = render(<Harness showDiff />);

      expect(diffWordsWithSpace).toHaveBeenCalledWith(
        responseA.content,
        responseB.content,
        { timeout: DIFF_TIMEOUT_MS }
      );
      expect(container.querySelector("mark")).not.toBeNull();
      expect(screen.getAllByText(neutralNote)).toHaveLength(1);
      expect(diffStatus()).toHaveTextContent(neutralNote);
      expect(visibleText(responseRegion("A"))).toContain(responseA.content);
      expect(visibleText(responseRegion("B"))).toContain(responseB.content);
    });

    it("reports no differences for identical responses", () => {
      const { container } = renderPair("Same answer.", "Same answer.");

      expect(diffStatus()).toHaveTextContent(/^No differences\.$/);
      expect(container.querySelector("mark")).toBeNull();
    });

    it("labels every highlighted passage and counts them in the status", () => {
      const { container } = render(<Harness showDiff />);

      const marks = [...container.querySelectorAll("mark")];
      expect(marks.length).toBeGreaterThan(1);

      for (const mark of marks) {
        const hidden = mark.querySelector("span.sr-only");
        expect(hidden).not.toBeNull();
        expect(hidden).toHaveTextContent("(differs)");
      }

      expect(diffStatus()).toHaveTextContent(
        `${marks.length} passages differ. Differences do not indicate correctness.`
      );
    });

    it("merges changed words separated only by whitespace into one passage", () => {
      const { container } = renderPair(
        "The quick brown fox jumps.",
        "The slow red fox jumps."
      );

      const marks = [...container.querySelectorAll("mark")];
      expect(marks.map(visibleText)).toEqual(["quick brown", "slow red"]);
      expect(diffStatus()).toHaveTextContent(
        /^2 passages differ\. Differences do not indicate correctness\.$/
      );
      expect(visibleText(responseRegion("A"))).toContain(
        "The quick brown fox jumps."
      );
      expect(visibleText(responseRegion("B"))).toContain(
        "The slow red fox jumps."
      );
    });

    it("uses the singular for one differing passage", () => {
      const { container } = renderPair("one two", "one two three");

      expect(container.querySelectorAll("mark")).toHaveLength(1);
      expect(diffStatus()).toHaveTextContent(
        /^1 passage differs\. Differences do not indicate correctness\.$/
      );
    });

    it("does not count differences in a side shown as empty", () => {
      const { container } = renderPair("  \n\t  ", "A real answer.");

      expect(
        within(responseRegion("A")).getByText("Empty response")
      ).toBeInTheDocument();
      expect(responseRegion("A").querySelector("mark")).toBeNull();
      expect(container.querySelectorAll("mark")).toHaveLength(1);
      expect(diffStatus()).toHaveTextContent(/^1 passage differs\./);
    });

    it("renders the status empty and undescribed panels when diff is off", () => {
      render(<Harness />);

      expect(screen.getAllByRole("status")).toHaveLength(1);
      expect(diffStatus()).toBeEmptyDOMElement();
      expect(responseRegion("A")).not.toHaveAttribute("aria-describedby");
      expect(responseRegion("B")).not.toHaveAttribute("aria-describedby");
    });

    it("shows line mode status when the combined length exceeds the word limit", () => {
      const a = randomWords(1, DIFF_WORD_LIMIT / 2);
      const b = randomWords(2, DIFF_WORD_LIMIT / 2 + 1);

      renderPair(a, b);

      expect(diffStatus()).toHaveTextContent(
        /^Responses are long, so differences are shown by line\.$/
      );
      expect(visibleText(responseRegion("A"))).toContain(a);
      expect(visibleText(responseRegion("B"))).toContain(b);
    });

    it("diffs by word up to the word limit and by line above it", () => {
      const half = DIFF_WORD_LIMIT / 2;

      const { unmount } = renderPair(
        randomWords(1, half),
        randomWords(2, half)
      );
      expect(diffWordsWithSpace).toHaveBeenCalledTimes(1);
      expect(diffLines).not.toHaveBeenCalled();
      unmount();
      vi.clearAllMocks();

      renderPair(randomWords(1, half), randomWords(2, half + 1));
      expect(diffLines).toHaveBeenCalledTimes(1);
      expect(diffWordsWithSpace).not.toHaveBeenCalled();
    });

    it("keeps highly dissimilar long responses intact and diffs them by line", () => {
      const a = randomWords(1, 15_000);
      const b = randomWords(2, 15_000);

      renderPair(a, b);

      expect(diffLines).toHaveBeenCalledWith(a, b, {
        timeout: DIFF_TIMEOUT_MS,
      });
      expect(diffStatus()).toHaveTextContent(
        /^Responses are long, so differences are shown by line\.$/
      );
      expect(
        screen.getAllByText(
          "Responses are long, so differences are shown by line."
        )
      ).toHaveLength(1);
      expect(visibleText(responseRegion("A"))).toContain(a);
      expect(visibleText(responseRegion("B"))).toContain(b);
    });

    it("finishes and keeps text intact for dissimilar responses within the word limit", () => {
      // Real jsdiff, no forced timeout. Depending on machine speed this
      // either completes or hits DIFF_TIMEOUT_MS; both must leave the
      // original text intact.
      const a = randomWords(3, DIFF_WORD_LIMIT / 2);
      const b = randomWords(4, DIFF_WORD_LIMIT / 2);

      renderPair(a, b);

      expect(visibleText(responseRegion("A"))).toContain(a);
      expect(visibleText(responseRegion("B"))).toContain(b);
      expect(diffStatus()).toHaveTextContent(
        /^(\d+ passages? differs?\. Differences do not indicate correctness\.|Comparison took too long, so differences are not shown\.)$/
      );
    });

    it("skips the diff for responses above the line limit", () => {
      const half = DIFF_LINE_LIMIT / 2;
      const a = randomWords(5, half);
      const b = randomWords(6, half + 1);

      const { container } = renderPair(a, b);

      expect(diffWordsWithSpace).not.toHaveBeenCalled();
      expect(diffLines).not.toHaveBeenCalled();
      expect(diffStatus()).toHaveTextContent(
        /^Responses are too long to compare\.$/
      );
      expect(screen.queryByText(neutralNote)).not.toBeInTheDocument();
      expect(container.querySelector("mark")).toBeNull();
      expect(responseRegion("A").textContent).toContain(a);
      expect(responseRegion("B").textContent).toContain(b);
    });

    it.each([
      ["word", 40],
      ["line", 15_000],
    ])(
      "shows the original text when the %s diff times out",
      (_, length) => {
        diffControl.forceTimeout = true;
        const a = randomWords(7, length);
        const b = randomWords(8, length);

        const { container } = renderPair(a, b);

        expect(diffStatus()).toHaveTextContent(
          /^Comparison took too long, so differences are not shown\.$/
        );
        expect(screen.queryByText(neutralNote)).not.toBeInTheDocument();
        expect(container.querySelector("mark")).toBeNull();
        expect(responseRegion("A").textContent).toContain(a);
        expect(responseRegion("B").textContent).toContain(b);
      }
    );
  });

  it("has no axe violations in the default render", async () => {
    const { container } = render(<Harness />);

    expect(await axe(container)).toHaveNoViolations();
  });

  it.each([
    ["with differences shown", { showDiff: true }],
    [
      "blind with differences and a prompt",
      { showDiff: true, blind: true, prompt: "Synthetic prompt." },
    ],
  ] as const)("has no axe violations %s", async (_, props) => {
    const { container } = render(<Harness {...props} />);

    expect(await axe(container)).toHaveNoViolations();
  });

  it("has no axe violations after a failed submission", async () => {
    const user = userEvent.setup();
    const onSubmit = vi
      .fn<PairwiseCompareProps["onSubmit"]>()
      .mockRejectedValueOnce(new Error("Network unavailable"));
    const { container } = render(<Harness onSubmit={onSubmit} showDiff />);

    await user.click(screen.getByRole("radio", { name: "Prefer A" }));
    await user.click(submitButton());
    await screen.findByRole("alert");

    expect(await axe(container)).toHaveNoViolations();
  });
});
