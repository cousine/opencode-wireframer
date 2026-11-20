# opencode-wireframer

Visual wireframing for coding agents. Agents generate editable wireframes, you
annotate them on a canvas, and the annotations flow back into the
implementation plan.

**Status: Milestone 5 — hosted workspace, packaging and reviewer identity.**

## What works today

- Clean Bun monorepo with the planned package boundaries.
- Semantic wireframe documents: 15 primitives, recursive layout, responsive
  rules, design tokens and duplicate-id rejection.
- Deterministic layout engine and Excalidraw renderer with a semantic id
  mapping for every board object, grouped tables and frame membership.
- Review annotations: pins and areas, stable ids, inline edit, delete, and
  marker/area geometry persisted after moves.
- Annotation → revision prompt formatting.
- Revision workflow: pending agent revisions, workspace board attachment,
  immutable revision content, mutable review state and per-revision approvals.
- Semantic diff by stable id; no-op revisions are refused.
- Cross-process filesystem locking over the artifact store.
- Debounced autosave of board snapshots and annotation geometry.
- A plugin-hosted workspace: one origin serves the built SPA and the artifact
  API, so review works without a separate dev server.
- Reviewer identity is stored with approvals.
- OpenCode V2 plugin tools: `wireframe_workspace`, `wireframe_status`,
  `wireframe_review`, `wireframe_generate`, `wireframe_revise`,
  `wireframe_approve`, `wireframe_implement`.
- Unit, component, plugin and two-host Playwright coverage.

See [docs/m5-packaging.md](docs/m5-packaging.md) for the current record, and
`docs/m0-poc.md` … `docs/m4-workflow.md` for earlier milestones.

## Repository layout

```
packages/
  shared/             Semantic schema, manifest, mapping, semantic diff, fixture
  wireframe-engine/   Layout solver from semantic trees to absolute rectangles
  board-adapter/      Excalidraw renderer, annotation overlay, snapshots
  annotation-engine/  Annotation model, lifecycle, revision prompt
  core/               Artifact store, artifact API service and HTTP handler
  plugin/             OpenCode V2 plugin, bundled build and workspace server
  web-app/            Vite review workspace and development bridge
docs/                 Verification records
tests/browser/        Playwright browser tests
```

## Commands

Bun is required. The installer adds it to `~/.bun/bin`.

```sh
bun install           # also builds the bundled plugin (postinstall)
bun run dev           # dev bridge + Vite workspace on http://127.0.0.1:4317
bun run build         # plugin bundle + production web build
bun run build:plugin  # rebuild dist/index.js after workspace package changes
bun run workspace:serve # serve the built workspace + API on 4319
bun run test          # unit + component + plugin tests (Vitest)
bun run test:browser  # Playwright (starts both hosts, seeds artifacts)
bun run typecheck:all
bun run verify        # typecheck + unit tests + build
```

## Try the full loop

```sh
bun run demo:seed
bun run build
bun run dev
```

Open <http://127.0.0.1:4317/?artifact=settings-api-keys>. The workspace renders
the pending board and attaches it.

Then:

1. Select an element, add a note, edit or delete notes, resolve them. Positions
   and edits are saved automatically.
2. Review the **Revisions** panel: switch revisions, inspect the semantic diff,
   enter a reviewer name and click **Approve current revision**.
3. In OpenCode, run `/reload` once after cloning, then ask:
   - `Call wireframe_workspace` — returns the hosted URL
   - `Call wireframe_status`
   - `Call wireframe_review for settings-api-keys`
   - `Call wireframe_implement for settings-api-keys`
4. For another pass, ask the agent to call `wireframe_revise` with an updated
   document, reopen the workspace and approve the new revision.

The plugin-hosted workspace listens on `http://127.0.0.1:4319` by default. Use
`bun run workspace:serve` to run it without OpenCode.

Approval fails until the revision has been rendered, only the current revision
can be approved, and each new revision invalidates the previous approval.
`wireframe_implement` refuses unapproved revisions and revisions with open
notes.

## Plugin

`opencode.json` loads `./packages/plugin`, whose entry is the bundled
`dist/index.js`. The bundle includes `shared`, `annotation-engine` and `core`;
only `@opencode/plugin` is external. This avoids the server caching a stale
cross-package module graph.

After changing a workspace package, rebuild and reload:

```sh
bun run build:plugin
# then /reload in the session
```

If the tools are missing or the log reports a stale named export, restart once
with `opencode service restart`. A fresh-process sanity check:

```sh
bun -e 'import("./packages/plugin/dist/index.js").then(m => console.log(m.default.id))'
```

## Board engine

Excalidraw (`@excalidraw/excalidraw`) is the board engine, chosen over Univer
Boards Pro (proprietary freemium license) and tldraw (source-available,
commercial license). Excalidraw is MIT licensed. The adapter boundary keeps the
engine replaceable: semantic ids never depend on Excalidraw object ids.

## Known limitations (Milestone 5)

- Review-mode locking is enforced by the workspace layer, not a sandbox inside
  Excalidraw. It protects wireframe objects; annotation objects stay editable.
- The workspace server is loopback-only and unauthenticated; never expose it on
  a network interface.
- A published package must ship the built workspace assets under `./workspace`;
  the monorepo build resolves `packages/web-app/dist`.
- Autosave is last-write-wins for the board, suitable for one reviewer.
- `wireframe_implement` returns a brief but does not track implementation state.
- No CI workflow or registry publish yet.
