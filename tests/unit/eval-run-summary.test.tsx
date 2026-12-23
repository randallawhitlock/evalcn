import { render, screen, within } from "@testing-library/react";
import { axe } from "jest-axe";
import { describe, expect, it } from "vitest";

import {
  EvalRunSummary,
  type EvalRun,
  type EvalRunMetric,
  type EvalRunSummaryProps,
} from "../../registry/evalcn/ui/eval-run-summary";

const COUNTS = { passed: 80, failed: 10, errored: 10, skipped: 5 };
const share = (id: string, label: string, value: number | null, extra: Partial<EvalRunMetric> = {}): EvalRunMetric =>
  ({ id, label, kind: "share", value, direction: "higher-is-better", ...extra }) as EvalRunMetric;
const latency = (value: number | null, unit: string, extra: Partial<EvalRunMetric> = {}): EvalRunMetric =>
  ({
    id: "latency",
    label: "Latency",
    kind: "number",
    value,
    unit,
    direction: "lower-is-better",
    format: (n: number) => `${n} ${unit}`,
    ...extra,
  }) as EvalRunMetric;

const mk = (overrides: Partial<EvalRun> = {}): EvalRun => ({
  id: "run-42",
  label: "Run 42",
  counts: { ...COUNTS },
  metrics: [],
  ...overrides,
});
const base = (overrides: Partial<EvalRun> = {}): EvalRun => mk({ id: "run-41", label: "Run 41", ...overrides });

function renderSummary(props: Partial<EvalRunSummaryProps> & { run?: EvalRun } = {}) {
  return render(<EvalRunSummary label="Support triage run" run={mk()} erroredCases="count-as-failed" {...props} />);
}
const group = (name: string | RegExp) => screen.getByRole("group", { name });

const VERDICTS = /better|worse|higher|lower|unchanged/;

describe("EvalRunSummary", () => {
  it("states the pass-rate formula in words", () => {
    renderSummary({ run: mk({ counts: { passed: 8, failed: 1, errored: 1, skipped: 2 } }), erroredCases: "exclude" });
    expect(screen.getByText("Errored cases are left out. 2 skipped cases are not counted.")).toBeVisible();
  });

  it("states the other policy, and one skipped case in the singular", () => {
    renderSummary({ run: mk({ counts: { passed: 8, failed: 1, errored: 1, skipped: 1 } }) });
    expect(screen.getByText("Errored cases count as failed. 1 skipped case is not counted.")).toBeVisible();
  });

  it("says nothing about skipped cases when there are none", () => {
    renderSummary({ run: mk({ counts: { passed: 8, failed: 1, errored: 1, skipped: 0 } }) });
    expect(screen.getByText("Errored cases count as failed.")).toBeVisible();
  });

  it("shows a delta tile for the pass rate and for each metric", () => {
    renderSummary({
      run: mk({ metrics: [share("helpful", "Helpfulness", 0.7), latency(120, "ms")] }),
      baseline: base({ metrics: [share("helpful", "Helpfulness", 0.6), latency(150, "ms")] }),
    });
    const names = screen.getAllByRole("group").map((g) => g.getAttribute("aria-labelledby"));
    expect(names).toHaveLength(3);
    expect(group("Pass rate")).toBeVisible();
    expect(group("Helpfulness")).toHaveTextContent("+10.0 pts");
    expect(group("Latency")).toHaveTextContent("better");
    expect(screen.getAllByRole("region")).toHaveLength(1);
    expect(screen.getByRole("region", { name: "Support triage run" })).toBeVisible();
    expect(screen.getByText("Run 42 against Run 41")).toBeVisible();
  });

  it("shows the counts as text", () => {
    renderSummary({ run: mk({ counts: { passed: 2340, failed: 10, errored: 0, skipped: 0 } }) });
    const cases = screen.getByText("Cases").closest("div");
    expect(cases).toHaveTextContent("2,350");
    expect(screen.getByText("Passed").closest("div")).toHaveTextContent("2,340");
  });

  it("notes different case totals even when the pass rate is unchanged", () => {
    renderSummary({
      run: mk({ counts: { passed: 90, failed: 10, errored: 0, skipped: 0 } }),
      baseline: base({ counts: { passed: 180, failed: 20, errored: 0, skipped: 0 } }),
    });
    expect(screen.getByText("Run 42 has 100 cases and Run 41 has 200, so the figures cover different cases.")).toBeVisible();
    expect(group("Pass rate")).toHaveTextContent("no change");
    expect(group("Pass rate")).toHaveTextContent("unchanged");
  });

  it("says once that there's no baseline", () => {
    const { rerender } = renderSummary({
      run: mk({ metrics: [share("a", "Accuracy", 0.5)] }),
      baseline: null,
    });
    expect(screen.getAllByText("No baseline run to compare with.")).toHaveLength(1);
    expect(group("Accuracy")).toHaveTextContent("No baseline");
    expect(group("Pass rate")).toHaveTextContent("No baseline");
    const nullHtml = document.body.innerHTML;
    rerender(<EvalRunSummary label="Support triage run" run={mk({ metrics: [share("a", "Accuracy", 0.5)] })} erroredCases="count-as-failed" />);
    expect(document.body.innerHTML).toBe(nullHtml);
  });

  it("shows no case counts and no bar when counts is null", () => {
    const { container } = renderSummary({ run: mk({ counts: null }) });
    expect(screen.getByText("No case counts")).toBeVisible();
    expect(screen.queryByText("Cases")).toBeNull();
    expect(container.querySelector('[aria-hidden="true"]')).toBeNull();
    expect(group("Pass rate")).toHaveTextContent("No result");
  });

  it("shows no bar and says so when no cases ran", () => {
    const { container } = renderSummary({ run: mk({ counts: { passed: 0, failed: 0, errored: 0, skipped: 0 } }) });
    expect(screen.getByText("No cases ran")).toBeVisible();
    expect(container.querySelector('div[aria-hidden="true"]')).toBeNull();
  });

  it("draws a bar whose widths follow the counts", () => {
    const { container } = renderSummary({ run: mk({ counts: { passed: 1, failed: 1, errored: 0, skipped: 2 } }) });
    const widths = Array.from(container.querySelectorAll<HTMLElement>('div[aria-hidden="true"] > div')).map((d) => d.style.width);
    expect(widths).toEqual(["25%", "25%", "50%"]);
  });

  it("lists metrics only the baseline has", () => {
    renderSummary({
      run: mk(),
      baseline: base({ metrics: [share("old", "Refusals", 0.82, { format: (n: number) => n.toFixed(2) } as Partial<EvalRunMetric>)] }),
    });
    expect(screen.getByRole("heading", { name: "Only in baseline" })).toBeVisible();
    expect(screen.getByText("Refusals: 0.82")).toBeVisible();
  });

  it("shows a metric in different units without a delta or verdict", () => {
    renderSummary({
      run: mk({ metrics: [latency(120, "ms")] }),
      baseline: base({ metrics: [latency(0.1, "s")] }),
    });
    const tile = group("Latency");
    expect(tile).toHaveTextContent("120 ms");
    expect(tile).toHaveTextContent("Not compared: this run measures Latency in ms, the baseline in s.");
    expect(tile.textContent).not.toMatch(VERDICTS);
  });

  it("says a different method stops the comparison", () => {
    renderSummary({
      run: mk({ metrics: [share("h", "Helpfulness", 0.7, { methodId: "rubric:helpfulness@3" })] }),
      baseline: base({ metrics: [share("h", "Helpfulness", 0.6)] }),
    });
    const tile = group("Helpfulness");
    expect(tile).toHaveTextContent("70.0%");
    expect(tile).toHaveTextContent("Not compared: this run uses a different method.");
    expect(tile.textContent).not.toMatch(VERDICTS);
  });

  it("states the dataset match, and compares nothing across different datasets", () => {
    const metrics = [share("a", "Accuracy", 0.7), latency(120, "ms")];
    const baseMetrics = [share("a", "Accuracy", 0.6), latency(150, "ms")];
    const { rerender } = renderSummary({
      run: mk({ datasetId: "tickets-v2", metrics }),
      baseline: base({ datasetId: "tickets-v2", metrics: baseMetrics }),
    });
    expect(screen.getByText("Same dataset: tickets-v2.")).toBeVisible();
    expect(group("Accuracy")).toHaveTextContent("better");

    rerender(
      <EvalRunSummary
        label="Support triage run"
        erroredCases="count-as-failed"
        run={mk({ datasetId: "tickets-v2", metrics })}
        baseline={base({ datasetId: "tickets-v3", metrics: baseMetrics })}
      />,
    );
    expect(screen.getByText("Different datasets: this run used tickets-v2, the baseline tickets-v3.")).toBeVisible();
    for (const name of ["Pass rate", "Accuracy", "Latency"]) {
      const tile = group(name);
      expect(tile).toHaveTextContent("Not compared: the runs used different datasets.");
      expect(tile.textContent).not.toMatch(VERDICTS);
    }

    rerender(
      <EvalRunSummary
        label="Support triage run"
        erroredCases="count-as-failed"
        run={mk({ metrics })}
        baseline={base({ metrics: baseMetrics })}
      />,
    );
    expect(screen.getByText("Dataset match not confirmed.")).toBeVisible();
    expect(group("Accuracy")).toHaveTextContent("better");
  });

  it("keeps the differing-cases note when the datasets differ", () => {
    renderSummary({
      run: mk({ datasetId: "a" }),
      baseline: base({ datasetId: "b", counts: { ...COUNTS, passed: 100 } }),
    });
    expect(screen.getByText(/so the figures cover different cases/)).toBeVisible();
  });

  it("formats a share with its own format when it isn't compared", () => {
    const format = (n: number) => n.toFixed(2);
    renderSummary({
      run: mk({ datasetId: "a", metrics: [share("r", "Refusals", 0.82, { format } as Partial<EvalRunMetric>)] }),
      baseline: base({ datasetId: "b", metrics: [share("r", "Refusals", 0.8, { format } as Partial<EvalRunMetric>)] }),
    });
    const tile = group("Refusals");
    expect(tile).toHaveTextContent("0.82");
    expect(tile).not.toHaveTextContent("82.0%");
  });

  it("shows a not-compared metric with no value as text", () => {
    renderSummary({
      run: mk({ datasetId: "a", metrics: [latency(null, "ms")] }),
      baseline: base({ datasetId: "b" }),
    });
    expect(group("Latency")).toHaveTextContent("No result");
  });

  it("shows configuration errors in an alert and nothing else", () => {
    renderSummary({ run: mk({ counts: { passed: 3.5, failed: -1, errored: 0, skipped: 0 } }) });
    const alert = screen.getByRole("alert");
    expect(within(alert).getByText("The passed count in Run 42 has to be a whole number of 0 or more.")).toBeVisible();
    expect(within(alert).getByText("The failed count in Run 42 has to be a whole number of 0 or more.")).toBeVisible();
    expect(screen.queryByRole("region")).toBeNull();
    expect(screen.queryByRole("group")).toBeNull();
    expect(screen.queryByText("Cases")).toBeNull();
  });

  it("never renders NaN, Infinity or 0% for a run with nothing graded", () => {
    const { container } = renderSummary({
      run: mk({ counts: { passed: 0, failed: 0, errored: 7, skipped: 0 } }),
      baseline: base(),
      erroredCases: "exclude",
    });
    expect(group("Pass rate")).toHaveTextContent("No result");
    expect(container.textContent).not.toMatch(/NaN|Infinity|0\.0%|(^|\s)0%/);
  });

  it("shows a pattern swatch beside each count, hidden from assistive technology", () => {
    const { container } = renderSummary();
    const swatches = container.querySelectorAll("dt > span[aria-hidden='true']");
    expect(swatches).toHaveLength(4);
    expect(screen.getByText("Failed").closest("dt")).toHaveTextContent("Failed");
  });

  it("names metrics by label in the alert", () => {
    renderSummary({
      run: mk({ metrics: [latency(1, " ", { id: "lat", label: "Latency" })] }),
    });
    expect(screen.getByRole("alert")).toHaveTextContent("The unit of Latency in Run 42 can't be empty.");
  });

  it("shows a missing metrics list in the alert instead of throwing", () => {
    renderSummary({ run: { ...mk(), metrics: undefined as unknown as EvalRun["metrics"] } });
    expect(screen.getByRole("alert")).toHaveTextContent("The metrics in Run 42 have to be a list.");
  });

  it("shows a bad errored-case policy in the alert instead of picking one", () => {
    renderSummary({ erroredCases: "ignore" as unknown as "exclude" });
    expect(screen.getByRole("alert")).toHaveTextContent('Errored cases have to be set to "count-as-failed" or "exclude".');
    expect(screen.queryByRole("group")).toBeNull();
  });

  it("shows missing counts and a blank run label in the alert instead of throwing", () => {
    renderSummary({ run: { ...mk(), counts: undefined as unknown as EvalRun["counts"], label: " " } });
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("The run needs a label.");
    expect(alert).toHaveTextContent("The case counts in the run have to be an object or null.");
  });

  it("does not mutate its inputs", () => {
    const run = mk({ metrics: [share("a", "Accuracy", 0.5)] });
    const baseline = base({ metrics: [share("a", "Accuracy", 0.4)] });
    const before = JSON.stringify([run, baseline]);
    renderSummary({ run, baseline });
    expect(JSON.stringify([run, baseline])).toBe(before);
  });

  it("has no axe violations with and without a baseline, and with not-compared tiles", async () => {
    const metrics = [share("a", "Accuracy", 0.7), latency(120, "ms")];
    const first = renderSummary({ run: mk({ metrics }) });
    expect(await axe(first.container)).toHaveNoViolations();
    first.unmount();
    const second = renderSummary({
      run: mk({ metrics }),
      baseline: base({ metrics: [share("a", "Accuracy", 0.6), latency(1, "s")], counts: { ...COUNTS, passed: 70 } }),
    });
    expect(await axe(second.container)).toHaveNoViolations();
    second.unmount();
    const third = renderSummary({
      run: mk({ datasetId: "a", metrics }),
      baseline: base({ datasetId: "b", metrics }),
    });
    expect(await axe(third.container)).toHaveNoViolations();
  });
});
