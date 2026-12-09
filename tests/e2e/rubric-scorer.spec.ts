import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

import { rubricFixtures } from "../../fixtures/rubrics";

// The harness renders the first rubric of fixtures/rubrics.ts by default.
const defaultFixture = rubricFixtures[0];

async function gotoExample(page: Page, params: Record<string, string> = {}) {
  const query = new URLSearchParams(params).toString();
  await page.goto(`/examples/rubric-scorer${query ? `?${query}` : ""}`);
  // Interact only after React has hydrated the controlled inputs.
  await expect(page.getByTestId("example-container")).toHaveAttribute(
    "data-hydrated",
    "true"
  );
}

function criterion(page: Page, label: RegExp): Locator {
  return page.getByRole("group", { name: label });
}

async function isFocused(locator: Locator) {
  return locator.evaluate((element) => element === document.activeElement);
}

/**
 * Answers one criterion with the keyboard alone: Tab until focus enters the
 * radio group, then arrow keys (which select, as in any native radio group)
 * until the wanted option is checked.
 */
async function answerWithKeyboard(
  page: Page,
  group: Locator,
  option: RegExp
) {
  const radios = group.getByRole("radio");
  const target = group.getByRole("radio", { name: option });

  for (let presses = 0; presses < 40; presses++) {
    if (await radios.evaluateAll((all) => all.some((radio) => radio === document.activeElement))) {
      break;
    }
    await page.keyboard.press("Tab");
  }

  for (let presses = 0; presses < 12 && !(await target.isChecked()); presses++) {
    if (await isFocused(target)) {
      await page.keyboard.press("Space");
    } else {
      await page.keyboard.press("ArrowDown");
    }
  }
  await expect(target).toBeChecked();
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

test.describe("Rubric Scorer", () => {
  test("completes a review with the keyboard alone", async ({ page }) => {
    await gotoExample(page);

    const submitted = page.getByTestId("submitted");
    const submit = page.getByRole("button", { name: "Submit scores" });
    await expect(submitted).toHaveText("null");
    await expect(submit).toBeDisabled();

    await answerWithKeyboard(page, criterion(page, /^Factual accuracy/), /^5: Accurate/);
    await page.keyboard.press("Tab");
    await expect(
      page.getByRole("textbox", { name: /^Rationale for Factual accuracy/ })
    ).toBeFocused();
    await page.keyboard.type("Every claim matches the ticket.");

    await answerWithKeyboard(page, criterion(page, /^Excess words/), /^0: None/);
    await answerWithKeyboard(page, criterion(page, /^Greets the customer/), /^Yes/);
    await answerWithKeyboard(page, criterion(page, /^Tone/), /^Neutral/);
    await answerWithKeyboard(page, criterion(page, /^Escalates when/), /^Not applicable/);
    await answerWithKeyboard(page, criterion(page, /^Reviewer confidence/), /^4(?!\d)/);

    await expect(submit).toBeEnabled();
    await submit.focus();
    await page.keyboard.press("Control+Enter");
    await expect(submitted).not.toHaveText("null");

    const decision: unknown = JSON.parse((await submitted.textContent()) ?? "");
    expect(decision).toMatchObject({
      rubricId: defaultFixture.rubric.id,
      responseId: defaultFixture.response.id,
    });
    expect(decision).toHaveProperty("aggregate");
    const { aggregate, criteria } = decision as {
      aggregate: number;
      criteria: { criterionId: string; rationale?: string }[];
    };
    // (3 * 1 + 1 * 1 + 1 * 1 + 2 * 0.6) / 7: N/A and weight 0 stay out.
    expect(aggregate).toBeCloseTo(6.2 / 7, 10);
    expect(criteria.find((item) => item.criterionId === "accuracy")?.rationale).toBe(
      "Every claim matches the ticket."
    );
  });

  test("keeps submit disabled and says why while required criteria are unscored", async ({
    page,
  }) => {
    await gotoExample(page);

    await expect(page.getByRole("button", { name: "Submit scores" })).toBeDisabled();
    await expect(page.getByTestId("example-container")).toContainText(
      "No result"
    );
  });

  test("fits a 320px container without horizontal overflow", async ({ page }) => {
    await gotoExample(page, { width: "320" });

    await expect(criterion(page, /^Factual accuracy/)).toBeVisible();
    await expectNoHorizontalOverflow(page);

    await criterion(page, /^Factual accuracy/)
      .getByRole("radio", { name: /^3: Mixed/ })
      .check();
    await expectNoHorizontalOverflow(page);
  });

  test("fits a 320px container with the unmapped rubric", async ({ page }) => {
    await gotoExample(page, { width: "320", fixture: "unmapped" });

    await expect(page.getByTestId("example-container")).toContainText(
      "Not part of the aggregate"
    );
    await expectNoHorizontalOverflow(page);
  });

  for (const theme of ["light", "dark"] as const) {
    test(`has no axe violations in the ${theme} theme`, async ({ page }) => {
      await gotoExample(page, { theme });

      // All axe rules, including color-contrast, scoped to the harness so
      // that site chrome around it is not part of this component's spec.
      const scan = () =>
        new AxeBuilder({ page }).include('[data-testid="example"]').analyze();

      expect((await scan()).violations, "before answering").toEqual([]);

      // Scan again with answers, which shows the selected state.
      await criterion(page, /^Factual accuracy/)
        .getByRole("radio", { name: /^5: Accurate/ })
        .check();
      await criterion(page, /^Tone/).getByRole("radio", { name: /^Warm/ }).check();
      expect((await scan()).violations, "after answering").toEqual([]);
    });

    test(`has no axe violations in the read-only result in the ${theme} theme`, async ({
      page,
    }) => {
      await gotoExample(page, { theme, readonly: "1" });

      await expect(page.getByTestId("example-container")).toContainText(
        /provisional/i
      );
      const { violations } = await new AxeBuilder({ page })
        .include('[data-testid="example"]')
        .analyze();
      expect(violations).toEqual([]);
    });
  }
});
