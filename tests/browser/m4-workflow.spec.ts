import { expect, test, type Page } from "@playwright/test";
import {
  ArtifactStore,
  defaultWireframesRoot,
} from "../../packages/core/src/index.ts";
import { createSettingsApiKeysDocument } from "../../packages/shared/src/index.ts";

interface ArtifactPayload {
  revision: { id: string; boardStatus: "pending" | "attached" };
  manifest: {
    currentRevision: string;
    approvals: Array<{ revisionId: string }>;
    reviewSubmissions?: Array<{ revisionId: string }>;
  };
  annotations: {
    annotations: Array<{
      id: string;
      status: "open" | "resolved";
      kind: "pin" | "area";
      body: string;
    }>;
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

async function readRevision(
  page: Page,
  revisionId: string,
): Promise<ArtifactPayload> {
  const response = await page.request.get(
    `/api/wireframes/settings-api-keys/revisions/${revisionId}`,
  );
  expect(response.ok()).toBeTruthy();
  return (await response.json()) as ArtifactPayload;
}

test("renders a pending revision, attaches the board and persists annotations", async ({
  page,
}) => {
  await page.goto("/?artifact=settings-api-keys");
  const showArtifact = () =>
    page.getByRole("button", { name: "Artifact and revisions" }).click();
  const showReview = () =>
    page.getByRole("button", { name: "Review and mapping" }).click();

  // The workspace loads the artifact and renders it in the browser.
  await expect(page.locator(".excalidraw")).toBeVisible();
  await showArtifact();
  await expect(
    page.getByRole("button", { name: "Artifact dropdown" }),
  ).toContainText("settings-api-keys");
  await showReview();

  // The pending board is attached by the worker, enabling approval later.
  await expect(
    page.getByText(/Rendered and attached the board for rev-001/),
  ).toBeVisible({
    timeout: 25_000,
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
  await expect(page.getByTestId("annotation-stats")).toHaveText(
    "2 open · 0 resolved",
  );
  await page.getByRole("button", { name: "Revision prompt" }).click();
  await expect(page.getByTestId("annotation-prompt")).toContainText(
    "2 annotations to address.",
  );
  await page.getByRole("button", { name: "Close dialog" }).click();

  // Resolving a note is persisted through the dev bridge.
  await page
    .locator('[data-annotation-id="ann-001"]')
    .getByRole("button", { name: "Resolve" })
    .click();
  await expect(page.getByTestId("annotation-stats")).toHaveText(
    "1 open · 1 resolved",
  );
  await expect
    .poll(
      async () =>
        (await readArtifact(page)).annotations.annotations.find(
          (annotation) => annotation.id === "ann-001",
        )?.status,
      { timeout: 10_000 },
    )
    .toBe("resolved");
  await page.getByRole("button", { name: "Revision prompt" }).click();
  await expect(page.getByTestId("annotation-prompt")).toContainText(
    "1 annotation to address.",
  );
  await page.getByRole("button", { name: "Close dialog" }).click();

  // Saving writes the current visual state back to the artifact store.
  await page.getByRole("button", { name: "Save snapshot" }).click();
  await expect(
    page.getByText(/Board saved to the artifact store/),
  ).toBeVisible();

  // The artifact card toggles review mode, which leaves notes editable.
  await showArtifact();
  await page.getByRole("button", { name: "Edit mode" }).click();
  await expect(
    page.getByText(/Review mode: wireframe objects locked/),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Review mode" }),
  ).toHaveAttribute("aria-pressed", "true");

  // Scene changes (here: the lock flag) are autosaved to the board snapshot.
  await expect
    .poll(
      async () => (await readArtifact(page)).board?.includes('"locked": true'),
      { timeout: 10_000 },
    )
    .toBe(true);

  // Approval lives in the artifact card and is only possible for the
  // current, rendered revision.
  await expect(
    page.getByRole("button", { name: "Approve revision" }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Approve revision" }).click();
  await expect(
    page.getByText(/Approved settings-api-keys at rev-001/),
  ).toBeVisible();
  await expect
    .poll(
      async () =>
        (await readArtifact(page)).manifest.approvals.some(
          (approval) => approval.revisionId === "rev-001",
        ),
      { timeout: 10_000 },
    )
    .toBe(true);
  await expect(
    page.getByRole("button", { name: "Disapprove revision" }),
  ).toBeEnabled();

  // Approval can be withdrawn until the revision is built.
  await page.getByRole("button", { name: "Disapprove revision" }).click();
  await expect(
    page.getByText(/Withdrew approval for settings-api-keys at rev-001/),
  ).toBeVisible();
  await expect
    .poll(
      async () =>
        (await readArtifact(page)).manifest.approvals.some(
          (approval) => approval.revisionId === "rev-001",
        ),
      { timeout: 10_000 },
    )
    .toBe(false);
  await page.getByRole("button", { name: "Approve revision" }).click();
  await expect(
    page.getByText(/Approved settings-api-keys at rev-001/),
  ).toBeVisible();

  // The artifact group marks the revision approved and opens the diff modal.
  await expect(
    page.getByRole("button", { name: /^rev-001/ }),
  ).toContainText("approved");
  await page
    .getByRole("button", { name: "Changes in this revision" })
    .click();
  await expect(page.getByTestId("revision-diff")).toBeVisible();
  await page.getByRole("button", { name: "Close dialog" }).click();
  await expect(page.getByText("Auto-reload on")).toBeVisible();

  // An agent-side revision is picked up without clicking Reload.
  const store = new ArtifactStore({
    rootDir: defaultWireframesRoot(process.cwd()),
  });
  await store.addDocumentRevision("settings-api-keys", {
    document: {
      ...createSettingsApiKeysDocument(),
      title: "API Key Management v2",
    },
  });
  await expect(page.getByTestId("viewed-revision")).toHaveText("rev-002", {
    timeout: 20_000,
  });
  const revisionToast = page
    .getByTestId("toast")
    .filter({ hasText: /New revision rev-002/ });
  await expect(revisionToast).toBeVisible();
  // Focused tabs dismiss toasts after eight seconds.
  await expect(revisionToast).toHaveCount(0, { timeout: 12_000 });

  // Reviewing history is not interrupted by the poll.
  await page.getByRole("button", { name: /^rev-001/ }).click();
  await expect(page.getByTestId("viewed-revision")).toHaveText("rev-001");

  await store.addDocumentRevision("settings-api-keys", {
    document: {
      ...createSettingsApiKeysDocument(),
      title: "API Key Management v3",
    },
  });
  await expect(
    page.getByText(/New revision rev-003 is available/),
  ).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("viewed-revision")).toHaveText("rev-001");

  // Mapping rows highlight the matching board object and select it on click.
  await showReview();
  await page.getByRole("tab", { name: "Elements" }).click();
  const mapping = page.getByRole("row", {
    name: "Select create-key on the canvas",
  });
  await mapping.hover();
  await expect(page.getByTestId("mapping-highlight")).toBeVisible();
  const box = await page.getByTestId("mapping-highlight").boundingBox();
  expect(box?.width ?? 0).toBeGreaterThan(20);

  await mapping.click();
  await expect(
    page.getByText("Selected create-key on the canvas."),
  ).toBeVisible();

  // Clicking a mapping selects it for annotation and opens the Review tab.
  await expect(page.getByRole("tab", { name: "Review" })).toHaveAttribute(
    "data-state",
    "active",
  );
  await expect(
    page.getByText("Target: create-key · button"),
  ).toBeVisible();

  // The selected mapping row persists while another row is hovered, and the
  // board highlight does not change the page height.
  await page.getByRole("tab", { name: "Elements" }).click();
  const selectedMapping = page.locator('[data-selected="true"]');
  await expect(selectedMapping).toContainText("create-key");
  const otherMapping = page.getByRole("row", {
    name: "Select page-header on the canvas",
  });
  const heightBefore = await page.evaluate(
    () => document.documentElement.scrollHeight,
  );
  await otherMapping.hover();
  await page.waitForTimeout(250);
  await expect(selectedMapping).toContainText("create-key");
  await expect(otherMapping).toHaveAttribute("data-highlighted", "true");
  expect(
    await page.evaluate(() => document.documentElement.scrollHeight),
  ).toBe(heightBefore);
  await page.getByRole("tab", { name: "Review" }).click();

  // The submit action stays pinned while the review list scrolls.
  const pinnedSubmit = page.getByTestId("pinned-review-submission");
  const pinnedBefore = await pinnedSubmit.boundingBox();
  const reviewTab = page.getByRole("tabpanel", { name: "Review" });
  await reviewTab.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  await expect.poll(async () => (await pinnedSubmit.boundingBox())?.y).toBe(
    pinnedBefore?.y,
  );
  await reviewTab.evaluate((element) => {
    element.scrollTop = 0;
  });

  // Area notes wrap the selected elements instead of pinning them.
  await page.getByRole("button", { name: "Area" }).click();
  await page.getByLabel("Annotation note").fill("Group these controls.");
  await page.getByRole("button", { name: "Add note" }).click();
  await expect(page.getByTestId("annotation-stats")).toHaveText(
    "2 open · 1 resolved",
  );
  await expect(page.locator("[data-annotation-id]").last()).toContainText(
    "Group these controls.",
  );
  await expect
    .poll(async () => {
      const payload = await readRevision(page, "rev-001");
      return payload.annotations.annotations.at(-1)?.kind;
    })
    .toBe("area");

  // The review can be handed back to the agent from the workspace.
  await page.getByRole("button", { name: "Submit review to agent" }).click();
  await expect(
    page.getByText(/Review saved for rev-001|Review submitted to the agent session/),
  ).toBeVisible();
  await expect
    .poll(async () => {
      const payload = await readArtifact(page);
      return (payload.manifest.reviewSubmissions ?? []).some(
        (submission) => submission.revisionId === "rev-001",
      );
    })
    .toBe(true);
});
