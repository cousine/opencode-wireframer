import { expect, test, type Page } from "@playwright/test";

const ORIGIN = "http://127.0.0.1:4399";

interface ArtifactPayload {
  manifest: { approvals: Array<{ approvedBy?: string }> };
  revision: { boardStatus: "pending" | "attached" };
  annotations: {
    annotations: Array<{ id: string; status: "open" | "resolved" }>;
  };
}

async function readArtifact(page: Page): Promise<ArtifactPayload> {
  const response = await page.request.get(
    `${ORIGIN}/api/wireframes/packaged-api-keys`,
  );
  expect(response.ok()).toBeTruthy();
  return (await response.json()) as ArtifactPayload;
}

test("serves the workspace and artifact API from the plugin-hosted server", async ({
  page,
}) => {
  await page.goto(`${ORIGIN}/?artifact=packaged-api-keys`);

  await expect(page.locator(".excalidraw")).toBeVisible();
  // The seeded revision is pending; opening it must attach and persist the board
  // through the packaged server. Poll the API rather than the transient toast.
  await expect
    .poll(async () => (await readArtifact(page)).revision.boardStatus, {
      timeout: 25_000,
    })
    .toBe("attached");

  await expect(page.getByTestId("annotation-stats")).toHaveText(
    "2 open · 0 resolved",
  );

  // Review state persists through the same origin.
  await page
    .locator('[data-annotation-id="ann-101"]')
    .getByRole("button", { name: "Resolve" })
    .click();
  await expect(page.getByTestId("annotation-stats")).toHaveText(
    "1 open · 1 resolved",
  );
  await expect
    .poll(
      async () =>
        (await readArtifact(page)).annotations.annotations.find(
          (annotation) => annotation.id === "ann-101",
        )?.status,
      { timeout: 10_000 },
    )
    .toBe("resolved");

  // The artifact group carries the selector and approval actions.
  await page
    .getByRole("button", { name: "Artifact and revisions" })
    .click();
  await expect(
    page.getByRole("button", { name: "Artifact dropdown" }),
  ).toContainText("packaged-api-keys");
  await page.getByLabel("Reviewer name").fill("Ada");
  await page.getByRole("button", { name: "Approve revision" }).click();
  await expect(
    page.getByText(/Approved rev-001\./),
  ).toBeVisible();
  await expect
    .poll(async () => (await readArtifact(page)).manifest.approvals[0]?.approvedBy, {
      timeout: 10_000,
    })
    .toBe("Ada");
});
