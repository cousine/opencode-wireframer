/**
 * Seeds the reference artifact used to try the workspace and plugin tools.
 *
 * Usage: bun run demo:seed
 *
 * The revision is created without a board: the browser workspace renders it
 * and attaches the board, exactly like an agent-generated revision.
 */
import { rm } from "node:fs/promises";
import { join } from "node:path";
import {
  addAnnotation,
  createAnnotationDocument,
} from "../packages/annotation-engine/src/index.ts";
import { ArtifactStore, defaultWireframesRoot } from "../packages/core/src/index.ts";
import { createSettingsApiKeysDocument } from "../packages/shared/src/index.ts";

const rootDir = defaultWireframesRoot(process.cwd());
const document = createSettingsApiKeysDocument();
const store = new ArtifactStore({ rootDir });

await rm(join(rootDir, document.id), { recursive: true, force: true });

const manifest = await store.createDocumentArtifact({
  title: document.title,
  document,
});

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
  target: {
    screenId: "api-keys-mobile",
    wireframeElementId: "mobile-key-list",
  },
  rect: { x: 1500, y: 267, width: 350, height: 160 },
  body:
    "No empty state is shown when there are no keys. Add guidance and a create action.",
  author: "reviewer",
});
await store.saveAnnotations(document.id, manifest.currentRevision, annotations);

console.log(`Seeded ${document.id} at ${join(rootDir, document.id)}`);
console.log(
  "Open http://127.0.0.1:4317 to render and attach the board, then use the wireframe tools.",
);
