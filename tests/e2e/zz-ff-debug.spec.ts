import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Temporary: isolates the Firefox crash on the list page. Not for merge.
async function gotoList(page: Page) {
  page.on("crash", () => console.log(`CRASH in ${test.info().title}`));
  await page.goto("/examples/pairwise-compare-list");
  await expect(page.getByTestId("example-container")).toHaveAttribute("data-hydrated", "true");
}
const tone = (page: Page) =>
  page.getByRole("form", { name: "Comparisons" }).getByRole("group", { name: "Tone (optional)", exact: true }).first().getByRole("radio", { name: "Prefer A", exact: true });
const scan = (page: Page, rules?: string[]) => {
  const b = new AxeBuilder({ page }).include('[data-testid="example"]');
  return (rules ? b.disableRules(rules) : b).analyze();
};

test("A: check only", async ({ page }) => { await gotoList(page); await tone(page).check(); });
test("B: full scan then check", async ({ page }) => { await gotoList(page); await scan(page); await tone(page).check(); });
test("C: scan without color-contrast then check", async ({ page }) => { await gotoList(page); await scan(page, ["color-contrast"]); await tone(page).check(); });
test("D: full scan then click", async ({ page }) => { await gotoList(page); await scan(page); await tone(page).click(); });
test("E: full scan then keyboard", async ({ page }) => { await gotoList(page); await scan(page); await tone(page).focus(); await page.keyboard.press("Space"); });
test("F: full scan then reload then check", async ({ page }) => { await gotoList(page); await scan(page); await page.reload(); await tone(page).check(); });
test("G: check then full scan", async ({ page }) => { await gotoList(page); await tone(page).check(); await scan(page); await expect(tone(page)).toBeChecked(); });
test("H: scan only region then check", async ({ page }) => { await gotoList(page); await scan(page, ["region","landmark-unique","color-contrast-enhanced"]); await tone(page).check(); });
test("S: single-pair page full scan x2", async ({ page }) => {
  page.on("crash", () => console.log(`CRASH in ${test.info().title}`));
  await page.goto("/examples/pairwise-compare?diff=1");
  await expect(page.getByTestId("example-container")).toHaveAttribute("data-hydrated", "true");
  await new AxeBuilder({ page }).include('[data-testid="example"]').analyze();
  await new AxeBuilder({ page }).include('[data-testid="example"]').analyze();
});
test("L: list page full scan x2", async ({ page }) => { await gotoList(page); await scan(page); await scan(page); });
test("N: list page scan, no diff marks rules only", async ({ page }) => { await gotoList(page); await scan(page, ["color-contrast"]); await scan(page, ["color-contrast"]); });
const cc = (page: Page, sel: string) => new AxeBuilder({ page }).include(sel).withRules(["color-contrast"]).analyze();
for (const [name, sel] of [
  ["P1", '[data-testid="example"] section:nth-of-type(1)'],
  ["marks", '[data-slot="pairwise-compare-responses"]'],
  ["prefs", '[data-slot="pairwise-compare-preferences"]'],
  ["rationale", '[data-slot="pairwise-compare-rationale"]'],
  ["whole-cc", '[data-testid="example"]'],
] as const) {
  test(`CC ${name}`, async ({ page }) => { await gotoList(page); await cc(page, sel); await cc(page, sel); });
}
