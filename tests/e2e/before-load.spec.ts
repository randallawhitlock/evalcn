import { expect, test } from "@playwright/test";

// A page rendered on the server shows its forms before React has loaded. With
// no script at all, the page stays that way for the whole test.
test.use({ javaScriptEnabled: false });

for (const slug of [
  "confidence-rating",
  "human-review-workbench",
  "pairwise-compare",
  "pairwise-compare-list",
  "review-queue",
  "rubric-builder",
  "rubric-scorer",
  "span-annotator",
]) {
  test(`${slug}: saving before React has loaded keeps the page and its answers`, async ({
    page,
  }) => {
    await page.goto(`/examples/${slug}`);
    const form = page.locator("form");
    await expect(form).toHaveCount(1);
    const url = page.url();
    const requests: string[] = [];
    page.on("request", (request) => {
      if (request.isNavigationRequest()) requests.push(request.url());
    });

    const radio = form.getByRole("radio").first();
    if ((await radio.count()) > 0) await radio.press("Space");
    const submit = form.locator('button[type="submit"]');
    // Some forms turn Save off, or ask for an answer, until they are complete.
    // One that starts out complete does neither.
    await submit.evaluate((button: HTMLButtonElement) => {
      button.disabled = false;
      if (button.form) button.form.noValidate = true;
    });
    await submit.click();
    // Long enough for a submit to leave the page.
    await page.waitForTimeout(500);

    expect(requests).toEqual([]);
    expect(page.url()).toBe(url);
    if ((await radio.count()) > 0) await expect(radio).toBeChecked();
  });
}
