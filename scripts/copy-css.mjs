import { copyFile } from "node:fs/promises";
await copyFile("src/react/styles.css", "dist/react/styles.css");
