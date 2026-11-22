import { expect, test } from "@playwright/test";

test("clicking an annotation card focuses it on the board", async ({ page }) => {
  await page.goto("/?artifact=packaged-api-keys");
  await expect(page.locator(".excalidraw")).toBeVisible();

  const card = page.locator('[data-annotation-id="ann-101"]');
  await card.scrollIntoViewIfNeeded();
  await card.getByText(/primary action/).click();

  await expect(
    page.getByText("Focused ann-101 on the board."),
  ).toBeVisible();
});
