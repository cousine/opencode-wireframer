import { rm } from "node:fs/promises";
import { join } from "node:path";
import {
  addAnnotation,
  createAnnotationDocument,
  type AddAnnotationInput,
} from "../../packages/annotation-engine/src/index.ts";
import { ArtifactStore, defaultWireframesRoot } from "../../packages/core/src/index.ts";
import {
  createSettingsApiKeysDocument,
  type WireframeDocument,
} from "../../packages/shared/src/index.ts";

async function seed(
  store: ArtifactStore,
  document: WireframeDocument,
  annotations: AddAnnotationInput[],
): Promise<void> {
  await rm(join(store.rootDir, document.id), {
    recursive: true,
    force: true,
  });
  const manifest = await store.createDocumentArtifact({ document });

  let annotationDocument = createAnnotationDocument({
    artifactId: document.id,
    revisionId: manifest.currentRevision,
  });
  for (const annotation of annotations) {
    annotationDocument = addAnnotation(annotationDocument, annotation);
  }
  await store.saveAnnotations(
    document.id,
    manifest.currentRevision,
    annotationDocument,
  );
}

const pin = (id: string, annotationId: string): AddAnnotationInput => ({
  id: annotationId,
  kind: "pin",
  target: { screenId: "api-keys", wireframeElementId: id },
  rect: { x: 112, y: 212, width: 24, height: 24 },
  body: 'The primary action should read "Add key" and use sentence case.',
  author: "reviewer",
});

/**
 * Seeds pending revisions before the Playwright run, so both the Vite
 * workspace and the plugin-hosted workspace load artifacts instead of the
 * fallback fixture.
 */
export default async function globalSetup(): Promise<void> {
  const store = new ArtifactStore({
    rootDir: defaultWireframesRoot(process.cwd()),
  });

  const development = createSettingsApiKeysDocument();
  await seed(store, development, [
    pin("create-key", "ann-001"),
    {
      id: "ann-002",
      kind: "area",
      target: { screenId: "api-keys-mobile", wireframeElementId: "mobile-key-list" },
      rect: { x: 1500, y: 267, width: 350, height: 160 },
      body: "No empty state is shown when there are no keys.",
      author: "reviewer",
    },
  ]);

  const packaged: WireframeDocument = {
    ...createSettingsApiKeysDocument(),
    id: "packaged-api-keys",
    title: "Packaged API Keys",
  };
  await seed(store, packaged, [
    pin("create-key", "ann-101"),
    {
      id: "ann-102",
      kind: "area",
      target: { screenId: "api-keys-mobile", wireframeElementId: "mobile-key-list" },
      rect: { x: 1500, y: 267, width: 350, height: 160 },
      body: "Add an empty state for the packaged workspace.",
      author: "reviewer",
    },
  ]);

  // Kept empty so a test can add the first agent note while the board is open.
  const agentAnnotations: WireframeDocument = {
    ...createSettingsApiKeysDocument(),
    id: "agent-annotations",
    title: "Agent annotations",
  };
  await seed(store, agentAnnotations, []);
}
