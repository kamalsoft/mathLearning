// Dedicated config for the one-off cut-over runner (scripts/cutover.run.test.ts). Unlike vitest.config.mts it sets no
// MMA_DATA_DIR or MMA_DB_FILE on purpose: the runner works on the real data/ folder. Do not use it for the test suite.
import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  root: fileURLToPath(new URL("..", import.meta.url)),
  resolve: { alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) } },
  test: {
    include: ["scripts/cutover.run.test.ts"],
    environment: "node",
  },
});
