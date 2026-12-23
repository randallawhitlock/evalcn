import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
test.beforeEach(async ({ page }) => {
  if (process.env.VARIANT === "mask") await page.addInitScript(() => {
    for (const n of Object.getOwnPropertyNames(Element.prototype)) if (/^aria\w+Elements$/.test(n)) delete (Element.prototype as unknown as Record<string, unknown>)[n];
  });
});
for (const route of ["pairwise-compare-list", "rubric-scorer", "rubric-builder?start=existing"]) {
  test(`AXE ${route}`, async ({ page }) => {
    await page.goto(`/examples/${route}`);
    await expect(page.getByTestId("example-container")).toHaveAttribute("data-hydrated", "true");
    await new AxeBuilder({ page }).include('[data-testid="example"]').analyze();
  });
}
