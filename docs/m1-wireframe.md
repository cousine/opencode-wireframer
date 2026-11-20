# Milestone 1 — Semantic wireframes on the board

Verification record for the semantic schema, layout engine, real board renderer
and revision persistence.

## Goal

Turn the Milestone 0 board demo into the real data path:

```
semantic document → layout engine → Excalidraw board → snapshot + mapping
```

The semantic document is authoritative for structure. The board snapshot is
authoritative for visual edits. Neither may borrow identity from the other's
runtime ids.

## What shipped

| Package | Responsibility |
|---|---|
| `@wireframer/shared` | Zod schema for the semantic document, manifest and object mapping; reference fixture |
| `@wireframer/wireframe-engine` | Deterministic layout solver: columns, rows, nested surfaces, responsive rules |
| `@wireframer/board-adapter` | Renders laid-out elements as Excalidraw skeletons, emits the semantic mapping |
| `@wireframer/core` | `ArtifactStore`: atomic, immutable revision persistence with approvals |
| `@wireframer/web-app` | Review workspace rendering the reference fixture, with live semantic mapping |

## Semantic document

`schemaVersion: 1` documents contain screens with a viewport and a recursive
layout tree of 15 primitives:

`frame`, `container`, `card`, `header`, `text`, `button`, `input`, `select`,
`checkbox`, `table`, `navigation`, `image`, `avatar`, `divider`, `icon`.

Layout containers are `column` and `row` nodes with `gap`, `padding` and
`align`. Elements may declare `width`, `height`, `padding`, `gap`, `align`,
`background`, `border`, `typography` and `responsive` behaviour:

- `hideBelow` — element disappears below a viewport width;
- `fullWidthBelow` — element fills the available width below a viewport width.

Stable ids are validated for shape (`[A-Za-z0-9][A-Za-z0-9._-]*`) and unique
across every screen, nested layout node and element. The pattern also prevents
ids such as `../escape` from reaching the artifact store.

## Layout engine

`layoutScreen(screen)` produces absolute rectangles for every semantic element;
`layoutDocument(document)` arranges screens side by side on one canvas.

Rules, covered by tests:

- Padding and gaps apply per container; a layout node with `padding` shifts its
  children but keeps the parent's own bounds.
- Rows distribute fixed widths first, then share the remaining width across
  flexible children.
- Intrinsic widths exist for buttons, inputs, selects, checkboxes, avatars and
  icons; everything else stretches to the available width.
- Text height is estimated from character count and font size so revisions are
  deterministic without a font rasterizer.
- Tables reserve a header row plus `rows` data rows.
- Cards and containers measure their children before placing them.
- `hideBelow` removes an element from measurement and layout entirely, so it
  cannot leave gaps.
- Every laid-out element keeps its parent semantic id, which the renderer uses
  to keep nested structure comprehensible.

## Board rendering

`renderWireframeDocument()` converts laid-out elements into Excalidraw objects
and returns `{ elements, mapping }`.

Object ids are namespaced (`wf-<kind>-<semanticId>`) and deterministic. The
dependency only ever points from board objects to semantic ids, never the other
way: the semantic document does not reference Excalidraw ids.

Primitive rendering:

| Primitive | Board objects |
|---|---|
| `header`, `text` | text |
| `button`, `input`, `select` | rectangle + bound label text |
| `checkbox` | small rectangle + label text |
| `table` | grid rectangle, header fill, column labels, column/row separator lines, all in one group |
| `card`, `container` | surface rectangle + optional title text |
| `navigation` | bar rectangle + one text per item, grouped |
| `image` | rectangle + two diagonal lines, grouped |
| `avatar` | ellipse + initials label |
| `divider` | line |
| `icon` | rounded rectangle + short label |

Post-processing steps keep the mapping trustworthy:

1. **Label identity.** Excalidraw creates container labels as separate text
   elements without `customData`. `propagateLabelSemanticRefs()` copies the
   container's semantic reference so both objects resolve to one semantic id.
2. **Deterministic label ids.** Excalidraw assigns a random id to bound text.
   `canonicalizeBoundLabels()` replaces it with `wf-label-<semanticId>`, rewrites
   the container's `boundElements`, and makes labels inherit `locked` and group
   membership. Otherwise two renders of the same revision would produce
   different snapshots.
3. **Frame membership.** Frames store no children, and bound labels are not
   inferred as frame members. Every label inherits its container's `frameId`.

### API finding: points are tuples

Excalidraw 0.18 expects line and arrow points as `[x, y]` tuples
(`LocalPoint`), not `{ x, y }` objects. Object-shaped points pass the type
signatures but fail at runtime inside
`LinearElementEditor.getElementAbsoluteCoords` with *"object is not iterable"*.
All generated lines and image diagonals therefore use tuples.

### API finding: `regenerateIds`

`convertToExcalidrawElements(skeletons)` regenerates ids by default. Determinism
requires the explicit option:

```ts
convertToExcalidrawElements(skeletons, { regenerateIds: false });
```

With regenerated ids, frame `children` are remapped internally, so either mode
keeps consistent frames — but only `regenerateIds: false` preserves the ids the
adapter derives from semantic ids.

## Persistence

`ArtifactStore` writes the two-document layout under a workspace root (normally
`<workspace>/.opencode/wireframes`):

```
<artifactId>/
  manifest.json
  revisions/
    rev-001/
      document.json   semantic source
      board.json      Excalidraw snapshot (visual source)
      mapping.json    semantic id ↔ object id mapping
    rev-002/ …
```

Guarantees enforced in code and tests:

- **Atomic writes.** Every file is written to a temporary sibling and renamed,
  so readers never observe partial JSON and no temporary files remain.
- **Immutable revisions.** A new revision always gets a new directory; existing
  revision files are never rewritten.
- **Manifest integrity.** The manifest is Zod-validated on read, and its
  artifact id must match the requested artifact.
- **Payload integrity.** Document, board snapshot and mapping must all belong to
  the artifact and revision they are stored under. A board generated for
  `rev-001` cannot be filed as `rev-002`.
- **Path safety.** Artifact ids must match a safe segment pattern and the
  resolved directory must stay inside the store root.
- **Approval invalidation.** Approvals name a revision id. Adding a revision
  moves `currentRevision`, so the previous approval no longer covers the current
  content. Re-approval is explicit.
- **Sequential mutations.** Adds and approvals for the same artifact are
  serialized through a per-artifact lock.

## Workspace

The Vite workspace now renders the reference fixture
(`createSettingsApiKeysDocument`) instead of the PoC scene:

- Desktop screen (1280×900) and mobile screen (390×844) side by side.
- Right panel shows artifact, revision, mode, screen viewports and a live
  semantic mapping table built from `customData` on the board.
- Selection resolves Excalidraw objects back to their semantic reference.
- Save/restore exercise the snapshot pipeline through `localStorage`; the
  `core` store is the Node-side persistence path and is not wired to the browser
  yet.
- Review-mode locking locks generated objects so annotations can be drawn
  without moving the wireframe.

Component tests cover the toolbar, document summary, mapping table, review panel
and status line.

## Verification results

| Check | Result |
|---|---|
| `bun run typecheck:all` | pass |
| `bun run test` | 51 tests across 11 files |
| `bun run build` | pass (Vite production build) |
| `bun run test:browser` | 1 Playwright test passes |
| Browser flow | mount → fixture rendered → mapping table → save snapshot → lock → restore |

Visual check: the desktop fixture renders header, subtitle, action row, grouped
table grid with column labels, and the nested usage card; the mobile fixture
renders full-width button and search field plus the reduced table. Screenshots
were inspection-only and are not committed.

## Deliberate limitations

- The workspace still persists snapshots to `localStorage`; the plugin binds the
  browser workspace to `ArtifactStore` in a later milestone.
- Visual edits do not yet produce a revision diff or a new semantic document.
- Annotations, review prompts, approval UI and OpenCode tools are not built yet.
- Review-mode protection remains application-layer: `locked` stops accidental
  moves in Excalidraw, it is not a write-protection sandbox.

## Next milestone

Milestone 2 — OpenCode plugin shell and annotation engine: plugin manifest and
tools, annotation objects on the board, comment capture, and annotation →
prompt plumbing for the revise step.
