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
test("R0 baseline split then check", async ({ page }) => { await gotoList(page); await split(page); await tone(page).check(); });
test("R1 no :has rules", async ({ page }) => { await gotoList(page); await strip(page, ":has("); await split(page); await tone(page).check(); });
test("R2 no @container rules", async ({ page }) => { await gotoList(page); await strip(page, "@container"); await split(page); await tone(page).check(); });
test("R3 no :focus-visible", async ({ page }) => { await gotoList(page); await strip(page, ":focus-visible"); await split(page); await tone(page).check(); });
test("R4 split, wait, check", async ({ page }) => { await gotoList(page); await split(page); await page.waitForTimeout(1000); await tone(page).check(); });
test("R5 split then locator count only", async ({ page }) => { await gotoList(page); await split(page); await expect(tone(page)).toHaveCount(1); });
