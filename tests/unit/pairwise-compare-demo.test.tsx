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

/** The summary shown after a failed Submit all, named by its count. */
function summary() {
  return screen.getByRole("group", { name: /still needs? answers\.$/ });
}

function querySummary() {
  return screen.queryByRole("group", { name: /still needs? answers\.$/ });
}

/** Answers every required question and the overall preference of a pair. */
async function completePair(
  user: ReturnType<typeof userEvent.setup>,
  index: number
) {
  for (const criterion of criteriaPairFixtures[index].criteria) {
    if (criterion.required === false) continue;
    await user.click(choose(comparison(index), criterion.label, "Prefer A"));
  }
  await user.click(choose(comparison(index), "Overall", "Prefer A"));
}

function choose(scope: HTMLElement, groupName: string, radioName: string) {
  return within(within(scope).getByRole("radiogroup", { name: groupName })).getByRole(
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

    expect(screen.getByRole("alert")).toHaveTextContent(
      "3 comparisons still need answers."
    );
    expect(
      within(summary())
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
      within(comparison(0)).getByRole("radiogroup", { name: "Helpfulness" })
    ).toHaveAttribute("aria-invalid", "true");
    expect(
      within(comparison(0)).getByRole("radiogroup", { name: "Accuracy" })
    ).not.toHaveAttribute("aria-invalid");
    expect(screen.queryByText(/Submitted \d decisions/)).not.toBeInTheDocument();
  });

  it("keeps the summary in step with the answers after a failed Submit all", async () => {
    const user = userEvent.setup();
    render(<PairwiseCompareDemo />);

    // No summary before the first attempt, however incomplete the list is.
    expect(querySummary()).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Submit all" }));
    expect(summary()).toHaveAccessibleName("3 comparisons still need answers.");

    // Answering one question updates the list without another attempt.
    await user.click(choose(comparison(0), "Helpfulness", "Prefer B"));
    expect(
      within(summary())
        .getAllByRole("listitem")
        .map((item) => item.textContent)
    ).toEqual([
      "Comparison 1 of 3: Customer support: Accuracy, Overall",
      "Comparison 2 of 3: Summarization: Accuracy, Instruction following, Overall",
      "Comparison 3 of 3: Programming: Accuracy, Helpfulness, Overall",
    ]);

    // Completing a pair drops it from the summary and the count.
    await completePair(user, 0);
    expect(summary()).toHaveAccessibleName("2 comparisons still need answers.");
    expect(within(summary()).getAllByRole("listitem")).toHaveLength(2);
    expect(summary()).not.toHaveTextContent("Customer support");

    await completePair(user, 1);
    expect(summary()).toHaveAccessibleName("1 comparison still needs answers.");

    // Once everything is complete nothing is listed as missing any more.
    await completePair(user, 2);
    expect(querySummary()).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByText(/still needs? answers/)).not.toBeInTheDocument();
    expect(screen.getByText("3 of 3 complete")).toBeInTheDocument();
  });

  it("announces every failed Submit all again with a new alert", async () => {
    const user = userEvent.setup();
    render(<PairwiseCompareDemo />);

    const submitAll = screen.getByRole("button", { name: "Submit all" });

    await user.click(submitAll);
    const first = screen.getByRole("alert");
    expect(first).toHaveTextContent("3 comparisons still need answers.");

    await user.click(submitAll);
    const second = screen.getByRole("alert");
    expect(second).toHaveTextContent("3 comparisons still need answers.");
    // A fresh alert element, so screen readers announce the repeat attempt.
    expect(second).not.toBe(first);
    expect(first).not.toBeInTheDocument();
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
