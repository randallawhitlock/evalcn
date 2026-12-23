import { expect, test, type Page } from "@playwright/test";
async function load(page: Page) {
  await page.goto("/examples/review-queue");
  await expect(page.getByTestId("example-container")).toHaveAttribute("data-hydrated", "true");
}
const some = (all: Element[]) => all.some((e) => e === document.activeElement);
const region = (page: Page, name: RegExp | string) => page.getByRole("region", { name });
test("M1 region loose, length", async ({ page }) => { await load(page); await region(page, /Item \d/).evaluateAll((a) => a.length); });
test("M2 region loose, some", async ({ page }) => { await load(page); await region(page, /Item \d/).evaluateAll(some); });
test("M3 visible first, region loose, length", async ({ page }) => { await load(page); await expect(region(page, "Item 1 of 6")).toBeVisible(); await region(page, /Item \d/).evaluateAll((a) => a.length); });
test("M4 region no match, length", async ({ page }) => { await load(page); await region(page, "zzz").evaluateAll((a) => a.length); });
test("M5 heading by role, some", async ({ page }) => { await load(page); await page.getByRole("heading").evaluateAll(some); });
test("M6 region no name, length", async ({ page }) => { await load(page); await page.getByRole("region").evaluateAll((a) => a.length); });
test("M7 visible first, css evaluateAll", async ({ page }) => { await load(page); await expect(region(page, "Item 1 of 6")).toBeVisible(); await page.locator("section").evaluateAll((a) => a.length); });
test("M8 count twice", async ({ page }) => { await load(page); await region(page, /Item \d/).count(); await region(page, /Item \d/).count(); });
test("M9 blank page region, length", async ({ page }) => { await page.setContent('<section aria-label="Item 1"><p>x</p></section>'); await page.getByRole("region").evaluateAll((a) => a.length); });
test("M10 blank page region, some", async ({ page }) => { await page.setContent('<section aria-label="Item 1"><p>x</p></section>'); await page.getByRole("region").evaluateAll(some); });
test("M11 blank page no region, length", async ({ page }) => { await page.setContent('<p>x</p>'); await page.getByRole("region").evaluateAll((a) => a.length); });
test("M12 region count shown", async ({ page }) => { await load(page); console.log("[diag] anchored", await region(page, /^Item \d+ of \d+$/).count(), "loose", await region(page, /Item \d/).count()); });
