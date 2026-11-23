# Milestone 8 — Live revision updates and UI icon polish

Verification record for automatic workspace reloads and the icon pass.

## Auto-reload

When the agent generates, captures, revises or discards a revision while the
workspace is open, the board now updates without pressing **Reload revision**.

Implementation:

- New cheap endpoint: `GET /api/wireframes/:id/state` returns
  `{ currentRevision, revisionCount, boardStatus, approvedRevisionId, updatedAt }`
  from the manifest only — no board or annotation payloads.
- The workspace polls every 3 seconds while the page is visible
  (`document.visibilityState`), with a single in-flight guard.
- It reloads when `currentRevision` or `revisionCount` changes, then refreshes
  the history and diff panels. The status line reports
  “New revision rev-N loaded automatically.”
- Auto-follow only applies while the **current** revision is on screen. A
  reviewer inspecting an older revision is not pulled away every poll: the
  history refreshes, the new revision becomes selectable, and the status line
  says “New revision rev-N is available. Switch to it when you are ready.”
- With no artifact loaded (fixture fallback), polling checks for a new artifact
  and loads the first one, so a just-generated artifact appears without a
  manual reload.
- Same-revision changes (autosave, attachment, approval, annotations) do not
  trigger a reload, so local work is not clobbered.
- Poll failures are ignored and retried; **Reload revision** remains available.

Coverage:

- Service/HTTP test for the state payload before and after board attachment and
  approval.
- Playwright: after approval, the test writes a new revision directly through
  `ArtifactStore`; the open page switches to `rev-002` within the poll window
  without any user action.

## Icons and layout polish

- New `SectionHeading` component renders every panel heading with a lucide icon
  (artifact, revisions, selection, annotations, mapping, snapshot).
- Revision list badges carry icons: `Monitor` for current UI, `ShieldCheck`
  approved, `ArchiveX` discarded, `Clock` pending; a green `Radio` marks the
  live auto-reload state.
- Actions now have consistent icons: approve (shield/loader), discard
  (trash/alert/loader), resolve (check), reopen (rotate), edit (pencil), delete
  (trash), save (check), cancel (x), add note (plus), copy prompt (clipboard),
  revision prompt (file), diff (compare), reviewer (user).
- Icons are decorative (`aria-hidden`), so accessible names and existing tests
  continue to use the text labels.
- Component test for `SectionHeading`; existing interaction tests still pass.

## Sidebar structure and contrast

The right sidebar has three vertical, right-aligned icon groups in this order:
**Agent**, **Artifact & revisions**, then **Review**.

1. **Artifact & revisions** — a flattened panel with a fixed **Artifact**
   section at the top (selector, latest/current-ui state, edit/review toggle,
   reviewer name, horizontal Approve/Disapprove and Build) and a **Revisions**
   section below with auto-reload, history, discard and the semantic diff. The
   revision card fills the remaining height and scrolls internally.
2. **Agent** — the agent card with status, agent/model selectors, reconnect,
   and a horizontal Interrupt / Submit review row.
3. **Review** — Review and Elements tabs with the selected target, annotation
   composer, annotation list, pinned Submit review, mapping tree and persisted
   snapshot. Selecting a canvas target highlights its Elements row; clicking a
   canvas annotation switches here and scrolls its card into view.

Rail tabs show their names in custom tooltips, and the Agent tab shows a
progress circle while the agent is working. The Review tab uses a speech-bubble
icon and displays a count badge for annotations not yet submitted while that
group is inactive. The sidebar is a light `bg-gray-100` surface with a slim
`bg-gray-300` draggable left resize handle and white cards; the rail is a darker
`bg-gray-200` and spans the full sidebar height with right padding for badges.
The status footer is removed; routine status lives in a visually hidden live
region, while only important events raise coloured toasts. Revision prompt and
semantic diff open from proper buttons in modal dialogs. The Elements list keeps its
expanded/collapsed and scroll state, the selected row stays highlighted while
another row is hovered, and canvas highlights are clipped so they cannot add
page scroll.
- Icons annotate the active tab and section headings.

Tests were updated to switch both tab bars: ReviewPanel tests assert that
mapping and revision controls are absent until their tab is selected, and the
Playwright flows use the artifact card to approve and toggle review mode.

## Mapping to canvas

Semantic ids in the mapping tab are linked to the board:

- **Hover** a row to outline the corresponding Excalidraw objects with an amber
  overlay. Multi-object elements (a button plus its label, a table grid and its
  rows) are merged into one rectangle.
- Excalidraw's `sceneCoordsToViewportCoords` returns page-space coordinates,
  including the canvas offset from the page. The overlay lives inside the
  canvas wrapper, so the frame is translated by the wrapper's bounding rect
  (`toContainerFrame`); without that step every outline was shifted by the
  header height.
- The frame is recomputed on scene changes and on `onScrollChange`, so it stays
  aligned while scrolling or zooming.
- Mappings render as a **tree**: screens, then their frames/containers, then
  nested elements. Expand/collapse buttons (`+`/`−`) track local state and
  default to expanded. Structural row/column layout nodes are hoisted, so only
  semantic objects appear as nodes.
- Parents are derived from the semantic document (`buildSemanticParentLookup`),
  which also works for boards rendered before parent metadata existed; orphans
  stay at the root instead of disappearing.
- **Expand all / Collapse all** buttons act on every parent node and disable
  when the tree is already fully expanded or collapsed.
- **Click anywhere on the row** to select the objects on the canvas, scroll them
  into view and make them the composer target; the sidebar switches to
  **Review** so the note can be written immediately. Rows are focusable and
  respond to Enter/Space, and the whole row shows the pointer/hover treatment.
  Selection is not recorded in the undo stack and the status line confirms the
  target.
- Rows highlight on focus as well, so keyboard navigation previews the target.

The scene-to-viewport conversion uses Excalidraw's
`sceneCoordsToViewportCoords`; the union math and viewport mapping are unit
tested, and the hover/click flow is covered by Playwright.

## Note kinds: pin vs area

The annotation composer has a **Pin / Area** switch:

| Kind | Board rendering | Use |
|---|---|---|
| Pin | numbered marker at the selection's top-left, comment bubble below | point at a control or a group |
| Area | dashed rectangle around the whole selection, plus badge and comment | group several controls or mark a region of the layout |

- Both kinds target all selected elements (`wireframeElementIds`), so the
  revision prompt lists every target.
- Area rectangles are the union of the selected elements' bounds with 8 px of
  padding; there is no freehand rectangle drawing yet.
- The kind is stored on the annotation and shown as the card badge; resolving,
  editing, moving and autosave behave the same for both.
- Pressing **Add note** with no selection is disabled.

## Submitting a review to the agent

The Review tab has **Submit review to agent** (enabled when the viewed revision
has open notes and the agent is not working):

1. The workspace posts the submission with the reviewer name.
2. The manifest records a `reviewSubmissions` entry (revision, timestamp,
   reviewer, optional `deliveredAt`).
3. Revisions record the generating `createdBySession`. Delivery prefers that
   session, then falls back to the most recent session that used a wireframe
   tool, then to saved-only. A prompt with the formatted annotations and the
   instruction to use `wireframe_revise` is queued and the submission is marked
   delivered.
4. Without a live session (development bridge, no tool call in this process),
   the review is saved; the status explains that the agent can read it with
   `wireframe_review`. That tool includes “Review submitted by …” and marks the
   submission delivered.

Submissions are revision-scoped, so notes from a historical revision can still
be handed back; the prompt names the revision. Submissions do not bypass
approval: implementation still requires the current revision to be approved.

The workspace server is **per project location**, and sessions in the same
project share it and the artifact store by design. What is session-aware is
delivery: each revision remembers its creator session. `wireframe_workspace`
also accepts an `artifactId`; without one it opens the most recently updated
artifact, so a session does not land on another session's old board.

## Agent card

The agent card sits below the artifact panel and above the Review/Mapping tabs:

- **Selected agent** and model for the revision's creator session (falling back
  to the last session that used a wireframe tool), each with a select fed by
  `GET …/revisions/:rev/agent/catalog`. Choosing one calls
  `POST …/agent/switch` or `…/agent/model` and the selectors disable while the
  switch is in flight.
- **Status**: `Working` with a spinner when the session's `time.busy` is newer
  than `time.idle`, `Ready` otherwise, or `No live session`.
- **Interrupt** calls `ctx.session.interrupt` for that session; it is disabled
  unless the agent is working.
- **Submit review to agent** lives here, so session state and the handoff sit
  together. The hint still explains when there is nothing to submit.
- State polls every 2 seconds while the tab is visible via
  `GET …/revisions/:rev/agent`; interrupt uses
  `POST …/revisions/:rev/agent/interrupt`.

**Build approved revision** is in the artifact card, not the agent card. It is
enabled only when the viewed revision is current and approved, then calls
`POST …/agent/build`. The plugin verifies approval against the manifest, switches
the session to the `build` agent and queues an implementation prompt instructing
the agent to call `wireframe_implement`. An unapproved or historical revision
returns `delivered: false` and the status explains that the build could not
start.

## Stable workspace ports

The hosted server previously took the first free port from 4319, so after a
restart a different location could claim the old port and browser tabs would
show another session's board. The default base port is now derived from the
location directory (`4319 + hash % 100`), with the next nine ports as fallback.
An explicit `workspacePort` option or `WIREFRAMER_WORKSPACE_PORT` still wins.
Always use the URL returned by `wireframe_workspace`; it is location-correct.

The packaged Playwright suite uses an isolated port (4399) and never reuses a
live plugin server, so tests cannot accidentally assert against another
location.

## Self-wireframe

`bun run demo:seed` now also creates `plugin-workspace`: a wireframe of the
plugin's own review workspace, authored as `createPluginWorkspaceDocument()` in
`@wireframer/shared`.

- One 1440×1000 desktop screen mirroring the real layout: a merged top bar
  (identity + actions), board canvas, artifact card with the edit/review mode
  toggle, agent card, tab bar, selected target, annotation composer/list and
  revision prompt.
- `bun run self:revise` applies the fixture as a new revision through the real
  `wireframe_revise` handler, so proposals get validation, a no-op guard and a
  semantic diff just like agent revisions.
- Semantic ids mirror the components (`agent-card`, `annotation-composer`,
  `tab-review`, …), so annotations made on the self-wireframe map back to the
  plugin UI.
- Metadata marks it `kind: "self"`; it carries no seed annotations so the first
  review starts clean.
- `wireframe_workspace` defaults to the most recently updated artifact, so after
  seeding it opens the plugin's own wireframe; pass `artifactId:
  "plugin-workspace"` to be explicit.

The fixture is a maintained reference: when the workspace UI changes, update
the document so annotations keep pointing at real components.

Revision 2 (`rev-002`) was proposed from a real review of the self-wireframe:
the milestone and context labels are removed, the header and toolbar are
merged, the lock button is gone and the edit-mode chip becomes a toggle.
Toolbar hover tooltips are recorded in the screen notes because they are
behaviour, not structure; they are implemented with the UI change after
approval.

Revision 3 (`rev-003`) follows a second review:

- The artifact area gains **Artifact / Revisions** tabs; revision history,
  approval, discard and diff move under the Revisions tab.
- An **Approve revision** action lives in the artifact card.
- The agent card gains agent and model selectors.
- The lower tab bar is now **Review / Mapping**.

A follow-up note asked the artifact card to show whether the viewed revision is
current or historical. The card now carries a `current` badge beside the
revision; historical revisions render the same slot as `historical`. The mock
shows `rev-NNN` as a placeholder for the live id, so it does not go stale as
revisions advance.

Another note asked for an artifact selector. The card now starts with an
`Artifact` select listing the available boards; choosing one switches the
workspace (the real implementation will load the artifact and update the
`?artifact=` URL). The duplicate artifact-id line was removed because the
selector shows it.

The build action moved from the agent card into the artifact card, beside
Approve revision. It stays disabled unless the revision is approved, then
switches to the build agent and starts the build.

The semantic diff now includes each element's semantic parent in its
fingerprint, so moving an element between containers (for example Build from
the agent card to the artifact card) is reported as a change instead of being
invisible to the no-op guard.

## Approved revision implemented

`plugin-workspace` rev-008 was approved and applied to the real UI:

- One top bar merges identity and actions; Reload, Save and Restore carry hover
  tooltips (`title`) describing what they do.
- The lock button is gone; the artifact card's **Edit mode / Review mode** chip
  toggles the same lock behaviour and reports its pressed state.
- The artifact card has the artifact selector, `current`/`historical` badge,
  board state, reviewer field, Approve and Build.
- The artifact panel owns the `Artifact / Revisions` tabs; history, discard and
  diff live under Revisions, while approval and Build live in the artifact
  card.
- The agent card exposes agent and model selectors; the lower sidebar tabs are
  `Review / Mapping`.
- Tested routes: agent catalog, agent switch, model switch and build (including
  the approval refusal).

## Revision 9 implemented

The follow-up review was approved as `plugin-workspace` rev-009 and applied:

- **Searchable dropdowns** — `SelectField` is now a combobox: the trigger opens
  a popover with a filter input, options filter by label/value, and arrows,
  Enter, Escape and click-outside work. Artifact, agent and model all use it.
- **Real tooltips** — a small `Tooltip` component shows explanatory text on
  hover and keyboard focus. The native `title` attributes are gone; the top-bar
  actions explain re-rendering, persisting the board and restoring a snapshot.
- **Board chip removed** — `board attached` no longer occupies a badge. Board
  state still gates approval and is still returned by the API.
- **Built status** — `wireframe_complete` records `currentUi` in the manifest
  after an approved revision is implemented. Revision summaries expose
  `currentUi`, history shows a `current-ui` badge, and workspace state exposes
  `currentUiRevision`. The skill now tells agents to call the tool only after
  the change is applied and verified, so `current` (newest proposal) and
  `current-ui` (what users see) cannot silently drift.
- **Fixed-height history** — the revision history card is `22rem` tall, clips
  and scrolls its list internally; the agent card and lower tabs stay in place
  as revisions accumulate.
- **Reconnect session** — a disconnected agent card shows **Reconnect session**.
  `POST …/agent/reconnect` retries the last active tool session and re-binds
  the revision's `createdBySession` when it finds one, so later state polls use
  the live session. If nothing is available the status explains it.

The semantic wireframe gained two small primitives: `tooltip` (text bubble) and
`searchable` on `select` (renders a search affordance), so future screens can
express the same patterns.

## Revision 11 implemented

The follow-up review was approved as `plugin-workspace` rev-011 and applied:

- **Build waits for the agent.** The Build button is disabled while session
  state is `working`, with a hint explaining why. `onBuildRevision` repeats the
  state check before switching agents, so a raced click cannot interrupt a
  running turn.
- **No rebuild of the current UI.** The button is also disabled when the viewed
  revision is already marked `current-ui`, and the callback refuses that case,
  so the same revision cannot be built twice.
- **Agent feedback on the board.** `wireframe_feedback` supports:
  - `add` — a pin or area note on semantic element ids, or a screen-level note;
  - `list` — agent-authored notes and their status;
  - `resolve` — close a note when it has been answered.

  Notes are stored as annotations with `source: "agent"`, drawn with a blue
  marker and separate **Agent feedback** section, and labelled `agent` in the
  card. Reviewer counts, the revise prompt, approval and implementation ignore
  them, so feedback cannot block the review loop. The tool computes marker
  geometry from the attached board snapshot and rejects unknown ids or an
  unrendered board.

The skill and build prompt now explain agent feedback and the busy Build gate.
`current-ui` remains a per-revision mark: rev-011 was marked after verification.

## Tooltip focus fix

Tooltips previously used `group-focus-within`, so a mouse click left the
trigger focused and the tooltip stayed visible after the pointer moved away.
They now reveal only on `:hover` or a `:focus-visible` descendant. Keyboard
focus still shows the tooltip; a mouse click does not pin it. A Playwright test
covers the hover, click-away and keyboard paths.

## First-paint sharpness

Excalidraw can paint the static canvas before the flex layout or fonts settle,
leaving some objects looking soft until a zoom change forces a new bitmap.
`BoardCanvas` now:

- calls `api.refresh()` on the next animation frame after the Excalidraw API is
  ready,
- refreshes again after the revision scene is replaced,
- watches the board container with a `ResizeObserver` and refreshes when its
  size changes,
- refreshes after `document.fonts.ready`.

The backing store already matches `devicePixelRatio`; this fixes the stale
first-frame bitmap rather than a resolution mismatch.

## Canvas annotate mode

Because Excalidraw 0.18 has no public custom-tool API, direct canvas
annotation is a workspace mode rather than a native Excalidraw tool:

- **Annotate** in the top bar overlays the canvas with a crosshair layer.
  Clicking a semantic element targets it; dragging selects the elements whose
  centres fall inside the drag rectangle.
- A small inline composer appears at the pointer, with Pin/Area, a note field,
  Cancel and Add note. Cmd/Ctrl+Enter submits, Escape cancels.
- The hit test ignores annotation objects and the screen frame and picks the
  smallest semantic object under the pointer, so a button wins over the table
  or card containing it.
- Adding enables annotations first if they were hidden, then saves and renders
  the marker through the normal annotation path.
- The mode stays active for consecutive notes; **Stop annotating** or the
  top-bar toggle exits it.

## Annotation readability and visibility

- Annotation bodies use 14 px text and Excalidraw's 1.25 line box (17.5 px,
  which is 35 whole device pixels at 2×). The text is bound to a transparent
  inset frame inside the visible bubble, giving a 16 px left inset and a 20 px
  trailing inset. Body text stays full-contrast ink in every state; resolved
  notes are indicated by the muted marker and border, so the text itself stays
  crisp instead of turning soft gray.
- The top bar has a **Hide annotations / Show annotations** toggle. It removes
  the marker objects from the scene without deleting notes; the sidebar list
  stays intact. Focusing a note while hidden explains how to show it again.
- Clicking an annotation on the canvas now brings its whole object group above
  the wireframe, in addition to flashing its sidebar card. The reindex uses a
  high base above the unselected scene, so repeated clicks do not grow indices.
- Sidebar cards still scroll to and select the annotation on the board.

## Annotation navigation

Annotations are linked in both directions:

- Clicking an annotation marker or comment on the board switches the sidebar to
  **Review**, scrolls the matching card into view, and runs a short
  ease-in-out flash. Agent feedback flashes blue; reviewer notes flash amber.
  Repeated clicks restart the flash.
- Clicking an annotation card focuses its board objects: the canvas scrolls to
  them, selects every object belonging to the group, and moves them above the
  wireframe using a high fractional index. The status line confirms the focus.
- The sidebar card ignores clicks on Resolve/Dismiss, Edit/Delete and the
  inline editor, so actions do not unexpectedly jump the canvas.

Coverage: a pure test for the front-index helper, component tests for card
selection and flash, and a Playwright flow for card-to-board focus.

## Annotation threads

Annotations are threads as of `plugin-workspace` rev-012:

- Each annotation card gets a reply count, an ordered reply list with author,
  source and time, and an inline **Reply… / Send** composer. Reviewer and agent
  replies use amber/blue attribution like their root notes.
- A reviewer reply to an agent thread is review input: it is included in the
  prompt and enables **Submit review to agent** once the agent is idle.
- Agent tool writes bump a revision `annotationsUpdatedAt` version. The
  workspace state endpoint exposes the latest value and the UI reloads the
  viewed revision when it changes, so agent feedback and suggestions appear
  without a manual reload. Local workspace saves do not bump the version, so
  autosave does not trigger reload loops.
- Approving a suggestion also counts as review input and enables **Submit
  review to agent** once the agent is idle.
- Either side can reply to a note created by either side.
- Agents reply through `wireframe_feedback` (`action: "reply"`) and can list
  the thread with `action: "list"`; humans reply in the card.
- Replies are context: they are included in `wireframe_review` prompts but do
  not change open/resolved counts, approvals or implementation gates. The root
  annotation's status still controls the review item; a reply does not reopen a
  resolved thread automatically.
- Board annotation bubbles show the thread reply count as a final
  `↳ N replies` line; the bubble grows to fit it.

The implementation stores `replies` on every annotation, includes them in the
review prompt as threaded context, and exposes `wireframe_feedback`
`action: "reply"` for agents. The UI adds a reply composer and author/source
attribution to every card. Both reviewer and agent reply paths are covered by
tests, including persistence through the workspace API.

## Connection-aware workspace opening

The workspace server records activity from workspace tabs (heartbeat every
5 seconds, plus focus/visibility pings) and exposes `hasActiveConnection()`.
`wireframe_workspace` only opens a browser tab when no tab has checked in
within the 60-second connection window, so repeated agent edits no longer spawn
new tabs. A `pagehide` beacon clears the connection immediately when the tab
closes; the longer window covers browser throttling of hidden-tab timers.

## Toasts

Events and errors now use a toast viewport instead of only the sidebar status
line:

- A toast is created for new revisions, board attachment, approvals, discards,
  builds, review submissions, reconnect failures and errors.
- Toasts sit in the top-right on a dark, high-contrast card with a kind-coloured
  icon and fade/slide in and out with an ease-in/ease-out animation.
- A progress bar shows the 8-second dismissal timer. It pauses when the page
  loses focus and restarts with the timer when focus returns.
- While the page is focused, a toast dismisses after 8 seconds.
- When the page loses focus or becomes hidden, timers are cleared and the toast
  remains visible indefinitely; timers restart for the remaining toasts when the
  page regains focus.
- Toasts can also be dismissed manually, with the same exit animation.

## Selected artifact persistence

The workspace stores the selected artifact in `localStorage` and in the URL.
On load the precedence is `?artifact=` → saved selection → first artifact, so
restarting the session or reopening `/` restores the last board.

## Agent suggestions

`wireframe_feedback` accepts `action: "suggest"` with an optional `options`
array. Suggestions render with selectable options and an **Approve suggestion**
action; approval marks the suggestion approved, records the selected option and
reviewer, and resolves the agent thread. Approved suggestions are included in
`wireframe_review` and `wireframe_implement`; the revision still needs its own
approval before implementation.

## Revision 15 implemented

The sidebar is now two vertical, right-aligned icon tabs:

- **Artifact & revisions** group: a flattened panel with a fixed **Artifact**
  section at the top (selector, latest/current-ui state, approve/build) and a
  **Revisions** section below with a fixed-height, internally scrolling list.
  The old Artifact/Revisions inner tab bar is removed.
- **Review/Mapping** group: the agent card and the Review/Mapping inner tabs.
- The Review/Mapping rail tab uses a speech-bubble icon and shows a count badge
  when new agent annotations arrive while that group is inactive.
- The viewed revision is marked **latest** (formerly `current`); `current-ui`
  remains a separate built-state badge.
- The rail is compact with icon buttons and a count badge for inactive Review
  groups; the content and badge stay inside the sidebar frame.
- The self-wireframe has two screens: the Review group and the flattened
  Artifact & revisions group.

`rev-015` was marked `current-ui` after the implementation was verified.

## Revision 18 implemented

The sidebar now has three right-aligned icon groups:

- **Artifact & revisions**: horizontal Approve / Build revision actions, and a
  revision-history card that fills the available height instead of a fixed
  22rem box.
- **Agent**: the agent card moved out of the Review group; Interrupt and Submit
  review share one horizontal row.
- **Review**: the Mapping inner tab is renamed **Elements**; Submit review sits
  in a pinned block above the Selected target card and stays in place while the
  review list scrolls. Selecting a canvas target highlights its row in the
  Elements list.
- Rail tabs have custom hover/focus tooltips, the Agent tab shows a progress
  circle while working, and the sidebar surface is now `bg-gray-200` for
  stronger separation from the canvas.
- The self-wireframe now has four screens: Review workspace, Agent, Elements and
  Artifact & revisions.

`rev-018` was marked `current-ui` after the implementation was verified.

## Revision 22 implemented

The final sidebar interaction set:

- The Agent rail tab sits at the top, followed by Artifact & revisions and
  Review. Rail tabs have hover/focus tooltips.
- The sidebar has a dark left resize handle with a grip. Pointer dragging and
  Arrow/Home/End keys resize it between 300 and 560 px, and the width persists.
  The content keeps a fixed column width so vertical scrollbars cannot push the
  rail off-screen.
- The rail has its own `bg-gray-200` surface across the full height; the
  sidebar is `bg-gray-100` with white cards. The old status footer is gone and
  action feedback is delivered as toasts.
- The Review badge counts annotations not yet submitted. Clicking a canvas
  annotation opens Review and scrolls the focused card into view.
- Revision prompt and semantic diff open in accessible modal dialogs with
  focus trapping, Escape/backdrop close, Copy and Close actions.
- Approve toggles to **Disapprove revision** while the current revision is
  approved but not built; built revisions cannot be disapproved.

`rev-022` was marked `current-ui` after the implementation was verified.

## Revision 23 implemented

Review follow-ups on the sidebar and Elements list:

- The sidebar resize handle and grip are slimmer.
- The rail is slightly wider so count badges have clear right padding, while
  the sidebar width stays fixed.
- Revision prompt is a filled secondary button rather than a ghost action.
- The Elements row for the selected canvas target uses a persistent selection
  style; hovering another row adds a separate temporary highlight without
  clearing the selection.
- Sidebar groups and tab panels stay mounted, so the Elements tree keeps its
  expanded/collapsed state and scroll position when switching panels.
- The board highlight overlay is clipped to the canvas, so highlighting an
  element cannot change page height or add a vertical scrollbar.

`rev-023` was marked `current-ui` after the implementation was verified.

## Colour and notification polish

Interface colour is now semantic and concentrated where it helps:

- **Primary `#1B1F3B`** (hover `#2B3357`) for primary actions, active rail
  buttons, the logo, focus rings, dialog and tab emphasis, the diff trigger and
  active annotate mode.
- **Secondary `#FFBD00`** (hover `#E6AA00`, soft `#FFF6D6`, soft hover
  `#FFE9A3`) for the review badge, latest/pending badges and reviewer
  annotation highlights.
- **Light green** for approvals, `current-ui`, the ready agent state and
  success toasts.
- **Light red** for disapprove, delete and error toasts.
- **Light blue** for agent feedback, the agent identity, the working state and
  informational notices.
- Section icons use primary for Artifact, Revisions, Selected target,
  Annotations and Elements, and slate for Snapshot.
- Revision prompt and Changes in this revision are matching white,
  shadow-bordered buttons with primary text, like the active tab style.
- Badges are semantic: secondary latest/pending, blue current-ui, green
  approved and slate discarded. The artifact card and revision list share the
  same blue Monitor `current-ui` chip.
- Button hovers stay within their base colour: primary lightens, secondary
  darkens, and green/blue/red actions use a lighter shade of their own tone.
- The resize handle is `bg-gray-300`, two steps darker than the sidebar, with a
  `bg-gray-400` grip.

Notifications were made quieter:

- Only errors, approvals, review/build outcomes, new revisions and agent
  connection changes raise a toast.
- Toast copy is short, and success/error/info toasts use green/red/blue
  surfaces rather than a black-and-white shell.
- Routine feedback (focus, mode toggles, saves, selection changes and copy
  actions) stays inline and is mirrored into a visually hidden live region for
  accessibility and tests.

## Verification results

| Check | Result |
|---|---|
| `bun run typecheck:all` | pass |
| `bun run test` | 232 tests across 31 files |
| `bun run build` | pass (plugin bundle + skill assets + web build) |
| `bun run test:browser` | 10 Playwright tests pass, including sidebar resize and modal flows |
| Visual check | navy rail buttons, yellow secondary accents, shade-based button hovers, green/blue/red semantics and light resize handle |

## Deliberate limitations

- Updates are polled (3 s), not pushed; annotation text edited from another
  client is not merged.
- Auto-reload does not switch the board while a historical revision is
  selected; the reviewer must select the new revision.
- Approval changes made by another process are not pushed; only revision
  creation/discard moves the state key.
- Icons are presentational only; there is no theme-specific icon set.
- Publishing and auth remain open.

## Next milestone

Publishing and hardening: package web assets inside the plugin, auth for
non-loopback use, CI, registry publish and implementation-state tracking.
