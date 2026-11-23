# opencode-wireframer

Visual wireframing for coding agents. Agents generate editable wireframes, you
annotate them on a canvas, and the annotations flow back into the
implementation plan.

**Status: Milestone 8 — live revision updates and UI polish.**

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
- Existing-UI baselines: `wireframe_capture` records the current screen, and a
  proposal is diffed against it (change set included in the implementation
  brief). Baselines cannot be approved.
- Discard revisions without deleting them: files stay for audit, approval is
  blocked, and the current pointer falls back when needed. Approved or
  only-active revisions cannot be discarded.
- Multi-select annotations: select several elements and write one note; the
  prompt lists every target and the marker sits at the group's union.
- Linked annotations: click a marker to scroll and flash its sidebar card;
  click a card to scroll to the annotation, select it and bring it to front.
- Annotation visibility toggle in the top bar hides markers on the canvas while
  keeping the notes in the sidebar.
- Canvas annotate mode: click an element or drag an area, then write the note in
  an inline composer on the board (not a native Excalidraw tool).
- Annotation threads: reviewers and agents can reply to notes created by either
  side; a reviewer reply or approved suggestion counts as review input and
  enables Submit review once the agent is idle. Agent tool writes auto-reload in
  an open workspace. Reviewers cannot edit the body of an agent note, but can
  reply, dismiss or approve suggestions.
- Agent suggestions: the agent can propose options/edits; the reviewer approves
  a suggestion and it is included in the implementation brief.
- Event toasts: only events that need attention raise a toast — errors, approvals,
  review/build outcomes, new revisions and agent connection changes. Success
  toasts are green, errors red and notices blue, with short copy, an 8-second
  progress bar and pause-on-blur. Routine status stays in a hidden live region.
- The selected artifact and URL are remembered across reloads.
- Live updates: the workspace polls a lightweight state endpoint and reloads
  automatically when the agent captures, revises or discards a revision.
- Icon-led UI: section headings, revision badges, actions and the live
  indicator use lucide icons consistently, with a `#1B1F3B` primary and
  `#FFBD00` secondary, plus light green success, light blue agent/info and
  light red danger accents. Active rail buttons use the primary colour, and
  every button hovers to a lighter or darker shade of its base colour.
- Resizable sidebar: a slim light-grey left drag handle, two steps darker than
  the sidebar, resizes and remembers the width; the content column stays
  fixed-width so a vertical scrollbar cannot push the rail off-screen. The rail
  reserves right padding for count badges.
- Vertical sidebar groups: a right-aligned icon rail ordered Agent, Artifact &
  revisions, then Review switches between a flattened Artifact & revisions
  group (fixed artifact section, full-height revision history, latest/current-ui
  badges, horizontal approval and Build), an Agent group (status, agent/model
  selectors and horizontal Interrupt / Submit review actions) and a Review group
  with Review and Elements tabs. Rail tabs reveal their names in tooltips, the
  Agent tab shows a progress circle while working, and the Review tab shows a
  badge for annotations not yet submitted. The light sidebar and darker rail
  separate from the canvas, and the status footer is replaced by toasts.
  The Elements list keeps its expansion and scroll state, and its selected row
  stays highlighted while other rows are hovered.
- Searchable dropdowns for artifacts, agents and models, plus hover/focus
  tooltips on the top-bar actions.
- Mapping tree: semantic ids nest under their screen/containers with +/- nodes;
  hover a row to outline its board objects, select a target to highlight its
  row, and click anywhere on the row to select and centre them.
- Pin or area notes: annotate selected elements with a numbered pin or a dashed
  area around the whole selection.
- Agent card: switch agent and model, see ready or working state, reconnect a
  closed session, interrupt the run, and submit the review from the Agent group
  or from the pinned action above the Review list. Build sits in the artifact
  card and is enabled only for the approved current revision while the agent is
  idle and the revision is not already `current-ui`. Approval toggles to
  **Disapprove revision** until the revision is built.
- Revision prompt and semantic diff open from proper buttons in accessible
  modal dialogs with Copy and Close actions. Clicking a canvas annotation
  switches to Review and scrolls its card into view. Canvas highlights are
  clipped to the board, so they never change page height or add a scrollbar.
- Agent feedback: `wireframe_feedback` adds/list/resolves blue agent notes on
  the board; they inform the reviewer without counting as review notes or
  blocking approval.
- Build status: a revision is marked `current-ui` only after the agent calls
  `wireframe_complete`, so the newest proposal and the implemented UI are
  tracked separately.
- Submit review: send the open notes to the session that created the revision
  (falling back to the last tool session), or save them for `wireframe_review`
  when no live session is known. The action waits while the agent is working.
- Self-wireframe: `plugin-workspace` models the review UI itself, so the plugin
  can be reviewed and annotated in its own workspace; `self:revise` proposes
  edits to it through the real revise path.
- Mapping tree: expand/collapse individual nodes or all of them.
- An auto-invoked `wireframe-review` skill and a `/wireframe` command make
  "wireframe it before implementing" the default for visual work.
- The workspace opens in the browser when `wireframe_workspace` runs (local
  only; disable with `openWorkspace: false` or `WIREFRAMER_OPEN_WORKSPACE=0`).
  It reuses an already-connected tab instead of opening a new one each time.
- OpenCode V2 plugin tools: `wireframe_workspace`, `wireframe_status`,
  `wireframe_review`, `wireframe_capture`, `wireframe_generate`,
  `wireframe_revise`, `wireframe_approve`, `wireframe_discard`,
  `wireframe_implement`, `wireframe_complete`, `wireframe_feedback`.
- Unit, component, plugin and two-host Playwright coverage.

See [docs/m8-live-updates.md](docs/m8-live-updates.md) for the current record,
and `docs/m0-poc.md` … `docs/m7-review-controls.md` for earlier milestones.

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
bun run self:revise    # apply the plugin self-wireframe fixture as a new revision
bun run test          # unit + component + plugin tests (Vitest)
bun run test:browser  # Playwright (starts both hosts, seeds artifacts)
bun run typecheck:all
bun run verify        # typecheck + unit tests + build
```

## Install

This repository already loads the plugin through its own `opencode.json`:

```jsonc
{ "plugins": ["./packages/plugin"] }
```

For another project, reference the built package by absolute path:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["/Users/cousine/projects/opencode-wireframer/packages/plugin"]
}
```

For all projects, add the same entry to
`~/.config/opencode/opencode.json`. Artifacts live in each project's
`.opencode/wireframes/`.

Options use the object form:

```jsonc
"plugins": [
  {
    "package": "/Users/cousine/projects/opencode-wireframer/packages/plugin",
    "options": { "workspacePort": 4319, "openWorkspace": false }
  }
]
```

The workspace server tries the configured port and then the next nine, so
several OpenCode locations can run at once. Each location gets its own URL;
`wireframe_workspace` returns the right one. `openWorkspace` defaults to true;
`WIREFRAMER_OPEN_WORKSPACE=0` disables it.

The plugin is not published to npm yet, so `"plugins": ["opencode-wireframer"]`
does not work.

## Try the full loop

```sh
bun run demo:seed
bun run build
bun run dev
```

`demo:seed` creates two artifacts: `settings-api-keys` (the reference fixture)
and `plugin-workspace` — a wireframe of the plugin's own review UI for
dogfooding. Open `?artifact=plugin-workspace` to annotate the plugin itself.

Open <http://127.0.0.1:4317/?artifact=settings-api-keys>. The workspace renders
the pending board and attaches it.

Then:

1. Select an element, add a note, edit or delete notes, resolve them. Positions
   and edits are saved automatically.
2. In the **Artifact** card, enter an optional reviewer name and click
   **Approve revision**. Use the **Revisions** tab to switch revisions and
   inspect the semantic diff; once approved, **Build approved revision**
   switches to the build agent and starts implementation.
4. In OpenCode, run `/reload` once after cloning, then ask for a visual change.
   The `wireframe-review` skill should capture the current UI, propose the
   change and open the board. You can also use `/wireframe <request>`.
5. Inspect the board, resolve or add notes, then review the diff against the
   captured baseline and approve. Discard a bad revision (with confirmation)
   without deleting its history. When the agent publishes a new revision, the
   board updates automatically.
6. Call `wireframe_implement` for the change set, or `wireframe_review` to read
   notes for another pass. After implementing and verifying, call
   `wireframe_complete` so the revision is marked `current-ui`.

The plugin-hosted workspace derives a stable port per project location (4319
plus a location hash, with the next nine ports as fallback). Use
`bun run workspace:serve` to run it without OpenCode; always prefer the URL
returned by `wireframe_workspace`.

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

The hosted workspace server is replaced on plugin setup; after changing its API
routes, restart the service once (`opencode service restart`) so the listening
server picks them up.

By default each location gets a stable port derived from its directory
(`4319–4418`), so a restart does not swap another project's board into an old
tab. Override with the `workspacePort` plugin option or
`WIREFRAMER_WORKSPACE_PORT`, and always use the URL returned by
`wireframe_workspace`.

If the tools are missing or the log reports a stale named export, restart once
with `opencode service restart`. A fresh-process sanity check:

```sh
bun -e 'import("./packages/plugin/dist/index.js").then(m => console.log(m.default.id))'
```

## Existing UI

For a change to a screen that already exists:

1. The agent calls `wireframe_capture` with a semantic document of the current
   screen (authored from the code). The workspace badges it **current UI**.
2. The proposed document goes through `wireframe_revise`, so the diff panel says
   **Changes vs current UI** and `wireframe_implement` lists the changed ids.
3. Baselines are for comparison only and cannot be approved; approve the
   proposal revision.

## Board engine

Excalidraw (`@excalidraw/excalidraw`) is the board engine, chosen over Univer
Boards Pro (proprietary freemium license) and tldraw (source-available,
commercial license). Excalidraw is MIT licensed. The adapter boundary keeps the
engine replaceable: semantic ids never depend on Excalidraw object ids.

## Known limitations (Milestone 8)

- Review-mode locking is enforced by the workspace layer, not a sandbox inside
  Excalidraw. It protects wireframe objects; annotation objects stay editable.
- The workspace server is loopback-only and unauthenticated; never expose it on
  a network interface.
- Baseline captures are authored by the agent from code, not parsed; complex
  screens may need reviewer correction.
- The primitive set is fixed at 15; unmodelled UI uses labelled containers.
- A published package must ship the built workspace assets under `./workspace`;
  the monorepo build resolves `packages/web-app/dist`.
- Autosave is last-write-wins for the board, suitable for one reviewer.
- `wireframe_implement` returns a brief but does not track implementation state.
- The workspace is shared by sessions in the same project; boards and artifacts
  are project-scoped. Review delivery and the agent card use the revision's
  creator session, with a last-tool-session fallback and no manual picker.
- Discarded revisions are kept for audit and cannot be restored or compacted
  from the workspace.
- Multi-select notes have one marker at the group's top-left; there is no
  per-element marker.
- Auto-reload polls every three seconds. While you are viewing a historical
  revision it only refreshes the list and notifies you, instead of switching
  the board; there is no push channel or multi-user merge.
- The plugin is only installable from a local build; npm publishing, packaged
  workspace assets and CI remain open.
