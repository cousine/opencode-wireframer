import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";
import {
  ArtifactService,
  ArtifactStore,
  createArtifactHttpHandler,
  isLoopbackHostHeader,
  isSameOriginRequest,
  type AgentCatalog,
  type AgentState,
  type ReviewSubmissionRequest,
} from "@wireframer/core";

export interface WorkspaceServerOptions {
  store: ArtifactStore;
  /** Directory containing the built web app (`index.html` + `assets/`). */
  assetsDir: string;
  /** 0 picks an ephemeral port. Defaults to 4319. */
  port?: number;
  host?: string;
  /** Delivers submitted reviews to a live agent session. */
  onReviewSubmitted?: (
    request: ReviewSubmissionRequest,
  ) => Promise<boolean>;
  onSessionState?: (sessionID: string | null) => Promise<AgentState | null>;
  onSessionInterrupt?: (sessionID: string | null) => Promise<boolean>;
  onAgentCatalog?: (sessionID: string | null) => Promise<AgentCatalog | null>;
  onAgentSwitch?: (sessionID: string | null, agent: string) => Promise<boolean>;
  onModelSwitch?: (sessionID: string | null, model: string) => Promise<boolean>;
  onBuildRevision?: (
    sessionID: string | null,
    request: { artifactId: string; revisionId: string },
  ) => Promise<boolean>;
  onSessionReconnect?: (request: {
    artifactId: string;
    revisionId: string;
    sessionID: string | null;
  }) => Promise<AgentState | null>;
}

export interface WorkspaceServer {
  url: string;
  port: number;
  close: () => Promise<void>;
  /** True when a workspace tab has sent activity within the connection TTL. */
  hasActiveConnection: () => boolean;
}

/**
 * Starts the workspace server on the first free port at or after `port`.
 *
 * OpenCode can load the plugin for several locations (a project and the global
 * home location, or several projects), so a fixed port would make all but the
 * first instance unavailable.
 */
export async function startWorkspaceServerWithFallback(
  options: WorkspaceServerOptions & { attempts?: number },
): Promise<WorkspaceServer> {
  const basePort = options.port ?? 4319;
  if (basePort === 0) {
    return startWorkspaceServer(options);
  }

  const attempts = options.attempts ?? 10;
  let lastError: unknown;

  for (let offset = 0; offset < attempts; offset += 1) {
    try {
      return await startWorkspaceServer({
        ...options,
        port: basePort + offset,
      });
    } catch (error) {
      if (!isAddressInUse(error)) {
        throw error;
      }
      lastError = error;
    }
  }

  throw lastError ?? new Error("No free workspace port found");
}

function isAddressInUse(error: unknown): boolean {
  return (error as NodeJS.ErrnoException | undefined)?.code === "EADDRINUSE";
}

const CONTENT_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".ico": "image/x-icon",
  ".map": "application/json; charset=utf-8",
};

/**
 * Serves the built review workspace and the artifact API from one origin.
 *
 * The plugin starts this in `setup`, so the workspace is available without a
 * separate Vite process. It is read/write for review state but never renders
 * boards itself: the browser does that and writes snapshots back.
 */
export async function startWorkspaceServer(
  options: WorkspaceServerOptions,
): Promise<WorkspaceServer> {
  const assetsRoot = resolve(options.assetsDir);
  const host = options.host ?? "127.0.0.1";
  const service = new ArtifactService(options.store);
  const connectionTtlMs = 60_000;
  let lastWorkspaceActivity = 0;
  const apiHandler = createArtifactHttpHandler({
    service,
    ...(options.onReviewSubmitted
      ? { onReviewSubmitted: options.onReviewSubmitted }
      : {}),
    ...(options.onSessionState
      ? { onSessionState: options.onSessionState }
      : {}),
    ...(options.onSessionInterrupt
      ? { onSessionInterrupt: options.onSessionInterrupt }
      : {}),
    ...(options.onAgentCatalog
      ? { onAgentCatalog: options.onAgentCatalog }
      : {}),
    ...(options.onAgentSwitch
      ? { onAgentSwitch: options.onAgentSwitch }
      : {}),
    ...(options.onModelSwitch
      ? { onModelSwitch: options.onModelSwitch }
      : {}),
    ...(options.onBuildRevision
      ? { onBuildRevision: options.onBuildRevision }
      : {}),
    ...(options.onSessionReconnect
      ? { onSessionReconnect: options.onSessionReconnect }
      : {}),
  });

  const server = createServer((req, res) => {
    void serve(req, res).catch((error: unknown) => {
      sendText(res, 500, error instanceof Error ? error.message : String(error));
    });
  });

  async function serve(
    req: IncomingMessage,
    res: ServerResponse,
  ): Promise<void> {
    const url = new URL(req.url ?? "/", "http://localhost");

    // The server is loopback-only and unauthenticated, so never answer a
    // request addressed to another host name (a DNS-rebinding page).
    if (!isLoopbackHostHeader(req.headers.host)) {
      sendJson(res, 403, { error: "Requests must use a loopback host name" });
      return;
    }

    const method = req.method ?? "GET";
    if (
      method !== "GET" &&
      method !== "HEAD" &&
      method !== "OPTIONS" &&
      !isSameOriginRequest(req)
    ) {
      sendJson(res, 403, { error: "Cross-origin requests are not allowed" });
      return;
    }

    if (url.pathname.startsWith("/api/wireframes")) {
      lastWorkspaceActivity = Date.now();
    }
    if (url.pathname === "/api/wireframes/heartbeat") {
      res.statusCode = 204;
      res.end();
      return;
    }
    if (url.pathname === "/api/wireframes/disconnect") {
      lastWorkspaceActivity = 0;
      res.statusCode = 204;
      res.end();
      return;
    }

    if (await apiHandler(req, res)) {
      return;
    }

    if (req.method !== "GET" && req.method !== "HEAD") {
      res.statusCode = 405;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(JSON.stringify({ error: "Method not allowed" }));
      return;
    }

    let pathname: string;
    try {
      pathname = decodeURIComponent(url.pathname);
    } catch {
      sendText(res, 400, "Bad request");
      return;
    }

    const requested = resolve(assetsRoot, `.${pathname}`);
    if (
      requested !== assetsRoot &&
      !requested.startsWith(assetsRoot + sep)
    ) {
      sendText(res, 403, "Forbidden");
      return;
    }

    let filePath = requested;
    let body: Buffer | null = null;
    try {
      const info = await stat(filePath);
      if (info.isDirectory()) {
        filePath = join(filePath, "index.html");
      }
      body = await readFile(filePath);
    } catch {
      // Single-page app: unknown routes serve index.html.
      try {
        filePath = join(assetsRoot, "index.html");
        body = await readFile(filePath);
      } catch {
        sendText(res, 404, "Workspace build not found");
        return;
      }
    }

    const extension = extname(filePath).toLowerCase();
    res.statusCode = 200;
    res.setHeader(
      "Content-Type",
      CONTENT_TYPES[extension] ?? "application/octet-stream",
    );
    res.setHeader(
      "Cache-Control",
      pathname.startsWith("/assets/")
        ? "public, max-age=31536000, immutable"
        : "no-cache",
    );
    if (req.method === "HEAD") {
      res.end();
      return;
    }
    res.end(body);
  }

  await new Promise<void>((resolveListen, rejectListen) => {
    server.once("error", rejectListen);
    server.listen(options.port ?? 4319, host, () => {
      server.off("error", rejectListen);
      resolveListen();
    });
  });

  const address = server.address();
  const port =
    typeof address === "object" && address
      ? address.port
      : (options.port ?? 4319);

  return {
    url: `http://${host}:${port}`,
    port,
    close: () =>
      new Promise<void>((resolveClose, rejectClose) => {
        server.close((error) => (error ? rejectClose(error) : resolveClose()));
      }),
    hasActiveConnection: () =>
      lastWorkspaceActivity > 0 &&
      Date.now() - lastWorkspaceActivity < connectionTtlMs,
  };
}

function sendText(res: ServerResponse, status: number, text: string): void {
  res.statusCode = status;
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.end(text);
}

function sendJson(res: ServerResponse, status: number, value: unknown): void {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(value));
}
