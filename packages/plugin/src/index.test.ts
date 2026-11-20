import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
    ]);
    expect(added.every((tool) => tool.description.length > 20)).toBe(true);

    expect(skills).toHaveLength(1);
    expect(skills[0]).toMatchObject({
      name: "Wireframe review",
      autoinvoke: true,
    });
    expect(String(skills[0]?.description)).toContain("visual or UI changes");
    expect(String(skills[0]?.content)).toContain("wireframe_capture");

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
});
