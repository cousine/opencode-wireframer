# opencode-wireframer

Visual wireframing for coding agents. Agents generate editable wireframes, you
annotate them on a canvas, and the annotations flow back into the
implementation plan.

**Status: Milestone 1 — semantic wireframes rendered on the board.**

## What works today

- Clean Bun monorepo with the planned package boundaries.
- Zod schema for a semantic wireframe document: 15 primitives, recursive
  column/row layout, responsive rules, design tokens and duplicate-id rejection.
- Deterministic layout engine producing absolute geometry for every screen.
- Excalidraw renderer for the whole primitive set, with a semantic id mapping
  for every board object (`customData`), deterministic object ids, grouped
  tables and frame membership for bound labels.
- Board snapshot serialization and restoration through Excalidraw's own
  pipeline.
- `ArtifactStore` persistence: `.opencode/wireframes/<id>/` with immutable
  revisions, atomic writes, payload validation and approvals that are
  invalidated by the next revision.
- Vite review workspace rendering the reference fixture (desktop + mobile) with
  a live semantic mapping panel and review-mode locking.
- Unit, component and Playwright coverage over the whole path.

See [docs/m1-wireframe.md](docs/m1-wireframe.md) for the verification record and
API findings, and [docs/m0-poc.md](docs/m0-poc.md) for the board-engine decision.

## Repository layout

```
packages/
  shared/            Semantic document schema, manifest, mapping, fixture
  wireframe-engine/  Layout solver from semantic trees to absolute rectangles
  board-adapter/     Excalidraw renderer, semantic refs, snapshot pipeline
  core/              Artifact store: revisions, manifests, approvals
  web-app/           Vite + React review workspace (Excalidraw canvas, shadcn UI)
docs/                Verification records
tests/browser/       Playwright browser tests
```

Planned for later milestones: `plugin` and `annotation-engine`.

## Commands

Bun is required. The installer adds it to `~/.bun/bin`.

```sh
bun install          # install workspace dependencies
bun run dev          # start the review workspace on http://127.0.0.1:4317
bun run test         # unit + component tests (Vitest)
bun run test:browser # Playwright browser tests (starts the dev server)
bun run typecheck:all
bun run build
bun run verify       # typecheck + unit tests + build
```

## Board engine

Excalidraw (`@excalidraw/excalidraw`) is the board engine, chosen over Univer
Boards Pro (proprietary freemium license) and tldraw (source-available,
commercial license). Excalidraw is MIT licensed. The adapter boundary keeps the
engine replaceable: semantic ids never depend on Excalidraw object ids.

## Known limitations (Milestone 1)

- Review-mode locking is enforced by the workspace layer, not a sandbox inside
  Excalidraw.
- The browser workspace still saves snapshots to `localStorage`; the plugin
  connects it to `ArtifactStore` in a later milestone.
- The workspace is not connected to OpenCode yet; tools, annotations and the
  approval workflow arrive in Milestones 2–4.
