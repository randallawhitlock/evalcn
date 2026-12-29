import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { useLayoutEffect, useState } from "react";
import { describe, expect, it, vi } from "vitest";

import {
  NUMERIC_RADIO_LIMIT,
  RubricScorer,
  RubricScorerResult,
  type Rubric,
  type RubricScorerDecision,
  type RubricScorerProps,
  type RubricScorerValue,
} from "../../registry/evalcn/ui/rubric-scorer";
import { getRubricScorerDecision } from "../../registry/evalcn/ui/rubric-scorer-scoring";

const rubric: Rubric = {
  id: "support-reply",
  label: "Support reply rubric",
  criteria: [
    {
      id: "accuracy",
      kind: "numeric",
      label: "Accuracy",
      description: "Are the facts right?",
      min: 1,
      max: 3,
      direction: "higher-is-better",
      anchors: [
        { value: 1, label: "Wrong", description: "Contains false claims" },
        { value: 3, label: "Correct", description: "Every claim checks out" },
      ],
    },
    {
      id: "tone",
      kind: "categorical",
      label: "Tone",
      options: [
        { value: "cold", label: "Cold" },
        { value: "warm", label: "Warm" },
      ],
    },
    {
      id: "cites",
      kind: "boolean",
      label: "Cites a source",
      required: false,
      scores: { true: 1, false: 0 },
    },
    {
      id: "length",
      kind: "numeric",
      label: "Length score",
      min: 0,
      max: 100,
      direction: "higher-is-better",
      required: false,
      allowNotApplicable: true,
    },
  ],
};

const complete: RubricScorerValue = {
  accuracy: { answer: { status: "scored", value: 3 }, rationale: "" },
  tone: { answer: { status: "scored", value: "warm" }, rationale: "" },
};

type Overrides = Partial<RubricScorerProps> & { initial?: RubricScorerValue };

function Harness({ initial = {}, ...rest }: Overrides) {
  const [value, setValue] = useState<RubricScorerValue>(initial);
  const props = {
    rubric,
    onSubmit: () => {},
    ...rest,
    value,
    onValueChange: setValue,
  } as RubricScorerProps;
  return <RubricScorer {...props} />;
}

const submit = () =>
  screen.getByRole("button", { name: /submit scores|submitting/i });

describe("RubricScorer", () => {
  it("completes and submits with the keyboard alone", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(
      <Harness onSubmit={onSubmit} response={{ id: "r1", content: "hi" }} />,
    );

    expect(submit()).toBeDisabled();
    expect(
      screen.getByText("2 required criteria not scored"),
    ).toBeInTheDocument();

    await user.tab();
    await user.keyboard("{ArrowRight}{ArrowRight}");
    expect(screen.getByRole("radio", { name: /3: Correct/ })).toBeChecked();

    await user.tab(); // the rationale of Accuracy
    await user.tab();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("radio", { name: /Warm/ })).toBeChecked();
    expect(submit()).toBeEnabled();

    await user.keyboard("{Control>}{Enter}{/Control}");
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0]![0]).toEqual(
      getRubricScorerDecision(
        rubric,
        {
          accuracy: { answer: { status: "scored", value: 3 }, rationale: "" },
          tone: { answer: { status: "scored", value: "warm" }, rationale: "" },
        },
        { responseId: "r1" },
      ),
    );
  });

  it("is controlled: it keeps no answer of its own", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <RubricScorer
        rubric={rubric}
        value={{}}
        onValueChange={onValueChange}
        onSubmit={() => {}}
      />,
    );

    await user.click(screen.getByRole("radio", { name: /3: Correct/ }));
    expect(onValueChange).toHaveBeenCalledWith({
      accuracy: { answer: { status: "scored", value: 3 }, rationale: "" },
    });
    expect(screen.getByRole("radio", { name: /3: Correct/ })).not.toBeChecked();
  });

  it("clears an optional answer and offers no clear on required ones", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <RubricScorer
        rubric={rubric}
        value={{
          cites: { answer: { status: "scored", value: true }, rationale: "x" },
        }}
        onValueChange={onValueChange}
        onSubmit={() => {}}
      />,
    );

    expect(
      screen
        .getAllByRole("button", { name: /^Clear answer/ })
        .map((button) => button.textContent),
    ).toEqual(["Clear answer for Cites a source", "Clear answer for Length score"]);
    await user.click(
      screen.getByRole("button", { name: "Clear answer for Cites a source" }),
    );
    expect(onValueChange).toHaveBeenCalledWith(
      expect.objectContaining({
        cites: { answer: { status: "unscored" }, rationale: "x" },
      }),
    );
  });

  it("offers Not applicable only where allowed", () => {
    render(<Harness />);
    expect(
      screen.getAllByRole("radio", { name: "Not applicable" }),
    ).toHaveLength(1);
  });

  it("renders a number input past the radio limit and passes out-of-range through", async () => {
    const user = userEvent.setup();
    expect(NUMERIC_RADIO_LIMIT).toBe(11);
    render(<Harness initial={complete} />);

    const input = screen.getByRole("spinbutton");
    await user.type(input, "150");

    expect(
      screen.getByText(/150/, { selector: "p[role=alert]" }),
    ).toBeInTheDocument();
    expect(submit()).toBeDisabled();
    expect(screen.getByText("Aggregate: No result")).toBeInTheDocument();
  });

  it("keeps a rationale per criterion", async () => {
    const user = userEvent.setup();
    render(<Harness />);

    const box = screen.getByRole("textbox", { name: /Rationale for Tone/ });
    await user.type(box, "friendly");
    expect(box).toHaveValue("friendly");
    expect(screen.getAllByRole("textbox")).toHaveLength(4);
  });

  it("says provisional and No result in text", () => {
    render(<Harness initial={{ tone: complete.tone }} />);
    expect(
      screen.getByText(/provisional: 1 required criterion not scored/),
    ).toBeInTheDocument();

    render(<Harness rubric={{ id: "r", criteria: [rubric.criteria[3]!] }} />);
    expect(screen.getAllByText("Aggregate: No result").length).toBeGreaterThan(
      0,
    );
  });

  it("marks criteria without a mapping as not part of the aggregate", () => {
    render(<Harness />);
    const legend = within(screen.getByRole("group", { name: /Tone/ }));
    expect(legend.getByText(/Not part of the aggregate/)).toBeInTheDocument();
  });

  it("rejects an invalid rubric with every reason and no inputs", () => {
    const bad: Rubric = {
      id: "",
      criteria: [
        {
          id: "a",
          kind: "numeric",
          label: "A",
          min: 5,
          max: 1,
          direction: "higher-is-better",
        },
        {
          id: "a",
          kind: "numeric",
          label: "A2",
          min: 0,
          max: 1,
          direction: "higher-is-better",
        },
      ],
    };
    render(<Harness rubric={bad} />);

    const alert = screen.getByRole("alert");
    expect(
      within(alert).getAllByRole("listitem").length,
    ).toBeGreaterThanOrEqual(3);
    expect(screen.queryByRole("radio")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("renders embedded mode without a form or submit", () => {
    const { container } = render(<Harness mode="embedded" showValidation />);
    expect(container.querySelector("form")).toBeNull();
    expect(screen.queryByRole("button", { name: /submit/i })).toBeNull();
    expect(screen.getAllByText("Required, not scored")).toHaveLength(2);
    expect(
      screen.getByRole("group", { name: "Support reply rubric" }),
    ).toBeInTheDocument();
  });

  it("hides required notes in embedded mode unless asked", () => {
    render(<Harness mode="embedded" />);
    expect(screen.queryByText("Required, not scored")).toBeNull();
  });

  it("refuses a double submit", async () => {
    const user = userEvent.setup();
    let release: () => void = () => {};
    const onSubmit = vi.fn(
      () => new Promise<void>((resolve) => (release = resolve)),
    );
    render(<Harness initial={complete} onSubmit={onSubmit} />);

    await user.click(submit());
    await user.keyboard("{Control>}{Enter}{/Control}");
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(submit()).toBeDisabled();

    release();
    await waitFor(() => expect(submit()).toBeEnabled());
  });

  it("keeps the draft, shows an alert and returns focus after a rejection", async () => {
    const user = userEvent.setup();
    const onError = vi.fn();
    render(
      <Harness
        initial={complete}
        onSubmit={() => Promise.reject(new Error("down"))}
        onError={onError}
      />,
    );

    await user.click(submit());
    expect(
      await screen.findByText("Could not submit. Try again."),
    ).toBeInTheDocument();
    expect(onError).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("radio", { name: /3: Correct/ })).toBeChecked();
    expect(submit()).toHaveFocus();
  });

  it("disables everything while submitting is true", () => {
    render(<Harness initial={complete} submitting />);
    expect(submit()).toBeDisabled();
    expect(submit()).toHaveTextContent("Submitting...");
    expect(screen.getByRole("radio", { name: /3: Correct/ })).toBeDisabled();
  });

  it("sends the same payload a consumer computes", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(d: RubricScorerDecision) => void>();
    render(<Harness initial={complete} onSubmit={onSubmit} />);
    await user.click(submit());
    expect(onSubmit.mock.calls[0]![0]).toEqual(
      getRubricScorerDecision(rubric, complete, { responseId: undefined }),
    );
  });

  it("renders a response as text, never markup", () => {
    const { container } = render(
      <Harness
        response={{ id: "r", content: "<img src=x onerror=alert(1)>" }}
      />,
    );
    expect(container.querySelector("img")).toBeNull();
    expect(
      screen.getByText("<img src=x onerror=alert(1)>"),
    ).toBeInTheDocument();
  });

  it("drops the muted color on the description of the selected option", () => {
    render(<Harness initial={complete} />);
    const selected = screen.getByText("Every claim checks out");
    const other = screen.getByText("Contains false claims");
    expect(selected).toHaveClass("text-accent-foreground");
    expect(selected).not.toHaveClass("text-muted-foreground");
    expect(other).toHaveClass("text-muted-foreground");
  });

  it("names each radio by its anchor label and describes it once", () => {
    render(<Harness initial={complete} />);
    const radio = screen.getByRole("radio", { name: "3: Correct" });
    expect(radio).toBeChecked();
    expect(radio).toHaveAccessibleDescription("Every claim checks out");
  });

  it("announces success after a resolved submit and clears it on a value change", async () => {
    const user = userEvent.setup();
    render(<Harness initial={complete} onSubmit={() => {}} />);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();

    await user.click(submit());
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("Scores submitted."),
    );

    await user.click(screen.getByRole("radio", { name: "Cold" }));
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("never claims success after a rejection", async () => {
    const user = userEvent.setup();
    render(
      <Harness
        initial={complete}
        onSubmit={() => Promise.reject(new Error("x"))}
      />,
    );
    await user.click(submit());
    await screen.findByText("Could not submit. Try again.");
    expect(screen.queryByText("Scores submitted.")).toBeNull();
  });

  it("separates the legend label from its marker", () => {
    render(<Harness />);
    expect(
      screen.getByRole("group", { name: "Cites a source (optional)" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("group", {
        name: "Tone (required) · Not part of the aggregate",
      }),
    ).toBeInTheDocument();
  });

  it("has no axe violations", async () => {
    const { container } = render(<Harness initial={complete} />);
    expect(await axe(container)).toHaveNoViolations();
  });

  it("has no axe violations with two scorers and responses on one page", async () => {
    const { container } = render(
      <>
        <Harness
          initial={complete}
          response={{ id: "a", content: "one", label: "R" }}
        />
        <Harness
          initial={complete}
          rubric={{ ...rubric, id: "other", label: "Second rubric" }}
          response={{ id: "b", content: "two", label: "R" }}
        />
      </>,
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});

function numericRubric(
  extra: Partial<Extract<Rubric["criteria"][number], { kind: "numeric" }>>,
): Rubric {
  return {
    id: "numeric",
    criteria: [
      {
        id: "score",
        kind: "numeric",
        label: "Score",
        min: 0,
        max: 3,
        direction: "higher-is-better",
        ...extra,
      },
    ],
  };
}

describe("RubricScorer review regressions", () => {
  it("gives tiny decimal steps distinct radio values", () => {
    render(
      <Harness rubric={numericRubric({ min: 0, max: 3e-7, step: 1e-7 })} />,
    );
    const names = screen
      .getAllByRole("radio")
      .map((radio) => radio.getAttribute("aria-labelledby"))
      .map((ids) => document.getElementById(ids ?? "")?.textContent);
    expect(names).toEqual(["0", "1e-7", "2e-7", "3e-7"]);
  });

  it("falls back to a number input when the step cannot reach max", () => {
    render(<Harness rubric={numericRubric({ min: 0, max: 10, step: 3 })} />);
    expect(screen.queryAllByRole("radio")).toHaveLength(0);
    expect(screen.getByRole("spinbutton")).toBeInTheDocument();
  });

  it("lets native validation accept any value the scoring accepts", async () => {
    const user = userEvent.setup();
    const onParentSubmit = vi.fn((event: React.FormEvent) =>
      event.preventDefault(),
    );
    function Parent() {
      const [value, setValue] = useState<RubricScorerValue>({});
      return (
        <form onSubmit={onParentSubmit}>
          <RubricScorer
            mode="embedded"
            rubric={numericRubric({ min: 0, max: 100, step: 1 })}
            value={value}
            onValueChange={setValue}
          />
          <button type="submit">Save all</button>
        </form>
      );
    }
    render(<Parent />);
    const input = screen.getByRole("spinbutton");
    expect(input).toHaveAttribute("step", "any");
    await user.type(input, "2.5");
    expect((input as HTMLInputElement).validity.valid).toBe(true);
    await user.click(screen.getByRole("button", { name: "Save all" }));
    expect(onParentSubmit).toHaveBeenCalledTimes(1);
  });

  it("returns focus to submit once an external submitting clears", async () => {
    const user = userEvent.setup();
    let fail: (error: Error) => void = () => {};
    const onSubmit = () =>
      new Promise<void>((_, reject) => (fail = reject));
    const { rerender } = render(
      <Harness initial={complete} onSubmit={onSubmit} submitting={false} />,
    );

    await user.click(submit());
    rerender(<Harness initial={complete} onSubmit={onSubmit} submitting />);
    // Browsers drop focus from a control when it is disabled.
    act(() => submit().blur());
    await act(async () => fail(new Error("down")));
    // Pending wins: the failure waits while the consumer's submit is pending.
    expect(screen.queryByText("Could not submit. Try again.")).toBeNull();
    expect(screen.getByRole("button", { name: "Submitting..." })).toBeDisabled();
    expect(document.body).toHaveFocus();

    rerender(
      <Harness initial={complete} onSubmit={onSubmit} submitting={false} />,
    );
    expect(
      await screen.findByText("Could not submit. Try again."),
    ).toBeInTheDocument();
    await waitFor(() => expect(submit()).toHaveFocus());
  });

  it("keeps aria references intact when a criterion id has a space", () => {
    const { container } = render(
      <Harness rubric={numericRubric({ id: "factual accuracy" })} />,
    );
    for (const element of container.querySelectorAll("[id]")) {
      expect(element.id).not.toMatch(/\s/);
    }
    expect(screen.getByRole("radio", { name: "2" })).toBeInTheDocument();
  });

  it("shows answers for unknown criteria in embedded mode", () => {
    render(
      <Harness
        mode="embedded"
        initial={{ ...complete, retired: { answer: { status: "unscored" }, rationale: "" } }}
      />,
    );
    const alert = screen.getByRole("alert");
    expect(alert).toHaveAttribute("data-slot", "rubric-scorer-unknown-answers");
    expect(alert).toHaveTextContent(/"retired"/);
  });
});

describe("RubricScorer when the criteria change order", () => {
  // React 18 loses a checked radio when two groups swap names.
  it("keeps showing each criterion's answer", () => {
    const initial: RubricScorerValue = {
      ...complete,
      cites: { answer: { status: "scored", value: false }, rationale: "" },
    };
    const { rerender } = render(<Harness initial={initial} />);
    const answered = ["3: Correct", "Warm", "No"].map((name) => screen.getByRole("radio", { name }));
    for (const radio of answered) expect(radio).toBeChecked();
    rerender(
      <Harness initial={initial} rubric={{ ...rubric, criteria: rubric.criteria.toReversed() }} />,
    );
    for (const radio of answered) {
      expect(radio).toBeInTheDocument();
      expect(radio).toBeChecked();
    }
  });

  // React 18 finds the radio to check again by its name, and misses a name that
  // holds a control character.
  it.each(["new\nline", "tab\t", "\u0001"])("keeps the answer the app holds, with the id %j", async (id) => {
    const user = userEvent.setup();
    render(
      <RubricScorer
        mode="embedded"
        rubric={{
          id: "odd",
          criteria: [{ id, label: "Cites", kind: "boolean", scores: { true: 1, false: 0 } }],
        }}
        value={{ [id]: { answer: { status: "scored", value: true }, rationale: "" } }}
        onValueChange={() => {}}
      />,
    );
    await user.click(screen.getByRole("radio", { name: "No" }));
    expect(screen.getByRole("radio", { name: "Yes" })).toBeChecked();
  });
});

describe("RubricScorerResult", () => {
  it("renders text only, with no inputs", async () => {
    const { container } = render(
      <RubricScorerResult
        rubric={rubric}
        value={{
          ...complete,
          cites: {
            answer: { status: "scored", value: true },
            rationale: "see doc",
          },
        }}
      />,
    );

    expect(container.querySelector("input, textarea, button")).toBeNull();
    expect(screen.getByText("Answer: 3: Correct")).toBeInTheDocument();
    expect(screen.getByText("Rationale: see doc")).toBeInTheDocument();
    expect(screen.getByText(/Not part of the aggregate/)).toBeInTheDocument();
    expect(screen.getByText(/Aggregate/)).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("says provisional in words", () => {
    render(
      <RubricScorerResult rubric={rubric} value={{ tone: complete.tone }} />,
    );
    expect(screen.getByText(/provisional/)).toBeInTheDocument();
  });
});

describe("RubricScorer number input", () => {
  it("stores typed decimals and negatives exactly, one character at a time", async () => {
    const user = userEvent.setup();
    const seen: RubricScorerValue[] = [];
    function Probe() {
      const [value, setValue] = useState<RubricScorerValue>({});
      return (
        <RubricScorer
          mode="embedded"
          rubric={numericRubric({ min: -50, max: 50, step: 0.01 })}
          value={value}
          onValueChange={(next) => {
            seen.push(next);
            setValue(next);
          }}
        />
      );
    }
    render(<Probe />);
    const input = screen.getByRole("spinbutton");
    const stored = () => seen[seen.length - 1]?.score?.answer;

    await user.type(input, "1.05");
    expect(stored()).toEqual({ status: "scored", value: 1.05 });
    expect(input).toHaveValue(1.05);

    await user.clear(input);
    expect(stored()).toEqual({ status: "unscored" });
    await user.type(input, "-0.5");
    expect(stored()).toEqual({ status: "scored", value: -0.5 });
    expect(input).toHaveValue(-0.5);
  });
});

describe("RubricScorer ids named like Object.prototype members", () => {
  const ids = ["constructor", "toString", "__proto__", "hasOwnProperty"];

  function protoRubric(id: string): Rubric {
    return {
      id: "proto",
      criteria: [
        {
          id,
          kind: "boolean",
          label: "Boolean one",
          scores: { true: 1, false: 0 },
        },
        {
          id: `${id}-radio`,
          kind: "numeric",
          label: "Radio one",
          min: 0,
          max: 3,
          direction: "higher-is-better",
        },
      ],
    };
  }

  for (const id of ids) {
    it(`renders form mode, embedded mode and the result for "${id}"`, async () => {
      const user = userEvent.setup();
      const r = protoRubric(id);

      const form = render(<Harness rubric={r} />);
      expect(screen.getByRole("group", { name: /Boolean one/ })).toBeInTheDocument();
      expect(submit()).toBeDisabled();
      form.unmount();

      const embedded = render(<Harness rubric={r} mode="embedded" />);
      expect(screen.getByRole("group", { name: /Boolean one/ })).toBeInTheDocument();
      embedded.unmount();

      render(<RubricScorerResult rubric={r} value={{}} />);
      expect(screen.getByText(/Aggregate/)).toBeInTheDocument();
      expect(screen.getByText(/provisional/)).toBeInTheDocument();
      cleanup();

      const onSubmit = vi.fn();
      render(<Harness rubric={r} onSubmit={onSubmit} />);
      await user.click(
        within(screen.getByRole("group", { name: /Boolean one/ })).getByRole(
          "radio",
          { name: /Yes/ },
        ),
      );
      await user.click(
        within(screen.getByRole("group", { name: /Radio one/ })).getByRole(
          "radio",
          { name: "2" },
        ),
      );
      expect(submit()).toBeEnabled();
      await user.click(submit());
      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      const decision = onSubmit.mock.calls[0]![0] as RubricScorerDecision;
      expect(decision.aggregate).toBeCloseTo((1 + 2 / 3) / 2, 10);
      cleanup();

      render(
        <RubricScorerResult
          rubric={r}
          value={Object.fromEntries([
            [id, { answer: { status: "scored", value: true }, rationale: "" }],
          ])}
        />,
      );
      expect(screen.getByText(/Answer: Yes/)).toBeInTheDocument();
    });
  }
});

describe("RubricScorer with untyped rubric shapes", () => {
  const nullScores = {
    id: "r",
    criteria: [{ id: "a", kind: "boolean", label: "Cites", scores: null }],
  } as unknown as Rubric;

  it("marks a boolean with null scores as not part of the aggregate", () => {
    render(<Harness rubric={nullScores} />);
    expect(screen.getByText(/Not part of the aggregate/)).toBeInTheDocument();
    cleanup();
    render(<RubricScorerResult rubric={nullScores} value={{}} />);
    expect(screen.getByText("Not part of the aggregate")).toBeInTheDocument();
  });

  it("shows an alert, not a crash, for an unknown kind and options that are not a list", () => {
    const bad = {
      id: "r",
      criteria: [
        { id: "a", kind: "slider", label: "A" },
        { id: "b", kind: "categorical", label: "B", options: null },
      ],
    } as unknown as Rubric;
    render(<Harness rubric={bad} />);
    expect(within(screen.getByRole("alert")).getAllByRole("listitem")).toHaveLength(2);
    expect(screen.queryByRole("radio")).toBeNull();
  });
});

describe("RubricScorer invalid answers", () => {
  it("marks an unscored radio group invalid and links the message to it", async () => {
    const { container } = render(<Harness mode="embedded" showValidation />);
    const accuracy = screen.getByRole("radiogroup", { name: /^Accuracy/ });
    expect(accuracy).toHaveAttribute("aria-invalid", "true");
    expect(accuracy).toHaveAccessibleDescription("Required, not scored");
    expect(within(accuracy).getAllByRole("radio")).toHaveLength(3);
    expect(within(accuracy).queryByRole("textbox")).toBeNull();

    // An optional criterion isn't invalid, and no plain group or radio
    // carries aria-invalid, which ARIA 1.2 doesn't allow there.
    expect(screen.getByRole("radiogroup", { name: /^Cites a source/ })).not.toHaveAttribute(
      "aria-invalid",
    );
    expect(container.querySelectorAll("fieldset[aria-invalid], [type=radio][aria-invalid]")).toHaveLength(0);
    expect(await axe(container)).toHaveNoViolations();
  });

  it("links an answer issue to the radio group or the number input", () => {
    render(
      <Harness
        initial={{
          accuracy: { answer: { status: "scored", value: 9 }, rationale: "" },
          length: { answer: { status: "scored", value: 150 }, rationale: "" },
        }}
      />,
    );
    const accuracy = screen.getByRole("radiogroup", { name: /^Accuracy/ });
    expect(accuracy).toHaveAttribute("aria-invalid", "true");
    expect(accuracy).toHaveAccessibleDescription(/9 is outside \[1, 3\]/);

    const input = screen.getByRole("spinbutton");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription(/150 is outside \[0, 100\]/);
  });

  it("links the required note to a number input", () => {
    const required: Rubric = {
      id: "r",
      criteria: [{ ...rubric.criteria[3]!, required: true, allowNotApplicable: false }],
    };
    render(<Harness rubric={required} mode="embedded" showValidation />);
    const input = screen.getByRole("spinbutton");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription("Required, not scored");
  });
});

describe("RubricScorer with a consumer's own submitting state", () => {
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
          initial={complete}
          submitting={submitting}
          onSubmit={() => setSubmitting(true)}
        />
      );
    }
    render(<Driven />);
    await user.click(submit());
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Submitting scores."));
    // The consumer's save failed. The component was never told.
    await act(async () => finish());
    expect(submit()).toBeEnabled();
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });
});
