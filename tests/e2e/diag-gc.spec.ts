import { expect, test, type Page } from "@playwright/test";
const mask = process.env.VARIANT === "mask";
test.beforeEach(async ({ page }) => {
  if (mask) await page.addInitScript(() => {
    for (const n of Object.getOwnPropertyNames(Element.prototype)) if (/^aria\w+Elements$/.test(n)) delete (Element.prototype as unknown as Record<string, unknown>)[n];
  });
});
const html = '<h2 id="h">Name</h2><section id="s" aria-labelledby="h"><p>x</p></section>';
const read = () => { const e = document.getElementById("s") as unknown as { ariaLabelledByElements?: Element[] }; return e.ariaLabelledByElements?.length ?? null; };
async function open(page: Page) { await page.goto("/examples/rubric-scorer"); await page.setContent(html); }
test("G1 same world, twice, no GC", async ({ page }) => { await open(page); console.log("[diag] value", await page.evaluate(read)); await page.evaluate(read); });
test("G2 same world, GC between", async ({ page }) => { await open(page); for (let i = 0; i < 5; i++) { await page.evaluate(read); await page.requestGC(); } await page.evaluate(read); });
test("G3 same world, GC between, element kept alive from JS", async ({ page }) => { await open(page); await page.evaluate(() => { (window as unknown as { keep: unknown }).keep = document.getElementById("s"); }); for (let i = 0; i < 5; i++) { await page.evaluate(read); await page.requestGC(); } await page.evaluate(read); });
test("G4 role query only, GC between", async ({ page }) => { await open(page); for (let i = 0; i < 5; i++) { await page.getByRole("region", { name: "Name" }).count(); await page.requestGC(); } });
test("G5 role query then evaluateAll", async ({ page }) => { await open(page); await expect(page.getByRole("region", { name: "Name" })).toBeVisible(); await page.getByRole("region", { name: "Name" }).evaluateAll((a) => a.length); });
