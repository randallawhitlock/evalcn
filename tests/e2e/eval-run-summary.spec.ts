import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Same Firefox axe precaution as tests/e2e/eval-matrix.spec.ts.
const FIREFOX_AXE_CRASH = "axe crashes Firefox's content process on this page";

async function gotoExample(page: Page, params: Record<string, string> = {}) {
  const query = new URLSearchParams(params).toString();
  await page.goto(`/examples/eval-run-summary${query ? `?${query}` : ""}`);
  await expect(page.getByTestId("example-container")).toHaveAttribute("data-hydrated", "true");
}

const VERDICTS = /\b(better|worse|higher|lower|unchanged)\b/;

async function noSidewaysScroll(page: Page) {
  const widths = await page.evaluate(() => ({
    document: document.scrollingElement?.scrollWidth ?? 0,
    viewport: window.innerWidth,
    container: (() => {
      const el = document.querySelector('[data-testid="example-container"]');
      return el ? el.scrollWidth - el.clientWidth : 0;
    })(),
  }));
  expect(widths.document).toBeLessThanOrEqual(widths.viewport);
  expect(widths.container).toBeLessThanOrEqual(0);
}

test.describe("Eval Run Summary", () => {
  test("reads the summary at 320px with no sideways scroll, and tabs past it without stopping", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await gotoExample(page, { baseline: "1", width: "320" });

    const summary = page.getByRole("region", { name: "Synthetic support-ticket run" });
    await expect(summary.getByText("Errored cases count as failed. 30 skipped cases are not counted.")).toBeVisible();
    await expect(summary.getByText("Same dataset: synthetic-support-tickets-v2.")).toBeVisible();
    await expect(
      summary.getByText("Run 2026-12-12 has 1,240 cases and Run 2026-11-28 has 1,200, so the figures cover different cases."),
    ).toBeVisible();
    await expect(summary.getByRole("group", { name: "Pass rate" })).toContainText("better");
    await expect(summary.getByRole("group", { name: "Accuracy" })).toContainText("better");
    await expect(summary.getByRole("group", { name: "Helpfulness" })).toContainText("unchanged");
    await expect(summary.getByRole("group", { name: "Duration per case" })).toContainText("better");
    await expect(summary.getByRole("group", { name: "Cost per 1,000 cases" })).toContainText("worse");
    await expect(summary.getByText("Toxicity flags: 2.0%")).toBeVisible();
    await noSidewaysScroll(page);

    // Long labels and units wrap, they don't push the container wider.
    const long = summary.getByRole("group", { name: /Median time to first token/ });
    await expect(long).toBeVisible();

    await page.getByRole("button", { name: "Before the summary" }).focus();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "After the summary" })).toBeFocused();
  });

  test("keeps every count label whole at 384px", async ({ page }) => {
    // Wider than the container, so page padding can't shrink it below the 384px breakpoint.
    await page.setViewportSize({ width: 600, height: 800 });
    await gotoExample(page, { baseline: "1", width: "384" });
    for (const name of ["Cases", "Passed", "Failed", "Errored", "Skipped"]) {
      const term = page.getByRole("term").filter({ hasText: new RegExp(`^${name}$`) });
      const box = await term.boundingBox();
      const lineHeight = await term.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight));
      expect(box, name).not.toBeNull();
      expect(box!.height, name).toBeLessThanOrEqual(lineHeight * 1.5);
    }
    await noSidewaysScroll(page);
  });

  test("switching the errored policy changes the pass rate and its formula line", async ({ page }) => {
    await gotoExample(page, { errored: "fail" });
    const passRate = page.getByRole("group", { name: "Pass rate" });
    await expect(passRate).toContainText("83.6%");
    await expect(page.getByText("Errored cases count as failed.")).toBeVisible();

    await gotoExample(page, { errored: "exclude" });
    await expect(passRate).toContainText("87.1%");
    await expect(passRate).not.toContainText("83.6%");
    await expect(page.getByText("Errored cases are left out. 30 skipped cases are not counted.")).toBeVisible();
  });

  test("compares nothing across different datasets", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await gotoExample(page, { dataset: "different", width: "320" });
    await expect(
      page.getByText("Different datasets: this run used synthetic-support-tickets-v2, the baseline synthetic-support-tickets-v3."),
    ).toBeVisible();
    for (const name of ["Pass rate", "Accuracy", "Duration per case", /Median time to first token/]) {
      const tile = page.getByRole("group", { name });
      await expect(tile).toContainText("Not compared: the runs used different datasets.");
      expect(await tile.innerText()).not.toMatch(VERDICTS);
    }
    await noSidewaysScroll(page);

    await gotoExample(page, { dataset: "unconfirmed" });
    await expect(page.getByText("Dataset match not confirmed.")).toBeVisible();
    await expect(page.getByRole("group", { name: "Accuracy" })).toContainText("better");
  });

  test("says there's no baseline once, and has nothing to operate", async ({ page }) => {
    await gotoExample(page, { baseline: "0" });
    await expect(page.getByText("No baseline run to compare with.")).toHaveCount(1);
    await expect(page.getByRole("group", { name: "Pass rate" })).toContainText("No baseline");
    for (let i = 0; i < 3; i += 1) {
      await page.keyboard.press("Tab");
      const inside = await page.evaluate(() => {
        const active = document.activeElement;
        return active !== null && active.closest("section") !== null;
      });
      expect(inside).toBe(false);
    }
  });

  // All axe rules, including color-contrast, scoped to the harness.
  const scan = (page: Page) => new AxeBuilder({ page }).include('[data-testid="example"]').analyze();

  test("has no axe violations in light and dark themes", async ({ page, browserName }) => {
    test.skip(browserName === "firefox" && process.env.EVALCN_E2E_FIREFOX_AXE !== "1", FIREFOX_AXE_CRASH);

    const cases: Record<string, string>[] = [
      { theme: "light", baseline: "1" },
      { theme: "dark", baseline: "1" },
      { theme: "light", baseline: "1", dataset: "different", width: "320" },
      { theme: "dark", baseline: "1", dataset: "different", width: "320" },
      { theme: "dark", baseline: "0", errored: "exclude" },
    ];
    for (const params of cases) {
      await gotoExample(page, params);
      const { violations } = await scan(page);
      expect(violations, JSON.stringify(params)).toEqual([]);
    }
  });
});

test.describe("Eval Run Summary docs page", () => {
  test("shows every state and says the numbers are invented", async ({ page }) => {
    await page.goto("/docs/eval-run-summary");
    await expect(page.getByText(/not benchmark results/).first()).toBeVisible();
    await expect(
      page.getByText("Not compared: this run measures Latency in ms, the baseline in s.", { exact: true }),
    ).toBeVisible();
    await expect(page.getByText("No case counts", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("No cases ran", { exact: true }).first()).toBeVisible();
  });

  for (const scheme of ["light", "dark"] as const) {
    test(`has no axe violations in the ${scheme} theme`, async ({ page, browserName }) => {
      test.skip(browserName === "firefox" && process.env.EVALCN_E2E_FIREFOX_AXE !== "1", FIREFOX_AXE_CRASH);
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto("/docs/eval-run-summary");
      await expect(page.getByRole("heading", { name: "Example" })).toBeVisible();

      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations).toEqual([]);
    });
  }
});
