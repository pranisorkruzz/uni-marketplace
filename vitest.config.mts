import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

process.env.AUTH_SECRET ??= "campus-marketplace-vitest-only-secret-do-not-use-in-production";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "next/server": fileURLToPath(new URL("./node_modules/next/server.js", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    testTimeout: 15000,
    hookTimeout: 15000,
    fileParallelism: false,
    server: { deps: { inline: ["next-auth"] } },
  },
});
