/**
 * Seeds the reference artifact used to try the plugin tools.
 *
 * Usage: bun run demo:seed
 *
 * The board snapshot is intentionally empty: the browser workspace renders the
 * fixture from the semantic document, while the plugin only needs the document,
 * annotations and manifest.
 */
import { rm } from "node:fs/promises";
import { join } from "node:path";
import {
  addAnnotation,
  createAnnotationDocument,
} from "../packages/annotation-engine/src/index.ts";
import { ArtifactStore, defaultWireframesRoot } from "../packages/core/src/index.ts";
import { createSettingsApiKeysDocument } from "../packages/shared/src/index.ts";

const createdAt = new Date().toISOString();
const rootDir = defaultWireframesRoot(process.cwd());
const document = createSettingsApiKeysDocument();
const store = new ArtifactStore({ rootDir });

await rm(join(rootDir, document.id), { recursive: true, force: true });

await store.createArtifact({
  title: document.title,
  document,
  board: JSON.stringify({
    type: "wireframer-board",
    version: 1,
    createdAt,
    artifactId: document.id,
    revisionId: "rev-001",
    elements: [],
    appState: {},
    files: {},
  }),
  mapping: {
    schemaVersion: 1,
    artifactId: document.id,
    revisionId: "rev-001",
    generatedAt: createdAt,
    screens: document.screens.map((screen) => ({
      screenId: screen.id,
      frameObjectId: `wf-frame-${screen.id}`,
    })),
    entries: [],
  },
});

let annotations = createAnnotationDocument({
  artifactId: document.id,
  revisionId: "rev-001",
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
await store.saveAnnotations(document.id, "rev-001", annotations);

console.log(`Seeded ${document.id} at ${join(rootDir, document.id)}`);
console.log("Try: wireframe_status, then wireframe_review with this artifact id.");
