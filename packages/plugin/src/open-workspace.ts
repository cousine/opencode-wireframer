import { spawn } from "node:child_process";

const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]", "::1"]);

/**
 * Opens the review workspace in the user's browser.
 *
 * Only loopback URLs are opened: the workspace server is unauthenticated and
 * must never be exposed, so a remote URL is ignored.
 */
export function openWorkspaceUrl(url: string): void {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return;
  }
  if (parsed.protocol !== "http:" || !LOCAL_HOSTS.has(parsed.hostname)) {
    return;
  }

  const [command, args] =
    process.platform === "darwin"
      ? ["open", [url]]
      : process.platform === "win32"
        ? ["cmd", ["/c", "start", "", url]]
        : ["xdg-open", [url]];

  try {
    const child = spawn(command, args, {
      detached: true,
      stdio: "ignore",
    });
    child.on("error", () => {
      // Opening a browser is best-effort; the URL is also returned to the user.
    });
    child.unref();
  } catch {
    // Best-effort.
  }
}
