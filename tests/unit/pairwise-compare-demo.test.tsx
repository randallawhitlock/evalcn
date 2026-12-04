import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { describe, expect, it } from "vitest";

import { PairwiseCompareDemo } from "../../components/demos/pairwise-compare-demo";
import { criteriaPairFixtures } from "../../fixtures/criteria-pairs";
import { edgeCasePairs } from "../../fixtures/edge-cases";

function comparisons() {
  return within(
    screen.getByRole("form", { name: "Synthetic comparisons" })
  ).getAllByRole("listitem");
}

function comparison(index: number) {
  return comparisons()[index];
}

function choose(scope: HTMLElement, groupName: string, radioName: string) {
  return within(within(scope).getByRole("group", { name: groupName })).getByRole(
    "radio",
    { name: radioName }
  );
}

describe("PairwiseCompareDemo", () => {
  it("lists every synthetic pair with criteria, without a pair selector", () => {
    render(<PairwiseCompareDemo />);

    expect(comparisons()).toHaveLength(criteriaPairFixtures.length);
    expect(
      comparisons().map(
        (item) => within(item).getByRole("heading", { level: 2 }).textContent
      )
    ).toEqual([
      "Comparison 1 of 3: Customer support",
      "Comparison 2 of 3: Summarization",
      "Comparison 3 of 3: Programming",
    ]);

    // Embedded: the list has one submit button of its own.
    expect(
      within(
        screen.getByRole("form", { name: "Synthetic comparisons" })
      ).getAllByRole("button")
    ).toHaveLength(1);

    // The only select left on the page is the layout setting.
    expect(screen.getAllByRole("combobox")).toHaveLength(1);
    expect(screen.getByRole("combobox", { name: "Layout" })).toBeInTheDocument();
  });

  it("marks what is missing, summarizes it and focuses the first gap", async () => {
    const user = userEvent.setup();
    render(<PairwiseCompareDemo />);

    await user.click(choose(comparison(0), "Accuracy", "Prefer A"));
    await user.click(screen.getByRole("button", { name: "Submit all" }));

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("3 comparisons still need answers.");
    expect(
      within(alert)
        .getAllByRole("listitem")
        .map((item) => item.textContent)
    ).toEqual([
      "Comparison 1 of 3: Customer support: Helpfulness, Overall",
      "Comparison 2 of 3: Summarization: Accuracy, Instruction following, Overall",
      "Comparison 3 of 3: Programming: Accuracy, Helpfulness, Overall",
    ]);

    // Focus moves to the first unanswered question of the first pair.
    expect(choose(comparison(0), "Helpfulness", "Prefer A")).toHaveFocus();
    expect(
      within(comparison(0)).getByRole("group", { name: "Helpfulness" })
    ).toHaveAttribute("aria-invalid", "true");
    expect(
      within(comparison(0)).getByRole("group", { name: "Accuracy" })
    ).not.toHaveAttribute("aria-invalid");
    expect(screen.queryByText(/Submitted \d decisions/)).not.toBeInTheDocument();
  });

  it("submits every decision together once all are complete", async () => {
    const user = userEvent.setup();
    render(<PairwiseCompareDemo />);

    for (const [index, fixture] of criteriaPairFixtures.entries()) {
      for (const criterion of fixture.criteria) {
        if (criterion.required === false) continue;
        await user.click(choose(comparison(index), criterion.label, "Prefer A"));
      }
      await user.click(choose(comparison(index), "Overall", "Prefer A"));
    }

    expect(screen.getByText("3 of 3 complete")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Submit all" }));

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(
      screen.getByText(/Submitted 3 decisions/).closest('[role="status"]')
    ).not.toBeNull();

    const json = document.querySelector("pre")?.textContent ?? "";
    const decisions: unknown = JSON.parse(json);
    expect(decisions).toEqual(
      criteriaPairFixtures.map((fixture) => ({
        responseAId: fixture.responseA.id,
        responseBId: fixture.responseB.id,
        preference: "a",
        criteria: fixture.criteria.map((criterion) => ({
          criterionId: criterion.id,
          preference: criterion.required === false ? null : "a",
        })),
      }))
    );
  });

  it("switches edge cases with a radio group", async () => {
    const user = userEvent.setup();
    render(<PairwiseCompareDemo />);

    const picker = screen.getByRole("group", { name: "Edge case" });
    expect(within(picker).getAllByRole("radio")).toHaveLength(
      edgeCasePairs.length
    );

    const last = edgeCasePairs[edgeCasePairs.length - 1];
    await user.click(within(picker).getByRole("radio", { name: last.label }));

    expect(
      screen.getByRole("form", { name: `Edge case: ${last.label}` })
    ).toBeInTheDocument();
    expect(picker).toHaveAccessibleDescription(last.description);
  });

  it("has no axe violations, including with the summary shown", async () => {
    const user = userEvent.setup();
    const { container } = render(<PairwiseCompareDemo />);

    expect(await axe(container)).toHaveNoViolations();

    await user.click(screen.getByRole("button", { name: "Submit all" }));
    expect(screen.getByRole("alert")).toBeInTheDocument();

    expect(await axe(container)).toHaveNoViolations();
  });
});
