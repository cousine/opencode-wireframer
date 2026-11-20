import { rm } from "node:fs/promises";
import { join } from "node:path";
import {
  addAnnotation,
  createAnnotationDocument,
} from "../../packages/annotation-engine/src/index.ts";
import { ArtifactStore, defaultWireframesRoot } from "../../packages/core/src/index.ts";
import { createSettingsApiKeysDocument } from "../../packages/shared/src/index.ts";

/**
 * Seeds a pending revision before the Playwright run, so the workspace loads
 * the artifact instead of the fallback fixture.
 */
export default async function globalSetup(): Promise<void> {
  const rootDir = defaultWireframesRoot(process.cwd());
  const store = new ArtifactStore({ rootDir });
  const document = createSettingsApiKeysDocument();

  await rm(join(rootDir, document.id), { recursive: true, force: true });
  const manifest = await store.createDocumentArtifact({ document });

  let annotations = createAnnotationDocument({
    artifactId: document.id,
    revisionId: manifest.currentRevision,
  });
  annotations = addAnnotation(annotations, {
    id: "ann-001",
    kind: "pin",
    target: { screenId: "api-keys", wireframeElementId: "create-key" },
    rect: { x: 112, y: 212, width: 24, height: 24 },
    body: 'The primary action should read "Add key" and use sentence case.',
    author: "reviewer",
  });
  annotations = addAnnotation(annotations, {
    id: "ann-002",
    kind: "area",
    target: { screenId: "api-keys-mobile", wireframeElementId: "mobile-key-list" },
    rect: { x: 1500, y: 267, width: 350, height: 160 },
    body: "No empty state is shown when there are no keys.",
    author: "reviewer",
  });

  await store.saveAnnotations(document.id, manifest.currentRevision, annotations);
}
