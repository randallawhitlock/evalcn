import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

async function gotoExample(page: Page, params: Record<string, string> = {}) {
  const query = new URLSearchParams(params).toString();
  await page.goto(`/examples/rubric-builder${query ? `?${query}` : ""}`);
  // Interact only after React has hydrated the controlled inputs.
  await expect(page.getByTestId("example-container")).toHaveAttribute("data-hydrated", "true");
}

const field = (page: Page, name: string) => page.getByRole("textbox", { name, exact: true });
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name });
const save = (page: Page) => button(page, "Save rubric");
const group = (page: Page, name: string | RegExp) => page.getByRole("group", { name });
const announcements = (page: Page) => page.locator('[data-slot="rubric-builder"] [aria-live="polite"]');

/** Tabs forward until the locator has focus. Never relies on Tab wrapping around. */
async function tabTo(page: Page, target: Locator, limit = 80) {
  for (let presses = 0; presses < limit; presses++) {
    if (await target.evaluate((element) => element === document.activeElement)) return;
    await page.keyboard.press("Tab");
  }
  await expect(target).toBeFocused();
}

/** Shift+Tab until the locator has focus. */
async function shiftTabTo(page: Page, target: Locator, limit = 20) {
  for (let presses = 0; presses < limit; presses++) {
    if (await target.evaluate((element) => element === document.activeElement)) return;
    await page.keyboard.press("Shift+Tab");
  }
  await expect(target).toBeFocused();
}

/** Holds a key down, so the browser sends repeat events as it does for a held key. */
async function holdEnter(page: Page, repeats = 8) {
  await page.keyboard.down("Enter");
  for (let n = 0; n < repeats; n++) {
    await page.waitForTimeout(40);
    await page.keyboard.down("Enter");
  }
  await page.keyboard.up("Enter");
  // Anything a repeat set off has had time to settle.
  await page.waitForTimeout(150);
}

async function savedRubric(page: Page): Promise<{
  id: string;
  label?: string;
  criteria: { id: string; kind: string; label: string; [key: string]: unknown }[];
}> {
  return JSON.parse((await page.getByTestId("saved-rubric").textContent()) ?? "null");
}

async function noSidewaysScroll(page: Page) {
  const widths = await page.evaluate(() => {
    const container = document.querySelector('[data-testid="example-container"]');
    return {
      document: document.documentElement.scrollWidth,
      viewport: document.documentElement.clientWidth,
      container: container ? container.scrollWidth - container.clientWidth : 0,
    };
  });
  expect(widths.document, "the page doesn't scroll sideways").toBeLessThanOrEqual(widths.viewport);
  expect(widths.container, "the container doesn't scroll sideways").toBeLessThanOrEqual(0);
}

test.describe("Rubric Builder", () => {
  test("writes a two-criterion rubric and saves it from the keyboard alone at 320px", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await gotoExample(page, { start: "empty", width: "320" });

    await page.getByRole("button", { name: "Before the builder" }).focus();
    await tabTo(page, field(page, "Rubric id"));
    await page.keyboard.type("synthetic-two-criteria");

    // Criterion 1 is a 1 to 5 scale already. Its label fills its id when focus leaves it.
    await tabTo(page, field(page, "Label, criterion 1"));
    await page.keyboard.type("Accuracy");
    await expect(field(page, "Id, criterion 1")).toHaveValue("");
    await page.keyboard.press("Tab");
    await expect(field(page, "Id, criterion 1")).toHaveValue("accuracy");

    // Add a Yes / No criterion with the type select and the button.
    await tabTo(page, page.getByRole("combobox", { name: "Type of the new criterion" }));
    await page.keyboard.type("Y");
    await expect(page.getByRole("combobox", { name: "Type of the new criterion" })).toHaveValue("boolean");
    await page.keyboard.press("Tab");
    await expect(button(page, "Add criterion")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(field(page, "Label, criterion 2")).toBeFocused();
    await page.keyboard.type("Greets by name");

    // Move it up, from its own button, which sits above the fields.
    await shiftTabTo(page, button(page, "Move up criterion 2, Greets by name"));
    await page.keyboard.press("Enter");
    await expect(group(page, "Criterion 1: Greets by name")).toBeVisible();
    await expect(group(page, "Criterion 2: Accuracy")).toBeVisible();
    await expect(announcements(page)).toHaveText("Moved Greets by name to position 1 of 2.");
    await noSidewaysScroll(page);

    await page.keyboard.press("Control+Enter");
    await expect(page.getByTestId("save-count")).toHaveText("1");
    await expect(page.getByTestId("saved-revision")).toHaveText("null");
    const rubric = await savedRubric(page);
    expect(rubric.id).toBe("synthetic-two-criteria");
    expect(rubric.criteria.map((criterion) => [criterion.id, criterion.kind, criterion.label])).toEqual([
      ["greets-by-name", "boolean", "Greets by name"],
      ["accuracy", "numeric", "Accuracy"],
    ]);
    await noSidewaysScroll(page);
  });

  for (const theme of ["light", "dark"] as const) {
    test(`makes the confirming button look unlike Keep in the ${theme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      await gotoExample(page, { start: "existing", theme });
      await button(page, "Remove criterion 1, Accuracy").click();
      const keep = button(page, "Keep");
      const confirm = page.getByRole("alertdialog").getByRole("button", { name: "Remove", exact: true });
      const look = (locator: Locator) =>
        locator.evaluate((element) => {
          const style = getComputedStyle(element);
          return { color: style.color, border: style.borderTopColor };
        });
      const [kept, confirming] = [await look(keep), await look(confirm)];
      expect(confirming.color).not.toBe(kept.color);
      expect(confirming.border).not.toBe(kept.border);
      // Contrast of the words on the card is axe's check, in the axe test below.
    });
  }

  test("hydrates without a console error or warning", async ({ page }) => {
    // A draft's keys are random, so server and client markup differ if one reaches an attribute.
    const problems: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error" || message.type() === "warning") problems.push(message.text());
    });
    page.on("pageerror", (error) => problems.push(error.message));
    await gotoExample(page, { start: "existing", published: "1", test: "1" });
    await page.goto("/docs/rubric-builder");
    await expect(page.getByRole("heading", { name: "Example" })).toBeVisible();
    await expect(page.getByRole("alertdialog", { name: "Remove Accuracy?" })).toBeAttached();
    expect(problems).toEqual([]);
  });

  test("confirms a type change on an existing criterion, names the saved-score impact, and lists it as breaking", async ({
    page,
  }) => {
    await gotoExample(page, { start: "existing", published: "1" });
    const changes = page.getByRole("region", { name: "Changes from the published rubric" });
    await expect(changes.getByRole("status")).toHaveText("No changes from the published rubric.");

    const type = page.getByRole("combobox", { name: "Type, criterion 3" });
    await type.focus();
    await page.keyboard.type("Y");
    // The select keeps showing the old type until the change is confirmed.
    const confirmation = page.getByRole("alertdialog", { name: "Change Tone to Yes / No?" });
    await expect(confirmation).toBeVisible();
    await expect(confirmation).toContainText("Its options will be removed. Saved scores reference this criterion.");
    await expect(type).toHaveValue("categorical");
    await expect(button(page, "Keep")).toBeFocused();

    await page.keyboard.press("Tab");
    await expect(button(page, "Change type")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(confirmation).toHaveCount(0);
    await expect(type).toHaveValue("boolean");

    // A Yes / No criterion with blank labels and no scores is complete, so the draft is too.
    await expect(changes.getByRole("status")).toHaveText(
      "1 change affects scores saved against the published rubric:",
    );
    await expect(changes.getByRole("listitem")).toHaveText("Tone's type changed from Choice to Yes / No.");

    await save(page).click();
    await expect(page.getByTestId("save-count")).toHaveText("1");
    const revision = JSON.parse((await page.getByTestId("saved-revision").textContent()) ?? "null");
    expect(revision).toMatchObject({ status: "compared", comparable: false });
    expect((await savedRubric(page)).criteria[2]).toMatchObject({ id: "tone", kind: "boolean" });
  });

  test("keeps the type when the confirmation is dismissed with Escape, and puts focus back", async ({ page }) => {
    await gotoExample(page, { start: "existing" });
    const type = page.getByRole("combobox", { name: "Type, criterion 1" });
    await type.focus();
    await page.keyboard.type("C");
    await expect(page.getByRole("alertdialog", { name: "Change Accuracy to Choice?" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
    await expect(type).toHaveValue("numeric");
    await expect(type).toBeFocused();
  });

  test("runs a test, names the sample, and marks the result stale after an edit", async ({ page }) => {
    await gotoExample(page, { start: "existing", test: "1" });
    const testGroup = group(page, "Test the rubric");

    await button(page, "Run test").click();
    await expect(button(page, "Testing…")).toBeDisabled();
    await expect(testGroup.getByText("Tested on: Refund reply")).toBeVisible();
    await expect(announcements(page)).toContainText("Test finished. Score ");
    await expect(testGroup).not.toContainText("This result is for");
    // The sample's content stays out of sight until asked for.
    await expect(testGroup.getByText("Tested content")).toBeVisible();

    await field(page, "Label, criterion 1").fill("Accuracy of the facts");
    await expect(testGroup.getByText("This result is for an earlier version of the rubric.")).toBeVisible();
    await expect(testGroup.getByText("Tested on: Refund reply")).toBeVisible();

    // Another sample: the result says which one it was for.
    await page.getByRole("combobox", { name: "Sample" }).selectOption({ label: "Terse reply" });
    await expect(
      testGroup.getByText("This result is for Refund reply, not the sample now selected."),
    ).toBeVisible();
  });

  test("says why a test failed, and keeps the draft", async ({ page }) => {
    await gotoExample(page, { start: "existing", test: "1" });
    await page.getByRole("combobox", { name: "Sample" }).selectOption({ label: "A sample the test can't judge" });
    await button(page, "Run test").click();
    await expect(group(page, "Test the rubric").getByRole("alert")).toHaveText(
      "The test failed: The synthetic judge is offline.",
    );
    await expect(field(page, "Label, criterion 1")).toHaveValue("Accuracy");
  });

  test("saves once for a held Enter from a Label field, from Save, and adds one criterion from Add", async ({
    page,
  }) => {
    await gotoExample(page, { start: "existing" });

    await field(page, "Label, criterion 1").focus();
    await holdEnter(page);
    await expect(page.getByTestId("save-count")).toHaveText("1");

    // Save keeps its focus once the save settles, so the next held key lands on it too.
    await save(page).focus();
    await holdEnter(page);
    await expect(page.getByTestId("save-count")).toHaveText("2");

    await expect(page.getByRole("group", { name: /^Criterion \d+:/ })).toHaveCount(3);
    await button(page, "Add criterion").focus();
    await holdEnter(page);
    await expect(page.getByRole("group", { name: /^Criterion \d+:/ })).toHaveCount(4);
    await expect(page.getByTestId("save-count")).toHaveText("2");
  });

  test("keeps focus on the moved criterion, and on the other move button at either end", async ({ page }) => {
    await gotoExample(page, { start: "existing" });

    // Down from the middle to the end: Move down is now disabled, so focus goes to Move up.
    const down = button(page, "Move down criterion 2, Greets the customer by name");
    await down.focus();
    await page.keyboard.press("Enter");
    await expect(group(page, "Criterion 3: Greets the customer by name")).toBeVisible();
    await expect(button(page, "Move up criterion 3, Greets the customer by name")).toBeFocused();

    // Up from the middle to the start: Move up is now disabled, so focus goes to Move down.
    await button(page, "Move up criterion 2, Tone").focus();
    await page.keyboard.press("Enter");
    await expect(group(page, "Criterion 1: Tone")).toBeVisible();
    await expect(button(page, "Move down criterion 1, Tone")).toBeFocused();

    // Away from an end, focus stays on the same button of the moved criterion.
    await page.keyboard.press("Enter");
    await expect(group(page, "Criterion 2: Tone")).toBeVisible();
    await expect(button(page, "Move down criterion 2, Tone")).toBeFocused();
    await expect(announcements(page)).toHaveText("Moved Tone to position 2 of 3.");
  });

  test("puts focus on the next criterion after a removal, then the previous, then Add criterion", async ({
    page,
  }) => {
    await gotoExample(page, { start: "existing" });
    await page.evaluate(() => {
      const w = window as unknown as { log: string[] }; w.log = [];
      const n = (t: EventTarget | null) => t instanceof Element ? `${t.tagName}#${t.id}[${(t.textContent ?? "").slice(0, 24)}]` : String(t);
      for (const type of ["focusin", "focusout", "keydown", "keyup", "click", "blur"]) document.addEventListener(type, (e) => w.log.push(`${performance.now().toFixed(1)} ${type} ${n(e.target)} rel=${n((e as FocusEvent).relatedTarget ?? null)} active=${n(document.activeElement)}`), true);
      const f = HTMLElement.prototype.focus;
      HTMLElement.prototype.focus = function (o) { w.log.push(`${performance.now().toFixed(1)} CALL focus ${n(this)} connected=${this.isConnected} disabled=${(this as HTMLButtonElement).disabled}`); f.call(this, o); w.log.push(`${performance.now().toFixed(1)} AFTER focus active=${n(document.activeElement)} hasFocus=${document.hasFocus()}`); };
    });
    const confirmRemoval = async () => {
      await expect(button(page, "Keep")).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(page.getByRole("button", { name: "Remove", exact: true })).toBeFocused();
      await page.keyboard.press("Enter");
    };
    const firstFieldOf = (n: number) => page.getByRole("combobox", { name: `Type, criterion ${n}` });

    // The first of three: the next one takes its place, and focus goes to its first field.
    await button(page, "Remove criterion 1, Accuracy").focus();
    await page.keyboard.press("Enter");
    await confirmRemoval();
    await expect(group(page, "Criterion 1: Greets the customer by name")).toBeVisible();
    await expect(firstFieldOf(1)).toBeFocused();
    await expect(announcements(page)).toHaveText("Removed Accuracy.");

    // The last of two: the previous one.
    await button(page, "Remove criterion 2, Tone").focus();
    await page.keyboard.press("Enter");
    await confirmRemoval();
    await expect(group(page, "Criterion 2: Tone")).toHaveCount(0);
    await expect(firstFieldOf(1)).toBeFocused();

    // The only one: Add criterion.
    await button(page, "Remove criterion 1, Greets the customer by name").focus();
    await page.keyboard.press("Enter");
    await confirmRemoval();
    await expect(page.getByRole("group", { name: /^Criterion \d+:/ })).toHaveCount(0);
    await page.waitForTimeout(500);
    const state = await page.evaluate(() => ({ active: document.activeElement?.outerHTML.slice(0, 200), groups: [...document.querySelectorAll("fieldset")].length, log: (window as unknown as { log: string[] }).log.slice(-34) }));
    console.log((state.active?.includes("-add") ? "[ok] " : "[diag] ") + JSON.stringify(state, null, 1));
    await expect(button(page, "Add criterion")).toBeFocused();
  });

  test("keeps the move announcement when the Label field's blur fills the id", async ({ page }) => {
    await gotoExample(page, { start: "empty" });
    await button(page, "Add criterion").click();
    await expect(field(page, "Label, criterion 2")).toBeFocused();
    await page.keyboard.type("Clarity");
    await expect(field(page, "Id, criterion 2")).toHaveValue("");

    // A pointer press on Move up leaves focus in the field. The move then takes focus away, which fills the id.
    await button(page, "Move up criterion 2, Clarity").click();
    await expect(group(page, "Criterion 1: Clarity")).toBeVisible();
    await expect(field(page, "Id, criterion 1")).toHaveValue("clarity");
    await expect(announcements(page)).toHaveText("Moved Clarity to position 1 of 2.");
  });

  test("marks every problem on its field, summarizes them, and doesn't save", async ({ page }) => {
    await gotoExample(page, { start: "empty" });
    await save(page).click();

    const summary = page.getByRole("group", { name: /^\d+ problems? to fix before saving$/ });
    await expect(summary).toBeVisible();
    await expect(field(page, "Rubric id")).toHaveAttribute("aria-invalid", "true");
    await expect(field(page, "Label, criterion 1")).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByTestId("save-count")).toHaveText("0");

    // A summary button takes focus to that criterion's first invalid field.
    await summary.getByRole("button", { name: /^Criterion 1: / }).click();
    await expect(field(page, "Label, criterion 1")).toBeFocused();

    // Embedded: no form, no Save, the same problems shown.
    await gotoExample(page, { start: "empty", mode: "embedded" });
    await expect(page.getByRole("form")).toHaveCount(0);
    await expect(save(page)).toHaveCount(0);
    await expect(page.getByRole("group", { name: /problems? to fix before saving$/ })).toBeVisible();
  });

  test("gives every control its own accessible name, found by role", async ({ page }) => {
    await gotoExample(page, { start: "existing", published: "1", test: "1" });
    // Anchors and options are in the existing rubric. Open one problem so the issue buttons count too.
    await field(page, "Highest, criterion 1").fill("");
    await save(page).click();

    const snapshot = await page.getByRole("form", { name: "Rubric" }).ariaSnapshot();
    const named = [...snapshot.matchAll(/^\s*- (?:textbox|button|checkbox|radio|combobox) "([^"]+)"/gm)].map(
      (match) => match[1],
    );
    expect(named.length).toBeGreaterThan(60);
    const repeated = named.filter((name, index) => named.indexOf(name) !== index);
    expect(repeated).toEqual([]);

    // Spot-check that role queries reach the controls by their full names.
    await expect(field(page, "Score, option 2 of criterion 3")).toHaveValue("0.6");
    await expect(page.getByRole("checkbox", { name: "Counts toward the score, criterion 2" })).toBeChecked();
    await expect(page.getByRole("radio", { name: "Higher, criterion 1" })).toBeChecked();
    await expect(button(page, "Remove anchor 2 of criterion 1")).toBeVisible();
  });

  test("has no sideways scroll at 320px with every kind of criterion, problems, and a confirmation open", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await gotoExample(page, { start: "existing", published: "1", test: "1", width: "320" });
    await noSidewaysScroll(page);

    // Add one of each kind, with a long label, then show problems and open a confirmation.
    // By name, not by typed letter: Firefox and WebKit join letters typed close
    // together, so "Y" then "C" would search for "YC" and leave Yes / No chosen.
    for (const [index, kind] of ["Yes / No", "Choice", "Number scale"].entries()) {
      await page
        .getByRole("combobox", { name: "Type of the new criterion" })
        .selectOption({ label: kind });
      await button(page, "Add criterion").click();
      const type = page.getByRole("combobox", { name: `Type, criterion ${index + 4}` });
      await expect(type.locator("option:checked")).toHaveText(kind);
      await expect(field(page, `Label, criterion ${index + 4}`)).toBeFocused();
      await page.keyboard.type("A long label that has to wrap rather than push the page wider than its container");
    }
    await save(page).click();
    await expect(page.getByRole("group", { name: /problems? to fix before saving$/ })).toBeVisible();
    await button(page, "Remove criterion 1, Accuracy").click();
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await noSidewaysScroll(page);

    // The problems keep the test from running, and say so.
    await expect(button(page, "Run test")).toBeDisabled();
    await expect(page.getByText("Fix the problems above to run a test.")).toBeVisible();
  });

  test("collapses criteria from the keyboard at 320px, and a problem link opens the right one", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await gotoExample(page, { start: "existing", published: "1", width: "320" });
    const height = () => page.getByRole("form").evaluate((element) => element.getBoundingClientRect().height);
    const open = await height();

    await field(page, "Weight, criterion 3").fill("lots");
    await button(page, "Collapse all criteria").focus();
    await page.keyboard.press("Enter");
    await expect(field(page, "Label, criterion 1")).toBeHidden();
    await expect(button(page, "Collapse all criteria")).toBeFocused();
    expect(await height()).toBeLessThan(open / 2);
    await noSidewaysScroll(page);

    // Tab goes from one closed criterion's buttons to the next one's title.
    await tabTo(page, button(page, "Remove criterion 1, Accuracy"));
    await page.keyboard.press("Tab");
    const second = button(page, "Criterion 2: Greets the customer by name");
    await expect(second).toBeFocused();
    await page.keyboard.press("Space");
    await expect(field(page, "Label, criterion 2")).toBeVisible();

    await page.keyboard.press("Control+Enter");
    await expect(button(page, "Criterion 3: Tone")).toHaveAccessibleDescription(/1 problem$/);
    await button(page, "Criterion 3: 1 problem").click();
    await expect(field(page, "Weight, criterion 3")).toBeFocused();
    await expect(field(page, "Label, criterion 1")).toBeHidden();
  });

  // All axe rules, including color-contrast, scoped to the harness.
  const scan = (page: Page) => new AxeBuilder({ page }).include('[data-testid="example"]').analyze();

  test("has no axe violations in light and dark themes, with problems, a confirmation and a test result showing", async ({ page }) => {
    for (const theme of ["light", "dark"]) {
      for (const width of [null, "320"]) {
        const params: Record<string, string> = { start: "existing", published: "1", test: "1", theme };
        if (width !== null) params.width = width;
        await gotoExample(page, params);

        // A finished test, a breaking change, a problem and a confirmation, all at once.
        await button(page, "Run test").click();
        await expect(group(page, "Test the rubric").getByText("Tested on: Refund reply")).toBeVisible();
        await field(page, "Highest, criterion 1").fill("10");
        await field(page, "Weight, criterion 3").fill("");
        await save(page).click();
        await button(page, "Remove criterion 2, Greets the customer by name").click();
        await expect(page.getByRole("alertdialog")).toBeVisible();

        const { violations } = await scan(page);
        expect(violations, JSON.stringify(params)).toEqual([]);
      }
    }

    // Embedded, with problems.
    await gotoExample(page, { start: "empty", mode: "embedded", theme: "dark" });
    expect((await scan(page)).violations).toEqual([]);

    // Closed criteria, one with a problem.
    for (const theme of ["light", "dark"]) {
      await gotoExample(page, { start: "existing", theme });
      await field(page, "Weight, criterion 1").fill("lots");
      await button(page, "Collapse all criteria").click();
      await save(page).click();
      await expect(button(page, "Criterion 1: Accuracy")).toHaveAccessibleDescription(/1 problem$/);
      expect((await scan(page)).violations).toEqual([]);
    }
  });
});

test.describe("Rubric Builder docs page", () => {
  test("shows every state, says the rubric is invented, and takes neither focus nor scroll on load", async ({
    page,
  }) => {
    await page.goto("/docs/rubric-builder");
    await expect(page.getByText(/not benchmark results/).first()).toBeVisible();

    // The scripted states have run: a confirmation, three test outcomes and a save error.
    await expect(page.getByRole("alertdialog", { name: "Remove Accuracy?" })).toBeAttached();
    await expect(page.getByText("This result is for an earlier version of this sample.")).toBeAttached();
    await expect(page.getByText("This result is for Refund reply, not the sample now selected.")).toBeAttached();
    await expect(page.getByText("The test failed: The synthetic judge is offline.")).toBeAttached();
    await expect(page.getByText("Couldn't save the rubric. Your changes are still here.", { exact: true })).toBeAttached();
    // One section of changes from the published rubric on the whole page, in its own state.
    await expect(page.getByRole("region", { name: "Changes from the published rubric" })).toHaveCount(1);

    const where = await page.evaluate(() => ({
      scrollY: window.scrollY,
      focused: document.activeElement === document.body,
    }));
    expect(where).toEqual({ scrollY: 0, focused: true });
  });

  for (const scheme of ["light", "dark"] as const) {
    test(`has no axe violations in the ${scheme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto("/docs/rubric-builder");
      await expect(page.getByRole("heading", { name: "Example" })).toBeVisible();
      await expect(page.getByText("Couldn't save the rubric. Your changes are still here.", { exact: true })).toBeAttached();

      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations).toEqual([]);
    });
  }
});
