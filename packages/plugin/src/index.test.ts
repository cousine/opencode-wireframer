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
  it("registers a wireframe namespace and its tools", async () => {
    const plugin = createWireframerPlugin({ rootDir });
    expect(plugin.id).toBe(PLUGIN_ID);

    const added: Array<{ name: string; description: string }> = [];
    const namespace = vi.fn();
    const transform = vi.fn(async (callback: (editor: unknown) => void) => {
      callback({
        namespace,
        add: (tool: { name: string; description: string }) => added.push(tool),
      });
      return { dispose: async () => {} };
    });

    await plugin.setup({
      location: { directory: rootDir },
      tool: { transform },
    } as never);

    expect(transformsCalls(transform)).toBe(1);
    expect(namespace).toHaveBeenCalledWith({
      name: "wireframe",
      description:
        "Inspect semantic wireframes, run the review loop and hand approved revisions to implementation.",
    });
    expect(added.map((tool) => tool.name)).toEqual([
      "workspace",
      "status",
      "review",
      "generate",
      "revise",
      "approve",
      "implement",
    ]);
    expect(added.every((tool) => tool.description.length > 20)).toBe(true);
  });
});

function transformsCalls(transform: ReturnType<typeof vi.fn>): number {
  return transform.mock.calls.length;
}
