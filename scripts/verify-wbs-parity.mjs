import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { parseDate, dateRange, addDays, daysBetween, createTimelineScale, calendarHeaderSpans, barInset } from "../dist/index.js";

const sourceRoot = process.argv[2];
if (!sourceRoot) throw new Error("Usage: npm run test:parity -- /path/to/wbs");
const readSource = (file) => readFile(resolve(sourceRoot, "src/features/planner", file), "utf8");
const calendarSource = await readSource("domain/calendar.ts");
const timelineSource = await readSource("presentation/schedule-timeline.tsx");
const headerSource = await readSource("presentation/calendar-header.ts");

function declaration(source, name) {
  const file = ts.createSourceFile("reference.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let result;
  function visit(node) {
    if (ts.isFunctionDeclaration(node) && node.name?.text === name) result = node.getText(file).replace(/^export /, "");
    ts.forEachChild(node, visit);
  }
  visit(file);
  assert(result, `Original source no longer contains ${name}; update the parity probe.`);
  return result;
}

function evaluate(code) {
  const javascript = ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
  return runInNewContext(javascript, {}, { timeout: 1000 });
}

const oldCalendar = evaluate(`(() => {
${["addDays", "daysBetween", "dateRange", "isWeekend"].map((name) => declaration(calendarSource, name)).join("\n")}
return { addDays, daysBetween, dateRange, isWeekend };
})()`);
const oldHeaders = evaluate(`(() => {
${declaration(headerSource, "appendDate")}
${declaration(headerSource, "calendarHeaderSpans")}
return calendarHeaderSpans;
})()`);

const taskBar = declaration(timelineSource, "TaskBar");
const taskBarFile = ts.createSourceFile("task-bar.tsx", taskBar, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const taskBarFunction = taskBarFile.statements.find(ts.isFunctionDeclaration);
assert(taskBarFunction?.body, "Original TaskBar must have a function body.");
const declarations = taskBarFunction.body.statements.filter(ts.isVariableStatement);
const segmentDeclaration = declarations.find((statement) => statement.declarationList.declarations.some((item) => item.name.getText(taskBarFile) === "segments"));
const segmentLoop = taskBarFunction.body.statements.find((statement) => ts.isForOfStatement(statement) && statement.expression.getText(taskBarFile) === "bar.days");
assert(segmentDeclaration && segmentLoop, "Original TaskBar segment calculation changed; update the parity probe.");
const oldSegments = evaluate(`(() => {
${declaration(timelineSource, "barInset")}
return (days, dates, dayWidth) => {
  const bar = { days };
  const columnByDate = new Map(dates.map((date, index) => [date, index]));
  ${segmentDeclaration.getText(taskBarFile)}
  ${segmentLoop.getText(taskBarFile)}
  if (!segments.length) return null;
  const inset = barInset(dayWidth);
  return { segments, inset };
};
})()`);
const oldAnchor = evaluate(`(dates, dayWidth, offset) => {
${declaration(timelineSource, "anchorAt")}
return anchorAt(offset);
}`);
const marker = declaration(timelineSource, "DeadlineMarker");
const markerStart = marker.indexOf("const column =");
const markerEnd = marker.indexOf("const style:");
assert(markerStart >= 0 && markerEnd > markerStart, "Original DeadlineMarker structure changed; update the parity probe.");
const oldMarker = evaluate(`(date, dates, dayWidth) => {
const columnByDate = new Map(dates.map((value, index) => [value, index]));
${marker.slice(markerStart, markerEnd)}
return position * dayWidth;
}`);

const plain = (value) => JSON.parse(JSON.stringify(value));
let cases = 0;
for (const [from, to] of [["2026-11-25", "2026-12-08"], ["2026-12-28", "2027-01-04"], ["2028-02-28", "2028-03-05"], ["2026-03-06", "2026-03-12"], ["2026-12-05", "2026-12-06"], ["2026-12-07", "2026-12-04"]]) {
  const start = parseDate(from);
  const end = parseDate(to);
  assert.deepEqual(dateRange(start, end), plain(oldCalendar.dateRange(from, to)));
  assert.equal(addDays(start, 3), oldCalendar.addDays(from, 3));
  assert.equal(daysBetween(start, end), oldCalendar.daysBetween(from, to));
  for (const hideWeekends of [false, true]) {
    for (const dayWidth of [4, 8, 16, 36, 17.5]) {
      const scale = createTimelineScale({ start, end, dayWidth, hideWeekends });
      const expectedDates = oldCalendar.dateRange(from, to).filter((date) => !hideWeekends || !oldCalendar.isWeekend(date));
      assert.deepEqual(scale.dates, plain(expectedDates));
      const headers = calendarHeaderSpans(scale.dates);
      const format = (span) => {
        const month = `${span.month}월`;
        const label = `${String(span.year).padStart(4, "0")}년 ${month}`;
        return { key: span.key, from: span.from, to: span.to, days: span.days,
          label: "weekOfMonth" in span ? `${label} ${span.weekOfMonth}주차` : label,
          shortLabel: "weekOfMonth" in span ? `${span.weekOfMonth}주차` : month };
      };
      assert.deepEqual({ months: headers.months.map(format), weeks: headers.weeks.map(format) }, plain(oldHeaders(expectedDates)));
      const allDays = dateRange(addDays(start, -2), addDays(end, 2));
      for (const days of [[], allDays, allDays.filter((date) => !oldCalendar.isWeekend(date)), allDays.filter((_, index) => index % 3 !== 1)]) {
        const expected = oldSegments(days, expectedDates, dayWidth);
        assert.deepEqual(scale.segments(days), expected === null ? [] : plain(expected.segments));
        if (expected) assert.equal(barInset(dayWidth), expected.inset);
      }
      for (const offset of [-5, 0, dayWidth / 3, dayWidth * 2.5, scale.width, scale.width + 1]) {
        assert.deepEqual(scale.anchorAt(offset), plain(oldAnchor(expectedDates, dayWidth, offset)));
      }
      for (const date of allDays) assert.equal(scale.markerOffset(date), oldMarker(date, expectedDates, dayWidth));
      cases += 1;
    }
  }
}
console.log(`Original-source parity passed for ${cases} range/visibility/zoom combinations.`);
