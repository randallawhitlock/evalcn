import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Precaution carried over from tests/e2e/review-queue.spec.ts, where axe
// crashes Firefox's content process on some pages. It has not been verified
// for this page. Chromium and WebKit run the axe test; Firefox runs every
// other test, and skips it unless EVALCN_E2E_FIREFOX_AXE=1 is set.
const FIREFOX_AXE_CRASH = "axe crashes Firefox's content process on this page";

async function gotoExample(page: Page, params: Record<string, string> = {}) {
  const query = new URLSearchParams(params).toString();
  await page.goto(`/examples/expected-actual${query ? `?${query}` : ""}`);
  // Interact only after React has hydrated.
  await expect(page.getByTestId("example-container")).toHaveAttribute(
    "data-hydrated",
    "true"
  );
}

async function pageOverflow(page: Page) {
  return page.evaluate(() => ({
    document: document.documentElement.scrollWidth,
    viewport: window.innerWidth,
  }));
}

test.describe("Expected / Actual", () => {
  test("shows and hides matching fields from the keyboard alone at 320px", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await gotoExample(page, { fixture: "invoice", width: "320" });

    const rows = page.locator("tbody tr");
    const differencesOnly = await rows.count();
    // The invoice has one different, one missing and one not expected field.
    expect(differencesOnly).toBe(3);

    // The first Tab stop is the toggle.
    const toggle = page.getByRole("button", { name: /^Show matching fields/ });
    await page.keyboard.press("Tab");
    await expect(toggle).toBeFocused();
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    // A 44px touch target, like the other buttons in the registry.
    expect((await toggle.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);

    await page.keyboard.press("Space");
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(await rows.count()).toBeGreaterThan(differencesOnly);
    await expect(page.getByRole("cell", { name: "Match", exact: true }).first()).toBeVisible();

    await page.keyboard.press("Enter");
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await expect(rows).toHaveCount(differencesOnly);

    // Turn them back on so the scroll region is wide, then Tab into it.
    await page.keyboard.press("Enter");
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Tab");
    const region = page.getByRole("region", { name: "Synthetic invoice" });
    // No evaluateAll on a region locator: it crashes Firefox.
    expect(await region.and(page.locator(":focus")).count()).toBe(1);

    const scrollLeft = () => region.evaluate((element) => element.scrollLeft);
    expect(await scrollLeft()).toBe(0);
    await page.keyboard.press("ArrowRight");
    await expect.poll(scrollLeft).toBeGreaterThan(0);

    // The sticky Field column stays inside the region's visible box.
    const rowHeader = page.locator("tbody tr").first().locator("th");
    const [header, box] = await Promise.all([
      rowHeader.boundingBox(),
      region.boundingBox(),
    ]);
    if (!header || !box) throw new Error("A box has no layout.");
    expect(header.x).toBeGreaterThanOrEqual(box.x - 0.5);
    expect(header.x + header.width).toBeLessThanOrEqual(box.x + box.width + 0.5);
    // It sticks to the left edge instead of scrolling away with the rest.
    expect(header.x).toBeLessThanOrEqual(box.x + 1);

    // The table scrolls inside its container; the page does not.
    const widths = await pageOverflow(page);
    expect(widths.document).toBeLessThanOrEqual(widths.viewport);
  });

  test("wraps a long value without widening the page", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await gotoExample(page, { fixture: "long-text", width: "320" });

    await expect(page.getByText("more characters not shown")).toHaveCount(0);
    const widths = await pageOverflow(page);
    expect(widths.document).toBeLessThanOrEqual(widths.viewport);
  });

  test("wraps long compact values that have no spaces", async ({ page }) => {
    // A 620-character hex digest and a compact integer array of about 600
    // characters have no break opportunities. Without overflow-wrap:anywhere
    // on the value, measured at 320px, the table is about 9,700px wide. With
    // it, the table needs the two 10rem value columns, the Field and Result
    // columns and padding. 900px sits well above that and far below 9,700.
    await page.setViewportSize({ width: 320, height: 800 });
    await gotoExample(page, { fixture: "long-compact", width: "320" });

    const tableWidth = await page
      .getByRole("table")
      .evaluate((element) => element.scrollWidth);
    expect(tableWidth).toBeLessThan(900);

    await expect(page.getByText("more characters not shown")).toHaveCount(0);
    const widths = await pageOverflow(page);
    expect(widths.document).toBeLessThanOrEqual(widths.viewport);
  });

  test("keeps the Field column bounded when a path has no break opportunity", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await gotoExample(page, { fixture: "long-compact", width: "320" });
    // A 60-character path with no break opportunity must not push every value
    // out of view: the Field column stays inside the scroll region and a value
    // cell still shows beside it.
    const region = page.getByRole("region", { name: "Synthetic long compact values" });
    const box = await region.boundingBox();
    if (!box) throw new Error("The region has no layout.");
    const fieldCells = page.locator("thead th:first-child, tbody th");
    const fieldCount = await fieldCells.count();
    expect(fieldCount).toBeGreaterThan(1);
    for (let index = 0; index < fieldCount; index += 1) {
      const cell = await fieldCells.nth(index).boundingBox();
      if (!cell) throw new Error("A Field cell has no layout.");
      expect(cell.x).toBeGreaterThanOrEqual(box.x - 0.5);
      expect(cell.x + cell.width).toBeLessThanOrEqual(box.x + box.width + 0.5);
    }
    const column = await page.locator("tbody th").first().boundingBox();
    const value = await page.locator("tbody tr").first().locator("td").first().boundingBox();
    if (!column || !value) throw new Error("A cell has no layout.");
    const visibleWidth = Math.min(value.x + value.width, box.x + box.width) - Math.max(value.x, column.x + column.width);
    expect(visibleWidth).toBeGreaterThan(0);
  });

  test("caps rows and truncates values, and says so in text", async ({ page }) => {
    await gotoExample(page, { fixture: "many-rows" });
    await expect(page.locator("tbody tr")).toHaveCount(500);
    await expect(page.getByText("Showing the first 500 of 2,340 rows.")).toBeVisible();

    await gotoExample(page, { fixture: "truncated" });
    const cells = page.locator("tbody tr").first().getByRole("cell");
    await expect(cells).toHaveCount(3);
    await expect(cells.nth(2)).toContainText("Different");
    const cut = "… 1,002 more characters not shown";
    await expect(cells.nth(0)).toContainText(cut);
    await expect(cells.nth(1)).toContainText(cut);
  });

  // All axe rules, including color-contrast, scoped to the harness.
  const scan = (page: Page) =>
    new AxeBuilder({ page }).include('[data-testid="example"]').analyze();

  test("has no axe violations in light and dark themes", async ({
    page,
    browserName,
  }) => {
    test.skip(
      browserName === "firefox" && process.env.EVALCN_E2E_FIREFOX_AXE !== "1",
      FIREFOX_AXE_CRASH
    );

    // The invoice has tinted non-matching rows. matches=1 adds the match rows
    // and the toggle's pressed state.
    const cases: Record<string, string>[] = [
      { fixture: "invoice", theme: "light" },
      { fixture: "invoice", theme: "dark" },
      { fixture: "invoice", theme: "light", matches: "1" },
      { fixture: "invoice", theme: "dark", matches: "1" },
      { fixture: "long-compact", theme: "dark", width: "320" },
    ];
    for (const params of cases) {
      await gotoExample(page, params);
      const { violations } = await scan(page);
      expect(violations, JSON.stringify(params)).toEqual([]);
    }
  });
});

test.describe("Expected / Actual docs page", () => {
  test("shows the states and says the values are invented", async ({ page }) => {
    await page.goto("/docs/expected-actual");
    await expect(page.getByText(/not real model output or benchmark results/).first()).toBeVisible();
    await expect(page.getByText("Every field matches.", { exact: true })).toBeVisible();
    await expect(page.getByRole("alert").filter({ hasText: "Too large to compare here" })).toBeVisible();
    await expect(page.getByText(/Showing the first 3 of/)).toBeVisible();
  });

  for (const scheme of ["light", "dark"] as const) {
    test(`has no axe violations in the ${scheme} theme`, async ({ page, browserName }) => {
      test.skip(browserName === "firefox" && process.env.EVALCN_E2E_FIREFOX_AXE !== "1", FIREFOX_AXE_CRASH);
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto("/docs/expected-actual");
      await expect(page.getByRole("heading", { name: "Example" })).toBeVisible();

      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations).toEqual([]);
    });
  }
});
