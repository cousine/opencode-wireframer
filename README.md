# opencode-wireframer

Visual wireframing for coding agents. Agents generate editable wireframes, you
annotate them on a canvas, and the annotations flow back into the
implementation plan.

**Status: Milestone 2 — semantic wireframes, review annotations and the plugin
shell.**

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
- `ArtifactStore` persistence: `.opencode/wireframes/<id>/` with immutable
  revisions, atomic writes, payload validation, per-revision annotations and
  approvals invalidated by the next revision.
- OpenCode V2 plugin (`wireframe_status`, `wireframe_review`) that reads
  artifacts and returns the revision prompt.
- Vite review workspace rendering the reference fixture (desktop + mobile) with
  a live mapping panel, annotation panel, prompt preview and review-mode
  locking.
- Unit, component, plugin and Playwright coverage over the whole path.

See [docs/m2-annotations.md](docs/m2-annotations.md) for the current
verification record, [docs/m1-wireframe.md](docs/m1-wireframe.md) for the
semantic renderer and [docs/m0-poc.md](docs/m0-poc.md) for the board-engine
decision.

## Try it

```sh
bun install
bun run demo:seed    # writes .opencode/wireframes/settings-api-keys (gitignored)
bun run dev          # http://127.0.0.1:4317
```

In the workspace:

- The fixture renders both screens with two seeded annotations on the board.
- The right panel lists them; **Resolve** removes the note from the revision
  prompt preview and greys it out on the canvas.
- **Revision prompt** shows exactly what the agent receives.
- **Lock wireframe** protects the wireframe while leaving notes editable.
- **Save snapshot** / **Restore snapshot** exercise the board pipeline.

In OpenCode, this repository's `opencode.json` already loads
`./packages/plugin`. If the tools are not visible yet, run `/reload`, then ask:

- `Call wireframe_status`
- `Call wireframe_review for settings-api-keys`

`bun run demo:seed` is idempotent: it replaces the demo artifact and its two
annotations. Artifacts live under `.opencode/wireframes/`.

## Repository layout

```
packages/
  shared/             Semantic document schema, manifest, mapping, fixture
  wireframe-engine/   Layout solver from semantic trees to absolute rectangles
  board-adapter/      Excalidraw renderer, annotation overlay, snapshots
  annotation-engine/  Annotation model, lifecycle, revision prompt
  core/               Artifact store: revisions, annotations, approvals
  plugin/             OpenCode V2 plugin and its tools
  web-app/            Vite + React review workspace (Excalidraw canvas, shadcn UI)
docs/                 Verification records
tests/browser/        Playwright browser tests
```

## Commands

Bun is required. The installer adds it to `~/.bun/bin`.

```sh
bun install          # install workspace dependencies
bun run dev          # start the review workspace on http://127.0.0.1:4317
bun run test         # unit + component + plugin tests (Vitest)
bun run test:browser # Playwright browser tests (starts the dev server)
bun run typecheck:all
bun run build
bun run verify       # typecheck + unit tests + build
```

## Plugin

The plugin targets OpenCode V2 (`@opencode/plugin`). Load the workspace package
by adding it to `opencode.json(c)`:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["./packages/plugin"]
}
```

It registers the `wireframe` tool namespace:

- `wireframe_status` — artifacts, current revision, annotation counts, approval.
- `wireframe_review` — the revision prompt built from open annotations.

Boards are rendered in the browser workspace, not in the server: Excalidraw
needs a canvas, while the plugin only needs semantic documents and annotations.

## Board engine

Excalidraw (`@excalidraw/excalidraw`) is the board engine, chosen over Univer
Boards Pro (proprietary freemium license) and tldraw (source-available,
commercial license). Excalidraw is MIT licensed. The adapter boundary keeps the
engine replaceable: semantic ids never depend on Excalidraw object ids.

## Known limitations (Milestone 2)

- Review-mode locking is enforced by the workspace layer, not a sandbox inside
  Excalidraw. It protects wireframe objects; annotation objects stay editable.
- The browser workspace seeds demo annotations and saves board snapshots to
  `localStorage`; writing annotations and revisions back to `ArtifactStore`
  arrives with the revision flow in Milestone 3.
- Generate, revise and approve tools are not built yet, and the workspace is not
  connected to a live OpenCode session.
