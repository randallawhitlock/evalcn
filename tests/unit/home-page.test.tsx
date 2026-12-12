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
        `/docs/${slug}`
      );
    }
  });

  it("labels every static figure as synthetic", () => {
    render(<HomePage />);

    const figures = screen.getAllByRole("figure");
    expect(figures.length).toBeGreaterThanOrEqual(3);
    for (const figure of figures) {
      expect(figure).toHaveTextContent(/synthetic/i);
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
        /\((accurate|unsupported|vague), note \d\)/i
      );
    }
  });

  it("gives every drawn interval its values in text", () => {
    render(<HomePage />);

    const leaderboard = screen.getByRole("table", { name: /leaderboard/i });
    const rows = within(leaderboard).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(4);
    for (const row of rows) {
      expect(row).toHaveTextContent(/95% interval .+ to .+|No interval given/);
    }
  });

  it("writes missing results and thresholds in the matrix as text", () => {
    render(<HomePage />);

    const matrix = screen.getByRole("table", { name: /eval matrix/i });
    expect(within(matrix).getAllByText("No result")).toHaveLength(2);
    expect(within(matrix).getAllByText("Below target").length).toBeGreaterThan(
      0
    );
  });

  it("keeps the working local install command", () => {
    render(<HomePage />);

    expect(
      screen.getByText(
        "pnpm dlx shadcn@4.24.0 add http://localhost:3000/r/pairwise-compare.json"
      )
    ).toBeInTheDocument();
  });
});
