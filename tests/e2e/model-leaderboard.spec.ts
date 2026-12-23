import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

// Precaution carried over from tests/e2e/review-queue.spec.ts, where axe
// crashes Firefox's content process on some pages. It has not been verified
// for this page. Chromium and WebKit run the axe test; Firefox runs every
// other test, and skips it unless EVALCN_E2E_FIREFOX_AXE=1 is set.
const FIREFOX_AXE_CRASH = "axe crashes Firefox's content process on this page";

async function gotoExample(page: Page, params: Record<string, string> = {}) {
  const query = new URLSearchParams(params).toString();
  await page.goto(`/examples/model-leaderboard${query ? `?${query}` : ""}`);
  // Interact only after React has hydrated the controlled state.
  await expect(page.getByTestId("example-container")).toHaveAttribute(
    "data-hydrated",
    "true"
  );
}

async function isFocused(locator: Locator) {
  return locator.evaluate((element) => element === document.activeElement);
}

async function tabTo(page: Page, target: Locator, forward = true) {
  for (let presses = 0; presses < 8 && !(await isFocused(target)); presses++) {
    await page.keyboard.press(forward ? "Tab" : "Shift+Tab");
  }
  await expect(target).toBeFocused();
}

/** Each body row's rank cell text and row header text, in display order. */
async function readRows(page: Page) {
  return page.locator("tbody tr").evaluateAll((rows) =>
    rows.map((row) => ({
      rank: row.querySelector("td")?.textContent?.trim() ?? "",
      label: row.querySelector("th")?.textContent?.trim() ?? "",
    }))
  );
}

test.describe("Model Leaderboard", () => {
  test("sorts from the keyboard without changing ranks", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await gotoExample(page, { sort: "1", plot: "1", width: "320" });

    const table = page.getByRole("table");
    const latencyHeader = table.getByRole("columnheader", { name: /^Latency/ });
    const latencyButton = latencyHeader.getByRole("button");
    const rankButton = table
      .getByRole("columnheader", { name: /^Rank/ })
      .getByRole("button");

    // Rank order to start with.
    expect((await readRows(page)).map((row) => row.label)).toEqual([
      "Model A",
      "Model B",
      "Model C",
      "Model D",
      "Model E",
    ]);

    await tabTo(page, latencyButton);
    await page.keyboard.press("Enter");
    await expect(latencyHeader).toHaveAttribute("aria-sort", "ascending");

    // Fastest first, the entry with no latency last, and every rank cell
    // still reads the rank the consumer gave it.
    expect(await readRows(page)).toEqual([
      { rank: "4", label: "Model D" },
      { rank: "2, tied", label: "Model B" },
      { rank: "1", label: "Model A" },
      { rank: "2, tied", label: "Model C" },
      { rank: "5", label: "Model E" },
    ]);

    // Rank comes before the metrics in tab order, so go back with Shift+Tab.
    await tabTo(page, rankButton, false);
    await page.keyboard.press("Enter");
    await expect(
      table.getByRole("columnheader", { name: /^Rank/ })
    ).toHaveAttribute("aria-sort", "ascending");
    await expect(latencyHeader).toHaveAttribute("aria-sort", "none");
    expect((await readRows(page)).map((row) => row.label)).toEqual([
      "Model A",
      "Model B",
      "Model C",
      "Model D",
      "Model E",
    ]);

    // The table scrolls inside its container; the page does not.
    const widths = await page.evaluate(() => ({
      document: document.documentElement.scrollWidth,
      viewport: window.innerWidth,
    }));
    expect(widths.document).toBeLessThanOrEqual(widths.viewport);
    const region = page.getByRole("region", { name: "Synthetic standings" });
    const overflow = await region.evaluate((element) => ({
      scroll: element.scrollWidth,
      client: element.clientWidth,
    }));
    expect(overflow.scroll).toBeGreaterThan(overflow.client);
  });

  test("keeps the focused header button inside the scroll region at 320px", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await gotoExample(page, { sort: "1", plot: "1", width: "320" });

    const latencyButton = page
      .getByRole("table")
      .getByRole("columnheader", { name: /^Latency/ })
      .getByRole("button");
    await tabTo(page, latencyButton);

    const region = page.getByRole("region", { name: "Synthetic standings" });
    const [button, box] = await Promise.all([
      latencyButton.boundingBox(),
      region.boundingBox(),
    ]);
    if (!button || !box) throw new Error("A box has no layout.");

    expect(button.x).toBeGreaterThanOrEqual(box.x - 0.5);
    expect(button.x + button.width).toBeLessThanOrEqual(box.x + box.width + 0.5);
  });

  test("reads ties, rank change, missing intervals and differing sample counts as text", async ({
    page,
  }) => {
    await gotoExample(page, { plot: "1" });

    const table = page.getByRole("table");
    expect((await readRows(page)).map((row) => row.rank)).toEqual([
      "1",
      "2, tied",
      "2, tied",
      "4",
      "5",
    ]);

    const rowOf = (name: string) =>
      table.getByRole("row").filter({ has: page.getByRole("rowheader", { name }) });

    await expect(rowOf("Model A")).toContainText("Up 1");
    await expect(rowOf("Model B")).toContainText("Down 1");
    await expect(rowOf("Model C")).toContainText("No change");
    await expect(rowOf("Model D")).toContainText("New");
    await expect(rowOf("Model E")).toContainText("Not known");

    // Model D has a win rate but no interval; Model E has no latency.
    await expect(rowOf("Model D")).toContainText("58.3%");
    await expect(rowOf("Model D")).toContainText("No interval");
    await expect(rowOf("Model A")).toContainText("(75.1% to 81.7%)");
    await expect(rowOf("Model E")).toContainText("No result");

    // Sample counts are per row, and the differences are said out loud.
    await expect(rowOf("Model A").getByRole("cell").nth(-2)).toHaveText("500");
    await expect(rowOf("Model D").getByRole("cell").nth(-2)).toHaveText("180");
    await expect(rowOf("Model E").getByRole("cell").nth(-2)).toHaveText(
      "No count"
    );
    await expect(page.getByText("Sample counts differ, from 180 to 500 per model.")).toBeVisible();
    await expect(page.getByText("1 model has no sample count.")).toBeVisible();

    // The interval plot is decoration; its numbers are already in the table.
    await expect(table.locator("svg")).toHaveCount(5);
    await expect(table.locator("svg[aria-hidden='true']")).toHaveCount(5);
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
      { theme: "light", sort: "1", plot: "1" },
      { theme: "dark", sort: "1", plot: "1", width: "320" },
    ];
    for (const params of cases) {
      await gotoExample(page, params);
      const { violations } = await scan(page);
      expect(violations, JSON.stringify(params)).toEqual([]);
    }
  });
});
