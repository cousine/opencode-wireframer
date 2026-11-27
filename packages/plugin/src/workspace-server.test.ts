import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { request as httpRequest } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  addAnnotation,
  createAnnotationDocument,
} from "@wireframer/annotation-engine";
import { ArtifactStore } from "@wireframer/core";
import { createSettingsApiKeysDocument } from "@wireframer/shared";
import {
  startWorkspaceServer,
  startWorkspaceServerWithFallback,
  type WorkspaceServer,
} from "./workspace-server";

let rootDir: string;
let store: ArtifactStore;
let assetsDir: string;
let server: WorkspaceServer;

function boardPayload(artifactId: string, revisionId: string): string {
  return JSON.stringify({
    type: "wireframer-board",
    version: 1,
    createdAt: "2026-11-20T10:00:00.000Z",
    artifactId,
    revisionId,
    elements: [],
    appState: {},
    files: {},
  });
}

beforeEach(async () => {
  rootDir = await mkdtemp(join(tmpdir(), "wireframer-workspace-"));
  assetsDir = await mkdtemp(join(tmpdir(), "wireframer-assets-"));
  await mkdir(join(assetsDir, "assets"));
  await writeFile(
    join(assetsDir, "index.html"),
    "<!doctype html><html><body>Wireframer test shell</body></html>",
  );
  await writeFile(
    join(assetsDir, "assets", "app.js"),
    "console.log('workspace');",
  );

  store = new ArtifactStore({ rootDir });
  const document = createSettingsApiKeysDocument();
  await store.createDocumentArtifact({
    document,
    createdBySession: "ses_creator",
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
    body: "Use sentence case.",
  });
  await store.saveAnnotations(document.id, "rev-001", annotations);

  server = await startWorkspaceServer({ store, assetsDir, port: 0 });
});

afterEach(async () => {
  await server.close();
  await rm(rootDir, { recursive: true, force: true });
  await rm(assetsDir, { recursive: true, force: true });
});

describe("workspace server", () => {
  it("serves the SPA shell, hashed assets and unknown routes", async () => {
    const root = await fetch(`${server.url}/`);
    expect(root.status).toBe(200);
    expect(root.headers.get("content-type")).toContain("text/html");
    expect(await root.text()).toContain("Wireframer test shell");

    const script = await fetch(`${server.url}/assets/app.js`);
    expect(script.status).toBe(200);
    expect(script.headers.get("content-type")).toContain("text/javascript");
    expect(script.headers.get("cache-control")).toContain("immutable");

    const deep = await fetch(`${server.url}/revisions/rev-001`);
    expect(deep.status).toBe(200);
    expect(await deep.text()).toContain("Wireframer test shell");
  });

  it("tracks whether a workspace tab is connected", async () => {
    expect(server.hasActiveConnection()).toBe(false);

    const heartbeat = await fetch(`${server.url}/api/wireframes/heartbeat`, {
      method: "POST",
    });
    expect(heartbeat.status).toBe(204);
    expect(server.hasActiveConnection()).toBe(true);

    const disconnect = await fetch(
      `${server.url}/api/wireframes/disconnect`,
      { method: "POST" },
    );
    expect(disconnect.status).toBe(204);
    expect(server.hasActiveConnection()).toBe(false);
  });

  it("exposes the artifact API on the same origin", async () => {
    const list = (await fetch(`${server.url}/api/wireframes`).then((response) =>
      response.json(),
    )) as { artifacts: Array<{ artifactId: string; boardStatus: string }> };
    expect(list.artifacts).toEqual([
      expect.objectContaining({
        artifactId: "settings-api-keys",
        boardStatus: "pending",
      }),
    ]);

    const payload = (await fetch(
      `${server.url}/api/wireframes/settings-api-keys`,
    ).then((response) => response.json())) as {
      annotations: { annotations: Array<{ id: string; status: string }> };
    };
    expect(payload.annotations.annotations).toEqual([
      expect.objectContaining({ id: "ann-001", status: "open" }),
    ]);

    const state = (await fetch(
      `${server.url}/api/wireframes/settings-api-keys/state`,
    ).then((response) => response.json())) as {
      currentRevision: string;
      revisionCount: number;
      boardStatus: string;
      approvedRevisionId: string | null;
    };
    expect(state).toEqual({
      artifactId: "settings-api-keys",
      currentRevision: "rev-001",
      revisionCount: 1,
      boardStatus: "pending",
      approvedRevisionId: null,
      currentUiRevision: null,
      annotationsVersion: expect.any(String),
      updatedAt: expect.any(String),
    });

    const agent = (await fetch(
      `${server.url}/api/wireframes/settings-api-keys/revisions/rev-001/agent`,
    ).then((response) => response.json())) as {
      connected: boolean;
      sessionId: string | null;
    };
    expect(agent).toMatchObject({
      connected: false,
      sessionId: "ses_creator",
      status: "unknown",
    });
  });

  it("persists annotations, boards and approvals", async () => {
    const payload = (await fetch(
      `${server.url}/api/wireframes/settings-api-keys`,
    ).then((response) => response.json())) as {
      annotations: Record<string, unknown>;
      manifest: { currentRevision: string };
    };

    const annotations = payload.annotations as {
      annotations: Array<{ id: string; status: string; resolvedAt?: string }>;
    };
    annotations.annotations[0]!.status = "resolved";
    annotations.annotations[0]!.resolvedAt = "2026-11-20T11:00:00.000Z";

    const saved = await fetch(
      `${server.url}/api/wireframes/settings-api-keys/revisions/rev-001/annotations`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload.annotations),
      },
    );
    expect(saved.status).toBe(200);

    const board = await fetch(
      `${server.url}/api/wireframes/settings-api-keys/revisions/rev-001/board`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          board: boardPayload("settings-api-keys", "rev-001"),
          mapping: {
            schemaVersion: 1,
            artifactId: "settings-api-keys",
            revisionId: "rev-001",
            generatedAt: "2026-11-20T10:00:00.000Z",
            screens: [],
            entries: [],
          },
        }),
      },
    );
    expect(board.status).toBe(200);

    const approval = await fetch(
      `${server.url}/api/wireframes/settings-api-keys/revisions/rev-001/approve`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approvedBy: "reviewer" }),
      },
    );
    expect(approval.status).toBe(200);

    const updated = (await fetch(
      `${server.url}/api/wireframes/settings-api-keys`,
    ).then((response) => response.json())) as {
      revision: { boardStatus: string };
      manifest: { approvals: Array<{ approvedBy?: string }> };
      annotations: { annotations: Array<{ status: string }> };
    };
    expect(updated.revision.boardStatus).toBe("attached");
    expect(updated.manifest.approvals[0]?.approvedBy).toBe("reviewer");
    expect(updated.annotations.annotations[0]?.status).toBe("resolved");

    await store.markCurrentUi("settings-api-keys", "rev-001", "build-agent");

    const state = (await fetch(
      `${server.url}/api/wireframes/settings-api-keys/state`,
    ).then((response) => response.json())) as {
      boardStatus: string;
      approvedRevisionId: string | null;
      currentUiRevision: string | null;
    };
    expect(state.boardStatus).toBe("attached");
    expect(state.approvedRevisionId).toBe("rev-001");
    expect(state.currentUiRevision).toBe("rev-001");

    const submitted = await fetch(
      `${server.url}/api/wireframes/settings-api-keys/revisions/rev-001/submit-review`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ submittedBy: "Ada" }),
      },
    );
    expect(submitted.status).toBe(200);
    expect(await submitted.json()).toMatchObject({
      ok: true,
      delivered: false,
    });

    const withSubmission = (await fetch(
      `${server.url}/api/wireframes/settings-api-keys`,
    ).then((response) => response.json())) as {
      manifest: {
        reviewSubmissions?: Array<{
          submittedBy?: string;
          deliveredAt?: string;
        }>;
      };
    };
    expect(withSubmission.manifest.reviewSubmissions?.[0]?.submittedBy).toBe(
      "Ada",
    );
    expect(
      withSubmission.manifest.reviewSubmissions?.[0]?.deliveredAt,
    ).toBeUndefined();
  });

  it("exposes the agent catalog, switching and build callbacks", async () => {
    const calls: Array<Record<string, unknown>> = [];
    const agentServer = await startWorkspaceServer({
      store,
      assetsDir,
      port: 0,
      onAgentCatalog: async (sessionID) => {
        calls.push({ catalog: sessionID });
        return {
          agents: ["build", "plan"],
          models: ["provider/model"],
        };
      },
      onAgentSwitch: async (sessionID, agent) => {
        calls.push({ switchAgent: sessionID, agent });
        return true;
      },
      onModelSwitch: async (sessionID, model) => {
        calls.push({ switchModel: sessionID, model });
        return true;
      },
      onBuildRevision: async (sessionID, request) => {
        calls.push({ build: sessionID, request });
        return true;
      },
      onSessionReconnect: async (request) => {
        calls.push({ reconnect: request });
        return {
          connected: true,
          sessionId: "ses_live",
          agent: "build",
          model: "provider/model",
          status: "ready",
        };
      },
    });

    try {
      const base = `${agentServer.url}/api/wireframes/settings-api-keys/revisions/rev-001/agent`;

      const catalog = (await fetch(`${base}/catalog`).then((response) =>
        response.json(),
      )) as { agents: string[]; models: string[] };
      expect(catalog).toEqual({
        agents: ["build", "plan"],
        models: ["provider/model"],
      });

      const switched = (await fetch(`${base}/switch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agent: "build" }),
      }).then((response) => response.json())) as { switched: boolean };
      expect(switched).toEqual({ ok: true, switched: true });

      const model = (await fetch(`${base}/model`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: "provider/model" }),
      }).then((response) => response.json())) as { switched: boolean };
      expect(model).toEqual({ ok: true, switched: true });

      const build = (await fetch(`${base}/build`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      }).then((response) => response.json())) as { delivered: boolean };
      expect(build).toEqual({ ok: true, delivered: true });

      const reconnected = (await fetch(`${base}/reconnect`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      }).then((response) => response.json())) as { connected: boolean };
      expect(reconnected).toMatchObject({
        connected: true,
        sessionId: "ses_live",
      });

      expect(calls).toEqual([
        { catalog: "ses_creator" },
        { switchAgent: "ses_creator", agent: "build" },
        { switchModel: "ses_creator", model: "provider/model" },
        {
          build: "ses_creator",
          request: {
            artifactId: "settings-api-keys",
            revisionId: "rev-001",
          },
        },
        {
          reconnect: {
            artifactId: "settings-api-keys",
            revisionId: "rev-001",
            sessionID: "ses_creator",
          },
        },
      ]);
    } finally {
      await agentServer.close();
    }
  });

  it("falls back to the next free port", async () => {
    const fallback = await startWorkspaceServerWithFallback(
      {
        store,
        assetsDir,
        port: server.port,
        attempts: 3,
      },
    );
    try {
      expect(fallback.port).not.toBe(server.port);
      expect(fallback.port).toBeGreaterThan(server.port);
      const response = await fetch(`${fallback.url}/api/wireframes`);
      expect(response.status).toBe(200);
    } finally {
      await fallback.close();
    }
  });

  it("exposes session state and interrupt for the revision creator", async () => {
    let receivedSession: string | null = null;
    const agentServer = await startWorkspaceServer({
      store,
      assetsDir,
      port: 0,
      onSessionState: async (sessionID) => {
        receivedSession = sessionID;
        return {
          connected: true,
          sessionId: sessionID,
          agent: "build",
          model: "anthropic/claude-sonnet",
          status: "working",
        };
      },
      onSessionInterrupt: async () => true,
    });
    try {
      const state = (await fetch(
        `${agentServer.url}/api/wireframes/settings-api-keys/revisions/rev-001/agent`,
      ).then((response) => response.json())) as {
        agent: string;
        status: string;
      };
      expect(state).toMatchObject({ agent: "build", status: "working" });
      expect(receivedSession).toBe("ses_creator");

      const interrupted = (await fetch(
        `${agentServer.url}/api/wireframes/settings-api-keys/revisions/rev-001/agent/interrupt`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        },
      ).then((response) => response.json())) as { interrupted: boolean };
      expect(interrupted.interrupted).toBe(true);
    } finally {
      await agentServer.close();
    }
  });

  it("delivers a submitted review through the session callback", async () => {
    let delivered = 0;
    let creator: string | undefined;
    const deliveringServer = await startWorkspaceServer({
      store,
      assetsDir,
      port: 0,
      onReviewSubmitted: async (request) => {
        delivered += 1;
        creator = request.createdBySession;
        return true;
      },
    });
    try {
      const response = await fetch(
        `${deliveringServer.url}/api/wireframes/settings-api-keys/revisions/rev-001/submit-review`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        },
      );
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        ok: true,
        delivered: true,
      });
      expect(delivered).toBe(1);
      expect(creator).toBe("ses_creator");

      const payload = (await fetch(
        `${deliveringServer.url}/api/wireframes/settings-api-keys`,
      ).then((result) => result.json())) as {
        manifest: {
          reviewSubmissions?: Array<{ deliveredAt?: string }>;
        };
      };
      expect(
        payload.manifest.reviewSubmissions?.at(-1)?.deliveredAt,
      ).toBeDefined();
    } finally {
      await deliveringServer.close();
    }
  });

  it("refuses path traversal", async () => {
    const response = await fetch(
      `${server.url}/%2e%2e%2fsecret.txt`,
    );
    expect(response.status).toBe(403);
  });

  it("refuses requests addressed to another host name", async () => {
    expect(
      await requestStatus(server.port, "/api/wireframes", "evil.example:4319"),
    ).toBe(403);
    expect(await requestStatus(server.port, "/", "evil.example:4319")).toBe(
      403,
    );
    expect(
      await requestStatus(
        server.port,
        "/api/wireframes",
        `127.0.0.1:${server.port}`,
      ),
    ).toBe(200);
  });

  it("refuses cross-origin mutations but allows same-origin ones", async () => {
    const interrupt = `${server.url}/api/wireframes/settings-api-keys/revisions/rev-001/agent/interrupt`;

    const foreignOrigin = await fetch(interrupt, {
      method: "POST",
      headers: { origin: "https://evil.example" },
    });
    expect(foreignOrigin.status).toBe(403);

    const crossSite = await fetch(interrupt, {
      method: "POST",
      headers: { "sec-fetch-site": "cross-site" },
    });
    expect(crossSite.status).toBe(403);

    const sameOrigin = await fetch(interrupt, {
      method: "POST",
      headers: { origin: server.url, "sec-fetch-site": "same-origin" },
    });
    expect(sameOrigin.status).toBe(200);
  });

  it("requires JSON bodies for API writes", async () => {
    const response = await fetch(
      `${server.url}/api/wireframes/settings-api-keys/revisions/rev-001/approve`,
      {
        method: "POST",
        headers: { "content-type": "text/plain" },
        body: JSON.stringify({ approvedBy: "reviewer" }),
      },
    );
    expect(response.status).toBe(415);
  });
});

/** Sends a raw request so the Host header can be spoofed. */
function requestStatus(
  port: number,
  path: string,
  host: string,
): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = httpRequest(
      { host: "127.0.0.1", port, path, headers: { host } },
      (response) => {
        response.resume();
        resolve(response.statusCode ?? 0);
      },
    );
    probe.on("error", reject);
    probe.end();
  });
}
