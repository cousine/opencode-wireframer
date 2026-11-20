import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { ArtifactService, ArtifactStore, createArtifactHttpHandler } from "@wireframer/core";

const storeDir =
  process.env.WIREFRAMER_STORE ??
  fileURLToPath(new URL("../../../.opencode/wireframes", import.meta.url));
const port = Number(process.env.WIREFRAMER_BRIDGE_PORT ?? 4318);

const service = new ArtifactService(new ArtifactStore({ rootDir: storeDir }));
const handler = createArtifactHttpHandler({ service });

const server = createServer((req, res) => {
  void handler(req, res).then((handled) => {
    if (handled) {
      return;
    }
    res.statusCode = 404;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(JSON.stringify({ error: "Not found" }));
  });
});

server.listen(port, "127.0.0.1", () => {
  console.log(
    `[wireframer] artifact bridge for ${storeDir} on http://127.0.0.1:${port}`,
  );
});
