import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { existingRubricFixture } from "../../fixtures/rubric-builder";
import { axe } from "jest-axe";
import { useState } from "react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { supportReplyRubric } from "../../fixtures/rubrics";
import * as builderState from "../../registry/evalcn/ui/rubric-builder-state";
import {
  RubricBuilder,
  newAnchorDraft,
  newCriterionDraft,
  rubricToBuilderValue,
  type CriterionDraft,
  type RubricBuilderCompletion,
  type RubricBuilderProps,
  type RubricBuilderValue,
  type RubricTestResult,
  type RubricTestSample,
} from "../../registry/evalcn/ui/rubric-builder";
import type { Rubric } from "../../registry/evalcn/ui/rubric-scorer-scoring";

type NumericDraft = Extract<CriterionDraft, { kind: "numeric" }>;
type BooleanDraft = Extract<CriterionDraft, { kind: "boolean" }>;
type ChoiceDraft = Extract<CriterionDraft, { kind: "categorical" }>;

function numeric(patch: Partial<NumericDraft> = {}): NumericDraft {
  return { ...(newCriterionDraft("numeric") as NumericDraft), id: "accuracy", label: "Accuracy", ...patch };
}
function yesNo(patch: Partial<BooleanDraft> = {}): BooleanDraft {
  return { ...(newCriterionDraft("boolean") as BooleanDraft), id: "polite", label: "Polite", ...patch };
}
function choice(patch: Partial<ChoiceDraft> = {}): ChoiceDraft {
  return { ...(newCriterionDraft("categorical") as ChoiceDraft), id: "tone", label: "Tone", ...patch };
}
function valueOf(...criteria: CriterionDraft[]): RubricBuilderValue {
  return { id: "helpfulness-v1", label: "", criteria };
}

type HarnessProps = Omit<RubricBuilderProps, "value" | "onValueChange"> & {
  initial?: RubricBuilderValue;
  onChange?: (value: RubricBuilderValue) => void;
};

function Harness({ initial = valueOf(numeric()), onChange, ...rest }: HarnessProps) {
  const [value, setValue] = useState(initial);
  const props = {
    ...rest,
    value,
    onValueChange: (next: RubricBuilderValue) => {
      setValue(next);
      onChange?.(next);
    },
  } as RubricBuilderProps;
  return <RubricBuilder {...props} />;
}

const box = (name: string) => screen.getByRole("textbox", { name });
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const save = () => button(/^Sav/);
/** The visible summary of the problems. */
const problems = () => screen.getByRole("group", { name: /to fix before saving$/ });
const region = (container: HTMLElement) =>
  container.querySelector("[aria-live='polite']") as HTMLElement;
const form = (container: HTMLElement) => container.querySelector("form") as HTMLFormElement;
const messageOf = (control: HTMLElement) =>
  (control.getAttribute("aria-describedby") ?? "")
    .split(" ")
    .map((id) => document.getElementById(id)?.textContent ?? "")
    .join(" ");
const last = <T,>(fn: { mock: { calls: T[][] } }) => fn.mock.calls[fn.mock.calls.length - 1][0];
function ctrlEnter(target: Element, init: KeyboardEventInit & { keyCode?: number } = {}) {
  return fireEvent.keyDown(target, { key: "Enter", ctrlKey: true, ...init });
}
function deferred() {
  let resolve: () => void = () => {};
  let reject: (error: Error) => void = () => {};
  const promise = new Promise<void>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

const NUMBER_MESSAGE = "Enter a decimal number, such as 4, -1 or 0.5.";
const SAVE_ERROR = "Couldn't save the rubric. Your changes are still here.";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("RubricBuilder editing", () => {
  it("names the form by its heading, with Rubric as the default", () => {
    render(<Harness onSubmit={vi.fn()} />);
    expect(screen.getByRole("form", { name: "Rubric" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Rubric" })).toBeInTheDocument();
    cleanup();
    render(<Harness onSubmit={vi.fn()} label="Support rubric" />);
    expect(screen.getByRole("form", { name: "Support rubric" })).toBeInTheDocument();
  });

  it("edits a criterion through native controls and reports each change", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const initial = valueOf(numeric(), yesNo());
    render(<Harness onSubmit={vi.fn()} initial={initial} onChange={onChange} />);
    await user.type(box("Label, criterion 2"), "!");
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(last(onChange)).toEqual({
      ...initial,
      criteria: [initial.criteria[0], { ...initial.criteria[1], label: "Polite!" }],
    });
    expect(last(onChange).criteria[0]).toBe(initial.criteria[0]);
    expect(screen.getByRole("group", { name: "Criterion 2: Polite!" })).toBeInTheDocument();
  });

  it("writes every field of each kind to its own place in the draft", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <Harness
        onSubmit={vi.fn()}
        initial={{
          id: "",
          label: "",
          criteria: [
            newCriterionDraft("numeric"),
            { ...newCriterionDraft("boolean"), scored: true } as CriterionDraft,
            { ...newCriterionDraft("categorical"), scored: true } as CriterionDraft,
          ],
        }}
        onChange={onChange}
      />,
    );
    await user.click(button("Add anchor to criterion 1"));
    const texts: Record<string, string> = {
      "Rubric id": "r1",
      "Rubric name (optional)": "Name",
      "Id, criterion 1": "a",
      "Label, criterion 1": "A",
      "Description (optional), criterion 1": "About A",
      "Weight, criterion 1": "7",
      "Lowest, criterion 1": "0",
      "Highest, criterion 1": "9",
      "Step (optional), criterion 1": "3",
      "Value, anchor 1 of criterion 1": "6",
      "Label, anchor 1 of criterion 1": "Good",
      "Description (optional), anchor 1 of criterion 1": "Quite good",
      "Id, criterion 2": "b",
      "Yes label, criterion 2": "Y",
      "No label, criterion 2": "N",
      "Yes description (optional), criterion 2": "Yd",
      "No description (optional), criterion 2": "Nd",
      "Score for yes, criterion 2": "0.9",
      "Score for no, criterion 2": "0.1",
      "Id, criterion 3": "c",
      "Value, option 2 of criterion 3": "v",
      "Label, option 2 of criterion 3": "V",
      "Description (optional), option 2 of criterion 3": "Vd",
      "Score, option 2 of criterion 3": "0.4",
    };
    for (const [name, text] of Object.entries(texts)) {
      fireEvent.change(box(name), { target: { value: text } });
      expect(box(name)).toHaveValue(text);
    }
    await user.click(screen.getByRole("radio", { name: "Lower, criterion 1" }));
    await user.click(screen.getByRole("checkbox", { name: "Required, criterion 1" }));
    await user.click(screen.getByRole("checkbox", { name: "Allow not applicable, criterion 1" }));
    const next = last(onChange);
    expect(next).toMatchObject({ id: "r1", label: "Name" });
    expect(next.criteria[0]).toMatchObject({
      id: "a", label: "A", description: "About A", weight: "7", min: "0", max: "9", step: "3",
      direction: "lower-is-better", required: false, allowNotApplicable: true,
      anchors: [{ value: "6", label: "Good", description: "Quite good" }],
    });
    expect(next.criteria[1]).toMatchObject({
      id: "b", trueLabel: "Y", falseLabel: "N", trueDescription: "Yd", falseDescription: "Nd",
      trueScore: "0.9", falseScore: "0.1",
    });
    expect(next.criteria[2]).toMatchObject({
      id: "c",
      options: [{ value: "", label: "" }, { value: "v", label: "V", description: "Vd", score: "0.4" }],
    });
  });

  it("fills a blank id from the label on blur, and never overwrites a typed id", async () => {
    const user = userEvent.setup();
    render(<Harness onSubmit={vi.fn()} initial={valueOf(newCriterionDraft("numeric"))} />);
    await user.type(box("Label, criterion 1"), "Factual accuracy (strict)");
    expect(box("Id, criterion 1")).toHaveValue("");
    await user.tab();
    expect(box("Id, criterion 1")).toHaveValue("factual-accuracy-strict");
    await user.type(box("Label, criterion 1"), " v2");
    await user.tab();
    expect(box("Id, criterion 1")).toHaveValue("factual-accuracy-strict");
  });

  it("numbers a filled id that another criterion already has, within 64 characters", async () => {
    const user = userEvent.setup();
    const long = "x".repeat(64);
    render(
      <Harness
        onSubmit={vi.fn()}
        initial={valueOf(
          numeric({ id: "tone" }), numeric({ id: "tone-2" }), numeric({ id: long }),
          newCriterionDraft("numeric"), newCriterionDraft("numeric"),
        )}
      />,
    );
    await user.type(box("Label, criterion 4"), "Tone");
    await user.type(box("Label, criterion 5"), long);
    await user.tab();
    expect(box("Id, criterion 4")).toHaveValue("tone-3");
    expect(box("Id, criterion 5")).toHaveValue(`${"x".repeat(62)}-2`);
  });

  it("doesn't fill the id when the whole window loses focus", async () => {
    const user = userEvent.setup();
    render(<Harness onSubmit={vi.fn()} initial={valueOf(newCriterionDraft("numeric"))} />);
    const label = box("Label, criterion 1");
    await user.type(label, "Fact");
    // The field gets blur, but it stays the active element.
    fireEvent.blur(label);
    expect(label).toHaveFocus();
    expect(box("Id, criterion 1")).toHaveValue("");
    await user.type(label, "ual accuracy");
    await user.tab();
    expect(box("Id, criterion 1")).toHaveValue("factual-accuracy");
  });

  it.each(["click", "tab"])("selects the filled id on %s, so typing replaces it", async (way) => {
    const user = userEvent.setup();
    render(<Harness onSubmit={vi.fn()} initial={valueOf(newCriterionDraft("numeric"))} />);
    await user.type(box("Label, criterion 1"), "Tone");
    await (way === "click" ? user.click(box("Id, criterion 1")) : user.tab());
    expect(box("Id, criterion 1")).toHaveFocus();
    await user.keyboard("mine");
    expect(box("Id, criterion 1")).toHaveValue("mine");
  });

  it("moves focus to a checkbox or radio clicked while an id waits to be filled", async () => {
    const user = userEvent.setup();
    const names = [["checkbox", "Required, criterion 1"], ["radio", "Lower, criterion 1"], ["radio", "Higher, criterion 1"]] as const;
    for (const [role, name] of names) {
      render(<Harness onSubmit={vi.fn()} initial={valueOf(newCriterionDraft("numeric"))} />);
      await user.type(box("Label, criterion 1"), "Tone");
      const control = screen.getByRole(role, { name });
      await user.click(control);
      expect(control).toHaveFocus();
      expect(box("Id, criterion 1")).toHaveValue("tone");
      if (role === "checkbox") expect(control).not.toBeChecked();
      else expect(control).toBeChecked();
      cleanup();
    }
  });

  it("shows a locked id as read-only with the reason", () => {
    render(<Harness onSubmit={vi.fn()} initial={rubricToBuilderValue(supportReplyRubric)} />);
    const id = box("Id, criterion 1");
    expect(id).toHaveAttribute("readonly");
    expect(messageOf(id)).toBe("Saved scores use this id, so it can't change.");
    const optionValue = box("Value, option 1 of criterion 4");
    expect(optionValue).toHaveAttribute("readonly");
    expect(messageOf(optionValue)).toBe("Saved scores use this value, so it can't change.");
    cleanup();
    render(<Harness onSubmit={vi.fn()} />);
    expect(box("Id, criterion 1")).not.toHaveAttribute("readonly");
  });

  it("shows each weight's share of the total", () => {
    render(<Harness onSubmit={vi.fn()} initial={valueOf(numeric({ weight: "2" }), numeric({ id: "b", weight: "3" }))} />);
    expect(messageOf(box("Weight, criterion 1"))).toBe("40% of the total");
    expect(messageOf(box("Weight, criterion 2"))).toBe("60% of the total");
    cleanup();
    render(<Harness onSubmit={vi.fn()} initial={valueOf(numeric({ weight: "2" }), yesNo({ weight: "3" }))} />);
    expect(messageOf(box("Weight, criterion 1"))).toBe("100% of the total");
    expect(messageOf(box("Weight, criterion 2"))).toBe("Doesn't count toward the score");
    cleanup();
    render(
      <Harness
        onSubmit={vi.fn()}
        initial={valueOf(numeric({ weight: "1" }), numeric({ id: "b", weight: "2" }), numeric({ id: "c", weight: "x" }))}
      />,
    );
    expect(messageOf(box("Weight, criterion 1"))).toBe("33.3% of the total");
    expect(messageOf(box("Weight, criterion 3"))).toBe("No share yet");
  });

  it("says when no criterion has weight, and only then", () => {
    const note = "No criterion has weight, so the score will be empty.";
    const cases: [RubricBuilderValue, boolean][] = [
      [valueOf(numeric({ weight: "0" }), numeric({ id: "b", weight: "0.0" })), true],
      [valueOf(yesNo()), true],
      [valueOf(), true],
      [valueOf(numeric({ weight: "0" }), numeric({ id: "b", weight: "" })), false],
      [valueOf(numeric({ weight: "0" }), numeric({ id: "b", weight: "1" })), false],
      [valueOf(numeric({ weight: "0" }), yesNo({ weight: "3" })), true],
    ];
    for (const [initial, shown] of cases) {
      render(<Harness onSubmit={vi.fn()} initial={initial} />);
      expect(screen.queryAllByText(note)).toHaveLength(shown ? 1 : 0);
      cleanup();
    }
  });

  it("shows scores only while the criterion counts toward the score", async () => {
    const user = userEvent.setup();
    render(<Harness onSubmit={vi.fn()} initial={valueOf(yesNo(), choice())} />);
    expect(screen.queryByRole("textbox", { name: /^Score/ })).toBeNull();
    await user.click(screen.getByRole("checkbox", { name: "Counts toward the score, criterion 1" }));
    expect(box("Score for yes, criterion 1")).toHaveValue("1");
    expect(box("Score for no, criterion 1")).toHaveValue("0");
    await user.click(screen.getByRole("checkbox", { name: "Counts toward the score, criterion 2" }));
    expect(box("Score, option 2 of criterion 2")).toHaveValue("");
  });

  it("changes a criterion's type, keeping the common fields", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const before = numeric({ description: "Is it right?", weight: "4", required: false, idLocked: true, origin: "existing" });
    render(<Harness onSubmit={vi.fn()} initial={valueOf(before)} onChange={onChange} />);
    const select = screen.getByRole("combobox", { name: "Type, criterion 1" });
    expect(within(select).getAllByRole("option").map((o) => o.textContent)).toEqual([
      "Number scale", "Yes / No", "Choice",
    ]);
    await user.selectOptions(select, "Choice");
    await user.click(button("Change type"));
    const after = last(onChange).criteria[0];
    expect(after).toMatchObject({
      kind: "categorical", key: before.key, origin: "existing", id: "accuracy", label: "Accuracy",
      description: "Is it right?", weight: "4", required: false, idLocked: true,
    });
    expect(after).not.toHaveProperty("min");
    expect(select).toHaveFocus();
  });

  it("keeps a typed decimal exactly as typed, one character at a time", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onSubmit={vi.fn()} initial={valueOf(numeric({ weight: "", min: "" }))} onChange={onChange} />);
    for (const [name, text, field] of [
      ["Weight, criterion 1", "1.05", "weight"],
      ["Lowest, criterion 1", "-0.5", "min"],
    ] as const) {
      const input = box(name);
      expect(input).toHaveAttribute("type", "text");
      expect(input).not.toHaveAttribute("inputmode");
      await user.click(input);
      for (let length = 1; length <= text.length; length += 1) {
        await user.keyboard(text[length - 1]);
        expect(input).toHaveValue(text.slice(0, length));
      }
      expect(last(onChange).criteria[0]).toMatchObject({ [field]: text });
    }
  });
});

describe("RubricBuilder adding, moving and removing", () => {
  it("adds a criterion of the chosen type and focuses its label", async () => {
    const user = userEvent.setup();
    render(<Harness onSubmit={vi.fn()} />);
    await user.selectOptions(screen.getByRole("combobox", { name: "Type of the new criterion" }), "Yes / No");
    await user.click(button("Add criterion"));
    expect(screen.getByRole("combobox", { name: "Type, criterion 2" })).toHaveValue("boolean");
    expect(box("Label, criterion 2")).toHaveFocus();
  });

  it("moves a criterion, keeps focus on the moved criterion, and announces it", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <Harness onSubmit={vi.fn()} initial={valueOf(numeric(), numeric({ id: "b", label: "" }), numeric({ id: "c", label: "Tone" }))} />,
    );
    expect(button("Move up criterion 1, Accuracy")).toBeDisabled();
    expect(button("Move down criterion 3, Tone")).toBeDisabled();

    await user.click(button("Move down criterion 1, Accuracy"));
    expect(button("Move down criterion 2, Accuracy")).toHaveFocus();
    expect(region(container)).toHaveTextContent("Moved Accuracy to position 2 of 3.");

    // At the end, "Move down" is disabled, so focus goes to "Move up".
    await user.click(button("Move down criterion 2, Accuracy"));
    expect(button("Move down criterion 3, Accuracy")).toBeDisabled();
    expect(button("Move up criterion 3, Accuracy")).toHaveFocus();

    await user.click(button("Move up criterion 2, Tone"));
    expect(button("Move up criterion 1, Tone")).toBeDisabled();
    expect(button("Move down criterion 1, Tone")).toHaveFocus();

    await user.click(button("Move down criterion 2, Untitled"));
    expect(region(container)).toHaveTextContent("Moved Untitled to position 3 of 3.");
  });

  it("announces the same message again when it repeats", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <Harness onSubmit={vi.fn()} initial={valueOf(numeric(), numeric({ id: "b" }), numeric({ id: "c", label: "Tone" }))} />,
    );
    const text = "Moved Accuracy to position 2 of 3.";
    await user.click(button("Move down criterion 1, Accuracy"));
    const first = region(container).querySelector("p");
    expect(first).toHaveTextContent(text);
    await user.click(button("Move down criterion 1, Accuracy"));
    const second = region(container).querySelector("p");
    expect(second).toHaveTextContent(text);
    expect(second).not.toBe(first);
    expect(region(container).querySelectorAll("p")).toHaveLength(1);
  });

  it("clears the last announcement on the next edit, so it never goes stale", async () => {
    const user = userEvent.setup();
    const { container } = render(<Harness onSubmit={vi.fn()} initial={valueOf(numeric(), numeric({ id: "b" }))} />);
    await user.click(button("Move down criterion 1, Accuracy"));
    expect(region(container)).not.toBeEmptyDOMElement();
    await user.type(box("Label, criterion 1"), "x");
    expect(region(container)).toBeInTheDocument();
    expect(region(container)).toBeEmptyDOMElement();
  });

  it("keeps each criterion's better-is choice through a move", async () => {
    const user = userEvent.setup();
    render(
      <Harness onSubmit={vi.fn()} initial={valueOf(numeric({ direction: "lower-is-better" }), numeric({ id: "b", label: "Tone" }))} />,
    );
    await user.click(button("Move down criterion 1, Accuracy"));
    expect(screen.getByRole("radio", { name: "Higher, criterion 1" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Lower, criterion 2" })).toBeChecked();
  });

  it("adds, moves and removes anchors, keeping focus on the row", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container } = render(<Harness onSubmit={vi.fn()} onChange={onChange} />);
    for (const [n, label] of [[1, "Low"], [2, "High"]] as const) {
      await user.click(button("Add anchor to criterion 1"));
      expect(box(`Value, anchor ${n} of criterion 1`)).toHaveFocus();
      await user.type(box(`Label, anchor ${n} of criterion 1`), label);
    }
    const labels = () => (last(onChange).criteria[0] as NumericDraft).anchors.map((a) => a.label);

    await user.click(button("Move up anchor 2 of criterion 1"));
    expect(labels()).toEqual(["High", "Low"]);
    expect(button("Move down anchor 1 of criterion 1")).toHaveFocus();
    expect(region(container)).toHaveTextContent("Moved High to position 1 of 2.");

    await user.click(button("Remove anchor 1 of criterion 1"));
    await user.click(button("Remove"));
    expect(labels()).toEqual(["Low"]);
    expect(box("Value, anchor 1 of criterion 1")).toHaveFocus();
    await user.click(button("Remove anchor 1 of criterion 1"));
    await user.click(button("Remove"));
    expect(labels()).toEqual([]);
    expect(button("Add anchor to criterion 1")).toHaveFocus();
  });

  it("adds, moves and removes options", async () => {
    const user = userEvent.setup();
    render(<Harness onSubmit={vi.fn()} initial={valueOf(choice())} />);
    await user.click(button("Add option to criterion 1"));
    expect(box("Value, option 3 of criterion 1")).toHaveFocus();
    await user.keyboard("warm");
    await user.click(button("Move up option 3 of criterion 1"));
    expect(box("Value, option 2 of criterion 1")).toHaveValue("warm");
    expect(button("Move up option 2 of criterion 1")).toHaveFocus();
    await user.click(button("Remove option 1 of criterion 1"));
    expect(box("Value, option 1 of criterion 1")).toHaveValue("warm");
    expect(box("Value, option 1 of criterion 1")).toHaveFocus();
  });

  it("removes a criterion and moves focus to the next, the previous, then Add criterion", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <Harness onSubmit={vi.fn()} initial={valueOf(numeric(), numeric({ id: "b", label: "B" }), numeric({ id: "c", label: "C" }))} />,
    );
    await user.click(button("Remove criterion 1, Accuracy"));
    await user.click(button("Remove"));
    expect(screen.getByRole("group", { name: "Criterion 1: B" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Type, criterion 1" })).toHaveFocus();
    expect(region(container)).toHaveTextContent("Removed Accuracy.");
    await user.click(button("Remove criterion 2, C"));
    await user.click(button("Remove"));
    expect(screen.getByRole("combobox", { name: "Type, criterion 1" })).toHaveFocus();
    await user.click(button("Remove criterion 1, B"));
    await user.click(button("Remove"));
    expect(button("Add criterion")).toHaveFocus();
  });

  it("gives every repeated control a distinct accessible name", () => {
    const anchors = () => [newAnchorDraft(), newAnchorDraft()];
    const { container } = render(
      <Harness
        onSubmit={vi.fn()}
        initial={valueOf(
          numeric({ label: "", anchors: anchors() }),
          numeric({ label: "", anchors: anchors() }),
          choice({ scored: true }),
          yesNo({ scored: true }),
        )}
      />,
    );
    const scope = within(container);
    for (const role of ["button", "textbox", "checkbox", "combobox", "radio", "radiogroup", "group"] as const) {
      const controls = scope.getAllByRole(role);
      const names: string[] = [];
      scope.getAllByRole(role, { name: (name) => names.push(name) > 0 });
      expect(names, role).toHaveLength(controls.length);
      expect(new Set(names).size, role).toBe(controls.length);
    }
    expect(button("Move up criterion 2, Untitled")).toBeInTheDocument();
    expect(button("Remove anchor 2 of criterion 1")).toBeInTheDocument();
  });
});

describe("RubricBuilder validation", () => {
  it("shows no issues until submit, then marks each invalid field and summarizes", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<Harness onSubmit={onSubmit} initial={valueOf(numeric({ max: "" }), numeric({ id: "b", label: "B", weight: "-" }))} />);
    const max = box("Highest, criterion 1");
    expect(max).not.toHaveAttribute("aria-invalid");
    expect(screen.queryByRole("alert")).toBeNull();

    await user.click(save());
    expect(onSubmit).not.toHaveBeenCalled();
    expect(max).toHaveAttribute("aria-invalid", "true");
    expect(messageOf(max)).toBe(NUMBER_MESSAGE);
    expect(messageOf(box("Weight, criterion 2"))).toBe(`No share yet ${NUMBER_MESSAGE}`);
    expect(document.querySelectorAll('[aria-invalid="true"]')).toHaveLength(2);
    expect(screen.getByRole("alert")).toHaveTextContent("2 problems to fix before saving");

    await user.click(button("Criterion 2: 1 problem"));
    expect(box("Weight, criterion 2")).toHaveFocus();

    await user.type(max, "5");
    expect(max).not.toHaveAttribute("aria-invalid");
    expect(problems()).toHaveAccessibleName("1 problem to fix before saving");
  });

  it("alerts once per save attempt, while the summary keeps up with each edit", async () => {
    const user = userEvent.setup();
    render(<Harness onSubmit={vi.fn()} initial={valueOf(numeric({ max: "", weight: "" }))} />);
    await user.click(save());
    expect(screen.getByRole("alert").textContent).toBe("2 problems to fix before saving");
    expect(screen.getByRole("alert")).not.toContainElement(problems());
    await user.type(box("Highest, criterion 1"), "5");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(problems()).toHaveAccessibleName("1 problem to fix before saving");
    await user.clear(box("Highest, criterion 1"));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(problems()).toHaveAccessibleName("2 problems to fix before saving");
    await user.click(save());
    expect(screen.getByRole("alert").textContent).toBe("2 problems to fix before saving");
  });

  it("leads from beside Save to the summary", async () => {
    const user = userEvent.setup();
    render(<Harness onSubmit={vi.fn()} initial={valueOf(numeric({ max: "" }))} />);
    expect(screen.queryByRole("button", { name: /^Not saved/ })).toBeNull();
    await user.click(save());
    await user.click(button("Not saved. See the problems at the top."));
    expect(problems()).toHaveFocus();
  });

  it("asks for an id in place of the hint while the id is missing", async () => {
    const user = userEvent.setup();
    render(<Harness onSubmit={vi.fn()} initial={valueOf(newCriterionDraft("numeric"))} />);
    const id = box("Id, criterion 1");
    expect(messageOf(id)).toBe("Leave it blank to fill it from the label.");
    await user.click(save());
    expect(messageOf(id)).toBe("Add an id.");
    await user.type(id, "a");
    expect(messageOf(id)).toBe("Leave it blank to fill it from the label.");
  });

  it("lists rubric-level issues in the summary and marks the rubric id", async () => {
    const user = userEvent.setup();
    render(<Harness onSubmit={vi.fn()} initial={{ id: "", label: "", criteria: [] }} />);
    await user.click(save());
    const list = problems();
    expect(screen.getByRole("alert")).toHaveTextContent("2 problems to fix before saving");
    expect(list).toHaveTextContent("Rubric id must not be empty.");
    expect(list).toHaveTextContent("Rubric needs at least 1 criterion.");
    expect(box("Rubric id")).toHaveAttribute("aria-invalid", "true");
    expect(messageOf(box("Rubric id"))).toBe("Rubric id must not be empty.");
  });

  it("shows an issue that has no field, and the summary leads to it", async () => {
    const user = userEvent.setup();
    render(<Harness onSubmit={vi.fn()} initial={valueOf(choice({ options: [] }))} />);
    await user.click(save());
    const group = screen.getByRole("group", { name: "Criterion 1: Tone" });
    expect(messageOf(group)).toBe('Criterion "tone": needs at least 2 options, got 0.');
    await user.click(button("Criterion 1: 1 problem"));
    expect(document.activeElement).toHaveTextContent("needs at least 2 options");
  });

  it("shows issues on fields that are hidden or that it doesn't know, and marks kind and direction", () => {
    const criterion = numeric();
    const issue = (field: string, message: string, itemKey: string | null = null) => ({
      code: "some-later-code", criterionKey: criterion.key, field, itemKey, message,
    });
    vi.spyOn(builderState, "getRubricBuilderCompletion").mockReturnValue({
      status: "invalid",
      issues: [
        issue("true-score", "Hidden field."),
        issue("brand-new-field", "Unknown field."),
        issue("anchor-label", "Unknown anchor.", "gone"),
        issue("kind", "Bad kind."),
        issue("direction", "Bad direction."),
      ],
    } as unknown as RubricBuilderCompletion);
    render(<Harness mode="embedded" initial={valueOf(criterion)} showValidation />);
    expect(screen.getByRole("alert")).toHaveTextContent("5 problems to fix before saving");
    expect(messageOf(screen.getByRole("group", { name: "Criterion 1: Accuracy" }))).toBe(
      "Hidden field.Unknown field.Unknown anchor.",
    );
    expect(messageOf(screen.getByRole("combobox", { name: "Type, criterion 1" }))).toBe("Bad kind.");
    expect(messageOf(screen.getByRole("radiogroup", { name: "Better is, criterion 1" }))).toBe("Bad direction.");
  });

  it("keeps a typed hex value as typed and marks it invalid", async () => {
    const user = userEvent.setup();
    render(<Harness onSubmit={vi.fn()} initial={valueOf(numeric({ weight: "" }))} />);
    const weight = box("Weight, criterion 1");
    await user.type(weight, "0x10");
    expect(weight).toHaveValue("0x10");
    await user.click(save());
    expect(weight).toHaveValue("0x10");
    expect(weight).toHaveAttribute("aria-invalid", "true");
    expect(messageOf(weight)).toContain(NUMBER_MESSAGE);
  });

  it("says the count again when saving again with the same problems", async () => {
    const user = userEvent.setup();
    render(<Harness onSubmit={vi.fn()} initial={valueOf(numeric({ max: "" }))} />);
    await user.click(save());
    const first = screen.getByRole("alert");
    await user.click(save());
    expect(screen.getByRole("alert")).toHaveTextContent("1 problem to fix before saving");
    expect(screen.getByRole("alert")).not.toBe(first);
  });

  it("renders no form and no submit button in embedded mode, and shows issues with showValidation", () => {
    const value = valueOf(numeric({ max: "" }));
    const { container, rerender } = render(<RubricBuilder mode="embedded" value={value} onValueChange={vi.fn()} />);
    expect(container.querySelector("form")).toBeNull();
    expect(container.querySelector("[type=submit]")).toBeNull();
    expect(screen.queryByText(/Ctrl/)).toBeNull();
    expect(screen.getByRole("region", { name: "Rubric" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
    rerender(<RubricBuilder mode="embedded" value={value} onValueChange={vi.fn()} showValidation />);
    expect(screen.getByRole("alert")).toHaveTextContent("1 problem to fix before saving");
    expect(box("Highest, criterion 1")).toHaveAttribute("aria-invalid", "true");
  });
});

describe("RubricBuilder saving", () => {
  const complete = valueOf(numeric());

  it("submits the converted rubric once, with a null revision, even on a double submit", async () => {
    const user = userEvent.setup();
    const wait = deferred();
    const onSubmit = vi.fn(() => wait.promise);
    const { container } = render(<Harness onSubmit={onSubmit} initial={complete} />);
    act(() => {
      save().click();
      save().click();
    });
    await user.click(save());
    ctrlEnter(form(container));
    fireEvent.submit(form(container));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith(
      {
        id: "helpfulness-v1",
        criteria: [
          {
            id: "accuracy", label: "Accuracy", kind: "numeric", min: 1, max: 5, weight: 1,
            direction: "higher-is-better", required: true, allowNotApplicable: false,
          },
        ],
      },
      null,
    );
    expect(button("Saving…")).toBeDisabled();
    await act(async () => wait.resolve());
    expect(button("Save rubric")).toBeEnabled();
  });

  it("passes the revision comparison when a published rubric is given", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const published: Rubric = {
      id: "helpfulness-v1",
      criteria: [{ id: "accuracy", label: "Accuracy", kind: "numeric", min: 1, max: 5, direction: "higher-is-better" }],
    };
    render(<Harness onSubmit={onSubmit} publishedRubric={published} initial={valueOf(numeric({ max: "10" }))} />);
    await user.click(save());
    expect(onSubmit.mock.calls[0][1]).toMatchObject({
      status: "compared",
      comparable: false,
      breakingChanges: [{ code: "range-changed", message: "Accuracy's range changed from 1-5 to 1-10." }],
    });
  });

  it("keeps the draft after a rejected save and calls onError", async () => {
    const user = userEvent.setup();
    const boom = new Error("down");
    const onError = vi.fn();
    const onChange = vi.fn();
    render(<Harness onSubmit={() => Promise.reject(boom)} onError={onError} onChange={onChange} initial={complete} />);
    await user.click(save());
    expect(await screen.findByRole("alert")).toHaveTextContent(SAVE_ERROR);
    expect(onError).toHaveBeenCalledWith(boom);
    expect(onChange).not.toHaveBeenCalled();
    expect(box("Label, criterion 1")).toHaveValue("Accuracy");
    // An edit makes the message out of date.
    await user.type(box("Label, criterion 1"), "!");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("reports an onError that throws without leaving the form stuck", async () => {
    const user = userEvent.setup();
    const reportError = vi.fn();
    vi.stubGlobal("reportError", reportError);
    const thrown = new Error("callback");
    render(
      <Harness
        onSubmit={() => { throw new Error("sync"); }}
        onError={() => { throw thrown; }}
        initial={complete}
      />,
    );
    await user.click(save());
    await waitFor(() => expect(reportError).toHaveBeenCalledWith(thrown));
    expect(button("Save rubric")).toBeEnabled();
  });

  it("hides the save error while a submit is pending", async () => {
    const user = userEvent.setup();
    const wait = deferred();
    const onSubmit = vi.fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error("no"))
      .mockReturnValueOnce(wait.promise);
    const props = { value: complete, onValueChange: vi.fn(), onSubmit };
    const { rerender } = render(<RubricBuilder {...props} />);
    await user.click(save());
    expect(await screen.findByRole("alert")).toHaveTextContent(SAVE_ERROR);
    rerender(<RubricBuilder {...props} submitting />);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(button("Saving…")).toBeDisabled();
    rerender(<RubricBuilder {...props} />);
    expect(screen.getByRole("alert")).toHaveTextContent(SAVE_ERROR);
    await user.click(save());
    expect(screen.queryByRole("alert")).toBeNull();
    await act(async () => wait.resolve());
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it.each(["resolve", "reject"] as const)(
    "returns focus to Save when a save that %ss dropped it to the body",
    async (outcome) => {
      const user = userEvent.setup();
      const wait = deferred();
      render(<Harness onSubmit={() => wait.promise} initial={complete} />);
      await user.click(box("Label, criterion 1"));
      ctrlEnter(box("Label, criterion 1"));
      // Browsers drop focus from a control when it is disabled. jsdom doesn't.
      act(() => (document.activeElement as HTMLElement).blur());
      expect(document.body).toHaveFocus();
      await act(async () => (outcome === "resolve" ? wait.resolve() : wait.reject(new Error("down"))));
      expect(save()).toHaveFocus();
    },
  );

  it("leaves focus alone after a save when the person has moved on", async () => {
    const user = userEvent.setup();
    const wait = deferred();
    render(
      <>
        <Harness onSubmit={() => wait.promise} initial={complete} />
        <button type="button">Elsewhere</button>
      </>,
    );
    await user.click(save());
    act(() => button("Elsewhere").focus());
    await act(async () => wait.resolve());
    expect(button("Elsewhere")).toHaveFocus();
  });

  it("waits for an external submitting to clear before returning focus", async () => {
    const user = userEvent.setup();
    const wait = deferred();
    const props = { value: complete, onValueChange: vi.fn(), onSubmit: () => wait.promise };
    const { rerender } = render(<RubricBuilder {...props} />);
    await user.click(save());
    rerender(<RubricBuilder {...props} submitting />);
    act(() => save().blur());
    await act(async () => wait.resolve());
    expect(document.body).toHaveFocus();
    rerender(<RubricBuilder {...props} />);
    expect(save()).toHaveFocus();
  });

  it("submits with Ctrl+Enter from a field", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<Harness onSubmit={onSubmit} initial={complete} />);
    expect(screen.getByText("Ctrl / Cmd + Enter to save")).toBeInTheDocument();
    await user.click(box("Description (optional), criterion 1"));
    await user.keyboard("{Control>}{Enter}{/Control}");
    expect(onSubmit).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(save()).toBeEnabled());
    await user.click(box("Description (optional), criterion 1"));
    await user.keyboard("{Meta>}{Enter}{/Meta}");
    expect(onSubmit).toHaveBeenCalledTimes(2);
  });

  it("fills a blank id when saving from inside the label field", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<Harness onSubmit={onSubmit} initial={valueOf(newCriterionDraft("numeric"))} />);
    await user.type(box("Label, criterion 1"), "Tone of voice");
    await user.keyboard("{Control>}{Enter}{/Control}");
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0][0].criteria[0].id).toBe("tone-of-voice");
    expect(box("Id, criterion 1")).toHaveValue("tone-of-voice");
  });

  it("keeps focus in the label field through a press on a button, then fills the id", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<Harness onSubmit={onSubmit} initial={valueOf(newCriterionDraft("numeric"))} />);
    await user.click(save());
    const label = box("Label, criterion 1");
    await user.type(label, "Tone");
    // Filling the id here would remove the summary and move Save from under the pointer.
    await user.pointer({ keys: "[MouseLeft>]", target: save() });
    expect(label).toHaveFocus();
    expect(problems()).toBeInTheDocument();
    await user.pointer({ keys: "[/MouseLeft]", target: save() });
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0][0].criteria[0].id).toBe("tone");
  });

  it("fills the id when a press on Add criterion moves focus on, keeping the new criterion", async () => {
    const user = userEvent.setup();
    render(<Harness onSubmit={vi.fn()} initial={valueOf(newCriterionDraft("numeric"))} />);
    await user.type(box("Label, criterion 1"), "Tone");
    await user.click(button("Add criterion"));
    expect(box("Label, criterion 2")).toHaveFocus();
    expect(box("Id, criterion 1")).toHaveValue("tone");
  });

  it("calls nothing on Ctrl+Enter while submitting or disabled", () => {
    for (const extra of [{ submitting: true }, { disabled: true }]) {
      const onSubmit = vi.fn();
      const { container } = render(<Harness onSubmit={onSubmit} initial={complete} {...extra} />);
      ctrlEnter(form(container));
      fireEvent.submit(form(container));
      expect(onSubmit).not.toHaveBeenCalled();
      expect(save()).toBeDisabled();
      cleanup();
    }
  });

  it("disables every control that edits or saves, and removes none", () => {
    const initial = valueOf(numeric({ anchors: [newAnchorDraft()] }), yesNo({ scored: true }), choice({ scored: true }));
    const { container, rerender } = render(
      <RubricBuilder value={initial} onValueChange={vi.fn()} onSubmit={vi.fn()} />,
    );
    const controls = () => [...container.querySelectorAll("input, select, textarea, button")];
    const before = controls().length;
    rerender(<RubricBuilder value={initial} onValueChange={vi.fn()} onSubmit={vi.fn()} disabled />);
    expect(controls()).toHaveLength(before);
    // Opening and closing only changes what is shown, so a locked rubric can still be read.
    const views = screen.getAllByRole("button", { name: /^(Criterion \d: |Expand all|Collapse all)/ });
    expect(views).toHaveLength(5);
    for (const control of controls()) {
      if (views.includes(control as HTMLElement)) expect(control).toBeEnabled();
      else expect(control).toBeDisabled();
    }
  });

  it("submits once for a held Ctrl+Enter, and ignores modified or composing presses", async () => {
    const onSubmit = vi.fn();
    render(<Harness onSubmit={onSubmit} initial={complete} />);
    const field = box("Label, criterion 1");
    ctrlEnter(field, { altKey: true });
    ctrlEnter(field, { shiftKey: true });
    ctrlEnter(field, { isComposing: true });
    ctrlEnter(field, { keyCode: 229 });
    expect(onSubmit).not.toHaveBeenCalled();
    ctrlEnter(field);
    await waitFor(() => expect(save()).toBeEnabled());
    ctrlEnter(field, { repeat: true });
    ctrlEnter(field, { repeat: true });
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it.each(["form", "embedded"] as const)("stops a held Enter from repeating anything in %s mode, but not in a textarea", (mode) => {
    render(<Harness {...(mode === "form" ? { onSubmit: vi.fn() } : { mode })} initial={complete} />);
    const targets = [box("Label, criterion 1"), button("Add criterion"), button("Add anchor to criterion 1")];
    if (mode === "form") targets.push(save());
    for (const target of targets) {
      // fireEvent returns false when the default action was prevented.
      expect(fireEvent.keyDown(target, { key: "Enter", repeat: true })).toBe(false);
      expect(fireEvent.keyDown(target, { key: "Enter" })).toBe(true);
      expect(fireEvent.keyDown(target, { key: "a", repeat: true })).toBe(true);
    }
    expect(fireEvent.keyDown(box("Description (optional), criterion 1"), { key: "Enter", repeat: true })).toBe(true);
  });

  it("hides the issues of a later draft again after a successful save", async () => {
    const user = userEvent.setup();
    render(<Harness onSubmit={vi.fn()} initial={complete} />);
    await user.click(save());
    await waitFor(() => expect(save()).toBeEnabled());
    await user.clear(box("Highest, criterion 1"));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("has no axe violations, valid and invalid", async () => {
    const user = userEvent.setup();
    const valid = render(<Harness onSubmit={vi.fn()} initial={rubricToBuilderValue(supportReplyRubric)} />);
    expect(await axe(valid.container)).toHaveNoViolations();
    cleanup();
    const invalid = render(
      <Harness
        onSubmit={vi.fn()}
        initial={{ id: "", label: "", criteria: [numeric({ max: "", anchors: [newAnchorDraft()] }), choice({ options: [] }), choice({ scored: true })] }}
      />,
    );
    await user.click(save());
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(await axe(invalid.container)).toHaveNoViolations();
  });
});

describe("RubricBuilder changes from the published rubric", () => {
  const published: Rubric = {
    id: "helpfulness-v1",
    criteria: [{ id: "accuracy", label: "Accuracy", kind: "numeric", min: 1, max: 5, direction: "higher-is-better" }],
  };
  const heading = "Changes from the published rubric";
  const section = () => screen.getByRole("region", { name: heading });
  const summary = () => within(section()).getByRole("status");
  const listed = () => within(section()).queryAllByRole("listitem").map((li) => li.textContent);
  const show = (patch: Partial<NumericDraft>, extra: Partial<HarnessProps> = {}) =>
    render(
      <Harness onSubmit={vi.fn()} publishedRubric={published} initial={valueOf(numeric(patch))} {...(extra as object)} />,
    );

  it("renders nothing without a published rubric", () => {
    render(<Harness onSubmit={vi.fn()} />);
    expect(screen.queryByRole("heading", { name: heading })).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("sits after the criteria and before Save, under a level 3 heading", () => {
    show({});
    const title = screen.getByRole("heading", { level: 3, name: heading });
    const follows = Node.DOCUMENT_POSITION_FOLLOWING;
    expect(button("Add criterion").compareDocumentPosition(title) & follows).toBeTruthy();
    expect(title.compareDocumentPosition(save()) & follows).toBeTruthy();
    expect(summary()).toHaveTextContent(/^No changes from the published rubric\.$/);
  });

  it("lists breaking changes outside the status, and keeps the status as it was while they change", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    show({ max: "10" }, { onSubmit });
    const text = "1 change affects scores saved against the published rubric:";
    expect(summary().textContent).toBe(text);
    expect(listed()).toEqual(["Accuracy's range changed from 1-5 to 1-10."]);
    expect(within(summary()).queryByRole("list")).toBeNull();
    expect(within(section()).queryByRole("alert")).toBeNull();
    expect(within(section()).queryByText(/other change/)).toBeNull();

    const status = summary();
    await user.type(box("Highest, criterion 1"), "0");
    expect(listed()).toEqual(["Accuracy's range changed from 1-5 to 1-100."]);
    expect(summary()).toBe(status);
    expect(status.textContent).toBe(text);

    await user.click(save());
    expect(onSubmit.mock.calls[0][1]).toMatchObject({ status: "compared", comparable: false });
  });

  it("counts several breaking changes, then the others", () => {
    show({ max: "10", weight: "2", step: "0.5" });
    expect(summary().textContent).toBe("2 changes affect scores saved against the published rubric:");
    expect(listed()).toEqual([
      "Accuracy's range changed from 1-5 to 1-10.",
      "Accuracy's weight changed from 1 to 2.",
    ]);
    expect(section()).toHaveTextContent("1 other change doesn't affect saved scores.");
    cleanup();
    show({ max: "10", step: "0.5", required: false });
    expect(section()).toHaveTextContent("2 other changes don't affect saved scores.");
    expect(summary()).not.toHaveTextContent("other");
  });

  it("says when no change affects saved scores", () => {
    show({ label: "Factual accuracy" });
    expect(summary().textContent).toBe("1 change doesn't affect scores saved against the published rubric.");
    expect(listed()).toEqual([]);
    cleanup();
    show({ label: "Factual accuracy", required: false });
    expect(summary().textContent).toBe("2 changes don't affect scores saved against the published rubric.");
  });

  it("asks for the problems to be fixed first while the draft is incomplete", async () => {
    const user = userEvent.setup();
    show({ max: "" });
    expect(summary().textContent).toBe("Finish the rubric to compare it with the published one.");
    await user.click(save());
    expect(summary().textContent).toBe("Fix the problems above to compare with the published rubric.");
    expect(listed()).toEqual([]);
  });

  it("names the problems of an invalid published rubric, and never blocks saving", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    show({}, { onSubmit, publishedRubric: { id: "", criteria: [] } });
    expect(summary().textContent).toBe("The published rubric isn't valid, so the changes can't be listed.");
    expect(listed()).toEqual(["Rubric id must not be empty.", "Rubric needs at least 1 criterion."]);
    await user.click(save());
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0][1]).toMatchObject({ status: "invalid", side: "previous" });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(document.querySelector('[aria-invalid="true"]')).toBeNull();
  });

  it("shows in embedded mode too, and has no axe violations with breaking changes listed", async () => {
    const { container } = render(
      <Harness mode="embedded" publishedRubric={published} initial={valueOf(numeric({ max: "10", step: "0.5" }))} />,
    );
    expect(listed()).toHaveLength(1);
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe("RubricBuilder confirmations", () => {
  const dialog = () => screen.getByRole("alertdialog");
  const noDialog = () => expect(screen.queryByRole("alertdialog")).toBeNull();
  const typeSelect = (n = 1) => screen.getByRole("combobox", { name: `Type, criterion ${n}` });
  const existing = () => rubricToBuilderValue(supportReplyRubric);

  it("removes a blank criterion, anchor or option at once", async () => {
    const user = userEvent.setup();
    render(<Harness onSubmit={vi.fn()} initial={valueOf(numeric(), newCriterionDraft("categorical"), newCriterionDraft("boolean"))} />);
    await user.click(button("Remove option 1 of criterion 2"));
    noDialog();
    expect(screen.queryByRole("textbox", { name: "Value, option 2 of criterion 2" })).toBeNull();
    await user.click(button("Remove criterion 3, Untitled"));
    noDialog();
    await user.click(button("Add anchor to criterion 1"));
    await user.click(button("Remove anchor 1 of criterion 1"));
    noDialog();
    expect(screen.getAllByRole("combobox", { name: /^Type, / })).toHaveLength(2);
  });

  it("asks before removing a criterion once any of its own fields has changed", async () => {
    const user = userEvent.setup();
    const blank = { id: "", label: "" };
    for (const draft of [
      numeric({ ...blank, id: "x" }),
      numeric({ ...blank, description: "x" }),
      numeric({ ...blank, max: "10" }),
      numeric({ ...blank, direction: "lower-is-better" }),
      numeric({ ...blank, anchors: [newAnchorDraft()] }),
      yesNo({ ...blank, scored: true }),
      yesNo({ ...blank, falseDescription: "x" }),
      choice({ ...blank, options: [] }),
      choice({ ...blank, options: choice().options.map((o, i) => (i === 1 ? { ...o, score: "1" } : o)) }),
    ]) {
      render(<Harness onSubmit={vi.fn()} initial={valueOf(draft)} />);
      await user.click(button("Remove criterion 1, Untitled"));
      expect(dialog()).toHaveAccessibleName("Remove criterion 1?");
      cleanup();
    }
  });

  it("confirms removing an existing criterion inside its fieldset, naming the saved scores", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container } = render(<Harness onSubmit={vi.fn()} initial={existing()} onChange={onChange} />);
    await user.click(button("Remove criterion 2, Excess words"));
    expect(onChange).not.toHaveBeenCalled();
    const group = screen.getByRole("group", { name: "Criterion 2: Excess words" });
    expect(group).toContainElement(dialog());
    expect(dialog()).toHaveAccessibleName("Remove Excess words?");
    expect(dialog()).toHaveAccessibleDescription("Saved scores reference this criterion.");
    expect(dialog()).not.toHaveAttribute("aria-modal");
    expect(button("Keep")).toHaveFocus();

    await user.click(button("Remove"));
    noDialog();
    expect(last(onChange).criteria.map((c: CriterionDraft) => c.id)).not.toContain("length");
    expect(typeSelect(2)).toHaveFocus();
    expect(region(container)).toHaveTextContent("Removed Excess words.");
  });

  it("doesn't mention saved scores for a new criterion", async () => {
    const user = userEvent.setup();
    render(<Harness onSubmit={vi.fn()} />);
    await user.click(button("Remove criterion 1, Accuracy"));
    expect(dialog()).toHaveAccessibleName("Remove Accuracy?");
    expect(dialog()).not.toHaveTextContent("Saved scores");
    await user.click(button("Remove"));
    expect(button("Add criterion")).toHaveFocus();
  });

  it.each(["Keep", "Escape"])("keeps the criterion on %s and gives focus back", async (way) => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onSubmit={vi.fn()} initial={existing()} onChange={onChange} />);
    const cancel = () => (way === "Keep" ? user.click(button("Keep")) : user.keyboard("{Escape}"));
    for (const name of ["Remove criterion 1, Factual accuracy", "Remove anchor 2 of criterion 1", "Remove option 3 of criterion 4"]) {
      await user.click(button(name));
      expect(button("Keep")).toHaveFocus();
      await cancel();
      noDialog();
      expect(button(name)).toHaveFocus();
    }
    await user.selectOptions(typeSelect(), "Choice");
    await cancel();
    expect(typeSelect()).toHaveFocus();
    expect(typeSelect()).toHaveValue("numeric");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("confirms removing anchors and options that hold text", async () => {
    const user = userEvent.setup();
    const { container } = render(<Harness onSubmit={vi.fn()} initial={existing()} />);
    await user.click(button("Remove anchor 1 of criterion 1"));
    expect(dialog()).toHaveAccessibleName("Remove Wrong?");
    expect(dialog()).not.toHaveTextContent("Saved scores");
    await user.click(button("Remove"));
    expect(box("Value, anchor 1 of criterion 1")).toHaveFocus();
    expect(region(container)).toHaveTextContent("Removed Wrong.");

    await user.click(button("Remove option 2 of criterion 4"));
    expect(dialog()).toHaveAccessibleName("Remove Neutral?");
    expect(dialog()).toHaveAccessibleDescription("Saved scores reference this option.");
    await user.click(button("Remove"));
    expect(box("Label, option 2 of criterion 4")).toHaveValue("Warm");
  });

  it("shows the new type only after confirming, and says what goes", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onSubmit={vi.fn()} initial={existing()} onChange={onChange} />);
    await user.selectOptions(typeSelect(), "Yes / No");
    expect(typeSelect()).toHaveValue("numeric");
    expect(dialog()).toHaveAccessibleName("Change Factual accuracy to Yes / No?");
    expect(dialog()).toHaveAccessibleDescription(
      "Its range and anchors will be removed. Saved scores reference this criterion.",
    );
    await user.click(button("Change type"));
    noDialog();
    expect(typeSelect()).toHaveValue("boolean");
    expect(typeSelect()).toHaveFocus();
    expect(last(onChange).criteria[0]).not.toHaveProperty("anchors");
    expect(last(onChange).criteria[0]).toMatchObject({ kind: "boolean", id: "accuracy", weight: "3" });

    await user.selectOptions(typeSelect(3), "Choice");
    expect(dialog()).toHaveTextContent("Its Yes / No labels and scores will be removed.");
    await user.selectOptions(typeSelect(4), "Number scale");
    expect(dialog()).toHaveTextContent("Its options will be removed.");
  });

  it("changes the type of a blank criterion at once", async () => {
    const user = userEvent.setup();
    render(<Harness onSubmit={vi.fn()} initial={valueOf(newCriterionDraft("numeric"))} />);
    await user.selectOptions(typeSelect(), "Choice");
    noDialog();
    expect(typeSelect()).toHaveValue("categorical");
  });

  it("shows one confirmation at a time, the last one opened", async () => {
    const user = userEvent.setup();
    render(<Harness onSubmit={vi.fn()} initial={existing()} />);
    await user.click(button("Remove criterion 1, Factual accuracy"));
    await user.click(button("Remove criterion 2, Excess words"));
    expect(dialog()).toHaveAccessibleName("Remove Excess words?");
    expect(button("Keep")).toHaveFocus();
  });

  it("follows its criterion through a move, and goes when the criterion does", async () => {
    const user = userEvent.setup();
    const props = { onValueChange: vi.fn(), onSubmit: vi.fn() };
    const a = numeric();
    const b = numeric({ id: "b", label: "B" });
    const { rerender } = render(<RubricBuilder {...props} value={valueOf(a, b)} />);
    await user.click(button("Remove criterion 1, Accuracy"));
    rerender(<RubricBuilder {...props} value={valueOf(b, a)} />);
    expect(screen.getByRole("group", { name: "Criterion 2: Accuracy" })).toContainElement(dialog());
    rerender(<RubricBuilder {...props} value={valueOf(b)} />);
    noDialog();
  });

  it("keeps the announcement when moving focus fills another criterion's id", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <Harness onSubmit={vi.fn()} initial={valueOf(newCriterionDraft("numeric"), newCriterionDraft("boolean"), numeric())} />,
    );
    await user.type(box("Label, criterion 1"), "Tone");
    await user.click(button("Move down criterion 2, Untitled"));
    expect(box("Id, criterion 1")).toHaveValue("tone");
    expect(region(container)).toHaveTextContent("Moved Untitled to position 3 of 3.");
  });

  it("asks before removing a criterion whose weight, Required or Allow not applicable was changed", async () => {
    const user = userEvent.setup();
    const blank = { id: "", label: "" };
    for (const draft of [
      numeric({ ...blank, weight: "2" }),
      numeric({ ...blank, required: false }),
      numeric({ ...blank, allowNotApplicable: true }),
    ]) {
      render(<Harness onSubmit={vi.fn()} initial={valueOf(draft)} />);
      await user.click(button("Remove criterion 1, Untitled"));
      expect(dialog()).toHaveAccessibleName("Remove criterion 1?");
      cleanup();
    }
    // The type change loses only the type's own fields, so it still goes ahead at once.
    render(<Harness onSubmit={vi.fn()} initial={valueOf(numeric({ ...blank, weight: "2" }))} />);
    await user.selectOptions(typeSelect(), "Choice");
    noDialog();
  });

  it("asks before removing an anchor or option that holds only a description", async () => {
    const user = userEvent.setup();
    render(
      <Harness
        onSubmit={vi.fn()}
        initial={valueOf(
          numeric({ id: "", label: "", anchors: [{ ...newAnchorDraft(), description: "Only words" }] }),
          choice({ id: "", label: "", options: choice().options.map((o, i) => (i === 0 ? { ...o, description: "Only words" } : o)) }),
        )}
      />,
    );
    await user.click(button("Remove anchor 1 of criterion 1"));
    expect(dialog()).toHaveAccessibleName("Remove anchor 1?");
    await user.click(button("Keep"));
    await user.click(button("Remove option 1 of criterion 2"));
    expect(dialog()).toHaveAccessibleName("Remove option 1?");
  });

  it("leaves no question behind after it is answered", async () => {
    const user = userEvent.setup();
    render(<Harness onSubmit={vi.fn()} initial={existing()} />);
    await user.click(button("Remove anchor 1 of criterion 1"));
    await user.click(button("Remove"));
    noDialog();
    await user.selectOptions(typeSelect(), "Yes / No");
    await user.click(button("Change type"));
    noDialog();
    // Changing it back asks its own question, about the new change only.
    await user.selectOptions(typeSelect(), "Number scale");
    expect(screen.getAllByRole("alertdialog")).toHaveLength(1);
    expect(dialog()).toHaveAccessibleName("Change Factual accuracy to Number scale?");
  });

  it("opens no question when the type picked is the type it already has", () => {
    render(<Harness onSubmit={vi.fn()} initial={existing()} />);
    // A change event for the value it already holds, as an assistive technology can send it.
    const select = typeSelect();
    Object.defineProperty(select, "value", { configurable: true, get: () => "numeric", set: () => {} });
    fireEvent.change(select, { target: { value: "numeric" } });
    noDialog();
  });

  it("keeps Escape inside the question", async () => {
    const user = userEvent.setup();
    const outside = vi.fn();
    render(
      <div onKeyDown={outside}>
        <Harness onSubmit={vi.fn()} initial={existing()} />
      </div>,
    );
    await user.click(button("Remove criterion 1, Factual accuracy"));
    outside.mockClear();
    await user.keyboard("{Escape}");
    noDialog();
    expect(outside).not.toHaveBeenCalled();
  });

  it("forgets a question when its criterion is taken away, and doesn't ask again when it returns", async () => {
    const user = userEvent.setup();
    const props = { onValueChange: vi.fn(), onSubmit: vi.fn() };
    const a = numeric();
    const b = numeric({ id: "b", label: "B" });
    const { rerender } = render(<RubricBuilder {...props} value={valueOf(a, b)} />);
    await user.click(button("Remove criterion 1, Accuracy"));
    expect(button("Keep")).toHaveFocus();
    // The app removes the criterion its question is about. Focus has to land on something that is still there.
    rerender(<RubricBuilder {...props} value={valueOf(b)} />);
    noDialog();
    expect(typeSelect()).toHaveFocus();
    // Restored later: the old question is not asked again.
    rerender(<RubricBuilder {...props} value={valueOf(a, b)} />);
    noDialog();
  });

  it("doesn't take focus when a question goes after focus had left it for the page", async () => {
    const user = userEvent.setup();
    const props = { onValueChange: vi.fn(), onSubmit: vi.fn() };
    const a = numeric();
    const b = numeric({ id: "b", label: "B" });
    const { rerender } = render(<RubricBuilder {...props} value={valueOf(a, b)} />);
    await user.click(button("Remove criterion 1, Accuracy"));
    await user.click(box("Label, criterion 2"));
    act(() => (document.activeElement as HTMLElement).blur());
    rerender(<RubricBuilder {...props} value={valueOf(b)} />);
    noDialog();
    expect(document.body).toHaveFocus();
  });

  it("leaves focus alone when a question goes while focus is elsewhere", async () => {
    const user = userEvent.setup();
    const props = { onValueChange: vi.fn(), onSubmit: vi.fn() };
    const a = numeric();
    const b = numeric({ id: "b", label: "B" });
    const { rerender } = render(<RubricBuilder {...props} value={valueOf(a, b)} />);
    await user.click(button("Remove criterion 1, Accuracy"));
    await user.click(box("Label, criterion 2"));
    rerender(<RubricBuilder {...props} value={valueOf(b)} />);
    noDialog();
    // B is criterion 1 now, and its field kept focus.
    expect(box("Label, criterion 1")).toHaveFocus();
    expect(typeSelect()).not.toHaveFocus();
  });

  it("stops a mouse press from blurring the Label field before a button, a checkbox or a radio, but not before text", async () => {
    const user = userEvent.setup();
    render(<Harness onSubmit={vi.fn()} initial={valueOf(newCriterionDraft("numeric"))} />);
    await user.type(box("Label, criterion 1"), "Tone");
    expect(box("Label, criterion 1")).toHaveFocus();
    // A prevented mousedown returns false: focus stays in the field, so the id is not filled yet.
    expect(fireEvent.mouseDown(button("Add anchor to criterion 1"))).toBe(false);
    expect(fireEvent.mouseDown(screen.getByRole("checkbox", { name: /Required/ }))).toBe(false);
    expect(fireEvent.mouseDown(screen.getByRole("radio", { name: "Lower, criterion 1" }))).toBe(false);
    expect(fireEvent.mouseDown(screen.getByText("Required"))).toBe(false);
    expect(fireEvent.mouseDown(box("Rubric id"))).toBe(true);
  });

  it("has no axe violations with a confirmation open", async () => {
    const user = userEvent.setup();
    const { container } = render(<Harness onSubmit={vi.fn()} initial={existing()} />);
    await user.selectOptions(typeSelect(), "Choice");
    expect(dialog()).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe("RubricBuilder notes under fields", () => {
  it("puts the label note directly under the two label fields, and links both to it", () => {
    render(<Harness onSubmit={vi.fn()} initial={valueOf(yesNo({ scored: true }))} />);
    const note = screen.getByText("Leave both labels blank to use Yes and No.");
    for (const name of ["Yes label, criterion 1", "No label, criterion 1"]) {
      expect(box(name)).toHaveAccessibleDescription(note.textContent ?? "");
    }
    // Nothing but the label fields comes before it: the descriptions follow.
    const fields = [...note.closest("fieldset")!.querySelectorAll("input, textarea")];
    const labelCount = [box("Yes label, criterion 1"), box("No label, criterion 1")].map((f) => fields.indexOf(f));
    const noteAfter = fields.findIndex(
      (f) => note.compareDocumentPosition(f) & Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(Math.max(...labelCount)).toBeLessThan(noteAfter);
    expect(fields[noteAfter]).toBe(box("Yes description (optional), criterion 1"));
  });

  it("links the score fields to the score range note, for Yes / No and Choice", () => {
    render(
      <Harness
        onSubmit={vi.fn()}
        initial={valueOf(yesNo({ scored: true }), choice({ scored: true }))}
      />,
    );
    const note = "Each score is a number from 0 to 1.";
    for (const name of ["Score for yes, criterion 1", "Score for no, criterion 1", "Score, option 1 of criterion 2"]) {
      expect(box(name)).toHaveAccessibleDescription(note);
    }
    // Under the Yes / No score fields, not above them.
    const yes = box("Score for yes, criterion 1");
    expect(screen.getAllByText(note)[0].compareDocumentPosition(yes) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
  });

  it("keeps a field's own problem in its description beside the shared note", () => {
    render(<Harness onSubmit={vi.fn()} initial={valueOf(yesNo({ scored: true, trueScore: "9" }))} />);
    fireEvent.click(button("Save rubric"));
    expect(box("Score for yes, criterion 1")).toHaveAccessibleDescription(
      expect.stringContaining("Each score is a number from 0 to 1."),
    );
    expect(box("Score for yes, criterion 1")).toHaveAccessibleDescription(expect.stringMatching(/outside|0 to 1|between/i));
  });
});

describe("RubricBuilder markup", () => {
  it("doesn't put a draft's random key in any attribute, so server and client markup agree", () => {
    // Two drafts of the same rubric differ only in their keys. Server rendering makes one and the client another.
    const first = render(<Harness onSubmit={vi.fn()} initial={rubricToBuilderValue(existingRubricFixture)} />);
    // useId counts up across renders, so only the keys can differ once those are masked.
    // React writes them as :r1:, «r1» or _r_1_, depending on the version.
    const mask = (html: string) => html.replace(/:r[0-9a-z]*:|«r[0-9a-z]*»|_r_[0-9a-z]*_/g, "ID");
    const markup = mask(first.container.innerHTML);
    first.unmount();
    const second = render(<Harness onSubmit={vi.fn()} initial={rubricToBuilderValue(existingRubricFixture)} />);
    expect(mask(second.container.innerHTML)).toBe(markup);
  });
});

describe("RubricBuilder test run", () => {
  const A: RubricTestSample = { id: "a", label: "Sample A", content: "First line\n  second line" };
  const B: RubricTestSample = { id: "b", label: "Sample B", content: "Other" };
  const draft = valueOf(numeric());
  const answered = (value: number | string = 4, criterionId = "accuracy"): RubricTestResult => ({
    criteria: [{ criterionId, answer: { status: "scored", value }, rationale: "Because." }],
  });
  const run = () => button(/^(Run test|Testing…)$/);
  const picker = () => screen.getByRole("combobox", { name: "Sample" });
  const group = () => screen.getByRole("group", { name: "Test the rubric" });
  const alertText = () => within(group()).getByRole("alert").textContent;

  type OnTest = (rubric: Rubric, sample: RubricTestSample) => Promise<RubricTestResult>;
  /** onTest calls that settle when the test says so. */
  function controlled() {
    const calls: { resolve: (r: unknown) => void; reject: (e: unknown) => void }[] = [];
    const onTest = vi.fn<OnTest>(
      () =>
        new Promise((resolve, reject) => {
          calls.push({ resolve: resolve as (r: unknown) => void, reject });
        }),
    );
    return { onTest, settle: (n: number, r: unknown) => act(async () => calls[n].resolve(r)), fail: (n: number, e: unknown) => act(async () => calls[n].reject(e)) };
  }
  function show(onTest: OnTest, extra: Partial<HarnessProps> = {}) {
    const props = { onSubmit: vi.fn(), initial: draft, testSamples: [A, B], onTest, ...extra } as HarnessProps;
    return render(<Harness {...props} />);
  }

  it("shows no test group without onTest", () => {
    render(<Harness onSubmit={vi.fn()} />);
    expect(screen.queryByRole("group", { name: "Test the rubric" })).toBeNull();
  });

  it("asks for a sample when there are none", () => {
    show(vi.fn(), { testSamples: [] } as Partial<HarnessProps>);
    expect(group()).toHaveTextContent("Add a sample to test with.");
    expect(run()).toBeDisabled();
  });

  it("is disabled with a hint while the draft is incomplete, and while the builder is disabled", () => {
    show(vi.fn(), { initial: valueOf(numeric({ max: "" })) });
    expect(run()).toBeDisabled();
    // No problems are marked until a save is tried, so the hint can't point at them.
    expect(run()).toHaveAccessibleDescription("Finish the rubric to run a test.");
    fireEvent.click(button("Save rubric"));
    expect(run()).toHaveAccessibleDescription("Fix the problems above to run a test.");
    cleanup();
    show(vi.fn(), { disabled: true });
    expect(run()).toBeDisabled();
    expect(picker()).toBeDisabled();
    cleanup();
    show(vi.fn());
    expect(run()).toBeEnabled();
    expect(run()).toHaveAttribute("type", "button");
    expect(run()).not.toHaveAttribute("aria-describedby");
  });

  it("passes the rubric and the whole sample, as copies", async () => {
    const user = userEvent.setup();
    const { onTest, settle } = controlled();
    show(onTest);
    await user.selectOptions(picker(), "Sample B");
    await user.click(run());
    expect(onTest).toHaveBeenCalledWith(builderState.getRubricBuilderDecision(draft), B);
    // What the test does to its copies can't change what the result says.
    const [rubric, sample] = onTest.mock.calls[0];
    sample.label = "Changed";
    rubric.id = "changed";
    await settle(0, answered());
    expect(group()).toHaveTextContent("Tested on: Sample B");
    expect(group()).not.toHaveTextContent("earlier version");
    expect(B.label).toBe("Sample B");
  });

  it("starts one test for two activations, and shows and announces one result", async () => {
    const user = userEvent.setup();
    const { onTest, settle } = controlled();
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const { container, unmount } = show(onTest);
    act(() => {
      run().click();
      run().click();
    });
    expect(onTest).toHaveBeenCalledTimes(1);
    expect(button("Testing…")).toBeDisabled();
    expect(picker()).toBeEnabled();
    await settle(0, answered());
    expect(button("Run test")).toBeEnabled();
    expect(screen.getAllByText("Tested on: Sample A")).toHaveLength(1);
    expect(region(container).querySelectorAll("p")).toHaveLength(1);

    await user.click(run());
    unmount();
    await settle(1, answered());
    expect(errors).not.toHaveBeenCalled();
  });

  it("scores the answers with the scorer's own code", async () => {
    const user = userEvent.setup();
    const { onTest, settle } = controlled();
    const two = valueOf(numeric(), numeric({ id: "tone", label: "Tone", weight: "2" }));
    const { container } = show(onTest, { initial: two });
    await user.click(run());
    await settle(0, answered());
    // 4 on a 1 to 5 scale, with a required criterion not scored.
    expect(region(container)).toHaveTextContent(/^Test finished\. Score 75%, provisional\.$/);
    const result = within(group()).getByRole("region");
    expect(result).toHaveTextContent("75%");
    expect(result).toHaveTextContent("Because.");
    expect(result).toHaveTextContent("Not scored");
  });

  it("says when there is no score", async () => {
    const user = userEvent.setup();
    const { onTest, settle } = controlled();
    const { container } = show(onTest, { initial: valueOf(yesNo()) });
    await user.click(run());
    await settle(0, { criteria: [{ criterionId: "polite", answer: { status: "scored", value: true } }] });
    expect(region(container)).toHaveTextContent(/^Test finished\. No score\.$/);
  });

  it("shows the tested content as plain text", async () => {
    const user = userEvent.setup();
    const { onTest, settle } = controlled();
    const html = { ...A, content: "<b>bold</b>\n  kept" };
    show(onTest, { testSamples: [html] } as Partial<HarnessProps>);
    await user.click(run());
    await settle(0, answered());
    const details = screen.getByText("Tested content").closest("details") as HTMLElement;
    const content = details.querySelector(".whitespace-pre-wrap") as HTMLElement;
    expect(content.textContent).toBe(html.content);
    expect(group().querySelector("b")).toBeNull();
  });

  it("names the tested sample when another is picked while the test runs", async () => {
    const user = userEvent.setup();
    const { onTest, settle } = controlled();
    show(onTest);
    await user.click(run());
    await user.selectOptions(picker(), "Sample B");
    await settle(0, answered());
    expect(group()).toHaveTextContent("Tested on: Sample A");
    expect(group()).toHaveTextContent("This result is for Sample A, not the sample now selected.");
    expect(group().querySelector("details")).toHaveTextContent("First line");
    await user.selectOptions(picker(), "Sample A");
    expect(group()).not.toHaveTextContent("not the sample now selected");
  });

  it("marks a result whose rubric or sample has changed since, in order", async () => {
    const user = userEvent.setup();
    const { onTest, settle } = controlled();
    const props = { onValueChange: vi.fn(), onSubmit: vi.fn(), onTest };
    const { rerender } = render(<RubricBuilder {...props} value={draft} testSamples={[A, B]} />);
    await user.click(run());
    await settle(0, answered());
    const stale = () =>
      [...group().querySelectorAll("p")].map((p) => p.textContent).filter((t) => t?.startsWith("This result is"));
    expect(stale()).toEqual([]);

    const edited = { ...A, content: "New content" };
    rerender(<RubricBuilder {...props} value={draft} testSamples={[edited, B]} />);
    expect(stale()).toEqual(["This result is for an earlier version of this sample."]);
    expect(group().querySelector("details")).toHaveTextContent("First line");

    await user.selectOptions(picker(), "Sample B");
    rerender(<RubricBuilder {...props} value={valueOf(numeric({ max: "" }))} testSamples={[edited, B]} />);
    expect(stale()).toEqual([
      "This result is for an earlier version of the rubric.",
      "This result is for an earlier version of this sample.",
      "This result is for Sample A, not the sample now selected.",
    ]);
    // Back to the same rubric, in a new draft with new keys.
    rerender(<RubricBuilder {...props} value={valueOf(numeric())} testSamples={[A, B]} />);
    expect(stale()).toEqual(["This result is for Sample A, not the sample now selected."]);
  });

  it("marks a result that arrives after an edit to the rubric", async () => {
    const user = userEvent.setup();
    const { onTest, settle } = controlled();
    show(onTest);
    await user.click(run());
    await user.type(box("Label, criterion 1"), "!");
    await settle(0, answered());
    expect(group()).toHaveTextContent("This result is for an earlier version of the rubric.");
  });

  it("shows why a test failed, keeps the draft, and clears it on the next run", async () => {
    const user = userEvent.setup();
    const { onTest, fail } = controlled();
    const onChange = vi.fn();
    show(onTest, { onChange });
    await user.click(run());
    await fail(0, new Error("judge is down"));
    expect(alertText()).toBe("The test failed: judge is down");
    await user.click(run());
    expect(within(group()).queryByRole("alert")).toBeNull();
    await fail(1, undefined);
    expect(alertText()).toBe("The test failed: no reason given");
    expect(onChange).not.toHaveBeenCalled();
    expect(run()).toBeEnabled();
  });

  it("treats an onTest that throws at once as a failed test", async () => {
    const user = userEvent.setup();
    show(() => {
      throw new Error("no key");
    });
    await user.click(run());
    expect(await within(group()).findByRole("alert")).toHaveTextContent("The test failed: no key");
  });

  it("never reads a result or a failure that arrives after unmount", async () => {
    const user = userEvent.setup();
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const touched = vi.fn();
    for (const outcome of ["settle", "fail"] as const) {
      const test = controlled();
      const { unmount } = show(test.onTest);
      await user.click(run());
      unmount();
      // Reading either getter means the late answer was processed.
      const late =
        outcome === "settle"
          ? {
              get criteria() {
                touched("result");
                return [];
              },
            }
          : {
              get message() {
                touched("failure");
                return "late";
              },
            };
      await test[outcome](0, late);
    }
    expect(touched).not.toHaveBeenCalled();
    expect(errors).not.toHaveBeenCalled();
  });

  it("returns focus to the sample picker when the draft became incomplete during the test", async () => {
    const user = userEvent.setup();
    const { onTest, settle } = controlled();
    const props = { onValueChange: vi.fn(), onSubmit: vi.fn(), testSamples: [A, B], onTest } as unknown as RubricBuilderProps;
    const { rerender } = render(<RubricBuilder {...props} value={draft} />);
    await user.click(run());
    // A browser drops focus from a button that becomes disabled. jsdom doesn't.
    act(() => run().blur());
    rerender(<RubricBuilder {...props} value={valueOf(numeric({ max: "" }))} />);
    await settle(0, answered());
    expect(run()).toBeDisabled();
    expect(picker()).toHaveFocus();
  });

  it("puts the earlier-version sentence in the announcement of a result that arrives late", async () => {
    const user = userEvent.setup();
    const { onTest, settle } = controlled();
    const { container } = show(onTest);
    await user.click(run());
    await user.type(box("Label, criterion 1"), "!");
    await settle(0, answered());
    expect(region(container)).toHaveTextContent(
      "Test finished. Score 75%. This result is for an earlier version of the rubric.",
    );
  });

  it("announces the score as a percentage, the way the result shows it", async () => {
    const user = userEvent.setup();
    const { onTest, settle } = controlled();
    const { container } = show(onTest);
    await user.click(run());
    await settle(0, answered(4.5));
    expect(region(container).textContent).toBe("Test finished. Score 87.5%.");
    expect(group()).toHaveTextContent("Aggregate 87.5%");
  });

  it("gives a string rejection as the reason, and still says when there is none", async () => {
    const user = userEvent.setup();
    const { onTest, fail } = controlled();
    show(onTest);
    await user.click(run());
    await fail(0, "timeout");
    expect(alertText()).toBe("The test failed: timeout");
    await user.click(run());
    await fail(1, "   ");
    expect(alertText()).toBe("The test failed: no reason given");
    await user.click(run());
    await fail(2, undefined);
    expect(alertText()).toBe("The test failed: no reason given");
  });

  it("shows the scorer's own words when an answer doesn't fit", async () => {
    const user = userEvent.setup();
    const { onTest, settle } = controlled();
    const { container } = show(onTest);
    await user.click(run());
    await settle(0, { criteria: [...answered(9).criteria, ...answered(1, "nope").criteria] });
    expect(alertText()).toContain("The test answers don't fit the rubric.");
    expect(alertText()).toContain('Criterion "accuracy": 9 is outside [1, 5].');
    expect(alertText()).toContain('"nope", which is not a criterion of this rubric.');
    expect(within(group()).queryByRole("region")).toBeNull();
    expect(region(container)).toBeEmptyDOMElement();
  });

  it("rejects two answers for one criterion", async () => {
    const user = userEvent.setup();
    const { onTest, settle } = controlled();
    show(onTest);
    await user.click(run());
    await settle(0, { criteria: [...answered(4).criteria, ...answered(5).criteria] });
    expect(alertText()).toContain('The test returned two answers for "accuracy".');
    expect(within(group()).queryByRole("region")).toBeNull();
  });

  it.each<[string, unknown, string]>([
    ["nothing", undefined, "The test didn't return a list of answers."],
    ["null criteria", { criteria: null }, "The test didn't return a list of answers."],
    ["criteria that aren't a list", { criteria: { accuracy: 4 } }, "The test didn't return a list of answers."],
    ["a null entry", { criteria: [null] }, "Answer 1 from the test has no criterion id."],
    ["a missing entry", { criteria: Array(1) }, "Answer 1 from the test has no criterion id."],
    ["a numeric id", { criteria: [{ ...answered().criteria[0], criterionId: 7 }] }, "Answer 1 from the test has no criterion id."],
    ["no answer", { criteria: [{ criterionId: "accuracy" }] }, 'The test\'s answer for "accuracy" can\'t be read.'],
    ["a null answer", { criteria: [{ criterionId: "accuracy", answer: null }] }, 'The test\'s answer for "accuracy" can\'t be read.'],
    ["an unknown status", { criteria: [{ criterionId: "accuracy", answer: { status: "done", value: 4 } }] }, 'The test\'s answer for "accuracy" can\'t be read.'],
    ["a rationale that isn't text", { criteria: [{ ...answered().criteria[0], rationale: 5 }] }, 'The test\'s rationale for "accuracy" isn\'t text.'],
  ])("explains %s instead of throwing", async (_name, response, message) => {
    const user = userEvent.setup();
    const { onTest, settle } = controlled();
    show(onTest);
    await user.click(run());
    await settle(0, response);
    expect(alertText()).toContain(message);
    expect(run()).toBeEnabled();
  });

  it("announces the same outcome again when the test is run twice", async () => {
    const user = userEvent.setup();
    const { onTest, settle } = controlled();
    const { container } = show(onTest);
    await user.click(run());
    await settle(0, answered());
    const first = region(container).querySelector("p");
    expect(first).toHaveTextContent("Test finished. Score 75%.");
    await user.click(run());
    expect(region(container)).toBeEmptyDOMElement();
    await settle(1, answered());
    const second = region(container).querySelector("p");
    expect(second).toHaveTextContent("Test finished. Score 75%.");
    expect(second).not.toBe(first);
  });

  it("keeps only the newest announcement", async () => {
    const user = userEvent.setup();
    const { onTest, settle, fail } = controlled();
    const { container } = show(onTest, { initial: valueOf(numeric({ anchors: [{ ...newAnchorDraft(), value: "1", label: "Low" }] })) });
    await user.click(run());
    await settle(0, answered());
    await user.click(button("Remove anchor 1 of criterion 1"));
    await user.click(button("Remove"));
    expect(region(container).textContent).toBe("Removed Low.");
    await user.click(run());
    await settle(1, answered());
    expect(region(container).textContent).toBe("Test finished. Score 75%.");
    await user.click(run());
    await fail(2, new Error("x"));
    expect(region(container)).toBeEmptyDOMElement();
  });

  it("returns focus to Run test when running it dropped focus, and only then", async () => {
    const user = userEvent.setup();
    const { onTest, settle } = controlled();
    show(onTest);
    await user.click(run());
    // Browsers drop focus from a button when it is disabled. jsdom doesn't.
    act(() => (document.activeElement as HTMLElement).blur());
    await settle(0, answered());
    expect(run()).toHaveFocus();
    await user.click(run());
    await user.click(picker());
    await settle(1, answered());
    expect(picker()).toHaveFocus();
  });

  const inherited = ["constructor", "toString", "__proto__", "hasOwnProperty"];
  const inheritedDraft = (required = true) =>
    valueOf(...inherited.map((id) => numeric({ id, label: `Label ${id}`, required })));

  it("scores ids that name Object.prototype members", async () => {
    const user = userEvent.setup();
    const { onTest, settle } = controlled();
    const { container } = show(onTest, { initial: inheritedDraft() });
    await user.click(run());
    await settle(0, { criteria: inherited.flatMap((id, i) => answered(i + 1, id).criteria) });
    expect(region(container)).toHaveTextContent(/^Test finished\. Score 37.5%\.$/);
    const result = within(group()).getByRole("region");
    for (const id of inherited) expect(result).toHaveTextContent(`Label ${id}`);
    expect(result).not.toHaveTextContent("Not scored");
  });

  it("shows an unanswered criterion with such an id as not scored", async () => {
    const user = userEvent.setup();
    const { onTest, settle } = controlled();
    show(onTest, { initial: inheritedDraft(false) });
    await user.click(run());
    await settle(0, { criteria: inherited.slice(1).flatMap((id) => answered(3, id).criteria) });
    expect(within(group()).getAllByText(/Not scored/)).toHaveLength(1);
  });

  it("has no axe violations with a result, stale labels or an alert", async () => {
    const user = userEvent.setup();
    const { onTest, settle } = controlled();
    const { container } = show(onTest);
    await user.click(run());
    await user.selectOptions(picker(), "Sample B");
    await settle(0, answered());
    expect(await axe(container)).toHaveNoViolations();
    await user.click(run());
    await settle(1, null);
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe("RubricBuilder collapsing", () => {
  const toggle = (name: string) => button(name);
  const three = () => valueOf(numeric({ required: true }), yesNo(), choice());

  it("starts open, and closes and opens a criterion from its title", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onSubmit={vi.fn()} initial={three()} onChange={onChange} />);
    const title = toggle("Criterion 1: Accuracy");
    expect(title).toHaveAttribute("aria-expanded", "true");
    expect(document.getElementById(title.getAttribute("aria-controls") ?? "")).toContainElement(
      box("Label, criterion 1"),
    );

    await user.click(title);
    expect(title).toHaveAttribute("aria-expanded", "false");
    expect(title).toHaveFocus();
    expect(screen.queryByRole("textbox", { name: "Label, criterion 1" })).toBeNull();
    expect(box("Label, criterion 2")).toBeVisible();
    // Still a group with its name, and still movable and removable.
    expect(screen.getByRole("group", { name: "Criterion 1: Accuracy" })).toBeInTheDocument();
    expect(button("Move down criterion 1, Accuracy")).toBeEnabled();

    await user.keyboard("{Enter}");
    expect(box("Label, criterion 1")).toBeVisible();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("sums up a closed criterion in words", async () => {
    const user = userEvent.setup();
    render(
      <Harness
        onSubmit={vi.fn()}
        initial={valueOf(numeric({ required: true, weight: "1" }), yesNo({ required: false, scored: false }))}
      />,
    );
    await user.click(toggle("Criterion 1: Accuracy"));
    await user.click(toggle("Criterion 2: Polite"));
    expect(toggle("Criterion 1: Accuracy")).toHaveAccessibleDescription(
      "Number scale · 100% of the total · Required",
    );
    expect(toggle("Criterion 2: Polite")).toHaveAccessibleDescription(
      "Yes / No · Doesn't count toward the score · Optional",
    );
  });

  it("closes and opens all, and says so", async () => {
    const user = userEvent.setup();
    const { container } = render(<Harness onSubmit={vi.fn()} initial={three()} />);
    await user.click(button("Collapse all criteria"));
    expect(screen.queryByRole("textbox", { name: /, criterion \d$/ })).toBeNull();
    expect(region(container)).toHaveTextContent("Collapsed all 3 criteria.");
    expect(button("Collapse all criteria")).toHaveFocus();
    await user.click(button("Expand all criteria"));
    expect(screen.getAllByRole("textbox", { name: /^Label, criterion \d$/ })).toHaveLength(3);
    expect(region(container)).toHaveTextContent("Expanded all 3 criteria.");
  });

  it("offers to close all only when there is more than one", () => {
    render(<Harness onSubmit={vi.fn()} />);
    expect(screen.queryByRole("button", { name: /all criteria$/ })).toBeNull();
  });

  it("counts a closed criterion's problems, and the summary opens it at the first one", async () => {
    const user = userEvent.setup();
    render(<Harness onSubmit={vi.fn()} initial={valueOf(numeric({ min: "", weight: "x" }), yesNo())} />);
    await user.click(button("Collapse all criteria"));
    await user.click(save());
    const title = toggle("Criterion 1: Accuracy");
    expect(title).toHaveAttribute("aria-expanded", "false");
    expect(title).toHaveAccessibleDescription(/2 problems/);

    await user.click(within(problems()).getByRole("button", { name: "Criterion 1: 2 problems" }));
    expect(title).toHaveAttribute("aria-expanded", "true");
    expect(box("Weight, criterion 1")).toHaveFocus();
    expect(toggle("Criterion 2: Polite")).toHaveAttribute("aria-expanded", "false");
  });

  it("fills a blank id when the criterion is closed from inside its Label", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onSubmit={vi.fn()} initial={valueOf(numeric({ id: "", label: "" }))} onChange={onChange} />);
    await user.type(box("Label, criterion 1"), "Clarity");
    await user.click(toggle("Criterion 1: Clarity"));
    expect(last(onChange)).toMatchObject({ criteria: [{ id: "clarity" }] });
    expect(toggle("Criterion 1: Clarity")).toHaveFocus();
    expect(toggle("Criterion 1: Clarity")).toHaveAttribute("aria-expanded", "false");
  });

  it("keeps a criterion closed through a move, and opens a new one", async () => {
    const user = userEvent.setup();
    render(<Harness onSubmit={vi.fn()} initial={three()} />);
    await user.click(button("Collapse all criteria"));
    await user.click(toggle("Criterion 1: Accuracy"));
    await user.click(button("Move down criterion 1, Accuracy"));
    expect(toggle("Criterion 2: Accuracy")).toHaveAttribute("aria-expanded", "true");
    expect(toggle("Criterion 1: Polite")).toHaveAttribute("aria-expanded", "false");

    await user.click(button("Add criterion"));
    expect(box("Label, criterion 4")).toHaveFocus();
  });

  it("asks about removing a closed criterion where it can be seen, then focuses the next title", async () => {
    const user = userEvent.setup();
    render(<Harness onSubmit={vi.fn()} initial={three()} />);
    await user.click(button("Collapse all criteria"));
    await user.click(button("Remove criterion 1, Accuracy"));
    const question = screen.getByRole("alertdialog", { name: "Remove Accuracy?" });
    expect(within(question).getByRole("button", { name: "Keep" })).toHaveFocus();
    await user.click(within(question).getByRole("button", { name: "Remove" }));
    expect(toggle("Criterion 1: Polite")).toHaveFocus();
  });

  it("never sends focus into a closed criterion when a type change is answered", async () => {
    const user = userEvent.setup();
    for (const answer of ["Keep", "Change type"]) {
      render(<Harness onSubmit={vi.fn()} initial={three()} />);
      await user.selectOptions(screen.getByRole("combobox", { name: "Type, criterion 1" }), "Yes / No");
      await user.click(toggle("Criterion 1: Accuracy"));
      await user.click(button(answer));
      expect(toggle("Criterion 1: Accuracy"), answer).toHaveFocus();
      cleanup();
    }
  });

  it("drops a question about an option when closing hides it", async () => {
    const user = userEvent.setup();
    const initial = valueOf(numeric({ anchors: [{ ...newAnchorDraft(), value: "1", label: "Low" }] }), yesNo());
    for (const closer of ["Criterion 1: Accuracy", "Collapse all criteria"]) {
      render(<Harness onSubmit={vi.fn()} initial={initial} />);
      await user.click(button("Remove anchor 1 of criterion 1"));
      expect(screen.getByRole("alertdialog")).toBeInTheDocument();
      await user.click(button(closer));
      await user.click(button("Expand all criteria"));
      expect(screen.queryByRole("alertdialog"), closer).toBeNull();
      expect(box("Label, anchor 1 of criterion 1")).toHaveValue("Low");
      cleanup();
    }
  });

  it("still opens and closes while the builder is disabled", async () => {
    const user = userEvent.setup();
    render(<Harness onSubmit={vi.fn()} initial={three()} disabled />);
    await user.click(toggle("Criterion 1: Accuracy"));
    expect(toggle("Criterion 1: Accuracy")).toHaveAttribute("aria-expanded", "false");
    await user.click(button("Expand all criteria"));
    expect(box("Label, criterion 1")).toBeDisabled();
  });

  it("has no axe violations with criteria closed, valid and invalid", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <Harness onSubmit={vi.fn()} initial={valueOf(numeric({ min: "" }), yesNo())} />,
    );
    await user.click(button("Collapse all criteria"));
    expect(await axe(container)).toHaveNoViolations();
    await user.click(save());
    expect(await axe(container)).toHaveNoViolations();
  });
});

// React can give a hydrated component a different useId than the server did
// (react/react#38049), and it leaves the server's ids in the page. Different
// prefixes for the two renders make that happen every time.
describe("RubricBuilder hydrated with a different useId", () => {
  let root: Root | null = null;
  let container: HTMLElement | null = null;

  async function hydrate(initial: RubricBuilderValue) {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const tree = <Harness initial={initial} onSubmit={() => {}} />;
    const target = document.createElement("div");
    container = target;
    target.innerHTML = renderToString(tree, { identifierPrefix: "server" });
    document.body.append(target);
    await act(async () => {
      root = hydrateRoot(target, tree, { identifierPrefix: "client" });
    });
    return target;
  }

  afterEach(async () => {
    await act(async () => root?.unmount());
    container?.remove();
    root = null;
    container = null;
    vi.restoreAllMocks();
  });

  it("puts focus on Add criterion after the last removal", async () => {
    const user = userEvent.setup();
    await hydrate(valueOf(numeric()));

    await user.click(button("Remove criterion 1, Accuracy"));
    await user.click(screen.getByRole("button", { name: "Remove" }));

    expect(screen.queryByRole("group", { name: /^Criterion 1/ })).toBeNull();
    expect(button("Add criterion")).toHaveFocus();
  });

  it("keeps every id reference pointing at an element after edits", async () => {
    const user = userEvent.setup();
    const target = await hydrate(valueOf(numeric(), yesNo()));

    // The hint was in the server's page. The issue beside it is new.
    await user.clear(box("Weight, criterion 1"));
    await user.type(box("Weight, criterion 1"), "-1");
    await user.click(button("Save rubric"));

    const missing = [...target.querySelectorAll("[aria-describedby], [aria-labelledby], [aria-controls], [for]")].flatMap(
      (element) =>
        ["aria-describedby", "aria-labelledby", "aria-controls", "for"].flatMap((name) =>
          (element.getAttribute(name) ?? "")
            .split(/\s+/)
            .filter((id) => id !== "" && document.getElementById(id) === null)
            .map((id) => `${name}=${id}`),
        ),
    );
    expect(missing).toEqual([]);
  });
});
