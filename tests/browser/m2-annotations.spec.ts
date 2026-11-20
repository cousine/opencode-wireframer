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

  // Review annotations render on the board and in the panel.
  await expect(page.getByText("2 open · 0 resolved")).toBeVisible();
  await expect(page.getByText("ann-001", { exact: true })).toBeVisible();
  await page.getByText("Revision prompt").click();
  await expect(page.getByTestId("annotation-prompt")).toContainText(
    "2 annotations to address.",
  );

  // Resolving a note removes it from the revision prompt.
  await page.getByRole("button", { name: "Resolve" }).first().click();
  await expect(page.getByText("1 open · 1 resolved")).toBeVisible();
  await expect(page.getByTestId("annotation-prompt")).toContainText(
    "1 annotation to address.",
  );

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
