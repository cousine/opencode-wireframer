import { expect, test } from "@playwright/test";
import { ArtifactStore, defaultWireframesRoot } from "../../packages/core/src/index.ts";
import {
  addAnnotation,
  createAnnotationDocument,
} from "../../packages/annotation-engine/src/index.ts";

test("shows agent annotations that arrive while the board is open", async ({
  page,
}) => {
  const artifactId = "plugin-workspace";
  const store = new ArtifactStore({
    rootDir: defaultWireframesRoot(process.cwd()),
  });
  const revisionId = (await store.readManifest(artifactId)).currentRevision;

  await page.goto(`/?artifact=${artifactId}`);
  await expect(page.locator(".excalidraw")).toBeVisible();
  await page.waitForTimeout(2500);
  await page
    .getByRole("button", { name: "Artifact and revisions" })
    .click();

  let annotations = createAnnotationDocument({ artifactId, revisionId });
  annotations = addAnnotation(annotations, {
    kind: "pin",
    target: {
      screenId: "workspace",
      wireframeElementId: "build-revision",
    },
    rect: { x: 1, y: 1, width: 24, height: 24 },
    body: "Agent feedback added while the page is open.",
    author: "agent",
    source: "agent",
  });
  try {
    await store.saveAnnotations(artifactId, revisionId, annotations, {
      external: true,
    });

    await expect(
      page
        .getByTestId("toast")
        .filter({
          hasText: new RegExp(
            `Annotations for ${revisionId} updated automatically`,
          ),
        }),
    ).toBeVisible();
    await expect(page.getByTestId("review-badge")).toHaveText("1");

    await page
      .getByRole("button", { name: "Review and mapping" })
      .click();
    await expect(page.locator('[data-annotation-id="ann-001"]')).toBeVisible();
    await expect(page.getByTestId("review-badge")).toHaveCount(0);
  } finally {
    await store.saveAnnotations(
      artifactId,
      revisionId,
      createAnnotationDocument({ artifactId, revisionId }),
    );
  }
});
