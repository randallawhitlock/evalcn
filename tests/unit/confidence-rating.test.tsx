import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { useLayoutEffect, useState } from "react";
import { describe, expect, it, vi } from "vitest";

import {
  ConfidenceRating,
  EMPTY_CONFIDENCE_VALUE,
  type ConfidenceRatingDecision,
  type ConfidenceRatingProps,
  type ConfidenceRatingValue,
} from "../../registry/evalcn/ui/confidence-rating";

type HarnessProps = Omit<ConfidenceRatingProps, "value" | "onValueChange"> & {
  initial?: ConfidenceRatingValue;
  onChange?: (value: ConfidenceRatingValue) => void;
};

function Harness({ initial = EMPTY_CONFIDENCE_VALUE, onChange, ...rest }: HarnessProps) {
  const [value, setValue] = useState(initial);
  const props = {
    ...rest,
    value,
    onValueChange: (next: ConfidenceRatingValue) => {
      setValue(next);
      onChange?.(next);
    },
  } as ConfidenceRatingProps;
  return <ConfidenceRating {...props} />;
}

function ctrlEnter(target: Element, init: KeyboardEventInit & { keyCode?: number } = {}) {
  return fireEvent.keyDown(target, { key: "Enter", ctrlKey: true, ...init });
}

describe("ConfidenceRating", () => {
  it("renders a radio group named by the legend and moves with arrow keys", async () => {
    const user = userEvent.setup();
    render(<Harness onSubmit={vi.fn()} />);
    const group = screen.getByRole("radiogroup", { name: /How confident are you in this judgment\?/ });
    expect(group).toHaveTextContent("(required)");
    expect(screen.getAllByRole("radio")).toHaveLength(5);

    await user.click(screen.getByRole("radio", { name: /Not confident/ }));
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("radio", { name: /Slightly confident/ })).toBeChecked();
    expect(screen.getByRole("radio", { name: /Slightly confident/ })).toHaveFocus();
  });

  it("shows the reason marker only when the reason is required for the current level", async () => {
    const user = userEvent.setup();
    render(<Harness onSubmit={vi.fn()} reason={{ requiredAtOrBelow: "fair" }} />);
    expect(screen.getByLabelText("Why?")).toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: /Very confident/ }));
    expect(screen.getByLabelText("Why?")).toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: /Fairly confident/ }));
    expect(screen.getByLabelText("Why? (required)")).toBeInTheDocument();
  });

  it("with reason required, reads Why? with no level and Why? (required) after a pick", async () => {
    const user = userEvent.setup();
    render(<Harness onSubmit={vi.fn()} reason="required" />);
    expect(screen.getByLabelText("Why?")).toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: /Certain/ }));
    expect(screen.getByLabelText("Why? (required)")).toBeInTheDocument();
  });

  it("hides the reason when the rule is off", () => {
    render(<Harness onSubmit={vi.fn()} reason="off" />);
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("offers Clear only when optional and chosen, keeps the reason and focuses the first radio", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onSubmit={vi.fn()} required={false} onChange={onChange} />);
    expect(screen.queryByRole("button", { name: /^Clear/ })).toBeNull();
    await user.click(screen.getByRole("radio", { name: /Certain/ }));
    await user.type(screen.getByLabelText("Why?"), "Checked the source");
    await user.click(screen.getByRole("button", { name: /^Clear/ }));
    expect(onChange).toHaveBeenLastCalledWith({ level: null, reason: "Checked the source" });
    expect(screen.getAllByRole("radio")[0]).toHaveFocus();
    expect(screen.queryByRole("button", { name: /^Clear/ })).toBeNull();
  });

  it("names Clear after the rating it clears", async () => {
    const user = userEvent.setup();
    render(<Harness onSubmit={vi.fn()} required={false} label="Confidence in the answer" />);
    await user.click(screen.getByRole("radio", { name: /Certain/ }));
    const clear = screen.getByRole("button", { name: /^Clear/ });
    expect(clear).toHaveAccessibleName("Clear rating: Confidence in the answer");
    expect(clear).toHaveTextContent("Clear");
  });

  it("never offers Clear when required", async () => {
    const user = userEvent.setup();
    render(<Harness onSubmit={vi.fn()} />);
    await user.click(screen.getByRole("radio", { name: /Certain/ }));
    expect(screen.queryByRole("button", { name: /^Clear/ })).toBeNull();
  });

  it("submits null after Clear when optional, even with reason required", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<Harness onSubmit={onSubmit} required={false} reason="required" />);
    await user.click(screen.getByRole("radio", { name: /Certain/ }));
    await user.type(screen.getByLabelText("Why? (required)"), "Because");
    await user.click(screen.getByRole("button", { name: /^Clear/ }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.queryByText("Add a reason.")).toBeNull();
    expect(onSubmit).toHaveBeenCalledWith({ level: null });
  });

  it("copies scaleId into the decision", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<Harness onSubmit={onSubmit} scaleId="confidence-5@1" />);
    await user.click(screen.getByRole("radio", { name: /Very confident/ }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(onSubmit).toHaveBeenCalledWith({
      level: "very",
      position: 4,
      size: 5,
      scaleId: "confidence-5@1",
    });
  });

  it("shows validation after the first submit attempt in form mode", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<Harness onSubmit={onSubmit} reason="required" />);
    expect(screen.queryByText("Pick a level.")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText("Pick a level.")).toBeInTheDocument();
    expect(screen.queryByText("Add a reason.")).toBeNull();
    const first = screen.getByRole("radiogroup", { name: /How confident/ });
    expect(first).toHaveAttribute("aria-invalid", "true");
    const describedBy = first.getAttribute("aria-describedby") ?? "";
    expect(describedBy).toContain(screen.getByText("Pick a level.").id);

    await user.click(screen.getByRole("radio", { name: /Certain/ }));
    expect(screen.getByText("Add a reason.")).toBeInTheDocument();
    const textarea = screen.getByLabelText("Why? (required)");
    expect(textarea).toHaveAttribute("aria-invalid", "true");
    expect(textarea.getAttribute("aria-describedby")).toContain(
      screen.getByText("Add a reason.").id,
    );
    await user.type(textarea, "ok");
    expect(screen.queryByText("Add a reason.")).toBeNull();
    expect(textarea).not.toHaveAttribute("aria-invalid", "true");
  });

  it("shows validation in embedded mode only while showValidation is set", () => {
    const { rerender } = render(
      <ConfidenceRating mode="embedded" value={EMPTY_CONFIDENCE_VALUE} onValueChange={vi.fn()} />,
    );
    expect(screen.queryByText("Pick a level.")).toBeNull();
    rerender(
      <ConfidenceRating mode="embedded" value={EMPTY_CONFIDENCE_VALUE} onValueChange={vi.fn()} showValidation />,
    );
    expect(screen.getByText("Pick a level.")).toBeInTheDocument();
    rerender(
      <ConfidenceRating
        mode="embedded"
        value={{ level: "certain", reason: "" }}
        onValueChange={vi.fn()}
        reason="required"
        showValidation
      />,
    );
    expect(screen.getByText("Add a reason.")).toBeInTheDocument();
  });

  it("renders no form or Save in embedded mode", () => {
    const { container } = render(
      <ConfidenceRating mode="embedded" value={EMPTY_CONFIDENCE_VALUE} onValueChange={vi.fn()} />,
    );
    expect(container.querySelector("form")).toBeNull();
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
  });

  it("renders an alert and no radios for an invalid configuration", () => {
    render(
      <Harness
        onSubmit={vi.fn()}
        scale={[{ value: "a", label: "A" }]}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("A confidence scale needs at least 2 levels.");
    expect(screen.queryByRole("radio")).toBeNull();
  });

  it("shows the label as plain text above the alert for an invalid configuration", () => {
    render(
      <Harness onSubmit={vi.fn()} label="Confidence in the answer" scale={[{ value: "a", label: "A" }]} />,
    );
    expect(screen.getByText("Confidence in the answer")).toBeInTheDocument();
    expect(screen.queryByRole("heading")).toBeNull();
    expect(screen.queryByRole("radiogroup")).toBeNull();
    expect(screen.getByRole("alert")).not.toHaveTextContent("Confidence in the answer");
  });

  it("renders the alert instead of throwing for untyped scale and value shapes", () => {
    const shapes: Record<string, unknown>[] = [
      { scale: [null, { value: "b", label: "B" }] },
      { scale: null },
      { scale: "ab" },
      { value: null },
    ];
    for (const shape of shapes) {
      const props = {
        mode: "embedded",
        value: EMPTY_CONFIDENCE_VALUE,
        onValueChange: vi.fn(),
        ...shape,
      } as unknown as ConfidenceRatingProps;
      const { unmount } = render(<ConfidenceRating {...props} />);
      expect(screen.getByRole("alert")).toBeInTheDocument();
      expect(screen.queryByRole("radio")).toBeNull();
      unmount();
    }
  });

  it("ignores a second submit while the first is pending", async () => {
    const user = userEvent.setup();
    let release: () => void = () => {};
    const onSubmit = vi.fn(
      () => new Promise<void>((resolve) => { release = resolve; }),
    );
    render(<Harness onSubmit={onSubmit} initial={{ level: "very", reason: "" }} />);
    const save = screen.getByRole("button", { name: "Save" });
    await user.click(save);
    expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled();
    ctrlEnter(screen.getByRole("radiogroup"));
    fireEvent.submit(document.querySelector("form") as HTMLFormElement);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    await act(async () => release());
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
  });

  it("submits with Ctrl+Enter and Cmd+Enter, once for a held key", async () => {
    const onSubmit = vi.fn();
    render(<Harness onSubmit={onSubmit} initial={{ level: "very", reason: "" }} />);
    const target = screen.getByRole("radio", { name: /Very confident/ });
    ctrlEnter(target);
    ctrlEnter(target, { repeat: true });
    ctrlEnter(target, { repeat: true });
    expect(onSubmit).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.getByRole("button", { name: "Save" })).toBeEnabled());
    // Save is enabled again, so only the repeat guard stops the held key now.
    ctrlEnter(target, { repeat: true });
    expect(onSubmit).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(target, { key: "Enter", metaKey: true });
    expect(onSubmit).toHaveBeenCalledTimes(2);
  });

  it("does not submit on Ctrl+Alt+Enter, Ctrl+Shift+Enter, composition or keyCode 229", () => {
    const onSubmit = vi.fn();
    render(<Harness onSubmit={onSubmit} initial={{ level: "very", reason: "" }} />);
    const target = screen.getByRole("radio", { name: /Very confident/ });
    ctrlEnter(target, { altKey: true });
    ctrlEnter(target, { shiftKey: true });
    ctrlEnter(target, { isComposing: true });
    ctrlEnter(target, { keyCode: 229 });
    fireEvent.keyDown(target, { key: "Enter" });
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("shows the issues and calls nothing when Ctrl+Enter is pressed on an incomplete value", () => {
    const onSubmit = vi.fn();
    render(<Harness onSubmit={onSubmit} />);
    ctrlEnter(screen.getAllByRole("radio")[0]);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText("Pick a level.")).toBeInTheDocument();
  });

  it("keeps the value, shows the error and calls onError after a rejection", async () => {
    const user = userEvent.setup();
    const boom = new Error("nope");
    const onError = vi.fn();
    render(
      <Harness
        onSubmit={() => Promise.reject(boom)}
        onError={onError}
        initial={{ level: "very", reason: "x" }}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't save. Your rating is still here.",
    );
    expect(onError).toHaveBeenCalledWith(boom);
    expect(screen.getByRole("radio", { name: /Very confident/ })).toBeChecked();
    expect(screen.getByLabelText("Why?")).toHaveValue("x");
  });

  it("returns focus to Save after a rejection took it away", async () => {
    const user = userEvent.setup();
    render(
      <Harness
        onSubmit={() => Promise.reject(new Error("down"))}
        initial={{ level: "very", reason: "x" }}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toHaveFocus();
  });

  it("returns focus to Save once an external submitting clears after a rejection", async () => {
    const user = userEvent.setup();
    let fail: (error: Error) => void = () => {};
    const onSubmit = () => new Promise<void>((_, reject) => { fail = reject; });
    const value = { level: "very", reason: "" };
    const save = () => screen.getByRole("button", { name: /Sav/ });
    const { rerender } = render(
      <ConfidenceRating value={value} onValueChange={vi.fn()} onSubmit={onSubmit} submitting={false} />,
    );
    await user.click(save());
    rerender(<ConfidenceRating value={value} onValueChange={vi.fn()} onSubmit={onSubmit} submitting />);
    // Browsers drop focus from a control when it is disabled.
    act(() => save().blur());
    await act(async () => fail(new Error("down")));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(document.body).toHaveFocus();

    rerender(<ConfidenceRating value={value} onValueChange={vi.fn()} onSubmit={onSubmit} submitting={false} />);
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    await waitFor(() => expect(save()).toHaveFocus());
  });

  it("does not show Pick a level again after a successful save when the value is reset", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const { rerender } = render(
      <ConfidenceRating value={{ level: "very", reason: "" }} onValueChange={vi.fn()} onSubmit={onSubmit} />,
    );
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    rerender(<ConfidenceRating value={EMPTY_CONFIDENCE_VALUE} onValueChange={vi.fn()} onSubmit={onSubmit} />);
    expect(screen.queryByText("Pick a level.")).toBeNull();
  });

  it("reports an onError that throws without leaving the form stuck", async () => {
    const user = userEvent.setup();
    const reportError = vi.fn();
    vi.stubGlobal("reportError", reportError);
    render(
      <Harness
        onSubmit={() => Promise.reject(new Error("x"))}
        onError={() => { throw new Error("cb"); }}
        initial={{ level: "very", reason: "" }}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(reportError).toHaveBeenCalled());
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
    vi.unstubAllGlobals();
  });

  it("does not submit while submitting or disabled, by keydown or form submit", () => {
    for (const extra of [{ submitting: true }, { disabled: true }]) {
      const onSubmit = vi.fn();
      const { container, unmount } = render(
        <Harness onSubmit={onSubmit} initial={{ level: "very", reason: "" }} {...extra} />,
      );
      ctrlEnter(container.querySelector("form") as HTMLFormElement);
      fireEvent.submit(container.querySelector("form") as HTMLFormElement);
      expect(onSubmit).not.toHaveBeenCalled();
      expect(screen.getByRole("button", { name: /Save/ })).toBeDisabled();
      screen.getAllByRole("radio").forEach((r) => expect(r).toBeDisabled());
      unmount();
    }
  });

  it("hides the save error while submitting or pending and shows it again after", async () => {
    const user = userEvent.setup();
    let calls = 0;
    let release: () => void = () => {};
    const onSubmit = vi.fn(() => {
      calls += 1;
      return calls === 1
        ? Promise.reject(new Error("no"))
        : new Promise<void>((resolve) => { release = resolve; });
    });
    const value = { level: "very", reason: "" };
    const { rerender } = render(
      <ConfidenceRating value={value} onValueChange={vi.fn()} onSubmit={onSubmit} />,
    );
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();

    rerender(<ConfidenceRating value={value} onValueChange={vi.fn()} onSubmit={onSubmit} submitting />);
    expect(screen.queryByRole("alert")).toBeNull();
    rerender(<ConfidenceRating value={value} onValueChange={vi.fn()} onSubmit={onSubmit} />);
    expect(screen.getByRole("alert")).toBeInTheDocument();

    // A deferred second submit hides it again until it settles.
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.queryByRole("alert")).toBeNull();
    await act(async () => release());
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("announces the reason notice each time a reason becomes required, as a new paragraph", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <Harness onSubmit={vi.fn()} reason={{ requiredAtOrBelow: "fair" }} />,
    );
    const region = container.querySelector("[aria-live='polite']") as HTMLElement;
    expect(region).not.toBeNull();
    expect(region).toBeEmptyDOMElement();

    await user.click(screen.getByRole("radio", { name: /Fairly confident/ }));
    const first = region.querySelector("p") as HTMLElement;
    expect(first).toHaveTextContent("A reason is needed for this level.");

    await user.click(screen.getByRole("radio", { name: /Very confident/ }));
    // The reason is no longer required, so the notice is gone, not stale.
    expect(region.querySelectorAll("p")).toHaveLength(0);
    await user.click(screen.getByRole("radio", { name: /Slightly confident/ }));
    const second = region.querySelector("p") as HTMLElement;
    expect(second).toHaveTextContent("A reason is needed for this level.");
    expect(second).not.toBe(first);
    expect(region.querySelectorAll("p")).toHaveLength(1);
  });

  it("keeps the live region visually hidden and drops the notice after Clear", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <Harness onSubmit={vi.fn()} required={false} reason={{ requiredAtOrBelow: "fair" }} />,
    );
    const region = container.querySelector("[aria-live='polite']") as HTMLElement;
    expect(region).toHaveClass("sr-only");
    await user.click(screen.getByRole("radio", { name: /Fairly confident/ }));
    expect(region.querySelectorAll("p")).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: /^Clear/ }));
    expect(region.querySelectorAll("p")).toHaveLength(0);
  });

  it("does not announce when moving between levels that both need a reason", async () => {
    const user = userEvent.setup();
    const { container } = render(<Harness onSubmit={vi.fn()} reason="required" />);
    const region = container.querySelector("[aria-live='polite']") as HTMLElement;
    await user.click(screen.getByRole("radio", { name: /Certain/ }));
    const first = region.querySelector("p");
    await user.click(screen.getByRole("radio", { name: /Very confident/ }));
    expect(region.querySelector("p")).toBe(first);
  });

  it("passes axe in each state", async () => {
    const results = [];
    const { container, rerender } = render(<Harness onSubmit={vi.fn()} />);
    results.push(await axe(container));
    cleanup();

    const chosen = render(
      <Harness onSubmit={vi.fn()} required={false} reason="required" initial={{ level: "fair", reason: "" }} />,
    );
    results.push(await axe(chosen.container));
    cleanup();

    const user = userEvent.setup();
    const invalid = render(<Harness onSubmit={vi.fn()} reason="required" />);
    await user.click(screen.getByRole("button", { name: "Save" }));
    results.push(await axe(invalid.container));
    cleanup();

    const embedded = render(
      <ConfidenceRating mode="embedded" value={EMPTY_CONFIDENCE_VALUE} onValueChange={vi.fn()} showValidation />,
    );
    results.push(await axe(embedded.container));
    cleanup();

    const disabled = render(<Harness onSubmit={vi.fn()} disabled />);
    results.push(await axe(disabled.container));
    cleanup();

    const broken = render(<Harness onSubmit={vi.fn()} scale={[]} />);
    results.push(await axe(broken.container));
    void rerender;

    for (const result of results) expect(result).toHaveNoViolations();
  });
});

export type { ConfidenceRatingDecision };

describe("ConfidenceRating save status in form mode", () => {
  const rated = { level: "very", reason: "" };
  const status = () => screen.getByRole("status");
  const form = () => document.querySelector("form") as HTMLFormElement;
  const save = () => screen.getByRole("button", { name: /^Sav/ });

  it("shows the submit shortcut in form mode only", () => {
    render(<Harness onSubmit={vi.fn()} />);
    expect(screen.getByText("Ctrl / Cmd + Enter to submit")).toBeInTheDocument();
    cleanup();
    render(<Harness mode="embedded" />);
    expect(screen.queryByText(/Enter to submit/)).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("is busy and says so while saving, then says it saved until the next edit", async () => {
    const user = userEvent.setup();
    let release: () => void = () => {};
    render(
      <Harness
        initial={rated}
        onSubmit={() => new Promise<void>((resolve) => { release = resolve; })}
      />,
    );
    expect(form()).toHaveAttribute("aria-busy", "false");
    expect(status()).toBeEmptyDOMElement();
    // aria-busy can silence a live region inside the busy element.
    expect(form()).not.toContainElement(status());

    await user.click(save());
    expect(form()).toHaveAttribute("aria-busy", "true");
    expect(status()).toHaveTextContent("Saving rating.");

    await act(async () => release());
    expect(form()).toHaveAttribute("aria-busy", "false");
    expect(status()).toHaveTextContent("Rating saved.");

    await user.type(screen.getByRole("textbox"), "x");
    expect(status()).toBeEmptyDOMElement();
    // Back to the saved text, but nothing was saved since.
    await user.type(screen.getByRole("textbox"), "{Backspace}");
    expect(status()).toBeEmptyDOMElement();
  });

  it("drops the saved message when the value changes from outside", async () => {
    const user = userEvent.setup();
    const props = { onValueChange: vi.fn(), onSubmit: vi.fn() };
    const { rerender } = render(<ConfidenceRating {...props} value={rated} />);
    await user.click(save());
    await waitFor(() => expect(status()).toHaveTextContent("Rating saved."));
    // The same rating in a new object is still the saved one.
    rerender(<ConfidenceRating {...props} value={{ ...rated }} />);
    expect(status()).toHaveTextContent("Rating saved.");
    rerender(<ConfidenceRating {...props} value={EMPTY_CONFIDENCE_VALUE} />);
    expect(status()).toBeEmptyDOMElement();
  });

  it("never says it saved after a failed save", async () => {
    const user = userEvent.setup();
    render(<Harness initial={rated} onSubmit={() => Promise.reject(new Error("no"))} />);
    await user.click(save());
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(status()).toBeEmptyDOMElement();
  });
});

describe("ConfidenceRating with a consumer's own submitting state", () => {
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
          initial={{ level: "very", reason: "" }}
          submitting={submitting}
          onSubmit={() => setSubmitting(true)}
        />
      );
    }
    render(<Driven />);
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Saving rating."));
    // The consumer's save failed. The component was never told.
    await act(async () => finish());
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });
});
