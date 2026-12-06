import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    testTimeout: 60000,
    // The SQL tests set up PGlite and run every migration in beforeAll: slow machines need well over the 10 s default.
    hookTimeout: 60000,
  },
});
