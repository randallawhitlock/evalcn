import { render, screen, within } from "@testing-library/react";
import { axe } from "jest-axe";
import { describe, expect, it } from "vitest";

import HomePage from "../../app/page";
import { componentSlugs, getComponentDoc } from "../../app/docs/content";

describe("landing page", () => {
  it("has one h1 and no axe violations", async () => {
    const { container } = render(<HomePage />);

    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(await axe(container)).toHaveNoViolations();
  });

  it("links to every docs page from the component index", () => {
    render(<HomePage />);

    const index = screen.getByRole("region", {
      name: "Install only what you need.",
    });
    for (const slug of componentSlugs) {
      const title = getComponentDoc(slug)?.title ?? slug;
      expect(within(index).getByRole("link", { name: title })).toHaveAttribute(
        "href",
        `/docs/${slug}`,
      );
    }
  });

  it("labels every static figure as synthetic in its visible caption", () => {
    render(<HomePage />);

    const figures = screen.getAllByRole("figure");
    expect(figures.length).toBeGreaterThanOrEqual(3);
    for (const figure of figures) {
      // The name comes from the figure's own caption, not the tables'.
      expect(figure).toHaveAccessibleName(/synthetic/i);
    }
  });

  it("gives every component in the index a one-line summary", () => {
    render(<HomePage />);

    const index = screen.getByRole("region", {
      name: "Install only what you need.",
    });
    for (const item of within(index).getAllByRole("listitem")) {
      const title = within(item).getByRole("link").textContent ?? "";
      expect(item.textContent?.replace(title, "").trim()).not.toBe("");
    }
  });

  it("names each highlighted passage's tag for screen readers", () => {
    render(<HomePage />);

    const figure = screen.getByRole("figure", {
      name: /response under review/i,
    });
    const marks = figure.querySelectorAll("mark");
    expect(marks).toHaveLength(3);
    for (const mark of marks) {
      expect(mark).toHaveTextContent(
        /\((accurate|unsupported|vague), note \d\)/i,
      );
    }
  });

  it("gives every drawn interval its values in text", () => {
    render(<HomePage />);

    const leaderboard = screen.getByRole("table", { name: /leaderboard/i });
    const rows = within(leaderboard).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(4);
    for (const row of rows) {
      expect(row).toHaveTextContent(/95% interval .+ to .+|no interval given/i);
    }
  });

  it("shows each interval's bounds as visible text, stated once", () => {
    render(<HomePage />);

    const leaderboard = screen.getByRole("table", { name: /leaderboard/i });
    const rows = within(leaderboard).getAllByRole("row").slice(1);
    const expected = ["(0.58 to 0.80)", "(0.49 to 0.71)", "(0.40 to 0.80)"];
    expected.forEach((bounds, index) => {
      const text = rows[index].textContent ?? "";
      expect(text.split(bounds)).toHaveLength(2);
      expect(text).not.toMatch(/0\.58 to 0\.80.*0\.58 to 0\.80/);
    });
    expect(rows[3]).not.toHaveTextContent(/\d to \d/);
    expect(
      screen.getByText(/synthetic intervals use a normal approximation/i),
    ).toBeVisible();
  });

  it("writes missing results and thresholds in the matrix as text", () => {
    render(<HomePage />);

    const matrix = screen.getByRole("table", { name: /eval matrix/i });
    expect(within(matrix).getAllByText("No result")).toHaveLength(2);
    expect(within(matrix).getAllByText("Below target").length).toBeGreaterThan(
      0,
    );
  });

  it("keeps the working local install command", () => {
    render(<HomePage />);

    expect(
      screen.getByText(
        "pnpm dlx shadcn@4.24.0 add http://localhost:3000/r/pairwise-compare.json",
      ),
    ).toBeInTheDocument();
  });
});
