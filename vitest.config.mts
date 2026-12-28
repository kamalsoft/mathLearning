import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// Each run gets fresh temp folders for the JSON data and the SQLite file, so no test can reach the real data/.
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "mma-vitest-"));

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    env: {
      MMA_DATA_DIR: path.join(scratch, "data"),
      MMA_DB_FILE: path.join(scratch, "mma-guard.sqlite"),
    },
  },
});
