import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import {
  EMPTY_RESPONSE_FEEDBACK,
  ResponseFeedback,
  type FeedbackReason,
  type ResponseFeedbackProps,
  type ResponseFeedbackValue,
} from "../../registry/evalcn/ui/response-feedback";

const reasons: readonly FeedbackReason[] = [
  { id: "incorrect", label: "Incorrect" },
  { id: "incomplete", label: "Incomplete" },
  { id: "off-topic", label: "Off topic" },
];

const good: ResponseFeedbackValue = { verdict: "good", reasonIds: [], comment: "" };
const bad: ResponseFeedbackValue = { verdict: "bad", reasonIds: [], comment: "" };

interface HarnessProps {
  initial?: ResponseFeedbackValue;
  onChange?: (value: ResponseFeedbackValue) => void;
  [prop: string]: unknown;
}

/** Holds the value, as an app would. */
function Harness({ initial = EMPTY_RESPONSE_FEEDBACK, onChange, ...rest }: HarnessProps) {
  const [value, setValue] = useState(initial);
  const props = {
    responseId: "response-1",
    reasons,
    ...rest,
    value,
    onValueChange: (next: ResponseFeedbackValue) => {
      setValue(next);
      onChange?.(next);
    },
  } as unknown as ResponseFeedbackProps;
  return <ResponseFeedback {...props} />;
}

const radio = (name: "Good" | "Bad") => screen.getByRole("radio", { name });
const save = () => screen.getByRole("button", { name: /^Sav/ });
const form = () => document.querySelector("form") as HTMLFormElement;

/** A promise the test settles by hand. */
function deferred() {
  let resolve: () => void = () => {};
  let reject: (error: Error) => void = () => {};
  const promise = new Promise<void>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

describe("ResponseFeedback fields", () => {
  it("asks the question with two radios, and arrow keys move between them", async () => {
    const user = userEvent.setup();
    render(<Harness mode="embedded" />);
    const group = screen.getByRole("radiogroup", { name: "Was this response good? (required)" });
    expect(group).toContainElement(radio("Good"));
    expect(group).toContainElement(radio("Bad"));
    expect(screen.getAllByRole("radio")).toHaveLength(2);
    expect(radio("Good")).not.toBeChecked();

    await user.click(radio("Good"));
    await user.keyboard("{ArrowRight}");
    expect(radio("Bad")).toBeChecked();
    expect(radio("Bad")).toHaveFocus();
  });

  it("uses the label you give it", () => {
    render(<Harness mode="embedded" label="Is the summary good?" />);
    expect(screen.getByRole("radiogroup", { name: "Is the summary good? (required)" })).toBeInTheDocument();
  });

  it("shows reasons and a comment only after a thumbs down", async () => {
    const user = userEvent.setup();
    render(<Harness mode="embedded" />);
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();

    await user.click(radio("Bad"));
    expect(screen.getByRole("group", { name: "What was wrong?" })).toContainElement(
      screen.getByRole("checkbox", { name: "Incorrect" }),
    );
    expect(screen.getAllByRole("checkbox")).toHaveLength(3);
    expect(screen.getByRole("textbox", { name: "Anything else?" })).toBeInTheDocument();

    await user.click(radio("Good"));
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("says when a reason is required", () => {
    render(<Harness mode="embedded" initial={bad} reasonRule="required" />);
    expect(screen.getByRole("group", { name: "What was wrong? (pick at least one)" })).toBeInTheDocument();
  });

  it("asks nothing more after a thumbs down when the rule is off", () => {
    render(<Harness mode="embedded" initial={bad} reasonRule="off" />);
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("asks what was wrong in the comment when there are no reasons to pick", () => {
    render(<Harness mode="embedded" initial={bad} reasons={undefined} />);
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.getByRole("textbox", { name: "What was wrong?" })).toBeInTheDocument();
  });

  it("checks and unchecks reasons without touching the rest of the value", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness mode="embedded" initial={{ ...bad, comment: "Note" }} onChange={onChange} />);
    await user.click(screen.getByRole("checkbox", { name: "Off topic" }));
    await user.click(screen.getByRole("checkbox", { name: "Incorrect" }));
    expect([...onChange.mock.lastCall![0].reasonIds].sort()).toEqual(["incorrect", "off-topic"]);
    await user.click(screen.getByRole("checkbox", { name: "Off topic" }));
    expect(onChange).toHaveBeenLastCalledWith({ verdict: "bad", reasonIds: ["incorrect"], comment: "Note" });
  });

  it("keeps the reasons and the comment, untrimmed, while the verdict changes", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness mode="embedded" initial={bad} onChange={onChange} />);
    await user.click(screen.getByRole("checkbox", { name: "Incorrect" }));
    await user.type(screen.getByRole("textbox"), "Wrong year ");
    await user.click(radio("Good"));
    expect(onChange).toHaveBeenLastCalledWith({
      verdict: "good",
      reasonIds: ["incorrect"],
      comment: "Wrong year ",
    });
    await user.click(radio("Bad"));
    expect(screen.getByRole("checkbox", { name: "Incorrect" })).toBeChecked();
    expect(screen.getByRole("textbox")).toHaveValue("Wrong year ");
  });

  it("tells screen reader users that more questions appeared", async () => {
    const user = userEvent.setup();
    const { container, unmount } = render(<Harness mode="embedded" />);
    const region = () => container.querySelector("[aria-live='polite']");
    expect(region()).toBeEmptyDOMElement();
    await user.click(radio("Bad"));
    expect(region()).toHaveTextContent("You can say what was wrong below.");
    await user.click(radio("Good"));
    expect(region()).toBeEmptyDOMElement();
    unmount();

    const required = render(<Harness mode="embedded" reasonRule="required" />);
    await user.click(radio("Bad"));
    expect(required.container.querySelector("[aria-live='polite']")).toHaveTextContent(
      "Pick at least one reason below.",
    );
    required.unmount();

    const off = render(<Harness mode="embedded" initial={bad} reasonRule="off" />);
    expect(off.container.querySelector("[aria-live='polite']")).toBeEmptyDOMElement();
  });

  it("has no form, Save button or status in embedded mode", () => {
    const { container } = render(<Harness mode="embedded" initial={good} />);
    expect(container.querySelector("form")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("shows what's missing in embedded mode only while showValidation is set", () => {
    const { unmount } = render(<Harness mode="embedded" />);
    expect(screen.queryByText("Pick Good or Bad.")).toBeNull();
    unmount();

    const noVerdict = render(<Harness mode="embedded" showValidation />);
    const group = screen.getByRole("radiogroup");
    expect(group).toHaveAttribute("aria-invalid", "true");
    expect(group).toHaveAccessibleDescription("Pick Good or Bad.");
    noVerdict.unmount();

    render(<Harness mode="embedded" showValidation initial={bad} reasonRule="required" />);
    expect(screen.queryByText("Pick Good or Bad.")).toBeNull();
    expect(screen.getByRole("group", { name: /What was wrong/ })).toHaveAccessibleDescription(
      "Pick at least one reason.",
    );
  });

  it("disables every control", () => {
    render(<Harness mode="embedded" initial={bad} disabled />);
    for (const control of [
      ...screen.getAllByRole("radio"),
      ...screen.getAllByRole("checkbox"),
      screen.getByRole("textbox"),
    ]) {
      expect(control).toBeDisabled();
    }
  });

  it("shows the problems in place of the form when the setup is wrong", () => {
    render(<Harness onSubmit={vi.fn()} reasons={[reasons[0], reasons[0]]} responseId="" />);
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("The response id can't be empty.");
    expect(alert).toHaveTextContent('Two or more reasons share the id "incorrect".');
    expect(screen.getByText("Was this response good?")).toBeInTheDocument();
    expect(screen.queryByRole("radio")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("shows the problem instead of crashing on a value of the wrong shape", () => {
    const props = { mode: "embedded", responseId: "r", value: null, onValueChange: vi.fn() };
    render(<ResponseFeedback {...(props as unknown as ResponseFeedbackProps)} />);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "The value needs a verdict, a list of reason ids and a comment.",
    );
  });

  it("passes axe in each state", async () => {
    for (const props of [
      { mode: "embedded" },
      { mode: "embedded", showValidation: true },
      { mode: "embedded", showValidation: true, initial: bad, reasonRule: "required" },
      { mode: "embedded", initial: bad, reasons: undefined },
      { mode: "embedded", initial: bad, disabled: true },
      { mode: "embedded", responseId: "" },
      { onSubmit: vi.fn(), initial: bad },
    ]) {
      const { container } = render(<Harness {...props} />);
      expect(await axe(container)).toHaveNoViolations();
      cleanup();
    }
  });
});

describe("ResponseFeedback saving", () => {
  it("never saves on a click on a thumb, only on Save", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<Harness onSubmit={onSubmit} />);
    await user.click(radio("Good"));
    expect(onSubmit).not.toHaveBeenCalled();
    await user.click(save());
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith({ responseId: "response-1", verdict: "good" });
  });

  it("can be finished with the keyboard alone", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<Harness onSubmit={onSubmit} reasonRule="required" />);
    await user.tab();
    await user.keyboard(" {ArrowRight}");
    await user.tab();
    expect(screen.getByRole("checkbox", { name: "Incorrect" })).toHaveFocus();
    await user.keyboard(" ");
    await user.tab();
    await user.tab();
    await user.tab();
    await user.keyboard("Wrong year");
    await user.tab();
    expect(save()).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith({
      responseId: "response-1",
      verdict: "bad",
      reasonIds: ["incorrect"],
      comment: "Wrong year",
    });
  });

  it("shows what's missing after the first try, and clears it as it's answered", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<Harness onSubmit={onSubmit} reasonRule="required" />);
    expect(screen.queryByText("Pick Good or Bad.")).toBeNull();
    await user.click(save());
    expect(screen.getByText("Pick Good or Bad.")).toBeInTheDocument();
    await user.click(radio("Bad"));
    expect(screen.queryByText("Pick Good or Bad.")).toBeNull();
    expect(screen.getByText("Pick at least one reason.")).toBeInTheDocument();
    await user.click(screen.getByRole("checkbox", { name: "Incorrect" }));
    expect(screen.queryByText("Pick at least one reason.")).toBeNull();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("locks everything while saving, and says when it's saving and saved", async () => {
    const user = userEvent.setup();
    const pending = deferred();
    const onSubmit = vi.fn(() => pending.promise);
    render(<Harness initial={good} onSubmit={onSubmit} />);
    const status = () => screen.getByRole("status");
    expect(status()).toBeEmptyDOMElement();
    // aria-busy can silence a live region inside the busy form.
    expect(form()).not.toContainElement(status());

    await user.click(save());
    expect(save()).toHaveTextContent("Saving…");
    expect(save()).toBeDisabled();
    expect(radio("Good")).toBeDisabled();
    expect(form()).toHaveAttribute("aria-busy", "true");
    expect(status()).toHaveTextContent("Saving feedback.");
    fireEvent.submit(form());
    expect(onSubmit).toHaveBeenCalledTimes(1);

    await act(async () => pending.resolve());
    expect(form()).toHaveAttribute("aria-busy", "false");
    expect(status()).toHaveTextContent("Feedback saved.");
    expect(save()).toBeEnabled();

    await user.click(radio("Bad"));
    expect(status()).toBeEmptyDOMElement();
  });

  it("drops the saved message when the app changes the value", async () => {
    const user = userEvent.setup();
    const props = { responseId: "r", reasons, onValueChange: vi.fn(), onSubmit: vi.fn() };
    const saved: ResponseFeedbackValue = { ...bad, reasonIds: ["incorrect"] };
    const { rerender } = render(<ResponseFeedback {...props} value={saved} />);
    await user.click(save());
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Feedback saved."));
    // The same answer in new objects is still the saved one.
    rerender(<ResponseFeedback {...props} value={{ ...saved, reasonIds: ["incorrect"] }} />);
    expect(screen.getByRole("status")).toHaveTextContent("Feedback saved.");
    rerender(<ResponseFeedback {...props} value={{ ...saved, reasonIds: ["incomplete"] }} />);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("keeps the answer after a failed save, says so, and can try again", async () => {
    const user = userEvent.setup();
    const error = new Error("offline");
    const onError = vi.fn();
    const onSubmit = vi.fn().mockRejectedValueOnce(error).mockResolvedValueOnce(undefined);
    render(<Harness initial={{ ...bad, reasonIds: ["incorrect"], comment: "Note" }} onSubmit={onSubmit} onError={onError} />);
    await user.click(save());
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't save. Your feedback is still here.");
    expect(onError).toHaveBeenCalledExactlyOnceWith(error);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    expect(screen.getByRole("checkbox", { name: "Incorrect" })).toBeChecked();
    expect(screen.getByRole("textbox")).toHaveValue("Note");
    expect(save()).toHaveFocus();

    await user.click(save());
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Feedback saved."));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("recovers when onSubmit throws right away and onError throws too", async () => {
    const user = userEvent.setup();
    const reportError = vi.fn();
    vi.stubGlobal("reportError", reportError);
    const broken = new Error("onError broke");
    render(
      <Harness
        initial={good}
        onSubmit={() => {
          throw new Error("no");
        }}
        onError={() => {
          throw broken;
        }}
      />,
    );
    await user.click(save());
    await waitFor(() => expect(reportError).toHaveBeenCalledWith(broken));
    expect(save()).toBeEnabled();
    vi.unstubAllGlobals();
  });

  it("saves with Ctrl+Enter or Cmd+Enter, once per press", async () => {
    const onSubmit = vi.fn();
    render(<Harness initial={bad} onSubmit={onSubmit} />);
    const box = screen.getByRole("textbox");
    fireEvent.keyDown(box, { key: "Enter", ctrlKey: true });
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Feedback saved."));
    fireEvent.keyDown(box, { key: "Enter", ctrlKey: true, repeat: true });
    expect(onSubmit).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(box, { key: "Enter", metaKey: true });
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(2));
    expect(screen.getByText("Ctrl / Cmd + Enter to submit")).toBeInTheDocument();
  });

  it("ignores a held Enter on Save, and Enter while composing text", () => {
    const onSubmit = vi.fn();
    render(<Harness initial={bad} onSubmit={onSubmit} />);
    // fireEvent returns false when the component stopped the browser's own click.
    expect(fireEvent.keyDown(save(), { key: "Enter", repeat: true })).toBe(false);
    const box = screen.getByRole("textbox");
    // In the comment, a held Enter still adds lines.
    expect(fireEvent.keyDown(box, { key: "Enter", repeat: true })).toBe(true);
    fireEvent.keyDown(box, { key: "Enter", ctrlKey: true, isComposing: true });
    fireEvent.keyDown(box, { key: "Enter", ctrlKey: true, keyCode: 229 });
    fireEvent.keyDown(box, { key: "Enter", ctrlKey: true, shiftKey: true });
    fireEvent.keyDown(box, { key: "Enter", ctrlKey: true, altKey: true });
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it.each([{ disabled: true }, { submitting: true }])("can't be saved while %o", (extra) => {
    const onSubmit = vi.fn();
    render(<Harness initial={good} onSubmit={onSubmit} {...extra} />);
    expect(save()).toBeDisabled();
    fireEvent.submit(form());
    fireEvent.keyDown(form(), { key: "Enter", ctrlKey: true });
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("doesn't claim it saved when the app runs the save itself with submitting", async () => {
    const user = userEvent.setup();
    const props = { responseId: "r", value: good, onValueChange: vi.fn(), onSubmit: vi.fn() };
    const { rerender } = render(<ResponseFeedback {...props} submitting={false} />);
    await user.click(save());
    rerender(<ResponseFeedback {...props} submitting />);
    expect(screen.getByRole("status")).toHaveTextContent("Saving feedback.");
    // The app's save failed, and the component was never told.
    rerender(<ResponseFeedback {...props} submitting={false} />);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });
});

describe("ResponseFeedback on a new response", () => {
  const props = { reasons, onValueChange: vi.fn() };

  it("lets the next response be saved while the last one is still saving", async () => {
    const user = userEvent.setup();
    const first = deferred();
    const onSubmit = vi.fn((decision: { responseId: string }) =>
      decision.responseId === "a" ? first.promise : Promise.resolve(),
    );
    const { rerender } = render(
      <ResponseFeedback {...props} responseId="a" value={good} onSubmit={onSubmit} />,
    );
    await user.click(save());
    rerender(<ResponseFeedback {...props} responseId="b" value={good} onSubmit={onSubmit} />);
    expect(save()).toBeEnabled();
    expect(screen.getByRole("status")).toBeEmptyDOMElement();

    // "a" finishing says nothing about "b", even though both answers are the same.
    await act(async () => first.resolve());
    expect(screen.getByRole("status")).toBeEmptyDOMElement();

    await user.click(save());
    expect(onSubmit).toHaveBeenLastCalledWith({ responseId: "b", verdict: "good" });
  });

  it("doesn't show the last response's failure or missing answers, but still reports the failure", async () => {
    const user = userEvent.setup();
    const first = deferred();
    const onError = vi.fn();
    const shared = { ...props, onSubmit: () => first.promise, onError };
    const { rerender } = render(<ResponseFeedback {...shared} responseId="a" value={good} />);
    await user.click(save());
    rerender(<ResponseFeedback {...shared} responseId="b" value={EMPTY_RESPONSE_FEEDBACK} />);
    await act(async () => first.reject(new Error("offline")));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(onError).toHaveBeenCalledTimes(1);

    await user.click(save());
    expect(screen.getByText("Pick Good or Bad.")).toBeInTheDocument();
    rerender(<ResponseFeedback {...shared} responseId="c" value={EMPTY_RESPONSE_FEEDBACK} />);
    expect(screen.queryByText("Pick Good or Bad.")).toBeNull();
  });
});
