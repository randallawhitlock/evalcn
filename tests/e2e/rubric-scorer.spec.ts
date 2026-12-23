import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

import { rubricFixtures } from "../../fixtures/rubrics";

// axe checks the DOM, so its findings do not depend on the browser engine.
// In Firefox, axe on the answered and docs pages crashes the content process
// itself (signal 11 in CI, reproducible locally with axe-core 4.12), which
// says nothing about the component. Chromium and WebKit run every axe test;
// Firefox runs every other test.
const FIREFOX_AXE_CRASH = "axe crashes Firefox's content process on this page";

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

/** Answers every required criterion of the default rubric by keyboard. */
async function completeRequiredCriteria(page: Page) {
  await answerWithKeyboard(page, criterion(page, /^Factual accuracy/), /^5: Accurate/);
  await answerWithKeyboard(page, criterion(page, /^Excess words/), /^0: None/);
  await answerWithKeyboard(page, criterion(page, /^Greets the customer/), /^Yes/);
  await answerWithKeyboard(page, criterion(page, /^Tone/), /^Neutral/);
  await answerWithKeyboard(page, criterion(page, /^Escalates when/), /^Not applicable/);
  await answerWithKeyboard(page, criterion(page, /^Reviewer confidence/), /^4(?!\d)/);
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

  test("wraps long unbroken labels and messages in a 320px container", async ({ page }) => {
    await gotoExample(page, { width: "320", fixture: "long-labels" });
    await expect(page.getByRole("heading", { name: /^Rubricunbroken/ })).toBeVisible();
    await expectNoHorizontalOverflow(page);

    // The result shows the label as a term, and an answer's issue message.
    await gotoExample(page, { width: "320", fixture: "long-labels", readonly: "1" });
    await expect(page.getByText(/is not one of the options/)).toBeVisible();
    await expectNoHorizontalOverflow(page);

    // Every reason an invalid rubric is rejected for.
    await gotoExample(page, { width: "320", fixture: "long-invalid" });
    await expect(page.getByText(/must be a finite number, 0 or above/).first()).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });

  test("fits a 320px container with the unmapped rubric", async ({ page }) => {
    await gotoExample(page, { width: "320", fixture: "unmapped" });

    await expect(page.getByTestId("example-container")).toContainText(
      "Not part of the aggregate"
    );
    await expectNoHorizontalOverflow(page);
  });

  // All axe rules, including color-contrast, scoped to the harness so that
  // site chrome around it is not part of this component's spec.
  const scan = (page: Page) =>
    new AxeBuilder({ page }).include('[data-testid="example"]').analyze();

  // Each state gets its own page, so a scan never runs after another.
  for (const theme of ["light", "dark"] as const) {
    test(`has no axe violations in the ${theme} theme before answering`, async ({
      page,
      browserName,
    }) => {
      test.skip(browserName === "firefox", FIREFOX_AXE_CRASH);
      await gotoExample(page, { theme });
      expect((await scan(page)).violations).toEqual([]);
    });

    test(`has no axe violations in the ${theme} theme after answering`, async ({
      page,
      browserName,
    }) => {
      test.skip(browserName === "firefox", FIREFOX_AXE_CRASH);
      await gotoExample(page, { theme });

      // Answers show the selected state.
      await criterion(page, /^Factual accuracy/)
        .getByRole("radio", { name: /^5: Accurate/ })
        .check();
      await criterion(page, /^Tone/).getByRole("radio", { name: /^Warm/ }).check();
      expect((await scan(page)).violations).toEqual([]);
    });

    test(`has no axe violations in the read-only result in the ${theme} theme`, async ({
      page,
      browserName,
    }) => {
      test.skip(browserName === "firefox", FIREFOX_AXE_CRASH);
      await gotoExample(page, { theme, readonly: "1" });

      await expect(page.getByTestId("example-container")).toContainText(
        /provisional/i
      );
      expect((await scan(page)).violations).toEqual([]);
    });
  }

  test("names a radio by its anchor label alone", async ({ page }) => {
    await gotoExample(page);

    const accuracy = criterion(page, /^Factual accuracy/);
    const accurate = accuracy.getByRole("radio", { name: "5: Accurate", exact: true });
    await accurate.check();
    // Selecting does not change the name, and the description stays a description.
    await expect(accuracy.getByRole("radio", { name: "5: Accurate", exact: true })).toBeChecked();
    await expect(accurate).toHaveAccessibleDescription("Every claim is supported.");
  });

  test("clears an optional answer with the keyboard", async ({ page }) => {
    await gotoExample(page);

    const notes = criterion(page, /^Formatting notes/);
    await answerWithKeyboard(page, notes, /^Plain text/);
    await page.keyboard.press("Tab");
    const clear = notes.getByRole("button", { name: "Clear answer" });
    await expect(clear).toBeFocused();
    await page.keyboard.press("Enter");

    await expect(notes.getByRole("radio", { checked: true })).toHaveCount(0);
  });

  test("stores typed decimals and negatives exactly in the number input", async ({
    page,
  }) => {
    await gotoExample(page, { fixture: "decimal" });

    const input = page.getByRole("spinbutton", { name: /Score from -50 to 50/ });
    const submit = page.getByRole("button", { name: "Submit scores" });
    const submitted = page.getByTestId("submitted");
    const typeAndSubmit = async (text: string) => {
      await input.clear();
      await input.pressSequentially(text);
      await submit.focus();
      await page.keyboard.press("Control+Enter");
    };
    const storedValue = async () => {
      const decision = JSON.parse((await submitted.textContent()) ?? "null") as {
        criteria: { answer: { value: number } }[];
      } | null;
      return decision?.criteria[0].answer.value ?? null;
    };

    // "1.05" used to be stored as 15 and "-0.5" as 0.5.
    await typeAndSubmit("1.05");
    await expect.poll(storedValue).toBe(1.05);
    await expect(input).toHaveValue("1.05");

    await typeAndSubmit("-0.5");
    await expect.poll(storedValue).toBe(-0.5);
    await expect(input).toHaveValue("-0.5");
  });

  test("warns about text that is not a number, and clears it", async ({ page }) => {
    await gotoExample(page, { fixture: "optional-number" });

    const input = page.getByRole("spinbutton", { name: /Score from/ });
    const message = page.getByText("Enter a number.", { exact: true });
    const rawIsBad = () =>
      input.evaluate((element) => (element as HTMLInputElement).validity.badInput);

    // From empty, where the value never changes, and after a readable number.
    for (const text of ["e", "1e"]) {
      await input.pressSequentially(text);
      expect(await rawIsBad()).toBe(true);
      // Not while typing: "-" and "1e" are on the way to a number.
      await expect(message).toHaveCount(0);
      await expect(input).not.toHaveAttribute("aria-invalid");

      await input.blur();
      await expect(message).toBeVisible();
      await expect(input).toHaveAttribute("aria-invalid", "true");
      await expect(input).toHaveAccessibleDescription("Enter a number.");

      await page.getByRole("button", { name: /^Clear answer/ }).click();
      await expect(message).toHaveCount(0);
      await expect(input).not.toHaveAttribute("aria-invalid");
      expect(await rawIsBad()).toBe(false);
    }

    // "Not applicable" replaces the text too. The warning must not move it out
    // from under a slow press, which would lose the click.
    await input.pressSequentially("1e");
    await page.locator("label").filter({ hasText: "Not applicable" }).click({ delay: 200 });
    await expect(message).toHaveCount(0);
    expect(await rawIsBad()).toBe(false);

    // Enter warns at once, and the form can't be submitted, however often.
    for (const key of ["Enter", "Control+Enter"]) {
      await input.pressSequentially("1e");
      await page.keyboard.press(key);
      await expect(message).toBeVisible();
      await page.keyboard.press(key);
      await expect(message).toBeVisible();
      await expect(page.getByTestId("submitted")).toHaveText("null");
      if (key === "Enter") await page.getByRole("button", { name: /^Clear answer/ }).click();
    }

    // Typing on removes the warning, and keeps what was typed.
    await input.pressSequentially("3");
    await expect(message).toHaveCount(0);
    await expect(input).toHaveValue("1e3");
    await expect(input).toBeFocused();
    await page.keyboard.press("Control+Enter");
    await expect(page.getByTestId("submitted")).toContainText('"value": 1000');
  });

  test("keeps focus in the number input when the response changes, and drops unreadable text", async ({
    page,
  }) => {
    await gotoExample(page, { fixture: "optional-number", swap: "1" });
    const input = page.getByRole("spinbutton", { name: /Score from/ });
    const swap = () =>
      page.evaluate(async () => {
        window.dispatchEvent(new Event("evalcn:next-response"));
        // Let React commit and the browser settle focus before the next key.
        for (let frame = 0; frame < 3; frame++) await new Promise(requestAnimationFrame);
      });

    await input.pressSequentially("12");
    await swap();
    await expect(input).toBeFocused();
    await page.keyboard.type("3");
    await expect(input).toHaveValue("123");

    await page.keyboard.type("e");
    expect(
      await input.evaluate((element) => (element as HTMLInputElement).validity.badInput)
    ).toBe(true);
    await swap();
    await expect(input).toBeFocused();
    await expect
      .poll(() =>
        input.evaluate((element) => (element as HTMLInputElement).validity.badInput)
      )
      .toBe(false);
    // The text is gone, so a new answer starts from empty.
    await page.keyboard.type("7");
    await expect(input).toHaveValue("7");
  });

  test("does not scroll the page back when a slow submit finishes", async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 400 });
    await gotoExample(page, { fixture: "optional-number", after: "slow" });
    const submit = page.getByRole("button", { name: "Submit scores" });
    await submit.focus();
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    await page.keyboard.press("Enter");
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(page.getByTestId("submitted")).not.toHaveText("null");
    await expect(submit).toBeFocused();
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });

  test("draws every control's border in the input color, at least 44px tall", async ({
    page,
  }) => {
    await gotoExample(page, { fixture: "optional-number" });
    const container = page.getByTestId("example-container");
    // Make the two border tokens differ, whatever the theme sets them to.
    await container.evaluate((element) => {
      element.style.setProperty("--input", "rgb(1, 2, 3)");
      element.style.setProperty("--border", "rgb(9, 9, 9)");
    });

    const check = async (control: Locator) => {
      const { color, height } = await control.evaluate((element) => ({
        color: getComputedStyle(element).borderTopColor,
        height: element.getBoundingClientRect().height,
      }));
      expect.soft(color, String(control)).toBe("rgb(1, 2, 3)");
      expect.soft(height, String(control)).toBeGreaterThanOrEqual(44);
    };

    await check(page.getByRole("spinbutton"));
    await check(page.locator("label").filter({ hasText: "Not applicable" }));
    await check(page.getByRole("button", { name: /^Clear answer/ }));
    const rationale = page.getByRole("textbox", { name: /^Rationale/ });
    await check(rationale);
    // Dragging the handle can't make it smaller than a target may be.
    await rationale.evaluate((element) => (element.style.height = "10px"));
    await check(rationale);

    await gotoExample(page);
    await container.evaluate((element) => {
      element.style.setProperty("--input", "rgb(1, 2, 3)");
      element.style.setProperty("--border", "rgb(9, 9, 9)");
    });
    await check(page.locator("label").filter({ hasText: "3: Mixed" }));
  });

  test("submits with Enter on the focused button and announces success", async ({
    page,
  }) => {
    await gotoExample(page);

    await completeRequiredCriteria(page);

    const submit = page.getByRole("button", { name: "Submit scores" });
    await expect(submit).toBeEnabled();
    await submit.focus();
    await page.keyboard.press("Enter");

    await expect(page.getByRole("status").filter({ hasText: "Scores submitted." })).toBeVisible();
    await expect(page.getByTestId("submitted")).not.toHaveText("null");
  });

  test("keeps focus in the form after a slow submit", async ({ page }) => {
    await gotoExample(page, { after: "keep", fixture: "optional-number" });
    const submit = page.getByRole("button", { name: "Submit scores" });
    await submit.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("submitted")).not.toHaveText("null");
    await expect(submit).toBeFocused();

    // Submit is off on an unscored response, so the heading takes focus instead.
    await gotoExample(page, { after: "next", fixture: "decimal" });
    await page.getByRole("spinbutton").fill("1");
    await page.keyboard.press("Control+Enter");
    await expect(page.getByTestId("submitted")).not.toHaveText("null");
    await expect(submit).toBeDisabled();
    await expect(
      page.getByRole("heading", { name: "Decimal score (synthetic)" })
    ).toBeFocused();
  });

  test("submits once for a held Enter key", async ({ page }) => {
    for (const params of [{}, { after: "keep" }] as Record<string, string>[]) {
      for (const from of ["button", "spinbutton"] as const) {
        await gotoExample(page, { fixture: "decimal", ...params });
        await page.getByRole("spinbutton").fill("1.05");
        await page
          .getByRole(from, { name: from === "button" ? "Submit scores" : /Score from/ })
          .focus();
        await holdEnter(page);
        await expect
          .soft(page.getByTestId("submitted"), `${from} ${JSON.stringify(params)}`)
          .toHaveAttribute("data-submits", "1");
      }
    }

    // A second press submits again, and a held Enter still types new lines.
    await page.getByRole("button", { name: "Submit scores" }).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("submitted")).toHaveAttribute("data-submits", "2");
    await expect(page.getByRole("button", { name: "Submit scores" })).toBeEnabled();
    const rationale = page.getByRole("textbox", { name: /^Rationale/ });
    await rationale.focus();
    await holdEnter(page);
    await expect(rationale).toHaveValue("\n".repeat(25));
  });

  test("announces success after Ctrl+Enter too", async ({ page }) => {
    await gotoExample(page);

    await completeRequiredCriteria(page);
    await page.getByRole("button", { name: "Submit scores" }).focus();
    await page.keyboard.press("Control+Enter");

    await expect(page.getByRole("status").filter({ hasText: "Scores submitted." })).toBeVisible();
  });
});

test.describe("Rubric Scorer docs page", () => {
  test("lists every reason for an invalid rubric in an alert", async ({ page }) => {
    await page.goto("/docs/rubric-scorer");

    const alert = page
      .getByRole("region", { name: "An invalid rubric" })
      .getByRole("alert")
      .filter({ hasText: "must be greater than min" });
    await expect(alert).toBeVisible();
    await expect(alert).toContainText("tone");
    await expect(alert).toContainText(/duplicate|more than once|unique/i);
    // No inputs for an invalid rubric.
    await expect(alert.getByRole("radio")).toHaveCount(0);
  });

  for (const scheme of ["light", "dark"] as const) {
    test(`has no axe violations in the ${scheme} theme with several scorers`, async ({
      page,
      browserName,
    }) => {
      test.skip(browserName === "firefox", FIREFOX_AXE_CRASH);
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto("/docs/rubric-scorer");
      await expect(page.getByRole("heading", { name: "Example" })).toBeVisible();

      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations).toEqual([]);
    });
  }
});
