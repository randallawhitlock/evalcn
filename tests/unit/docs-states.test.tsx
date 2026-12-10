import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import type { ComponentType } from "react";
import { describe, expect, it } from "vitest";

import { componentDocs, componentSlugs } from "../../app/docs/content";
import { ModelLeaderboardDemo } from "../../components/demos/model-leaderboard-demo";
import {
  LeaderboardEmptyState,
  LeaderboardInvalidRanksState,
  LeaderboardMissingDataState,
  LeaderboardNarrowState,
} from "../../components/demos/states/model-leaderboard-states";
import { EvalMatrixDemo } from "../../components/demos/eval-matrix-demo";
import {
  EvalMatrixEmptyState,
  EvalMatrixInvalidState,
  EvalMatrixMissingValuesState,
  EvalMatrixNarrowState,
} from "../../components/demos/states/eval-matrix-states";
import {
  PairwiseBlindState,
  PairwiseEmptyResponseState,
  PairwiseInvalidCriteriaState,
  PairwiseNarrowState,
  PairwiseRejectedSubmitState,
} from "../../components/demos/states/pairwise-compare-states";
import {
  ReviewQueueEmptyState,
  ReviewQueueFinishedState,
  ReviewQueueInvalidState,
  ReviewQueueNarrowState,
  ReviewQueueRejectedSaveState,
} from "../../components/demos/states/review-queue-states";
import {
  RubricInvalidRubricState,
  RubricNarrowState,
  RubricProvisionalResultState,
  RubricReadOnlyResultState,
  RubricRejectedSubmitState,
} from "../../components/demos/states/rubric-scorer-states";

const stateComponents: Record<string, ComponentType> = {
  PairwiseEmptyResponseState,
  PairwiseInvalidCriteriaState,
  PairwiseRejectedSubmitState,
  PairwiseNarrowState,
  PairwiseBlindState,
  RubricInvalidRubricState,
  RubricRejectedSubmitState,
  RubricProvisionalResultState,
  RubricReadOnlyResultState,
  RubricNarrowState,
  ReviewQueueEmptyState,
  ReviewQueueInvalidState,
  ReviewQueueRejectedSaveState,
  ReviewQueueFinishedState,
  ReviewQueueNarrowState,
  EvalMatrixEmptyState,
  EvalMatrixInvalidState,
  EvalMatrixMissingValuesState,
  EvalMatrixNarrowState,
  LeaderboardEmptyState,
  LeaderboardInvalidRanksState,
  LeaderboardMissingDataState,
  LeaderboardNarrowState,
};

describe("docs state demos", () => {
  it.each([
    ["PairwiseInvalidCriteriaState", /is used more than once/],
    ["PairwiseBlindState", /Response A/],
    ["RubricInvalidRubricState", /This rubric cannot be used\./],
    ["RubricProvisionalResultState", /provisional/],
    ["RubricReadOnlyResultState", /Aggregate \d+(\.\d+)?%/],
    ["ReviewQueueEmptyState", /No items to review\./],
    ["ReviewQueueInvalidState", /Two items share the id "item-1"\./],
    ["ReviewQueueFinishedState", /All items reviewed\./],
    ["EvalMatrixEmptyState", /No results to show yet\./],
    ["EvalMatrixInvalidState", /Two rows share the id "model-a"\./],
    ["LeaderboardEmptyState", /No models to show yet\./],
  ])("%s renders its state", (name, text) => {
    const State = stateComponents[name];
    render(<State />);
    expect(screen.getAllByText(text).length).toBeGreaterThan(0);
  });

  it("shows the empty-response placeholder inside the empty panel", () => {
    render(<PairwiseEmptyResponseState />);
    const panel = screen.getByRole("region", { name: /Response A/ });
    expect(within(panel).getByText("Empty response")).toBeInTheDocument();
    const other = screen.getByRole("region", { name: /Response B/ });
    expect(within(other).queryByText("Empty response")).toBeNull();
  });

  it("hides the model labels in the blind state", () => {
    render(<PairwiseBlindState />);
    expect(screen.queryByText(/Synthetic model/)).toBeNull();
  });

  it("keeps the read-only result complete, with no provisional note", () => {
    render(<RubricReadOnlyResultState />);
    expect(screen.queryByText(/provisional/)).toBeNull();
  });

  it("shows the error after a rejected Pairwise submit, and keeps the choice", async () => {
    const user = userEvent.setup();
    render(<PairwiseRejectedSubmitState />);

    await user.click(screen.getByRole("radio", { name: "Prefer A" }));
    await user.click(screen.getByRole("button", { name: "Submit evaluation" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not submit. Try again."
    );
    expect(screen.getByRole("radio", { name: "Prefer A" })).toBeChecked();
  });

  it("shows the error after a rejected Rubric submit, and keeps the answers", async () => {
    const user = userEvent.setup();
    render(<RubricRejectedSubmitState />);

    const scope = screen.getByRole("group", { name: /Greets the customer by name/ });
    await user.click(within(scope).getByRole("radio", { name: "Yes, greets by name" }));
    await user.click(screen.getByRole("button", { name: "Submit scores" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not submit. Try again."
    );
    await waitFor(() =>
      expect(within(scope).getByRole("radio", { name: "Yes, greets by name" })).toBeChecked()
    );
  });

  it("keeps the active item and the answer after a rejected Review Queue save", async () => {
    const user = userEvent.setup();
    render(<ReviewQueueRejectedSaveState />);

    expect(screen.getByRole("radio", { name: "Prefer A" })).toBeChecked();
    await user.click(screen.getByRole("button", { name: "Save and continue" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Item 1 was not saved. Your answers are kept, so you can try again."
    );
    expect(screen.getByRole("region", { name: /^Item 1 of \d+$/ })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Prefer A" })).toBeChecked();
  });

  it("does not report the empty or invalid queue as finished", () => {
    const { unmount } = render(<ReviewQueueEmptyState />);
    expect(screen.queryByText("All items reviewed.")).toBeNull();
    unmount();
    render(<ReviewQueueInvalidState />);
    expect(screen.queryByRole("region", { name: /^Item 1 of/ })).toBeNull();
  });

  it("shows the invalid Eval Matrix as an alert, with no table", () => {
    render(<EvalMatrixInvalidState />);
    expect(screen.getByRole("alert")).toHaveTextContent(
      'Two rows share the id "model-a".'
    );
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("shows missing Eval Matrix values as text, with the column summary", () => {
    render(<EvalMatrixMissingValuesState />);
    const table = screen.getByRole("table");
    expect(within(table).getAllByText("No result").length).toBeGreaterThanOrEqual(2);
    expect(
      screen.getByText("Latency: from 520 ms to 910 ms, 1 with no result")
    ).toBeInTheDocument();
    expect(
      screen.getByText("Refusal rate: from 3.0% to 8.0%, 1 with no result")
    ).toBeInTheDocument();
  });

  it("renders the Eval Matrix demo as a table and says its scores are invented", async () => {
    const user = userEvent.setup();
    render(<EvalMatrixDemo />);
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getByText(/not benchmark results/)).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Model B, Latency: 520 ms" })
    );
    expect(screen.getByTestId("matrix-selection")).toHaveTextContent(
      "Model B, Latency: 520 ms"
    );
  });

  it("shows the invalid-ranks Leaderboard as an alert, with no table", () => {
    render(<LeaderboardInvalidRanksState />);
    expect(screen.getByRole("alert")).toHaveTextContent(
      'The rank of "model-b" should be 1 or 2, using competition ranking (1, 2, 2, 4).'
    );
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("shows missing Leaderboard data as text, in the table and the sample note", () => {
    render(<LeaderboardMissingDataState />);
    const table = screen.getByRole("table");
    expect(within(table).getAllByText("No interval").length).toBeGreaterThan(0);
    expect(within(table).getAllByText("No result").length).toBeGreaterThan(0);
    expect(within(table).getByText("No count")).toBeInTheDocument();
    expect(
      screen.getByText("Sample counts differ, from 180 to 500 per model.")
    ).toBeInTheDocument();
    expect(screen.getByText("1 model has no sample count.")).toBeInTheDocument();
  });

  it("renders the Leaderboard demo as a table and says its data is invented", async () => {
    const user = userEvent.setup();
    render(<ModelLeaderboardDemo />);
    const table = screen.getByRole("table");
    expect(table).toBeInTheDocument();
    expect(screen.getByText(/not benchmark results/)).toBeInTheDocument();

    await user.click(within(table).getByRole("button", { name: /^Latency/ }));
    const rows = within(table).getAllByRole("row");
    expect(within(rows[1]).getByRole("rowheader")).toHaveTextContent("Model D");
  });

  it.each([
    ["PairwiseNarrowState"],
    ["RubricNarrowState"],
    ["ReviewQueueNarrowState"],
    ["EvalMatrixNarrowState"],
    ["LeaderboardNarrowState"],
  ])("%s sits in a 320px container", (name) => {
    const State = stateComponents[name];
    const { container } = render(<State />);
    const narrow = container.querySelector<HTMLElement>(
      '[data-testid="narrow-container"]'
    );
    expect(narrow).not.toBeNull();
    expect(narrow?.style.width).toBe("320px");
  });

  it.each(Object.keys(stateComponents))(
    "%s has no axe violations",
    async (name) => {
      const State = stateComponents[name];
      const { container } = render(<State />);
      expect(await axe(container)).toHaveNoViolations();
    }
  );
});

describe("component docs content", () => {
  it.each(componentSlugs)(
    "%s has a motion note and app responsibilities",
    (slug) => {
      const doc = componentDocs[slug as keyof typeof componentDocs];
      expect(doc.motion).toBeTruthy();
      expect(doc.appResponsibilities.length).toBeGreaterThanOrEqual(3);
    }
  );

  it("lists four states for Eval Matrix, with unique ids", () => {
    const states = componentDocs["eval-matrix"].states ?? [];
    expect(states).toHaveLength(4);
    expect(new Set(states.map((state) => state.id)).size).toBe(4);
  });

  it("lists four states for Model Leaderboard, with unique ids", () => {
    const states = componentDocs["model-leaderboard"].states ?? [];
    expect(states).toHaveLength(4);
    expect(new Set(states.map((state) => state.id)).size).toBe(4);
  });

  it("lists states for Pairwise Compare, Rubric Scorer and Review Queue, with unique ids", () => {
    for (const slug of [
      "pairwise-compare",
      "rubric-scorer",
      "review-queue",
    ] as const) {
      const states: readonly { id: string }[] =
        componentDocs[slug].states ?? [];
      expect(states).toHaveLength(5);
      expect(new Set(states.map((state) => state.id)).size).toBe(5);
    }
  });
});
