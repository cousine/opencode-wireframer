import { expect, test } from "@playwright/test";

test("clicking an annotation card focuses it on the board", async ({ page }) => {
  await page.goto("/?artifact=packaged-api-keys");
  await expect(page.locator(".excalidraw")).toBeVisible();

  const card = page.locator('[data-annotation-id="ann-101"]');
  await card.scrollIntoViewIfNeeded();
  await card.getByText(/primary action/).click();

  await expect(page.getByTestId("status-message")).toHaveText(
    "Focused ann-101 on the board.",
  );
  await expect(
    page.getByTestId("toast").filter({ hasText: "Focused ann-101" }),
  ).toHaveCount(0);
});

test("replies to an annotation thread", async ({ page }) => {
  await page.goto("/?artifact=packaged-api-keys");
  await expect(page.locator(".excalidraw")).toBeVisible();

  const card = page.locator('[data-annotation-id="ann-101"]');
  await card.scrollIntoViewIfNeeded();
  await card.getByRole("button", { name: "Reply" }).click();
  await card.getByLabel("Reply to ann-101").fill("Thanks, will keep it.");
  await card.getByRole("button", { name: "Send" }).click();

  await expect(card.getByText("Thanks, will keep it.")).toBeVisible();
  await expect
    .poll(async () => {
      const payload = (await page.request
        .get("/api/wireframes/packaged-api-keys/revisions/rev-001")
        .then((response) => response.json())) as {
        annotations: {
          annotations: Array<{
            id: string;
            replies?: Array<{ body: string; source?: string }>;
          }>;
        };
      };
      const thread = payload.annotations.annotations.find(
        (annotation) => annotation.id === "ann-101",
      );
      return thread?.replies?.[0]?.body;
    })
    .toBe("Thanks, will keep it.");
});

test("enters and leaves canvas annotate mode", async ({ page }) => {
  await page.goto("/?artifact=packaged-api-keys");
  await expect(page.locator(".excalidraw")).toBeVisible();

  await page.getByRole("button", { name: "Annotate" }).click();
  await expect(page.getByTestId("annotate-overlay")).toBeVisible();
  await expect(
    page.getByText("Click an element or drag an area to annotate"),
  ).toBeVisible();

  await page.getByRole("button", { name: "Stop annotating" }).click();
  await expect(page.getByTestId("annotate-overlay")).toHaveCount(0);
});

test("toggles annotation markers on the canvas", async ({ page }) => {
  await page.goto("/?artifact=packaged-api-keys");
  await expect(page.locator(".excalidraw")).toBeVisible();

  await page.getByRole("button", { name: "Hide annotations" }).click();
  await expect(page.getByTestId("status-message")).toHaveText(
    "Annotations hidden on the canvas. Notes remain in the sidebar.",
  );
  await expect(
    page.getByRole("button", { name: "Show annotations" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Show annotations" }).click();
  await expect(page.getByTestId("status-message")).toHaveText(
    "Annotations shown on the canvas.",
  );
});
