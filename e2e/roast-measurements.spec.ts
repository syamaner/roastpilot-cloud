import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

// Vitest's reader-to-headline snapshot binds this offline browser fixture to
// the real component. No warehouse or preview credentials are used.
const markup = readFileSync("e2e/fixtures/roast-measurements.html", "utf8");

test("offline v2 headline preserves labelled absence and independent observations", async ({ page }) => {
  await page.setContent(markup);
  await expect(page.getByRole("heading", { name: "Ethiopia" })).toBeVisible();
  const stats = page.locator("dl");
  await expect(stats.locator("dd", { hasText: /^Unavailable$/ })).toHaveCount(3);
  await expect(stats.locator("dd", { hasText: /^9:00$/ })).toHaveCount(1);
  await expect(stats.locator("dd", { hasText: /^210.0 °C$/ })).toHaveCount(1);
  await expect(stats).not.toContainText(/NaN|null/);
  await expect(stats).toMatchAriaSnapshot(`
    - term: Total roast time
    - definition: 9:00
    - term: First crack time
    - definition: Unavailable
    - term: First crack temp
    - definition: Unavailable
    - term: Drop temp
    - definition: 210.0 °C
    - term: Development %
    - definition: Unavailable
  `);
});
