import { render, screen, within } from "@testing-library/react";
import { axe } from "jest-axe";
import { describe, expect, it } from "vitest";

import { ScoreDelta } from "../../registry/evalcn/ui/score-delta";

const MINUS = "−";

describe("ScoreDelta", () => {
  it("reads as one sentence inline, with the verdict visible", () => {
    render(<ScoreDelta label="Accuracy" kind="share" value={0.82} baseline={0.788} direction="higher-is-better" />);
    expect(screen.getByText(/Accuracy 82\.0%, \+3\.2 pts from baseline 78\.8%, better/)).toBeVisible();
  });

  it("uses a minus sign and the lower-is-better verdict", () => {
    render(<ScoreDelta label="Latency" kind="share" value={0.1} baseline={0.2} direction="lower-is-better" />);
    expect(screen.getByText(new RegExp(`${MINUS}10\\.0 pts from baseline 20\\.0%, better`))).toBeVisible();
  });

  it("never shows +0.0 pts", () => {
    const { container, rerender } = render(
      <ScoreDelta label="A" kind="share" value={0.3} baseline={0.1 + 0.2} direction="higher-is-better" />,
    );
    expect(container.textContent).toContain(`${MINUS}<0.1 pts`);
    expect(container.textContent).not.toContain("0.0 pts");
    expect(container.textContent).toContain("worse");
    rerender(<ScoreDelta label="A" kind="share" value={0.3 + 1e-12} baseline={0.3} direction="higher-is-better" />);
    expect(container.textContent).toContain("+<0.1 pts");
    rerender(
      <ScoreDelta label="A" kind="share" precision={2} value={0.3 + 1e-12} baseline={0.3} direction="neutral" />,
    );
    expect(container.textContent).toContain("+<0.01 pts");
  });

  it("shows no value and no baseline as text, never 0 or NaN", () => {
    const { container, rerender } = render(
      <ScoreDelta label="Accuracy" kind="share" value={0.82} baseline={null} direction="higher-is-better" />,
    );
    expect(container).toHaveTextContent("Accuracy 82.0%, No baseline");
    rerender(<ScoreDelta label="Accuracy" kind="share" value={null} baseline={0.8} direction="higher-is-better" />);
    expect(container).toHaveTextContent("Accuracy: No result");
    expect(container.textContent).not.toMatch(/NaN|Infinity/);
    expect(container.textContent).not.toContain("0.0%");
  });

  it("shows a relative change only for numbers with showRelative", () => {
    const { container, rerender } = render(
      <ScoreDelta label="R" kind="number" format={String} value={120} baseline={100} direction="neutral" showRelative />,
    );
    expect(container.textContent).toContain(" (+20.0%)");
    rerender(<ScoreDelta label="R" kind="number" format={String} value={120} baseline={100} direction="neutral" />);
    expect(container.textContent).not.toContain("%");
    rerender(
      <ScoreDelta label="R" kind="number" format={String} value={80} baseline={100} direction="neutral" showRelative />,
    );
    expect(container.textContent).toContain(` (${MINUS}20.0%)`);
  });

  it("separates the thousands of a large relative change", () => {
    const { container, rerender } = render(
      <ScoreDelta label="R" kind="number" format={String} value={12346} baseline={1} direction="neutral" showRelative />,
    );
    expect(container).toHaveTextContent("(+1,234,500.0%)");
    rerender(
      <ScoreDelta label="R" kind="number" format={String} value={-20} baseline={1} direction="neutral" showRelative />,
    );
    expect(container).toHaveTextContent(`(${MINUS}2,100.0%)`);
  });

  it("shows whole percents and points with a precision of 0", () => {
    const { container, rerender } = render(
      <ScoreDelta label="Accuracy" kind="share" precision={0} value={0.82} baseline={0.78} direction="higher-is-better" />,
    );
    expect(container).toHaveTextContent("Accuracy 82%, +4 pts from baseline 78%, ▲ better");
    rerender(
      <ScoreDelta label="Accuracy" kind="share" precision={0} value={0.784} baseline={0.78} direction="higher-is-better" />,
    );
    expect(container).toHaveTextContent("Accuracy 78%, +<1 pts from baseline 78%, ▲ better");
  });

  it("rejects text passed as a value, even when it reads as a number", () => {
    const { container } = render(
      <ScoreDelta
        label="Accuracy"
        kind="share"
        value={"0.82" as unknown as number}
        baseline={0.78}
        direction="higher-is-better"
      />,
    );
    expect(container).toHaveTextContent("Can't show Accuracy: The value for Accuracy isn't a finite number.");
  });

  it("says why a relative change is unavailable, and never shows Infinity", () => {
    const { container, rerender } = render(
      <ScoreDelta label="Requests" kind="number" format={String} value={5} baseline={0} direction="neutral" showRelative />,
    );
    expect(container).toHaveTextContent(
      "Requests 5, +5 from baseline 0, ▲ higher. Relative change unavailable (zero baseline)",
    );
    for (const [value, baseline] of [
      [1, Number.MIN_VALUE],
      [Number.MAX_VALUE / 10, 1],
      [1e20, 1],
    ]) {
      rerender(
        <ScoreDelta label="R" kind="number" format={String} value={value} baseline={baseline} direction="neutral" showRelative />,
      );
      expect(container).toHaveTextContent("Relative change unavailable (too large to show)");
      expect(container.textContent).not.toMatch(/Infinity|NaN/);
    }
  });

  it("rejects a change too large to show", () => {
    const props = {
      label: "Requests",
      kind: "number",
      format: String,
      value: Number.MAX_VALUE,
      baseline: -Number.MAX_VALUE,
      direction: "neutral",
    } as const;
    const sentence = "Can't show Requests: The change between the value and the baseline is too large to show.";
    const { container, unmount } = render(<ScoreDelta {...props} />);
    expect(container).toHaveTextContent(sentence);
    expect(screen.queryByRole("alert")).toBeNull();
    unmount();
    render(<ScoreDelta {...props} layout="tile" />);
    expect(screen.getByRole("alert")).toHaveTextContent(sentence);
  });

  it("says no change and unchanged within tolerance", () => {
    const { container } = render(
      <ScoreDelta label="A" kind="share" value={0.81} baseline={0.8} tolerance={0.02} direction="higher-is-better" />,
    );
    expect(container).toHaveTextContent("A 81.0%, no change from baseline 80.0%, = unchanged");
  });

  it("hides the glyph from assistive tech", () => {
    const { container } = render(
      <ScoreDelta label="A" kind="share" value={0.9} baseline={0.8} direction="higher-is-better" />,
    );
    const glyph = container.querySelector('[aria-hidden="true"]');
    expect(glyph).toHaveTextContent("▲");
  });

  it("uses a different glyph per direction", () => {
    const { container, rerender } = render(
      <ScoreDelta label="A" kind="share" value={0.7} baseline={0.8} direction="higher-is-better" />,
    );
    expect(container.querySelector('[aria-hidden="true"]')).toHaveTextContent("▼");
    rerender(<ScoreDelta label="A" kind="share" value={0.8} baseline={0.8} direction="higher-is-better" />);
    expect(container.querySelector('[aria-hidden="true"]')).toHaveTextContent("=");
  });

  const glyphOf = (c: HTMLElement) => c.querySelector('[aria-hidden="true"]');

  it("follows the sign of the change, not the verdict, on a lower-is-better metric", () => {
    const { container, rerender } = render(
      <ScoreDelta label="A" kind="share" value={0.1} baseline={0.2} direction="lower-is-better" />,
    );
    expect(glyphOf(container)).toHaveTextContent("▼");
    expect(container).toHaveTextContent("better");
    rerender(<ScoreDelta label="A" kind="share" value={0.3} baseline={0.2} direction="lower-is-better" />);
    expect(glyphOf(container)).toHaveTextContent("▲");
    expect(container).toHaveTextContent("worse");
  });

  it("shows ▲ with higher for a neutral rise", () => {
    const { container } = render(<ScoreDelta label="A" kind="share" value={0.3} baseline={0.2} direction="neutral" />);
    expect(glyphOf(container)).toHaveTextContent("▲");
    expect(container).toHaveTextContent("higher");
  });

  it("shows = for a nonzero change within tolerance", () => {
    const { container } = render(
      <ScoreDelta label="A" kind="share" value={0.801} baseline={0.8} tolerance={0.005} direction="lower-is-better" />,
    );
    expect(glyphOf(container)).toHaveTextContent("=");
    expect(container).toHaveTextContent("unchanged");
  });

  it("shows the same glyph in a tile", () => {
    const { container } = render(
      <ScoreDelta layout="tile" label="Latency" kind="number" value={640} baseline={720} direction="lower-is-better" format={(v) => `${v} ms`} />,
    );
    expect(glyphOf(container)).toHaveTextContent("▼");
    expect(container).toHaveTextContent("better");
  });

  it("shows an unknown direction as invalid text instead of inverting the verdict", () => {
    const { container } = render(
      <ScoreDelta label="A" kind="share" value={0.3} baseline={0.2} direction={"higher_is_better" as unknown as "neutral"} />,
    );
    expect(container).toHaveTextContent("The direction for A has to be");
    expect(container).not.toHaveTextContent("worse");
  });

  it("renders the tile as a labelled group with the baseline line", () => {
    render(
      <ScoreDelta layout="tile" label="Accuracy" kind="share" value={0.82} baseline={0.788} direction="higher-is-better" />,
    );
    const group = screen.getByRole("group", { name: "Accuracy" });
    expect(within(group).getByText("Baseline 78.8%")).toBeVisible();
    expect(within(group).getByText("82.0%")).toBeVisible();
    expect(group).toHaveTextContent("better");
    expect(screen.queryByRole("region")).toBeNull();
    expect(screen.getByRole("heading", { level: 3, name: "Accuracy" })).toBeVisible();
  });

  it("pins the below-precision relative change text in both directions", () => {
    const { container, rerender } = render(
      <ScoreDelta label="R" kind="number" format={String} value={100.04} baseline={100} direction="neutral" showRelative />,
    );
    expect(container.textContent).toContain(" (+<0.1%)");
    rerender(
      <ScoreDelta label="R" kind="number" format={String} value={99.96} baseline={100} direction="neutral" showRelative />,
    );
    expect(container.textContent).toContain(` (${MINUS}<0.1%)`);
    expect(container.textContent).not.toContain("0.0%");
  });

  it("tints better and worse on the change line, and nothing else", () => {
    const { container, rerender } = render(
      <ScoreDelta layout="tile" label="A" kind="share" value={0.9} baseline={0.8} direction="higher-is-better" />,
    );
    expect(container.innerHTML).toContain("--evalcn-delta-better");
    rerender(<ScoreDelta layout="tile" label="A" kind="share" value={0.7} baseline={0.8} direction="higher-is-better" />);
    expect(container.innerHTML).toContain("--evalcn-delta-worse");
    rerender(<ScoreDelta layout="tile" label="A" kind="share" value={0.9} baseline={0.8} direction="neutral" />);
    expect(container.innerHTML).not.toContain("--evalcn-delta");
  });

  it("shows missing data in a tile as text", () => {
    const { rerender } = render(
      <ScoreDelta layout="tile" label="A" kind="share" value={0.9} baseline={null} direction="neutral" />,
    );
    expect(screen.getByRole("group", { name: "A" })).toHaveTextContent("No baseline");
    rerender(<ScoreDelta layout="tile" label="A" kind="share" value={null} baseline={0.8} direction="neutral" />);
    expect(screen.getByRole("group", { name: "A" })).toHaveTextContent("No result");
  });

  it("puts an unavailable relative change on its own line in a tile", () => {
    render(
      <ScoreDelta layout="tile" label="Requests" kind="number" format={String} value={5} baseline={0} direction="neutral" showRelative />,
    );
    expect(screen.getByText("Relative change unavailable (zero baseline)")).toBeVisible();
  });

  it("honors format, formatChange and baselineLabel", () => {
    const { container } = render(
      <ScoreDelta
        label="Cost"
        kind="number"
        value={12}
        baseline={10}
        direction="lower-is-better"
        format={(v) => `$${v}`}
        formatChange={(d) => `up ${d} dollars`}
        baselineLabel="last week"
      />,
    );
    expect(container).toHaveTextContent("Cost $12, up 2 dollars from last week $10, ▲ worse");
  });

  it("shows invalid input as text inline and as an alert in a tile", () => {
    const { container, unmount } = render(
      <ScoreDelta label="A" kind="share" value={2} baseline={Number.NaN} direction="neutral" />,
    );
    expect(container).toHaveTextContent("Can't show A: The value for A is a share, so it has to be between 0 and 1.");
    unmount();
    render(<ScoreDelta layout="tile" label="A" kind="share" value={2} baseline={Number.NaN} direction="neutral" />);
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("between 0 and 1");
    expect(alert).toHaveTextContent("The baseline for A isn't a finite number.");
  });

  it("rejects an untyped undefined baseline in a tile, with no NaN", () => {
    render(
      <ScoreDelta
        layout="tile"
        label="Accuracy"
        kind="share"
        value={null}
        // @ts-expect-error an untyped caller
        baseline={undefined}
        direction="neutral"
      />,
    );
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("The baseline for Accuracy isn't a finite number.");
    expect(alert.textContent).not.toContain("NaN");
  });

  it("shows the alert, and does not throw, when a number format would choke on undefined", () => {
    render(
      <ScoreDelta
        layout="tile"
        label="Cost"
        kind="number"
        value={12}
        // @ts-expect-error an untyped caller
        baseline={undefined}
        direction="lower-is-better"
        format={(v: number) => v.toFixed(2)}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("The baseline for Cost isn't a finite number.");
  });

  it("handles a blank or non-string label without throwing", () => {
    const { container } = render(
      // @ts-expect-error an untyped caller
      <ScoreDelta label={undefined} kind="share" value={0.5} baseline={0.4} direction="neutral" />,
    );
    expect(container).toHaveTextContent("The metric has no name.");
  });

  it("has no axe violations in both layouts", async () => {
    const { container } = render(
      <div>
        <ScoreDelta label="Accuracy" kind="share" value={0.82} baseline={0.788} direction="higher-is-better" />
        <ScoreDelta layout="tile" label="Accuracy" kind="share" value={0.82} baseline={0.788} direction="higher-is-better" />
        <ScoreDelta layout="tile" label="Accuracy" kind="share" value={0.82} baseline={0.788} direction="higher-is-better" />
        <ScoreDelta layout="tile" label="Bad" kind="share" value={5} baseline={0.788} direction="neutral" />
      </div>,
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
