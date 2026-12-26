import { expect, test } from "@playwright/test";
async function open(page: import("@playwright/test").Page) {
  await page.setViewportSize({ width: 800, height: 400 });
  await page.goto("/examples/rubric-scorer?fixture=optional-number&after=slow");
  await expect(page.getByTestId("example-container")).toHaveAttribute("data-hydrated", "true");
  return page.getByRole("button", { name: "Submit scores" });
}
test("measure", async ({ page }) => {
  const submit = await open(page);
  const log = await submit.evaluate(async (el) => {
    const t0 = performance.now();
    (el as HTMLElement).focus();
    const now = window.scrollY;
    while (window.scrollY === 0 && performance.now() - t0 < 5000) await new Promise((r) => setTimeout(r, 1));
    return `sync=${now > 0} settled=${window.scrollY > 0} after=${Math.round(performance.now() - t0)}ms`;
  });
  console.log("DIAG " + log);
});
test("before", async ({ page }) => {
  const submit = await open(page);
  await submit.focus();
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
});
test("after", async ({ page }) => {
  const submit = await open(page);
  await submit.focus();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  await page.keyboard.press("Enter");
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(page.getByTestId("submitted")).not.toHaveText("null");
  await expect(submit).toBeFocused();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});
