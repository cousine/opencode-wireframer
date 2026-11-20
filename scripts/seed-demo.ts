/**
 * Seeds the demo artifacts used to try the workspace and plugin tools.
 *
 * Usage: bun run demo:seed
 *
 * `settings-api-keys` is the reference fixture. `plugin-workspace` is a
 * wireframe of the plugin's own review UI, so the tool can be used to review
 * and annotate itself.
 *
 * Revisions are created without boards: the browser workspace renders and
 * attaches them, exactly like an agent-generated revision.
 */
import { rm } from "node:fs/promises";
import { join } from "node:path";
import {
  addAnnotation,
  createAnnotationDocument,
  type AddAnnotationInput,
} from "../packages/annotation-engine/src/index.ts";
import { ArtifactStore, defaultWireframesRoot } from "../packages/core/src/index.ts";
import {
  createPluginWorkspaceDocument,
  createSettingsApiKeysDocument,
  type WireframeDocument,
} from "../packages/shared/src/index.ts";

const rootDir = defaultWireframesRoot(process.cwd());
const store = new ArtifactStore({ rootDir });

async function seed(
  document: WireframeDocument,
  annotations: AddAnnotationInput[],
): Promise<void> {
  await rm(join(rootDir, document.id), { recursive: true, force: true });
  const manifest = await store.createDocumentArtifact({
    title: document.title,
    document,
  });

  if (annotations.length > 0) {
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

  console.log(`Seeded ${document.id} at ${join(rootDir, document.id)}`);
}

const settings = createSettingsApiKeysDocument();
await seed(settings, [
  {
    id: "ann-001",
    kind: "pin",
    target: { screenId: "api-keys", wireframeElementId: "create-key" },
    rect: { x: 112, y: 212, width: 24, height: 24 },
    body: 'The primary action should read "Add key" and use sentence case.',
    author: "reviewer",
  },
  {
    id: "ann-002",
    kind: "area",
    target: {
      screenId: "api-keys-mobile",
      wireframeElementId: "mobile-key-list",
    },
    rect: { x: 1500, y: 267, width: 350, height: 160 },
    body:
      "No empty state is shown when there are no keys. Add guidance and a create action.",
    author: "reviewer",
  },
]);

await seed(createPluginWorkspaceDocument(), []);

console.log(
  "Open the workspace (bun run dev or wireframe_workspace) and pick an artifact.",
);
