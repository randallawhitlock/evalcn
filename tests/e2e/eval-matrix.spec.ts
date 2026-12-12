import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

// Precaution carried over from tests/e2e/review-queue.spec.ts, where axe
// crashes Firefox's content process on some pages. It has not been verified
// for this page. Chromium and WebKit run the axe test; Firefox runs every
// other test, and skips it unless EVALCN_E2E_FIREFOX_AXE=1 is set.
const FIREFOX_AXE_CRASH = "axe crashes Firefox's content process on this page";

async function gotoExample(page: Page, params: Record<string, string> = {}) {
  const query = new URLSearchParams(params).toString();
  await page.goto(`/examples/eval-matrix${query ? `?${query}` : ""}`);
  // Interact only after React has hydrated the controlled state.
  await expect(page.getByTestId("example-container")).toHaveAttribute(
    "data-hydrated",
    "true"
  );
}

async function isFocused(locator: Locator) {
  return locator.evaluate((element) => element === document.activeElement);
}

function cell(page: Page, name: RegExp): Locator {
  return page.getByRole("table").getByRole("button", { name });
}

test.describe("Eval Matrix", () => {
  test("selects cells from the keyboard alone", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await gotoExample(page, { select: "1", width: "320" });

    // One Tab reaches the table: only one cell is a tab stop.
    await page.keyboard.press("Tab");
    await expect(cell(page, /^Model A, Accuracy: 0\.91/)).toBeFocused();

    await page.keyboard.press("ArrowRight");
    await expect(cell(page, /^Model A, Latency: 640 ms/)).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(cell(page, /^Model B, Latency: 520 ms/)).toBeFocused();
    await page.keyboard.press("End");
    await expect(cell(page, /^Model B, Refusal rate: 5\.0%/)).toBeFocused();

    await page.keyboard.press("Enter");
    await expect(page.getByTestId("selected-cell")).toHaveText(
      "model-b / refusal-rate"
    );
    await expect(cell(page, /^Model B, Refusal rate/)).toHaveAttribute(
      "aria-current",
      "true"
    );

    // Missing values are text, and the arrow keys skip them: Model C has no
    // refusal rate, so ArrowDown lands on Model D.
    await expect(page.getByRole("table")).toContainText("No result");
    await expect(cell(page, /^Model C, Refusal rate/)).toHaveCount(0);
    await page.keyboard.press("ArrowDown");
    await expect(cell(page, /^Model D, Refusal rate: 8\.0%/)).toBeFocused();

    // The table scrolls inside its container; the page does not.
    const widths = await page.evaluate(() => ({
      document: document.documentElement.scrollWidth,
      viewport: window.innerWidth,
    }));
    expect(widths.document).toBeLessThanOrEqual(widths.viewport);
  });

  test("doesn't make the page scroll sideways at 320px before the table scrolls", async ({
    page,
  }) => {
    // Each cell button carries a visually hidden name. Positioned against the
    // page instead of the scroll container, the names in the far columns
    // widened the page even though the table itself scrolled. Sorting widens
    // the header enough for the last column to start past 320px.
    await page.setViewportSize({ width: 320, height: 800 });
    await gotoExample(page, { select: "1", sort: "1", width: "320" });

    const widths = await page.evaluate(() => ({
      document: document.documentElement.scrollWidth,
      viewport: window.innerWidth,
    }));
    expect(widths.document).toBeLessThanOrEqual(widths.viewport);
  });

  test("names cell buttons exactly, with the threshold label after a plain comma", async ({
    page,
  }) => {
    await gotoExample(page, { select: "1" });
    for (const name of [
      "Model C, Accuracy: 0.76, Below target",
      "Model C, Latency: 910 ms, Too slow",
      "Model A, Accuracy: 0.91",
    ]) {
      await expect(page.getByRole("button", { name, exact: true })).toHaveCount(1);
    }
  });

  test("sorts from the keyboard with nulls last", async ({ page }) => {
    await gotoExample(page, { sort: "1" });

    const latencyHeader = page.getByRole("columnheader", { name: /^Latency/ });
    const latencyButton = latencyHeader.getByRole("button");
    await expect(latencyHeader).toHaveAttribute("aria-sort", "none");

    // Tab order: Accuracy, Latency, Refusal rate.
    for (let presses = 0; presses < 5 && !(await isFocused(latencyButton)); presses++) {
      await page.keyboard.press("Tab");
    }
    await expect(latencyButton).toBeFocused();
    await page.keyboard.press("Enter");

    await expect(latencyHeader).toHaveAttribute("aria-sort", "ascending");
    const rowLabels = page.locator("tbody tr th");
    await expect(rowLabels).toHaveCount(4);
    const order = (await rowLabels.allInnerTexts()).map((text) =>
      text.split("\n")[0].trim()
    );
    // Fastest first, and Model D (no latency) last.
    expect(order).toEqual(["Model B", "Model A", "Model C", "Model D"]);
  });

  test("keeps the focused sort button inside the scroll container at 320px", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await gotoExample(page, { sort: "1", width: "320" });

    const latencyButton = page
      .getByRole("columnheader", { name: /^Latency/ })
      .getByRole("button");
    for (let presses = 0; presses < 6 && !(await isFocused(latencyButton)); presses++) {
      await page.keyboard.press("Tab");
    }
    await expect(latencyButton).toBeFocused();

    const scroller = page.locator("[data-slot='eval-matrix'] > div").first();
    const [button, box] = await Promise.all([
      latencyButton.boundingBox(),
      scroller.boundingBox(),
    ]);
    if (!button || !box) throw new Error("A box has no layout.");

    expect(button.x).toBeGreaterThanOrEqual(box.x - 0.5);
    expect(button.x + button.width).toBeLessThanOrEqual(box.x + box.width + 0.5);
  });

  test("keeps the focused cell clear of the sticky row header at 320px", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await gotoExample(page, { select: "1", width: "320" });

    await page.keyboard.press("Tab");
    await page.keyboard.press("End");
    const focused = cell(page, /^Model A, Refusal rate/);
    await expect(focused).toBeFocused();

    const rowHeader = page.locator("tbody tr").first().locator("th");
    const scroller = page.locator("[data-slot='eval-matrix'] > div").first();
    const [button, header, box] = await Promise.all([
      focused.boundingBox(),
      rowHeader.boundingBox(),
      scroller.boundingBox(),
    ]);
    if (!button || !header || !box) throw new Error("A box has no layout.");

    expect(button.x).toBeGreaterThanOrEqual(header.x + header.width - 0.5);
    expect(button.x + button.width).toBeLessThanOrEqual(box.x + box.width + 0.5);
    expect(button.x).toBeGreaterThanOrEqual(box.x - 0.5);
  });

  test("moves focus to the new tab stop when the focused cell disappears", async ({
    page,
  }) => {
    await gotoExample(page, { select: "1", recover: "1" });

    await page.keyboard.press("Tab");
    await page.keyboard.press("ArrowRight");
    await expect(cell(page, /^Model A, Latency/)).toBeFocused();

    await page.evaluate(() => window.__evalMatrixClearFocusedCell?.());
    await expect(cell(page, /^Model A, Latency/)).toHaveCount(0);

    const landed = await page.evaluate(() => {
      const active = document.activeElement;
      return {
        isButtonInTable:
          active instanceof HTMLButtonElement && active.closest("table") !== null,
        tabIndex: active instanceof HTMLElement ? active.tabIndex : null,
        isBody: active === document.body,
      };
    });
    expect(landed.isBody).toBe(false);
    expect(landed.isButtonInTable).toBe(true);
    expect(landed.tabIndex).toBe(0);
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

    const cases: Record<string, string>[] = [
      { theme: "light" },
      { theme: "dark" },
      { theme: "light", sort: "1" },
      { theme: "dark", sort: "1", width: "320" },
    ];
    for (const params of cases) {
      await gotoExample(page, params);
      const { violations } = await scan(page);
      expect(violations, JSON.stringify(params)).toEqual([]);
    }
  });

  test("has no axe violations with selectable cells", async ({
    page,
    browserName,
  }) => {
    test.skip(
      browserName === "firefox" && process.env.EVALCN_E2E_FIREFOX_AXE !== "1",
      FIREFOX_AXE_CRASH
    );

    const cases: Record<string, string>[] = [
      { theme: "light", select: "1", sort: "1" },
      { theme: "dark", select: "1", sort: "1", width: "320" },
    ];
    for (const params of cases) {
      await gotoExample(page, params);
      const { violations } = await scan(page);
      expect(violations, JSON.stringify(params)).toEqual([]);
    }
  });
});

declare global {
  interface Window {
    __evalMatrixClearFocusedCell?: () => void;
  }
}
