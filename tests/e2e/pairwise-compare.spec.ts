import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

import { criteriaPairFixtures } from "../../fixtures/criteria-pairs";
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

  test("submits once for a held Enter key", async ({ page }) => {
    for (const params of [{}, { after: "keep" }] as Record<string, string>[]) {
      for (const from of ["button", "radio"] as const) {
        await gotoExample(page, params);
        await page.getByRole("radio", { name: "Prefer A" }).check();
        await page
          .getByRole(from, { name: from === "button" ? "Submit evaluation" : "Prefer A" })
          .focus();
        await holdEnter(page);
        await expect
          .soft(page.getByTestId("submitted"), `${from} ${JSON.stringify(params)}`)
          .toHaveAttribute("data-submits", "1");
      }
    }

    const rationale = page.getByRole("textbox", { name: /^Rationale/ });
    await rationale.focus();
    await holdEnter(page);
    await expect(rationale).toHaveValue("\n".repeat(25));
  });

  test("keeps focus in the form after a slow submit", async ({ page }) => {
    await gotoExample(page, { after: "keep" });
    await page.getByRole("radio", { name: "Prefer A" }).check();
    const submit = page.getByRole("button", { name: "Submit evaluation" });
    await submit.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("submitted")).not.toHaveText("null");
    await expect(submit).toBeFocused();

    // Submit is off on an unanswered pair, so its heading takes focus instead.
    await gotoExample(page, { after: "next" });
    await page.getByRole("radio", { name: "Prefer A" }).check();
    await page.getByRole("textbox", { name: /^Rationale/ }).focus();
    await page.keyboard.press("Control+Enter");
    await expect(page.getByTestId("submitted")).not.toHaveText("null");
    await expect(submit).toBeDisabled();
    await expect(page.getByRole("heading", { name: "Compare responses" })).toBeFocused();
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
  // A describe-level condition, so Firefox skips before a context with
  // isMobile is created. The fluid 320px list test below covers Firefox.
  test.skip(
    ({ browserName }) => browserName === "firefox",
    "Playwright does not support isMobile in Firefox."
  );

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
  // Reading the clipboard needs the clipboard-read permission, which
  // Playwright can grant only in Chromium.
  test.skip(
    ({ browserName }) => browserName !== "chromium",
    "Playwright grants clipboard-read and clipboard-write only in Chromium."
  );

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

// The list harness renders every pair of fixtures/criteria-pairs.ts in
// embedded mode, with its criteria, inside one parent form.
const listTitles = criteriaPairFixtures.map(
  (fixture, index, all) =>
    `Comparison ${index + 1} of ${all.length}: ${fixture.testCase.category}`
);

const choiceNames = ["Prefer A", "Prefer B", "Tie", "Neither is acceptable"] as const;

async function gotoList(page: Page, params: Record<string, string> = {}) {
  const query = new URLSearchParams(params).toString();
  await page.goto(`/examples/pairwise-compare-list${query ? `?${query}` : ""}`);
  await expect(page.getByTestId("example-container")).toHaveAttribute(
    "data-hydrated",
    "true"
  );
}

function listForm(page: Page): Locator {
  return page.getByRole("form", { name: "Comparisons" });
}

function comparison(page: Page, index: number): Locator {
  // Exact, so the response panels, whose names add the title, never match.
  return listForm(page).getByRole("region", { name: listTitles[index], exact: true });
}

function radio(
  scope: Locator,
  groupName: string,
  choice: (typeof choiceNames)[number]
): Locator {
  return scope
    .getByRole("radiogroup", { name: groupName, exact: true })
    .getByRole("radio", { name: choice, exact: true });
}

function rationaleBox(scope: Locator): Locator {
  return scope.getByRole("textbox", { name: /^Rationale/ });
}

/** The summary shown after a failed Submit all, named by its count. */
function summary(page: Page): Locator {
  return listForm(page).getByRole("group", { name: /still needs? answers\.$/ });
}

function submitAll(page: Page): Locator {
  return listForm(page).getByRole("button", { name: "Submit all" });
}

async function submittedDecisions(page: Page): Promise<unknown> {
  return JSON.parse((await page.getByTestId("submitted").textContent()) ?? "");
}

test.describe("Pairwise Compare list in embedded mode", () => {
  test("lists several embedded instances in one parent form", async ({ page }) => {
    await gotoList(page);

    const form = listForm(page);
    // One form on the page: embedded instances render none of their own.
    await expect(page.locator("form")).toHaveCount(1);
    for (const title of listTitles) {
      await expect(form.getByRole("region", { name: title, exact: true })).toBeVisible();
    }
    await expect(form.getByRole("button")).toHaveText(["Submit all"]);

    // The same question in different pairs is a different radio group.
    await radio(comparison(page, 0), "Accuracy", "Prefer A").check();
    await radio(comparison(page, 1), "Accuracy", "Prefer B").check();
    await radio(comparison(page, 2), "Overall", "Tie").check();

    await expect(radio(comparison(page, 0), "Accuracy", "Prefer A")).toBeChecked();
    await expect(radio(comparison(page, 1), "Accuracy", "Prefer B")).toBeChecked();
    await expect(radio(comparison(page, 1), "Accuracy", "Prefer A")).not.toBeChecked();
    await expect(radio(comparison(page, 2), "Accuracy", "Prefer A")).not.toBeChecked();
    await expect(radio(comparison(page, 0), "Overall", "Tie")).not.toBeChecked();

    // Ten groups (four, three and three), four radios each, ten names.
    const names = await form
      .getByRole("radio")
      .evaluateAll((radios) => radios.map((element) => element.getAttribute("name")));
    expect(names).toHaveLength(40);
    expect(new Set(names).size).toBe(10);
  });

  test("completes every pair with the keyboard alone", async ({ page }) => {
    await gotoList(page);

    const [first, second, third] = [0, 1, 2].map((index) => comparison(page, index));

    // Tab from the top of the page into the first question.
    const start = radio(first, "Accuracy", "Prefer A");
    for (let presses = 0; presses < 10 && !(await isFocused(start)); presses++) {
      await page.keyboard.press("Tab");
    }
    await expect(start).toBeFocused();

    await page.keyboard.press("Space");
    await expect(start).toBeChecked();

    // Arrow keys move and select within the group, and only there.
    await page.keyboard.press("ArrowDown");
    await expect(radio(first, "Accuracy", "Prefer B")).toBeFocused();
    await expect(radio(first, "Accuracy", "Prefer B")).toBeChecked();
    await expect(start).not.toBeChecked();
    for (const name of choiceNames) {
      await expect(radio(first, "Helpfulness", name)).not.toBeChecked();
    }

    // Tab moves to the next group, one stop per group.
    await page.keyboard.press("Tab");
    await expect(radio(first, "Helpfulness", "Prefer A")).toBeFocused();
    await page.keyboard.press("Space");

    // Tone is optional: Tab past it unanswered.
    await page.keyboard.press("Tab");
    await expect(radio(first, "Tone (optional)", "Prefer A")).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(radio(first, "Overall", "Prefer A")).toBeFocused();
    await page.keyboard.press("Space");

    await page.keyboard.press("Tab");
    await expect(rationaleBox(first)).toBeFocused();
    await page.keyboard.type("A explains the charge.");

    // On into the next pair's groups.
    await page.keyboard.press("Tab");
    await expect(radio(second, "Accuracy", "Prefer A")).toBeFocused();
    await page.keyboard.press("Space");
    await page.keyboard.press("Tab");
    await expect(radio(second, "Instruction following", "Prefer A")).toBeFocused();
    await page.keyboard.press("Space");
    await page.keyboard.press("Tab");
    await expect(radio(second, "Overall", "Prefer A")).toBeFocused();
    await page.keyboard.press("Space");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await expect(radio(second, "Overall", "Tie")).toBeFocused();
    await expect(radio(second, "Overall", "Tie")).toBeChecked();
    await page.keyboard.press("Tab");
    await expect(rationaleBox(second)).toBeFocused();

    await page.keyboard.press("Tab");
    await expect(radio(third, "Accuracy", "Prefer A")).toBeFocused();
    await page.keyboard.press("Space");
    await page.keyboard.press("Tab");
    await expect(radio(third, "Helpfulness", "Prefer A")).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(radio(third, "Helpfulness", "Prefer B")).toBeChecked();
    await page.keyboard.press("Tab");
    await expect(radio(third, "Overall", "Prefer A")).toBeFocused();
    await page.keyboard.press("Space");
    await page.keyboard.press("Tab");
    await expect(rationaleBox(third)).toBeFocused();

    await page.keyboard.press("Tab");
    await expect(submitAll(page)).toBeFocused();
    await page.keyboard.press("Enter");

    await expect(page.getByTestId("submitted")).not.toHaveText("null");
    expect(await submittedDecisions(page)).toEqual([
      {
        responseAId: "criteria-001-a",
        responseBId: "criteria-001-b",
        preference: "a",
        rationale: "A explains the charge.",
        criteria: [
          { criterionId: "accuracy", preference: "b" },
          { criterionId: "helpfulness", preference: "a" },
          { criterionId: "tone", preference: null },
        ],
      },
      {
        responseAId: "criteria-002-a",
        responseBId: "criteria-002-b",
        preference: "tie",
        criteria: [
          { criterionId: "accuracy", preference: "a" },
          { criterionId: "instructions", preference: "a" },
        ],
      },
      {
        responseAId: "criteria-003-a",
        responseBId: "criteria-003-b",
        preference: "a",
        criteria: [
          { criterionId: "accuracy", preference: "a" },
          { criterionId: "helpfulness", preference: "b" },
        ],
      },
    ]);
  });

  test("an incomplete Submit all focuses the first missing control and lists what is missing", async ({
    page,
  }) => {
    await gotoList(page);

    const first = comparison(page, 0);
    await radio(first, "Accuracy", "Prefer A").check();
    await radio(first, "Overall", "Prefer B").check();
    await submitAll(page).click();

    // Focus lands on the first unanswered question, already marked invalid.
    await expect(radio(first, "Helpfulness", "Prefer A")).toBeFocused();
    await expect(first.getByRole("radiogroup", { name: "Helpfulness", exact: true })).toHaveAttribute(
      "aria-invalid",
      "true"
    );
    await expect(first.getByRole("radiogroup", { name: "Accuracy", exact: true })).not.toHaveAttribute(
      "aria-invalid"
    );
    await expect(first.getByText("Choose a preference for Helpfulness.")).toBeVisible();

    await expect(listForm(page).getByRole("alert")).toHaveText("3 comparisons still need answers.");
    await expect(summary(page).getByRole("listitem")).toHaveText([
      "Comparison 1 of 3: Customer support: Helpfulness",
      "Comparison 2 of 3: Summarization: Accuracy, Instruction following, Overall",
      "Comparison 3 of 3: Programming: Accuracy, Helpfulness, Overall",
    ]);
    await expect(page.getByTestId("submitted")).toHaveText("null");

    // Answering from there updates the summary without another attempt.
    await page.keyboard.press("Space");
    await expect(radio(first, "Helpfulness", "Prefer A")).toBeChecked();
    await expect(listForm(page).getByRole("alert")).toHaveText("2 comparisons still need answers.");
    await expect(summary(page).getByRole("listitem")).toHaveText([
      "Comparison 2 of 3: Summarization: Accuracy, Instruction following, Overall",
      "Comparison 3 of 3: Programming: Accuracy, Helpfulness, Overall",
    ]);
  });

  test("clears an optional criterion with the keyboard", async ({ page }) => {
    await gotoList(page);

    const first = comparison(page, 0);
    const tone = "Tone (optional)";
    const clear = first.getByRole("button", { name: "Clear answer for Tone", exact: true });
    await expect(clear).toHaveCount(0);

    // Answered required questions never offer clearing.
    await radio(first, "Accuracy", "Prefer A").check();
    await radio(first, tone, "Prefer B").check();
    await expect(listForm(page).getByRole("button", { name: /^Clear answer/ })).toHaveCount(1);
    await expect(clear).toBeVisible();

    await radio(first, tone, "Prefer B").focus();
    await page.keyboard.press("Tab");
    await expect(clear).toBeFocused();
    await page.keyboard.press("Enter");

    await expect(clear).toHaveCount(0);
    await expect(radio(first, tone, "Prefer A")).toBeFocused();
    for (const name of choiceNames) {
      await expect(radio(first, tone, name)).not.toBeChecked();
    }
    await expect(radio(first, "Accuracy", "Prefer A")).toBeChecked();
    // The button submits nothing: the parent form was not submitted.
    await expect(summary(page)).toHaveCount(0);
    await expect(page.getByTestId("submitted")).toHaveText("null");

    // A pick after clearing works as usual, and so does clearing again.
    await page.keyboard.press("Space");
    await expect(radio(first, tone, "Prefer A")).toBeChecked();
    await clear.click();
    await expect(radio(first, tone, "Prefer A")).not.toBeChecked();

    await radio(first, "Helpfulness", "Tie").check();
    await radio(first, "Overall", "Prefer A").check();
    for (const index of [1, 2]) {
      const pair = comparison(page, index);
      for (const criterion of criteriaPairFixtures[index].criteria) {
        await radio(pair, criterion.label, "Prefer B").check();
      }
      await radio(pair, "Overall", "Prefer B").check();
    }
    await submitAll(page).click();

    await expect(page.getByTestId("submitted")).not.toHaveText("null");
    expect(await submittedDecisions(page)).toEqual([
      {
        responseAId: "criteria-001-a",
        responseBId: "criteria-001-b",
        preference: "a",
        criteria: [
          { criterionId: "accuracy", preference: "a" },
          { criterionId: "helpfulness", preference: "tie" },
          { criterionId: "tone", preference: null },
        ],
      },
      {
        responseAId: "criteria-002-a",
        responseBId: "criteria-002-b",
        preference: "b",
        criteria: [
          { criterionId: "accuracy", preference: "b" },
          { criterionId: "instructions", preference: "b" },
        ],
      },
      {
        responseAId: "criteria-003-a",
        responseBId: "criteria-003-b",
        preference: "b",
        criteria: [
          { criterionId: "accuracy", preference: "b" },
          { criterionId: "helpfulness", preference: "b" },
        ],
      },
    ]);
  });

  test("submits every decision together with exact payloads", async ({ page }) => {
    await gotoList(page);

    const [first, second, third] = [0, 1, 2].map((index) => comparison(page, index));

    await radio(first, "Accuracy", "Prefer A").check();
    await radio(first, "Helpfulness", "Prefer A").check();
    await radio(first, "Tone (optional)", "Neither is acceptable").check();
    await radio(first, "Overall", "Prefer A").check();
    await rationaleBox(first).fill("  B blames the customer.  ");

    await radio(second, "Instruction following", "Tie").check();
    await radio(second, "Accuracy", "Prefer A").check();
    await radio(second, "Overall", "Prefer A").check();

    await radio(third, "Accuracy", "Prefer A").check();
    await radio(third, "Helpfulness", "Prefer B").check();
    await radio(third, "Overall", "Neither is acceptable").check();
    await rationaleBox(third).fill("Neither handles an empty array well.");

    await submitAll(page).click();

    await expect(page.getByTestId("submitted")).not.toHaveText("null");
    await expect(summary(page)).toHaveCount(0);
    await expect(listForm(page).getByRole("alert")).toHaveCount(0);
    expect(await submittedDecisions(page)).toEqual([
      {
        responseAId: "criteria-001-a",
        responseBId: "criteria-001-b",
        preference: "a",
        rationale: "B blames the customer.",
        criteria: [
          { criterionId: "accuracy", preference: "a" },
          { criterionId: "helpfulness", preference: "a" },
          { criterionId: "tone", preference: "neither" },
        ],
      },
      {
        responseAId: "criteria-002-a",
        responseBId: "criteria-002-b",
        preference: "a",
        criteria: [
          { criterionId: "accuracy", preference: "a" },
          { criterionId: "instructions", preference: "tie" },
        ],
      },
      {
        responseAId: "criteria-003-a",
        responseBId: "criteria-003-b",
        preference: "neither",
        rationale: "Neither handles an empty array well.",
        criteria: [
          { criterionId: "accuracy", preference: "a" },
          { criterionId: "helpfulness", preference: "b" },
        ],
      },
    ]);
  });

  // All axe rules, including color-contrast, scoped to the harness.
  const scan = (page: Page) =>
    new AxeBuilder({ page }).include('[data-testid="example"]').analyze();

  // Each state gets its own page, and nothing queries the page after a scan:
  // in Firefox 159, a role locator run after axe on this page crashed the
  // content process (signal 11) in every CI attempt. Firefox still crashes
  // now and then in an axe scan after interaction (4 of 36 isolated runs),
  // which CI's retries absorb.
  for (const theme of ["light", "dark"] as const) {
    test(`has no axe violations in the ${theme} theme before submitting`, async ({
      page,
    }) => {
      await gotoList(page, { theme });
      expect((await scan(page)).violations).toEqual([]);
    });

    test(`has no axe violations in the ${theme} theme after a failed submit`, async ({
      page,
    }) => {
      await gotoList(page, { theme });

      // An answered optional criterion shows its clear button, and the
      // failed submit shows the summary and every validation message.
      // The first Tone group belongs to the first comparison. A region
      // locator here made the scan below crash Firefox 159 in every CI
      // attempt, so this one avoids naming the comparison regions.
      await listForm(page)
        .getByRole("radiogroup", { name: "Tone (optional)", exact: true })
        .first()
        .getByRole("radio", { name: "Prefer A", exact: true })
        .check();
      await submitAll(page).click();
      await expect(summary(page)).toBeVisible();
      await expect(
        listForm(page).getByRole("button", { name: "Clear answer for Tone" })
      ).toBeVisible();

      expect((await scan(page)).violations).toEqual([]);
    });
  }
});

// A phone-sized viewport with the list filling it. No isMobile, so this runs
// in every browser, Firefox included.
test.describe("Pairwise Compare list on a 320px viewport", () => {
  test.use({ viewport: { width: 320, height: 640 } });

  test("fits without horizontal overflow, before and after a failed submit", async ({
    page,
  }) => {
    await gotoList(page);

    for (const index of [0, 1, 2]) {
      const pair = comparison(page, index);
      const a = await pair.getByRole("region", { name: /^Response A\b/ }).boundingBox();
      const b = await pair.getByRole("region", { name: /^Response B\b/ }).boundingBox();
      if (!a || !b) throw new Error("Both response panels must be rendered.");
      expectOneColumn({ a, b });
    }
    await expectNoHorizontalOverflow(page);

    await radio(comparison(page, 0), "Tone (optional)", "Prefer A").check();
    await submitAll(page).click();
    await expect(summary(page)).toBeVisible();

    await expectNoHorizontalOverflow(page);
  });
});
