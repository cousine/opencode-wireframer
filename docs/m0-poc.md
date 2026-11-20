# Milestone 0 — Excalidraw proof of concept

> Superseded by [Milestone 1](m1-wireframe.md), which replaced the PoC scene with
> the semantic renderer. This record is kept for the engine decision and the API
> findings that still shape the adapter.

Verification record for the board engine decision and the first working slice.

## Goal

Prove that the chosen board engine can:

1. Create a board programmatically.
2. Add text, shapes, frames and grouped objects.
3. Serialize the board.
4. Restore it without losing structure or semantic metadata.
5. Support the interaction model the review workspace depends on.

Nothing in this milestone depends on the semantic wireframe model, OpenCode, or
annotations; those are Milestones 1–3.

## Environment

| Item | Value |
|---|---|
| OS | macOS (arm64) |
| Bun | 1.4.5 |
| Node.js | 26.4.0 |
| Vite | 7.3.8 |
| React / React DOM | 19.2 |
| `@excalidraw/excalidraw` | 0.18.1 |
| Vitest | 3.2.7 |
| Playwright | 1.65.1 (Chromium 1255) |

## Engine verification

Registry and package inspection before implementation:

| Candidate | License | Outcome |
|---|---|---|
| `@excalidraw/excalidraw` 0.18.1 | MIT | **Selected.** Actively maintained, React 17–19 peers, full programmatic scene API. |
| `@univerjs-pro/boards` 1.5.2 | "Univer Office SDK Licensing" | Rejected. Proprietary freemium; watermarks without a signed license. |
| tldraw | Source-available / commercial | Rejected. Watermark in 3.x, license key required since 4.0. |
| Drawnix / Plait | MIT | Rejected. Product, not an embeddable SDK; Angular-bound framework. |
| Blocksuite | MIT | Rejected. Stale npm releases. |

The chosen dependency is MIT licensed and needs no license key or network
activation. All transitive runtime dependencies are permissively licensed.

## API surface verified against the installed package

Confirmed by reading `node_modules/.../@excalidraw/excalidraw/dist/types` and by
exercising the functions in tests:

- `convertToExcalidrawElements(elementsSkeleton, opts?)` — creates fully
  initialized elements from skeletons; supports `frame` with `children`,
  container labels, grouped shapes and arrows.
- `serializeAsJSON(elements, appState, files, "local" | "database")` — produces
  the persisted scene JSON.
- `restore(data, localAppState, localElements)` — restores elements through the
  repair pipeline.
- `restoreElements` / `restoreAppState` — finer-grained restoration.
- Element fields used by the design: `customData`, `locked`, `groupIds`,
  `frameId`, `containerId`, `boundElements`.
- `CaptureUpdateAction.IMMEDIATELY` for programmatic scene updates.

## Findings that shape the architecture

1. **Frames do not store children.** `ExcalidrawFrameElement` has only `name`;
   membership is expressed by each child's `frameId`. The skeleton's `children`
   array is a creation-time convenience only. The adapter must therefore derive
   frame membership from `frameId` when reading a board.
2. **Labels are separate objects.** A labelled rectangle becomes two elements:
   the rectangle and a bound text element with `containerId`. The bound text
   does **not** inherit `customData`, so semantic references must be propagated
   to label objects. `propagateLabelSemanticRefs()` implements this and is
   covered by tests.
3. **`customData` survives the full round-trip.** Element IDs, types,
   `customData`, `groupIds`, `frameId` and `locked` are preserved by
   `serializeAsJSON` → `restore`.
4. **Locking is honored by the editor but is not a sandbox.** `locked: true`
   prevents moving/resizing in Excalidraw. This matches the planned MVP claim:
   review-mode protection is application-layer, not universal write protection.
5. **Node/jsdom needs shims.** Excalidraw probes `HTMLCanvasElement.getContext`
   and `FontFace` at module load. Tests provide minimal stubs plus a
   `measureText` implementation. This only affects unit tests, not the browser.

## Proof-of-concept scene

The PoC scene (`poc-scene.ts`, removed in Milestone 1) created:

- one named frame (`PoC screen`),
- a text header,
- a labelled button,
- a labelled table placeholder,
- two grouped action buttons (`poc-group-actions`),
- an arrow annotation.

Every object carries `customData.wireframer = { wireframeElementId, screenId,
revisionId, role, primitive }`. The semantic index shows `poc-button` mapping to
two Excalidraw objects (rectangle + text), which is exactly the multi-object
mapping the semantic model needs.

## Verification results

| Check | Result |
|---|---|
| `bun run typecheck:all` | pass |
| `bun run test` | 19 tests pass (6 adapter, 13 component) |
| `bun run build` | pass (Vite production build) |
| `bun run test:browser` | 1 Playwright test passes |
| Browser flow | mount → load sample → mapping table → serialize → lock → restore |
| Snapshot round-trip | IDs, customData, groups, frame membership, locked flag preserved |

## Deliberate limitations

- No semantic wireframe schema yet (Milestone 1).
- Snapshots live in `localStorage` in the PoC; the `.opencode/wireframes/...`
  layout with atomic writes arrives with `core` in Milestone 1.
- No sidecar ID-mapping file yet; the mapping is derived from `customData`.
- No annotations, revisions, approval workflow or OpenCode tools yet.

## Next milestone

Milestone 1 — semantic wireframe: Zod schema, wireframe engine layout solver,
board-adapter rendering of real primitives, and the two-document persistence
layout.
