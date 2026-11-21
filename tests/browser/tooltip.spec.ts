import { expect, test } from "@playwright/test";

test("top-bar tooltips hide after a mouse click and show on keyboard focus", async ({
  page,
}) => {
  await page.goto("/?artifact=settings-api-keys");
  await expect(page.locator(".excalidraw")).toBeVisible();

  const reload = page.getByRole("button", { name: "Reload revision" });
  const tooltip = page
    .locator('header [role="tooltip"]')
    .filter({ hasText: "re-render the current revision" });

  await reload.hover();
  await expect
    .poll(() => tooltip.evaluate((element) => getComputedStyle(element).opacity))
    .toBe("1");

  // A mouse click focuses the button, but the tooltip must not stay pinned
  // after the pointer leaves.
  await reload.click();
  await page.mouse.move(500, 600);
  await expect
    .poll(() => tooltip.evaluate((element) => getComputedStyle(element).opacity))
    .toBe("0");

  // Keyboard focus keeps the tooltip accessible. Focus the document body
  // first so Tab starts at the first control in the top bar.
  await page.evaluate(() => {
    document.body.tabIndex = -1;
    document.body.focus();
  });
  await page.keyboard.press("Tab");
  await expect(reload).toBeFocused();
  await expect
    .poll(() => tooltip.evaluate((element) => getComputedStyle(element).opacity))
    .toBe("1");
});
