import { expect, test, type Locator, type Page } from "@playwright/test";

// Throwaway diagnostic for the Firefox failure on PR #16. It logs where focus
// goes while tabbing on item 5 after item 4 was saved with its Save button.
// Not for merging.

async function gotoExample(page: Page) {
  await page.goto("/examples/human-review-workbench?width=320");
  await expect(page.getByTestId("example-container")).toHaveAttribute(
    "data-hydrated",
    "true"
  );
}

function activeItem(page: Page): Locator {
  return page.getByRole("region", { name: /^Item \d+ of \d+$/ });
}

async function hasFocus(locator: Locator) {
  return (await locator.and(locator.page().locator(":focus")).count()) > 0;
}

async function describeFocus(page: Page) {
  return page.evaluate(() => {
    const a = document.activeElement;
    if (!a) return "activeElement=null";
    const label =
      a.getAttribute("aria-label") ??
      (a instanceof HTMLInputElement || a instanceof HTMLTextAreaElement
        ? a.labels?.[0]?.textContent
        : a.textContent) ??
      "";
    return `${a.tagName.toLowerCase()} type=${a.getAttribute("type")} name=${a.getAttribute(
      "name"
    )} tabindex=${a.getAttribute("tabindex")} "${label.trim().slice(0, 40)}" docHasFocus=${document.hasFocus()}`;
  });
}

async function choose(page: Page, group: RegExp, option: RegExp, back = false) {
  const radios = activeItem(page).getByRole("group", { name: group }).getByRole("radio");
  const target = activeItem(page).getByRole("group", { name: group }).getByRole("radio", { name: option });
  for (let presses = 0; presses < 60; presses++) {
    if (await hasFocus(radios)) break;
    await page.keyboard.press(back ? "Shift+Tab" : "Tab");
  }
  expect(await hasFocus(radios), `focus reached ${group}`).toBe(true);
  for (let presses = 0; presses < 12 && !(await target.isChecked()); presses++) {
    await page.keyboard.press((await hasFocus(target)) ? "Space" : "ArrowDown");
  }
  await expect(target).toBeChecked();
}

async function throughItem4(page: Page) {
  const live = page.locator("[aria-live]").filter({ hasText: /item/i });
  const overall = /^(Overall|Your preference)/;
  await choose(page, overall, /^Prefer A/);
  await page.keyboard.press("Control+Enter");
  await expect(live).toContainText("Saved item 1.");
  await choose(page, /^Accuracy/, /^Prefer A/);
  await choose(page, overall, /^Prefer B/);
  await page.keyboard.press("Control+Enter");
  await expect(live).toContainText("Saved item 2.");
  await choose(page, overall, /^Tie/);
  await page.keyboard.press("Control+Enter");
  await expect(live).toContainText("Saved item 3.");
  await choose(page, /^Clarity/, /Clear/);
  await choose(page, /^Cites a source/, /^Yes/);
  const save = page.getByRole("button", { name: /^Save/ });
  for (let presses = 0; presses < 40 && !(await hasFocus(save)); presses++) {
    await page.keyboard.press("Tab");
  }
  await expect(save).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(live).toContainText("Saved item 4.");
  await expect(page.getByRole("region", { name: "Item 5 of 5" })).toBeVisible();
}

test("P1 logs focus while tabbing forward on item 5", async ({ page, browserName }) => {
  await gotoExample(page);
  await throughItem4(page);
  const radios = activeItem(page).getByRole("group", { name: /^Clarity/ }).getByRole("radio");
  console.log(`[${browserName}] after save: ${await describeFocus(page)}`);
  for (let presses = 1; presses <= 40; presses++) {
    await page.keyboard.press("Tab");
    const inGroup = await hasFocus(radios);
    console.log(`[${browserName}] Tab ${presses}: ${await describeFocus(page)} inClarity=${inGroup}`);
    if (inGroup) break;
  }
});

test("P2 Shift+Tab from Save reaches item 5's first group and finishes", async ({
  page,
  browserName,
}) => {
  await gotoExample(page);
  await throughItem4(page);
  console.log(`[${browserName}] P2 after save: ${await describeFocus(page)}`);
  await choose(page, /^Clarity/, /Clear/, true);
  console.log(`[${browserName}] P2 in Clarity: ${await describeFocus(page)}`);
  await choose(page, /^Cites a source/, /^Yes/);
  const save = page.getByRole("button", { name: /^Save/ });
  for (let presses = 0; presses < 40 && !(await hasFocus(save)); presses++) {
    await page.keyboard.press("Tab");
  }
  await expect(save).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("[aria-live]").filter({ hasText: /item/i })).toContainText(
    "All items reviewed."
  );
});
