/**
 * Serves the built workspace with the artifact API.
 *
 * Usage: bun run workspace:serve [--port 4319]
 *
 * Requires `bun run build` first. The plugin starts the same server during
 * `setup`, so this script is for standalone use and browser tests.
 */
import { fileURLToPath } from "node:url";
import {
  ArtifactStore,
  defaultWireframesRoot,
} from "../packages/core/src/index.ts";
import { startWorkspaceServer } from "../packages/plugin/src/workspace-server.ts";

const args = process.argv.slice(2);
const portIndex = args.indexOf("--port");
const port = portIndex >= 0 ? Number(args[portIndex + 1]) : 4319;

const store = new ArtifactStore({
  rootDir: defaultWireframesRoot(process.cwd()),
});
const assetsDir = fileURLToPath(
  new URL("../packages/web-app/dist", import.meta.url),
);

const server = await startWorkspaceServer({ store, assetsDir, port });
console.log(`[wireframer] workspace on ${server.url}`);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    void server.close().then(() => process.exit(0));
  });
}
