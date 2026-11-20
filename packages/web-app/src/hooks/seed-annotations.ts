import {
  addAnnotation,
  createAnnotationDocument,
  type AnnotationDocument,
} from "@wireframer/annotation-engine";

const CREATED_AT = "2026-11-20T10:00:00.000Z";

/**
 * Demo review notes for the reference fixture, anchored to real laid-out
 * positions so the workspace can show the annotation layer immediately.
 */
export function createSeededAnnotations(artifactId: string): AnnotationDocument {
  const options = { now: () => new Date(CREATED_AT) };

  let document = createAnnotationDocument({
    artifactId,
    revisionId: "rev-001",
  });

  document = addAnnotation(
    document,
    {
      id: "ann-001",
      kind: "pin",
      target: { screenId: "api-keys", wireframeElementId: "create-key" },
      rect: { x: 112, y: 212, width: 24, height: 24 },
      body: 'The primary action should read "Add key" and use sentence case.',
      author: "reviewer",
    },
    options,
  );

  document = addAnnotation(
    document,
    {
      id: "ann-002",
      kind: "area",
      target: { screenId: "api-keys-mobile", wireframeElementId: "mobile-key-list" },
      rect: { x: 1500, y: 267, width: 350, height: 160 },
      body:
        "No empty state is shown when there are no keys. Add guidance and a create action.",
      author: "reviewer",
    },
    options,
  );

  return document;
}
