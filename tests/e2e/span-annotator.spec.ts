import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

import { spanInitialValues, spanSources } from "../../fixtures/spans";

// Precaution carried over from tests/e2e/review-queue.spec.ts, where axe
// crashes Firefox's content process on some pages. It has not been verified
// for this page. Chromium and WebKit run the axe test; Firefox runs every
// other test, and skips it unless EVALCN_E2E_FIREFOX_AXE=1 is set.
const FIREFOX_AXE_CRASH = "axe crashes Firefox's content process on this page";

async function gotoExample(page: Page, params: Record<string, string> = {}) {
  const query = new URLSearchParams(params).toString();
  await page.goto(`/examples/span-annotator${query ? `?${query}` : ""}`);
  // Interact only after React has hydrated the controlled state.
  await expect(page.getByTestId("example-container")).toHaveAttribute(
    "data-hydrated",
    "true"
  );
}

function tagButton(page: Page, name: RegExp): Locator {
  return page.getByRole("button", { name });
}

/** Presses Tab until the locator has focus. */
async function tabTo(page: Page, target: Locator, limit = 30) {
  for (let presses = 0; presses < limit; presses++) {
    if (await target.evaluate((element) => element === document.activeElement)) {
      return;
    }
    await page.keyboard.press("Tab");
  }
  await expect(target).toBeFocused();
}

async function readDecision(page: Page) {
  const text = (await page.getByTestId("last-decision").textContent()) ?? "";
  return JSON.parse(text) as {
    sourceId: string;
    revision: string;
    spans: { sourceId: string; start: number; end: number; quote: string; tagId: string }[];
  };
}

/**
 * The viewport point at a source offset in the rendered text. Walks the text
 * nodes of the text block, skipping the visually hidden decoration text, the
 * way the component counts offsets.
 */
async function pointAt(page: Page, offset: number) {
  return page.evaluate((wanted) => {
    const block = document.querySelector("[data-span-text]");
    if (!block) throw new Error("No text block");
    const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    let seen = 0;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.parentElement?.closest("[data-span-decoration]")) continue;
      const length = node.textContent?.length ?? 0;
      if (wanted <= seen + length) {
        const range = document.createRange();
        range.setStart(node, wanted - seen);
        range.setEnd(node, wanted - seen);
        const rect = range.getClientRects()[0] ?? range.getBoundingClientRect();
        return { x: rect.left, y: rect.top + rect.height / 2 };
      }
      seen += length;
    }
    throw new Error(`Offset ${wanted} is past the text`);
  }, offset);
}

async function dragSelect(page: Page, from: number, to: number) {
  const start = await pointAt(page, from);
  const end = await pointAt(page, to);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 8 });
  await page.mouse.up();
}

/**
 * Whether focus is on the locator's element. Counts matches that also match
 * :focus, rather than evaluating a function over elements (see the Firefox
 * note in review-queue.spec.ts).
 */
async function hasFocus(locator: Locator) {
  return (await locator.and(locator.page().locator(":focus")).count()) > 0;
}

/**
 * Changes the source's revision through the harness's revise=1 hook. It is a
 * window event, so neither focus nor the selection moves on its own.
 */
async function reviseTo(page: Page, revision: string) {
  await page.evaluate((detail) => {
    window.dispatchEvent(new CustomEvent("evalcn:span-revision", { detail }));
  }, revision);
}

const plain = spanSources[0];
const seed = spanInitialValues[0][0];
const trip = spanSources[1];
const crlf = spanSources[2];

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

test.describe("Span Annotator", () => {
  test("submits once for a held Enter key", async ({ page }) => {
    for (const params of [{ instant: "1" }, {}] as Record<string, string>[]) {
      await gotoExample(page, params);
      await page.getByRole("button", { name: "Submit annotations" }).focus();
      await holdEnter(page);
      await expect
        .soft(page.getByTestId("last-decision"), JSON.stringify(params))
        .toHaveAttribute("data-submits", "1");
    }
  });

  test("tags a span and submits from the keyboard alone at 320px", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await gotoExample(page, { width: "320", required: "1" });

    const toggle = page.getByRole("button", { name: "Select with the keyboard" });
    await tabTo(page, toggle);
    await page.keyboard.press("Enter");

    const textarea = page.getByRole("textbox", { name: "Response text" });
    await expect(textarea).toBeFocused();

    // Real key presses, so the selection reaches the component from the browser.
    for (let count = 0; count < 5; count++) {
      await page.keyboard.press("Shift+ArrowRight");
    }
    await expect(page.getByText(`Selected: “${plain.text.slice(0, 5)}”`)).toBeVisible();

    await page.keyboard.press("Enter");
    const first = tagButton(page, /^UNS Unsupported claim/);
    await expect(first).toBeFocused();
    await page.keyboard.press("Enter");

    await expect(page.getByText(/^Tagged “The H” as Unsupported claim/)).toBeAttached();
    await expect(page.getByRole("list", { name: "Tagged spans" }).getByRole("listitem")).toHaveCount(2);
    await expect(textarea).toBeFocused();

    const submit = page.getByRole("button", { name: "Submit annotations" });
    await tabTo(page, submit);
    await page.keyboard.press("Enter");
    await expect(page.getByText("Annotations submitted.")).toBeVisible();

    const decision = await readDecision(page);
    expect(decision.sourceId).toBe(plain.id);
    expect(decision.spans).toHaveLength(2);
    for (const span of decision.spans) {
      expect(span.sourceId).toBe(plain.id);
      expect(span.quote).toBe(plain.text.slice(span.start, span.end));
    }
    expect(decision.spans[0]).toMatchObject({ start: 0, end: 5, quote: "The H" });

    const widths = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      viewport: window.innerWidth,
    }));
    expect(widths.scroll).toBeLessThanOrEqual(widths.viewport);
  });

  test("doesn't tag when Enter is held down in the textarea", async ({ page }) => {
    await gotoExample(page);

    const items = page.getByRole("list", { name: "Tagged spans" }).getByRole("listitem");
    await expect(items).toHaveCount(1);
    const startCount = await items.count();

    await page.getByRole("button", { name: "Select with the keyboard" }).click();
    const textarea = page.getByRole("textbox", { name: "Response text" });
    await expect(textarea).toBeFocused();
    for (let count = 0; count < 5; count++) {
      await page.keyboard.press("Shift+ArrowRight");
    }
    await expect(page.getByText(`Selected: “${plain.text.slice(0, 5)}”`)).toBeVisible();

    // The first down moves focus from the textarea to the first tag button.
    // The second is the held key's repeat, and it lands on that button.
    await page.keyboard.down("Enter");
    await page.keyboard.down("Enter");
    await page.keyboard.up("Enter");

    // Focus stays on the button, which a tag would have moved back to the textarea.
    await expect(tagButton(page, /^UNS Unsupported claim/)).toBeFocused();
    // Not retried: no tag was added, so the count is still the starting one.
    expect(await items.count()).toBe(startCount);
  });

  test("submits with Ctrl+Enter from the keyboard textarea", async ({ page }) => {
    await gotoExample(page);

    await page.getByRole("button", { name: "Select with the keyboard" }).click();
    const textarea = page.getByRole("textbox", { name: "Response text" });
    await expect(textarea).toBeFocused();
    await page.keyboard.press("Control+Enter");

    await expect(page.getByText("Annotations submitted.")).toBeVisible();
    const decision = await readDecision(page);
    expect(decision.sourceId).toBe(plain.id);
    expect(decision.spans).toHaveLength(1);
    expect(decision.spans[0].quote).toBe(seed.quote);
    // The shortcut neither edits the read-only textarea nor moves focus out of it.
    await expect(textarea).toBeFocused();
    await expect(textarea).toHaveValue(plain.text.replace(/\r\n?/g, "\n"));
  });

  test("keeps source offsets on CRLF text in the keyboard textarea", async ({ page }) => {
    await gotoExample(page, { source: "2" });

    await page.getByRole("button", { name: "Select with the keyboard" }).click();
    const textarea = page.getByRole("textbox", { name: "Response text" });
    await expect(textarea).toBeFocused();

    // "  Step one: open the box." is 25 characters, then a line break (one
    // character in the textarea, two in the source), a tab and "Che".
    const typed = 25 + 1 + 1 + 3;
    for (let count = 0; count < typed; count++) {
      await page.keyboard.press("Shift+ArrowRight");
    }
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");

    await page.getByRole("button", { name: "Submit annotations" }).click();
    await expect(page.getByText("Annotations submitted.")).toBeVisible();

    const decision = await readDecision(page);
    expect(decision.spans).toHaveLength(1);
    const [span] = decision.spans;
    expect(span.start).toBe(0);
    // One more than the textarea's offset: the source keeps "\r\n".
    expect(span.end).toBe(typed + 1);
    expect(span.quote).toBe(crlf.text.slice(span.start, span.end));
    expect(span.quote).toContain("\r\n");
    expect(span.quote.endsWith("\tChe")).toBe(true);
  });

  test("tags a mouse selection without decoration text in the quote", async ({ page }) => {
    await gotoExample(page);

    const noOverlap = "This overlaps a tagged span";
    const tagButtons = [
      tagButton(page, /^UNS Unsupported claim/),
      tagButton(page, /^ERR Factual error/),
      tagButton(page, /^UNC Unclear/),
    ];

    // From just before the tagged highlight to just after it: an overlap.
    await dragSelect(page, seed.start - 6, seed.end + 6);
    await expect(page.getByText(noOverlap)).toBeVisible();
    for (const button of tagButtons) await expect(button).toBeDisabled();

    // Ends exactly where the highlight starts: no overlap, and the hidden
    // decoration text of the highlight stays out of the quote.
    const from = plain.text.indexOf("Every");
    await dragSelect(page, from, seed.start);
    await expect(page.getByText(noOverlap)).toHaveCount(0);
    const quote = plain.text.slice(from, seed.start);
    await expect(page.getByText(`Selected: “${quote}”`)).toBeVisible();

    // Clicking a tag button must not move the selection first.
    await tagButtons[1].click();
    await expect(page.getByText(/^Tagged “Every cable is ?” as Factual error/)).toBeAttached();

    await page.getByRole("button", { name: "Submit annotations" }).click();
    await expect(page.getByText("Annotations submitted.")).toBeVisible();

    const decision = await readDecision(page);
    expect(decision.spans).toHaveLength(2);
    for (const span of decision.spans) {
      expect(span.quote).toBe(plain.text.slice(span.start, span.end));
    }
    expect(decision.spans[0]).toMatchObject({ start: from, end: seed.start, quote, tagId: "error" });
    expect(decision.spans[1].quote).toBe(seed.quote);
  });

  test("keeps the span list when a submit fails, then submits", async ({ page }) => {
    await gotoExample(page, { fail: "1" });

    const items = page.getByRole("list", { name: "Tagged spans" }).getByRole("listitem");
    await expect(items).toHaveCount(1);

    const submit = page.getByRole("button", { name: "Submit annotations" });
    await submit.click();
    await expect(page.getByText("Could not submit. Try again.")).toBeVisible();
    await expect(items).toHaveCount(1);
    await expect(page.getByTestId("last-decision")).toHaveText("");

    await submit.click();
    await expect(page.getByText("Annotations submitted.")).toBeVisible();
    const decision = await readDecision(page);
    expect(decision.spans).toHaveLength(1);
    expect(decision.spans[0].quote).toBe(seed.quote);
  });

  test("keeps focus in the annotator and drops the selection when the revision changes", async ({
    page,
  }) => {
    await gotoExample(page, { source: "1", revise: "1" });

    const toggle = page.getByRole("button", { name: "Select with the keyboard" });
    const controls = [
      tagButton(page, /^UNS Unsupported claim/),
      tagButton(page, /^ERR Factual error/),
      tagButton(page, /^UNC Unclear/),
      page.getByRole("button", { name: "Clear selection" }),
    ];
    async function expectNothingPending() {
      await expect(page.getByText("Select some text to tag it.")).toBeVisible();
      for (const control of controls) await expect(control).toBeDisabled();
    }

    // A mouse selection in the text: the new revision drops it, and the
    // browser's own selection goes too, so a later selectionchange can't
    // bring it back.
    const from = trip.text.indexOf("snacks");
    await dragSelect(page, from, from + "snacks".length);
    await expect(page.getByText("Selected: “snacks”")).toBeVisible();
    await reviseTo(page, "r2");
    await expect.poll(() => page.evaluate(() => document.getSelection()?.toString() ?? "")).toBe("");
    await expectNothingPending();

    // Keyboard only: focus is on a tag button, which the new revision
    // disables. Focus moves to the keyboard toggle.
    await tabTo(page, toggle);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("textbox", { name: "Response text" })).toBeFocused();
    for (let count = 0; count < 3; count++) {
      await page.keyboard.press("Shift+ArrowRight");
    }
    await expect(page.getByText(`Selected: “${trip.text.slice(0, 3)}”`)).toBeVisible();
    await page.keyboard.press("Enter");
    await expect.poll(() => hasFocus(controls[0])).toBe(true);

    await reviseTo(page, "r3");
    await expect.poll(() => hasFocus(toggle)).toBe(true);
    await expectNothingPending();

    // A blank revision is an invalid configuration, which shows only the
    // heading and an alert. Focus moves from the toggle to the heading.
    await reviseTo(page, " ");
    await expect(page.getByTestId("example").getByRole("alert")).toContainText(
      "The source text needs a revision."
    );
    const heading = page.getByRole("heading", { level: 2, name: trip.label });
    await expect.poll(() => hasFocus(heading)).toBe(true);
    await expect(heading).toHaveAttribute("tabindex", "-1");
  });

  // All axe rules, including color-contrast, scoped to the harness so that
  // site chrome around it is not part of this component's spec.
  const scan = (page: Page) =>
    new AxeBuilder({ page }).include('[data-testid="example"]').analyze();

  test("has no axe violations in light and dark themes", async ({ page, browserName }) => {
    test.skip(
      browserName === "firefox" && process.env.EVALCN_E2E_FIREFOX_AXE !== "1",
      FIREFOX_AXE_CRASH
    );

    for (const theme of ["light", "dark"]) {
      await gotoExample(page, { theme });
      let result = await scan(page);
      expect(result.violations, `${theme} default`).toEqual([]);

      await page.getByRole("button", { name: "Select with the keyboard" }).click();
      await expect(page.getByRole("textbox", { name: "Response text" })).toBeFocused();
      result = await scan(page);
      expect(result.violations, `${theme} keyboard mode`).toEqual([]);
    }
  });
});
