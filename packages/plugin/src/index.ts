import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Plugin } from "@opencode/plugin";
import { ArtifactStore, defaultWireframesRoot } from "@wireframer/core";
import { createWireframeTools, WIREFRAME_NAMESPACE } from "./tools";
import { startWorkspaceServer, type WorkspaceServer } from "./workspace-server";

export const PLUGIN_ID = "wireframer";
export const DEFAULT_WORKSPACE_PORT = 4319;

type SetupContext = Parameters<NonNullable<Plugin.Plugin["setup"]>>[0];
type ToolEditor = Parameters<
  Parameters<SetupContext["tool"]["transform"]>[0]
>[0];

const NAMESPACE_DESCRIPTION =
  "Inspect semantic wireframes, run the review loop and hand approved revisions to implementation.";

export interface WireframerWorkspaceOptions {
  /** Built workspace directory. Defaults to `packages/web-app/dist` then `./workspace`. */
  assetsDir?: string | null;
  port?: number;
  host?: string;
}

export interface WireframerPluginOptions {
  rootDir: string;
  /** Omit to run tools without the workspace server (unit tests, headless use). */
  workspace?: WireframerWorkspaceOptions;
}

function resolveWorkspaceAssets(explicit?: string | null): string | null {
  const candidates = [
    explicit,
    process.env.WIREFRAMER_WORKSPACE_DIR,
    fileURLToPath(new URL("../../web-app/dist", import.meta.url)),
    fileURLToPath(new URL("./workspace", import.meta.url)),
  ];

  for (const candidate of candidates) {
    if (candidate && existsSync(join(candidate, "index.html"))) {
      return candidate;
    }
  }
  return null;
}

function registerTools(
  editor: ToolEditor,
  store: ArtifactStore,
  workspaceUrl: () => string | null,
): void {
  editor.namespace({
    name: WIREFRAME_NAMESPACE,
    description: NAMESPACE_DESCRIPTION,
  });

  for (const tool of createWireframeTools(store, { workspaceUrl })) {
    editor.add(tool as Parameters<ToolEditor["add"]>[0]);
  }
}

async function startWorkspace(
  store: ArtifactStore,
  options: WireframerWorkspaceOptions,
): Promise<WorkspaceServer | null> {
  const assetsDir = resolveWorkspaceAssets(options.assetsDir);
  if (!assetsDir) {
    console.warn(
      "[wireframer] workspace build not found; run `bun run build` to enable the hosted workspace",
    );
    return null;
  }

  try {
    const server = await startWorkspaceServer({
      store,
      assetsDir,
      ...(options.port !== undefined ? { port: options.port } : {}),
      ...(options.host ? { host: options.host } : {}),
    });
    console.log(`[wireframer] workspace available at ${server.url}`);
    return server;
  } catch (error) {
    console.error(
      `[wireframer] could not start the workspace server: ${error instanceof Error ? error.message : String(error)}`,
    );
    return null;
  }
}

/**
 * Builds the plugin around a store root. Tests inject a temporary directory and
 * omit `workspace` to skip the HTTP server.
 */
export function createWireframerPlugin(
  options: WireframerPluginOptions,
): Plugin.Plugin {
  const store = new ArtifactStore({ rootDir: options.rootDir });
  let server: WorkspaceServer | null = null;

  return Plugin.define({
    id: PLUGIN_ID,
    async setup(ctx) {
      if (options.workspace) {
        server = await startWorkspace(store, options.workspace);
      }

      await ctx.tool.transform((editor) =>
        registerTools(editor, store, () => server?.url ?? null),
      );

      return async () => {
        await server?.close();
        server = null;
      };
    },
  });
}

export default Plugin.define({
  id: PLUGIN_ID,
  async setup(ctx) {
    const store = new ArtifactStore({
      rootDir: defaultWireframesRoot(ctx.location.directory),
    });

    const configuredPort = Number(
      ctx.options.workspacePort ??
        process.env.WIREFRAMER_WORKSPACE_PORT ??
        DEFAULT_WORKSPACE_PORT,
    );

    let server = await startWorkspace(store, {
      port: Number.isFinite(configuredPort)
        ? configuredPort
        : DEFAULT_WORKSPACE_PORT,
    });

    await ctx.tool.transform((editor) =>
      registerTools(editor, store, () => server?.url ?? null),
    );

    return async () => {
      await server?.close();
      server = null;
    };
  },
});

export { createWireframeTools } from "./tools";
export { startWorkspaceServer } from "./workspace-server";
export type { WorkspaceServer } from "./workspace-server";
