import { fireEvent, render, screen, within } from "@testing-library/react";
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

const submitMessage = "Unable to submit your evaluation. Please try again.";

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
  return screen.getByRole("region", {
    name: new RegExp(`^Response ${side}`),
  });
}

function deferred() {
  let resolve: () => void = () => {};
  const promise = new Promise<void>((done) => {
    resolve = done;
  });

  return { promise, resolve };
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
        expect(responseRegion("A")).toHaveTextContent(
          "Here is a tag: <script>alert(1)</script>"
        );
        expect(responseRegion("B")).toHaveTextContent(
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
      expect(screen.getByText(neutralNote)).toBeInTheDocument();
      expect(responseRegion("A")).toHaveTextContent(responseA.content);
      expect(responseRegion("B")).toHaveTextContent(responseB.content);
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
      expect(
        screen.getByText(
          "Responses are long, so differences are shown by line."
        )
      ).toBeInTheDocument();
      expect(screen.getByText(neutralNote)).toBeInTheDocument();
      expect(responseRegion("A").textContent).toContain(a);
      expect(responseRegion("B").textContent).toContain(b);
    });

    it("finishes and keeps text intact for dissimilar responses within the word limit", () => {
      // Real jsdiff, no forced timeout. Depending on machine speed this
      // either completes or hits DIFF_TIMEOUT_MS; both must leave the
      // original text intact.
      const a = randomWords(3, DIFF_WORD_LIMIT / 2);
      const b = randomWords(4, DIFF_WORD_LIMIT / 2);

      renderPair(a, b);

      expect(responseRegion("A").textContent).toContain(a);
      expect(responseRegion("B").textContent).toContain(b);
      expect(
        screen.queryByText(neutralNote) ??
          screen.queryByText(
            "Comparison took too long, so differences are not shown."
          )
      ).toBeInTheDocument();
    });

    it("skips the diff for responses above the line limit", () => {
      const half = DIFF_LINE_LIMIT / 2;
      const a = randomWords(5, half);
      const b = randomWords(6, half + 1);

      const { container } = renderPair(a, b);

      expect(diffWordsWithSpace).not.toHaveBeenCalled();
      expect(diffLines).not.toHaveBeenCalled();
      expect(
        screen.getByText("Responses are too long to compare.")
      ).toBeInTheDocument();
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

        expect(
          screen.getByText(
            "Comparison took too long, so differences are not shown."
          )
        ).toBeInTheDocument();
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
});
