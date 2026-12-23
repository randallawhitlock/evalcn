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
import { SpanAnnotatorDemo } from "../../components/demos/span-annotator-demo";
import {
  SpanAnnotatorEmptyState,
  SpanAnnotatorNarrowState,
  SpanAnnotatorOverlapState,
  SpanAnnotatorStaleState,
  SpanAnnotatorUnicodeState,
} from "../../components/demos/states/span-annotator-states";
import {
  describeSpanIssue,
  validateSpans,
} from "../../registry/evalcn/ui/span-annotator-state";
import { spanSources, staleSpanValue, spanTags } from "../../fixtures/spans";
import { RubricBuilderDemo } from "../../components/demos/rubric-builder-demo";
import {
  RubricBuilderCollapsedState,
  RubricBuilderConfirmState,
  RubricBuilderEmptyState,
  RubricBuilderExistingState,
  RubricBuilderInvalidState,
  RubricBuilderNarrowState,
  RubricBuilderPublishedChangesState,
  RubricBuilderRejectedSaveState,
  RubricBuilderRejectedTestState,
  RubricBuilderStaleTestState,
  RubricBuilderTestResultState,
} from "../../components/demos/states/rubric-builder-states";
import { EvalRunSummaryDemo } from "../../components/demos/eval-run-summary-demo";
import {
  EvalRunDifferentCasesState,
  EvalRunDifferentDatasetsState,
  EvalRunEmptyState,
  EvalRunErroredExcludedState,
  EvalRunMismatchState,
  EvalRunMissingMetricState,
  EvalRunNarrowState,
  EvalRunNoBaselineState,
  EvalRunNoCountsState,
  EvalRunUnitMismatchState,
} from "../../components/demos/states/eval-run-summary-states";
import { ScoreDeltaDemo } from "../../components/demos/score-delta-demo";
import {
  ScoreDeltaInvalidState,
  ScoreDeltaLowerIsBetterState,
  ScoreDeltaNarrowState,
  ScoreDeltaNeutralState,
  ScoreDeltaNoBaselineState,
  ScoreDeltaNoValueState,
  ScoreDeltaUnchangedState,
  ScoreDeltaZeroBaselineState,
} from "../../components/demos/states/score-delta-states";
import { ExpectedActualDemo } from "../../components/demos/expected-actual-demo";
import {
  ExpectedActualCappedState,
  ExpectedActualInvalidState,
  ExpectedActualMatchesState,
  ExpectedActualMixedState,
  ExpectedActualNarrowState,
  ExpectedActualNullState,
  ExpectedActualSubtreeState,
  ExpectedActualTooLargeState,
  ExpectedActualTypeMismatchState,
} from "../../components/demos/states/expected-actual-states";
import { ConfidenceRatingDemo } from "../../components/demos/confidence-rating-demo";
import {
  ConfidenceClearedRequiredReasonState,
  ConfidenceInvalidScaleState,
  ConfidenceNarrowState,
  ConfidenceOptionalClearedState,
  ConfidenceReasonRequiredState,
  ConfidenceThreeLevelState,
  ConfidenceUnratedState,
} from "../../components/demos/states/confidence-rating-states";
import { getConfidenceRatingCompletion } from "../../registry/evalcn/ui/confidence-rating-state";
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
  WorkbenchFinishedState,
  WorkbenchNarrowState,
  WorkbenchRejectedSaveState,
} from "../../components/demos/states/human-review-workbench-states";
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
  WorkbenchRejectedSaveState,
  WorkbenchFinishedState,
  WorkbenchNarrowState,
  EvalMatrixEmptyState,
  EvalMatrixInvalidState,
  EvalMatrixMissingValuesState,
  EvalMatrixNarrowState,
  LeaderboardEmptyState,
  LeaderboardInvalidRanksState,
  LeaderboardMissingDataState,
  LeaderboardNarrowState,
  SpanAnnotatorEmptyState,
  SpanAnnotatorStaleState,
  SpanAnnotatorOverlapState,
  SpanAnnotatorUnicodeState,
  SpanAnnotatorNarrowState,
  ScoreDeltaNoValueState,
  ScoreDeltaNoBaselineState,
  ScoreDeltaUnchangedState,
  ScoreDeltaLowerIsBetterState,
  ScoreDeltaNeutralState,
  ScoreDeltaZeroBaselineState,
  ScoreDeltaInvalidState,
  ScoreDeltaNarrowState,
  ExpectedActualMatchesState,
  ExpectedActualMixedState,
  ExpectedActualTypeMismatchState,
  ExpectedActualSubtreeState,
  ExpectedActualNullState,
  ExpectedActualInvalidState,
  ExpectedActualTooLargeState,
  ExpectedActualCappedState,
  ExpectedActualNarrowState,
  ConfidenceUnratedState,
  ConfidenceReasonRequiredState,
  ConfidenceOptionalClearedState,
  ConfidenceClearedRequiredReasonState,
  ConfidenceInvalidScaleState,
  ConfidenceThreeLevelState,
  ConfidenceNarrowState,
  RubricBuilderEmptyState,
  RubricBuilderExistingState,
  RubricBuilderCollapsedState,
  RubricBuilderInvalidState,
  RubricBuilderConfirmState,
  RubricBuilderPublishedChangesState,
  RubricBuilderTestResultState,
  RubricBuilderStaleTestState,
  RubricBuilderRejectedTestState,
  RubricBuilderRejectedSaveState,
  RubricBuilderNarrowState,
  EvalRunNoBaselineState,
  EvalRunDifferentCasesState,
  EvalRunErroredExcludedState,
  EvalRunNoCountsState,
  EvalRunMissingMetricState,
  EvalRunMismatchState,
  EvalRunUnitMismatchState,
  EvalRunDifferentDatasetsState,
  EvalRunEmptyState,
  EvalRunNarrowState,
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
    ["WorkbenchFinishedState", /All items reviewed\./],
    ["EvalMatrixEmptyState", /No results to show yet\./],
    ["EvalMatrixInvalidState", /Two rows share the id "model-a"\./],
    ["LeaderboardEmptyState", /No models to show yet\./],
    ["ScoreDeltaNoValueState", /No result/],
    ["ScoreDeltaNoBaselineState", /No baseline/],
    ["ScoreDeltaZeroBaselineState", /Relative change unavailable \(zero baseline\)/],
    ["ScoreDeltaInvalidState", /Can't show Accuracy:/],
    ["ExpectedActualMatchesState", /Every field matches\./],
    ["ExpectedActualTooLargeState", /Too large to compare here/],
    ["EvalRunNoBaselineState", /No baseline run to compare with\./],
    ["EvalRunNoCountsState", /No case counts/],
    ["EvalRunEmptyState", /No cases ran/],
    ["EvalRunMismatchState", /has a different kind in/],
    ["ConfidenceUnratedState", /Pick a level\./],
    ["ConfidenceReasonRequiredState", /Add a reason\./],
    ["ConfidenceInvalidScaleState", /A confidence scale needs at least 2 levels\./],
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
      "Item 2 was not saved. Your answers are kept, so you can try again."
    );
    expect(screen.getByRole("region", { name: /^Synthetic review queue, rejected save: Item 2 of \d+$/ })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Prefer A" })).toBeChecked();
  });

  it("keeps the active item and the answer after a rejected Workbench save", async () => {
    const user = userEvent.setup();
    render(<WorkbenchRejectedSaveState />);

    const accuracy = screen.getByRole("radiogroup", { name: /Accuracy/ });
    await user.click(within(accuracy).getByRole("radio", { name: /Prefer A/ }));
    const overall = screen.getByRole("radiogroup", { name: /Overall/ });
    await user.click(within(overall).getByRole("radio", { name: /Prefer B/ }));
    await user.click(screen.getByRole("button", { name: "Save and continue" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Item 2 was not saved. Your answers are kept, so you can try again."
    );
    expect(screen.getByRole("region", { name: /^Synthetic workbench, rejected save: Item 2 of \d+$/ })).toBeInTheDocument();
    expect(
      within(screen.getByRole("radiogroup", { name: /Overall/ })).getByRole("radio", {
        name: /Prefer B/,
      })
    ).toBeChecked();
  });

  it("does not report the empty or invalid queue as finished", () => {
    const { unmount } = render(<ReviewQueueEmptyState />);
    expect(screen.queryByText("All items reviewed.")).toBeNull();
    unmount();
    render(<ReviewQueueInvalidState />);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: /^Synthetic review queue, invalid ids: Item/ })).toBeNull();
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
    ["WorkbenchNarrowState"],
    ["EvalMatrixNarrowState"],
    ["LeaderboardNarrowState"],
    ["SpanAnnotatorNarrowState"],
    ["ScoreDeltaNarrowState"],
    ["ExpectedActualNarrowState"],
    ["ConfidenceNarrowState"],
    ["RubricBuilderNarrowState"],
    ["EvalRunNarrowState"],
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

  it("shows the empty-response line in the empty Span Annotator state", () => {
    render(<SpanAnnotatorEmptyState />);
    expect(screen.getByText("Empty response")).toBeInTheDocument();
  });

  it("shows the stale-revision line in an alert in the stale Span Annotator state", () => {
    render(<SpanAnnotatorStaleState />);
    const issue = validateSpans(spanSources[0], spanTags, staleSpanValue)[0];
    expect(issue.code).toBe("stale-revision");
    expect(screen.getByRole("alert")).toHaveTextContent(describeSpanIssue(issue));
    expect(screen.getByRole("alert")).toHaveTextContent(
      'Span "span-stale" was made on revision "r0", but the text is now revision "r1".'
    );
  });

  it("shows the overlap line in an alert in the overlap Span Annotator state", () => {
    render(<SpanAnnotatorOverlapState />);
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(/overlaps span/);
    expect(alert).toHaveTextContent(/Overlapping spans aren't supported yet\./);
  });

  it("wraps an emoji in a highlight whose text equals its quote", () => {
    const { container } = render(<SpanAnnotatorUnicodeState />);
    const marks = container.querySelectorAll("mark");
    expect(marks.length).toBeGreaterThan(0);
    const family = "\u{1F468}\u200D\u{1F469}\u200D\u{1F467}";
    const texts = [...marks].map((mark) => {
      const copy = mark.cloneNode(true) as HTMLElement;
      copy.querySelectorAll("[data-span-decoration]").forEach((node) => node.remove());
      return copy.textContent;
    });
    expect(texts).toContain(family);
  });

  it("renders the Span Annotator demo, says its data is invented and shows the submitted decision", async () => {
    const user = userEvent.setup();
    render(<SpanAnnotatorDemo />);
    expect(screen.getByText(/Synthetic data\./)).toBeInTheDocument();
    expect(screen.getByText(/not model output/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Submit annotations" }));
    const decision = await screen.findByTestId("span-decision");
    expect(decision).toHaveTextContent('"sourceId": "response-plain"');
    expect(decision).toHaveTextContent('"revision": "r1"');
    expect(decision).toHaveTextContent('"quote": "made of solid gold"');
  });

  it("lists five states for Span Annotator, with unique ids", () => {
    const states = componentDocs["span-annotator"].states ?? [];
    expect(states).toHaveLength(5);
    expect(new Set(states.map((state) => state.id)).size).toBe(5);
  });

  it("says the Score Delta demo's numbers are invented, with three tiles and a sentence", () => {
    render(<ScoreDeltaDemo />);
    expect(screen.getByText(/not benchmark results/)).toBeInTheDocument();
    expect(screen.getAllByRole("group")).toHaveLength(3);
    expect(screen.getByText(/from last run/)).toBeInTheDocument();
  });

  it("shows each Score Delta state's promised verdict", () => {
    const unchanged = render(<ScoreDeltaUnchangedState />);
    expect(screen.getByText(/no change/)).toBeInTheDocument();
    expect(screen.getByText(/unchanged/)).toBeInTheDocument();
    unchanged.unmount();

    const better = render(<ScoreDeltaLowerIsBetterState />);
    expect(screen.getByText(/−80 ms.*better/)).toBeInTheDocument();
    expect(screen.getByText(/−80 ms.*better/)).toHaveTextContent("▼");
    better.unmount();

    const neutral = render(<ScoreDeltaNeutralState />);
    const line = screen.getByText(/lower/);
    expect(line.className).not.toMatch(/evalcn-delta/);
    neutral.unmount();
  });

  it("lists eight states for Score Delta, with unique ids", () => {
    const states = componentDocs["score-delta"].states ?? [];
    expect(states).toHaveLength(8);
    expect(new Set(states.map((state) => state.id)).size).toBe(8);
  });

  it("says the Eval Run Summary demo's numbers are invented, and switches the formula with its radio pair", async () => {
    const user = userEvent.setup();
    render(<EvalRunSummaryDemo />);
    expect(screen.getByText(/not benchmark results/)).toBeInTheDocument();
    expect(screen.getAllByRole("radio")).toHaveLength(2);
    expect(screen.getByText(/Errored cases count as failed\./)).toBeInTheDocument();
    const passRate = screen.getByRole("group", { name: "Pass rate" });
    expect(passRate).toHaveTextContent("83.6%");
    await user.click(screen.getByRole("radio", { name: /left out/ }));
    expect(screen.getByText(/Errored cases are left out\./)).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Pass rate" })).toHaveTextContent("87.1%");
  });

  it("keeps each Eval Run Summary state's promise", () => {
    const different = render(<EvalRunDifferentCasesState />);
    expect(screen.getByText(/so the figures cover different cases\./)).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Pass rate" })).toHaveTextContent("unchanged");
    different.unmount();

    const excluded = render(<EvalRunErroredExcludedState />);
    expect(screen.getByText(/Errored cases are left out\./)).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Pass rate" })).toHaveTextContent("87.1%");
    excluded.unmount();

    const noCounts = render(<EvalRunNoCountsState />);
    expect(screen.getByRole("group", { name: "Pass rate" })).toHaveTextContent("No result");
    expect(noCounts.container.querySelector('div[aria-hidden="true"]')).toBeNull();
    expect(screen.queryByText("Cases")).toBeNull();
    noCounts.unmount();

    const mismatch = render(<EvalRunMismatchState />);
    expect(screen.getByRole("alert")).toHaveTextContent("Accuracy has a different kind in");
    expect(screen.queryByRole("group")).toBeNull();
    expect(screen.queryByRole("heading")).toBeNull();
    expect(screen.queryByText("Cases")).toBeNull();
    mismatch.unmount();

    const missing = render(<EvalRunMissingMetricState />);
    expect(screen.getByRole("group", { name: "Cost per 1,000 cases" })).toHaveTextContent("No baseline");
    expect(screen.getByRole("heading", { name: "Only in baseline" })).toBeInTheDocument();
    expect(screen.getByText("Toxicity flags: 2.0%")).toBeInTheDocument();
    missing.unmount();

    const units = render(<EvalRunUnitMismatchState />);
    expect(
      screen.getByText("Not compared: this run measures Latency in ms, the baseline in s."),
    ).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Latency" }).textContent).not.toMatch(/better|worse|higher|lower|unchanged/);
    units.unmount();

    render(<EvalRunDifferentDatasetsState />);
    expect(screen.getByText(/^Different datasets: /)).toBeInTheDocument();
    for (const tile of screen.getAllByRole("group")) {
      expect(tile.textContent).not.toMatch(/better|worse|higher|lower|unchanged/);
    }
  });

  it("lists ten states for Eval Run Summary, with unique ids", () => {
    const states = componentDocs["eval-run-summary"].states ?? [];
    expect(states).toHaveLength(10);
    expect(new Set(states.map((state) => state.id)).size).toBe(10);
  });

  it("says the Expected / Actual demo's values are invented, and starts on the invoice", () => {
    render(<ExpectedActualDemo />);
    expect(screen.getByText(/not real model output or benchmark results/)).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Synthetic invoice" })).toBeChecked();
    expect(screen.getAllByRole("radio")).toHaveLength(4);
    expect(screen.getByRole("group", { name: "Example" })).toBeInTheDocument();
  });

  it("switches the Expected / Actual demo's case with the radio buttons", async () => {
    const user = userEvent.setup();
    render(<ExpectedActualDemo />);
    await user.click(screen.getByRole("radio", { name: "Synthetic label" }));
    expect(screen.getByText("Every field matches.")).toBeInTheDocument();
  });

  it("shows the Expected / Actual mixed state's summary line", () => {
    render(<ExpectedActualMixedState />);
    expect(screen.getByText(/3 differences: 1 different, 1 missing, 1 not expected\./)).toBeInTheDocument();
  });

  it("shows 1 and \"1\" as a different pair in the type mismatch state", () => {
    render(<ExpectedActualTypeMismatchState />);
    const row = screen.getByRole("row", { name: /arguments\.quantity/ });
    expect(within(row).getByText("1")).toBeInTheDocument();
    expect(within(row).getByText('"1"')).toBeInTheDocument();
    expect(within(row).getByText("Different")).toBeInTheDocument();
  });

  it("gives a changed subtree one row in the subtree state", () => {
    render(<ExpectedActualSubtreeState />);
    expect(screen.getAllByRole("row")).toHaveLength(2);
    expect(screen.getByRole("row", { name: /customer/ })).toHaveTextContent("Different");
  });

  it("separates null from an absent key in the null state", () => {
    render(<ExpectedActualNullState />);
    const cells = (name: RegExp) =>
      within(screen.getByRole("row", { name }))
        .getAllByRole("cell")
        .map((cell) => cell.textContent?.replace(/\s+/g, " ").trim());
    // The result cell leads with an aria-hidden glyph, so match its word at the end.
    const [nicknameExpected, nicknameActual, nicknameResult] = cells(/nickname/);
    expect([nicknameExpected, nicknameActual]).toEqual(["null", "Not present"]);
    expect(nicknameResult).toMatch(/Missing$/);
    const [suffixExpected, suffixActual, suffixResult] = cells(/suffix/);
    expect([suffixExpected, suffixActual]).toEqual(["Not present", "null"]);
    expect(suffixResult).toMatch(/Not expected$/);
  });

  it("explains a cycle, NaN and a getter in the invalid state", () => {
    render(<ExpectedActualInvalidState />);
    const alerts = screen.getAllByRole("alert");
    expect(alerts).toHaveLength(3);
    expect(alerts[0]).toHaveTextContent(/refers back to itself/);
    expect(alerts[1]).toHaveTextContent(/a number that isn't finite/);
    expect(alerts[2]).toHaveTextContent(/getter or setter, so it wasn't read/);
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("says rows and characters were left out in the capped state", () => {
    render(<ExpectedActualCappedState />);
    expect(screen.getByText(/Showing the first 3 of/)).toBeInTheDocument();
    expect(screen.getAllByText(/more characters not shown/).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("row")).toHaveLength(4);
  });

  it("lists nine states for Expected / Actual, with unique ids", () => {
    const states = componentDocs["expected-actual"].states ?? [];
    expect(states).toHaveLength(9);
    expect(new Set(states.map((state) => state.id)).size).toBe(9);
  });

  it("says the Confidence Rating demo's items are invented, and shows the rubric and the rating together", () => {
    render(<ConfidenceRatingDemo />);
    expect(screen.getByText(/Synthetic data\./)).toBeInTheDocument();
    expect(screen.getByRole("radiogroup", { name: /Confidence in this review/ })).toBeInTheDocument();
    expect(screen.getByText("Accuracy")).toBeInTheDocument();
  });

  it("shows each Confidence Rating state's promise", async () => {
    const user = userEvent.setup();

    const unrated = render(<ConfidenceUnratedState />);
    expect(screen.getAllByRole("radio").every((radio) => !(radio as HTMLInputElement).checked)).toBe(true);
    expect(screen.getByRole("radiogroup", { name: /Confidence, nothing picked yet/ })).toHaveAttribute(
      "aria-invalid",
      "true"
    );
    unrated.unmount();

    const needed = render(<ConfidenceReasonRequiredState />);
    expect(screen.getByLabelText("Why? (required)")).toHaveAttribute("aria-invalid", "true");
    await user.type(screen.getByLabelText("Why? (required)"), "Two checks.");
    expect(screen.queryByText("Add a reason.")).not.toBeInTheDocument();
    needed.unmount();

    const optional = render(<ConfidenceOptionalClearedState />);
    expect(screen.getAllByRole("radio").every((radio) => !(radio as HTMLInputElement).checked)).toBe(true);
    expect(screen.queryByRole("button", { name: /^Clear/ })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Why?")).toHaveValue("Checked the main points.");
    expect(screen.getByRole("radiogroup", { name: "Confidence, optional" })).toBeInTheDocument();
    await user.click(screen.getAllByRole("radio")[1]);
    await user.click(screen.getByRole("button", { name: /^Clear/ }));
    expect(screen.getByLabelText("Why?")).toHaveValue("Checked the main points.");
    optional.unmount();

    const cleared = render(<ConfidenceClearedRequiredReasonState />);
    expect(screen.getByLabelText("Why?")).toBeInTheDocument();
    expect(screen.queryByText(/Why\? \(required\)/)).not.toBeInTheDocument();
    expect(screen.queryByText("Add a reason.")).not.toBeInTheDocument();
    expect(
      getConfidenceRatingCompletion({
        value: { level: null, reason: "" },
        required: false,
        reason: "required",
      })
    ).toEqual({ status: "complete" });
    cleared.unmount();

    const invalid = render(<ConfidenceInvalidScaleState />);
    expect(screen.getByRole("alert")).toHaveTextContent("at least 2 levels");
    expect(screen.queryAllByRole("radio")).toHaveLength(0);
    invalid.unmount();

    const three = render(<ConfidenceThreeLevelState />);
    expect(screen.getAllByRole("radio")).toHaveLength(3);
    expect(screen.getByRole("radio", { name: /Medium/ })).toBeChecked();
    three.unmount();
  });

  it("says the Rubric Builder demo's rubric is invented, shows the saved rubric in use, and reports a save", async () => {
    const user = userEvent.setup();
    render(<RubricBuilderDemo />);
    expect(screen.getByText(/not benchmark results/)).toBeInTheDocument();
    expect(screen.getByRole("form", { name: "Rubric Builder demo" })).toBeInTheDocument();
    // Before any save, the scorer shows the rubric the builder started from.
    const inUse = screen.getByRole("group", { name: "Support reply quality (synthetic), in use" });
    expect(within(inUse).getByText("Accuracy")).toBeInTheDocument();
    expect(screen.getByText(/^Nothing saved yet/)).toBeInTheDocument();

    await user.clear(screen.getByRole("textbox", { name: "Highest, criterion 1" }));
    await user.type(screen.getByRole("textbox", { name: "Highest, criterion 1" }), "10");
    await user.click(screen.getByRole("button", { name: "Save rubric" }));
    await waitFor(() =>
      expect(screen.getByText(/^Saved once\./)).toHaveTextContent("Your onSubmit handler received this rubric.")
    );
    // The page has one "Changes from the published rubric" region, in its own state.
    expect(screen.queryByRole("region", { name: "Changes from the published rubric" })).toBeNull();
  });

  it("keeps each Rubric Builder state's promise", async () => {
    const empty = render(<RubricBuilderEmptyState />);
    expect(screen.getByRole("form", { name: "Rubric builder, empty" })).toBeInTheDocument();
    expect(screen.queryByText(/problems? to fix before saving/)).toBeNull();
    empty.unmount();

    const existing = render(<RubricBuilderExistingState />);
    expect(screen.getAllByText("Saved scores use this id, so it can't change.")).toHaveLength(3);
    expect(screen.getByRole("textbox", { name: "Id, criterion 1" })).toHaveAttribute("readonly");
    expect(screen.getAllByText("Saved scores use this value, so it can't change.")).toHaveLength(3);
    existing.unmount();

    const collapsed = render(<RubricBuilderCollapsedState />);
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Criterion 1: Accuracy" })).toHaveAttribute("aria-expanded", "false")
    );
    expect(screen.queryByRole("textbox", { name: "Label, criterion 1" })).toBeNull();
    expect(document.activeElement).toBe(document.body);
    collapsed.unmount();

    const invalid = render(<RubricBuilderInvalidState />);
    expect(screen.queryByRole("form")).toBeNull();
    expect(screen.getByRole("group", { name: /^\d+ problems? to fix before saving$/ })).toBeInTheDocument();
    for (const name of ["Weight, criterion 1", "Highest, criterion 1", "Label, criterion 2", "Score for yes, criterion 2", "Score, option 2 of criterion 3"]) {
      expect(screen.getByRole("textbox", { name }), name).toHaveAttribute("aria-invalid", "true");
    }
    invalid.unmount();

    // The confirmation is already open, and the page was left as it was found.
    const confirm = render(<RubricBuilderConfirmState />);
    const question = await screen.findByRole("alertdialog", { name: "Remove Accuracy?" });
    expect(question).toHaveTextContent("Saved scores reference this criterion.");
    expect(document.activeElement).toBe(document.body);
    confirm.unmount();

    const changes = render(<RubricBuilderPublishedChangesState />);
    const section = screen.getByRole("region", { name: "Changes from the published rubric" });
    expect(within(section).getByRole("status")).toHaveTextContent(
      "1 change affects scores saved against the published rubric:"
    );
    expect(section).toHaveTextContent("Accuracy's range changed from 1-5 to 1-10.");
    expect(section).toHaveTextContent("1 other change doesn't affect saved scores.");
    changes.unmount();

    const result = render(<RubricBuilderTestResultState />);
    expect(await screen.findByText("Tested on: Refund reply")).toBeInTheDocument();
    expect(screen.getByText("Tested content")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Support reply rubric, tested" })).toBeInTheDocument();
    expect(screen.queryByText(/This result is for/)).toBeNull();
    result.unmount();

    const stale = render(<RubricBuilderStaleTestState />);
    expect(await screen.findByText("This result is for an earlier version of the rubric.")).toBeInTheDocument();
    expect(await screen.findByText("This result is for an earlier version of this sample.")).toBeInTheDocument();
    expect(
      await screen.findByText("This result is for Refund reply, not the sample now selected.")
    ).toBeInTheDocument();
    expect(screen.getByText("Tested on: Refund reply")).toBeInTheDocument();
    stale.unmount();

    const rejectedTest = render(<RubricBuilderRejectedTestState />);
    expect(await screen.findByText("The test failed: The synthetic judge is offline.")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Label, criterion 1" })).toHaveValue("Accuracy");
    rejectedTest.unmount();

    render(<RubricBuilderRejectedSaveState />);
    expect(await screen.findByText("Couldn't save the rubric. Your changes are still here.")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Label, criterion 1" })).toHaveValue("Accuracy");
    expect(document.activeElement).toBe(document.body);
  });

  it("lists eleven states for Rubric Builder, with unique ids", () => {
    const states = componentDocs["rubric-builder"].states ?? [];
    expect(states).toHaveLength(11);
    expect(new Set(states.map((state) => state.id)).size).toBe(11);
  });

  it("lists seven states for Confidence Rating, with unique ids", () => {
    const states = componentDocs["confidence-rating"].states ?? [];
    expect(states).toHaveLength(7);
    expect(new Set(states.map((state) => state.id)).size).toBe(7);
  });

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

  it("lists three states for the Workbench, with unique ids", () => {
    const states = componentDocs["human-review-workbench"].states ?? [];
    expect(states).toHaveLength(3);
    expect(new Set(states.map((state) => state.id)).size).toBe(3);
  });
});
