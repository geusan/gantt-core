import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, writeFile, readFile, access, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const directory = await mkdtemp(join(tmpdir(), "gantt-core-consumer-"));
try {
  const output = execFileSync("npm", ["pack", "--ignore-scripts", "--json", "--pack-destination", directory], { encoding: "utf8" });
  const [pack] = JSON.parse(output);
  assert(pack.files.every(({ path }) => path === "package.json" || path === "README.md" || path.startsWith("dist/") || path.startsWith("docs/")));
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
  await assert.rejects(access(join(directory, "node_modules/react")));
  await assert.rejects(access(join(directory, "node_modules/react-dom")));
  execFileSync("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund", "react@19.3.1", "react-dom@19.3.1", "@types/react@19.3.3", "@types/react-dom@19.3.0"], { cwd: directory, stdio: "pipe" });
  const reactConsumer = `
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { parseDate } from '@gantt-core/core';
import { Gantt, useGantt } from '@gantt-core/core/react';
const props = { rows: [{id: 'r', label: 'Resource'}], tasks: [{id: 't', rowId: 'r', label: 'Packed task', start: parseDate('2026-12-04'), end: parseDate('2026-12-07')}], view: {start: parseDate('2026-12-01'), end: parseDate('2026-12-10'), dayWidth: 36} };
const html = renderToString(createElement(Gantt, props));
if (!html.includes('Packed task') || typeof useGantt !== 'function') throw new Error('Packed React render failed');
`;
  await writeFile(join(directory, "react-consumer.mjs"), reactConsumer);
  await writeFile(join(directory, "react-consumer.mts"), reactConsumer + `
import type { GanttContextMenuItem, GanttContextMenuTarget, GanttTaskChange, UseGanttOptions } from '@gantt-core/core/react';
const items: GanttContextMenuItem[] = [{ id: 'inspect', label: 'Inspect', onSelect: (target: GanttContextMenuTarget) => { target.row.id; target.date; } }];
const configurable: UseGanttOptions = { ...props, allowRowMove: true, autoScroll: false, canMoveTaskToRow: (_task, row) => row.id === 'r', getContextMenuItems: () => items, onTaskChange: (change: GanttTaskChange) => { change.previous.rowId; change.next.rowId; } };
renderToString(createElement(Gantt, configurable));
`);
  execFileSync(process.execPath, ["react-consumer.mjs"], { cwd: directory, stdio: "inherit" });
  execFileSync(process.execPath, [resolve("node_modules/typescript/bin/tsc"), "--noEmit", "--strict", "--target", "ES2022", "--module", "NodeNext", "--moduleResolution", "NodeNext", "react-consumer.mts"], { cwd: directory, stdio: "inherit" });
  const installed = join(directory, "node_modules/@gantt-core/core");
  const manifest = JSON.parse(await readFile(join(installed, "package.json"), "utf8"));
  assert((await readFile(join(installed, manifest.exports["./styles.css"]), "utf8")).includes(".gc-gantt"));
  assert((await readFile(join(installed, "dist/react/index.js"), "utf8")).startsWith('"use client";'));
  console.log("Packed core without React, React SSR/types, CSS export, and client directive passed.");
} finally {
  await rm(directory, { recursive: true, force: true });
}
