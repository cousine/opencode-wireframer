# opencode-wireframer

Visual wireframing for coding agents. Agents generate editable wireframes, you
annotate them on a canvas, and the annotations flow back into the
implementation plan.

**Status: Milestone 0 — Excalidraw proof of concept.**

## What works today

- Clean Bun monorepo with the planned package boundaries.
- Excalidraw-based board with programmatically created text, shapes, frames and
  grouped objects.
- Stable semantic IDs attached to every board object via `customData`, with a
  resolver that maps semantic IDs to the Excalidraw objects that implement them.
- Board snapshot serialization and restoration through Excalidraw's own
  pipeline.
- Review-mode locking of wireframe objects (app-layer, see limitations).
- Vite review workspace with shadcn/ui foundations and component-level tests.
- Browser test covering mount → generate → serialize → lock → restore.

See [docs/m0-poc.md](docs/m0-poc.md) for the verification record, API
findings and licensing notes.

## Repository layout

```
packages/
  board-adapter/   Excalidraw integration: scene creation, serialization,
                   restoration, semantic ID mapping (renderer boundary)
  web-app/         Vite + React review workspace (Excalidraw canvas, shadcn UI)
docs/              Verification records and assets
tests/browser/     Playwright browser tests
```

Planned for later milestones: `plugin`, `core`, `wireframe-engine`,
`annotation-engine`, `shared` (see the plan in the repository history).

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
engine replaceable.

## Known limitations (Milestone 0)

- Review-mode locking is enforced by the workspace layer, not a sandbox inside
  Excalidraw.
- Semantic metadata lives in `customData`; a sidecar mapping file will be added
  with persistence in Milestone 1.
- The workspace is not connected to OpenCode yet; tools, annotations and the
  approval workflow arrive in Milestones 2–4.
