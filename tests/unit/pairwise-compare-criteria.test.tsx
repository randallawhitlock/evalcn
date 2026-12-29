import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { StrictMode, useState, type FormEvent } from "react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import {
  PairwiseCompare,
  getPairwiseCompletion,
  getPairwiseDecision,
  type CompareResponse,
  type PairwiseCompareEmbeddedProps,
  type PairwiseCompareProps,
  type PairwiseCriteriaValues,
  type PairwiseCriterion,
  type Preference,
} from "../../registry/evalcn/ui/pairwise-compare";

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

const criteria: readonly PairwiseCriterion[] = [
  {
    id: "accuracy",
    label: "Accuracy",
    description: "Which response is more factually correct?",
  },
  { id: "helpfulness", label: "Helpfulness", required: true },
  { id: "tone", label: "Tone", required: false },
];

const choiceNames = [
  "Prefer A",
  "Prefer B",
  "Tie",
  "Neither is acceptable",
] as const;

interface ControlledState {
  initialValue?: Preference | null;
  initialRationale?: string;
  initialCriteriaValues?: PairwiseCriteriaValues;
}

type FormHarnessProps = ControlledState &
  Partial<
    Omit<
      PairwiseCompareProps,
      "value" | "rationale" | "criteriaValues" | "mode"
    >
  >;

/** Form mode, with the controlled state a consuming application would own. */
function FormHarness({
  initialValue = null,
  initialRationale = "",
  initialCriteriaValues = {},
  onCriteriaValuesChange,
  ...props
}: FormHarnessProps) {
  const [value, setValue] = useState(initialValue);
  const [rationale, setRationale] = useState(initialRationale);
  const [criteriaValues, setCriteriaValues] = useState(initialCriteriaValues);

  return (
    <PairwiseCompare
      responseA={responseA}
      responseB={responseB}
      criteria={criteria}
      onSubmit={() => {}}
      {...props}
      value={value}
      onValueChange={setValue}
      rationale={rationale}
      onRationaleChange={setRationale}
      criteriaValues={criteriaValues}
      onCriteriaValuesChange={(next) => {
        onCriteriaValuesChange?.(next);
        setCriteriaValues(next);
      }}
    />
  );
}

type EmbeddedHarnessProps = ControlledState &
  Partial<
    Omit<
      PairwiseCompareEmbeddedProps,
      "value" | "rationale" | "criteriaValues" | "mode"
    >
  >;

function EmbeddedHarness({
  initialValue = null,
  initialRationale = "",
  initialCriteriaValues = {},
  ...props
}: EmbeddedHarnessProps) {
  const [value, setValue] = useState(initialValue);
  const [rationale, setRationale] = useState(initialRationale);
  const [criteriaValues, setCriteriaValues] = useState(initialCriteriaValues);

  return (
    <PairwiseCompare
      mode="embedded"
      responseA={responseA}
      responseB={responseB}
      criteria={criteria}
      {...props}
      value={value}
      onValueChange={setValue}
      rationale={rationale}
      onRationaleChange={setRationale}
      criteriaValues={criteriaValues}
      onCriteriaValuesChange={setCriteriaValues}
    />
  );
}

function group(name: string | RegExp, scope: HTMLElement = document.body) {
  return within(scope).getByRole("radiogroup", { name });
}

function choice(
  groupName: string | RegExp,
  name: (typeof choiceNames)[number],
  scope?: HTMLElement
) {
  return within(group(groupName, scope)).getByRole("radio", { name });
}

function submitButton() {
  return screen.getByRole("button", { name: /submit evaluation|submitting/i });
}

describe("PairwiseCompare criteria", () => {
  describe("rendering", () => {
    it("renders each criterion as its own named group, in order, before the overall group", () => {
      const { container } = render(<FormHarness />);

      const groups = screen.getAllByRole("radiogroup");
      expect(groups.map((element) => element.tagName)).toEqual([
        "FIELDSET",
        "FIELDSET",
        "FIELDSET",
        "FIELDSET",
      ]);
      expect(
        groups.map((element) => element.querySelector("legend")?.textContent)
      ).toEqual(["Accuracy", "Helpfulness", "Tone (optional)", "Overall"]);
      expect(group("Accuracy")).toBeInTheDocument();
      expect(group("Tone (optional)")).toBeInTheDocument();
      expect(group("Overall")).toBe(
        container.querySelector('[data-slot="pairwise-compare-preferences"]')
      );

      // The criteria follow the responses and come before the overall group.
      const responses = container.querySelector(
        '[data-slot="pairwise-compare-responses"]'
      );
      const criteriaContainer = container.querySelector(
        '[data-slot="pairwise-compare-criteria"]'
      );
      expect(criteriaContainer).not.toBeNull();
      expect(
        responses?.compareDocumentPosition(criteriaContainer as Node)
      ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
      expect(
        criteriaContainer?.compareDocumentPosition(group("Overall"))
      ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);

      // The same four choices, with the same labels, in every group.
      for (const element of groups) {
        expect(
          within(element)
            .getAllByRole("radio")
            .map((radio) => radio.getAttribute("value"))
        ).toEqual(["a", "b", "tie", "neither"]);

        for (const name of choiceNames) {
          expect(
            within(element).getByRole("radio", { name })
          ).toBeInTheDocument();
        }
      }

      expect(
        container.querySelectorAll('[data-slot="pairwise-compare-criterion"]')
      ).toHaveLength(3);
      expect(
        [
          ...container.querySelectorAll(
            '[data-slot="pairwise-compare-criterion"]'
          ),
        ].map((element) => element.getAttribute("data-criterion"))
      ).toEqual(["accuracy", "helpfulness", "tone"]);
    });

    it("describes a criterion group with its description", () => {
      render(<FormHarness />);

      expect(group("Accuracy")).toHaveAccessibleDescription(
        "Which response is more factually correct?"
      );
      expect(group("Helpfulness")).not.toHaveAttribute("aria-describedby");
    });

    it("marks required criteria radios as required and optional ones not", () => {
      render(<FormHarness />);

      for (const name of choiceNames) {
        expect(choice("Accuracy", name)).toBeRequired();
        expect(choice("Helpfulness", name)).toBeRequired();
        expect(choice("Tone (optional)", name)).not.toBeRequired();
        expect(choice("Overall", name)).toBeRequired();
      }
    });

    it("keeps the original single group when no criteria are given", () => {
      const { container } = render(<FormHarness criteria={undefined} />);

      expect(screen.getAllByRole("radiogroup")).toHaveLength(1);
      expect(group("Your preference")).toBeInTheDocument();
      expect(
        container.querySelector('[data-slot="pairwise-compare-criteria"]')
      ).toBeNull();
      expect(
        screen.getByText("Choose the response that best satisfies the prompt.")
      ).toBeInTheDocument();
    });

    it("marks the overall choice on its response panel in words", async () => {
      const user = userEvent.setup();
      render(<FormHarness />);

      await user.click(choice("Accuracy", "Prefer B"));
      const panel = (side: "A" | "B") =>
        screen.getByRole("region", { name: `Response ${side}` });
      expect(within(panel("B")).queryByText(/preferred/i)).toBeNull();

      await user.click(choice("Overall", "Prefer A"));

      expect(within(panel("A")).getByText("Preferred overall")).toBeVisible();
      expect(within(panel("B")).queryByText(/preferred/i)).toBeNull();
    });

    it("treats an empty criteria list like no criteria on screen", () => {
      render(<FormHarness criteria={[]} />);

      expect(screen.getAllByRole("radiogroup")).toHaveLength(1);
      expect(group("Your preference")).toBeInTheDocument();
    });

    it("renders criterion labels and descriptions as text", () => {
      const { container } = render(
        <FormHarness
          criteria={[
            {
              id: "markup",
              label: "<b>Bold</b>",
              description: "<img src=x onerror=alert(1)>",
            },
          ]}
        />
      );

      expect(container.querySelector("b")).toBeNull();
      expect(container.querySelector("img")).toBeNull();
      expect(group("<b>Bold</b>")).toHaveAccessibleDescription(
        "<img src=x onerror=alert(1)>"
      );
    });

    it("gives every group its own radio name and unique ids", () => {
      const { container } = render(<FormHarness />);

      const names = screen
        .getAllByRole("radiogroup")
        .map((element) => {
          const radios = within(element).getAllByRole("radio");
          const groupNames = new Set(
            radios.map((radio) => radio.getAttribute("name"))
          );
          expect(groupNames.size).toBe(1);
          return [...groupNames][0];
        });
      expect(new Set(names).size).toBe(4);

      const ids = [...container.querySelectorAll("[id]")].map(
        (element) => element.id
      );
      expect(new Set(ids).size).toBe(ids.length);
    });

    it("uses safe ids for criterion ids with spaces and other characters", () => {
      render(
        <EmbeddedHarness
          showValidation
          criteria={[
            {
              id: "factual accuracy #1",
              label: "Factual accuracy",
              description: "Checks facts.",
            },
          ]}
        />
      );

      const element = group("Factual accuracy");
      const describedBy = element.getAttribute("aria-describedby") ?? "";
      expect(describedBy.split(" ")).toHaveLength(2);
      for (const reference of describedBy.split(" ")) {
        expect(reference).not.toMatch(/\s/);
        expect(document.getElementById(reference)).not.toBeNull();
      }
      expect(element).toHaveAccessibleDescription(
        "Checks facts. Choose a preference for Factual accuracy."
      );
      expect(element).toHaveAttribute("data-criterion", "factual accuracy #1");
    });
  });

  describe("keyboard", () => {
    it("moves within a group with the arrow keys and between groups with Tab", async () => {
      const user = userEvent.setup();
      const onCriteriaValuesChange = vi.fn();
      render(<FormHarness onCriteriaValuesChange={onCriteriaValuesChange} />);

      await user.tab();
      expect(choice("Accuracy", "Prefer A")).toHaveFocus();

      await user.keyboard("{ArrowDown}");
      expect(choice("Accuracy", "Prefer B")).toHaveFocus();
      expect(choice("Accuracy", "Prefer B")).toBeChecked();
      expect(onCriteriaValuesChange).toHaveBeenLastCalledWith({
        accuracy: "b",
      });

      await user.keyboard("{ArrowRight}");
      expect(choice("Accuracy", "Tie")).toBeChecked();

      // Wrapping stays inside the group.
      await user.keyboard("{ArrowRight}{ArrowRight}");
      expect(choice("Accuracy", "Prefer A")).toHaveFocus();
      expect(choice("Accuracy", "Prefer A")).toBeChecked();

      await user.keyboard("{ArrowUp}");
      expect(choice("Accuracy", "Neither is acceptable")).toBeChecked();

      for (const name of choiceNames) {
        expect(choice("Helpfulness", name)).not.toBeChecked();
        expect(choice("Overall", name)).not.toBeChecked();
      }

      // Tab leaves the group for the next one.
      await user.tab();
      expect(choice("Helpfulness", "Prefer A")).toHaveFocus();

      await user.keyboard(" ");
      expect(choice("Helpfulness", "Prefer A")).toBeChecked();
      expect(choice("Accuracy", "Neither is acceptable")).toBeChecked();

      await user.tab({ shift: true });
      expect(choice("Accuracy", "Neither is acceptable")).toHaveFocus();
    });

    it("completes and submits with the keyboard only", async () => {
      const user = userEvent.setup();
      const onSubmit = vi.fn();
      render(<FormHarness onSubmit={onSubmit} />);

      await user.tab();
      await user.keyboard(" "); // Accuracy: Prefer A
      await user.tab();
      await user.keyboard("{ArrowDown}"); // Helpfulness: Prefer B
      await user.tab();
      // Tone is optional: skip it by tabbing through its radios.
      while (!group("Overall").contains(document.activeElement)) {
        await user.tab();
      }
      await user.keyboard(" "); // Overall: Prefer A
      await user.keyboard("{Control>}{Enter}{/Control}");

      expect(onSubmit).toHaveBeenCalledTimes(1);
      expect(onSubmit).toHaveBeenCalledWith({
        responseAId: "response-7f3a",
        responseBId: "response-91c2",
        preference: "a",
        rationale: undefined,
        criteria: [
          { criterionId: "accuracy", preference: "a" },
          { criterionId: "helpfulness", preference: "b" },
          { criterionId: "tone", preference: null },
        ],
      });
    });
  });

  describe("controlled state", () => {
    it("reports a new object with every existing key and never mutates the input", async () => {
      const user = userEvent.setup();
      const onCriteriaValuesChange = vi.fn();
      const values = Object.freeze({
        accuracy: "a",
        unrelated: "tie",
      } satisfies Record<string, Preference | null>);

      render(
        <PairwiseCompare
          responseA={responseA}
          responseB={responseB}
          value={null}
          onValueChange={() => {}}
          rationale=""
          onRationaleChange={() => {}}
          onSubmit={() => {}}
          criteria={criteria}
          criteriaValues={values}
          onCriteriaValuesChange={onCriteriaValuesChange}
        />
      );

      await user.click(choice("Helpfulness", "Prefer B"));

      expect(onCriteriaValuesChange).toHaveBeenCalledTimes(1);
      const [next] = onCriteriaValuesChange.mock.calls[0];
      expect(next).toEqual({
        accuracy: "a",
        unrelated: "tie",
        helpfulness: "b",
      });
      expect(next).not.toBe(values);
      expect(values).toEqual({ accuracy: "a", unrelated: "tie" });

      // The parent did not apply the change, so nothing is checked.
      expect(choice("Helpfulness", "Prefer B")).not.toBeChecked();
      expect(choice("Accuracy", "Prefer A")).toBeChecked();
    });

    it("follows criteriaValues from the parent", () => {
      const props = {
        responseA,
        responseB,
        value: null,
        onValueChange: () => {},
        rationale: "",
        onRationaleChange: () => {},
        onSubmit: () => {},
        criteria,
        onCriteriaValuesChange: () => {},
      };
      const { rerender } = render(
        <PairwiseCompare
          {...props}
          criteriaValues={{ accuracy: "tie" } satisfies PairwiseCriteriaValues}
        />
      );

      expect(choice("Accuracy", "Tie")).toBeChecked();

      rerender(
        <PairwiseCompare
          {...props}
          criteriaValues={
            { accuracy: null, tone: "neither" } satisfies PairwiseCriteriaValues
          }
        />
      );

      for (const name of choiceNames) {
        expect(choice("Accuracy", name)).not.toBeChecked();
      }
      expect(choice("Tone (optional)", "Neither is acceptable")).toBeChecked();
    });

    it("reads a missing key, an inherited key or an unknown value as no choice", () => {
      const tricky: readonly PairwiseCriterion[] = [
        { id: "constructor", label: "Inherited key" },
        { id: "unknown", label: "Unknown value" },
        { id: "missing", label: "Missing key" },
      ];
      // Untyped data, as from JSON, can hold anything.
      const values = JSON.parse('{"unknown":"maybe"}') as PairwiseCriteriaValues;

      render(
        <PairwiseCompare
          responseA={responseA}
          responseB={responseB}
          value="a"
          onValueChange={() => {}}
          rationale=""
          onRationaleChange={() => {}}
          onSubmit={() => {}}
          criteria={tricky}
          criteriaValues={values}
          onCriteriaValuesChange={() => {}}
        />
      );

      for (const criterion of tricky) {
        for (const name of choiceNames) {
          expect(choice(criterion.label, name)).not.toBeChecked();
        }
      }
      expect(submitButton()).toBeDisabled();
    });

    it("clears a submission error when a criterion changes", async () => {
      const user = userEvent.setup();
      const onSubmit = vi
        .fn<PairwiseCompareProps["onSubmit"]>()
        .mockRejectedValueOnce(new Error("Network unavailable"));
      render(
        <FormHarness
          onSubmit={onSubmit}
          initialValue="a"
          initialCriteriaValues={{ accuracy: "a", helpfulness: "a" }}
        />
      );

      await user.click(submitButton());
      expect(await screen.findByRole("alert")).toBeInTheDocument();

      await user.click(choice("Tone (optional)", "Tie"));

      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it("disables every criterion when disabled or submitting", () => {
      const { rerender } = render(<FormHarness disabled />);

      for (const radio of screen.getAllByRole("radio")) {
        expect(radio).toBeDisabled();
      }

      rerender(<FormHarness submitting />);

      expect(screen.getAllByRole("radio")).toHaveLength(16);
      for (const radio of screen.getAllByRole("radio")) {
        expect(radio).toBeDisabled();
      }
    });
  });

  describe("when the criteria change order", () => {
    // React 18 loses a checked radio when two groups swap names.
    it("keeps showing each criterion's answer", () => {
      const initialCriteriaValues = { accuracy: "a", helpfulness: "b", tone: "tie" } as const;
      const { rerender } = render(
        <FormHarness criteria={criteria} initialCriteriaValues={initialCriteriaValues} />
      );
      const answered = () => screen.getAllByRole<HTMLInputElement>("radio").filter((r) => r.checked);
      const before = answered();
      expect(before.map((radio) => radio.value)).toEqual(["a", "b", "tie"]);
      rerender(
        <FormHarness
          criteria={criteria.toReversed()}
          initialCriteriaValues={initialCriteriaValues}
        />
      );
      expect(answered().map((radio) => radio.value)).toEqual(["tie", "b", "a"]);
      expect(new Set(answered())).toEqual(new Set(before));
    });

    // React 18 finds the radio to check again by its name, and misses a name
    // that holds a control character.
    it.each(["new\nline", "tab\t", "\u0001"])(
      "keeps the answer the app holds, with the id %j",
      async (id) => {
        const user = userEvent.setup();
        render(
          <PairwiseCompare
            mode="embedded"
            responseA={responseA}
            responseB={responseB}
            value={null}
            onValueChange={() => {}}
            rationale=""
            onRationaleChange={() => {}}
            criteria={[{ id, label: "Odd" }]}
            criteriaValues={{ [id]: "a" }}
            onCriteriaValuesChange={() => {}}
          />
        );
        await user.click(choice("Odd", "Prefer B"));
        expect(choice("Odd", "Prefer A")).toBeChecked();
      }
    );
  });

  describe("clearing an optional criterion", () => {
    function clearButtons() {
      return screen.queryAllByRole("button", { name: /^Clear answer/ });
    }

    it("offers Clear answer only on an answered optional criterion", async () => {
      const user = userEvent.setup();
      render(<FormHarness />);

      expect(clearButtons()).toHaveLength(0);

      // Answered required criteria never offer it.
      await user.click(choice("Accuracy", "Prefer A"));
      await user.click(choice("Helpfulness", "Prefer B"));
      expect(clearButtons()).toHaveLength(0);

      await user.click(choice("Tone (optional)", "Tie"));

      const clear = screen.getByRole("button", {
        name: "Clear answer for Tone",
      });
      // Visible text first, so the accessible name contains the label.
      expect(clear).toHaveTextContent(/^Clear answer for Tone$/);
      expect(clear).toHaveAttribute("type", "button");
      expect(group("Tone (optional)")).toContainElement(clear);
      expect(clearButtons()).toHaveLength(1);
    });

    it("emits null for that key, keeps the others and focuses the first choice", async () => {
      const user = userEvent.setup();
      const onCriteriaValuesChange = vi.fn();
      render(
        <FormHarness
          onCriteriaValuesChange={onCriteriaValuesChange}
          initialCriteriaValues={{
            accuracy: "a",
            helpfulness: "b",
            tone: "neither",
            unrelated: "tie",
          }}
        />
      );

      await user.click(
        screen.getByRole("button", { name: "Clear answer for Tone" })
      );

      expect(onCriteriaValuesChange).toHaveBeenCalledTimes(1);
      expect(onCriteriaValuesChange).toHaveBeenCalledWith({
        accuracy: "a",
        helpfulness: "b",
        tone: null,
        unrelated: "tie",
      });

      for (const name of choiceNames) {
        expect(choice("Tone (optional)", name)).not.toBeChecked();
      }
      expect(choice("Accuracy", "Prefer A")).toBeChecked();
      expect(choice("Helpfulness", "Prefer B")).toBeChecked();
      expect(clearButtons()).toHaveLength(0);
      // Focus stays in the group instead of dropping to the page.
      expect(choice("Tone (optional)", "Prefer A")).toHaveFocus();
    });

    it("clears with the keyboard alone", async () => {
      const user = userEvent.setup();
      const onCriteriaValuesChange = vi.fn();
      render(
        <FormHarness
          onCriteriaValuesChange={onCriteriaValuesChange}
          initialCriteriaValues={{ tone: "b" }}
        />
      );

      choice("Tone (optional)", "Prefer B").focus();
      await user.tab();
      expect(
        screen.getByRole("button", { name: "Clear answer for Tone" })
      ).toHaveFocus();

      await user.keyboard("{Enter}");

      expect(onCriteriaValuesChange).toHaveBeenLastCalledWith({ tone: null });
      expect(choice("Tone (optional)", "Prefer A")).toHaveFocus();
      expect(choice("Tone (optional)", "Prefer A")).not.toBeChecked();
    });

    it("then submits null for the cleared criterion", async () => {
      const user = userEvent.setup();
      const onSubmit = vi.fn();
      render(
        <FormHarness
          onSubmit={onSubmit}
          initialValue="b"
          initialCriteriaValues={{ accuracy: "a", helpfulness: "tie", tone: "a" }}
        />
      );

      await user.click(
        screen.getByRole("button", { name: "Clear answer for Tone" })
      );
      expect(submitButton()).toBeEnabled();
      await user.click(submitButton());

      expect(onSubmit).toHaveBeenCalledTimes(1);
      expect(onSubmit.mock.calls[0][0]).toEqual({
        responseAId: "response-7f3a",
        responseBId: "response-91c2",
        preference: "b",
        rationale: undefined,
        criteria: [
          { criterionId: "accuracy", preference: "a" },
          { criterionId: "helpfulness", preference: "tie" },
          { criterionId: "tone", preference: null },
        ],
      });
    });

    it("hides the clear button while disabled or submitting", () => {
      const answered = { tone: "a" } satisfies PairwiseCriteriaValues;
      const { rerender } = render(
        <FormHarness initialCriteriaValues={answered} disabled />
      );
      expect(clearButtons()).toHaveLength(0);

      rerender(<FormHarness initialCriteriaValues={answered} submitting />);
      expect(clearButtons()).toHaveLength(0);

      rerender(<FormHarness initialCriteriaValues={answered} />);
      expect(clearButtons()).toHaveLength(1);
    });

    it("never submits a surrounding form in embedded mode", async () => {
      const user = userEvent.setup();
      const onParentSubmit = vi.fn((event: FormEvent) =>
        event.preventDefault()
      );
      render(
        <form aria-label="Parent" onSubmit={onParentSubmit}>
          <EmbeddedHarness initialCriteriaValues={{ tone: "tie" }} />
        </form>
      );

      await user.click(
        screen.getByRole("button", { name: "Clear answer for Tone" })
      );

      expect(onParentSubmit).not.toHaveBeenCalled();
      expect(choice("Tone (optional)", "Tie")).not.toBeChecked();
    });
  });

  describe("criterion id validation", () => {
    const duplicated: readonly PairwiseCriterion[] = [
      { id: "accuracy", label: "Accuracy" },
      { id: "accuracy", label: "Accuracy again" },
      { id: "tone", label: "Tone", required: false },
    ];

    it("shows a configuration error instead of groups that would share an answer", async () => {
      const consoleError = vi
        .spyOn(console, "error")
        .mockImplementation(() => {});
      const user = userEvent.setup();
      const onSubmit = vi.fn();

      try {
        render(
          <FormHarness
            criteria={duplicated}
            onSubmit={onSubmit}
            initialValue="a"
            initialCriteriaValues={{ accuracy: "a", tone: "b" }}
          />
        );

        const alert = screen.getByRole("alert");
        expect(
          within(alert)
            .getAllByText(/./)
            .map((paragraph) => paragraph.textContent)
        ).toEqual([
          "Configuration error: these questions cannot be shown, so this comparison cannot be completed.",
          'Criterion id "accuracy" is used more than once. Each criterion needs a unique, non-blank id.',
        ]);

        // Only the overall group is left, and submit stays disabled even
        // though every question is answered.
        expect(screen.getAllByRole("radiogroup")).toHaveLength(1);
        expect(group("Overall")).toBeInTheDocument();
        expect(choice("Overall", "Prefer A")).toBeChecked();
        expect(submitButton()).toBeDisabled();

        await user.click(choice("Overall", "Prefer B"));
        await user.keyboard("{Control>}{Enter}{/Control}");
        fireEvent.submit(screen.getByRole("form", { name: "Compare responses" }));
        expect(onSubmit).not.toHaveBeenCalled();

        expect(consoleError).toHaveBeenCalledTimes(1);
        expect(String(consoleError.mock.calls[0][0])).toContain(
          'Criterion id "accuracy" is used more than once.'
        );
      } finally {
        consoleError.mockRestore();
      }
    });

    it("logs each configuration problem once, also under Strict Mode", () => {
      const consoleError = vi
        .spyOn(console, "error")
        .mockImplementation(() => {});

      try {
        const props = {
          responseA,
          responseB,
          value: null,
          onValueChange: () => {},
          rationale: "",
          onRationaleChange: () => {},
          mode: "embedded" as const,
          criteriaValues: {},
          onCriteriaValuesChange: () => {},
        };
        const { rerender } = render(
          <StrictMode>
            <PairwiseCompare {...props} criteria={duplicated} />
          </StrictMode>
        );
        rerender(
          <StrictMode>
            <PairwiseCompare {...props} criteria={[...duplicated]} />
          </StrictMode>
        );
        expect(consoleError).toHaveBeenCalledTimes(1);
        expect(screen.getByRole("alert")).toBeInTheDocument();

        // A different problem is logged again.
        rerender(
          <StrictMode>
            <PairwiseCompare
              {...props}
              criteria={[{ id: "", label: "No id" }]}
            />
          </StrictMode>
        );
        expect(consoleError).toHaveBeenCalledTimes(2);
        expect(String(consoleError.mock.calls[1][0])).toContain(
          "Criterion 1 has no valid id."
        );

        // Valid criteria render their groups and log nothing more.
        rerender(
          <StrictMode>
            <PairwiseCompare {...props} criteria={criteria} />
          </StrictMode>
        );
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
        expect(group("Accuracy")).toBeInTheDocument();
        expect(consoleError).toHaveBeenCalledTimes(2);
      } finally {
        consoleError.mockRestore();
      }
    });

    it("rejects empty and blank ids in embedded mode too", () => {
      const consoleError = vi
        .spyOn(console, "error")
        .mockImplementation(() => {});

      try {
        render(
          <EmbeddedHarness
            criteria={[
              { id: "accuracy", label: "Accuracy" },
              { id: "", label: "Empty" },
              { id: "   ", label: "Blank" },
            ]}
            showValidation
          />
        );

        expect(screen.getByRole("alert")).toHaveTextContent(
          "Criterion 2 has no valid id. Criterion 3 has no valid id."
        );
        expect(
          screen.queryByRole("radiogroup", { name: "Accuracy" })
        ).not.toBeInTheDocument();
        expect(consoleError).toHaveBeenCalledTimes(1);
      } finally {
        consoleError.mockRestore();
      }
    });
  });

  describe("submission", () => {
    it("disables submit until the overall and every required criterion are set", async () => {
      const user = userEvent.setup();
      const onSubmit = vi.fn();
      render(<FormHarness onSubmit={onSubmit} />);

      await user.click(choice("Overall", "Prefer A"));
      expect(submitButton()).toBeDisabled();

      await user.click(choice("Accuracy", "Prefer B"));
      expect(submitButton()).toBeDisabled();

      // Every route to submission is refused while incomplete.
      fireEvent.submit(screen.getByRole("form", { name: "Compare responses" }));
      fireEvent.keyDown(choice("Accuracy", "Prefer B"), {
        key: "Enter",
        ctrlKey: true,
      });
      expect(onSubmit).not.toHaveBeenCalled();

      await user.click(choice("Helpfulness", "Tie"));

      // The optional Tone criterion is still unanswered.
      expect(submitButton()).toBeEnabled();
    });

    it("keeps the overall preference mandatory when every criterion is answered", async () => {
      const user = userEvent.setup();
      render(<FormHarness />);

      await user.click(choice("Accuracy", "Prefer A"));
      await user.click(choice("Helpfulness", "Prefer A"));
      await user.click(choice("Tone (optional)", "Prefer A"));

      expect(submitButton()).toBeDisabled();

      await user.click(choice("Overall", "Tie"));

      expect(submitButton()).toBeEnabled();
    });

    it("requires every criterion that leaves required unset", async () => {
      const user = userEvent.setup();
      render(
        <FormHarness
          criteria={[{ id: "only", label: "Only criterion" }]}
          initialValue="a"
        />
      );

      expect(submitButton()).toBeDisabled();

      await user.click(choice("Only criterion", "Prefer B"));

      expect(submitButton()).toBeEnabled();
    });

    it("applies the rationale rule together with the criteria", async () => {
      const user = userEvent.setup();
      render(
        <FormHarness
          requireRationale
          initialValue="b"
          initialCriteriaValues={{ accuracy: "b", helpfulness: "b" }}
        />
      );

      expect(submitButton()).toBeDisabled();

      await user.type(
        screen.getByRole("textbox", { name: /rationale/i }),
        "Clearer."
      );

      expect(submitButton()).toBeEnabled();
    });

    it("submits the criteria in criteria order, whatever order they were answered in", async () => {
      const user = userEvent.setup();
      const onSubmit = vi.fn();
      render(<FormHarness onSubmit={onSubmit} blind />);

      await user.click(choice("Tone (optional)", "Neither is acceptable"));
      await user.click(choice("Helpfulness", "Tie"));
      await user.click(choice("Accuracy", "Prefer B"));
      await user.click(choice("Overall", "Prefer B"));
      await user.type(
        screen.getByRole("textbox", { name: /rationale/i }),
        "  Cites a source.  "
      );
      await user.click(submitButton());

      expect(onSubmit).toHaveBeenCalledTimes(1);
      const [decision] = onSubmit.mock.calls[0];
      expect(decision).toEqual({
        responseAId: "response-7f3a",
        responseBId: "response-91c2",
        preference: "b",
        rationale: "Cites a source.",
        criteria: [
          { criterionId: "accuracy", preference: "b" },
          { criterionId: "helpfulness", preference: "tie" },
          { criterionId: "tone", preference: "neither" },
        ],
      });
      expect(Object.keys(decision.criteria[0])).toEqual([
        "criterionId",
        "preference",
      ]);
    });

    it("leaves criteria out of the decision when none were given", async () => {
      const user = userEvent.setup();
      const onSubmit = vi.fn();
      render(<FormHarness onSubmit={onSubmit} criteria={undefined} />);

      await user.click(screen.getByRole("radio", { name: "Prefer A" }));
      await user.click(submitButton());

      expect(onSubmit).toHaveBeenCalledTimes(1);
      expect(onSubmit.mock.calls[0][0]).not.toHaveProperty("criteria");
    });

    it("ignores criteria values that are not in the criteria list", async () => {
      const user = userEvent.setup();
      const onSubmit = vi.fn();
      render(
        <FormHarness
          onSubmit={onSubmit}
          initialValue="a"
          initialCriteriaValues={{
            accuracy: "a",
            helpfulness: "a",
            retired: "b",
          }}
        />
      );

      await user.click(submitButton());

      expect(onSubmit.mock.calls[0][0].criteria).toEqual([
        { criterionId: "accuracy", preference: "a" },
        { criterionId: "helpfulness", preference: "a" },
        { criterionId: "tone", preference: null },
      ]);
    });
  });

  describe("embedded mode", () => {
    it("renders a named section with no form, submit button or shortcut", () => {
      const { container } = render(
        <EmbeddedHarness title="Comparison 2 of 3" />
      );

      const root = container.firstElementChild;
      expect(root?.tagName).toBe("SECTION");
      expect(root).toHaveAttribute("data-slot", "pairwise-compare");
      expect(root).toHaveClass("@container");
      expect(root).not.toHaveAttribute("data-state");
      expect(
        screen.getByRole("region", { name: "Comparison 2 of 3" })
      ).toBe(root);
      expect(
        screen.getByRole("heading", { level: 2, name: "Comparison 2 of 3" })
      ).toBeInTheDocument();

      expect(container.querySelector("form")).toBeNull();
      expect(screen.queryByRole("form")).not.toBeInTheDocument();
      expect(screen.queryByRole("button")).not.toBeInTheDocument();
      expect(screen.queryByText(/Ctrl \/ Cmd \+ Enter/)).not.toBeInTheDocument();
      expect(container.querySelector("[aria-live]")).toBeNull();
      expect(container.querySelector("[aria-busy]")).toBeNull();
      expect(
        container.querySelector('[data-slot="pairwise-compare-submit"]')
      ).toBeNull();
    });

    it("names the section with the default title", () => {
      render(<EmbeddedHarness />);

      expect(
        screen.getByRole("region", { name: "Compare responses" })
      ).toBeInTheDocument();
    });

    it("uses the title for the form's name in form mode too", () => {
      render(<FormHarness title="Pair 7" />);

      expect(screen.getByRole("form", { name: "Pair 7" })).toBeInTheDocument();
    });

    it("adds the title to the response panel names, so panels stay distinct", () => {
      render(
        <>
          <EmbeddedHarness title="Comparison 1 of 2" />
          <EmbeddedHarness title="Comparison 2 of 2" />
        </>
      );

      for (const name of [
        "Response A Comparison 1 of 2",
        "Response B Comparison 1 of 2",
        "Response A Comparison 2 of 2",
        "Response B Comparison 2 of 2",
      ]) {
        expect(screen.getByRole("region", { name })).toHaveAttribute(
          "data-slot",
          "pairwise-compare-response"
        );
      }
    });

    it("falls back to the default heading for a blank title", () => {
      render(<EmbeddedHarness title="  " />);

      expect(
        screen.getByRole("region", { name: "Compare responses" })
      ).toBeInTheDocument();
      expect(
        screen.getByRole("region", { name: "Response A" })
      ).toBeInTheDocument();
    });

    it("updates every controlled value without submitting", async () => {
      const user = userEvent.setup();
      const onValueChange = vi.fn();
      const onRationaleChange = vi.fn();
      const onCriteriaValuesChange = vi.fn();
      render(
        <PairwiseCompare
          mode="embedded"
          responseA={responseA}
          responseB={responseB}
          value={null}
          onValueChange={onValueChange}
          rationale=""
          onRationaleChange={onRationaleChange}
          criteria={criteria}
          criteriaValues={{}}
          onCriteriaValuesChange={onCriteriaValuesChange}
        />
      );

      await user.click(choice("Overall", "Tie"));
      await user.click(choice("Accuracy", "Prefer A"));
      await user.type(screen.getByRole("textbox", { name: /rationale/i }), "x");
      // Ctrl+Enter has nothing to submit and is left alone.
      await user.keyboard("{Control>}{Enter}{/Control}");

      expect(onValueChange).toHaveBeenCalledWith("tie");
      expect(onCriteriaValuesChange).toHaveBeenCalledWith({ accuracy: "a" });
      expect(onRationaleChange).toHaveBeenCalledWith("x");
    });

    it("shows no validation until asked", () => {
      const { container } = render(<EmbeddedHarness requireRationale />);

      expect(container.querySelector("[aria-invalid]")).toBeNull();
      expect(
        container.querySelector('[data-slot="pairwise-compare-validation"]')
      ).toBeNull();
    });

    it("marks each unanswered required question with aria-invalid and a visible message", () => {
      const { container } = render(
        <EmbeddedHarness
          showValidation
          requireRationale
          initialCriteriaValues={{ helpfulness: "a" }}
        />
      );

      const accuracy = group("Accuracy");
      expect(accuracy).toHaveAttribute("aria-invalid", "true");
      expect(
        within(accuracy).getByText("Choose a preference for Accuracy.")
      ).toBeVisible();
      expect(accuracy).toHaveAccessibleDescription(
        "Which response is more factually correct? Choose a preference for Accuracy."
      );

      // Answered and optional groups are not marked.
      expect(group("Helpfulness")).not.toHaveAttribute("aria-invalid");
      expect(group("Helpfulness")).not.toHaveAttribute("aria-describedby");
      expect(group("Tone (optional)")).not.toHaveAttribute("aria-invalid");

      const overall = group("Overall");
      expect(overall).toHaveAttribute("aria-invalid", "true");
      expect(overall).toHaveAccessibleDescription(
        "Choose an overall preference."
      );

      const rationale = screen.getByRole("textbox", { name: /rationale/i });
      expect(rationale).toHaveAttribute("aria-invalid", "true");
      expect(rationale).toBeInvalid();
      expect(rationale).toHaveAccessibleDescription("Enter a rationale.");

      // Messages are text, not color alone.
      expect(
        [
          ...container.querySelectorAll(
            '[data-slot="pairwise-compare-validation"]'
          ),
        ].map((element) => element.textContent)
      ).toEqual([
        "Choose a preference for Accuracy.",
        "Choose an overall preference.",
        "Enter a rationale.",
      ]);
    });

    it("words the overall message for a pair without criteria", () => {
      render(<EmbeddedHarness criteria={undefined} showValidation />);

      expect(group("Your preference")).toHaveAccessibleDescription(
        "Choose a preference."
      );
    });

    it("clears a group's invalid state once it is answered", async () => {
      const user = userEvent.setup();
      render(<EmbeddedHarness showValidation />);

      expect(group("Accuracy")).toHaveAttribute("aria-invalid", "true");

      await user.click(choice("Accuracy", "Tie"));

      expect(group("Accuracy")).not.toHaveAttribute("aria-invalid");
      expect(group("Accuracy")).toHaveAccessibleDescription(
        "Which response is more factually correct?"
      );
      expect(
        screen.queryByText("Choose a preference for Accuracy.")
      ).not.toBeInTheDocument();
      expect(group("Overall")).toHaveAttribute("aria-invalid", "true");
    });

    it("marks a whitespace-only required rationale as invalid", async () => {
      const user = userEvent.setup();
      render(<EmbeddedHarness showValidation requireRationale />);

      const rationale = screen.getByRole("textbox", { name: /rationale/i });
      await user.type(rationale, "   ");
      expect(rationale).toHaveAttribute("aria-invalid", "true");

      await user.type(rationale, "Because.");
      expect(rationale).not.toHaveAttribute("aria-invalid");
    });

    it("disables every control when disabled", () => {
      render(<EmbeddedHarness disabled />);

      expect(screen.getAllByRole("radio")).toHaveLength(16);
      for (const radio of screen.getAllByRole("radio")) {
        expect(radio).toBeDisabled();
      }
      expect(screen.getByRole("textbox", { name: /rationale/i })).toBeDisabled();
    });

    it("keeps blind mode, differences and the container layout", async () => {
      const { container } = render(
        <EmbeddedHarness blind showDiff layout="side-by-side" />
      );

      expect(container.innerHTML).not.toContain("Synthetic model");
      expect(container.querySelector("mark")).not.toBeNull();
      expect(
        container.querySelector(".select-none")
      ).toHaveTextContent("(differs)");
      expect(screen.getByRole("status")).toHaveTextContent(
        /Differences do not indicate correctness/
      );
      expect(
        container.querySelector('[data-slot="pairwise-compare-responses"]')
      ).toHaveClass("@min-[32rem]:grid-cols-2");

      // Any viewport breakpoint: sm:, md:, max-lg:, min-[40rem]: and so on.
      for (const element of container.querySelectorAll("[class]")) {
        expect(element.getAttribute("class")).not.toMatch(
          /(?:^|\s)!?(?:(?:max-)?(?:sm|md|lg|xl|2xl)|(?:min|max)-\[[^\]]*\]):/
        );
      }
    });

    it("ignores onSubmit, onError and submitting passed from untyped code", async () => {
      const user = userEvent.setup();
      const onSubmit = vi.fn();
      // Untyped JavaScript can pass anything.
      const stray: Record<string, unknown> = {
        onSubmit,
        onError: vi.fn(),
        submitting: true,
      };
      const { container } = render(
        <EmbeddedHarness {...stray} initialValue="a" />
      );

      expect(container.querySelector("form")).toBeNull();
      expect(screen.queryByRole("button")).not.toBeInTheDocument();
      // submitting has no effect: the controls stay enabled.
      expect(choice("Overall", "Prefer B")).toBeEnabled();

      await user.click(choice("Overall", "Prefer B"));
      await user.keyboard("{Control>}{Enter}{/Control}");

      expect(onSubmit).not.toHaveBeenCalled();
    });

    it("ignores showValidation passed to form mode from untyped code", () => {
      const stray: Record<string, unknown> = { showValidation: true };
      const { container } = render(<FormHarness {...stray} />);

      expect(container.querySelector("[aria-invalid]")).toBeNull();
    });

    it("hydrates without a mismatch", async () => {
      const tree = (
        <>
          <EmbeddedHarness title="First" showValidation />
          <EmbeddedHarness title="Second" initialValue="b" />
        </>
      );

      const html = renderToString(tree);
      const container = document.createElement("div");
      container.innerHTML = html;
      document.body.append(container);
      const serverMarkup = container.cloneNode(true);

      const onRecoverableError = vi.fn();
      const consoleError = vi.spyOn(console, "error");
      let root: Root | undefined;

      try {
        await act(async () => {
          root = hydrateRoot(container, tree, { onRecoverableError });
        });

        expect(onRecoverableError).not.toHaveBeenCalled();
        expect(consoleError).not.toHaveBeenCalled();
        // Nothing on the page depends on running in the browser.
        // React 18 writes some attributes again in another order, which
        // isEqualNode ignores.
        expect(container.isEqualNode(serverMarkup)).toBe(true);
      } finally {
        consoleError.mockRestore();
        act(() => root?.unmount());
        container.remove();
      }
    });
  });

  describe("types", () => {
    // These render nothing; the @ts-expect-error lines fail `pnpm typecheck`
    // if a prop combination that should be refused starts compiling.
    const shared = {
      responseA,
      responseB,
      value: null,
      onValueChange: () => {},
      rationale: "",
      onRationaleChange: () => {},
    };

    it("refuses submit props in embedded mode and validation in form mode", () => {
      const refused = [
        // @ts-expect-error Embedded mode has no onSubmit.
        <PairwiseCompare key="1" {...shared} mode="embedded" onSubmit={() => {}} />,
        // @ts-expect-error Embedded mode has no onError.
        <PairwiseCompare key="2" {...shared} mode="embedded" onError={() => {}} />,
        // @ts-expect-error Embedded mode has no submitting.
        <PairwiseCompare key="3" {...shared} mode="embedded" submitting />,
        // @ts-expect-error Form mode requires onSubmit.
        <PairwiseCompare key="4" {...shared} />,
        // @ts-expect-error Form mode requires onSubmit, even when explicit.
        <PairwiseCompare key="5" {...shared} mode="form" />,
        // @ts-expect-error showValidation belongs to embedded mode.
        <PairwiseCompare key="6" {...shared} onSubmit={() => {}} showValidation />,
        // @ts-expect-error mode is "form" or "embedded".
        <PairwiseCompare key="7" {...shared} mode="inline" onSubmit={() => {}} />,
      ];

      const accepted = [
        <PairwiseCompare key="a" {...shared} onSubmit={() => {}} />,
        <PairwiseCompare key="b" {...shared} mode="form" onSubmit={() => {}} submitting />,
        <PairwiseCompare key="c" {...shared} mode="embedded" showValidation />,
      ];

      expect(refused).toHaveLength(7);
      expect(accepted).toHaveLength(3);
    });

    it("refuses criteria without criteriaValues and onCriteriaValuesChange, in both modes", () => {
      const values: PairwiseCriteriaValues = {};
      const onChange = (next: Record<string, Preference | null>) => {
        void next;
      };
      const submit = () => {};

      const refused = [
        // @ts-expect-error Form mode: criteria alone cannot be answered.
        <PairwiseCompare key="f1" {...shared} onSubmit={submit} criteria={criteria} />,
        // @ts-expect-error Form mode: criteria needs onCriteriaValuesChange.
        <PairwiseCompare key="f2" {...shared} onSubmit={submit} criteria={criteria} criteriaValues={values} />,
        // @ts-expect-error Form mode: criteria needs criteriaValues.
        <PairwiseCompare key="f3" {...shared} onSubmit={submit} criteria={criteria} onCriteriaValuesChange={onChange} />,
        // @ts-expect-error Form mode: criteriaValues without criteria.
        <PairwiseCompare key="f4" {...shared} onSubmit={submit} criteriaValues={values} />,
        // @ts-expect-error Form mode: onCriteriaValuesChange without criteria.
        <PairwiseCompare key="f5" {...shared} onSubmit={submit} onCriteriaValuesChange={onChange} />,
        // @ts-expect-error Form mode: both answer props without criteria.
        <PairwiseCompare key="f6" {...shared} onSubmit={submit} criteriaValues={values} onCriteriaValuesChange={onChange} />,
        // @ts-expect-error Embedded mode: criteria alone cannot be answered.
        <PairwiseCompare key="e1" {...shared} mode="embedded" criteria={criteria} />,
        // @ts-expect-error Embedded mode: criteria needs onCriteriaValuesChange.
        <PairwiseCompare key="e2" {...shared} mode="embedded" criteria={criteria} criteriaValues={values} />,
        // @ts-expect-error Embedded mode: criteria needs criteriaValues.
        <PairwiseCompare key="e3" {...shared} mode="embedded" criteria={criteria} onCriteriaValuesChange={onChange} />,
        // @ts-expect-error Embedded mode: criteriaValues without criteria.
        <PairwiseCompare key="e4" {...shared} mode="embedded" criteriaValues={values} />,
        // @ts-expect-error Embedded mode: onCriteriaValuesChange without criteria.
        <PairwiseCompare key="e5" {...shared} mode="embedded" onCriteriaValuesChange={onChange} />,
        // @ts-expect-error Embedded mode: both answer props without criteria.
        <PairwiseCompare key="e6" {...shared} mode="embedded" criteriaValues={values} onCriteriaValuesChange={onChange} />,
      ];

      const accepted = [
        <PairwiseCompare key="a" {...shared} onSubmit={submit} criteria={criteria} criteriaValues={values} onCriteriaValuesChange={onChange} />,
        <PairwiseCompare key="b" {...shared} mode="embedded" criteria={criteria} criteriaValues={values} onCriteriaValuesChange={onChange} />,
        <PairwiseCompare key="c" {...shared} onSubmit={submit} criteria={[]} criteriaValues={values} onCriteriaValuesChange={onChange} />,
        <PairwiseCompare key="d" {...shared} onSubmit={submit} criteria={undefined} />,
        <PairwiseCompare key="e" {...shared} mode="embedded" />,
      ];

      // The exported names still describe each mode, criteria or not.
      const formProps: PairwiseCompareProps = {
        ...shared,
        onSubmit: submit,
        criteria,
        criteriaValues: values,
        onCriteriaValuesChange: onChange,
      };
      const embeddedProps: PairwiseCompareEmbeddedProps = {
        ...shared,
        mode: "embedded",
      };
      const onSubmitType: PairwiseCompareProps["onSubmit"] = submit;

      expect(refused).toHaveLength(12);
      expect(accepted).toHaveLength(5);
      expect([formProps, embeddedProps, onSubmitType]).toHaveLength(3);
    });
  });

  describe("multiple instances", () => {
    it("keeps many embedded and form instances on one page independent", async () => {
      const user = userEvent.setup();
      const { container } = render(
        <>
          <EmbeddedHarness title="Pair 1" />
          <EmbeddedHarness title="Pair 2" />
          <EmbeddedHarness title="Pair 3" />
          <FormHarness title="Single pair" />
        </>
      );

      const pair = (name: string) => screen.getByRole("region", { name });
      const first = pair("Pair 1");
      const second = pair("Pair 2");
      const single = screen.getByRole("form", { name: "Single pair" });

      // Every radio group on the page has its own name.
      const names = screen
        .getAllByRole("radiogroup")
        .map((element) =>
          within(element).getAllByRole("radio")[0].getAttribute("name")
        );
      expect(names).toHaveLength(16);
      expect(new Set(names).size).toBe(16);

      const ids = [...container.querySelectorAll("[id]")].map(
        (element) => element.id
      );
      expect(new Set(ids).size).toBe(ids.length);

      await user.click(choice("Accuracy", "Prefer A", second));
      expect(choice("Accuracy", "Prefer A", second)).toBeChecked();

      // Arrow keys stay inside this instance's group.
      await user.keyboard("{ArrowLeft}");
      expect(
        choice("Accuracy", "Neither is acceptable", second)
      ).toHaveFocus();
      expect(choice("Accuracy", "Neither is acceptable", second)).toBeChecked();

      for (const scope of [first, pair("Pair 3"), single]) {
        for (const name of choiceNames) {
          expect(choice("Accuracy", name, scope)).not.toBeChecked();
        }
      }

      await user.click(choice("Overall", "Tie", first));
      expect(choice("Overall", "Tie", first)).toBeChecked();
      expect(choice("Overall", "Tie", second)).not.toBeChecked();
      expect(
        within(single).getByRole("button", { name: "Submit evaluation" })
      ).toBeDisabled();
    });

    it("adds no page-wide landmarks, however many instances there are", () => {
      render(
        <>
          <FormHarness title="First" />
          <FormHarness title="Second" />
          <EmbeddedHarness title="Third" />
        </>
      );

      expect(screen.queryByRole("banner")).not.toBeInTheDocument();
      expect(screen.queryByRole("contentinfo")).not.toBeInTheDocument();
    });

    it("validates only the instances asked to show validation", () => {
      render(
        <>
          <EmbeddedHarness title="Pair 1" showValidation />
          <EmbeddedHarness title="Pair 2" />
        </>
      );

      expect(
        within(screen.getByRole("region", { name: "Pair 1" })).getAllByText(
          /^Choose/
        )
      ).toHaveLength(3);
      expect(
        within(screen.getByRole("region", { name: "Pair 2" })).queryAllByText(
          /^Choose/
        )
      ).toHaveLength(0);
    });
  });

  describe("accessibility", () => {
    it.each([
      ["form mode with criteria", <FormHarness key="f" showDiff />],
      ["embedded mode", <EmbeddedHarness key="e" showDiff blind />],
      [
        "embedded mode with validation shown",
        <EmbeddedHarness
          key="v"
          showValidation
          requireRationale
          prompt="Synthetic prompt."
        />,
      ],
      [
        "several instances on one page",
        <>
          <EmbeddedHarness title="Pair 1" showValidation />
          <EmbeddedHarness title="Pair 2" />
          <FormHarness title="Single pair" />
          <FormHarness title="Another single pair" />
        </>,
      ],
      [
        "an answered optional criterion with its clear button",
        <EmbeddedHarness
          key="c"
          initialCriteriaValues={{ accuracy: "a", tone: "b" }}
          showValidation
        />,
      ],
      [
        "a configuration error",
        <FormHarness
          key="x"
          criteria={[
            { id: "accuracy", label: "Accuracy" },
            { id: "accuracy", label: "Accuracy again" },
          ]}
        />,
      ],
    ])("has no axe violations: %s", async (_, tree) => {
      // The configuration error case logs on purpose.
      const consoleError = vi
        .spyOn(console, "error")
        .mockImplementation(() => {});

      try {
        const { container } = render(tree);

        expect(await axe(container)).toHaveNoViolations();
      } finally {
        consoleError.mockRestore();
      }
    });

    it("uses the input token for criteria option boundaries too", () => {
      const { container } = render(<FormHarness />);

      const unselected = container.querySelectorAll(
        '[data-slot="pairwise-compare-option"]:not([data-selected])'
      );
      expect(unselected).toHaveLength(16);
      for (const option of unselected) {
        expect(option).toHaveClass("border", "border-input");
      }

      expect(
        screen.getByRole("textbox", { name: /rationale/i })
      ).toHaveClass("border", "border-input");
    });
  });
});

describe("getPairwiseCompletion", () => {
  it("is complete with an overall preference and nothing else required", () => {
    expect(getPairwiseCompletion({ value: "a" })).toEqual({
      complete: true,
      missing: [],
      errors: [],
    });
  });

  it("lists missing answers in on-screen order: criteria, overall, rationale", () => {
    expect(
      getPairwiseCompletion({
        value: null,
        rationale: " \n\t ",
        requireRationale: true,
        criteria,
        criteriaValues: {},
      })
    ).toEqual({
      complete: false,
      missing: [
        "criterion:accuracy",
        "criterion:helpfulness",
        "overall",
        "rationale",
      ],
      errors: [],
    });
  });

  it("never lists an optional criterion", () => {
    expect(
      getPairwiseCompletion({
        value: "tie",
        criteria,
        criteriaValues: { accuracy: "a", helpfulness: null },
      })
    ).toEqual({
      complete: false,
      missing: ["criterion:helpfulness"],
      errors: [],
    });

    expect(
      getPairwiseCompletion({
        value: "tie",
        criteria,
        criteriaValues: { accuracy: "a", helpfulness: "b" },
      }).complete
    ).toBe(true);
  });

  it("ignores the rationale unless it is required", () => {
    expect(getPairwiseCompletion({ value: "b", rationale: "" }).complete).toBe(
      true
    );
    expect(
      getPairwiseCompletion({ value: "b", requireRationale: true }).missing
    ).toEqual(["rationale"]);
    expect(
      getPairwiseCompletion({
        value: "b",
        rationale: " ok ",
        requireRationale: true,
      }).complete
    ).toBe(true);
  });

  it("treats a missing, inherited or unknown value as unanswered", () => {
    const values = JSON.parse(
      '{"unknown":"maybe","zero":0}'
    ) as PairwiseCriteriaValues;

    expect(
      getPairwiseCompletion({
        value: "a",
        criteria: [
          { id: "constructor", label: "Inherited" },
          { id: "toString", label: "Inherited too" },
          { id: "unknown", label: "Unknown" },
          { id: "zero", label: "Zero" },
          { id: "absent", label: "Absent" },
        ],
        criteriaValues: values,
      }).missing
    ).toEqual([
      "criterion:constructor",
      "criterion:toString",
      "criterion:unknown",
      "criterion:zero",
      "criterion:absent",
    ]);
  });

  it("is deterministic and leaves its input untouched", () => {
    const input = Object.freeze({
      value: null,
      rationale: "",
      requireRationale: true,
      criteria: Object.freeze(criteria.map((item) => Object.freeze(item))),
      criteriaValues: Object.freeze({ accuracy: "a" as const }),
    });

    const first = getPairwiseCompletion(input);
    const second = getPairwiseCompletion(input);

    expect(second).toEqual(first);
    expect(second).not.toBe(first);
    expect(input.criteriaValues).toEqual({ accuracy: "a" });
  });
});

describe("getPairwiseCompletion with invalid input", () => {
  it("reports repeated criterion ids and is never complete", () => {
    const completion = getPairwiseCompletion({
      value: "a",
      criteria: [
        { id: "accuracy", label: "Accuracy" },
        { id: "tone", label: "Tone", required: false },
        { id: "accuracy", label: "Accuracy again" },
        { id: "tone", label: "Tone again" },
        { id: "tone", label: "Tone a third time" },
      ],
      criteriaValues: { accuracy: "a", tone: "b" },
    });

    expect(completion).toEqual({
      complete: false,
      missing: [],
      errors: [
        { type: "duplicate-criterion-id", criterionId: "accuracy" },
        { type: "duplicate-criterion-id", criterionId: "tone" },
      ],
    });
  });

  it("lists each repeated id as missing at most once", () => {
    expect(
      getPairwiseCompletion({
        value: null,
        criteria: [
          { id: "accuracy", label: "Accuracy" },
          { id: "accuracy", label: "Accuracy again" },
        ],
        criteriaValues: {},
      }).missing
    ).toEqual(["criterion:accuracy", "overall"]);
  });

  it("reports empty, blank and non-string ids by position", () => {
    const fromUntypedCode = JSON.parse(
      '[{"id":"accuracy","label":"Accuracy"},{"id":"","label":"Empty"},{"id":" \\t ","label":"Blank"},{"id":7,"label":"Number"},{"label":"Missing"}]'
    ) as unknown as readonly PairwiseCriterion[];

    expect(
      getPairwiseCompletion({
        value: "a",
        criteria: fromUntypedCode,
        criteriaValues: { accuracy: "a", "": "a", 7: "a" },
      })
    ).toEqual({
      complete: false,
      missing: [],
      errors: [
        { type: "invalid-criterion-id", index: 1 },
        { type: "invalid-criterion-id", index: 2 },
        { type: "invalid-criterion-id", index: 3 },
        { type: "invalid-criterion-id", index: 4 },
      ],
    });
  });

  it("treats an overall value that is not a preference as missing", () => {
    const invalid = "maybe" as unknown as Preference;

    expect(getPairwiseCompletion({ value: invalid })).toEqual({
      complete: false,
      missing: ["overall"],
      errors: [],
    });
    expect(
      getPairwiseCompletion({ value: undefined as unknown as Preference })
        .missing
    ).toEqual(["overall"]);
  });
});

describe("getPairwiseDecision", () => {
  const pair = { responseA, responseB };

  it("returns null for repeated or invalid criterion ids, however complete", () => {
    expect(
      getPairwiseDecision({
        ...pair,
        value: "a",
        criteria: [
          { id: "accuracy", label: "Accuracy" },
          { id: "accuracy", label: "Accuracy again" },
        ],
        criteriaValues: { accuracy: "a" },
      })
    ).toBeNull();

    expect(
      getPairwiseDecision({
        ...pair,
        value: "a",
        criteria: [{ id: "", label: "Empty" }],
        criteriaValues: { "": "a" },
      })
    ).toBeNull();
  });

  it("returns null for an overall value that is not a preference", () => {
    expect(
      getPairwiseDecision({
        ...pair,
        value: "maybe" as unknown as Preference,
      })
    ).toBeNull();
  });

  it("returns null while the evaluation is incomplete", () => {
    expect(getPairwiseDecision({ ...pair, value: null })).toBeNull();
    expect(
      getPairwiseDecision({ ...pair, value: "a", criteria, criteriaValues: {} })
    ).toBeNull();
    expect(
      getPairwiseDecision({ ...pair, value: "a", requireRationale: true })
    ).toBeNull();
  });

  it("builds the same decision the form submits", () => {
    expect(
      getPairwiseDecision({
        ...pair,
        value: "neither",
        rationale: "  Both miss the question.  ",
        criteria,
        criteriaValues: { tone: "tie", helpfulness: "b", accuracy: "a" },
      })
    ).toEqual({
      responseAId: "response-7f3a",
      responseBId: "response-91c2",
      preference: "neither",
      rationale: "Both miss the question.",
      criteria: [
        { criterionId: "accuracy", preference: "a" },
        { criterionId: "helpfulness", preference: "b" },
        { criterionId: "tone", preference: "tie" },
      ],
    });
  });

  it("leaves out an empty rationale and absent criteria", () => {
    const decision = getPairwiseDecision({ ...pair, value: "a", rationale: " " });

    expect(decision).toEqual({
      responseAId: "response-7f3a",
      responseBId: "response-91c2",
      preference: "a",
      rationale: undefined,
    });
    expect(decision).not.toHaveProperty("criteria");
  });

  it("keeps an empty criteria list as an empty array", () => {
    expect(
      getPairwiseDecision({ ...pair, value: "b", criteria: [] })?.criteria
    ).toEqual([]);
  });
});
