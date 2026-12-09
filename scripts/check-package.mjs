import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const directory = await mkdtemp(join(tmpdir(), "gantt-core-consumer-"));
try {
  const output = execFileSync("npm", ["pack", "--ignore-scripts", "--json", "--pack-destination", directory], { encoding: "utf8" });
  const [pack] = JSON.parse(output);
  assert(pack.files.every(({ path }) => path === "package.json" || path === "README.md" || path.startsWith("dist/")));
  await writeFile(join(directory, "package.json"), JSON.stringify({ private: true, type: "module" }));
  execFileSync("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund", join(directory, pack.filename)], { cwd: directory, stdio: "pipe" });
  const consumer = `
import { parseDate, createTimelineScale } from '@gantt-core/core';
const scale = createTimelineScale({ start: parseDate('2026-12-04'), end: parseDate('2026-12-07'), dayWidth: 36, hideWeekends: true });
if (scale.width !== 72 || scale.markerOffset(parseDate('2026-12-05')) !== 36) throw new Error('Packed geometry failed');
`;
  await writeFile(join(directory, "consumer.mjs"), consumer);
  await writeFile(join(directory, "consumer.mts"), consumer + `
// @ts-expect-error Raw strings must be parsed at the application boundary.
createTimelineScale({ start: '2026-12-04', end: parseDate('2026-12-07'), dayWidth: 36 });
// @ts-expect-error Timeline dates are immutable.
scale.dates.push(parseDate('2026-12-08'));
`);
  execFileSync(process.execPath, ["consumer.mjs"], { cwd: directory, stdio: "inherit" });
  execFileSync(process.execPath, [resolve("node_modules/typescript/bin/tsc"), "--noEmit", "--strict", "--target", "ES2022", "--module", "NodeNext", "--moduleResolution", "NodeNext", "consumer.mts"], { cwd: directory, stdio: "inherit" });
  console.log("Packed ESM import and external TypeScript consumer passed.");
} finally {
  await rm(directory, { recursive: true, force: true });
}
