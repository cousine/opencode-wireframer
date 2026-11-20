import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { fileURLToPath } from "node:url";
import { ArtifactStore } from "@wireframer/core";
import { ArtifactService } from "./artifact-service";

const MAX_BODY_BYTES = 5 * 1024 * 1024;
const storeDir =
  process.env.WIREFRAMER_STORE ??
  fileURLToPath(new URL("../../../.opencode/wireframes", import.meta.url));
const port = Number(process.env.WIREFRAMER_BRIDGE_PORT ?? 4318);

const service = new ArtifactService(new ArtifactStore({ rootDir: storeDir }));

const server = createServer((req, res) => {
  void handle(req, res).catch((error: unknown) => {
    sendJson(res, 500, {
      error: error instanceof Error ? error.message : String(error),
    });
  });
});

server.listen(port, "127.0.0.1", () => {
  console.log(
    `[wireframer] artifact bridge for ${storeDir} on http://127.0.0.1:${port}`,
  );
});

async function handle(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  const url = new URL(req.url ?? "/", "http://localhost");
  const segments = url.pathname.split("/").filter(Boolean);
  const [api, group, artifactId, revisions, revisionId, resource] = segments;

  if (api !== "api" || group !== "wireframes") {
    sendJson(res, 404, { error: "Not found" });
    return;
  }

  if (!artifactId) {
    if (req.method !== "GET") {
      sendJson(res, 405, { error: "Method not allowed" });
      return;
    }
    sendJson(res, 200, { artifacts: await service.list() });
    return;
  }

  if (!revisions && req.method === "GET") {
    sendJson(res, 200, await service.read(artifactId));
    return;
  }

  if (revisions === "revisions" && req.method === "GET") {
    if (!revisionId) {
      sendJson(res, 200, {
        revisions: await service.listRevisions(artifactId),
      });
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
    const body = (await readJsonBody(req)) as { approvedBy?: unknown };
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
    resource === "annotations" &&
    req.method === "PUT"
  ) {
    await service.saveAnnotations(artifactId, revisionId, await readJsonBody(req));
    sendJson(res, 200, { ok: true });
    return;
  }

  if (
    revisions === "revisions" &&
    revisionId &&
    resource === "board" &&
    req.method === "PUT"
  ) {
    await service.saveBoard(artifactId, revisionId, await readJsonBody(req));
    sendJson(res, 200, { ok: true });
    return;
  }

  sendJson(res, 404, { error: "Not found" });
}

function readJsonBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;

    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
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
