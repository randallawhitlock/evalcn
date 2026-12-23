import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { describe, expect, it, vi } from "vitest";

import {
  ModelLeaderboard,
  type LeaderboardEntry,
  type LeaderboardMetric,
  type LeaderboardSort,
} from "../../registry/evalcn/ui/model-leaderboard";

const metrics: readonly LeaderboardMetric[] = [
  { id: "score", label: "Score", direction: "higher-is-better", format: (v) => v.toFixed(2) },
  { id: "latency", label: "Latency", direction: "lower-is-better", format: (v) => `${v} ms` },
];

const entries: readonly LeaderboardEntry[] = [
  {
    id: "a",
    label: "Model A",
    rank: 1,
    sampleCount: 500,
    previousRank: 4,
    metrics: {
      score: { value: 0.9, interval: { lower: 0.85, upper: 0.95 } },
      latency: { value: 200, interval: null },
    },
  },
  {
    id: "b",
    label: "Model B",
    rank: 2,
    sampleCount: 500,
    previousRank: 1,
    metrics: {
      score: { value: 0.8, interval: null },
      latency: { value: 100, interval: null },
    },
  },
  {
    id: "c",
    label: "Model C",
    rank: 2,
    sampleCount: 180,
    previousRank: 2,
    metrics: { score: { value: 0.8, interval: { lower: 0.7, upper: 0.9 } } },
  },
  {
    id: "d",
    label: "Model D",
    rank: 4,
    sampleCount: null,
    previousRank: null,
    metrics: { score: { value: null, interval: null }, latency: { value: 50, interval: null } },
  },
];

const base = { label: "Leaderboard", entries, metrics };

function bodyRows(): HTMLElement[] {
  return screen.getAllByRole("row").slice(1);
}

function rowFor(name: string): HTMLElement {
  const row = bodyRows().find((r) => within(r).getByRole("rowheader").textContent?.startsWith(name));
  if (!row) throw new Error(`no row ${name}`);
  return row;
}

describe("ModelLeaderboard", () => {
  it("renders ranks with ties in text, in the order given", () => {
    render(<ModelLeaderboard {...base} />);
    const ranks = bodyRows().map((r) => within(r).getAllByRole("cell")[0].textContent);
    expect(ranks).toEqual(["1", "2, tied", "2, tied", "4"]);
    expect(screen.getByRole("table", { name: "Leaderboard" })).toBeInTheDocument();
  });

  it("shows rank change as an arrow, a number and a word, and New or Not known", () => {
    const withUnknown = [...entries, { ...entries[0], id: "e", label: "Model E", rank: 5, previousRank: undefined }];
    const { container } = render(<ModelLeaderboard {...base} entries={withUnknown} />);
    const change = (name: string) => within(rowFor(name)).getAllByRole("cell")[1];
    expect(change("Model A")).toHaveTextContent("↑ Up 3");
    expect(change("Model B")).toHaveTextContent("↓ Down 1");
    expect(change("Model C")).toHaveTextContent("No change");
    expect(change("Model D")).toHaveTextContent("New");
    expect(change("Model E")).toHaveTextContent("Not known");
    const arrows = [...container.querySelectorAll("td span")].filter((s) => /^[↑↓]$/.test(s.textContent ?? ""));
    expect(arrows).toHaveLength(2);
    for (const arrow of arrows) expect(arrow).toHaveAttribute("aria-hidden", "true");
  });

  it("hides the Change column when no entry has a previous rank", () => {
    const without = entries.map((e) => ({ ...e, previousRank: undefined }));
    render(<ModelLeaderboard {...base} entries={without} />);
    expect(screen.queryByRole("columnheader", { name: "Change" })).toBeNull();
    render(<ModelLeaderboard {...base} />);
    expect(screen.getByRole("columnheader", { name: "Change" })).toBeInTheDocument();
  });

  it("shows intervals in text, No interval when missing, and No result for missing values", () => {
    render(<ModelLeaderboard {...base} />);
    const a = within(rowFor("Model A")).getAllByRole("cell");
    expect(a[2]).toHaveTextContent("0.90(0.85 to 0.95)");
    expect(a[3]).toHaveTextContent("200 ms");
    expect(a[3]).toHaveTextContent("No interval");
    const d = within(rowFor("Model D")).getAllByRole("cell");
    expect(d[2]).toHaveTextContent("No result");
    expect(d[2]).not.toHaveTextContent("No interval");
    // Model C has no latency entry at all.
    expect(within(rowFor("Model C")).getAllByRole("cell")[3]).toHaveTextContent("No result");
  });

  it("never draws a zero-width whisker", () => {
    render(<ModelLeaderboard {...base} plotMetricId="score" />);
    expect(screen.getByRole("columnheader", { name: "Score interval" })).toBeInTheDocument();
    const plotCell = (name: string) => within(rowFor(name)).getAllByRole("cell").at(-1) as HTMLElement;
    const withInterval = plotCell("Model A").querySelector("svg");
    expect(withInterval).toHaveAttribute("aria-hidden", "true");
    expect(withInterval?.querySelectorAll("line").length).toBeGreaterThan(0);
    const noInterval = plotCell("Model B").querySelector("svg");
    expect(noInterval).toHaveAttribute("aria-hidden", "true");
    expect(noInterval?.querySelector("line")).toBeNull();
    expect(noInterval?.querySelectorAll("circle")).toHaveLength(1);
    expect(plotCell("Model D").querySelector("svg")).toBeNull();
  });

  describe("plot positions", () => {
    const coordinates = ["x", "x1", "x2", "y", "y1", "y2", "cx", "cy", "width"] as const;

    /** Every coordinate the plot cell emits, by attribute, as numbers in percent. */
    function plotCoordinates(name: string): { attribute: string; raw: string; percent: number }[] {
      const svg = within(rowFor(name)).getAllByRole("cell").at(-1)?.querySelector("svg");
      if (!svg) throw new Error(`no plot for ${name}`);
      const found: { attribute: string; raw: string; percent: number }[] = [];
      for (const shape of svg.querySelectorAll("*")) {
        for (const attribute of coordinates) {
          const raw = shape.getAttribute(attribute);
          if (raw !== null) found.push({ attribute, raw, percent: Number.parseFloat(raw) });
        }
        const style = shape.getAttribute("style");
        if (style) throw new Error(`unexpected inline style on the plot: ${style}`);
      }
      return found;
    }

    function at(name: string, attribute: string): number {
      const match = plotCoordinates(name).find((c) => c.attribute === attribute);
      if (!match) throw new Error(`no ${attribute} on the plot for ${name}`);
      return match.percent;
    }

    function expectAllWithinPlot(names: readonly string[]) {
      for (const name of names) {
        const found = plotCoordinates(name);
        expect(found.length).toBeGreaterThan(0);
        for (const { attribute, raw, percent } of found) {
          expect(raw, `${name} ${attribute}`).toMatch(/%$/);
          expect(Number.isFinite(percent), `${name} ${attribute}="${raw}"`).toBe(true);
          expect(percent, `${name} ${attribute}="${raw}"`).toBeGreaterThanOrEqual(0);
          expect(percent, `${name} ${attribute}="${raw}"`).toBeLessThanOrEqual(100);
        }
      }
    }

    const plotted: LeaderboardMetric[] = [
      { id: "score", label: "Score", direction: "higher-is-better", format: (v) => String(v) },
    ];

    function ranked(values: readonly [string, number, { lower: number; upper: number } | null][]) {
      return values.map(
        ([label, value, interval], index): LeaderboardEntry => ({
          id: label,
          label,
          rank: index + 1,
          sampleCount: 100,
          metrics: { score: { value, interval } },
        }),
      );
    }

    it("keeps marks finite and inside the plot when the values span more than Number.MAX_VALUE", () => {
      const extreme = ranked([
        ["Top", Number.MAX_VALUE, null],
        ["Middle", 0, { lower: -Number.MAX_VALUE, upper: Number.MAX_VALUE }],
        ["Bottom", -Number.MAX_VALUE, null],
      ]);
      render(<ModelLeaderboard label="Extremes" entries={extreme} metrics={plotted} plotMetricId="score" />);
      expectAllWithinPlot(["Top", "Middle", "Bottom"]);

      // The lowest value sits at the left padding, the highest at the right.
      expect(at("Bottom", "cx")).toBe(6);
      expect(at("Top", "cx")).toBe(94);
      expect(at("Middle", "cx")).toBe(50);
      // The interval spans the whole domain.
      expect(at("Middle", "x1")).toBe(6);
      expect(at("Middle", "x2")).toBe(94);
    });

    it("keeps marks finite with an interval at the extremes and values near zero", () => {
      const extreme = ranked([
        ["Wide", 1, { lower: -Number.MAX_VALUE, upper: Number.MAX_VALUE }],
        ["Narrow", -1, null],
      ]);
      render(<ModelLeaderboard label="Extremes" entries={extreme} metrics={plotted} plotMetricId="score" />);
      expectAllWithinPlot(["Wide", "Narrow"]);
      expect(at("Wide", "x1")).toBe(6);
      expect(at("Wide", "x2")).toBe(94);
      expect(at("Wide", "cx")).toBeCloseTo(50, 10);
      expect(at("Narrow", "cx")).toBeCloseTo(50, 10);
    });

    it("keeps the positions of an ordinary range", () => {
      const ordinary = ranked([
        ["Top", 100, null],
        ["Upper", 75, { lower: 50, upper: 100 }],
        ["Middle", 50, { lower: 25, upper: 75 }],
        ["Bottom", 0, null],
      ]);
      render(<ModelLeaderboard label="Ordinary" entries={ordinary} metrics={plotted} plotMetricId="score" />);
      expectAllWithinPlot(["Top", "Upper", "Middle", "Bottom"]);
      // 6% padding on each side, so a share s sits at 6 + 88s percent.
      expect(at("Bottom", "cx")).toBe(6);
      expect(at("Top", "cx")).toBe(94);
      expect(at("Middle", "cx")).toBe(50);
      expect(at("Upper", "cx")).toBe(72);
      expect(at("Middle", "x1")).toBe(28);
      expect(at("Middle", "x2")).toBe(72);
      expect(at("Upper", "x1")).toBe(50);
      expect(at("Upper", "x2")).toBe(94);
    });

    it("puts every mark in the middle when all values are the same", () => {
      const flat = ranked([
        ["One", Number.MAX_VALUE, null],
        ["Two", Number.MAX_VALUE, null],
      ]);
      render(<ModelLeaderboard label="Flat" entries={flat} metrics={plotted} plotMetricId="score" />);
      expect(at("One", "cx")).toBe(50);
      expect(at("Two", "cx")).toBe(50);
    });
  });

  it("shows each row's sample count and a note when counts differ or are unknown", () => {
    render(<ModelLeaderboard {...base} />);
    expect(screen.getByText("Sample counts differ, from 180 to 500 per model.")).toBeInTheDocument();
    expect(screen.getByText("1 model has no sample count.")).toBeInTheDocument();
    expect(within(rowFor("Model A")).getByText("500")).toBeInTheDocument();
    expect(within(rowFor("Model D")).getByText("No count")).toBeInTheDocument();
  });

  it("omits the sample note when every count is the same", () => {
    const same = entries.map((e) => ({ ...e, sampleCount: 300 }));
    render(<ModelLeaderboard {...base} entries={same} />);
    expect(screen.queryByText(/Sample counts differ/)).toBeNull();
    expect(screen.queryByText(/no sample count/)).toBeNull();
  });

  it("shows configuration errors in an alert and no table", () => {
    const bad = entries.map((e) => (e.id === "b" ? { ...e, rank: 3 } : e));
    render(<ModelLeaderboard {...base} entries={bad} />);
    expect(screen.getByRole("alert")).toHaveTextContent(/rank of "b"/);
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("gives the focusable scroll region a visible focus ring", () => {
    render(<ModelLeaderboard {...base} />);
    expect(screen.getByRole("region")).toHaveClass("focus-visible:ring-2", "focus-visible:ring-ring");
  });

  it("alerts on malformed entries instead of throwing", () => {
    const bad = entries.map((e) => (e.id === "b" ? { ...e, metrics: null, sampleCount: "5" } : e)) as unknown as LeaderboardEntry[];
    render(<ModelLeaderboard {...base} entries={bad} />);
    expect(screen.getByRole("alert")).toHaveTextContent(/metrics of "b"/);
    expect(screen.getByRole("alert")).toHaveTextContent(/sample count of "b"/);
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("shows No interval when the interval is left out", () => {
    const loose = entries.map((e) =>
      e.id === "b" ? { ...e, metrics: { score: { value: 0.8 }, latency: { value: 100 } } } : e,
    ) as unknown as LeaderboardEntry[];
    render(<ModelLeaderboard {...base} entries={loose} />);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getAllByText("No interval").length).toBeGreaterThan(0);
  });

  it("says so when there are no entries", () => {
    render(<ModelLeaderboard {...base} entries={[]} />);
    expect(screen.getByText("No models to show yet.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("sorts by a metric through header buttons without changing ranks, nulls last", async () => {
    const user = userEvent.setup();
    const onSortChange = vi.fn();
    const { rerender } = render(<ModelLeaderboard {...base} sort={null} onSortChange={onSortChange} />);
    expect(screen.getByRole("columnheader", { name: "Rank" })).toHaveAttribute("aria-sort", "ascending");
    await user.click(screen.getByRole("button", { name: "Score" }));
    expect(onSortChange).toHaveBeenLastCalledWith({ metricId: "score", order: "descending" });

    const sorted: LeaderboardSort = { metricId: "latency", order: "ascending" };
    rerender(<ModelLeaderboard {...base} sort={sorted} onSortChange={onSortChange} />);
    const names = bodyRows().map((r) => within(r).getByRole("rowheader").textContent);
    // Model C has no latency, so it is last.
    expect(names).toEqual(["Model D", "Model B", "Model A", "Model C"]);
    const ranks = bodyRows().map((r) => within(r).getAllByRole("cell")[0].textContent);
    expect(ranks).toEqual(["4", "2, tied", "1", "2, tied"]);
    expect(screen.getByRole("columnheader", { name: /Latency/ })).toHaveAttribute("aria-sort", "ascending");
    expect(screen.getByRole("columnheader", { name: "Rank" })).toHaveAttribute("aria-sort", "none");

    await user.click(screen.getByRole("button", { name: /Latency/ }));
    expect(onSortChange).toHaveBeenLastCalledWith({ metricId: "latency", order: "descending" });
    rerender(
      <ModelLeaderboard {...base} sort={{ metricId: "latency", order: "descending" }} onSortChange={onSortChange} />,
    );
    await user.click(screen.getByRole("button", { name: /Latency/ }));
    expect(onSortChange).toHaveBeenLastCalledWith(null);
    await user.click(screen.getByRole("button", { name: "Rank" }));
    expect(onSortChange).toHaveBeenLastCalledWith(null);
  });

  it("scrolls a sort button into view when it takes focus", async () => {
    const original = Element.prototype.scrollIntoView;
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    try {
      const user = userEvent.setup();
      render(
        <ModelLeaderboard label="L" entries={entries} metrics={metrics} sort={null} onSortChange={() => {}} />,
      );
      const buttons = screen.getAllByRole("button");
      for (const button of buttons) {
        scrollIntoView.mockClear();
        await user.click(button);
        expect(button).toHaveFocus();
        expect(scrollIntoView).toHaveBeenCalledTimes(1);
        expect(scrollIntoView.mock.contexts[0]).toBe(button);
        expect(scrollIntoView).toHaveBeenCalledWith({ block: "nearest", inline: "nearest" });
      }
    } finally {
      Element.prototype.scrollIntoView = original;
    }
  });

  it("has no sort buttons or aria-sort without sorting wired", () => {
    render(<ModelLeaderboard {...base} />);
    expect(screen.queryAllByRole("button")).toHaveLength(0);
    for (const th of screen.getAllByRole("columnheader")) expect(th).not.toHaveAttribute("aria-sort");
  });

  it("has no axe violations with and without sorting and the plot", async () => {
    const plain = render(<ModelLeaderboard {...base} />);
    expect(await axe(plain.container)).toHaveNoViolations();
    plain.unmount();
    const full = render(
      <ModelLeaderboard {...base} plotMetricId="score" sort={null} onSortChange={() => {}} />,
    );
    expect(await axe(full.container)).toHaveNoViolations();
  });
});

describe("metric ids that match Object.prototype members", () => {
  it.each(["toString", "constructor", "__proto__", "hasOwnProperty"])(
    "shows No result and draws no plot point for an entry without its own %s metric",
    (id) => {
      const odd: readonly LeaderboardMetric[] = [
        { id, label: "Odd", direction: "higher-is-better", format: (v) => v.toFixed(1) },
      ];
      // JSON.parse defines "__proto__" as an own property.
      const ownMetrics = JSON.parse(
        JSON.stringify({ [id]: { value: 3, interval: null } }),
      ) as LeaderboardEntry["metrics"];
      const rows: readonly LeaderboardEntry[] = [
        { id: "a", label: "Has it", rank: 1, sampleCount: 10, metrics: ownMetrics },
        { id: "b", label: "Lacks it", rank: 2, sampleCount: 10, metrics: {} },
      ];
      const { container } = render(
        <ModelLeaderboard label="Odd ids" entries={rows} metrics={odd} plotMetricId={id} />,
      );
      const lacks = screen.getByRole("row", { name: /Lacks it/ });
      expect(within(lacks).getByText("No result")).toBeInTheDocument();
      expect(lacks.querySelector("svg")).toBeNull();
      expect(container.querySelectorAll("circle")).toHaveLength(1);
      expect(container.innerHTML).not.toContain("NaN");
    },
  );
});
