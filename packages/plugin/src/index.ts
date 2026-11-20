import { Plugin } from "@opencode/plugin";
import { ArtifactStore, defaultWireframesRoot } from "@wireframer/core";
import { createWireframeTools, WIREFRAME_NAMESPACE } from "./tools";

export const PLUGIN_ID = "wireframer";

type SetupContext = Parameters<NonNullable<Plugin.Plugin["setup"]>>[0];
type ToolEditor = Parameters<
  Parameters<SetupContext["tool"]["transform"]>[0]
>[0];

const NAMESPACE_DESCRIPTION =
  "Inspect semantic wireframes and turn review annotations into revision prompts.";

function registerTools(editor: ToolEditor, store: ArtifactStore): void {
  editor.namespace({
    name: WIREFRAME_NAMESPACE,
    description: NAMESPACE_DESCRIPTION,
  });

  for (const tool of createWireframeTools(store)) {
    editor.add(tool as Parameters<ToolEditor["add"]>[0]);
  }
}

/**
 * Builds the plugin around a store root. The workspace directory comes from
 * the plugin context; tests inject a temporary directory.
 */
export function createWireframerPlugin(options: {
  rootDir: string;
}): Plugin.Plugin {
  const store = new ArtifactStore({ rootDir: options.rootDir });

  return Plugin.define({
    id: PLUGIN_ID,
    async setup(ctx) {
      await ctx.tool.transform((editor) => registerTools(editor, store));
    },
  });
}

export default Plugin.define({
  id: PLUGIN_ID,
  async setup(ctx) {
    const store = new ArtifactStore({
      rootDir: defaultWireframesRoot(ctx.location.directory),
    });
    await ctx.tool.transform((editor) => registerTools(editor, store));
  },
});

export { createWireframeTools } from "./tools";
