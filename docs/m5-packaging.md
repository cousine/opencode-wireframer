# Milestone 5 — Hosted workspace, packaging and reviewer identity

Verification record for the plugin-hosted workspace, the bundled plugin build
and reviewer identity on approvals.

## Goal

Make the plugin usable as one install:

```
plugin load → workspace URL → review in browser → approve with a name → implement
```

without a separate Vite process, and without the server having to resolve
workspace TypeScript packages at load time.

## Bundled plugin build

The plugin entry now resolves to `dist/index.js`, built with Bun:

```sh
bun build src/index.ts src/workspace-server.ts \
  --target=node --format=esm --outdir=dist \
  --external @opencode/plugin --external @opencode/plugin/*
```

`shared`, `annotation-engine` and `core` are bundled into the entry. Only the
host-provided `@opencode/plugin` stays external. This removes the failure mode
where OpenCode cached a resolved module graph and then rejected new exports
from those packages:

```
SyntaxError: Export named 'boardStatusOf' not found
SyntaxError: Export named 'ArtifactService' not found
```

`postinstall` runs `bun run build:plugin`, and `bun run build` builds the plugin
and the web app, so a fresh checkout is loadable after install. `tsc` output
goes to `dist-types/`; the bundle owns `dist/`.

Changes to workspace packages now require `bun run build:plugin` (or
`bun run build`) and `/reload`, not just a source edit.

## Shared artifact API

The HTTP layer moved into `@wireframer/core`:

- `ArtifactService` — list, read revision, history, diff, annotations, board,
  approval.
- `createArtifactHttpHandler` — the `/api/wireframes/*` routes, body limits and
  JSON errors, returning `false` for non-API paths.

Both hosts use it:

| Host | Purpose |
|---|---|
| `packages/web-app/server/bridge.ts` | Development bridge on 4318, proxied by Vite |
| `packages/plugin/src/workspace-server.ts` | Production-style server started by the plugin |

## Plugin-hosted workspace

`setup` now starts an HTTP server on `127.0.0.1:4319` (configurable with the
plugin option `workspacePort` or `WIREFRAMER_WORKSPACE_PORT`) serving:

- the built single-page app (`index.html`, hashed assets, SPA fallback);
- the artifact API on the same origin.

Details:

- Assets resolve from `WIREFRAMER_WORKSPACE_DIR`, then
  `packages/web-app/dist`, then `./workspace` next to the bundle. If none has
  an `index.html`, the plugin still loads and the workspace tool explains how to
  build it.
- A port conflict logs an error instead of breaking the plugin.
- Static requests are resolved under the assets root; encoded traversal
  (`/..%2fsecret`) returns 403.
- Hashed `/assets/*` responses are immutable; HTML is `no-cache`.
- Cleanup closes the server when the plugin unloads.

The new `wireframe_workspace` tool returns the URL and the first artifact entry
point, or a clear message when the server is not running.

`bun run workspace:serve` starts the same server standalone, which is also what
the packaged Playwright test uses.

## Reviewer identity

The revision panel has an optional reviewer name:

- stored in `localStorage` under `wireframer.reviewer`;
- sent with `POST .../approve` as `approvedBy`;
- read through a ref at approval time so a just-typed name is not lost to a
  pending render;
- shown as `Approved by …` in the `wireframe_implement` brief.

The plugin's approval tool still accepts `approvedBy` for agent-driven flows.

## Browser coverage

`playwright.config.ts` now starts two servers:

1. Vite on 4317 for development (source, HMR, dev bridge);
2. the built workspace served by `scripts/serve-workspace.ts` on 4319.

`m4-workflow.spec.ts` covers the development host. `m5-packaged.spec.ts` covers
the packaged host end to end: SPA load, board attachment, annotation persistence,
reviewer-named approval, all through the plugin-style server.

## Verification results

| Check | Result |
|---|---|
| `bun run typecheck:all` | pass |
| `bun run test` | 124 tests across 21 files |
| `bun run build` | pass (plugin bundle + web build) |
| `bun run test:browser` | 2 Playwright tests pass |
| Live plugin | 7 tools loaded; workspace served on `http://127.0.0.1:4319` |
| Hosted API | lists both test artifacts with revision and approval state |

Screenshots were inspection-only and are not committed.

## Deliberate limitations

- The workspace server is loopback-only and has no authentication; it must not
  be exposed on a network interface.
- A published npm package must ship the built web assets under `./workspace`;
  the current bundle resolves the monorepo build output.
- The store is single-user: board autosave is last-write-wins.
- `wireframe_implement` does not record that implementation started or finished.
- No CI workflow or registry publish yet.

## Next milestone

Milestone 6 — publish and implementation tracking: ship workspace assets inside
the plugin package, add auth/token protection for non-loopback use, record
implementation status, add CI, and publish with install documentation.
