import { expect, test } from "@playwright/test";

test("mounts Excalidraw and completes the snapshot round-trip", async ({
  page,
}) => {
  await page.goto("/");

  // Board initializes.
  await expect(page.locator(".excalidraw")).toBeVisible();

  // Sample semantic objects are created programmatically.
  await page.getByRole("button", { name: "Load sample scene" }).click();
  await expect(page.getByText(/Sample wireframe created/)).toBeVisible();

  // Semantic id mapping resolves Excalidraw objects.
  await expect(
    page.getByRole("cell", { name: "poc-button", exact: true }),
  ).toBeVisible();

  // Serialize the board snapshot.
  await page.getByRole("button", { name: "Serialize board" }).click();
  await expect(page.getByText(/Snapshot saved/)).toBeVisible();

  const stored = await page.evaluate(() =>
    localStorage.getItem("wireframer.poc.snapshot"),
  );
  expect(stored).toContain('"type": "wireframer-board"');
  expect(stored).toContain('"wireframeElementId": "poc-button"');

  // Review mode locks wireframe objects.
  await page.getByRole("button", { name: /Lock wireframe/ }).click();
  await expect(page.getByText(/Review mode: wireframe objects locked/)).toBeVisible();

  // Restore from the persisted snapshot.
  await page.getByRole("button", { name: "Restore snapshot" }).click();
  await expect(page.getByText(/Restored revision rev-001/)).toBeVisible();
});
