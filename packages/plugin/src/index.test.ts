import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ArtifactStore } from "@wireframer/core";
import { createSettingsApiKeysDocument } from "@wireframer/shared";
import { createWireframerPlugin, PLUGIN_ID } from "./index";

let rootDir: string;

beforeEach(async () => {
  rootDir = await mkdtemp(join(tmpdir(), "wireframer-plugin-setup-"));
});

afterEach(async () => {
  await rm(rootDir, { recursive: true, force: true });
});

describe("wireframer plugin definition", () => {
  it("registers tools, the review skill and the /wireframe command", async () => {
    const plugin = createWireframerPlugin({
      rootDir,
      skillPath: join(
        process.cwd(),
        "packages/plugin/src/skills/wireframe-review/SKILL.md",
      ),
    });
    expect(plugin.id).toBe(PLUGIN_ID);

    const added: Array<{ name: string; description: string }> = [];
    const skills: Array<Record<string, unknown>> = [];
    const commands: Array<{
      name: string;
      execute: (input: {
        sessionID: string;
        prompt: { text: string };
        delivery: "steer" | "queue";
      }) => Promise<void>;
    }> = [];
    const prompt = vi.fn(async (_input: Record<string, unknown>) => undefined);
    const namespace = vi.fn();

    const transform = vi.fn(async (callback: (editor: unknown) => void) => {
      callback({
        namespace,
        add: (tool: { name: string; description: string }) => added.push(tool),
      });
      return { dispose: async () => {} };
    });
    const skillTransform = vi.fn(
      async (callback: (editor: unknown) => void) => {
        callback({ add: (skill: Record<string, unknown>) => skills.push(skill) });
        return { dispose: async () => {} };
      },
    );
    const commandTransform = vi.fn(
      async (callback: (editor: unknown) => void) => {
        callback({ add: (command: never) => commands.push(command) });
        return { dispose: async () => {} };
      },
    );

    await plugin.setup({
      location: { directory: rootDir },
      tool: { transform },
      skill: { transform: skillTransform },
      command: { transform: commandTransform },
      session: { prompt },
    } as never);

    expect(transform).toHaveBeenCalledTimes(1);
    expect(namespace).toHaveBeenCalledWith({
      name: "wireframe",
      description:
        "Inspect semantic wireframes, run the review loop and hand approved revisions to implementation.",
    });
    expect(added.map((tool) => tool.name)).toEqual([
      "workspace",
      "status",
      "review",
      "capture",
      "generate",
      "revise",
      "approve",
      "discard",
      "implement",
      "complete",
      "feedback",
    ]);
    expect(added.every((tool) => tool.description.length > 20)).toBe(true);

    expect(skills).toHaveLength(1);
    expect(skills[0]).toMatchObject({
      name: "Wireframe review",
      autoinvoke: true,
    });
    expect(String(skills[0]?.description)).toContain("visual or UI changes");
    expect(String(skills[0]?.content)).toContain("wireframe_capture");
    expect(String(skills[0]?.content)).toContain("wireframe_status");
    expect(String(skills[0]?.content)).toContain("Rendering quality");
    expect(String(skills[0]?.content)).toContain("explain the wireframe");

    expect(commands).toHaveLength(1);
    expect(commands[0]?.name).toBe("wireframe");

    await commands[0]?.execute({
      sessionID: "ses_test",
      prompt: { text: "Add an empty state to the mobile table" },
      delivery: "steer",
    });
    expect(prompt).toHaveBeenCalledWith(
      expect.objectContaining({
        sessionID: "ses_test",
        delivery: "steer",
        text: expect.stringContaining("wireframe_capture"),
      }),
    );
    expect(prompt.mock.calls[0]?.[0]).toMatchObject({
      text: expect.stringContaining("Add an empty state"),
    });
  });

  it("switches agents/models and only builds approved revisions", async () => {
    const assetsDir = await mkdtemp(join(tmpdir(), "wireframer-assets-"));
    await writeFile(
      join(assetsDir, "index.html"),
      "<!doctype html><html><body>Workspace</body></html>",
    );

    const store = new ArtifactStore({ rootDir });
    const document = createSettingsApiKeysDocument();
    await store.createDocumentArtifact({
      document,
      createdBySession: "ses_agent",
    });

    const prompt = vi.fn(async (_input: Record<string, unknown>) => undefined);
    const switchAgent = vi.fn(
      async (_input: Record<string, unknown>) => undefined,
    );
    const switchModel = vi.fn(
      async (_input: Record<string, unknown>) => undefined,
    );
    let sessionBusy = false;
    const tools: Array<{
      name: string;
      execute: (
        input: Record<string, unknown>,
        context?: { sessionID?: string },
      ) => Promise<{
        content: string;
        metadata?: Record<string, unknown>;
      }>;
    }> = [];

    const plugin = createWireframerPlugin({
      rootDir,
      workspace: { assetsDir, port: 0 },
      skillPath: join(
        process.cwd(),
        "packages/plugin/src/skills/wireframe-review/SKILL.md",
      ),
    });

    const cleanup = await plugin.setup({
      location: { directory: rootDir },
      tool: {
        transform: async (callback: (editor: unknown) => void) => {
          callback({
            namespace: () => {},
            add: (tool: (typeof tools)[number]) => tools.push(tool),
          });
          return { dispose: async () => {} };
        },
      },
      skill: {
        transform: async (callback: (editor: unknown) => void) => {
          callback({ add: () => {} });
          return { dispose: async () => {} };
        },
      },
      command: {
        transform: async (callback: (editor: unknown) => void) => {
          callback({ add: () => {} });
          return { dispose: async () => {} };
        },
      },
      session: {
        prompt,
        switchAgent,
        switchModel,
        get: vi.fn(async () =>
          sessionBusy
            ? {
                agent: "build",
                time: { busy: new Date(), idle: new Date(0) },
              }
            : { agent: "build" },
        ),
        interrupt: vi.fn(async () => ({ interrupted: false })),
      },
      agent: {
        list: vi.fn(async () => ({
          data: [
            { id: "build", hidden: false },
            { id: "plan", hidden: false },
            { id: "internal", hidden: true },
          ],
        })),
      },
      model: {
        list: vi.fn(async () => ({
          data: [
            { providerID: "provider", modelID: "model" },
            { providerID: "provider", modelID: "other" },
          ],
        })),
      },
    } as never);

    try {
      const workspaceTool = tools.find((tool) => tool.name === "workspace");
      expect(workspaceTool).toBeDefined();
      const workspaceResult = await workspaceTool!.execute(
        { artifactId: "settings-api-keys" },
        { sessionID: "ses_agent" },
      );
      const url = String(workspaceResult.metadata?.url);
      expect(url).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);

      const base = `${url}/api/wireframes/settings-api-keys/revisions/rev-001`;

      const catalog = await fetch(`${base}/agent/catalog`).then((response) =>
        response.json(),
      );
      expect(catalog).toEqual({
        agents: ["build", "plan"],
        models: ["provider/model", "provider/other"],
      });

      const switchedAgent = await fetch(`${base}/agent/switch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agent: "build" }),
      }).then((response) => response.json());
      expect(switchedAgent).toEqual({ ok: true, switched: true });

      const switchedModel = await fetch(`${base}/agent/model`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: "provider/model" }),
      }).then((response) => response.json());
      expect(switchedModel).toEqual({ ok: true, switched: true });

      const reconnected = await fetch(`${base}/agent/reconnect`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      }).then((response) => response.json());
      expect(reconnected).toMatchObject({
        connected: true,
        sessionId: "ses_agent",
        status: "ready",
      });
      expect(switchAgent).toHaveBeenCalledWith({
        sessionID: "ses_agent",
        agent: "build",
      });
      expect(switchModel).toHaveBeenCalledWith({
        sessionID: "ses_agent",
        model: { providerID: "provider", id: "model" },
      });

      // Build is refused before approval.
      const refused = await fetch(`${base}/agent/build`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      }).then((response) => response.json());
      expect(refused).toEqual({ ok: false, delivered: false });
      expect(prompt).not.toHaveBeenCalled();

      // Attach a board and approve, which unlocks the build.
      const board = JSON.stringify({
        type: "wireframer-board",
        version: 1,
        createdAt: "2026-11-20T10:00:00.000Z",
        artifactId: "settings-api-keys",
        revisionId: "rev-001",
        elements: [],
        appState: {},
        files: {},
      });
      const attached = await fetch(`${base}/board`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          board,
          mapping: {
            schemaVersion: 1,
            artifactId: "settings-api-keys",
            revisionId: "rev-001",
            generatedAt: "2026-11-20T10:00:00.000Z",
            screens: [],
            entries: [],
          },
        }),
      });
      expect(attached.status).toBe(200);

      const approved = await fetch(`${base}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approvedBy: "reviewer" }),
      });
      expect(approved.status).toBe(200);

      // A busy agent blocks the build even when the revision is approved.
      sessionBusy = true;
      const busy = await fetch(`${base}/agent/build`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      }).then((response) => response.json());
      expect(busy).toEqual({ ok: false, delivered: false });
      expect(prompt).not.toHaveBeenCalled();
      sessionBusy = false;

      const built = await fetch(`${base}/agent/build`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      }).then((response) => response.json());
      expect(built).toEqual({ ok: true, delivered: true });
      expect(switchAgent).toHaveBeenCalledWith({
        sessionID: "ses_agent",
        agent: "build",
      });

      // Once the revision is the current UI there is nothing left to build.
      await store.markCurrentUi("settings-api-keys", "rev-001", "reviewer");
      const alreadyCurrent = await fetch(`${base}/agent/build`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      }).then((response) => response.json());
      expect(alreadyCurrent).toEqual({ ok: false, delivered: false });
      expect(prompt).toHaveBeenCalledTimes(1);

      const buildPrompt = prompt.mock.calls.at(-1)?.[0] as {
        sessionID: string;
        delivery: string;
        text: string;
      };
      expect(buildPrompt).toMatchObject({
        sessionID: "ses_agent",
        delivery: "queue",
      });
      expect(buildPrompt.text).toContain("wireframe_implement");
      expect(buildPrompt.text).toContain("settings-api-keys");
      expect(buildPrompt.text).toContain("rev-001");
    } finally {
      await cleanup?.();
      await rm(assetsDir, { recursive: true, force: true });
    }
  });
});
