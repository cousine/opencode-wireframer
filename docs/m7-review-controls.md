# Milestone 7 — Review controls: discard revisions and multi-select notes

Verification record for discarding revisions and annotating several elements at
once.

## Discarding revisions

Revisions are never hard-deleted: a discarded revision keeps its files for
audit, is excluded from approval and implementation, and is marked in the
manifest.

Rules enforced by `ArtifactStore.discardRevision`:

- unknown revision → error;
- already discarded → no-op;
- **approved revisions cannot be discarded**;
- the **only active revision cannot be discarded**;
- discarding the current revision falls back to its `basedOn` revision when
  that is still active, otherwise to the latest remaining active revision;
- `manifest.currentRevision` moves accordingly, which also invalidates any
  approval of the previous current (approvals are per revision and the current
  changed).

Because annotations and boards stay on disk, a discarded revision remains
readable in the history. The workspace shows a **discarded** badge, dims the
row, blocks approval, and offers no discard action for it.

### Surfaces

| Surface | Behaviour |
|---|---|
| Store | `discardRevision(artifactId, revisionId)` |
| API | `POST /api/wireframes/:id/revisions/:rev/discard` |
| Plugin | `wireframe_discard` with a readable reason for each refusal |
| Workspace | Two-step **Discard revision** button with confirmation and hints |

The plugin tool returns structured reasons (`approved`,
`only-active-revision`, `unknown-revision`) and the new `currentRevision` on
success. Approval also rejects discarded revisions as a second line of defence.

## Multi-select annotations

A review note can target several semantic elements in one annotation:

- `AnnotationTarget` gains `wireframeElementIds?: string[]`; the single
  `wireframeElementId` remains for older documents.
- `targetElementIds()` merges both fields and deduplicates.
- Schema rules: 1–50 ids, unique, safe id pattern.
- The revision prompt lists every target with its primitive, e.g.
  `on elements \`create-key\` (button), \`search-keys\` (input)`.
- Annotation cards show up to three ids, then a count.

Workspace selection:

- `selectedSemanticRefs()` resolves the whole Excalidraw selection, deduplicating
  semantic elements that map to several board objects (a button shape and its
  label become one target).
- `selectionBounds()` places the single marker at the top-left of the union of
  the selected elements.
- Selections spanning screens create one annotation per screen with the same
  body, each targeting that screen's elements.
- The composer reads “N elements” and the selected-target panel lists the ids.

A multi-target note still has one marker, one body and one open/resolved state,
so geometry sync and autosave behave exactly like a single-target pin.

## Verification results

| Check | Result |
|---|---|
| `bun run typecheck:all` | pass |
| `bun run test` | 143 tests across 22 files |
| `bun run build` | pass (plugin bundle + skill assets + web build) |
| `bun run test:browser` | 2 Playwright tests pass |
| Live plugin | 9 tools, including `wireframe_discard` |
| Discard tests | current fallback, non-current discard, approved refusal, only-active refusal, already-discarded no-op |
| Multi-select tests | selection dedupe, union bounds, multi-target prompt formatting, duplicate-id rejection, card and panel display |

## Deliberate limitations

- Discarded revisions cannot be restored from the workspace; restore would need
  an explicit API and audit rules.
- Discard is soft: there is no hard delete or compaction yet.
- Multi-select has no canvas-level browser test; selection and bounds helpers
  are unit tested, and the panel/engine paths are covered separately.
- One marker represents the whole multi-select group; there is no per-element
  marker.

## Next milestone

Publishing and hardening remain: package web assets inside the plugin, auth for
non-loopback use, CI, registry publish and implementation-state tracking.
