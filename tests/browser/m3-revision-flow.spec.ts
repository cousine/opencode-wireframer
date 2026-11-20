import { expect, test, type Page } from "@playwright/test";

interface ArtifactPayload {
  revision: { id: string; boardStatus: "pending" | "attached" };
  annotations: {
    annotations: Array<{ id: string; status: "open" | "resolved" }>;
  };
  board: string | null;
}

async function readArtifact(page: Page): Promise<ArtifactPayload> {
  const response = await page.request.get(
    "/api/wireframes/settings-api-keys",
  );
  expect(response.ok()).toBeTruthy();
  return (await response.json()) as ArtifactPayload;
}

test("renders a pending revision, attaches the board and persists annotations", async ({
  page,
}) => {
  await page.goto("/?artifact=settings-api-keys");

  // The workspace loads the artifact and renders it in the browser.
  await expect(page.locator(".excalidraw")).toBeVisible();
  await expect(page.getByText("source: artifact store")).toBeVisible();

  // The pending board is attached by the worker, enabling approval later.
  await expect(page.getByText("board attached")).toBeVisible({
    timeout: 15_000,
  });
  await expect
    .poll(async () => (await readArtifact(page)).revision.boardStatus, {
      timeout: 15_000,
    })
    .toBe("attached");

  const attached = await readArtifact(page);
  expect(attached.board).toContain('"wireframeElementId": "create-key"');
  expect(attached.board).toContain('"annotationId": "ann-001"');

  // Annotations and the revision prompt come from the store revision.
  await expect(page.getByText("2 open · 0 resolved")).toBeVisible();
  await page.getByText("Revision prompt").click();
  await expect(page.getByTestId("annotation-prompt")).toContainText(
    "2 annotations to address.",
  );

  // Resolving a note is persisted through the dev bridge.
  await page.getByRole("button", { name: "Resolve" }).first().click();
  await expect(page.getByText("1 open · 1 resolved")).toBeVisible();
  await expect
    .poll(
      async () =>
        (await readArtifact(page)).annotations.annotations.find(
          (annotation) => annotation.id === "ann-001",
        )?.status,
      { timeout: 10_000 },
    )
    .toBe("resolved");
  await expect(page.getByTestId("annotation-prompt")).toContainText(
    "1 annotation to address.",
  );

  // Saving writes the current visual state back to the artifact store.
  await page.getByRole("button", { name: "Save snapshot" }).click();
  await expect(
    page.getByText(/Board saved to the artifact store/),
  ).toBeVisible();

  // Review mode protects the wireframe while leaving notes editable.
  await page.getByRole("button", { name: /Lock wireframe/ }).click();
  await expect(
    page.getByText(/Review mode: wireframe objects locked/),
  ).toBeVisible();
  await expect(page.getByText("review mode", { exact: true })).toBeVisible();
});
