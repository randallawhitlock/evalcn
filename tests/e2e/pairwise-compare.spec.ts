import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

import { edgeCasePairs } from "../../fixtures/edge-cases";
import { pairwiseFixtures } from "../../fixtures/evaluations";

// The harness renders the first case of fixtures/evaluations.ts by default.
const defaultFixture = pairwiseFixtures[0];

const layouts = ["auto", "stacked", "side-by-side"] as const;

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

async function gotoExample(page: Page, params: Record<string, string> = {}) {
  const query = new URLSearchParams(params).toString();
  await page.goto(`/examples/pairwise-compare${query ? `?${query}` : ""}`);
  // Interact only after React has hydrated the controlled inputs.
  await expect(page.getByTestId("example-container")).toHaveAttribute(
    "data-hydrated",
    "true"
  );
}

function panel(page: Page, side: "A" | "B"): Locator {
  // Matches "Response A" with or without a visible model label after it.
  return page.getByRole("region", { name: new RegExp(`^Response ${side}\\b`) });
}

async function panelBoxes(page: Page): Promise<{ a: Box; b: Box }> {
  const a = await panel(page, "A").boundingBox();
  const b = await panel(page, "B").boundingBox();
  if (!a || !b) throw new Error("Both response panels must be rendered.");
  return { a, b };
}

// Layout and overflow checks are soft, so one run reports every problem.
function expectOneColumn({ a, b }: { a: Box; b: Box }) {
  expect.soft(b.y, "Response B starts below Response A").toBeGreaterThanOrEqual(
    a.y + a.height - 1
  );
}

function expectTwoColumns({ a, b }: { a: Box; b: Box }) {
  expect.soft(Math.abs(b.y - a.y), "Response A and B share a row").toBeLessThan(1);
  expect.soft(b.x, "Response B is to the right of Response A").toBeGreaterThanOrEqual(
    a.x + a.width - 1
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

async function isFocused(locator: Locator) {
  return locator.evaluate((element) => element === document.activeElement);
}

test.describe("Pairwise Compare", () => {
  test("completes an evaluation with the keyboard alone", async ({ page }) => {
    await gotoExample(page);

    const preferA = page.getByRole("radio", { name: "Prefer A" });
    const preferB = page.getByRole("radio", { name: "Prefer B" });
    const rationale = page.getByRole("textbox", { name: /^Rationale/ });
    const submitted = page.getByTestId("submitted");

    await expect(submitted).toHaveText("null");

    // Tab from the top of the page into the preference group.
    for (let presses = 0; presses < 10 && !(await isFocused(preferA)); presses++) {
      await page.keyboard.press("Tab");
    }
    await expect(preferA).toBeFocused();

    await page.keyboard.press("Space");
    await expect(preferA).toBeChecked();

    await page.keyboard.press("ArrowDown");
    await expect(preferB).toBeFocused();
    await expect(preferB).toBeChecked();
    await expect(preferA).not.toBeChecked();

    await page.keyboard.press("Tab");
    await expect(rationale).toBeFocused();
    await page.keyboard.type("B is concise.");
    await expect(rationale).toHaveValue("B is concise.");

    await page.keyboard.press("Control+Enter");
    await expect(submitted).not.toHaveText("null");

    const decision: unknown = JSON.parse((await submitted.textContent()) ?? "");
    expect(decision).toMatchObject({
      responseAId: defaultFixture.responseA.id,
      responseBId: defaultFixture.responseB.id,
      preference: "b",
      rationale: "B is concise.",
    });
  });

  for (const layout of layouts) {
    test(`${layout} layout uses one column without overflow in a 320px container`, async ({
      page,
    }) => {
      await gotoExample(page, { layout, width: "320" });

      expectOneColumn(await panelBoxes(page));
      await expectNoHorizontalOverflow(page);
    });
  }

  test("side-by-side layout shows two columns in a 600px container", async ({
    page,
  }) => {
    await gotoExample(page, { layout: "side-by-side", width: "600" });

    expectTwoColumns(await panelBoxes(page));
    await expectNoHorizontalOverflow(page);
  });

  test("auto layout shows two columns in an 800px container", async ({ page }) => {
    await gotoExample(page, { layout: "auto", width: "800" });

    expectTwoColumns(await panelBoxes(page));
    await expectNoHorizontalOverflow(page);
  });

  test("stacked layout stays one column in an 800px container", async ({ page }) => {
    await gotoExample(page, { layout: "stacked", width: "800" });

    expectOneColumn(await panelBoxes(page));
    await expectNoHorizontalOverflow(page);
  });

  test("auto layout uses one column in a 600px container", async ({ page }) => {
    await gotoExample(page, { layout: "auto", width: "600" });

    expectOneColumn(await panelBoxes(page));
    await expectNoHorizontalOverflow(page);
  });

  for (const theme of ["light", "dark"] as const) {
    test(`has no axe violations in the ${theme} theme with differences shown`, async ({
      page,
    }) => {
      await gotoExample(page, { theme, diff: "1" });

      // All axe rules, including color-contrast, scoped to the harness so
      // that site chrome around it is not part of this component's spec.
      const scan = () =>
        new AxeBuilder({ page }).include('[data-testid="example"]').analyze();

      expect((await scan()).violations, "before choosing").toEqual([]);

      // Scan again with a selection, which enables the submit button and
      // shows the selected state.
      await page.getByRole("radio", { name: "Prefer A" }).check();
      expect((await scan()).violations, "after choosing").toEqual([]);
    });
  }

  test("renders HTML in responses as text", async ({ page }) => {
    const dialogs: string[] = [];
    page.on("dialog", async (dialog) => {
      dialogs.push(dialog.message());
      await dialog.dismiss();
    });

    await gotoExample(page, { fixture: "edge-html-payloads" });

    await expect(panel(page, "A")).toContainText(
      "Here is a tag: <script>alert(1)</script>"
    );
    await expect(panel(page, "B")).toContainText(
      "Here is a tag: <img src=x onerror=alert(1)>"
    );
    await expect(
      page.getByTestId("example-container").locator("img, script")
    ).toHaveCount(0);
    expect(dialogs).toEqual([]);
  });

  test("renders HTML in highlighted differences as text", async ({ page }) => {
    const dialogs: string[] = [];
    page.on("dialog", async (dialog) => {
      dialogs.push(dialog.message());
      await dialog.dismiss();
    });

    await gotoExample(page, { fixture: "edge-html-payloads", diff: "1" });

    await expect(panel(page, "A")).toContainText("alert(1)");
    await expect(panel(page, "B")).toContainText("alert(1)");
    await expect(
      page.getByTestId("example-container").locator("img, script")
    ).toHaveCount(0);
    expect(dialogs).toEqual([]);
  });
});

// A real phone-sized viewport with a fluid container, as opposed to the
// fixed-width containers above, which test container queries on desktop.
test.describe("Pairwise Compare on a 320px mobile viewport", () => {
  test.use({
    viewport: { width: 320, height: 640 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  });

  for (const layout of layouts) {
    test(`${layout} layout fits without horizontal overflow`, async ({ page }) => {
      await gotoExample(page, { layout, diff: "1" });

      expectOneColumn(await panelBoxes(page));
      await expectNoHorizontalOverflow(page);
    });
  }

  test("long unbroken tokens do not cause horizontal overflow", async ({ page }) => {
    await gotoExample(page, { fixture: "edge-unbroken-token", diff: "1" });

    await expectNoHorizontalOverflow(page);
  });

  test("completes an evaluation by touch", async ({ page }) => {
    await gotoExample(page);

    await page.getByRole("radio", { name: "Prefer A" }).tap();
    await page.getByRole("textbox", { name: /^Rationale/ }).fill("A is clearer.");
    await page.getByRole("button", { name: /submit/i }).tap();

    const submitted = page.getByTestId("submitted");
    await expect(submitted).not.toHaveText("null");
    expect(JSON.parse((await submitted.textContent()) ?? "")).toMatchObject({
      preference: "a",
      rationale: "A is clearer.",
    });
  });
});

test.describe("Pairwise Compare copying", () => {
  test.use({ permissions: ["clipboard-read", "clipboard-write"] });

  const cases = [
    { name: "plain text", fixture: pairwiseFixtures[0] },
    {
      name: "multiline Arabic, emoji and combining marks",
      fixture: edgeCasePairs.find((pair) => pair.id === "edge-multilingual"),
    },
  ];

  for (const { name, fixture } of cases) {
    for (const side of ["A", "B"] as const) {
      test(`copying highlighted response ${side} (${name}) copies only its original text`, async ({
        page,
      }) => {
        if (!fixture) throw new Error(`Missing fixture for ${name}.`);
        await gotoExample(page, { fixture: fixture.id, diff: "1" });

        const content = panel(page, side).locator(
          '[data-slot="pairwise-compare-response-content"]'
        );
        // The diff runs after mount; copy only once highlights are present.
        await expect(
          content.locator('[data-slot="pairwise-compare-mark"]').first()
        ).toBeVisible();

        await content.evaluate((element) => {
          const range = element.ownerDocument.createRange();
          range.selectNodeContents(element);
          const selection = element.ownerDocument.getSelection();
          selection?.removeAllRanges();
          selection?.addRange(range);
        });
        await page.keyboard.press("ControlOrMeta+C");

        const copied = await page.evaluate(() => navigator.clipboard.readText());
        const original = side === "A" ? fixture.responseA : fixture.responseB;
        // Exact match: wording, punctuation, emoji, combining marks and
        // newlines. These fixtures use LF only, so no platform conversion.
        expect(copied).toBe(original.content);
        expect(copied).not.toContain("(differs)");
      });
    }
  }
});
