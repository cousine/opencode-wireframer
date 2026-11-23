import { join } from "node:path";
import {
  addAnnotation,
  addReply,
  agentFeedback,
  annotationSource,
  annotationStats,
  formatAnnotationsForPrompt,
  formatApprovedSuggestions,
  resolveAnnotation,
} from "@wireframer/annotation-engine";
import {
  ArtifactStore,
  boardStatusOf,
  type StoredRevision,
} from "@wireframer/core";
import {
  diffWireframeDocuments,
  formatDocumentDiff,
  isEmptyDiff,
  safeParseWireframeDocument,
  type WireframeDocument,
} from "@wireframer/shared";

/** Minimal structural shapes for OpenCode V2 server tools. */
export interface WireframeToolResult {
  content: string;
  metadata?: Record<string, unknown>;
}

export interface ToolExecutionContext {
  sessionID?: string;
}

export interface WireframeToolDefinition {
  name: string;
  description: string;
  input: Record<string, unknown>;
  options: { namespace: string; codemode: boolean };
  execute: (
    input: Record<string, unknown>,
    context?: ToolExecutionContext,
  ) => Promise<WireframeToolResult>;
}

export const WIREFRAME_NAMESPACE = "wireframe";

export interface WireframeToolOptions {
  /** Returns the hosted workspace URL, or null when the server is not running. */
  workspaceUrl?: () => string | null;
  /** Opens the workspace in the user's browser; enabled by default locally. */
  openWorkspace?: (url: string) => void;
}

const EMPTY_INPUT = {
  type: "object",
  properties: {},
  additionalProperties: false,
} as const;

function documentInput(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    type: "object",
    properties: {
      document: {
        type: "object",
        additionalProperties: true,
        description:
          "Complete semantic wireframe document (schemaVersion 1). It must include id, title and screens with layout primitives.",
      },
      ...extra,
    },
    required: ["document"],
    additionalProperties: false,
  };
}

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

function stringArrayInput(
  input: Record<string, unknown>,
  key: string,
): string[] {
  const value = input[key];
  if (!Array.isArray(value)) {
    return [];
  }
  return [
    ...new Set(
      value.filter(
        (item): item is string =>
          typeof item === "string" && item.trim().length > 0,
      ).map((item) => item.trim()),
    ),
  ];
}

const FEEDBACK_BADGE_SIZE = 24;
const FEEDBACK_AREA_PADDING = 8;

interface BoardGeometryElement {
  x: number;
  y: number;
  width: number;
  height: number;
  wireframeElementId?: string;
  screenId?: string;
  primitive?: string;
}

/** Reads the semantic geometry a feedback tool needs from a board snapshot. */
function boardGeometry(board: string | null): BoardGeometryElement[] {
  if (!board) {
    return [];
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(board);
  } catch {
    return [];
  }
  const elements = (parsed as { elements?: unknown }).elements;
  if (!Array.isArray(elements)) {
    return [];
  }

  const geometry: BoardGeometryElement[] = [];
  for (const value of elements) {
    if (!value || typeof value !== "object") {
      continue;
    }
    const element = value as {
      x?: unknown;
      y?: unknown;
      width?: unknown;
      height?: unknown;
      customData?: unknown;
    };
    const ref = (
      element.customData as
        | { wireframer?: Record<string, unknown> }
        | undefined
    )?.wireframer;
    if (
      !ref ||
      typeof element.x !== "number" ||
      typeof element.y !== "number" ||
      typeof element.width !== "number" ||
      typeof element.height !== "number"
    ) {
      continue;
    }
    geometry.push({
      x: element.x,
      y: element.y,
      width: element.width,
      height: element.height,
      ...(typeof ref.wireframeElementId === "string"
        ? { wireframeElementId: ref.wireframeElementId }
        : {}),
      ...(typeof ref.screenId === "string" ? { screenId: ref.screenId } : {}),
      ...(typeof ref.primitive === "string" ? { primitive: ref.primitive } : {}),
    });
  }
  return geometry;
}

function unionBounds(elements: readonly BoardGeometryElement[]): {
  x: number;
  y: number;
  width: number;
  height: number;
} | null {
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const element of elements) {
    minX = Math.min(minX, element.x);
    minY = Math.min(minY, element.y);
    maxX = Math.max(maxX, element.x + element.width);
    maxY = Math.max(maxY, element.y + element.height);
  }
  if (!Number.isFinite(minX) || !Number.isFinite(minY)) {
    return null;
  }
  return {
    x: minX,
    y: minY,
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
  };
}

function parseDocumentInput(
  value: unknown,
):
  | { ok: true; document: WireframeDocument }
  | { ok: false; content: string } {
  let raw = value;
  if (typeof raw === "string") {
    try {
      raw = JSON.parse(raw);
    } catch {
      return { ok: false, content: "The document argument is not valid JSON." };
    }
  }

  const parsed = safeParseWireframeDocument(raw);
  if (!parsed.success) {
    const issues = parsed.error.issues.slice(0, 8).map((issue) => {
      const path = issue.path.length > 0 ? issue.path.join(".") : "(root)";
      return `- ${path}: ${issue.message}`;
    });
    return {
      ok: false,
      content: ["The semantic document is invalid:", ...issues].join("\n"),
    };
  }
  return { ok: true, document: parsed.data };
}

async function artifactExists(
  store: ArtifactStore,
  artifactId: string,
): Promise<boolean> {
  return (await store.listArtifacts()).includes(artifactId);
}

function describeRevision(
  revision: StoredRevision,
  options: { approved: boolean },
): string {
  const stats = annotationStats(revision.annotations, { source: "reviewer" });
  const feedback = annotationStats(revision.annotations, { source: "agent" });
  return [
    `revision: ${revision.entry.id} · board ${revision.boardStatus}`,
    `annotations: ${stats.open} open / ${stats.resolved} resolved`,
    `agent feedback: ${feedback.open} open / ${feedback.resolved} resolved`,
    `approved: ${options.approved ? "yes" : "no"}`,
  ].join("\n");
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
  options: WireframeToolOptions = {},
): WireframeToolDefinition[] {
  return [
    {
      name: "workspace",
      description:
        "Return the local review workspace URL where humans inspect and annotate wireframes. Pass an artifact id to open that board.",
      input: {
        type: "object",
        properties: {
          artifactId: {
            type: "string",
            description:
              "Optional artifact to open. Defaults to the first artifact.",
          },
        },
        additionalProperties: false,
      },
      options: { namespace: WIREFRAME_NAMESPACE, codemode: true },
      async execute(input) {
        const url = options.workspaceUrl?.() ?? null;
        if (!url) {
          return {
            content:
              "The hosted workspace is not running. Build it with `bun run build` and reload the plugin; during development use `bun run dev`.",
            metadata: { ok: false, reason: "workspace-unavailable" },
          };
        }

        const artifactIds = await store.listArtifacts();
        const requested = stringInput(input, "artifactId");
        let artifactId =
          requested && artifactIds.includes(requested) ? requested : undefined;
        if (!artifactId && artifactIds.length > 0) {
          let latest: { id: string; updatedAt: string } | null = null;
          for (const id of artifactIds) {
            const manifest = await store.readManifest(id);
            if (!latest || manifest.updatedAt >= latest.updatedAt) {
              latest = { id, updatedAt: manifest.updatedAt };
            }
          }
          artifactId = latest?.id;
        }
        options.openWorkspace?.(url);
        return {
          content: [
            "## Wireframe workspace",
            "",
            `Open ${url}${artifactId ? `/?artifact=${artifactId}` : ""}`,
            "",
            "Review and annotate the current revision in the browser. Boards are rendered and attached there.",
            "",
            artifactIds.length > 0
              ? `Artifacts: ${artifactIds.join(", ")}`
              : "No artifacts yet. Generate one with wireframe_generate.",
          ].join("\n"),
          metadata: {
            ok: true,
            url,
            artifacts: artifactIds,
            artifactId: artifactId ?? null,
          },
        };
      },
    },
    {
      name: "status",
      description:
        "List wireframe artifacts with their current revision, board state, annotation counts, approval state and the revision the running UI implements.",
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
          const manifest = await store.readManifest(artifactId);
          const revision = await store.readCurrentRevision(artifactId);
          const stats = annotationStats(revision.annotations, {
            source: "reviewer",
          });
          const feedback = annotationStats(revision.annotations, {
            source: "agent",
          });
          const approved = manifest.approvals.some(
            (approval) => approval.revisionId === manifest.currentRevision,
          );
          artifacts.push({
            artifactId,
            title: manifest.title,
            revisionId: manifest.currentRevision,
            currentUiRevision: manifest.currentUi?.revisionId ?? null,
            revisions: manifest.revisions.length,
            boardStatus: revision.boardStatus,
            kind: revision.revisionKind,
            basedOn: revision.entry.basedOn,
            open: stats.open,
            resolved: stats.resolved,
            feedbackOpen: feedback.open,
            feedbackResolved: feedback.resolved,
            approved,
          });
        }

        const lines = artifacts.map(
          (artifact) =>
            `- ${artifact.artifactId} · ${artifact.revisionId} · board ${artifact.boardStatus} · current-ui ${artifact.currentUiRevision ?? "none"} · ${artifact.open} open / ${artifact.resolved} resolved annotation${artifact.resolved === 1 ? "" : "s"} · ${artifact.feedbackOpen} agent feedback · ${artifact.approved ? "approved" : "not approved"} · "${artifact.title}"`,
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
        const revisionId =
          stringInput(input, "revisionId") ?? manifest.currentRevision;
        const revision = await store.readRevision(artifactId, revisionId);
        const stats = annotationStats(revision.annotations, {
          source: "reviewer",
        });
        const approved = manifest.approvals.some(
          (approval) => approval.revisionId === revisionId,
        );
        const submission = [...(manifest.reviewSubmissions ?? [])]
          .reverse()
          .find((item) => item.revisionId === revisionId);

        if (submission && !submission.deliveredAt) {
          await store.markReviewDelivered(artifactId, revisionId);
        }

        const prompt = formatAnnotationsForPrompt(revision.annotations, {
          document: revision.document,
        });
        const content = submission
          ? [
              `Review submitted${
                submission.submittedBy ? ` by ${submission.submittedBy}` : ""
              } at ${submission.submittedAt}.`,
              "",
              prompt,
            ].join("\n")
          : prompt;

        return {
          content,
          metadata: {
            ok: true,
            artifactId,
            revisionId,
            boardStatus: revision.boardStatus,
            kind: revision.revisionKind,
            open: stats.open,
            resolved: stats.resolved,
            approved,
            current: revisionId === manifest.currentRevision,
            reviewSubmittedAt: submission?.submittedAt ?? null,
            reviewSubmittedBy: submission?.submittedBy ?? null,
          },
        };
      },
    },
    {
      name: "capture",
      description:
        "Capture the existing UI of an artifact as a baseline revision before proposing changes. The workspace renders it so the reviewer can confirm it matches the real screen.",
      input: documentInput({
        artifactId: {
          type: "string",
          description:
            "Artifact to capture into. Required when the document id differs; a new artifact is created when it does not exist.",
        },
      }),
      options: { namespace: WIREFRAME_NAMESPACE, codemode: true },
      async execute(input, context) {
        const parsed = parseDocumentInput(input.document);
        if (!parsed.ok) {
          return {
            content: parsed.content,
            metadata: { ok: false, reason: "invalid-document" },
          };
        }

        const document = parsed.document;
        const artifactId = stringInput(input, "artifactId") ?? document.id;
        if (document.id !== artifactId) {
          return {
            content: `Document id "${document.id}" does not match artifact "${artifactId}".`,
            metadata: { ok: false, reason: "artifact-mismatch" },
          };
        }

        if (!(await artifactExists(store, artifactId))) {
          const manifest = await store.createDocumentArtifact({
            document,
            revisionKind: "baseline",
            ...(context?.sessionID
              ? { createdBySession: context.sessionID }
              : {}),
          });
          const revisionId = manifest.currentRevision;
          return {
            content: [
              `Captured the existing UI for ${artifactId} at ${revisionId} (baseline).`,
              "",
              "Ask the reviewer to open the wireframe workspace to confirm the capture.",
              "Then propose the change with wireframe_revise; the diff will be computed against this baseline.",
            ].join("\n"),
            metadata: {
              ok: true,
              artifactId,
              revisionId,
              kind: "baseline",
              boardStatus: "pending",
            },
          };
        }

        const previous = await store.readCurrentRevision(artifactId);
        const diff = diffWireframeDocuments(previous.document, document);
        if (isEmptyDiff(diff)) {
          return {
            content: `The artifact already matches the supplied document at ${previous.entry.id}; no baseline revision was created.`,
            metadata: {
              ok: false,
              reason: "no-semantic-changes",
              artifactId,
              revisionId: previous.entry.id,
            },
          };
        }

        const { revision } = await store.addDocumentRevision(artifactId, {
          document,
          basedOn: previous.entry.id,
          revisionKind: "baseline",
          ...(context?.sessionID
            ? { createdBySession: context.sessionID }
            : {}),
        });

        return {
          content: [
            `Captured the existing UI for ${artifactId} at ${revision.id} (baseline, based on ${previous.entry.id}).`,
            "",
            "Ask the reviewer to open the wireframe workspace to confirm the capture.",
            "Then propose the change with wireframe_revise; the diff will be computed against this baseline.",
          ].join("\n"),
          metadata: {
            ok: true,
            artifactId,
            revisionId: revision.id,
            kind: "baseline",
            basedOn: previous.entry.id,
            boardStatus: "pending",
            diff,
          },
        };
      },
    },
    {
      name: "generate",
      description:
        "Create a new wireframe artifact from a semantic document. The revision is created without a board; the browser workspace renders and attaches it.",
      input: documentInput({
        title: {
          type: "string",
          description: "Optional display title. Defaults to the document title.",
        },
      }),
      options: { namespace: WIREFRAME_NAMESPACE, codemode: true },
      async execute(input, context) {
        const parsed = parseDocumentInput(input.document);
        if (!parsed.ok) {
          return {
            content: parsed.content,
            metadata: { ok: false, reason: "invalid-document" },
          };
        }

        const document = parsed.document;
        if (await artifactExists(store, document.id)) {
          return {
            content: `Artifact "${document.id}" already exists. Use wireframe_revise to add a revision, or choose another document id.`,
            metadata: {
              ok: false,
              reason: "artifact-exists",
              artifactId: document.id,
            },
          };
        }

        const title = stringInput(input, "title");
        const manifest = await store.createDocumentArtifact({
          document,
          ...(title ? { title } : {}),
          ...(context?.sessionID
            ? { createdBySession: context.sessionID }
            : {}),
        });
        const revisionId = manifest.currentRevision;

        return {
          content: [
            `Generated ${document.id} at ${revisionId}.`,
            "",
            describeRevision(
              await store.readCurrentRevision(document.id),
              { approved: false },
            ),
            "",
            "Ask the reviewer to open the wireframe workspace so the board is rendered and attached. Approval is not possible until the board exists.",
          ].join("\n"),
          metadata: {
            ok: true,
            artifactId: document.id,
            revisionId,
            boardStatus: "pending",
            screens: document.screens.length,
          },
        };
      },
    },
    {
      name: "revise",
      description:
        "Add a new revision to an artifact from an updated semantic document. The previous revision and its annotations stay untouched.",
      input: documentInput({
        artifactId: {
          type: "string",
          description: "Artifact to revise. Required when the document id differs.",
        },
      }),
      options: { namespace: WIREFRAME_NAMESPACE, codemode: true },
      async execute(input, context) {
        const parsed = parseDocumentInput(input.document);
        if (!parsed.ok) {
          return {
            content: parsed.content,
            metadata: { ok: false, reason: "invalid-document" },
          };
        }

        const document = parsed.document;
        const artifactId = stringInput(input, "artifactId") ?? document.id;
        if (document.id !== artifactId) {
          return {
            content: `Document id "${document.id}" does not match artifact "${artifactId}".`,
            metadata: { ok: false, reason: "artifact-mismatch" },
          };
        }
        if (!(await artifactExists(store, artifactId))) {
          return {
            content: `Unknown artifact "${artifactId}". Use wireframe_generate for the first revision.`,
            metadata: { ok: false, reason: "unknown-artifact" },
          };
        }

        const previous = await store.readCurrentRevision(artifactId);
        const diff = diffWireframeDocuments(previous.document, document);
        if (isEmptyDiff(diff)) {
          return {
            content:
              "No semantic changes compared with the current revision, so no revision was created. Change at least one stable id or value.",
            metadata: {
              ok: false,
              reason: "no-semantic-changes",
              artifactId,
              revisionId: previous.entry.id,
            },
          };
        }

        const { manifest, revision } = await store.addDocumentRevision(
          artifactId,
          {
            document,
            basedOn: previous.entry.id,
            ...(context?.sessionID
              ? { createdBySession: context.sessionID }
              : {}),
          },
        );
        const previousStats = annotationStats(previous.annotations, {
          source: "reviewer",
        });

        return {
          content: [
            `Created ${revision.id} for ${artifactId} based on ${previous.entry.id}.`,
            "",
            previous.revisionKind === "baseline"
              ? "Semantic diff vs current UI:"
              : "Semantic diff:",
            formatDocumentDiff(diff),
            "",
            `Previous revision has ${previousStats.open} open annotation${previousStats.open === 1 ? "" : "s"}; this revision starts with none.`,
            "",
            "Ask the reviewer to open the workspace to render the new board before approval.",
          ].join("\n"),
          metadata: {
            ok: true,
            artifactId,
            revisionId: revision.id,
            basedOn: previous.entry.id,
            currentRevision: manifest.currentRevision,
            boardStatus: boardStatusOf(revision),
            diff,
          },
        };
      },
    },
    {
      name: "approve",
      description:
        "Approve the current revision of an artifact. Only current revisions with a rendered board can be approved; approval is invalidated by the next revision.",
      input: {
        type: "object",
        properties: {
          artifactId: {
            type: "string",
            description: "Artifact to approve.",
          },
          revisionId: {
            type: "string",
            description:
              "Optional revision id. It must be the current revision.",
          },
          approvedBy: {
            type: "string",
            description: "Optional reviewer name recorded with the approval.",
          },
        },
        required: ["artifactId"],
        additionalProperties: false,
      },
      options: { namespace: WIREFRAME_NAMESPACE, codemode: true },
      async execute(input) {
        const artifactId = stringInput(input, "artifactId");
        if (!artifactId) {
          return {
            content: "artifactId is required.",
            metadata: { ok: false, reason: "missing-artifact-id" },
          };
        }

        const manifest = await store.readManifest(artifactId);
        const revisionId =
          stringInput(input, "revisionId") ?? manifest.currentRevision;
        if (revisionId !== manifest.currentRevision) {
          return {
            content: `Only the current revision can be approved: "${revisionId}" is not "${manifest.currentRevision}".`,
            metadata: {
              ok: false,
              reason: "stale-revision",
              artifactId,
              revisionId,
              currentRevision: manifest.currentRevision,
            },
          };
        }

        const revision = await store.readRevision(artifactId, revisionId);
        if (revision.revisionKind === "baseline") {
          return {
            content: `${revisionId} is a baseline capture of the existing UI and cannot be approved. Approve a proposal revision instead.`,
            metadata: {
              ok: false,
              reason: "baseline-not-approvable",
              artifactId,
              revisionId,
            },
          };
        }

        if (revision.boardStatus === "pending") {
          return {
            content: `${revisionId} has no rendered board yet. Open the wireframe workspace so the board is attached, then approve.`,
            metadata: {
              ok: false,
              reason: "board-pending",
              artifactId,
              revisionId,
            },
          };
        }

        const approvedBy = stringInput(input, "approvedBy");
        const updated = await store.approveRevision(
          artifactId,
          revisionId,
          approvedBy,
        );
        const approval = updated.approvals.find(
          (item) => item.revisionId === revisionId,
        );

        return {
          content: `Approved ${artifactId} at ${revisionId}. The implementation plan may proceed; the next revision will require a new approval.`,
          metadata: {
            ok: true,
            artifactId,
            revisionId,
            approvedAt: approval?.approvedAt,
            approvedBy: approval?.approvedBy,
          },
        };
      },
    },
    {
      name: "discard",
      description:
        "Discard a revision that should not be implemented. The files stay for audit, approval is blocked, and discarding the current revision falls back to its baseline or the previous revision.",
      input: {
        type: "object",
        properties: {
          artifactId: {
            type: "string",
            description: "Artifact whose revision should be discarded.",
          },
          revisionId: {
            type: "string",
            description:
              "Optional revision id. Defaults to the current revision.",
          },
        },
        required: ["artifactId"],
        additionalProperties: false,
      },
      options: { namespace: WIREFRAME_NAMESPACE, codemode: true },
      async execute(input) {
        const artifactId = stringInput(input, "artifactId");
        if (!artifactId) {
          return {
            content: "artifactId is required.",
            metadata: { ok: false, reason: "missing-artifact-id" },
          };
        }

        const manifest = await store.readManifest(artifactId);
        const revisionId =
          stringInput(input, "revisionId") ?? manifest.currentRevision;
        const entry = manifest.revisions.find((item) => item.id === revisionId);
        if (!entry) {
          return {
            content: `Unknown revision "${revisionId}" for "${artifactId}".`,
            metadata: { ok: false, reason: "unknown-revision" },
          };
        }
        if (entry.discarded) {
          return {
            content: `${revisionId} is already discarded.`,
            metadata: {
              ok: true,
              alreadyDiscarded: true,
              artifactId,
              revisionId,
              currentRevision: manifest.currentRevision,
            },
          };
        }
        if (
          manifest.approvals.some(
            (approval) => approval.revisionId === revisionId,
          )
        ) {
          return {
            content: `${revisionId} is approved and cannot be discarded.`,
            metadata: {
              ok: false,
              reason: "approved",
              artifactId,
              revisionId,
            },
          };
        }
        if (manifest.revisions.filter((item) => !item.discarded).length <= 1) {
          return {
            content: `${revisionId} is the only active revision and cannot be discarded.`,
            metadata: {
              ok: false,
              reason: "only-active-revision",
              artifactId,
              revisionId,
            },
          };
        }

        const updated = await store.discardRevision(artifactId, revisionId);
        return {
          content: [
            `Discarded ${revisionId} for ${artifactId}.`,
            `Current revision is now ${updated.currentRevision}.`,
            "The files remain on disk for audit; approval and implementation are blocked for discarded revisions.",
          ].join("\n"),
          metadata: {
            ok: true,
            artifactId,
            revisionId,
            currentRevision: updated.currentRevision,
          },
        };
      },
    },
    {
      name: "implement",
      description:
        "Return the implementation brief for the approved current revision: document path, screens and annotation state. Refuses unapproved revisions and revisions with open notes.",
      input: {
        type: "object",
        properties: {
          artifactId: {
            type: "string",
            description: "Approved artifact to implement.",
          },
          revisionId: {
            type: "string",
            description:
              "Optional revision id. It must be the current revision.",
          },
        },
        required: ["artifactId"],
        additionalProperties: false,
      },
      options: { namespace: WIREFRAME_NAMESPACE, codemode: true },
      async execute(input) {
        const artifactId = stringInput(input, "artifactId");
        if (!artifactId) {
          return {
            content: "artifactId is required.",
            metadata: { ok: false, reason: "missing-artifact-id" },
          };
        }

        const manifest = await store.readManifest(artifactId);
        const revisionId =
          stringInput(input, "revisionId") ?? manifest.currentRevision;
        if (revisionId !== manifest.currentRevision) {
          return {
            content: `Only the current revision can be implemented: "${revisionId}" is not "${manifest.currentRevision}".`,
            metadata: {
              ok: false,
              reason: "stale-revision",
              artifactId,
              revisionId,
              currentRevision: manifest.currentRevision,
            },
          };
        }

        const revision = await store.readRevision(artifactId, revisionId);
        if (revision.boardStatus === "pending") {
          return {
            content: `${revisionId} has no rendered board yet. Open the wireframe workspace first.`,
            metadata: {
              ok: false,
              reason: "board-pending",
              artifactId,
              revisionId,
            },
          };
        }

        const approval = manifest.approvals.find(
          (item) => item.revisionId === revisionId,
        );
        if (!approval) {
          return {
            content: `${artifactId} ${revisionId} is not approved. Review the revision and call wireframe_approve before implementing.`,
            metadata: {
              ok: false,
              reason: "not-approved",
              artifactId,
              revisionId,
            },
          };
        }

        const stats = annotationStats(revision.annotations, {
          source: "reviewer",
        });
        if (stats.open > 0) {
          const open = revision.annotations.annotations
            .filter(
              (annotation) =>
                annotation.status === "open" &&
                annotationSource(annotation) === "reviewer",
            )
            .map((annotation) => `- ${annotation.id}: ${annotation.body}`)
            .join("\n");
          return {
            content: [
              `${stats.open} annotation${stats.open === 1 ? " is" : "s are"} still open. Resolve or delete them, or create a revision that addresses them, before implementing.`,
              "",
              open,
            ].join("\n"),
            metadata: {
              ok: false,
              reason: "open-annotations",
              artifactId,
              revisionId,
              open: stats.open,
            },
          };
        }

        const directory = store.artifactDir(artifactId);
        let baselineSection = "";
        if (revision.entry.basedOn) {
          const base = await store.readRevision(
            artifactId,
            revision.entry.basedOn,
          );
          if (base.revisionKind === "baseline") {
            baselineSection = [
              "",
              "Changes to implement vs current UI:",
              formatDocumentDiff(
                diffWireframeDocuments(base.document, revision.document),
              ),
            ].join("\n");
          }
        }
        const screens = revision.document.screens
          .map(
            (screen) =>
              `- "${screen.title}" (\`${screen.id}\`) ${screen.viewport.width}×${screen.viewport.height}${screen.viewport.device ? ` ${screen.viewport.device}` : ""}`,
          )
          .join("\n");

        return {
          content: [
            `## Implementation brief — ${artifactId} @ ${revisionId}`,
            "",
            `Approved by ${approval.approvedBy ?? "the reviewer"} at ${approval.approvedAt}.`,
            "",
            "Screens:",
            screens,
            "",
            `Semantic document: ${join(directory, revision.entry.semanticFile)}`,
            `Board snapshot: ${join(directory, revision.entry.boardFile!)}`,
            `Annotations: ${stats.resolved} resolved, ${stats.open} open`,
            baselineSection,
            ...(formatApprovedSuggestions(revision.annotations)
              ? ["", formatApprovedSuggestions(revision.annotations)]
              : []),
            "",
            "Implement this approved revision. Read the semantic document for the full structure and do not apply unreviewed visual changes.",
            "",
            `After the change is implemented and verified, call wireframe_complete with artifactId "${artifactId}" and revisionId "${revisionId}" so the board marks which revision the running app implements.`,
          ].join("\n"),
          metadata: {
            ok: true,
            artifactId,
            revisionId,
            approvedAt: approval.approvedAt,
            approvedBy: approval.approvedBy,
            screens: revision.document.screens.length,
            resolvedAnnotations: stats.resolved,
            basedOn: revision.entry.basedOn,
            documentFile: `${directory}/${revision.entry.semanticFile}`,
            boardFile: `${directory}/${revision.entry.boardFile!}`,
          },
        };
      },
    },
    {
      name: "complete",
      description:
        "Mark an approved revision as the current UI after implementing it. Records which revision the running app matches so revisions do not drift from build status.",
      input: {
        type: "object",
        properties: {
          artifactId: {
            type: "string",
            description: "Artifact whose revision was implemented.",
          },
          revisionId: {
            type: "string",
            description:
              "Optional revision id. Defaults to the current revision.",
          },
          markedBy: {
            type: "string",
            description: "Optional agent or user name recorded with the mark.",
          },
        },
        required: ["artifactId"],
        additionalProperties: false,
      },
      options: { namespace: WIREFRAME_NAMESPACE, codemode: true },
      async execute(input) {
        const artifactId = stringInput(input, "artifactId");
        if (!artifactId) {
          return {
            content: "artifactId is required.",
            metadata: { ok: false, reason: "missing-artifact-id" },
          };
        }

        const manifest = await store.readManifest(artifactId);
        const revisionId =
          stringInput(input, "revisionId") ?? manifest.currentRevision;
        const entry = manifest.revisions.find((item) => item.id === revisionId);
        if (!entry) {
          return {
            content: `Unknown revision "${revisionId}" for "${artifactId}".`,
            metadata: { ok: false, reason: "unknown-revision" },
          };
        }
        if (entry.discarded) {
          return {
            content: `${revisionId} is discarded and cannot be marked as the current UI.`,
            metadata: {
              ok: false,
              reason: "discarded",
              artifactId,
              revisionId,
            },
          };
        }
        if (
          !manifest.approvals.some(
            (approval) => approval.revisionId === revisionId,
          )
        ) {
          return {
            content: `${revisionId} is not approved. Approve and implement it before marking it as the current UI.`,
            metadata: {
              ok: false,
              reason: "not-approved",
              artifactId,
              revisionId,
            },
          };
        }

        const markedBy = stringInput(input, "markedBy");
        const updated = await store.markCurrentUi(
          artifactId,
          revisionId,
          markedBy,
        );
        const record = updated.currentUi!;

        return {
          content: [
            `Marked ${artifactId} ${revisionId} as the current UI.`,
            `The running app now implements this revision (marked at ${record.markedAt}).`,
            "A newer revision stays `current` until it is implemented and marked in turn.",
          ].join("\n"),
          metadata: {
            ok: true,
            artifactId,
            revisionId,
            currentUiRevision: record.revisionId,
            markedAt: record.markedAt,
            ...(record.markedBy ? { markedBy: record.markedBy } : {}),
          },
        };
      },
    },
    {
      name: "feedback",
      description:
        "Provide direct feedback on a wireframe revision as an agent-authored note, suggest options or edits for the reviewer to approve, or reply to an existing reviewer or agent annotation. Suggestions, feedback and replies are blue and never block reviewer approval; use them for questions, clarifications or proposed edits, not change requests.",
      input: {
        type: "object",
        properties: {
          action: {
            type: "string",
            enum: ["add", "suggest", "list", "resolve", "reply"],
            description:
              "add a note (default), suggest options/edit for approval, list threads, resolve a note, or reply to an annotation.",
          },
          artifactId: {
            type: "string",
            description: "Wireframe artifact id.",
          },
          revisionId: {
            type: "string",
            description:
              "Optional revision id. Defaults to the artifact's current revision.",
          },
          kind: {
            type: "string",
            enum: ["pin", "area"],
            description: "Marker style for an added note. Defaults to pin.",
          },
          body: {
            type: "string",
            description: "Feedback text for an added note or suggestion.",
          },
          options: {
            type: "array",
            items: { type: "string" },
            description:
              "Optional choices for an agent suggestion; the reviewer approves one.",
          },
          elementIds: {
            type: "array",
            items: { type: "string" },
            description:
              "Semantic element ids to target; multiple ids become one group note.",
          },
          elementId: {
            type: "string",
            description: "Single semantic element id; alias for elementIds.",
          },
          screenId: {
            type: "string",
            description:
              "Screen id for a screen-level note when no element ids are given.",
          },
          author: {
            type: "string",
            description: "Optional agent name shown on the note. Defaults to agent.",
          },
          annotationId: {
            type: "string",
            description:
              "Root annotation id to reply to, for example ann-001 or ann-002.",
          },
          feedbackId: {
            type: "string",
            description: "Annotation id to resolve, for example ann-003.",
          },
        },
        required: ["artifactId"],
        additionalProperties: false,
      },
      options: { namespace: WIREFRAME_NAMESPACE, codemode: true },
      async execute(input) {
        const action = stringInput(input, "action") ?? "add";
        if (!["add", "suggest", "list", "resolve", "reply"].includes(action)) {
          return {
            content:
              "action must be one of add, suggest, list, resolve or reply.",
            metadata: { ok: false, reason: "invalid-action" },
          };
        }

        const artifactId = stringInput(input, "artifactId");
        if (!artifactId) {
          return {
            content: "artifactId is required.",
            metadata: { ok: false, reason: "missing-artifact-id" },
          };
        }

        const manifest = await store.readManifest(artifactId);
        const revisionId =
          stringInput(input, "revisionId") ?? manifest.currentRevision;
        const revision = await store.readRevision(artifactId, revisionId);

        if (action === "list") {
          const notes = revision.annotations.annotations
            .slice()
            .sort((a, b) => a.id.localeCompare(b.id));
          const feedback = agentFeedback(revision.annotations);
          if (notes.length === 0) {
            return {
              content: `No annotation threads on ${artifactId} ${revisionId}.`,
              metadata: {
                ok: true,
                artifactId,
                revisionId,
                threads: [],
                feedback: [],
              },
            };
          }
          const lines = notes.map((note) => {
            const elementIds =
              note.target.wireframeElementIds ?? [];
            const target =
              elementIds.length > 0
                ? elementIds.map((id) => `\`${id}\``).join(", ")
                : `screen \`${note.target.screenId}\``;
            const replies = (note.replies ?? []).map(
              (reply) =>
                `  ↳ ${reply.author ?? reply.source ?? "reviewer"}: ${reply.body}`,
            );
            return [
              `- ${note.id} · ${annotationSource(note)} · ${note.status} · ${note.kind} · on ${target}: ${note.body}`,
              ...(note.suggestion
                ? [
                    `  Suggestion${note.suggestion.approved ? " (approved)" : ""}${
                      note.suggestion.options.length > 0
                        ? `: ${note.suggestion.options.join(" | ")}`
                        : ""
                    }${
                      note.suggestion.selectedOption
                        ? ` · selected: ${note.suggestion.selectedOption}`
                        : ""
                    }`,
                  ]
                : []),
              ...replies,
            ].join("\n");
          });
          return {
            content: [
              `## Annotation threads — ${artifactId} @ ${revisionId}`,
              "",
              ...lines,
            ].join("\n"),
            metadata: {
              ok: true,
              artifactId,
              revisionId,
              threads: notes,
              feedback,
            },
          };
        }

        if (action === "reply") {
          const annotationId =
            stringInput(input, "annotationId") ??
            stringInput(input, "feedbackId");
          if (!annotationId) {
            return {
              content: "annotationId is required to reply.",
              metadata: { ok: false, reason: "missing-annotation-id" },
            };
          }
          const annotation = revision.annotations.annotations.find(
            (item) => item.id === annotationId,
          );
          if (!annotation) {
            return {
              content: `Unknown annotation "${annotationId}" on ${revisionId}.`,
              metadata: { ok: false, reason: "unknown-annotation" },
            };
          }
          if (revision.entry.discarded) {
            return {
              content: `${revisionId} is discarded; replies cannot be added.`,
              metadata: { ok: false, reason: "discarded" },
            };
          }
          const body = stringInput(input, "body");
          if (!body) {
            return {
              content: "body is required when replying.",
              metadata: { ok: false, reason: "missing-body" },
            };
          }
          const next = addReply(revision.annotations, annotationId, {
            body,
            author: stringInput(input, "author") ?? "agent",
            source: "agent",
          });
          await store.saveAnnotations(artifactId, revisionId, next, {
            external: true,
          });
          const updated = next.annotations.find(
            (item) => item.id === annotationId,
          );
          const created = updated?.replies?.at(-1);
          return {
            content: [
              `Replied to ${annotationId} on ${artifactId} ${revisionId}.`,
              `Reply: ${created?.id ?? "unknown"} (agent).`,
              "The reviewer sees this in the annotation thread; it does not count as a review annotation.",
            ].join("\n"),
            metadata: {
              ok: true,
              artifactId,
              revisionId,
              annotationId,
              replyId: created?.id,
              source: "agent",
            },
          };
        }

        if (action === "resolve") {
          const feedbackId = stringInput(input, "feedbackId");
          if (!feedbackId) {
            return {
              content: "feedbackId is required to resolve feedback.",
              metadata: { ok: false, reason: "missing-feedback-id" },
            };
          }
          const note = revision.annotations.annotations.find(
            (annotation) => annotation.id === feedbackId,
          );
          if (!note) {
            return {
              content: `Unknown feedback "${feedbackId}" on ${revisionId}.`,
              metadata: { ok: false, reason: "unknown-feedback" },
            };
          }
          if (annotationSource(note) !== "agent") {
            return {
              content: `${feedbackId} is a reviewer note, not agent feedback.`,
              metadata: { ok: false, reason: "not-agent-feedback" },
            };
          }
          if (note.status === "resolved") {
            return {
              content: `${feedbackId} is already resolved.`,
              metadata: {
                ok: true,
                artifactId,
                revisionId,
                feedbackId,
                alreadyResolved: true,
              },
            };
          }
          const next = resolveAnnotation(revision.annotations, feedbackId);
          await store.saveAnnotations(artifactId, revisionId, next, {
            external: true,
          });
          return {
            content: `Resolved agent feedback ${feedbackId} on ${artifactId} ${revisionId}.`,
            metadata: {
              ok: true,
              artifactId,
              revisionId,
              feedbackId,
              status: "resolved",
            },
          };
        }

        if (revision.entry.discarded) {
          return {
            content: `${revisionId} is discarded; feedback cannot be added.`,
            metadata: { ok: false, reason: "discarded" },
          };
        }
        if (revision.boardStatus === "pending") {
          return {
            content: `${revisionId} has no rendered board yet. Open the wireframe workspace so the board is attached, then add feedback.`,
            metadata: { ok: false, reason: "board-pending" },
          };
        }

        const body = stringInput(input, "body");
        if (!body) {
          return {
            content: "body is required when adding feedback.",
            metadata: { ok: false, reason: "missing-body" },
          };
        }
        const kind = stringInput(input, "kind") ?? "pin";
        if (kind !== "pin" && kind !== "area") {
          return {
            content: "kind must be pin or area.",
            metadata: { ok: false, reason: "invalid-kind" },
          };
        }

        const elementIds = [
          ...new Set([
            ...stringArrayInput(input, "elementIds"),
            ...(stringInput(input, "elementId")
              ? [stringInput(input, "elementId")!]
              : []),
          ]),
        ];
        const requestedScreenId = stringInput(input, "screenId");
        if (elementIds.length === 0 && !requestedScreenId) {
          return {
            content:
              "Provide elementIds (or elementId) to target elements, or screenId for a screen-level note.",
            metadata: { ok: false, reason: "missing-target" },
          };
        }

        const geometry = boardGeometry(revision.board);
        let matched: BoardGeometryElement[];
        let screenId: string;
        let targetElementIds: string[] = [];

        if (elementIds.length > 0) {
          const wanted = new Set(elementIds);
          matched = geometry.filter(
            (element) =>
              element.wireframeElementId !== undefined &&
              wanted.has(element.wireframeElementId),
          );
          if (matched.length === 0) {
            const available = [
              ...new Set(
                geometry
                  .map((element) => element.wireframeElementId)
                  .filter((id): id is string => !!id),
              ),
            ].slice(0, 30);
            return {
              content: [
                `No board objects matched ${elementIds.join(", ")} on ${revisionId}.`,
                available.length > 0
                  ? `Available semantic ids include: ${available.join(", ")}`
                  : "The board has no semantic ids.",
              ].join("\n"),
              metadata: {
                ok: false,
                reason: "unknown-elements",
                artifactId,
                revisionId,
              },
            };
          }
          const screens = new Set(
            matched
              .map((element) => element.screenId)
              .filter((id): id is string => !!id),
          );
          if (screens.size > 1) {
            return {
              content:
                "A feedback note must target elements on one screen; split it into separate calls.",
              metadata: { ok: false, reason: "multiple-screens" },
            };
          }
          if (
            requestedScreenId &&
            screens.size > 0 &&
            !screens.has(requestedScreenId)
          ) {
            return {
              content: `The selected elements are not on screen "${requestedScreenId}".`,
              metadata: { ok: false, reason: "screen-mismatch" },
            };
          }
          screenId = requestedScreenId ?? [...screens][0] ?? "";
          targetElementIds = [
            ...new Set(
              matched
                .map((element) => element.wireframeElementId)
                .filter((id): id is string => !!id),
            ),
          ];
        } else {
          screenId = requestedScreenId!;
          const screenElements = geometry.filter(
            (element) => element.screenId === screenId,
          );
          const frame = screenElements.find(
            (element) => element.primitive === "frame",
          );
          matched = frame ? [frame] : screenElements;
          if (matched.length === 0) {
            return {
              content: `No board objects found for screen "${screenId}" on ${revisionId}.`,
              metadata: { ok: false, reason: "unknown-screen" },
            };
          }
        }

        if (!screenId) {
          return {
            content: "Could not resolve a screen for the feedback target.",
            metadata: { ok: false, reason: "unknown-screen" },
          };
        }

        const bounds = unionBounds(matched);
        if (!bounds) {
          return {
            content: "Could not compute a marker position from the board.",
            metadata: { ok: false, reason: "no-geometry" },
          };
        }
        const rect =
          kind === "area"
            ? {
                x: bounds.x - FEEDBACK_AREA_PADDING,
                y: bounds.y - FEEDBACK_AREA_PADDING,
                width: bounds.width + FEEDBACK_AREA_PADDING * 2,
                height: bounds.height + FEEDBACK_AREA_PADDING * 2,
              }
            : {
                x: bounds.x,
                y: bounds.y,
                width: FEEDBACK_BADGE_SIZE,
                height: FEEDBACK_BADGE_SIZE,
              };

        const next = addAnnotation(revision.annotations, {
          kind,
          target: {
            screenId,
            ...(targetElementIds.length > 0
              ? { wireframeElementIds: targetElementIds }
              : {}),
          },
          rect,
          body,
          author: stringInput(input, "author") ?? "agent",
          source: "agent",
          ...(action === "suggest"
            ? {
                suggestion: {
                  options: stringArrayInput(input, "options"),
                },
              }
            : {}),
        });
        await store.saveAnnotations(artifactId, revisionId, next, {
          external: true,
        });
        const created = next.annotations[next.annotations.length - 1]!;

        return {
          content: [
            `Added agent ${action === "suggest" ? "suggestion" : "feedback"} ${created.id} to ${artifactId} ${revisionId}.`,
            `Target: ${targetElementIds.length > 0 ? targetElementIds.join(", ") : `screen ${screenId}`} (${kind}).`,
            action === "suggest"
              ? "The reviewer can choose an option and approve it for implementation. Approved suggestions appear in the implementation brief and do not count as reviewer notes."
              : "The reviewer sees a blue marker and can dismiss it. It does not count as a reviewer note or block approval.",
          ].join("\n"),
          metadata: {
            ok: true,
            artifactId,
            revisionId,
            feedbackId: created.id,
            kind,
            screenId,
            elementIds: targetElementIds,
            rect,
            source: "agent",
          },
        };
      },
    },
  ];
}
