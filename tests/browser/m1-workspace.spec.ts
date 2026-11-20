import { expect, test } from "@playwright/test";

test("renders a semantic wireframe document and round-trips its board", async ({
  page,
}) => {
  await page.goto("/");

  // Board initializes and renders the reference fixture.
  await expect(page.locator(".excalidraw")).toBeVisible();

  // Semantic id mapping resolves Excalidraw objects.
  await expect(page.getByText("create-key", { exact: true })).toBeVisible();
  await expect(page.getByText("key-list", { exact: true })).toBeVisible();
  await expect(
    page.getByText("settings-api-keys", { exact: true }),
  ).toBeVisible();

  // Saving serializes the board through the adapter.
  await page.getByRole("button", { name: "Save snapshot" }).click();
  await expect(page.getByText(/Snapshot saved/)).toBeVisible();

  const stored = await page.evaluate(() =>
    localStorage.getItem("wireframer.workspace.snapshot"),
  );
  expect(stored).toContain('"type": "wireframer-board"');
  expect(stored).toContain('"artifactId": "settings-api-keys"');
  expect(stored).toContain('"wireframeElementId": "create-key"');
  expect(stored).toContain('"wireframeElementId": "key-list"');

  // Review mode locks wireframe objects.
  await page.getByRole("button", { name: /Lock wireframe/ }).click();
  await expect(
    page.getByText(/Review mode: wireframe objects locked/),
  ).toBeVisible();
  await expect(page.getByText("review mode", { exact: true })).toBeVisible();

  // Restore from the persisted snapshot.
  await page.getByRole("button", { name: "Restore snapshot" }).click();
  await expect(
    page.getByText(/Restored revision rev-001/),
  ).toBeVisible();
});
