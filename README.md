# opencode-wireframer

Visual wireframing for coding agents. Agents generate editable wireframes, you
annotate them on a canvas, and the annotations flow back into the
implementation plan.

**Status: Milestone 4 — safe editing, revision history and implementation
handoff.**

## What works today

- Clean Bun monorepo with the planned package boundaries.
- Semantic wireframe documents: 15 primitives, recursive layout, responsive
  rules, design tokens and duplicate-id rejection.
- Deterministic layout engine and Excalidraw renderer with a semantic id
  mapping for every board object, grouped tables and frame membership.
- Review annotations: pins and areas, stable ids, open/resolved lifecycle,
  inline edit, delete, marker/area geometry persisted after moves.
- Annotation → revision prompt formatting.
- Revision workflow: pending agent revisions, workspace board attachment,
  immutable revision content, mutable review state and per-revision approvals.
- Semantic diff by stable id; no-op revisions are refused.
- Cross-process filesystem locking, so the plugin and the workspace bridge can
  share `.opencode/wireframes` without losing manifest updates.
- Debounced autosave of board snapshots and annotation geometry.
- OpenCode V2 plugin tools: `wireframe_status`, `wireframe_review`,
  `wireframe_generate`, `wireframe_revise`, `wireframe_approve`,
  `wireframe_implement`.
- Workspace with revision history, revision switching, semantic diff view,
  approve button, annotation composer and revision-prompt preview.
- Unit, component, plugin and Playwright coverage over the whole path.

See [docs/m4-workflow.md](docs/m4-workflow.md) for the current record, and
`docs/m0-poc.md` … `docs/m3-approval.md` for earlier milestones.

## Repository layout

```
packages/
  shared/             Semantic schema, manifest, mapping, semantic diff, fixture
  wireframe-engine/   Layout solver from semantic trees to absolute rectangles
  board-adapter/      Excalidraw renderer, annotation overlay, snapshots
  annotation-engine/  Annotation model, lifecycle, revision prompt
  core/               Artifact store: revisions, boards, annotations, approvals
  plugin/             OpenCode V2 plugin and its tools
  web-app/            Vite review workspace and the local artifact API
docs/                 Verification records
tests/browser/        Playwright browser tests
```

## Commands

Bun is required. The installer adds it to `~/.bun/bin`.

```sh
bun install          # install workspace dependencies
bun run dev          # artifact bridge + review workspace on http://127.0.0.1:4317
bun run test         # unit + component + plugin tests (Vitest)
bun run test:browser # Playwright tests (starts the dev server, seeds an artifact)
bun run typecheck:all
bun run build
bun run verify       # typecheck + unit tests + build
```

## Try the full loop

```sh
bun run demo:seed    # pending revision + two annotations (gitignored store)
bun run dev
```

Then:

1. Open <http://127.0.0.1:4317/?artifact=settings-api-keys>. The workspace
   renders the pending board and attaches it.
2. Select an element, add a note, edit or delete notes, resolve them. Positions
   and edits are saved automatically.
3. Review the **Revisions** panel: switch revisions, inspect the semantic diff,
   then click **Approve current revision**.
4. In OpenCode, run `/reload` once after cloning, then ask:
   - `Call wireframe_status`
   - `Call wireframe_review for settings-api-keys`
   - `Call wireframe_implement for settings-api-keys`
5. For another pass, ask the agent to call `wireframe_revise` with an updated
   document, reopen the workspace and approve the new revision.

Approval fails until the revision has been rendered, only the current revision
can be approved, and each new revision invalidates the previous approval.
`wireframe_implement` refuses unapproved revisions and revisions with open
notes.

## Plugin

The repository's `opencode.json` loads the local plugin. It registers the
`wireframe` tool namespace and reads artifacts from
`.opencode/wireframes`. Boards are rendered by the workspace, not by the server:
Excalidraw needs a canvas, while the plugin only needs semantic documents and
annotations.

The plugin imports the workspace packages (`shared`, `annotation-engine`,
`core`) as TypeScript source. OpenCode watches the plugin directory but caches
the resolved module graph, so after changing any of those packages run `/reload`
in the session. If the tools are missing or the log reports a stale named
export, restart the server once with `opencode service restart`; a fresh process
resolves the current sources.

```sh
# sanity-check that the plugin still imports from a fresh process
bun -e 'import("./packages/plugin/src/index.ts").then(m => console.log(m.default.id))'
```

## Board engine

Excalidraw (`@excalidraw/excalidraw`) is the board engine, chosen over Univer
Boards Pro (proprietary freemium license) and tldraw (source-available,
commercial license). Excalidraw is MIT licensed. The adapter boundary keeps the
engine replaceable: semantic ids never depend on Excalidraw object ids.

## Known limitations (Milestone 4)

- Review-mode locking is enforced by the workspace layer, not a sandbox inside
  Excalidraw. It protects wireframe objects; annotation objects stay editable.
- Approval from the workspace is anonymous; the plugin tool can record a
  reviewer name.
- Autosave is last-write-wins for the board, suitable for one reviewer.
- The artifact HTTP bridge is a development tool bound to loopback; a packaged
  GUI must expose the same operations through the plugin surface with auth.
- `wireframe_implement` returns a brief but does not track implementation state.
- There is no CI workflow or published package yet.
