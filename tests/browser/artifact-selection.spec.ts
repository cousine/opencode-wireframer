import { expect, test } from "@playwright/test";

test("remembers the selected artifact without a URL parameter", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator(".excalidraw")).toBeVisible();
  await page
    .getByRole("button", { name: "Artifact and revisions" })
    .click();

  await page.getByRole("button", { name: "Artifact dropdown" }).click();
  await page.getByRole("option", { name: "settings-api-keys" }).click();
  await expect(
    page.getByRole("button", { name: "Artifact dropdown" }),
  ).toContainText("settings-api-keys");

  // Drop the query parameter; the workspace should restore the saved choice.
  await page.goto("/");
  await expect(page.locator(".excalidraw")).toBeVisible();
  await page
    .getByRole("button", { name: "Artifact and revisions" })
    .click();
  await expect(
    page.getByRole("button", { name: "Artifact dropdown" }),
  ).toContainText("settings-api-keys");
});
