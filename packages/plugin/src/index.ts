import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Plugin, Skill } from "@opencode/plugin";
import {
  ArtifactStore,
  defaultWireframesRoot,
  type AgentCatalog,
  type AgentState,
  type ReviewSubmissionRequest,
} from "@wireframer/core";
import { openWorkspaceUrl } from "./open-workspace";
import { createWireframeTools, WIREFRAME_NAMESPACE } from "./tools";
import {
  startWorkspaceServerWithFallback,
  type WorkspaceServer,
} from "./workspace-server";

export const PLUGIN_ID = "wireframer";
export const DEFAULT_WORKSPACE_PORT = 4319;

/** Stable port range per location so restarts do not swap project boards. */
const WORKSPACE_PORT_RANGE = 100;

function workspaceBasePort(directory: string): number {
  let hash = 0;
  for (let index = 0; index < directory.length; index += 1) {
    hash = (hash * 31 + directory.charCodeAt(index)) >>> 0;
  }
  return DEFAULT_WORKSPACE_PORT + (hash % WORKSPACE_PORT_RANGE);
}

type SetupContext = Parameters<NonNullable<Plugin.Plugin["setup"]>>[0];
type ToolEditor = Parameters<
  Parameters<SetupContext["tool"]["transform"]>[0]
>[0];

const NAMESPACE_DESCRIPTION =
  "Inspect semantic wireframes, run the review loop and hand approved revisions to implementation.";

function resolveSkillPath(): string | null {
  try {
    return fileURLToPath(
      new URL("./skills/wireframe-review/SKILL.md", import.meta.url),
    );
  } catch {
    // Bundlers and test runners may not expose a file URL.
    return null;
  }
}

const SKILL_DESCRIPTION =
  "Use when a request or plan involves visual or UI changes: capture the existing screen, propose a wireframe revision, and have the user review it before implementing.";

function reviewDeliveryText(request: {
  artifactId: string;
  revisionId: string;
  prompt: string;
  submittedBy?: string;
}): string {
  return [
    `A wireframe review was submitted for ${request.artifactId} ${request.revisionId}${
      request.submittedBy ? ` by ${request.submittedBy}` : ""
    }.`,
    "",
    request.prompt,
    "",
    "Address these notes with wireframe_revise. Do not implement until the reviewer approves the new revision.",
  ].join("\n");
}

const COMMAND_INSTRUCTIONS = [
  "Follow the wireframe review workflow:",
  "1. If the affected screen is not captured yet, call wireframe_capture with a semantic document of the existing UI.",
  "2. Call wireframe_revise with the proposed document so the change is diffed against the capture.",
  "3. Call wireframe_workspace and give the user the URL. Do not implement before approval.",
  "4. After review, read notes with wireframe_review, revise as needed, and let the user approve the current revision.",
  "5. Only then call wireframe_implement and implement the approved change set.",
].join("\n");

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
  /** Open the workspace when the tool returns a URL. Defaults to false in tests. */
  openWorkspace?: boolean;
  /** Skill file override for tests and packaged layouts. */
  skillPath?: string;
}

function moduleRelativePath(relative: string): string | null {
  try {
    return fileURLToPath(new URL(relative, import.meta.url));
  } catch {
    // Test runners and some bundlers do not expose a file URL.
    return null;
  }
}

function resolveWorkspaceAssets(explicit?: string | null): string | null {
  const candidates = [
    explicit,
    process.env.WIREFRAMER_WORKSPACE_DIR,
    moduleRelativePath("../../web-app/dist"),
    moduleRelativePath("./workspace"),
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
  openWorkspace: boolean,
  onSession: (sessionID: string) => void,
  hasActiveConnection: () => boolean,
): void {
  editor.namespace({
    name: WIREFRAME_NAMESPACE,
    description: NAMESPACE_DESCRIPTION,
  });

  for (const tool of createWireframeTools(store, {
    workspaceUrl,
    ...(openWorkspace
      ? {
          openWorkspace: (url: string) => {
            if (!hasActiveConnection()) {
              openWorkspaceUrl(url);
            }
          },
        }
      : {}),
  })) {
    const wrapped = {
      ...tool,
      execute: async (
        input: Record<string, unknown>,
        context?: { sessionID?: string },
      ) => {
        if (context?.sessionID) {
          onSession(context.sessionID);
        }
        return tool.execute(input, context);
      },
    };
    editor.add(wrapped as Parameters<ToolEditor["add"]>[0]);
  }
}

async function registerSkill(
  ctx: SetupContext,
  explicitPath?: string,
): Promise<void> {
  try {
    const skillPath = explicitPath ?? resolveSkillPath();
    if (!skillPath || !existsSync(skillPath)) {
      return;
    }
    const content = readFileSync(skillPath, "utf8");
    await ctx.skill.transform((editor) => {
      editor.add({
        id: Skill.ID.make("wireframe-review"),
        name: Skill.Name.make("Wireframe review"),
        description: SKILL_DESCRIPTION,
        path: Skill.Info.fields.path.make(skillPath),
        content,
        autoinvoke: true,
      });
    });
  } catch (error) {
    console.warn(
      `[wireframer] could not register the wireframe skill: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

async function registerCommand(ctx: SetupContext): Promise<void> {
  try {
    await ctx.command.transform((editor) => {
      editor.add({
        name: "wireframe",
        description:
          "Capture the current UI, propose the visual change and open the review board.",
        execute: async ({ sessionID, prompt, delivery }) => {
          await ctx.session.prompt({
            ...prompt,
            sessionID,
            delivery,
            text: `${prompt.text}\n\n${COMMAND_INSTRUCTIONS}`,
          });
        },
      });
    });
  } catch (error) {
    console.warn(
      `[wireframer] could not register the /wireframe command: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

interface WorkspaceHooks {
  onReviewSubmitted?: (request: ReviewSubmissionRequest) => Promise<boolean>;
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

const BUILD_INSTRUCTIONS = [
  "The reviewer approved this revision. Switch to implementation.",
  "Call wireframe_implement with the artifact and revision, read the semantic document, and apply the approved change set.",
  "After the change is implemented and verified, call wireframe_complete so the board marks this revision as the current UI.",
  "Do not apply unreviewed visual changes; if the approved document is ambiguous, ask before changing the UI.",
].join("\n");

function buildDeliveryText(artifactId: string, revisionId: string): string {
  return [
    `${artifactId} ${revisionId} is approved.`,
    "",
    BUILD_INSTRUCTIONS,
    "",
    `Artifact: ${artifactId}`,
    `Revision: ${revisionId}`,
  ].join("\n");
}

function parseModelRef(value: string): { providerID: string; id: string } | null {
  const separator = value.indexOf("/");
  if (separator <= 0 || separator === value.length - 1) {
    return null;
  }
  return {
    providerID: value.slice(0, separator),
    id: value.slice(separator + 1),
  };
}

function timeValue(value: unknown): number | null {
  if (value == null) {
    return null;
  }
  if (typeof value === "number") {
    return value;
  }
  if (value instanceof Date) {
    return value.getTime();
  }
  if (typeof value === "string") {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? null : parsed;
  }
  const candidate = value as {
    epochMilliseconds?: number;
    toISOString?: () => string;
  };
  if (typeof candidate.epochMilliseconds === "number") {
    return candidate.epochMilliseconds;
  }
  if (typeof candidate.toISOString === "function") {
    const parsed = Date.parse(candidate.toISOString());
    return Number.isNaN(parsed) ? null : parsed;
  }
  return null;
}

function agentHooks(
  ctx: SetupContext,
  lastSession: () => string | null,
  store: ArtifactStore,
): Pick<
  WorkspaceHooks,
  | "onSessionState"
  | "onSessionInterrupt"
  | "onAgentCatalog"
  | "onAgentSwitch"
  | "onModelSwitch"
  | "onBuildRevision"
  | "onSessionReconnect"
> {
  const resolve = (sessionID: string | null) => sessionID ?? lastSession();

  const readState = async (id: string | null): Promise<AgentState | null> => {
    if (!id) {
      return null;
    }
    try {
      const info = await ctx.session.get({ sessionID: id });
      const busy = info.time?.busy;
      const idle = info.time?.idle;
      const busyAt = timeValue(busy);
      const idleAt = timeValue(idle);
      const working = busyAt !== null && (idleAt === null || busyAt > idleAt);
      return {
        connected: true,
        sessionId: id,
        agent: info.agent ? String(info.agent) : null,
        model: info.model
          ? `${String(info.model.providerID)}/${String(info.model.id)}`
          : null,
        status: working ? "working" : "ready",
        ...(busyAt !== null
          ? { busySince: new Date(busyAt).toISOString() }
          : {}),
      };
    } catch {
      return {
        connected: false,
        sessionId: id,
        agent: null,
        model: null,
        status: "unknown",
      };
    }
  };

  return {
    onSessionState: async (sessionID) => readState(resolve(sessionID)),
    onSessionReconnect: async ({ artifactId, revisionId, sessionID }) => {
      const active = lastSession() ?? sessionID;
      const state = await readState(active);
      if (state?.connected && active && active !== sessionID) {
        try {
          await store.rebindRevisionSession(artifactId, revisionId, active);
        } catch {
          // The state is still useful even if the binding cannot be updated.
        }
      }
      return state;
    },
    onSessionInterrupt: async (sessionID) => {
      const id = resolve(sessionID);
      if (!id) {
        return false;
      }
      try {
        const result = await ctx.session.interrupt({
          sessionID: id,
          resume: false,
        });
        return result.interrupted;
      } catch {
        return false;
      }
    },
    onAgentCatalog: async () => {
      try {
        const [agentList, modelList] = await Promise.all([
          ctx.agent.list(),
          ctx.model.list(),
        ]);
        const agents = agentList.data
          .filter((agent) => !agent.hidden)
          .map((agent) => String(agent.id));
        const models = modelList.data.map(
          (model) => `${String(model.providerID)}/${model.modelID}`,
        );
        return {
          agents: [...new Set(agents)].sort(),
          models: [...new Set(models)].sort(),
        };
      } catch {
        return { agents: [], models: [] };
      }
    },
    onAgentSwitch: async (sessionID, agent) => {
      const id = resolve(sessionID);
      if (!id || !agent.trim()) {
        return false;
      }
      try {
        await ctx.session.switchAgent({ sessionID: id, agent });
        return true;
      } catch {
        return false;
      }
    },
    onModelSwitch: async (sessionID, model) => {
      const id = resolve(sessionID);
      const ref = parseModelRef(model);
      if (!id || !ref) {
        return false;
      }
      try {
        await ctx.session.switchModel({ sessionID: id, model: ref });
        return true;
      } catch {
        return false;
      }
    },
    onBuildRevision: async (sessionID, request) => {
      const id = resolve(sessionID);
      if (!id) {
        return false;
      }
      if ((await readState(id))?.status === "working") {
        return false;
      }

      let approved = false;
      let alreadyCurrentUi = false;
      try {
        const manifest = await store.readManifest(request.artifactId);
        approved =
          manifest.currentRevision === request.revisionId &&
          manifest.approvals.some(
            (approval) => approval.revisionId === request.revisionId,
          );
        alreadyCurrentUi =
          manifest.currentUi?.revisionId === request.revisionId;
      } catch {
        return false;
      }
      if (!approved || alreadyCurrentUi) {
        return false;
      }

      try {
        await ctx.session.switchAgent({ sessionID: id, agent: "build" });
      } catch {
        // The prompt can still run with the session's current agent.
      }

      try {
        await ctx.session.prompt({
          sessionID: id,
          delivery: "queue",
          text: buildDeliveryText(request.artifactId, request.revisionId),
        });
        return true;
      } catch (error) {
        console.error(
          `[wireframer] could not start the approved build: ${error instanceof Error ? error.message : String(error)}`,
        );
        return false;
      }
    },
  };
}

async function startWorkspace(
  store: ArtifactStore,
  options: WireframerWorkspaceOptions,
  hooks: WorkspaceHooks = {},
): Promise<WorkspaceServer | null> {
  const assetsDir = resolveWorkspaceAssets(options.assetsDir);
  if (!assetsDir) {
    console.warn(
      "[wireframer] workspace build not found; run `bun run build` to enable the hosted workspace",
    );
    return null;
  }

  try {
    const server = await startWorkspaceServerWithFallback({
      store,
      assetsDir,
      ...(options.port !== undefined ? { port: options.port } : {}),
      ...(options.host ? { host: options.host } : {}),
      ...(hooks.onReviewSubmitted
        ? { onReviewSubmitted: hooks.onReviewSubmitted }
        : {}),
      ...(hooks.onSessionState
        ? { onSessionState: hooks.onSessionState }
        : {}),
      ...(hooks.onSessionInterrupt
        ? { onSessionInterrupt: hooks.onSessionInterrupt }
        : {}),
      ...(hooks.onAgentCatalog
        ? { onAgentCatalog: hooks.onAgentCatalog }
        : {}),
      ...(hooks.onAgentSwitch
        ? { onAgentSwitch: hooks.onAgentSwitch }
        : {}),
      ...(hooks.onModelSwitch
        ? { onModelSwitch: hooks.onModelSwitch }
        : {}),
      ...(hooks.onBuildRevision
        ? { onBuildRevision: hooks.onBuildRevision }
        : {}),
      ...(hooks.onSessionReconnect
        ? { onSessionReconnect: hooks.onSessionReconnect }
        : {}),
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

function shouldOpenWorkspace(configured: unknown): boolean {
  if (typeof configured === "boolean") {
    return configured;
  }
  const env = process.env.WIREFRAMER_OPEN_WORKSPACE;
  return env !== "0" && env?.toLowerCase() !== "false";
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
  let lastSessionID: string | null = null;

  return Plugin.define({
    id: PLUGIN_ID,
    async setup(ctx) {
      if (options.workspace) {
        server = await startWorkspace(store, options.workspace, {
          onReviewSubmitted: async (request) => {
            const sessionID = request.createdBySession ?? lastSessionID;
            if (!sessionID) {
              return false;
            }
            try {
              await ctx.session.prompt({
                sessionID,
                delivery: "queue",
                text: reviewDeliveryText(request),
              });
              return true;
            } catch (error) {
              console.error(
                `[wireframer] could not deliver the review: ${error instanceof Error ? error.message : String(error)}`,
              );
              return false;
            }
          },
          ...agentHooks(ctx, () => lastSessionID, store),
        });
      }

      await ctx.tool.transform((editor) =>
        registerTools(
          editor,
          store,
          () => server?.url ?? null,
          options.openWorkspace ?? false,
          (sessionID) => {
            lastSessionID = sessionID;
          },
          () => server?.hasActiveConnection() ?? false,
        ),
      );
      await registerSkill(ctx, options.skillPath);
      await registerCommand(ctx);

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

    const explicitPort =
      ctx.options.workspacePort ?? process.env.WIREFRAMER_WORKSPACE_PORT;
    const configuredPort =
      explicitPort !== undefined
        ? Number(explicitPort)
        : workspaceBasePort(ctx.location.directory);

    let lastSessionID: string | null = null;
    let server = await startWorkspace(
      store,
      {
        port: Number.isFinite(configuredPort)
          ? configuredPort
          : DEFAULT_WORKSPACE_PORT,
      },
      {
        onReviewSubmitted: async (request) => {
          const sessionID = request.createdBySession ?? lastSessionID;
          if (!sessionID) {
            return false;
          }
          try {
            await ctx.session.prompt({
              sessionID,
              delivery: "queue",
              text: reviewDeliveryText(request),
            });
            return true;
          } catch (error) {
            console.error(
              `[wireframer] could not deliver the review: ${error instanceof Error ? error.message : String(error)}`,
            );
            return false;
          }
        },
        ...agentHooks(ctx, () => lastSessionID, store),
      },
    );

    const openWorkspace = shouldOpenWorkspace(ctx.options.openWorkspace);

    await ctx.tool.transform((editor) =>
      registerTools(
        editor,
        store,
        () => server?.url ?? null,
        openWorkspace,
        (sessionID) => {
          lastSessionID = sessionID;
        },
        () => server?.hasActiveConnection() ?? false,
      ),
    );
    await registerSkill(ctx);
    await registerCommand(ctx);

    return async () => {
      await server?.close();
      server = null;
    };
  },
});

export { createWireframeTools } from "./tools";
export { ArtifactStore, defaultWireframesRoot } from "@wireframer/core";
export {
  startWorkspaceServer,
  startWorkspaceServerWithFallback,
} from "./workspace-server";
export type { WorkspaceServer } from "./workspace-server";
