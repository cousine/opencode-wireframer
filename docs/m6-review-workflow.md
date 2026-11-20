# Milestone 6 — Plan review workflow and existing-UI baselines

Verification record for the review ergonomics: an auto-invoked skill, a
`/wireframe` command, baseline captures for existing screens, and auto-opening
the workspace.

## Goal

Make "review this visual change as a wireframe first" the default agent
behaviour, and make it work when the screen already exists:

```
plan → capture current UI → propose change → review (board opens) → approve → implement
```

## Auto-invoked review skill

The plugin registers a server skill, `wireframe-review`, with
`autoinvoke: true`. Its description targets visual/UI work:

> Use when a request or plan involves visual or UI changes: capture the existing
> screen, propose a wireframe revision, and have the user review it before
> implementing.

Content covers:

- when to use it (UI/layout/copy/state changes, not backend logic);
- the five-step flow: capture → revise → workspace URL → review notes →
  implement after approval;
- capture rules (model only what the code shows, keep ids stable, note
  uncertainty, grayscale);
- a component → primitive mapping table (Button→button, Card→card,
  Table→table, dialogs/tabs→labelled container, …);
- the document shape and a worked example;
- approval rules (baselines are not approvable, new revisions invalidate
  approval).

The skill file ships in `packages/plugin/dist/skills/wireframe-review/SKILL.md`
and is read at setup. Registration failure is logged and does not break the
plugin.

## `/wireframe` command

The plugin also registers a command that appends the workflow to the user's
request before prompting the session:

1. capture the screen if it is not captured;
2. revise with the proposed document;
3. call `wireframe_workspace` and share the URL;
4. read notes after review and revise;
5. implement only after approval.

## Baseline captures for existing UI

Revisions now carry `revisionKind: "baseline" | "proposal"` (legacy entries are
proposals).

- **`wireframe_capture`** creates a baseline: a new artifact when the id is
  unknown, otherwise a baseline revision based on the current one.
- A capture with no semantic changes is refused, so the history does not churn.
- **Baselines cannot be approved.** `approve` returns
  `baseline-not-approvable` before the board check, and the store enforces the
  same rule.
- The proposal is created with `wireframe_revise`, so it is `basedOn` the
  baseline.
- The workspace shows a **current UI** badge on baselines.
- The diff panel reads **“Changes vs current UI”** when the base is a baseline.
- `wireframe_implement` includes a **change set** relative to the baseline
  (`added` / `removed` / `changed` ids) and returns `basedOn` in its metadata.

Capture fidelity is the reviewer's call: an LLM-authored baseline can omit or
mislabel parts of the real screen. The board is there to confirm it before the
proposal is judged against it.

## Auto-open

The workspace opens in the local browser whenever `wireframe_workspace` returns
a URL:

- enabled by default for local use;
- only `http://127.0.0.1`, `localhost` or `::1` URLs are opened;
- disable with the plugin option `openWorkspace: false` or
  `WIREFRAMER_OPEN_WORKSPACE=0`;
- opening uses `open` (macOS), `cmd /c start` (Windows) or `xdg-open` (Linux),
  detached and best-effort; the URL is still returned to the agent and user.

Opening happens on the explicit `wireframe_workspace` call, not on plugin load,
so starting OpenCode does not spawn browser windows.

## Installation and ports

The plugin installs from the bundled directory:

- project-local: `"plugins": ["./packages/plugin"]`;
- other projects: the absolute path to `packages/plugin`;
- all projects: the same entry in `~/.config/opencode/opencode.json`.

Because OpenCode creates one plugin instance per location, two locations would
otherwise both want port 4319. `startWorkspaceServerWithFallback` tries the
configured port and the next nine, and each instance returns its own URL from
`wireframe_workspace`. This was verified with the repository instance on 4319
and the global home instance on 4320 at the same time.

Artifacts are per location: a global install still reads
`<project>/.opencode/wireframes`.

## Verification results

| Check | Result |
|---|---|
| `bun run typecheck:all` | pass |
| `bun run test` | 129 tests across 21 files |
| `bun run build` | pass (plugin bundle + skill assets + web build) |
| `bun run test:browser` | 2 Playwright tests pass |
| Live plugin | 8 tools, `wireframe-review` skill auto-invoked |
| Global install | Plugin active for the home location; workspace served on 4320 while the repository instance held 4319 |
| Capture flow | tool tests cover new artifact, baseline-on-existing, no-op refusal, approval rejection and baseline change set |

## Deliberate limitations

- The primitive set is fixed at 15; unmodelled UI (tabs, dialogs, badges) is
  represented as labelled containers until new primitives exist.
- Baseline extraction is LLM-authored, not parsed from code; complex screens
  need reviewer correction.
- Auto-open has no deduplication beyond the explicit tool call.
- The workspace server remains loopback-only and unauthenticated.

## Next milestone

Milestone 7 — publishing and hardening: ship web assets inside the plugin
package, authentication for non-loopback use, CI, registry publish and
implementation-state tracking.
