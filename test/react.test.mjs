import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { parseDate } from "../dist/index.js";
import { Gantt } from "../dist/react/index.js";

const task = { id: "t", rowId: "r", label: "A task", start: parseDate("2026-12-04"), end: parseDate("2026-12-07") };
const props = { rows: [{ id: "r", label: "A resource" }], tasks: [task], view: { start: parseDate("2026-12-01"), end: parseDate("2026-12-10"), dayWidth: 36 } };
const render = (extra = {}) => renderToString(createElement(Gantt, { ...props, ...extra }));

describe("React public entry", () => {
  it("server-renders a usable read-only schedule without browser globals", () => {
    const html = render();
    assert.match(html, /A task/);
    assert.match(html, /A resource/);
    assert.doesNotMatch(html, /class="gc-resize /);
  });
  it("validates IDs, dates, references, progress and dependency links", () => {
    for (const extra of [
      { rows: [...props.rows, ...props.rows] },
      { tasks: [task, task] },
      { tasks: [{ ...task, rowId: "missing" }] },
      { tasks: [{ ...task, start: "2026-02-30" }] },
      { tasks: [{ ...task, start: parseDate("2026-12-08") }] },
      { tasks: [{ ...task, progress: 2 }] },
      { dependencies: [{ from: "t", to: "missing" }] },
      { dependencies: [{ from: "t", to: "t" }] },
    ]) assert.throws(() => render(extra), RangeError);
  });
  it("supports custom labels and non-interactive row/task content", () => {
    const html = render({ labels: { chart: "일정", rowHeader: "담당" }, locale: "ko-KR", renderRow: () => "커스텀 행", renderTask: () => "커스텀 작업" });
    for (const value of ["일정", "담당", "커스텀 행", "커스텀 작업"]) assert(html.includes(value));
  });
  it("renders loading and empty states without editing handles", () => {
    assert.match(render({ tasks: [], emptyState: "Nothing planned" }), /Nothing planned/);
    const html = render({ loading: true, onTaskChange() {} });
    assert.match(html, /Loading schedule/);
    assert.doesNotMatch(html, /class="gc-resize /);
  });
  it("keeps overlapping tasks on separate tracks and tiny bars in their columns", () => {
    const html = render({ tasks: [task, { ...task, id: "overlap", label: "Overlap" }], view: { ...props.view, dayWidth: 4 } });
    assert.match(html, /top:6px/);
    assert.match(html, /top:46px/);
    assert.match(html, /left:12.8px;width:14.4px/);
  });
});
