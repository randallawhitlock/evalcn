import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

// Precaution carried over from tests/e2e/rubric-scorer.spec.ts, where axe
// crashes Firefox's content process (signal 11) on some pages. It has not been
// verified for this page: Firefox was not available when this spec was
// written. Chromium and WebKit run every axe test; Firefox runs every other
// test, and skips the axe test unless EVALCN_E2E_FIREFOX_AXE=1 is set.
// Setting it in a CI run checks whether the crash still happens on this page.
// If that run passes in Firefox, remove the skip.
const FIREFOX_AXE_CRASH = "axe crashes Firefox's content process on this page";

async function gotoExample(page: Page, params: Record<string, string> = {}) {
  const query = new URLSearchParams(params).toString();
  await page.goto(`/examples/review-queue${query ? `?${query}` : ""}`);
  // Interact only after React has hydrated the controlled inputs.
  await expect(page.getByTestId("example-container")).toHaveAttribute(
    "data-hydrated",
    "true"
  );
}

/** The item's radio choices, which the harness renders with Pairwise Compare. */
function choice(page: Page, name: RegExp): Locator {
  return page
    .getByRole("region", { name: /^Synthetic review queue: Item \d+ of \d+$/ })
    .getByRole("radio", { name });
}

/**
 * Whether focus is on one of the locator's elements. It counts matches of the
 * locator that also match :focus, instead of evaluating a function over the
 * elements: in Firefox, Playwright's evaluate and evaluateAll on a locator
 * chained from a regex-named region crash the page's content process, and
 * count does not.
 */
async function hasFocus(locator: Locator) {
  return (await locator.and(locator.page().locator(":focus")).count()) > 0;
}

/**
 * Chooses an option with the keyboard alone: Tab until focus enters the
 * item's radio group, then arrow keys (which select, as in any native radio
 * group) until the wanted option is checked.
 */
async function chooseWithKeyboard(page: Page, option: RegExp) {
  const radios = page
    .getByRole("region", { name: /^Synthetic review queue: Item \d+ of \d+$/ })
    .getByRole("radio");
  const target = choice(page, option);

  for (let presses = 0; presses < 40; presses++) {
    if (await hasFocus(radios)) break;
    await page.keyboard.press("Tab");
  }

  for (let presses = 0; presses < 12 && !(await target.isChecked()); presses++) {
    if (await hasFocus(target)) {
      await page.keyboard.press("Space");
    } else {
      await page.keyboard.press("ArrowDown");
    }
  }
  await expect(target).toBeChecked();
}

async function openItemList(page: Page) {
  const details = page.locator('[data-slot="review-queue-list"]');
  if (!(await details.evaluate((element) => (element as HTMLDetailsElement).open))) {
    await details.locator("summary").focus();
    await page.keyboard.press("Enter");
  }
  await expect(details.getByRole("button").first()).toBeVisible();
  return details;
}

test.describe("Review Queue", () => {
  test("completes the whole queue with the keyboard alone", async ({ page }) => {
    await gotoExample(page);

    const live = page.locator("[aria-live]").filter({ hasText: /item/i });
    const total = 6;

    for (let item = 1; item <= total; item++) {
      await expect(
        page.getByRole("region", { name: `Synthetic review queue: Item ${item} of ${total}` })
      ).toBeVisible();
      await chooseWithKeyboard(page, /^Prefer A/);
      await page.keyboard.press("Control+Enter");
      if (item < total) {
        await expect(live).toContainText(`Saved item ${item}.`);
        await expect(
          page.getByRole("region", { name: `Synthetic review queue: Item ${item + 1} of ${total}` })
        ).toBeVisible();
      }
    }

    await expect(live).toContainText("All items reviewed.");

    const details = await openItemList(page);
    for (let item = 1; item <= total; item++) {
      await expect(
        details.getByRole("button", { name: new RegExp(`^Item ${item}: completed`) })
      ).toBeVisible();
    }
    await expect(details.getByRole("button", { name: /: (pending|skipped)/ })).toHaveCount(0);
  });

  test("keeps the draft and the item when a save fails", async ({ page }) => {
    await gotoExample(page, { fail: "item-2" });

    await page.getByRole("button", { name: "Next item" }).click();
    await expect(page.getByRole("region", { name: /^Synthetic review queue: Item 2 of/ })).toBeVisible();

    await choice(page, /^Prefer B/).check();
    await page.getByRole("button", { name: "Save and continue" }).click();

    // Next.js adds its own empty route-announcer alert, so match by text.
    await expect(
      page.getByRole("alert").filter({ hasText: /\S/ })
    ).toHaveText(
      "Item 2 was not saved. Your answers are kept, so you can try again."
    );
    await expect(choice(page, /^Prefer B/)).toBeChecked();
    await expect(page.getByRole("region", { name: /^Synthetic review queue: Item 2 of/ })).toBeVisible();
    await expect(page.getByRole("button", { name: "Save and continue" })).toBeEnabled();
  });

  test("asks before leaving an unsaved draft, and discards it only when told to", async ({
    page,
  }) => {
    await gotoExample(page, { dirty: "1" });
    await expect(page.getByRole("region", { name: /^Synthetic review queue: Item 1 of/ })).toBeVisible();

    await choice(page, /^Prefer A/).check();
    const next = page.getByRole("button", { name: /^Next item/ });
    // The keyboard opens it, so Next is the control that focus returns to.
    await next.focus();
    await page.keyboard.press("Enter");

    const dialog = page.getByRole("alertdialog", { name: "Unsaved changes" });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("Item 1 has unsaved changes.");
    await expect(dialog.getByRole("button", { name: "Keep editing" })).toBeFocused();

    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(next).toBeFocused();
    await expect(page.getByRole("region", { name: /^Synthetic review queue: Item 1 of/ })).toBeVisible();
    await expect(choice(page, /^Prefer A/)).toBeChecked();

    await page.keyboard.press("Enter");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Discard changes" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole("region", { name: /^Synthetic review queue: Item 2 of/ })).toBeVisible();

    // Item 2 has no draft, so going back doesn't ask, and item 1's choice is gone.
    await page.getByRole("button", { name: /^Previous item/ }).click();
    await expect(page.getByRole("region", { name: /^Synthetic review queue: Item 1 of/ })).toBeVisible();
    await expect(choice(page, /^Prefer A/)).not.toBeChecked();
  });

  test("uses shortcuts only when enabled and only inside the queue", async ({
    page,
  }) => {
    await gotoExample(page, { shortcuts: "1" });
    const item1 = page.getByRole("region", { name: /^Synthetic review queue: Item 1 of/ });
    const item2 = page.getByRole("region", { name: /^Synthetic review queue: Item 2 of/ });
    await expect(item1).toBeVisible();

    // Focus on the page body, outside the queue: nothing happens.
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press("j");
    // Give a wrongly fired shortcut time to land: a no-op queue round trip.
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    );
    await expect(item1).toBeVisible();
    await expect(item2).toHaveCount(0);

    // Focus inside the queue: the shortcut moves to the next item.
    await page.getByRole("button", { name: /^Skip item/ }).focus();
    await page.keyboard.press("j");
    await expect(item2).toBeVisible();

    // Typing the same key into a text field types it.
    const rationale = item2.getByRole("textbox");
    await rationale.focus();
    await page.keyboard.type("jj");
    await expect(rationale).toHaveValue("jj");
    await expect(item2).toBeVisible();
  });

  test("fits a 320px container", async ({ page }) => {
    await gotoExample(page, { width: "320" });

    const root = page.locator('[data-slot="review-queue"]');
    await expect(root).toBeVisible();
    const { scrollWidth, clientWidth } = await root.evaluate((element) => ({
      scrollWidth: element.scrollWidth,
      clientWidth: element.clientWidth,
    }));
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth);

    for (const name of [
      /^Previous item/,
      /^Next item/,
      /^Skip item/,
      /^Flag item/,
      /^Undo/,
    ]) {
      await expect(
        page.getByRole("group", { name: "Queue actions" }).getByRole("button", { name })
      ).toBeVisible();
    }
  });

  // All axe rules, including color-contrast, scoped to the harness so that
  // site chrome around it is not part of this component's spec.
  const scan = (page: Page) =>
    new AxeBuilder({ page }).include('[data-testid="example"]').analyze();

  test("has no axe violations in light and dark, empty, invalid and finished", async ({
    page,
    browserName,
  }) => {
    test.skip(
      browserName === "firefox" && process.env.EVALCN_E2E_FIREFOX_AXE !== "1",
      FIREFOX_AXE_CRASH
    );

    const cases: Record<string, string>[] = [
      { theme: "light" },
      { theme: "dark" },
      { state: "empty" },
      { state: "invalid" },
      { state: "finished" },
    ];
    for (const params of cases) {
      await gotoExample(page, params);
      const { violations } = await scan(page);
      expect(violations, JSON.stringify(params)).toEqual([]);
    }
  });
});
