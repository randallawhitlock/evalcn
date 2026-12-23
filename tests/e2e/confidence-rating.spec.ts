import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Same Firefox axe precaution as tests/e2e/human-review-workbench.spec.ts:
// axe crashes Firefox's content process on some pages, and Firefox was not
// available when this spec was written. Chromium and WebKit run every axe
// test; Firefox skips them unless EVALCN_E2E_FIREFOX_AXE=1 is set.
const FIREFOX_AXE_CRASH = "axe crashes Firefox's content process on this page";

async function gotoExample(page: Page, params: Record<string, string> = {}) {
  const query = new URLSearchParams(params).toString();
  await page.goto(`/examples/confidence-rating${query ? `?${query}` : ""}`);
  // Interact only after React has hydrated the controlled inputs.
  await expect(page.getByTestId("example-container")).toHaveAttribute(
    "data-hydrated",
    "true"
  );
}

async function expectNoHorizontalOverflow(page: Page) {
  const widths = await page.getByTestId("example-container").evaluate((container) => {
    const component = container.firstElementChild;
    if (!component) throw new Error("The example container is empty.");
    const measure = (element: Element) => ({
      scrollWidth: element.scrollWidth,
      clientWidth: element.clientWidth,
    });
    return {
      document: measure(document.documentElement),
      container: measure(container),
      component: measure(component),
    };
  });

  for (const [name, { scrollWidth, clientWidth }] of Object.entries(widths)) {
    expect.soft(scrollWidth, `${name} has no horizontal overflow`).toBeLessThanOrEqual(
      clientWidth
    );
  }
}

/**
 * Picks a level by clicking its visible label. The radio itself is visually
 * hidden, so a pointer user clicks the segment.
 */
async function pickLevel(page: Page, name: RegExp | string) {
  const radio = page.getByRole("radio", { name });
  await page.locator("label").filter({ has: radio }).click();
  await expect(radio).toBeChecked();
}

async function savedJson(page: Page): Promise<unknown> {
  return JSON.parse(await page.getByTestId("saved").innerText());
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

test.describe("Confidence Rating", () => {
  test("rates confidence with a required reason from the keyboard alone at 320px", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 900 });
    await gotoExample(page, { layout: "alone", width: "320" });

    const group = page.getByRole("radiogroup", { name: /^Confidence in this review/ });
    const levels = [
      "Not confident",
      "Slightly confident",
      "Fairly confident",
      "Very confident",
      "Certain",
    ];

    // Every level label is readable at a 320px container, and nothing scrolls sideways.
    for (const name of levels) {
      await expect(group.getByText(name, { exact: true })).toBeVisible();
    }
    await expectNoHorizontalOverflow(page);

    // Tab enters the radio group. ArrowRight selects the next level.
    for (let presses = 0; presses < 6; presses++) {
      if (await group.getByRole("radio").first().evaluate((el) => el === document.activeElement)) {
        break;
      }
      await page.keyboard.press("Tab");
    }
    await expect(group.getByRole("radio", { name: "Not confident" })).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(group.getByRole("radio", { name: "Slightly confident" })).toBeChecked();

    // A level at or below "fair" needs a reason.
    await expect(page.getByText("Why? (required)")).toBeVisible();

    // Submitting without the reason saves nothing and says what is missing.
    await page.keyboard.press("Control+Enter");
    await expect(page.getByText("Add a reason.")).toBeVisible();
    await expect(page.getByTestId("saved")).toHaveText("null");

    await page.keyboard.press("Tab");
    await expect(page.getByRole("textbox", { name: /^Why\?/ })).toBeFocused();
    await page.keyboard.type("Two sources disagree on the date.");
    await page.keyboard.press("Control+Enter");

    await expect.poll(() => savedJson(page)).toEqual({
      level: "slight",
      position: 2,
      size: 5,
      scaleId: "evalcn-confidence-5",
      reason: "Two sources disagree on the date.",
    });
    await expectNoHorizontalOverflow(page);
  });

  test("wraps long unbroken labels in a 320px container", async ({ page }) => {
    await gotoExample(page, { width: "320", scale: "long" });
    await pickLevel(page, /^Low/);
    await expectNoHorizontalOverflow(page);
    // Side by side in a wider container, too.
    await gotoExample(page, { width: "500", scale: "long" });
    await pickLevel(page, /^Low/);
    await expectNoHorizontalOverflow(page);

    await gotoExample(page, { width: "320", scale: "invalid" });
    await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });

  test("never breaks a word that fits, at any width", async ({ page }) => {
    for (const width of ["320", "400", "500", "600", "700"]) {
      await gotoExample(page, { width });
      const broken = await page.locator("fieldset label").evaluateAll((labels) =>
        labels.flatMap((label) => {
          const walker = document.createTreeWalker(label, NodeFilter.SHOW_TEXT);
          const found: string[] = [];
          while (walker.nextNode()) {
            const node = walker.currentNode;
            for (const word of (node.textContent ?? "").matchAll(/\S+/g)) {
              const range = document.createRange();
              range.setStart(node, word.index);
              range.setEnd(node, word.index + word[0].length);
              if (range.getClientRects().length > 1) found.push(word[0]);
            }
          }
          return found;
        })
      );
      expect.soft(broken, `${width}px`).toEqual([]);
    }
  });

  test("lines up described levels at the top of their segments", async ({ page }) => {
    await gotoExample(page, { scale: "described", width: "700" });
    const tops = await page.locator("fieldset label").evaluateAll((labels) =>
      labels.map((label) => ({
        row: Math.round(label.getBoundingClientRect().top),
        text: Math.round(
          label.querySelectorAll("span")[0].getBoundingClientRect().top -
            label.getBoundingClientRect().top
        ),
      }))
    );
    expect(tops).toHaveLength(5);
    expect(new Set(tops.map(({ row }) => row)).size).toBe(1);
    expect(new Set(tops.map(({ text }) => text)).size).toBe(1);
  });

  test("saves once for a held Enter key", async ({ page }) => {
    for (const params of [{}, { slow: "1" }] as Record<string, string>[]) {
      for (const from of ["button", "radio"] as const) {
        await gotoExample(page, params);
        await pickLevel(page, "Certain");
        await page
          .getByRole(from, { name: from === "button" ? "Save" : "Certain" })
          .focus();
        await holdEnter(page);
        await expect
          .soft(page.getByTestId("saved"), `${from} ${JSON.stringify(params)}`)
          .toHaveAttribute("data-submits", "1");
      }
    }

    const reason = page.getByRole("textbox", { name: "Why?" });
    await reason.focus();
    await holdEnter(page);
    await expect(reason).toHaveValue("\n".repeat(25));
  });

  test("returns focus to Save after a slow save", async ({ page }) => {
    await gotoExample(page, { slow: "1" });
    await pickLevel(page, "Certain");
    const save = page.getByRole("button", { name: "Save" });
    await save.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("saved")).not.toHaveText("null");
    await expect(save).toBeFocused();
  });

  test("completes a queue item only when the rubric and the confidence are both done", async ({
    page,
  }) => {
    await gotoExample(page, { layout: "queue" });

    const item = page.getByRole("region", { name: /Item 1 of 3$/ });
    await expect(item).toBeVisible();

    // Answer the rubric only.
    await item
      .getByRole("group", { name: /^Accuracy/ })
      .getByRole("radio", { name: /^5: Right/ })
      .check();
    await item
      .getByRole("group", { name: /^Answers the whole question/ })
      .getByRole("radio", { name: /^Yes/ })
      .check();

    await page.getByRole("button", { name: /^Save/ }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: /\S/ })
    ).toHaveText("Item 1 is not complete: Rate your confidence.");
    await expect(item).toBeVisible();
    await expect(page.getByTestId("saved")).toHaveText("[]");

    await pickLevel(page, "Very confident");
    await page.getByRole("button", { name: /^Save/ }).click();

    await expect(page.getByRole("region", { name: /Item 2 of 3$/ })).toBeVisible();
    const saved = (await savedJson(page)) as {
      itemId: string;
      rubric: { responseId: string; aggregate: number } | null;
      confidence: { level: string; position: number; size: number } | null;
    }[];
    expect(saved).toHaveLength(1);
    expect(saved[0].itemId).toBe("conf-1");
    expect(saved[0].rubric).toMatchObject({ responseId: "conf-1-r", aggregate: 1 });
    expect(saved[0].confidence).toMatchObject({
      level: "very",
      position: 4,
      size: 5,
      scaleId: "evalcn-confidence-5",
    });
  });

  test("saves an all-optional item untouched", async ({ page }) => {
    await gotoExample(page, { layout: "queue" });

    const next = page.getByRole("button", { name: /^Next item/ });
    for (let n = 2; n <= 3; n++) {
      await next.focus();
      await page.keyboard.press("Enter");
      await expect(page.getByRole("region", { name: new RegExp(`Item ${n} of 3$`) })).toBeVisible();
    }

    await page.getByRole("button", { name: /^Save/ }).click();

    await expect
      .poll(async () => ((await savedJson(page)) as unknown[]).length)
      .toBe(1);
    await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toHaveCount(0);

    const saved = (await savedJson(page)) as {
      itemId: string;
      rubric: { criteria: { criterionId: string; answer: { status: string } }[]; aggregate: number | null };
      confidence: unknown;
    }[];
    expect(saved[0].itemId).toBe("conf-3");
    expect(saved[0].rubric.criteria.map((c) => c.answer.status)).toEqual([
      "unscored",
      "unscored",
    ]);
    expect(saved[0].rubric.aggregate).toBeNull();
    expect(saved[0].confidence).toEqual({
      level: null,
      scaleId: "evalcn-confidence-5",
    });
  });

  // All axe rules, including color-contrast, scoped to the harness. Each
  // alone case chooses a level on a scale with descriptions, so the muted
  // description text inside the chosen segment is checked too.
  test("has no axe violations in light and dark themes", async ({ page, browserName }) => {
    test.skip(
      browserName === "firefox" && process.env.EVALCN_E2E_FIREFOX_AXE !== "1",
      FIREFOX_AXE_CRASH
    );

    const scan = () =>
      new AxeBuilder({ page }).include('[data-testid="example"]').analyze();

    for (const theme of ["light", "dark"] as const) {
      // Nothing chosen yet.
      await gotoExample(page, { layout: "alone", scale: "default", theme });
      expect((await scan()).violations, `empty ${theme}`).toEqual([]);

      // A chosen level, with its description, and the required-reason message showing.
      await gotoExample(page, { layout: "alone", scale: "described", theme });
      await pickLevel(page, /^Slightly confident/);
      await page.getByRole("button", { name: "Save" }).click();
      await expect(page.getByText("Add a reason.")).toBeVisible();
      expect((await scan()).violations, `chosen ${theme}`).toEqual([]);

      // The same, at 320px.
      await page.setViewportSize({ width: 320, height: 900 });
      await gotoExample(page, { layout: "alone", scale: "described", theme, width: "320" });
      await pickLevel(page, /^Very confident/);
      expect((await scan()).violations, `chosen 320 ${theme}`).toEqual([]);
      await expectNoHorizontalOverflow(page);
      await page.setViewportSize({ width: 1280, height: 720 });

      // The queue, with the rating and the rubric together.
      await gotoExample(page, { layout: "queue", theme });
      expect((await scan()).violations, `queue ${theme}`).toEqual([]);
    }
  });
});

test.describe("Confidence Rating docs page", () => {
  test("shows the live example and its states", async ({ page }) => {
    await page.goto("/docs/confidence-rating");
    await expect(page.getByRole("heading", { name: "Example" })).toBeVisible();
    await expect(
      page.getByRole("radiogroup", { name: /Confidence in this review/ })
    ).toBeVisible();
  });

  for (const scheme of ["light", "dark"] as const) {
    test(`has no axe violations in the ${scheme} theme`, async ({ page, browserName }) => {
      test.skip(browserName === "firefox", FIREFOX_AXE_CRASH);
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto("/docs/confidence-rating");
      await expect(page.getByRole("heading", { name: "Example" })).toBeVisible();

      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations).toEqual([]);
    });
  }
});
