import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

export default defineConfig({
  resolve: { alias: [
    { find: "@gantt-core/core/react", replacement: fileURLToPath(new URL("../src/react/index.ts", import.meta.url)) },
    { find: "@gantt-core/core/styles.css", replacement: fileURLToPath(new URL("../src/react/styles.css", import.meta.url)) },
    { find: "@gantt-core/core", replacement: fileURLToPath(new URL("../src/index.ts", import.meta.url)) },
  ] },
});
