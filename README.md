# opencode-wireframer

Visual wireframing for coding agents. Agents generate editable wireframes, you
annotate them on a canvas, and the annotations flow back into the
implementation plan.

**Status: Milestone 3 — generate, revise and approve.**

## What works today

- Clean Bun monorepo with the planned package boundaries.
- Zod schema for a semantic wireframe document: 15 primitives, recursive
  column/row layout, responsive rules, design tokens and duplicate-id rejection.
- Deterministic layout engine producing absolute geometry for every screen.
- Excalidraw renderer for the whole primitive set, with a semantic id mapping
  for every board object (`customData`), deterministic object ids, grouped
  tables and frame membership for bound labels.
- Review annotations as revision-scoped domain objects: pins and areas, stable
  `ann-NNN` ids, open/resolved lifecycle, validated documents.
- Annotation overlay on the board with numbered markers, comment bubbles and
  dashed areas, plus extraction back from a board snapshot.
- Deterministic annotation → revision prompt formatting.
- `ArtifactStore` revision workflow: pending revisions generated from documents,
  board attachment by the workspace, immutable revision content, mutable
  annotations, atomic writes and per-revision approvals.
- Semantic document diff by stable id, with no-op revision rejection.
- OpenCode V2 plugin tools: `wireframe_status`, `wireframe_review`,
  `wireframe_generate`, `wireframe_revise`, `wireframe_approve`.
- Vite review workspace that loads an artifact revision from the store, renders
  and attaches its board, persists notes, adds pins on the selected element and
  previews the revision prompt.
- Unit, component, plugin and Playwright coverage over the whole path.

See [docs/m3-approval.md](docs/m3-approval.md) for the current record,
[docs/m2-annotations.md](docs/m2-annotations.md) for annotations,
[docs/m1-wireframe.md](docs/m1-wireframe.md) for the renderer and
[docs/m0-poc.md](docs/m0-poc.md) for the board-engine decision.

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
2. Select an element on the canvas, write a note and click **Add note**.
3. Resolve notes; **Revision prompt** shows exactly what the agent receives.
4. In OpenCode, run `/reload` once after cloning, then ask:
   - `Call wireframe_status`
   - `Call wireframe_review for settings-api-keys`
5. Ask the agent to revise with an updated document:
   `Call wireframe_revise for settings-api-keys with the new document...`
6. Reopen the workspace (or **Reload revision**), then:
   `Call wireframe_approve for settings-api-keys`

Approval fails until the new revision has been rendered, and the next revision
invalidates the previous approval.

## Plugin

The repository's `opencode.json` loads the local plugin. It registers the
`wireframe` tool namespace and reads artifacts from
`.opencode/wireframes`. Boards are rendered by the workspace, not by the server:
Excalidraw needs a canvas, while the plugin only needs semantic documents and
annotations.

## Board engine

Excalidraw (`@excalidraw/excalidraw`) is the board engine, chosen over Univer
Boards Pro (proprietary freemium license) and tldraw (source-available,
commercial license). Excalidraw is MIT licensed. The adapter boundary keeps the
engine replaceable: semantic ids never depend on Excalidraw object ids.

## Known limitations (Milestone 3)

- Review-mode locking is enforced by the workspace layer, not a sandbox inside
  Excalidraw. It protects wireframe objects; annotation objects stay editable.
- The artifact HTTP bridge is a development tool bound to loopback; a packaged
  GUI must expose the same operations through the plugin surface.
- Moved annotation geometry is not persisted back yet, and canvas selection does
  not focus the matching annotation card.
- Approval is a tool call, not a workspace button.
- There is no implementation-step tool or plan handoff yet.
