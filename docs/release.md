# Release process

The plugin is published from `packages/plugin` as `opencode-wireframer`. The
web workspace is built into that package, so users do not need a toolchain.

## Prerequisites

- npm access to the `opencode-wireframer` name, with 2FA for publish.
- Bun 1.4 or newer, Chromium for the browser tests.
- A clean `master` with the version bumped in `packages/plugin/package.json`
  and `CHANGELOG.md` updated.

## Steps

```sh
bun install
bun run verify
bunx playwright install chromium
bun run test:browser
bun run verify:package
```

`verify:package` packs the package with `bun pm pack`, unpacks it in a temporary
directory and checks:

- the tarball contains `dist/index.js`, `dist/workspace-server.js`, the
  `wireframe-review` skill, the license, the third-party notices and the built
  workspace with its assets;
- the manifest is not `private`, is MIT, has a real version and depends only on
  `@opencode/plugin`;
- the packaged entry imports and defines the plugin;
- the packaged workspace serves `/` and `/api/wireframes` and refuses a
  spoofed `Host` header.

Then publish:

```sh
cd packages/plugin
npm publish
```

Tag the release and push the tag:

```sh
git tag v0.1.0
git push origin master --tags
```

Create a GitHub release from the tag and paste the matching `CHANGELOG.md`
section.

## Verifying the published package

```sh
cd /tmp && mkdir check && cd check
npm init -y
npm install opencode-wireframer
node -e 'import("opencode-wireframer").then(m => console.log(m.default.id))'
```

Finally, in a fresh project:

```sh
opencode plugin add opencode-wireframer
```

Ask for a small UI change and confirm the workspace opens and the review loop
works end to end.
