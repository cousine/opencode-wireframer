/**
 * Verifies the plugin tarball outside the repository.
 *
 * `bun pm pack` produces the artifact a registry would publish, so this packs
 * the package, unpacks it in a temporary directory and checks that it is
 * self-contained: entry points, workspace assets, skill, manifest metadata and
 * the loopback API guard. Run it after `bun run build`.
 */
import { mkdtemp, readFile, readdir, rm, stat, symlink } from "node:fs/promises";
import { request as httpRequest } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const root = resolve(import.meta.dir, "..");
const pluginDir = join(root, "packages", "plugin");
const keep = process.argv.includes("--keep");
const work = await mkdtemp(join(tmpdir(), "wireframer-package-"));
const checks: string[] = [];

async function exists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

function fail(message: string): never {
  console.error(`\n✗ ${message}`);
  throw new Error(message);
}

function run(cmd: string[], cwd: string): void {
  const result = Bun.spawnSync({
    cmd,
    cwd,
    stdout: "pipe",
    stderr: "pipe",
  });
  if (result.exitCode !== 0) {
    fail(`${cmd.join(" ")} failed:\n${result.stderr.toString()}`);
  }
}

/** Sends a raw request so the Host header can be spoofed. */
function requestStatus(
  port: number,
  path: string,
  host: string,
): Promise<number> {
  return new Promise((resolveStatus, rejectStatus) => {
    const probe = httpRequest(
      { host: "127.0.0.1", port, path, headers: { host } },
      (response) => {
        response.resume();
        resolveStatus(response.statusCode ?? 0);
      },
    );
    probe.on("error", rejectStatus);
    probe.end();
  });
}

try {
  run(
    ["bun", "pm", "pack", "--ignore-scripts", "--destination", work, "--quiet"],
    pluginDir,
  );
  const tarball = (await readdir(work)).find((name) => name.endsWith(".tgz"));
  if (!tarball) {
    fail("bun pm pack produced no tarball");
  }
  run(["tar", "-xzf", join(work, tarball), "-C", work], work);
  const pkg = join(work, "package");

  const required = [
    "package.json",
    "README.md",
    "LICENSE",
    "THIRD_PARTY_NOTICES.md",
    "dist/index.js",
    "dist/workspace-server.js",
    "dist/skills/wireframe-review/SKILL.md",
    "dist/workspace/index.html",
  ];
  for (const file of required) {
    if (!(await exists(join(pkg, file)))) {
      fail(`missing ${file} in the packed package`);
    }
  }
  const assets = await readdir(join(pkg, "dist", "workspace", "assets"));
  if (assets.length === 0) {
    fail("the packed workspace has no built assets");
  }
  checks.push(
    `tarball contains the bundle, skill, license, notices and workspace assets (${assets.length} files)`,
  );

  const manifest = JSON.parse(await readFile(join(pkg, "package.json"), "utf8")) as {
    name?: string;
    version?: string;
    private?: boolean;
    license?: string;
    dependencies?: Record<string, string>;
  };
  if (manifest.name !== "opencode-wireframer") {
    fail(`unexpected package name: ${manifest.name}`);
  }
  if (!manifest.version || manifest.version === "0.0.0") {
    fail(`set a real version before publishing, saw ${manifest.version}`);
  }
  if (manifest.private) {
    fail("the package is still marked private");
  }
  if (manifest.license !== "MIT") {
    fail(`expected the MIT license, saw ${manifest.license}`);
  }
  const dependencies = Object.entries(manifest.dependencies ?? {});
  const unexpected = dependencies.filter(([name]) => name !== "@opencode/plugin");
  if (unexpected.length > 0) {
    fail(
      `published dependencies should only be @opencode/plugin, saw ${unexpected
        .map(([name]) => name)
        .join(", ")}`,
    );
  }
  if (dependencies.some(([, range]) => range.startsWith("workspace:"))) {
    fail("a published dependency still uses the workspace protocol");
  }
  checks.push(
    `manifest ${manifest.name}@${manifest.version} has one runtime dependency`,
  );

  // An installed package resolves the host SDK through its own node_modules.
  await symlink(join(pluginDir, "node_modules"), join(pkg, "node_modules"), "dir");

  const entry = (await import(
    pathToFileURL(join(pkg, "dist", "index.js")).href
  )) as {
    default?: { id?: string; setup?: unknown };
    ArtifactStore?: new (options: { rootDir: string }) => unknown;
    startWorkspaceServer?: (options: {
      store: unknown;
      assetsDir: string;
      port?: number;
    }) => Promise<{ url: string; port: number; close: () => Promise<void> }>;
  };
  if (
    entry.default?.id !== "wireframer" ||
    typeof entry.default.setup !== "function"
  ) {
    fail("the packaged entry does not define the wireframer plugin");
  }
  if (!entry.ArtifactStore || !entry.startWorkspaceServer) {
    fail("the packaged entry does not export the workspace server helpers");
  }
  checks.push("packaged entry loads and defines the plugin");

  const server = await entry.startWorkspaceServer({
    store: new entry.ArtifactStore({ rootDir: join(work, "store") }),
    assetsDir: join(pkg, "dist", "workspace"),
    port: 0,
  });
  try {
    const shell = await fetch(`${server.url}/`);
    const html = await shell.text();
    if (shell.status !== 200 || !html.includes('<div id="root">')) {
      fail(`the packaged workspace shell did not load (${shell.status})`);
    }
    const list = await fetch(`${server.url}/api/wireframes`);
    const payload = (await list.json()) as { artifacts?: unknown };
    if (list.status !== 200 || !Array.isArray(payload.artifacts)) {
      fail(`the packaged API did not answer (${list.status})`);
    }
    const rebound = await requestStatus(
      server.port,
      "/api/wireframes",
      "evil.example",
    );
    if (rebound !== 403) {
      fail(`a foreign Host was not refused (status ${rebound})`);
    }
    checks.push(
      "packaged workspace serves the shell and API and refuses a foreign Host",
    );
  } finally {
    await server.close();
  }

  for (const check of checks) {
    console.log(`✓ ${check}`);
  }
  const size = (await stat(join(work, tarball))).size;
  console.log(`\nPacked ${tarball} (${(size / 1024 / 1024).toFixed(1)} MB).`);
} finally {
  if (keep) {
    console.log(`\nKept the unpacked package at ${work}`);
  } else {
    await rm(work, { recursive: true, force: true });
  }
}
