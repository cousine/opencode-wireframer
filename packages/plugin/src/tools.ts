import {
  annotationStats,
  formatAnnotationsForPrompt,
} from "@wireframer/annotation-engine";
import { ArtifactStore } from "@wireframer/core";

/** Minimal structural shapes for OpenCode V2 server tools. */
export interface WireframeToolResult {
  content: string;
  metadata?: Record<string, unknown>;
}

export interface WireframeToolDefinition {
  name: string;
  description: string;
  input: Record<string, unknown>;
  options: { namespace: string; codemode: boolean };
  execute: (input: Record<string, unknown>) => Promise<WireframeToolResult>;
}

export const WIREFRAME_NAMESPACE = "wireframe";

const EMPTY_INPUT = {
  type: "object",
  properties: {},
  additionalProperties: false,
} as const;

function reviewInput(): Record<string, unknown> {
  return {
    type: "object",
    properties: {
      artifactId: {
        type: "string",
        description:
          "Wireframe artifact id, for example settings-api-keys. Use wireframe_status to list artifacts.",
      },
      revisionId: {
        type: "string",
        description:
          "Optional revision id such as rev-002. Defaults to the artifact's current revision.",
      },
    },
    required: ["artifactId"],
    additionalProperties: false,
  };
}

function stringInput(
  input: Record<string, unknown>,
  key: string,
): string | undefined {
  const value = input[key];
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : undefined;
}

async function describeArtifact(store: ArtifactStore, artifactId: string) {
  const manifest = await store.readManifest(artifactId);
  const revision = await store.readCurrentRevision(artifactId);
  const stats = annotationStats(revision.annotations);
  const approved = manifest.approvals.some(
    (approval) => approval.revisionId === manifest.currentRevision,
  );
  return {
    artifactId,
    title: manifest.title,
    revisionId: manifest.currentRevision,
    revisions: manifest.revisions.length,
    open: stats.open,
    resolved: stats.resolved,
    approved,
  };
}

/**
 * Tools exposed by the plugin.
 *
 * They are pure handlers over an `ArtifactStore`, which keeps them testable
 * without an OpenCode server and keeps board rendering out of the server
 * process (Excalidraw needs a canvas).
 */
export function createWireframeTools(
  store: ArtifactStore,
): WireframeToolDefinition[] {
  return [
    {
      name: "status",
      description:
        "List wireframe artifacts with their current revision, annotation counts and approval state.",
      input: EMPTY_INPUT as unknown as Record<string, unknown>,
      options: { namespace: WIREFRAME_NAMESPACE, codemode: true },
      async execute() {
        const artifactIds = await store.listArtifacts();

        if (artifactIds.length === 0) {
          return {
            content: `No wireframe artifacts in this workspace. Boards are stored under ${store.rootDir}.`,
            metadata: { artifacts: [] },
          };
        }

        const artifacts = [];
        for (const artifactId of artifactIds) {
          artifacts.push(await describeArtifact(store, artifactId));
        }

        const lines = artifacts.map(
          (artifact) =>
            `- ${artifact.artifactId} · ${artifact.revisionId} · ${artifact.open} open / ${artifact.resolved} resolved annotation${artifact.resolved === 1 ? "" : "s"} · ${artifact.approved ? "approved" : "not approved"} · "${artifact.title}"`,
        );

        return {
          content: ["## Wireframe artifacts", "", ...lines].join("\n"),
          metadata: { artifacts },
        };
      },
    },
    {
      name: "review",
      description:
        "Read the review annotations of a wireframe revision and return the prompt fragment that describes what must change. Resolved annotations are omitted.",
      input: reviewInput(),
      options: { namespace: WIREFRAME_NAMESPACE, codemode: true },
      async execute(input) {
        const artifactId = stringInput(input, "artifactId");
        if (!artifactId) {
          return {
            content:
              "artifactId is required. Call wireframe_status to list wireframe artifacts.",
            metadata: { ok: false, reason: "missing-artifact-id" },
          };
        }

        const manifest = await store.readManifest(artifactId);
        const revisionId = stringInput(input, "revisionId") ?? manifest.currentRevision;
        const revision = await store.readRevision(artifactId, revisionId);
        const stats = annotationStats(revision.annotations);
        const approved = manifest.approvals.some(
          (approval) => approval.revisionId === revisionId,
        );

        return {
          content: formatAnnotationsForPrompt(revision.annotations, {
            document: revision.document,
          }),
          metadata: {
            ok: true,
            artifactId,
            revisionId,
            open: stats.open,
            resolved: stats.resolved,
            approved,
            current: revisionId === manifest.currentRevision,
          },
        };
      },
    },
  ];
}
