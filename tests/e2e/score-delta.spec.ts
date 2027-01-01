import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function gotoExample(page: Page, params: Record<string, string> = {}) {
  const query = new URLSearchParams(params).toString();
  await page.goto(`/examples/score-delta${query ? `?${query}` : ""}`);
  await expect(page.getByTestId("example-container")).toHaveAttribute(
    "data-hydrated",
    "true"
  );
}

test.describe("Score Delta", () => {
  test("has nothing to operate: Tab never lands inside a delta", async ({ page }) => {
    await gotoExample(page, { layout: "tile" });

    // Tab a few times. Nothing on the page is interactive, so focus either
    // stays on the body or leaves the page; it never lands in a delta.
    for (let i = 0; i < 5; i += 1) {
      await page.keyboard.press("Tab");
      const inside = await page.evaluate(() => {
        const active = document.activeElement;
        return (
          active !== null &&
          active !== document.body &&
          active.closest('[data-testid="example-container"]') !== null
        );
      });
      expect(inside).toBe(false);
    }
  });

  test("reads every state at 320px with no sideways scroll", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await gotoExample(page, { layout: "tile", width: "320" });

    const item = (id: string) => page.getByTestId(`fixture-${id}`);
    await expect(item("accuracy-up")).toContainText("+4.0 pts, better");
    await expect(item("latency-down")).toContainText("better");
    await expect(item("refusal-flat")).toContainText("no change");
    await expect(item("length")).toContainText("higher");
    await expect(item("requests-from-zero")).toContainText(
      "Relative change unavailable (zero baseline)"
    );
    await expect(item("no-baseline")).toContainText("No baseline");
    await expect(item("no-value")).toContainText("No result");

    const widths = await page.evaluate(() => ({
      document: document.scrollingElement?.scrollWidth ?? 0,
      viewport: window.innerWidth,
    }));
    expect(widths.document).toBeLessThanOrEqual(widths.viewport);
  });

  for (const layout of ["tile", "inline"]) {
    test(`wraps a long name without spaces at 320px, ${layout}`, async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 800 });
      await gotoExample(page, { layout, width: "320" });
      const overflow = await page.getByTestId("fixture-accuracy-up").evaluate((item) => {
        const text = document.createTreeWalker(item, NodeFilter.SHOW_TEXT).nextNode();
        if (!text?.nodeValue?.startsWith("Accuracy")) throw new Error("The name isn't first.");
        text.nodeValue = text.nodeValue.replace("Accuracy", "retrieval_".repeat(12));
        const { scrollWidth = 0 } = document.scrollingElement ?? {};
        return scrollWidth - window.innerWidth;
      });
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }

  test("keeps words whole in a narrow table", async ({ page }) => {
    await gotoExample(page);
    const lines = await page.getByTestId("fixture-accuracy-up").evaluate((item) => {
      const wrapper = document.createElement("div");
      wrapper.style.cssText = "width: 343px; overflow-x: auto";
      const row = wrapper.appendChild(document.createElement("table")).insertRow();
      for (const text of ["support-assistant-v2", "2026-12-01", "1,200 cases"]) {
        const cell = row.insertCell();
        cell.style.whiteSpace = "nowrap";
        cell.textContent = text;
      }
      item.before(wrapper);
      row.insertCell().append(...item.childNodes);
      const text = document.createTreeWalker(row.cells[3]!, NodeFilter.SHOW_TEXT).nextNode();
      if (!text?.nodeValue?.startsWith("Accuracy")) throw new Error("The name isn't first.");
      const name = document.createRange();
      name.setStart(text, 0);
      name.setEnd(text, "Accuracy".length);
      return name.getClientRects().length;
    });
    expect(lines).toBe(1);
  });

  test("reads every state inline", async ({ page }) => {
    await gotoExample(page);
    await expect(page.getByTestId("fixture-accuracy-up")).toContainText(
      "Accuracy 82.0%, +4.0 pts from baseline 78.0%, ▲ better"
    );
    await expect(page.getByTestId("fixture-no-value")).toContainText(
      "Helpfulness: No result"
    );
  });

  // All axe rules, including color-contrast, scoped to the harness.
  const scan = (page: Page) =>
    new AxeBuilder({ page }).include('[data-testid="example"]').analyze();

  test("has no axe violations in light and dark themes, inline and tile", async ({ page }) => {
    const cases: Record<string, string>[] = [
      { theme: "light", layout: "inline" },
      { theme: "dark", layout: "inline" },
      { theme: "light", layout: "tile" },
      { theme: "dark", layout: "tile", width: "320" },
    ];
    for (const params of cases) {
      await gotoExample(page, params);
      const { violations } = await scan(page);
      expect(violations, JSON.stringify(params)).toEqual([]);
    }
  });
});

test.describe("Score Delta docs page", () => {
  test("shows every state and says the numbers are invented", async ({ page }) => {
    await page.goto("/docs/score-delta");
    await expect(page.getByText(/not benchmark results/).first()).toBeVisible();
    await expect(page.getByText("Relative change unavailable (zero baseline)", { exact: true })).toBeVisible();
    await expect(page.getByText("No baseline", { exact: true }).first()).toBeVisible();
  });

  for (const scheme of ["light", "dark"] as const) {
    test(`has no axe violations in the ${scheme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto("/docs/score-delta");
      await expect(page.getByRole("heading", { name: "Example" })).toBeVisible();

      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations).toEqual([]);
    });
  }
});
