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
  const revisionId = "rev-012";
  const store = new ArtifactStore({
    rootDir: defaultWireframesRoot(process.cwd()),
  });

  await page.goto(`/?artifact=${artifactId}`);
  await expect(page.locator(".excalidraw")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Artifact dropdown" }),
  ).toContainText(artifactId);
  await page.waitForTimeout(2500);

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

    await expect(page.locator('[data-annotation-id="ann-001"]')).toBeVisible({
      timeout: 10_000,
    });
    await expect(
      page
        .getByTestId("toast")
        .filter({ hasText: /Annotations for rev-012 updated automatically/ }),
    ).toBeVisible();
  } finally {
    await store.saveAnnotations(
      artifactId,
      revisionId,
      createAnnotationDocument({ artifactId, revisionId }),
    );
  }
});
