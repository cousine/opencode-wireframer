import type { IncomingMessage, ServerResponse } from "node:http";
import type { AgentCatalog, AgentState } from "./api-types";
import type { ArtifactService } from "./artifact-service";

const DEFAULT_MAX_BODY_BYTES = 5 * 1024 * 1024;

export interface ReviewSubmissionRequest {
  artifactId: string;
  revisionId: string;
  prompt: string;
  submittedAt: string;
  submittedBy?: string;
  /** Session that generated the revision, when known. */
  createdBySession?: string;
}

export interface ArtifactHttpHandlerOptions {
  service: ArtifactService;
  maxBodyBytes?: number;
  /** Delivers a submitted review to a live agent; true marks it delivered. */
  onReviewSubmitted?: (
    request: ReviewSubmissionRequest,
  ) => Promise<boolean>;
  /** Reads live agent state for a session; null/undefined means no session. */
  onSessionState?: (
    sessionID: string | null,
  ) => Promise<AgentState | null>;
  /** Interrupts the running agent turn; true when a run was interrupted. */
  onSessionInterrupt?: (sessionID: string | null) => Promise<boolean>;
  /** Lists agents and models for the session. */
  onAgentCatalog?: (
    sessionID: string | null,
  ) => Promise<AgentCatalog | null>;
  /** Switches the session agent. */
  onAgentSwitch?: (
    sessionID: string | null,
    agent: string,
  ) => Promise<boolean>;
  /** Switches the session model (`provider/id`). */
  onModelSwitch?: (
    sessionID: string | null,
    model: string,
  ) => Promise<boolean>;
  /** Switches to the build agent and starts implementing the revision. */
  onBuildRevision?: (
    sessionID: string | null,
    request: { artifactId: string; revisionId: string },
  ) => Promise<boolean>;
  /** Re-attaches a disconnected revision to a live session. */
  onSessionReconnect?: (request: {
    artifactId: string;
    revisionId: string;
    sessionID: string | null;
  }) => Promise<AgentState | null>;
}

/**
 * Handles `/api/wireframes/*` for any HTTP host.
 *
 * Returns `true` when the request was handled, so a host that also serves
 * static assets can fall through. Used by the development bridge and by the
 * workspace server hosted by the plugin.
 */
export function createArtifactHttpHandler(
  options: ArtifactHttpHandlerOptions,
): (req: IncomingMessage, res: ServerResponse) => Promise<boolean> {
  const {
    service,
    onReviewSubmitted,
    onSessionState,
    onSessionInterrupt,
    onAgentCatalog,
    onAgentSwitch,
    onModelSwitch,
    onBuildRevision,
    onSessionReconnect,
  } = options;
  const maxBodyBytes = options.maxBodyBytes ?? DEFAULT_MAX_BODY_BYTES;

  return async (req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    const segments = url.pathname.split("/").filter(Boolean);
    if (segments[0] !== "api" || segments[1] !== "wireframes") {
      return false;
    }

    try {
      await route(
        req,
        res,
        url,
        segments,
        service,
        maxBodyBytes,
        onReviewSubmitted,
        onSessionState,
        onSessionInterrupt,
        onAgentCatalog,
        onAgentSwitch,
        onModelSwitch,
        onBuildRevision,
        onSessionReconnect,
      );
    } catch (error) {
      sendJson(res, 500, {
        error: error instanceof Error ? error.message : String(error),
      });
    }
    return true;
  };
}

async function route(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
  segments: string[],
  service: ArtifactService,
  maxBodyBytes: number,
  onReviewSubmitted?: ArtifactHttpHandlerOptions["onReviewSubmitted"],
  onSessionState?: ArtifactHttpHandlerOptions["onSessionState"],
  onSessionInterrupt?: ArtifactHttpHandlerOptions["onSessionInterrupt"],
  onAgentCatalog?: ArtifactHttpHandlerOptions["onAgentCatalog"],
  onAgentSwitch?: ArtifactHttpHandlerOptions["onAgentSwitch"],
  onModelSwitch?: ArtifactHttpHandlerOptions["onModelSwitch"],
  onBuildRevision?: ArtifactHttpHandlerOptions["onBuildRevision"],
  onSessionReconnect?: ArtifactHttpHandlerOptions["onSessionReconnect"],
): Promise<void> {
  const [, , artifactId, revisions, revisionId, resource, action] = segments;

  if (!artifactId) {
    if (req.method !== "GET") {
      sendJson(res, 405, { error: "Method not allowed" });
      return;
    }
    sendJson(res, 200, { artifacts: await service.list() });
    return;
  }

  if (revisions === "state" && req.method === "GET") {
    sendJson(res, 200, await service.state(artifactId));
    return;
  }

  if (!revisions && req.method === "GET") {
    sendJson(res, 200, await service.read(artifactId));
    return;
  }

  if (revisions === "revisions" && req.method === "GET") {
    if (!revisionId) {
      sendJson(res, 200, { revisions: await service.listRevisions(artifactId) });
      return;
    }
    if (!resource) {
      sendJson(res, 200, await service.readRevision(artifactId, revisionId));
      return;
    }
    if (resource === "diff") {
      sendJson(
        res,
        200,
        await service.diff(
          artifactId,
          revisionId,
          url.searchParams.get("from") ?? undefined,
        ),
      );
      return;
    }
  }

  if (
    revisions === "revisions" &&
    revisionId &&
    resource === "approve" &&
    req.method === "POST"
  ) {
    const body = (await readJsonBody(req, maxBodyBytes)) as {
      approvedBy?: unknown;
    };
    const approvedBy =
      typeof body?.approvedBy === "string" && body.approvedBy.trim()
        ? body.approvedBy.trim()
        : undefined;
    await service.approve(artifactId, revisionId, approvedBy);
    sendJson(res, 200, { ok: true });
    return;
  }

  if (
    revisions === "revisions" &&
    revisionId &&
    resource === "disapprove" &&
    req.method === "POST"
  ) {
    await service.disapprove(artifactId, revisionId);
    sendJson(res, 200, { ok: true });
    return;
  }

  if (
    revisions === "revisions" &&
    revisionId &&
    resource === "agent" &&
    !action &&
    req.method === "GET"
  ) {
    const sessionID = await service.sessionForRevision(
      artifactId,
      revisionId,
    );
    const state = (await onSessionState?.(sessionID)) ?? {
      connected: false,
      sessionId: sessionID,
      agent: null,
      model: null,
      status: "unknown" as const,
    };
    sendJson(res, 200, state);
    return;
  }

  if (
    revisions === "revisions" &&
    revisionId &&
    resource === "agent" &&
    action === "reconnect" &&
    req.method === "POST"
  ) {
    const sessionID = await service.sessionForRevision(artifactId, revisionId);
    const state = (await onSessionReconnect?.({
      artifactId,
      revisionId,
      sessionID,
    })) ?? {
      connected: false,
      sessionId: sessionID,
      agent: null,
      model: null,
      status: "unknown" as const,
    };
    sendJson(res, 200, state);
    return;
  }

  if (
    revisions === "revisions" &&
    revisionId &&
    resource === "agent" &&
    action === "catalog" &&
    req.method === "GET"
  ) {
    const sessionID = await service.sessionForRevision(artifactId, revisionId);
    const catalog = (await onAgentCatalog?.(sessionID)) ?? {
      agents: [],
      models: [],
    };
    sendJson(res, 200, catalog);
    return;
  }

  if (
    revisions === "revisions" &&
    revisionId &&
    resource === "agent" &&
    action === "switch" &&
    req.method === "POST"
  ) {
    const body = (await readJsonBody(req, maxBodyBytes)) as { agent?: unknown };
    const agent = typeof body?.agent === "string" ? body.agent.trim() : "";
    const sessionID = await service.sessionForRevision(artifactId, revisionId);
    const switched =
      agent.length > 0 ? ((await onAgentSwitch?.(sessionID, agent)) ?? false) : false;
    sendJson(res, 200, { ok: switched, switched });
    return;
  }

  if (
    revisions === "revisions" &&
    revisionId &&
    resource === "agent" &&
    action === "model" &&
    req.method === "POST"
  ) {
    const body = (await readJsonBody(req, maxBodyBytes)) as { model?: unknown };
    const model = typeof body?.model === "string" ? body.model.trim() : "";
    const sessionID = await service.sessionForRevision(artifactId, revisionId);
    const switched =
      model.length > 0 ? ((await onModelSwitch?.(sessionID, model)) ?? false) : false;
    sendJson(res, 200, { ok: switched, switched });
    return;
  }

  if (
    revisions === "revisions" &&
    revisionId &&
    resource === "agent" &&
    action === "build" &&
    req.method === "POST"
  ) {
    const sessionID = await service.sessionForRevision(artifactId, revisionId);
    let delivered = false;
    try {
      delivered =
        (await onBuildRevision?.(sessionID, { artifactId, revisionId })) ??
        false;
    } catch {
      delivered = false;
    }
    sendJson(res, 200, { ok: delivered, delivered });
    return;
  }

  if (
    revisions === "revisions" &&
    revisionId &&
    resource === "agent" &&
    action === "interrupt" &&
    req.method === "POST"
  ) {
    const sessionID = await service.sessionForRevision(
      artifactId,
      revisionId,
    );
    let interrupted = false;
    try {
      interrupted = (await onSessionInterrupt?.(sessionID)) ?? false;
    } catch {
      interrupted = false;
    }
    sendJson(res, 200, { ok: true, interrupted });
    return;
  }

  if (
    revisions === "revisions" &&
    revisionId &&
    resource === "submit-review" &&
    req.method === "POST"
  ) {
    const body = (await readJsonBody(req, maxBodyBytes)) as {
      submittedBy?: unknown;
    };
    const submittedBy =
      typeof body?.submittedBy === "string" && body.submittedBy.trim()
        ? body.submittedBy.trim()
        : undefined;
    const submission = await service.submitReview(
      artifactId,
      revisionId,
      submittedBy,
    );

    let delivered = false;
    if (onReviewSubmitted) {
      try {
        delivered = await onReviewSubmitted({
          artifactId,
          revisionId,
          prompt: submission.prompt,
          submittedAt: submission.submittedAt,
          ...(submission.submittedBy
            ? { submittedBy: submission.submittedBy }
            : {}),
          ...(submission.createdBySession
            ? { createdBySession: submission.createdBySession }
            : {}),
        });
      } catch {
        delivered = false;
      }
    }
    if (delivered) {
      await service.markReviewDelivered(artifactId, revisionId);
    }

    sendJson(res, 200, {
      ok: true,
      delivered,
      submittedAt: submission.submittedAt,
    });
    return;
  }

  if (
    revisions === "revisions" &&
    revisionId &&
    resource === "discard" &&
    req.method === "POST"
  ) {
    await service.discard(artifactId, revisionId);
    sendJson(res, 200, { ok: true });
    return;
  }

  if (
    revisions === "revisions" &&
    revisionId &&
    resource === "annotations" &&
    req.method === "PUT"
  ) {
    await service.saveAnnotations(
      artifactId,
      revisionId,
      await readJsonBody(req, maxBodyBytes),
    );
    sendJson(res, 200, { ok: true });
    return;
  }

  if (
    revisions === "revisions" &&
    revisionId &&
    resource === "board" &&
    req.method === "PUT"
  ) {
    await service.saveBoard(
      artifactId,
      revisionId,
      await readJsonBody(req, maxBodyBytes),
    );
    sendJson(res, 200, { ok: true });
    return;
  }

  sendJson(res, 404, { error: "Not found" });
}

function readJsonBody(
  req: IncomingMessage,
  maxBodyBytes: number,
): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;

    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > maxBodyBytes) {
        reject(new Error("Request body is too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      if (!raw) {
        resolve(undefined);
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error("Request body is not valid JSON"));
      }
    });
    req.on("error", reject);
  });
}

function sendJson(res: ServerResponse, status: number, value: unknown): void {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(value));
}
