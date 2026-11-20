/**
 * Starts the artifact bridge and Vite together.
 *
 * The bridge owns filesystem access and runs under Bun/Node; Vite proxies
 * `/api` to it. Keeping them separate avoids loading workspace TypeScript
 * packages into Vite's config module loader.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const webAppDir = fileURLToPath(new URL("..", import.meta.url));
const viteBin = join(webAppDir, "node_modules", ".bin", "vite");

const children: ChildProcess[] = [];
let shuttingDown = false;

function shutdown(code: number): void {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;
  for (const child of children) {
    if (child.exitCode === null) {
      child.kill("SIGTERM");
    }
  }
  process.exit(code);
}

function start(command: string, args: string[]): void {
  const child = spawn(command, args, {
    cwd: webAppDir,
    stdio: "inherit",
    env: process.env,
  });
  children.push(child);
  child.on("exit", (code) => shutdown(code ?? 0));
  child.on("error", (error) => {
    console.error(error);
    shutdown(1);
  });
}

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));

start(process.execPath, [join(webAppDir, "server", "bridge.ts")]);
start(viteBin, []);
