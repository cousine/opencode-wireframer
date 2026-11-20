# Milestone 4 — Safe editing, revision history and implementation handoff

Verification record for cross-process safety, autosave, annotation editing,
revision/approval UI and the implementation brief.

## Goal

Make the loop dependable over a whole review cycle:

```
generate → annotate (edit, move, delete) → revise → compare → approve → implement
```

and make concurrent writers safe, because the plugin and the workspace bridge
are separate processes sharing one artifact store.

## Cross-process locking

Revision allocation is read-modify-write on `manifest.json`: two processes
could both read `rev-002` and both allocate it. `ArtifactStore` now combines:

- an in-process promise queue per artifact, and
- a filesystem lock directory at `.opencode/wireframes/.locks/<artifactId>.lock`.

`mkdir` is atomic, so the first writer wins. The lock is released in a
`finally`, abandoned locks are reclaimed after 30 s (configurable
`lockStaleMs`), and waiting gives up after 10 s (`lockTimeoutMs`) with a clear
error.

Test: two `ArtifactStore` instances add a revision concurrently; the manifest
ends with `rev-001, rev-002, rev-003` and `currentRevision` `rev-003`. Stale and
fresh lock behaviour are covered as well.

## Autosave and annotation geometry

Scene changes are debounced for 800 ms, then:

1. annotation markers/areas are read back from the board
   (`extractAnnotationsWithGeometry`);
2. moved geometry is merged into the annotation document
   (`updateAnnotationRects`, a no-op when nothing moved);
3. the annotations are persisted;
4. the board snapshot is written through `attachBoard`.

Autosave only runs for the **current, attached** revision, so viewing history or
a pending revision never mutates it. Errors surface in the status line.

Geometry is read from the badge for pins and from the area rectangle for areas,
so dragging either one keeps its position after reload.

## Annotation editing

- **Edit** opens an inline textarea; saving validates a non-empty body.
- **Delete** removes the annotation, its board objects and its sidecar entry.
- Resolve/reopen, add, edit and delete all go through one path that updates the
  document, the board and the store together.

## Revision history and approval

The sidebar now lists every revision with:

- `current`, `approved` and `pending` badges;
- open/resolved annotation counts;
- the revision it was based on.

Selecting a revision loads its document and board (attached ones render as a
snapshot; pending ones are rendered client-side and are not attached). A diff
panel shows the semantic changes relative to `basedOn` (or the previous
revision), using the shared diff engine.

`Approve current revision` is enabled only when the viewed revision is:

- the current revision,
- attached (rendered),
- not already approved.

Otherwise the panel explains why. Approval is recorded through
`POST /revisions/:rev/approve`, which refuses stale revisions. The plugin's
approval tool remains available for agent-driven flows.

## Implementation handoff

`wireframe_implement` returns the brief that closes the loop:

1. the revision must be the current one;
2. its board must be attached;
3. it must be approved;
4. it must have **zero open annotations** (resolve or delete them, or revise).

The brief names the approval time, every screen with viewport, the absolute
paths of `document.json` and `board.json`, and the annotation state. Open notes
are listed with their ids so the agent knows what blocks implementation.

## Bridge additions

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/wireframes/:id/revisions` | History with status, counts, approval |
| `GET` | `/api/wireframes/:id/revisions/:rev` | Load a specific revision |
| `GET` | `/api/wireframes/:id/revisions/:rev/diff?from=` | Semantic diff |
| `POST` | `/api/wireframes/:id/revisions/:rev/approve` | Approve the current revision |

## Verification results

| Check | Result |
|---|---|
| `bun run typecheck:all` | pass |
| `bun run test` | 117 tests across 20 files |
| `bun run build` | pass |
| `bun run test:browser` | 1 Playwright test passes |
| Browser flow | pending revision → attach → resolve (persisted) → save → lock (autosaved) → approve (persisted) → history/diff |
| Concurrency | two store instances allocate distinct revisions under one lock |

Screenshots were inspection-only and are not committed.

## Deliberate limitations

- Approval from the workspace is anonymous; there is no reviewer identity input.
- Moving an annotation is covered by adapter/engine tests and autosave covers
  scene writes, but the drag gesture itself has no browser test.
- Autosave is last-write-wins for the board; that is acceptable for one
  reviewer, not for concurrent editors.
- `wireframe_implement` returns a brief but does not record that implementation
  started or completed.
- The artifact API is still a loopback development bridge; packaging and auth
  remain open.

## Next milestone

Milestone 5 — packaging and plan handoff: serve the workspace from the plugin
surface, add reviewer identity and implementation state, surface the implement
brief in the session, and publish the plugin package with install documentation.
