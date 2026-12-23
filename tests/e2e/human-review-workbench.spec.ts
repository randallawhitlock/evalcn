import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

// Precaution carried over from tests/e2e/review-queue.spec.ts: axe crashes
// Firefox's content process (signal 11) on some pages. It has not been
// verified for this page: Firefox was not available when this spec was
// written. Chromium and WebKit run every axe test; Firefox runs every other
// test, and skips the axe tests, on the harness and on the docs page, unless
// EVALCN_E2E_FIREFOX_AXE=1 is set.
// Setting it in a CI run checks whether the crash still happens on this page.
// If that run passes in Firefox, remove the skip.
const FIREFOX_AXE_CRASH = "axe crashes Firefox's content process on this page";

async function gotoExample(page: Page, params: Record<string, string> = {}) {
  const query = new URLSearchParams(params).toString();
  await page.goto(
    `/examples/human-review-workbench${query ? `?${query}` : ""}`
  );
  // Interact only after React has hydrated the controlled inputs.
  await expect(page.getByTestId("example-container")).toHaveAttribute(
    "data-hydrated",
    "true"
  );
}

function activeItem(page: Page): Locator {
  // Not anchored at the start, so the match holds whether or not Review
  // Queue puts the queue's label before "Item N of M".
  return page.getByRole("region", { name: /Item \d+ of \d+$/ });
}

/** One radio of a named group inside the active item. */
function choice(page: Page, group: RegExp, name: RegExp): Locator {
  return activeItem(page)
    .getByRole("radiogroup", { name: group })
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
 * Chooses an option of a named radio group with the keyboard alone: Tab until
 * focus enters the group, then arrow keys (which select, as in any native
 * radio group) until the wanted option is checked. With `backward`, it uses
 * Shift+Tab, for a group above the focused control.
 */
async function chooseWithKeyboard(
  page: Page,
  group: RegExp,
  option: RegExp,
  { backward = false }: { backward?: boolean } = {}
) {
  const radios = activeItem(page).getByRole("radiogroup", { name: group }).getByRole("radio");
  const target = choice(page, group, option);

  for (let presses = 0; presses < 60; presses++) {
    if (await hasFocus(radios)) break;
    await page.keyboard.press(backward ? "Shift+Tab" : "Tab");
  }
  expect(await hasFocus(radios), `focus reached the ${group} group`).toBe(true);

  for (let presses = 0; presses < 12 && !(await target.isChecked()); presses++) {
    if (await hasFocus(target)) {
      await page.keyboard.press("Space");
    } else {
      await page.keyboard.press("ArrowDown");
    }
  }
  await expect(target).toBeChecked();
}

async function savedJudgments(page: Page) {
  const text = await page.getByTestId("saved-judgments").innerText();
  return JSON.parse(text) as {
    itemId: string;
    revision: string;
    kind: string;
    decision?: unknown;
  }[];
}

/** Holds plain Enter down: one press, then the key repeats a keyboard sends. */
async function holdEnter(page: Page) {
  for (let event = 0; event < 25; event++) {
    // Playwright marks a second keydown without a keyup as a repeat.
    await page.keyboard.down("Enter");
    await page.waitForTimeout(30);
  }
  await page.keyboard.up("Enter");
  // Let a submit that the last repeat started show up.
  await page.waitForTimeout(150);
}

test.describe("Human Review Workbench", () => {
  test("completes three pairs and two rubric items from the keyboard", async ({
    page,
  }) => {
    await gotoExample(page, { width: "320" });

    const live = page.locator("[aria-live]").filter({ hasText: /item/i });
    const overall = /^(Overall|Your preference)/;

    // Pairs 1 and 3 have one overall preference. Pair 2 also has a required
    // accuracy question. Each save is Ctrl+Enter from inside the item.
    await expect(page.getByRole("region", { name: "Item 1 of 5" })).toBeVisible();
    await chooseWithKeyboard(page, overall, /^Prefer A/);
    await page.keyboard.press("Control+Enter");
    await expect(live).toContainText("Saved item 1.");

    await expect(page.getByRole("region", { name: "Item 2 of 5" })).toBeVisible();
    await chooseWithKeyboard(page, /^Accuracy/, /^Prefer A/);
    await chooseWithKeyboard(page, overall, /^Prefer B/);
    await page.keyboard.press("Control+Enter");
    await expect(live).toContainText("Saved item 2.");

    await expect(page.getByRole("region", { name: "Item 3 of 5" })).toBeVisible();
    await chooseWithKeyboard(page, overall, /^Tie/);
    await page.keyboard.press("Control+Enter");
    await expect(live).toContainText("Saved item 3.");

    for (const item of [4, 5]) {
      await expect(
        page.getByRole("region", { name: `Item ${item} of 5` })
      ).toBeVisible();
      // Item 4 follows a Ctrl+Enter save, so focus is at the top of the item.
      // Item 5 follows a save made with the Save button, which keeps focus
      // there, below the new item. A keyboard user goes back up with
      // Shift+Tab. Tabbing forward would have to wrap past the end of the
      // page, and Firefox doesn't wrap: it cycles through the last few
      // controls.
      await chooseWithKeyboard(page, /^Clarity/, /Clear/, { backward: item === 5 });
      await chooseWithKeyboard(page, /^Cites a source/, /^Yes/);
      // The button is reached by keyboard, as a user without a shortcut would.
      const save = page.getByRole("button", { name: /^Save/ });
      for (let presses = 0; presses < 40 && !(await hasFocus(save)); presses++) {
        await page.keyboard.press("Tab");
      }
      await expect(save).toBeFocused();
      await page.keyboard.press("Enter");
      if (item < 5) await expect(live).toContainText(`Saved item ${item}.`);
    }

    await expect(live).toContainText("All items reviewed.");
    await expect(page.getByText("5 of 5 completed")).toBeVisible();

    const judgments = await savedJudgments(page);
    expect(judgments.map((judgment) => judgment.itemId)).toEqual([
      "wb-pair-1",
      "wb-pair-2",
      "wb-pair-3",
      "wb-rubric-1",
      "wb-rubric-2",
    ]);
    expect(judgments.map((judgment) => judgment.kind)).toEqual([
      "pairwise",
      "pairwise",
      "pairwise",
      "rubric",
      "rubric",
    ]);
    // Each judgment names the revision of the item it was made for.
    expect(judgments.map((judgment) => judgment.revision)).toEqual([
      "r1",
      "r1",
      "r1",
      "r1",
      "r1",
    ]);
  });

  test("keeps the draft and the item after a rejected save", async ({
    page,
  }) => {
    await gotoExample(page, { fail: "wb-rubric-1" });

    // Reach item 4 with Next, then answer it.
    const next = page.getByRole("button", { name: /^Next item/ });
    for (let item = 2; item <= 4; item++) {
      await next.focus();
      await page.keyboard.press("Enter");
      await expect(
        page.getByRole("region", { name: `Item ${item} of 5` })
      ).toBeVisible();
    }

    await chooseWithKeyboard(page, /^Clarity/, /Clear/);
    await chooseWithKeyboard(page, /^Cites a source/, /^Yes/);
    await page.keyboard.press("Control+Enter");

    // Next.js adds its own empty route-announcer alert, so match by text.
    await expect(
      page.getByRole("alert").filter({ hasText: /\S/ })
    ).toHaveText(
      "Item 4 was not saved. Your answers are kept, so you can try again."
    );
    await expect(page.getByRole("region", { name: "Item 4 of 5" })).toBeVisible();
    await expect(choice(page, /^Clarity/, /Clear/)).toBeChecked();
    await expect(choice(page, /^Cites a source/, /^Yes/)).toBeChecked();
    expect(
      (await savedJudgments(page)).some(
        (judgment) => judgment.itemId === "wb-rubric-1"
      )
    ).toBe(false);
    await expect(page.getByRole("button", { name: /^Save/ })).toBeEnabled();
  });

  test("saves an untouched item whose rubric has only optional criteria", async ({
    page,
  }) => {
    await gotoExample(page, { items: "optional" });

    const live = page.locator("[aria-live]").filter({ hasText: /item/i });
    await expect(page.getByRole("region", { name: "Item 1 of 2" })).toBeVisible();
    await page.getByRole("button", { name: /^Save/ }).click();

    await expect(live).toContainText("Saved item 1.");
    await expect(page.getByRole("region", { name: "Item 2 of 2" })).toBeVisible();
    await expect(
      page.getByRole("alert").filter({ hasText: /\S/ })
    ).toHaveCount(0);
    const judgments = await savedJudgments(page);
    expect(judgments.map((judgment) => judgment.itemId)).toEqual(["wb-optional-1"]);
    expect(judgments[0].kind).toBe("rubric");
    expect(judgments[0]).toMatchObject({
      decision: {
        criteria: [{ criterionId: "needs-follow-up", answer: { status: "unscored" } }],
        aggregate: null,
      },
    });
  });

  test("saves one item for a held Enter key", async ({ page }) => {
    for (const params of [{ instant: "1" }, {}] as Record<string, string>[]) {
      for (const from of ["button", "spinbutton"] as const) {
        await gotoExample(page, { items: "number", ...params });
        await page
          .getByRole(from, { name: from === "button" ? /^Save/ : /Score from/ })
          .focus();
        await holdEnter(page);
        await expect
          .soft(page.getByTestId("saved-judgments"), `${from} ${JSON.stringify(params)}`)
          .toHaveAttribute("data-saves", "1");
        await expect
          .soft(page.getByRole("region", { name: "Item 2 of 2" }))
          .toBeVisible();
      }
    }

    const rationale = page.getByRole("textbox", { name: /^Rationale/ });
    await rationale.focus();
    await holdEnter(page);
    await expect(rationale).toHaveValue("\n".repeat(25));
  });

  test("does not carry unreadable text into the next item with the same rubric", async ({
    page,
  }) => {
    await gotoExample(page, { items: "number" });

    const input = page.getByRole("spinbutton", { name: /Score from/ });
    const message = page.getByText("Enter a number.", { exact: true });

    await input.pressSequentially("1e");
    // The first save attempt only warns, since the text would be lost.
    await page.keyboard.press("Control+Enter");
    await expect(message).toBeVisible();
    await expect(page.getByTestId("saved-judgments")).toHaveAttribute("data-saves", "0");
    await page.keyboard.press("Control+Enter");

    const second = page.getByRole("region", { name: "Item 2 of 2" });
    await expect(second).toBeVisible();
    await expect(second).toBeFocused();
    await expect(message).toHaveCount(0);
    expect(
      await input.evaluate((element) => (element as HTMLInputElement).validity.badInput)
    ).toBe(false);

    // An answer still comes back with its item.
    await input.pressSequentially("-0.5");
    await page.keyboard.press("Control+Enter");
    await expect(page.getByText("2 of 2 completed")).toBeVisible();
    await page.getByRole("button", { name: /^Previous item/ }).click();
    await expect(input).toHaveValue("");
    await page.getByRole("button", { name: /^Next item/ }).click();
    await expect(input).toHaveValue("-0.5");
  });

  test("warns before a click on Save drops unreadable text", async ({ page }) => {
    await gotoExample(page, { items: "number" });
    const input = page.getByRole("spinbutton", { name: /Score from/ });
    const save = page.getByRole("button", { name: /^Save/ });
    const saves = page.getByTestId("saved-judgments");

    await input.pressSequentially("1e");
    await save.click();
    await expect(page.getByText("Enter a number.", { exact: true })).toBeVisible();
    await expect(saves).toHaveAttribute("data-saves", "0");
    // The answer is optional, so a second click saves without it.
    await save.click();
    await expect(saves).toHaveAttribute("data-saves", "1");
  });

  // All axe rules, including color-contrast, scoped to the harness so that
  // site chrome around it is not part of this component's spec.
  const scan = (page: Page) =>
    new AxeBuilder({ page }).include('[data-testid="example"]').analyze();

  test("has no axe violations in light and dark themes", async ({
    page,
    browserName,
  }) => {
    test.skip(
      browserName === "firefox" && process.env.EVALCN_E2E_FIREFOX_AXE !== "1",
      FIREFOX_AXE_CRASH
    );

    const cases: Record<string, string>[] = [
      { state: "fresh", theme: "light" },
      { state: "fresh", theme: "dark" },
      { state: "finished", theme: "light" },
      { state: "finished", theme: "dark" },
    ];
    for (const params of cases) {
      await gotoExample(page, params);
      const { violations } = await scan(page);
      expect(violations, JSON.stringify(params)).toEqual([]);
    }
  });
});

test.describe("Human Review Workbench docs page", () => {
  for (const scheme of ["light", "dark"] as const) {
    test(`has no axe violations in the ${scheme} theme`, async ({
      page,
      browserName,
    }) => {
      test.skip(
        browserName === "firefox" && process.env.EVALCN_E2E_FIREFOX_AXE !== "1",
        FIREFOX_AXE_CRASH
      );
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto("/docs/human-review-workbench");
      await expect(page.getByRole("heading", { name: "Example" })).toBeVisible();

      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations).toEqual([]);
    });
  }
});
