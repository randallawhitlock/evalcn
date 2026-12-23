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
import { readFileSync } from "node:fs";
import { useState } from "react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { edgeCasePairs } from "../../fixtures/edge-cases";
import {
  DIFF_LINE_LIMIT,
  DIFF_TIMEOUT_MS,
  DIFF_WORD_LIMIT,
  PairwiseCompare,
  type CompareResponse,
  type PairwiseCompareFormModeProps,
  type PairwiseCompareProps,
  type Preference,
} from "../../registry/evalcn/ui/pairwise-compare";

// Wrap the real diff functions so tests can observe calls, see the page at
// the moment a diff starts, and force the timeout result (jsdiff returns
// undefined when it gives up) without depending on wall-clock time.
const diffControl = vi.hoisted(() => {
  const control: {
    forceTimeout: boolean;
    onDiff: (() => void) | null;
  } = { forceTimeout: false, onDiff: null };

  return control;
});

vi.mock("diff", async (importOriginal) => {
  const actual = await importOriginal<typeof Diff>();

  return {
    ...actual,
    diffWordsWithSpace: vi.fn(
      (...args: Parameters<typeof actual.diffWordsWithSpace>) => {
        diffControl.onDiff?.();
        return diffControl.forceTimeout
          ? undefined
          : actual.diffWordsWithSpace(...args);
      }
    ),
    diffLines: vi.fn((...args: Parameters<typeof actual.diffLines>) => {
      diffControl.onDiff?.();
      return diffControl.forceTimeout
        ? undefined
        : actual.diffLines(...args);
    }),
  };
});

afterEach(() => {
  diffControl.forceTimeout = false;
  diffControl.onDiff = null;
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

// The form mode props without the criteria props, which this file does not
// use: spreading a partial copy of those would not satisfy their union.
type HarnessProps = Partial<
  Omit<PairwiseCompareFormModeProps, "value" | "rationale">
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

function responseContent(side: "A" | "B") {
  const content = responseRegion(side).querySelector(
    '[data-slot="pairwise-compare-response-content"]'
  );
  if (!content) throw new Error(`Missing content for response ${side}`);

  return content;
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

      // Disabling the rationale drops its focus to the body.
      await waitFor(() => expect(document.body).toHaveFocus());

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

    it("moves focus to submit after a successful submission when focus fell to the body", async () => {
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

      expect(submitButton()).toBeEnabled();
      expect(submitButton()).toHaveFocus();
    });

    it("leaves focus where the reviewer or the consumer put it during a successful submission", async () => {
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

      await act(async () => {
        pending.resolve();
      });

      expect(submitButton()).toBeEnabled();
      expect(outside).toHaveFocus();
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

    it("leaves focus on a control inside the component that never lost it", async () => {
      const user = userEvent.setup();
      const onSubmit = vi.fn(() => {
        throw new Error("Invalid decision");
      });
      render(<Harness onSubmit={onSubmit} />);

      await user.click(screen.getByRole("radio", { name: "Prefer A" }));
      const rationale = screen.getByRole("textbox", { name: /rationale/i });
      await user.click(rationale);
      await user.keyboard("{Control>}{Enter}{/Control}");

      // The synchronous failure settles before the form is ever disabled,
      // so the reviewer keeps their place inside the component.
      expect(onSubmit).toHaveBeenCalledTimes(1);
      expect(screen.getByRole("alert")).toHaveTextContent(submitMessage);
      expect(rationale).toBeEnabled();
      expect(rationale).toHaveFocus();
    });

    it("does not move focus after a rejection when nothing had focus at submission", async () => {
      const user = userEvent.setup();
      const pending = deferred();
      render(<Harness onSubmit={() => pending.promise} />);

      const preferA = screen.getByRole("radio", { name: "Prefer A" });
      await user.click(preferA);
      preferA.blur();
      expect(document.body).toHaveFocus();

      fireEvent.submit(compareForm());
      expect(compareForm()).toHaveAttribute("aria-busy", "true");

      await act(async () => {
        pending.reject(new Error("Network unavailable"));
      });

      expect(screen.getByRole("alert")).toBeInTheDocument();
      expect(document.body).toHaveFocus();
    });
  });

  describe("onError", () => {
    async function failWithThrowingOnError() {
      const user = userEvent.setup();
      const failure = new Error("Network unavailable");
      const callbackFailure = new Error("Bug in onError");
      const pending = deferred();
      const onSubmit = vi
        .fn<PairwiseCompareProps["onSubmit"]>()
        .mockReturnValueOnce(pending.promise)
        .mockResolvedValueOnce(undefined);
      const onError = vi.fn(() => {
        throw callbackFailure;
      });
      render(<Harness onSubmit={onSubmit} onError={onError} />);

      await user.click(screen.getByRole("radio", { name: "Prefer A" }));
      await user.click(submitButton());
      await waitFor(() => expect(document.body).toHaveFocus());

      await act(async () => {
        pending.reject(failure);
      });

      expect(onError).toHaveBeenCalledTimes(1);
      expect(onError).toHaveBeenCalledWith(failure);

      return { user, onSubmit, callbackFailure };
    }

    /** Collects unhandled rejections until the returned function is called. */
    function watchUnhandledRejections() {
      const unhandled = vi.fn();
      process.on("unhandledRejection", unhandled);

      return async () => {
        // Node reports unhandled rejections after the microtask queue drains.
        await new Promise((resolve) => setTimeout(resolve, 0));
        process.off("unhandledRejection", unhandled);
        return unhandled;
      };
    }

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it("settles first and reports an exception thrown by onError", async () => {
      const reportError = vi.fn();
      vi.stubGlobal("reportError", reportError);
      const stopWatching = watchUnhandledRejections();

      const { user, onSubmit, callbackFailure } =
        await failWithThrowingOnError();

      expect(reportError).toHaveBeenCalledTimes(1);
      expect(reportError).toHaveBeenCalledWith(callbackFailure);

      // The form recovered as if onError had returned normally.
      expect(screen.getByRole("alert")).toHaveTextContent(submitMessage);
      expect(compareForm()).toHaveAttribute("aria-busy", "false");
      expect(screen.getByRole("radio", { name: "Prefer A" })).toBeEnabled();
      expect(screen.getByRole("textbox", { name: /rationale/i })).toBeEnabled();
      expect(submitButton()).toBeEnabled();
      expect(submitButton()).toHaveFocus();

      await user.click(submitButton());

      expect(onSubmit).toHaveBeenCalledTimes(2);
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(await stopWatching()).not.toHaveBeenCalled();
    });

    it("falls back to console.error when reportError is unavailable", async () => {
      vi.stubGlobal("reportError", undefined);
      const consoleError = vi
        .spyOn(console, "error")
        .mockImplementation(() => {});
      const stopWatching = watchUnhandledRejections();

      try {
        const { callbackFailure } = await failWithThrowingOnError();

        expect(consoleError).toHaveBeenCalledTimes(1);
        expect(consoleError).toHaveBeenCalledWith(callbackFailure);
        expect(screen.getByRole("alert")).toHaveTextContent(submitMessage);
        expect(submitButton()).toBeEnabled();
        expect(await stopWatching()).not.toHaveBeenCalled();
      } finally {
        consoleError.mockRestore();
      }
    });
  });

  describe("rationale requirement", () => {
    function rationaleBox() {
      return screen.getByRole("textbox", { name: /rationale/i });
    }

    it("disables submit while a required rationale is empty", async () => {
      const user = userEvent.setup();
      const onSubmit = vi.fn();
      render(<Harness requireRationale onSubmit={onSubmit} />);

      await user.click(screen.getByRole("radio", { name: "Prefer A" }));

      expect(rationaleBox()).toBeRequired();
      expect(rationaleBox()).toHaveValue("");
      expect(submitButton()).toBeDisabled();

      fireEvent.submit(compareForm());
      expect(onSubmit).not.toHaveBeenCalled();
    });

    it("keeps submit disabled for a whitespace-only required rationale", async () => {
      const user = userEvent.setup();
      const onSubmit = vi.fn();
      render(<Harness requireRationale onSubmit={onSubmit} />);

      await user.click(screen.getByRole("radio", { name: "Prefer A" }));
      await user.type(rationaleBox(), "   {Enter}\t ");

      expect(rationaleBox()).toHaveValue("   \n\t ");
      expect(submitButton()).toBeDisabled();

      await user.keyboard("{Control>}{Enter}{/Control}");
      fireEvent.submit(compareForm());
      expect(onSubmit).not.toHaveBeenCalled();
    });

    it("enables submit once a required rationale has text", async () => {
      const user = userEvent.setup();
      const onSubmit = vi.fn();
      render(<Harness requireRationale onSubmit={onSubmit} />);

      await user.click(screen.getByRole("radio", { name: "Prefer A" }));
      await user.type(rationaleBox(), " Cites a source. ");

      expect(submitButton()).toBeEnabled();

      await user.click(submitButton());

      expect(onSubmit).toHaveBeenCalledTimes(1);
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ rationale: "Cites a source." })
      );
    });

    it("enables submit with an empty optional rationale", async () => {
      const user = userEvent.setup();
      const onSubmit = vi.fn();
      render(<Harness onSubmit={onSubmit} />);

      await user.click(screen.getByRole("radio", { name: "Prefer A" }));

      expect(rationaleBox()).not.toBeRequired();
      expect(rationaleBox()).toHaveValue("");
      expect(submitButton()).toBeEnabled();

      await user.click(submitButton());

      expect(onSubmit).toHaveBeenCalledTimes(1);
      expect(onSubmit).toHaveBeenCalledWith({
        responseAId: "response-7f3a",
        responseBId: "response-91c2",
        preference: "a",
        rationale: undefined,
      });
    });
  });

  describe("disabled and submitting", () => {
    function controls() {
      return [
        ...screen.getAllByRole("radio"),
        screen.getByRole("textbox", { name: /rationale/i }),
        submitButton(),
      ];
    }

    it("disables every control when disabled", async () => {
      const user = userEvent.setup();
      const onValueChange = vi.fn();
      const onSubmit = vi.fn();
      render(
        <Harness
          disabled
          onValueChange={onValueChange}
          onSubmit={onSubmit}
        />
      );

      expect(controls()).toHaveLength(6);
      for (const control of controls()) {
        expect(control).toBeDisabled();
      }

      await user.click(screen.getByRole("radio", { name: "Prefer A" }));
      fireEvent.submit(compareForm());

      expect(onValueChange).not.toHaveBeenCalled();
      expect(onSubmit).not.toHaveBeenCalled();
      // Disabled is not a pending state.
      expect(compareForm()).toHaveAttribute("aria-busy", "false");
      expect(submitButton()).toHaveTextContent("Submit evaluation");
    });

    it("disables every control and shows the pending state when submitting", () => {
      const onSubmit = vi.fn();
      const { container } = render(
        <Harness submitting onSubmit={onSubmit} />
      );

      expect(controls()).toHaveLength(6);
      for (const control of controls()) {
        expect(control).toBeDisabled();
      }

      fireEvent.submit(compareForm());

      expect(onSubmit).not.toHaveBeenCalled();
      expect(compareForm()).toHaveAttribute("aria-busy", "true");
      expect(container.firstElementChild).toHaveAttribute(
        "data-state",
        "pending"
      );
      expect(submitButton()).toHaveTextContent("Submitting...");
    });

    it("re-enables the controls when external submitting clears", async () => {
      const user = userEvent.setup();
      const onSubmit = vi.fn();
      const { rerender } = render(<Harness onSubmit={onSubmit} />);

      await user.click(screen.getByRole("radio", { name: "Prefer A" }));
      await user.type(
        screen.getByRole("textbox", { name: /rationale/i }),
        "Clearer."
      );

      rerender(<Harness onSubmit={onSubmit} submitting />);

      for (const control of controls()) {
        expect(control).toBeDisabled();
      }

      rerender(<Harness onSubmit={onSubmit} submitting={false} />);

      for (const control of controls()) {
        expect(control).toBeEnabled();
      }
      expect(compareForm()).toHaveAttribute("aria-busy", "false");
      expect(submitButton()).toHaveTextContent("Submit evaluation");
      expect(screen.getByRole("radio", { name: "Prefer A" })).toBeChecked();
      expect(
        screen.getByRole("textbox", { name: /rationale/i })
      ).toHaveValue("Clearer.");

      await user.click(submitButton());

      expect(onSubmit).toHaveBeenCalledTimes(1);
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ preference: "a", rationale: "Clearer." })
      );
    });

    it("waits for external submitting to clear before showing a rejection and restoring focus", async () => {
      const user = userEvent.setup();
      const failure = new Error("Network unavailable");
      const pending = deferred();
      const onSubmit = vi
        .fn<PairwiseCompareProps["onSubmit"]>()
        .mockReturnValueOnce(pending.promise)
        .mockResolvedValueOnce(undefined);
      const onError = vi.fn();
      const { rerender } = render(
        <Harness onSubmit={onSubmit} onError={onError} />
      );

      await user.click(screen.getByRole("radio", { name: "Prefer A" }));
      await user.click(submitButton());
      await waitFor(() => expect(document.body).toHaveFocus());

      // The consumer reports its own pending request, and keeps reporting
      // it after the component's submission has failed.
      rerender(<Harness onSubmit={onSubmit} onError={onError} submitting />);

      await act(async () => {
        pending.reject(failure);
      });

      // The failure is reported at once, but pending still wins on screen:
      // no "Try again" while every control is disabled.
      expect(onError).toHaveBeenCalledTimes(1);
      expect(onError).toHaveBeenCalledWith(failure);
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(compareForm()).toHaveAttribute("aria-busy", "true");
      expect(submitButton()).toBeDisabled();
      expect(submitButton()).toHaveTextContent("Submitting...");
      expect(document.body).toHaveFocus();

      rerender(
        <Harness onSubmit={onSubmit} onError={onError} submitting={false} />
      );

      expect(screen.getByRole("alert")).toHaveTextContent(submitMessage);
      expect(compareForm()).toHaveAttribute("aria-busy", "false");
      expect(screen.getByRole("radio", { name: "Prefer A" })).toBeChecked();
      expect(submitButton()).toBeEnabled();
      expect(submitButton()).toHaveFocus();

      // Toggling external submitting again does not move focus a second time.
      submitButton().blur();
      expect(document.body).toHaveFocus();
      rerender(<Harness onSubmit={onSubmit} onError={onError} submitting />);
      rerender(
        <Harness onSubmit={onSubmit} onError={onError} submitting={false} />
      );
      expect(document.body).toHaveFocus();

      // The retry works and clears the error.
      await user.click(submitButton());

      expect(onSubmit).toHaveBeenCalledTimes(2);
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it("leaves focus the reviewer moved elsewhere while external submitting held", async () => {
      const user = userEvent.setup();
      const pending = deferred();
      const { rerender } = render(
        <>
          <Harness onSubmit={() => pending.promise} />
          <button type="button">Outside</button>
        </>
      );

      await user.click(screen.getByRole("radio", { name: "Prefer A" }));
      await user.click(submitButton());

      rerender(
        <>
          <Harness onSubmit={() => pending.promise} submitting />
          <button type="button">Outside</button>
        </>
      );

      await act(async () => {
        pending.reject(new Error("Network unavailable"));
      });

      const outside = screen.getByRole("button", { name: "Outside" });
      await user.click(outside);

      rerender(
        <>
          <Harness onSubmit={() => pending.promise} submitting={false} />
          <button type="button">Outside</button>
        </>
      );

      expect(screen.getByRole("alert")).toBeInTheDocument();
      expect(outside).toHaveFocus();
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

    it("draws option and rationale boundaries with the input token", async () => {
      const user = userEvent.setup();
      const { container } = render(<Harness />);

      // --input is the shadcn token for form-control boundaries; --border,
      // the default border color, is often too faint to meet 3:1.
      const options = container.querySelectorAll(
        '[data-slot="pairwise-compare-option"]'
      );
      expect(options).toHaveLength(4);
      for (const option of options) {
        expect(option).toHaveClass("border", "border-input");
      }
      expect(
        screen.getByRole("textbox", { name: /rationale/i })
      ).toHaveClass("border", "border-input");

      // The selected option trades it for a heavier primary border.
      await user.click(screen.getByRole("radio", { name: "Prefer B" }));
      expect(options[1]).toHaveClass("border-2", "border-primary");
      expect(options[1]).not.toHaveClass("border-input");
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

    // Pairs whose B differs from A, so the diff marks something in each.
    const exactText: ReadonlyArray<readonly [string, string, string]> = [
      [
        "CRLF line endings",
        "First line\r\nSecond line\r\n\r\nFourth line\r\n",
        "First line\r\nChanged line\r\n\r\nFourth line\r\n",
      ],
      [
        "tabs",
        "key\tvalue\n\tindented\t\ttwice\t",
        "key\tother value\n\tindented\t\ttwice\t",
      ],
      [
        "combining marks",
        "Cafe\u0301 au lait, nai\u0308ve re\u0301sume\u0301",
        "Cafe\u0300 au lait, nai\u0308ve re\u0301sume\u0301s",
      ],
      [
        "emoji ZWJ sequences",
        "Team \u{1F469}\u200D\u{1F4BB} and \u{1F468}\u200D\u{1F469}\u200D\u{1F467}\u200D\u{1F466} \u{1F3F3}\uFE0F\u200D\u{1F308}",
        "Team \u{1F469}\u200D\u{1F52C} and \u{1F468}\u200D\u{1F469}\u200D\u{1F467}\u200D\u{1F466} \u{1F3F3}\uFE0F\u200D\u{1F308}",
      ],
      [
        "right-to-left text",
        "\u05E9\u05DC\u05D5\u05DD \u05E2\u05D5\u05DC\u05DD!\u200F\n\u0645\u0631\u062D\u0628\u0627 \u0628\u0627\u0644\u0639\u0627\u0644\u0645 (v2)",
        "\u05E9\u05DC\u05D5\u05DD \u05DC\u05DB\u05D5\u05DC\u05DD!\u200F\n\u0645\u0631\u062D\u0628\u0627 \u0628\u0627\u0644\u0639\u0627\u0644\u0645 (v2)",
      ],
      [
        "multiline whitespace",
        "  Leading spaces\n\n\n   indented   \n \t \nend  \n\n",
        "  Leading spaces\n\n   indented\n \t \nend\n",
      ],
    ];

    describe.each([false, true])("with showDiff %s", (showDiff) => {
      it.each(exactText)("keeps %s exactly", (_, a, b) => {
        const { container } = render(
          <Harness
            responseA={{ id: "text-a", content: a }}
            responseB={{ id: "text-b", content: b }}
            showDiff={showDiff}
          />
        );

        if (showDiff) {
          expect(container.querySelector("mark")).not.toBeNull();
          expect(diffStatus()).toHaveTextContent(
            /^\d+ passages? differs?\. Differences do not indicate correctness\.$/
          );
        } else {
          expect(container.querySelector("mark")).toBeNull();
        }

        expect(visibleText(responseContent("A"))).toBe(a);
        expect(visibleText(responseContent("B"))).toBe(b);

        // The browser keeps whitespace and line breaks as written.
        expect(responseContent("A")).toHaveClass("whitespace-pre-wrap");
        expect(responseContent("B")).toHaveClass("whitespace-pre-wrap");
      });
    });

    it("keeps CRLF, tabs and blank lines exactly in a line diff", () => {
      const lines = Array.from(
        { length: 200 },
        (_, index) => `\t${randomWords(index, 50)}\r\n${index % 7 ? "" : "\r\n"}`
      );
      const a = lines.join("");
      const b = lines.toSpliced(100, 1, "\tA replaced line.\r\n").join("");
      expect(a.length + b.length).toBeGreaterThan(DIFF_WORD_LIMIT);

      const { container } = render(
        <Harness
          responseA={{ id: "text-a", content: a }}
          responseB={{ id: "text-b", content: b }}
          showDiff
        />
      );

      expect(diffLines).toHaveBeenCalledTimes(1);
      expect(container.querySelectorAll("mark")).toHaveLength(2);
      expect(visibleText(responseContent("A"))).toBe(a);
      expect(visibleText(responseContent("B"))).toBe(b);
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
        // Kept out of text the reviewer selects and copies.
        expect(hidden).toHaveClass("select-none");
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

      const { container } = renderPair(a, b);

      // Each side is one long line, so each side has one differing passage.
      expect(container.querySelectorAll("mark")).toHaveLength(2);
      expect(diffStatus().textContent).toBe(
        "Responses are long, so differences are shown by line. 2 passages differ. Differences do not indicate correctness."
      );
      expect(visibleText(responseRegion("A"))).toContain(a);
      expect(visibleText(responseRegion("B"))).toContain(b);
    });

    it("uses the singular for one differing passage in line mode", () => {
      const lines = Array.from(
        { length: 200 },
        (_, index) => `${randomWords(index, 60)}\n`
      );
      const a = lines.join("");
      const b = `${a}One added line.\n`;
      expect(a.length + b.length).toBeGreaterThan(DIFF_WORD_LIMIT);

      const { container } = renderPair(a, b);

      expect(diffLines).toHaveBeenCalledTimes(1);
      expect(responseRegion("A").querySelector("mark")).toBeNull();
      expect(container.querySelectorAll("mark")).toHaveLength(1);
      expect(diffStatus().textContent).toBe(
        "Responses are long, so differences are shown by line. 1 passage differs. Differences do not indicate correctness."
      );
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

      const status =
        "Responses are long, so differences are shown by line. 2 passages differ. Differences do not indicate correctness.";

      expect(diffLines).toHaveBeenCalledWith(a, b, {
        timeout: DIFF_TIMEOUT_MS,
      });
      expect(diffStatus().textContent).toBe(status);
      expect(screen.getAllByText(status)).toHaveLength(1);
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

    it("never shows the previous contents' differences while new contents are compared", () => {
      const { container, rerender } = renderPair("one two", "one two three");
      expect(container.querySelectorAll("mark")).toHaveLength(1);

      // What the page shows at the moment the next diff starts.
      let seen: unknown = null;
      diffControl.onDiff = () => {
        seen = {
          status: diffStatus().textContent,
          marks: container.querySelectorAll("mark").length,
          describedBy: responseRegion("A").getAttribute("aria-describedby"),
          a: visibleText(responseContent("A")),
          b: visibleText(responseContent("B")),
        };
      };

      // Same response ids, new contents.
      rerender(
        <Harness
          responseA={{ id: "long-a", content: "red green" }}
          responseB={{ id: "long-b", content: "red blue" }}
          showDiff
        />
      );

      expect(seen).toEqual({
        status: "",
        marks: 0,
        describedBy: null,
        a: "red green",
        b: "red blue",
      });
      expect(diffStatus().textContent).toBe(
        "2 passages differ. Differences do not indicate correctness."
      );
      expect(
        [...container.querySelectorAll("mark")].map(visibleText)
      ).toEqual(["green", "blue"]);
    });

    it("reuses the result for unchanged contents when differences are toggled", () => {
      const { container, rerender } = render(<Harness showDiff />);
      const status = diffStatus().textContent;
      expect(status).toMatch(/passages differ/);

      rerender(<Harness showDiff={false} />);
      expect(diffStatus()).toBeEmptyDOMElement();
      expect(container.querySelector("mark")).toBeNull();

      rerender(<Harness showDiff />);
      expect(diffStatus().textContent).toBe(status);
      expect(container.querySelector("mark")).not.toBeNull();
      expect(diffWordsWithSpace).toHaveBeenCalledTimes(1);
    });
  });

  describe("hydration", () => {
    /** What the reviewer sees and hears once the component has mounted. */
    function outcome(container: HTMLElement) {
      const query = within(container);
      const content = (side: "A" | "B") => {
        const element = query
          .getByRole("region", { name: `Response ${side}` })
          .querySelector('[data-slot="pairwise-compare-response-content"]');
        if (!element) throw new Error(`Missing content for ${side}`);
        return visibleText(element);
      };

      return {
        status: query.getByRole("status").textContent,
        describedBy: query
          .getAllByRole("region")
          .map((region) => region.hasAttribute("aria-describedby")),
        marks: [...container.querySelectorAll("mark")].map(visibleText),
        a: content("A"),
        b: content("B"),
      };
    }

    it.each([
      [
        "succeeds on the server and times out on the client",
        false,
        true,
        "Comparison took too long, so differences are not shown.",
      ],
      [
        "times out on the server and succeeds on the client",
        true,
        false,
        "4 passages differ. Differences do not indicate correctness.",
      ],
    ])(
      "hydrates without a mismatch when the diff %s",
      async (_, serverTimeout, clientTimeout, clientStatus) => {
        const tree = <Harness showDiff />;

        diffControl.forceTimeout = serverTimeout;
        const html = renderToString(tree);

        // The server never runs the diff, so its markup cannot depend on
        // how long the diff takes.
        expect(diffWordsWithSpace).not.toHaveBeenCalled();
        expect(diffLines).not.toHaveBeenCalled();
        diffControl.forceTimeout = clientTimeout;
        expect(renderToString(tree)).toBe(html);

        const container = document.createElement("div");
        container.innerHTML = html;
        document.body.append(container);

        // Plain text, an empty status and no description: nothing to
        // announce before the diff has run.
        expect(outcome(container)).toEqual({
          status: "",
          describedBy: [false, false],
          marks: [],
          a: responseA.content,
          b: responseB.content,
        });

        const onRecoverableError = vi.fn();
        const consoleError = vi.spyOn(console, "error");
        let root: Root | undefined;
        let hydrated: ReturnType<typeof outcome>;

        try {
          await act(async () => {
            root = hydrateRoot(container, tree, { onRecoverableError });
          });

          expect(onRecoverableError).not.toHaveBeenCalled();
          expect(consoleError).not.toHaveBeenCalled();
          expect(diffWordsWithSpace).toHaveBeenCalledTimes(1);

          hydrated = outcome(container);
        } finally {
          consoleError.mockRestore();
          act(() => root?.unmount());
          container.remove();
        }

        // After mount, the hydrated page matches a client-only render with
        // the same diff outcome.
        expect(hydrated.status).toBe(clientStatus);
        expect(hydrated.describedBy).toEqual([true, true]);
        expect(hydrated.marks.length > 0).toBe(!clientTimeout);

        const { container: clientOnly } = render(tree);
        expect(hydrated).toEqual(outcome(clientOnly));
      }
    );
  });

  describe("license notice", () => {
    it("carries the complete MIT license below \"use client\"", () => {
      const read = (path: string) =>
        readFileSync(new URL(path, import.meta.url), "utf8");
      const source = read("../../registry/evalcn/ui/pairwise-compare.tsx");
      const license = read("../../LICENSE").trimEnd();

      const notice = /^"use client";\n\n\/\*\*\n([\s\S]*?)\n \*\/\n/.exec(
        source
      )?.[1];
      if (notice === undefined) throw new Error("Missing license notice");

      const text = notice
        .split("\n")
        .map((line) => line.replace(/^ \*(?: |$)/, ""))
        .join("\n");

      expect(text).toContain(license);
      expect(text).toContain(
          'Keep this notice below "use client": the shadcn CLI drops comments above it.'
      );
    });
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
