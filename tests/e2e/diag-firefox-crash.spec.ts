// Throwaway diagnostic for the Firefox "Page crashed" in review-queue.spec.ts
// ("completes the whole queue with the keyboard alone"). Each probe loads the
// Review Queue example and runs one kind of query, so the run shows which
// query crashes Firefox's content process. Not for merging.
import { expect, test, type Page } from "@playwright/test";

async function load(page: Page) {
  page.on("crash", () => console.log(`[diag] crash during: ${test.info().title}`));
  page.on("console", (message) => {
    if (message.type() === "error") console.log(`[diag] console error: ${message.text()}`);
  });
  await page.goto("/examples/review-queue");
  await expect(page.getByTestId("example-container")).toHaveAttribute("data-hydrated", "true");
  await expect(page.getByRole("region", { name: "Item 1 of 6" })).toBeVisible();
}

const region = (page: Page) => page.getByRole("region", { name: /^Item \d+ of \d+$/ });
const isActive = (all: Element[]) => all.some((element) => element === document.activeElement);

test("P0 browser version", async ({ browser }) => {
  console.log(`[diag] browser ${browser.version()}`);
});

test("P1 replica: region(regex) >> radio, evaluateAll", async ({ page }) => {
  await load(page);
  expect(await region(page).getByRole("radio").evaluateAll(isActive)).toBe(false);
});

test("P2 replica after a 2s wait", async ({ page }) => {
  await load(page);
  await page.waitForTimeout(2000);
  expect(await region(page).getByRole("radio").evaluateAll(isActive)).toBe(false);
});

test("P3 region(regex) >> radio, count", async ({ page }) => {
  await load(page);
  expect(await region(page).getByRole("radio").count()).toBeGreaterThan(0);
});

test("P4 CSS radios, evaluateAll", async ({ page }) => {
  await load(page);
  expect(await page.locator("input[type=radio]").evaluateAll(isActive)).toBe(false);
});

test("P5 role radio (no region), evaluateAll", async ({ page }) => {
  await load(page);
  expect(await page.getByRole("radio").evaluateAll(isActive)).toBe(false);
});

test("P6 region(regex), count", async ({ page }) => {
  await load(page);
  expect(await region(page).count()).toBe(1);
});

test("P7 region(regex) >> radio(name), evaluateAll", async ({ page }) => {
  await load(page);
  expect(await region(page).getByRole("radio", { name: /^Prefer A/ }).evaluateAll(isActive)).toBe(false);
});

test("P8 plain page.evaluate over radios", async ({ page }) => {
  await load(page);
  const result = await page.evaluate(() =>
    [...document.querySelectorAll("input[type=radio]")].some((r) => r === document.activeElement),
  );
  expect(result).toBe(false);
});

test("P9 checkVisibility on every element", async ({ page }) => {
  await load(page);
  const count = await page.evaluate(() => {
    let visible = 0;
    for (const element of document.querySelectorAll("*")) {
      if (element.checkVisibility()) visible += 1;
    }
    return visible;
  });
  expect(count).toBeGreaterThan(0);
});

test("P10 checkVisibility inside the closed details list", async ({ page }) => {
  await load(page);
  const count = await page.evaluate(() => {
    const details = document.querySelector('[data-slot="review-queue-list"]');
    if (!details) return -1;
    let visible = 0;
    for (const element of details.querySelectorAll("*")) {
      if (element.checkVisibility()) visible += 1;
    }
    return visible;
  });
  expect(count).toBeGreaterThanOrEqual(0);
});

test("P11 getComputedStyle sweep with ::before and ::after", async ({ page }) => {
  await load(page);
  const count = await page.evaluate(() => {
    let seen = 0;
    for (const element of document.querySelectorAll("*")) {
      const style = getComputedStyle(element);
      getComputedStyle(element, "::before").content;
      getComputedStyle(element, "::after").content;
      if (style.display !== "none") seen += 1;
    }
    return seen;
  });
  expect(count).toBeGreaterThan(0);
});

test("P12 radio role query with the item list opened first", async ({ page }) => {
  await load(page);
  const details = page.locator('[data-slot="review-queue-list"]');
  await details.evaluate((element) => ((element as HTMLDetailsElement).open = true));
  expect(await region(page).getByRole("radio").evaluateAll(isActive)).toBe(false);
});

test("P13 first Tab, then the replica query", async ({ page }) => {
  await load(page);
  await page.keyboard.press("Tab");
  expect(typeof (await region(page).getByRole("radio").evaluateAll(isActive))).toBe("boolean");
});

test("P14 region(regex) alone, evaluateAll", async ({ page }) => {
  await load(page);
  expect(await region(page).evaluateAll((all) => all.length)).toBe(1);
});

test("P15 region(regex) >> radio(name), single evaluate", async ({ page }) => {
  await load(page);
  const result = await region(page)
    .getByRole("radio", { name: /^Prefer A/ })
    .evaluate((element) => element === document.activeElement);
  expect(result).toBe(false);
});

test("P16 region(exact name) >> radio, evaluateAll", async ({ page }) => {
  await load(page);
  const radios = page.getByRole("region", { name: "Item 1 of 6" }).getByRole("radio");
  expect(await radios.evaluateAll(isActive)).toBe(false);
});

test("P17 the new focus check: and(:focus).count()", async ({ page }) => {
  await load(page);
  const radios = region(page).getByRole("radio");
  expect(await radios.and(page.locator(":focus")).count()).toBe(0);
});
