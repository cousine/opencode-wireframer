import { expect, test } from "@playwright/test";

test("resizes the sidebar from its left handle and remembers the width", async ({
  page,
}) => {
  await page.goto("/?artifact=settings-api-keys");
  await expect(page.locator(".excalidraw")).toBeVisible();

  const sidebar = page.getByTestId("sidebar-panel");
  const handle = page.getByRole("separator", { name: "Resize sidebar" });
  await expect(handle).toHaveAttribute("aria-valuenow", "344");

  const before = await sidebar.boundingBox();
  const grip = await handle.boundingBox();
  expect(before?.width ?? 0).toBeGreaterThan(300);
  expect(grip).not.toBeNull();

  await page.mouse.move(
    (grip?.x ?? 0) + (grip?.width ?? 0) / 2,
    (grip?.y ?? 0) + (grip?.height ?? 0) / 2,
  );
  await page.mouse.down();
  await page.mouse.move((grip?.x ?? 0) - 48, (grip?.y ?? 0) + 120, {
    steps: 8,
  });
  await page.mouse.up();

  await expect
    .poll(async () => (await sidebar.boundingBox())?.width ?? 0)
    .toBeGreaterThan((before?.width ?? 0) + 30);
  const widened = (await sidebar.boundingBox())?.width ?? 0;

  await page.reload();
  await expect(page.locator(".excalidraw")).toBeVisible();
  await expect
    .poll(async () => (await page.getByTestId("sidebar-panel").boundingBox())?.width ?? 0)
    .toBe(widened);
});
