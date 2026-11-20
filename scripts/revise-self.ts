/**
 * Applies the current plugin self-wireframe fixture as a new revision.
 *
 * Usage: bun run self:revise
 *
 * This uses the real wireframe_revise tool handler (validation, no-op guard,
 * diff and store writes) so the proposal follows the same path as an agent
 * revision. Review and approve the resulting revision in the workspace before
 * changing the actual UI.
 */
import { ArtifactStore, defaultWireframesRoot } from "../packages/core/src/index.ts";
import { createWireframeTools } from "../packages/plugin/src/tools.ts";
import { createPluginWorkspaceDocument } from "../packages/shared/src/index.ts";

const document = createPluginWorkspaceDocument();
const store = new ArtifactStore({
  rootDir: defaultWireframesRoot(process.cwd()),
});

const revise = createWireframeTools(store).find(
  (tool) => tool.name === "revise",
);
if (!revise) {
  throw new Error("revise tool not found");
}

const result = await revise.execute({
  artifactId: document.id,
  document,
});

console.log(result.content);
console.log(JSON.stringify(result.metadata, null, 2));
