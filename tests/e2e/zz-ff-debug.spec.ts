import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Temporary: isolates the Firefox crash on the list page. Not for merge.
async function gotoList(page: Page) {
  page.on("crash", () => console.log(`CRASH in ${test.info().title}`));
  await page.goto("/examples/pairwise-compare-list?theme=light");
  await expect(page.getByTestId("example-container")).toHaveAttribute("data-hydrated", "true");
}
const tone = (page: Page) =>
  page.getByRole("form", { name: "Comparisons" }).getByRole("group", { name: "Tone (optional)", exact: true }).first().getByRole("radio", { name: "Prefer A", exact: true });
async function split(page: Page) {
  const h = '[data-testid="example"]';
  await new AxeBuilder({ page }).include(h).withRules(["color-contrast"]).analyze();
  await new AxeBuilder({ page }).include(h).disableRules(["color-contrast"]).analyze();
}
async function strip(page: Page, needle: string) {
  const n = await page.evaluate((needle) => {
    let removed = 0;
    const walk = (list: CSSRuleList, owner: CSSStyleSheet | CSSGroupingRule) => {
      for (let i = list.length - 1; i >= 0; i--) {
        const r = list[i];
        if (r instanceof CSSStyleRule && r.selectorText.includes(needle)) { owner.deleteRule(i); removed++; }
        else if (r instanceof CSSContainerRule && needle === "@container") { owner.deleteRule(i); removed++; }
        else if ("cssRules" in r && (r as CSSGroupingRule).cssRules) walk((r as CSSGroupingRule).cssRules, r as CSSGroupingRule);
      }
    };
    for (const s of Array.from(document.styleSheets)) { try { walk(s.cssRules, s); } catch {} }
    return removed;
  }, needle);
  console.log(`${test.info().title}: removed ${n} rules`);
}
const full = (page: Page, slim: boolean) => {
  const b = new AxeBuilder({ page }).include('[data-testid="example"]');
  return (slim ? b.options({ resultTypes: ["violations"] }) : b).analyze();
};
test("V0 slim results x2 then check", async ({ page }) => { await gotoList(page); await full(page, true); await full(page, true); await tone(page).check(); });
test("V1 default results x2 then check", async ({ page }) => { await gotoList(page); await full(page, false); await full(page, false); await tone(page).check(); });

async function failSubmit(page: Page) {
  await gotoList(page);
  await tone(page).check();
  await page.getByRole("button", { name: "Submit all" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
}
const SUM = '[data-testid="example"] form div.border-destructive';
const ax = (page: Page) => new AxeBuilder({ page }).include('[data-testid="example"]');
test("X0 after submit full", async ({ page }) => { await failSubmit(page); await ax(page).analyze(); });
test("X1 after submit, summary excluded", async ({ page }) => { await failSubmit(page); await ax(page).exclude(SUM).analyze(); });
test("X2 after submit, summary only", async ({ page }) => { await failSubmit(page); await new AxeBuilder({ page }).include(SUM).analyze(); });
test("X3 after submit, no link-in-text-block", async ({ page }) => { await failSubmit(page); await ax(page).disableRules(["link-in-text-block"]).analyze(); });
test("X4 after submit, no skip-link", async ({ page }) => { await failSubmit(page); await ax(page).disableRules(["skip-link"]).analyze(); });
test("X5 after submit, no color-contrast", async ({ page }) => { await failSubmit(page); await ax(page).disableRules(["color-contrast"]).analyze(); });
