import { defineConfig } from "vitest/config";
import { fileURLToPath, URL } from "node:url";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./packages/web-app/src", import.meta.url)),
    },
  },
  define: {
    "process.env.IS_PREACT": JSON.stringify("false"),
  },
  test: {
    environment: "jsdom",
    include: ["packages/**/src/**/*.test.{ts,tsx}"],
    css: false,
    setupFiles: ["./test-setup.ts"],
    server: {
      deps: {
        inline: [/@excalidraw\/excalidraw/],
      },
    },
  },
});
