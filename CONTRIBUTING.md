# Contributing

Thanks for taking a look. Issues and pull requests are welcome.

## Setup

Bun 1.4 or newer is required.

```sh
bun install
bun run verify
```

`bun install` runs the plugin build as a `postinstall` step. If the workspace
packages change, rebuild with `bun run build:plugin` and run `/reload` in the
OpenCode session that loaded the plugin.

## Checks

```sh
bun run typecheck:all   # project references
bun run test            # unit, component and plugin tests
bun run test:browser    # Playwright, starts both hosts
bun run verify          # typecheck + tests + build
bun run verify:package  # packs the plugin and verifies the tarball
```

`bun run test:browser` needs Chromium once:

```sh
bunx playwright install chromium
```

## Layout

The monorepo splits along the review loop:

- `shared` — schema, manifests, semantic diff, fixtures. No I/O.
- `wireframe-engine` — pure layout from semantic trees to rectangles.
- `board-adapter` — Excalidraw rendering and annotation overlays.
- `annotation-engine` — note model, lifecycle and prompt formatting.
- `core` — artifact storage, API service and the HTTP handler.
- `plugin` — OpenCode entry point, tools, skill and workspace server.
- `web-app` — the React review workspace.

Keep changes inside one boundary where possible. The plugin bundle includes
`shared`, `annotation-engine` and `core`; only `@opencode/plugin` stays
external.

## Conventions

- TypeScript is strict, with `noUncheckedIndexedAccess` and
  `verbatimModuleSyntax`. Use `type` imports.
- Tests live next to the code as `*.test.ts(x)`. Browser tests live in
  `tests/browser/`.
- New HTTP routes go through the helpers in `packages/core/src/http.ts` so the
  Host, origin and content-type guards apply.
- The canvas is grayscale. Colour lives in the plugin UI only: `#1B1F3B`
  primary, `#FFBD00` secondary.
- Do not commit generated artifacts under `.opencode/wireframes/` or
  `docs/assets/`.

## Pull requests

Describe the behaviour change and how you verified it. If the change is
visible, include a screenshot or a short recording. Run `bun run verify` before
pushing.

By contributing you agree that your work is licensed under the MIT license.
