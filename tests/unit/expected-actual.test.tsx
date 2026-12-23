import { fireEvent, render, screen, within } from "@testing-library/react";
import { axe } from "jest-axe";
import { describe, expect, it, vi } from "vitest";

import { ExpectedActual, type JsonValue } from "../../registry/evalcn/ui/expected-actual";

function bodyRows() {
  const table = screen.getByRole("table");
  return within(table).getAllByRole("row").slice(1);
}

const mixedExpected = { a: 1, b: 2, c: 3, d: 4, e: 5 };
const mixedActual = { a: 1, b: 9, d: 4, f: 6 };
// a match, b different, c missing, d match, e missing, f not expected

describe("ExpectedActual", () => {
  it("states the verdict and the counts in words", () => {
    render(
      <ExpectedActual
        label="Demo"
        expected={{ a: 1, b: 2, c: 3, d: 4 }}
        actual={{ a: 1, b: 9, d: 4, e: 5 }}
      />,
    );
    expect(screen.getByText("Doesn't match.")).toBeInTheDocument();
    expect(
      screen.getByText("3 differences: 1 different, 1 missing, 1 not expected. 2 fields match.", { exact: false }),
    ).toBeInTheDocument();
  });

  it("uses singular wording and leaves out zero counts", () => {
    render(<ExpectedActual label="Demo" expected={{ a: 1, b: 2 }} actual={{ a: 1, b: 3 }} />);
    expect(screen.getByText("1 difference: 1 different. 1 field matches.", { exact: false })).toBeInTheDocument();
  });

  it("says Matches when everything matches", () => {
    render(<ExpectedActual label="Demo" expected={{ a: 1 }} actual={{ a: 1 }} />);
    expect(screen.getByText("Matches.")).toBeInTheDocument();
    expect(screen.getByText("No differences.", { exact: false })).toBeInTheDocument();
  });

  it("hides matching rows until the toggle is pressed", () => {
    render(<ExpectedActual label="Demo" expected={mixedExpected} actual={mixedActual} />);
    expect(bodyRows()).toHaveLength(4);
    const toggle = screen.getByRole("button", { name: "Show matching fields (2)" });
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(bodyRows()).toHaveLength(6);
    expect(within(screen.getByRole("table")).getAllByText("Match")).toHaveLength(2);
  });

  it("honours defaultShowMatches", () => {
    render(<ExpectedActual label="Demo" expected={mixedExpected} actual={mixedActual} defaultShowMatches />);
    expect(bodyRows()).toHaveLength(6);
  });

  it("hides the toggle when nothing matches", () => {
    render(<ExpectedActual label="Demo" expected={{ a: 1 }} actual={{ a: 2 }} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("says every field matches instead of an empty table", () => {
    render(<ExpectedActual label="Demo" expected={{ a: 1 }} actual={{ a: 1 }} />);
    expect(screen.getByText("Every field matches.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("shows a missing side as Not present and JSON strings with their quotes", () => {
    render(<ExpectedActual label="Demo" expected={{ a: 1, b: 1 }} actual={{ a: "1", c: 1 }} />);
    const rows = bodyRows();
    const a = within(rows[0]).getAllByRole("cell");
    expect(a[0]).toHaveTextContent(/^1$/);
    expect(a[1]).toHaveTextContent('"1"');
    expect(within(rows[1]).getAllByRole("cell")[1]).toHaveTextContent("Not present");
    expect(within(rows[2]).getAllByRole("cell")[0]).toHaveTextContent("Not present");
    expect(within(rows[1]).getAllByRole("cell")[2]).toHaveTextContent("Missing");
    expect(within(rows[2]).getAllByRole("cell")[2]).toHaveTextContent("Not expected");
  });

  it("uses row headers for fields", () => {
    render(<ExpectedActual label="Demo" expected={{ a: { b: 1 } }} actual={{ a: { b: 2 } }} />);
    const names = screen.getAllByRole("rowheader").map((h) => h.textContent);
    expect(names).toEqual(["a.b"]);
    expect(screen.getByRole("region", { name: "Demo" })).toHaveAttribute("tabindex", "0");
    expect(screen.getByRole("table", { name: "Demo" })).toBeInTheDocument();
  });

  it("caps the rows at maxRows and says so, while the counts cover every row", () => {
    const { rerender } = render(
      <ExpectedActual label="Demo" expected={[1, 2]} actual={[3, 4]} limits={{ maxRows: 2 }} />,
    );
    expect(bodyRows()).toHaveLength(2);
    expect(screen.queryByText(/Showing the first/)).not.toBeInTheDocument();
    rerender(<ExpectedActual label="Demo" expected={[1, 2, 3]} actual={[4, 5, 6]} limits={{ maxRows: 2 }} />);
    expect(bodyRows()).toHaveLength(2);
    expect(screen.getByText("Showing the first 2 of 3 rows.")).toBeInTheDocument();
    expect(screen.getByText("3 differences: 3 different.", { exact: false })).toBeInTheDocument();
  });

  it("truncates a long value in the DOM and still matches on the full value", () => {
    const limits = { maxValueLength: 5 };
    const { rerender } = render(<ExpectedActual label="Demo" expected="abc" actual="abd" limits={limits} />);
    let cells = within(bodyRows()[0]).getAllByRole("cell");
    expect(cells[0]).toHaveTextContent(/^"abc"$/);
    expect(cells[1]).toHaveTextContent(/^"abd"$/);

    rerender(<ExpectedActual label="Demo" expected="abcd" actual="abce" limits={limits} />);
    cells = within(bodyRows()[0]).getAllByRole("cell");
    expect(cells[0]).toHaveTextContent('"abcd… 1 more character not shown');
    expect(cells[2]).toHaveTextContent("Different");

    rerender(<ExpectedActual label="Demo" expected="abcdX" actual="abcdY" limits={limits} />);
    cells = within(bodyRows()[0]).getAllByRole("cell");
    expect(cells[0]).toHaveTextContent('"abcd… 2 more characters not shown');
    expect(cells[2]).toHaveTextContent("Different");
  });

  it("doesn't split a surrogate pair when cutting", () => {
    // "\"ab😀" is 4 units plus the pair; a cut at 4 would land mid-pair after "ab"? "\"ab" = 3, pair = 4..5.
    render(<ExpectedActual label="Demo" expected={"ab\u{1F600}x"} actual="z" limits={{ maxValueLength: 4 }} />);
    const cell = within(bodyRows()[0]).getAllByRole("cell")[0];
    expect(cell.querySelector("pre")?.textContent).toBe('"ab');
    expect(cell).toHaveTextContent("… 4 more characters not shown");
  });

  it("shows invisible characters as escapes, so near-identical values read as different", () => {
    render(<ExpectedActual label="Demo" expected="yes" actual={"yes\u200b"} />);
    const cells = within(bodyRows()[0]).getAllByRole("cell");
    expect(cells[0]).toHaveTextContent(/^"yes"$/);
    expect(cells[1]).toHaveTextContent('"yes\\u200b"');
  });

  it("doesn't cut an invisible-character escape in half", () => {
    render(<ExpectedActual label="Demo" expected={"ab\u200bc"} actual="z" limits={{ maxValueLength: 6 }} />);
    const cell = within(bodyRows()[0]).getAllByRole("cell")[0];
    // "ab then \u200b would need 6 more units; the cut backs up to before the whole escape.
    expect(cell.querySelector("pre")?.textContent).toBe('"ab');
    expect(cell).toHaveTextContent("more characters not shown");
  });

  it("serializes like JSON.stringify for plain JSON, keys and -0 included", () => {
    const value = { b: 1, "2": [null, true, -0, "x\"y"], a: { "1": "o", z: [], "": {} }, "a/b": 0.5 };
    render(<ExpectedActual label="Demo" expected={value} actual={1} />);
    const cell = within(bodyRows()[0]).getAllByRole("cell")[0];
    expect(cell.querySelector("pre")?.textContent).toBe(JSON.stringify(value));
  });

  it("lets a long value wrap anywhere", () => {
    render(<ExpectedActual label="Demo" expected={"x".repeat(300)} actual="y" />);
    expect(within(bodyRows()[0]).getAllByRole("cell")[0].querySelector("pre")).toHaveClass("[overflow-wrap:anywhere]");
  });

  it("never runs an inherited toJSON on an Array subclass", () => {
    const toJSON = vi.fn((): unknown => {
      throw new Error("toJSON ran");
    });
    class Throws extends Array<number> {
      toJSON() {
        return toJSON();
      }
    }
    class Decoy extends Array<number> {
      toJSON() {
        toJSON();
        return "decoy";
      }
    }
    const throwing = Throws.of(1, 2);
    const decoy = Decoy.of(3, 4);
    render(
      <ExpectedActual
        label="Demo"
        expected={{ a: throwing as unknown as JsonValue, b: decoy as unknown as JsonValue }}
        actual="x"
      />,
    );
    const cell = within(bodyRows()[0]).getAllByRole("cell")[0];
    expect(cell.querySelector("pre")?.textContent).toBe('{"a":[1,2],"b":[3,4]}');
    expect(toJSON).not.toHaveBeenCalled();
  });

  it("shows a too-large input as an alert with no table", () => {
    render(<ExpectedActual label="Demo" expected={[1]} actual={[1]} limits={{ maxNodes: 3 }} />);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Too large to compare here: more than 3 values. Raise limits.maxNodes or compare it elsewhere.",
    );
    expect(screen.getByRole("heading", { name: "Demo" })).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("shows invalid input as an alert and no table, never running a getter", () => {
    const getter = vi.fn(() => 1);
    const bad = {};
    Object.defineProperty(bad, "x", { get: getter, enumerable: true });
    render(<ExpectedActual label="Demo" expected={{ x: 1 }} actual={bad as JsonValue} />);
    expect(screen.getByRole("alert")).toHaveTextContent("The actual value at x is a getter or setter, so it wasn't read.");
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(getter).not.toHaveBeenCalled();
  });

  it("bounds the invalid alert at 10 problems and counts the rest", () => {
    const bad = Array.from({ length: 1_244 }, () => Number.NaN);
    render(<ExpectedActual label="Demo" expected={bad} actual={[]} />);
    const alert = screen.getByRole("alert");
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    const lines = within(alert).getAllByText(/./);
    expect(lines.filter((line) => /isn't finite/.test(line.textContent ?? ""))).toHaveLength(10);
    expect(within(alert).getByText("And 1,234 more problems not shown.")).toBeInTheDocument();
  });

  it("says problem, not problems, for one left out", () => {
    render(<ExpectedActual label="Demo" expected={new Array<number>(11).fill(Number.NaN)} actual={[]} />);
    expect(screen.getByText("And 1 more problem not shown.")).toBeInTheDocument();
  });

  it("shows an invalid limit as an alert", () => {
    render(<ExpectedActual label="Demo" expected={[1]} actual={[2]} limits={{ maxRows: 0 }} />);
    expect(screen.getByRole("alert")).toHaveTextContent("The maxRows limit has to be a whole number of 1 or more.");
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("applies maxRows with the toggle on", () => {
    render(
      <ExpectedActual label="Demo" expected={[1, 2, 3, 4]} actual={[1, 2, 3, 5]} limits={{ maxRows: 2 }} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Show matching fields (3)" }));
    expect(bodyRows()).toHaveLength(2);
    expect(screen.getByText("Showing the first 2 of 4 rows.")).toBeInTheDocument();
  });

  it("marks the toggle's state with a check that isn't read out", () => {
    render(<ExpectedActual label="Demo" expected={mixedExpected} actual={mixedActual} />);
    const toggle = screen.getByRole("button", { name: "Show matching fields (2)" });
    expect(toggle.querySelector("svg")).toBeNull();
    fireEvent.click(toggle);
    const check = toggle.querySelector("svg");
    expect(check).not.toBeNull();
    expect(check?.closest("[aria-hidden='true']")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Show matching fields (2)" })).toBe(toggle);
  });

  it("has no axe violations, toggled and untoggled", async () => {
    const { container } = render(<ExpectedActual label="Demo" expected={mixedExpected} actual={mixedActual} />);
    expect(await axe(container)).toHaveNoViolations();
    fireEvent.click(screen.getByRole("button", { name: /Show matching fields/ }));
    expect(await axe(container)).toHaveNoViolations();
  });
});
