import { addDays, barInset, dateRange, daysBetween, parseDate, type CalendarDate, type TimelineScale } from "../index.js";
import type { GanttAction, GanttRow, GanttTask, UseGanttOptions } from "./types.js";

export const taskHeight = 28;
export const trackHeight = 40;
export type GanttTaskLayout = Readonly<{ task: GanttTask; left: number; width: number; top: number; lane: number }>;
export type GanttRowLayout = Readonly<{ row: GanttRow; top: number; height: number; tasks: readonly GanttTaskLayout[] }>;

export function validateGantt({ rows, tasks, dependencies = [], view }: UseGanttOptions): void {
  parseDate(view.start);
  parseDate(view.end);
  const rowIds = new Set<string>();
  const taskIds = new Set<string>();
  for (const row of rows) {
    if (!row.id || rowIds.has(row.id)) throw new RangeError(`Row IDs must be nonempty and unique: ${row.id}`);
    rowIds.add(row.id);
  }
  for (const task of tasks) {
    if (!task.id || taskIds.has(task.id)) throw new RangeError(`Task IDs must be nonempty and unique: ${task.id}`);
    if (!rowIds.has(task.rowId)) throw new RangeError(`Unknown row ${task.rowId} for task ${task.id}`);
    parseDate(task.start);
    parseDate(task.end);
    if (task.start > task.end) throw new RangeError(`Task ${task.id} ends before it starts`);
    if (task.deadline !== undefined) parseDate(task.deadline);
    if (task.progress !== undefined && (!Number.isFinite(task.progress) || task.progress < 0 || task.progress > 1)) {
      throw new RangeError(`Task ${task.id} progress must be between 0 and 1`);
    }
    taskIds.add(task.id);
  }
  const links = new Set<string>();
  for (const link of dependencies) {
    if (!taskIds.has(link.from) || !taskIds.has(link.to) || link.from === link.to) {
      throw new RangeError(`Invalid dependency ${link.from} → ${link.to}`);
    }
    const key = JSON.stringify([link.from, link.to]);
    if (links.has(key)) throw new RangeError(`Duplicate dependency ${link.from} → ${link.to}`);
    links.add(key);
  }
}

export function layoutGantt(rows: readonly GanttRow[], tasks: readonly GanttTask[], scale: TimelineScale): GanttRowLayout[] {
  let top = 0;
  const inset = barInset(scale.dayWidth);
  return rows.map((row) => {
    const laneEnds: CalendarDate[] = [];
    const layouts: GanttTaskLayout[] = [];
    const ordered = tasks.filter((task) => task.rowId === row.id).sort((a, b) => a.start.localeCompare(b.start) || a.id.localeCompare(b.id));
    for (const task of ordered) {
      const segment = scale.segments(dateRange(task.start, task.end))[0];
      if (!segment) continue;
      const available = laneEnds.findIndex((end) => end < task.start);
      const lane = available === -1 ? laneEnds.length : available;
      laneEnds[lane] = task.end;
      layouts.push({ task, left: segment.column * scale.dayWidth + inset, width: segment.days.length * scale.dayWidth - 2 * inset, top: top + lane * trackHeight + 6, lane });
    }
    const height = Math.max(1, laneEnds.length) * trackHeight;
    const result = { row, top, height, tasks: layouts };
    top += height;
    return result;
  });
}

const firstDate = parseDate("0001-01-01");
const lastDate = parseDate("9999-12-31");

export function changeTaskDates(task: GanttTask, action: GanttAction, delta: number): Pick<GanttTask, "start" | "end"> {
  const duration = daysBetween(task.start, task.end);
  if (action === "move") {
    const bounded = Math.max(daysBetween(task.start, firstDate), Math.min(daysBetween(task.end, lastDate), delta));
    return { start: addDays(task.start, bounded), end: addDays(task.end, bounded) };
  }
  if (action === "resize-start") {
    return { start: addDays(task.start, Math.max(daysBetween(task.start, firstDate), Math.min(duration, delta))), end: task.end };
  }
  return { start: task.start, end: addDays(task.end, Math.max(-duration, Math.min(daysBetween(task.end, lastDate), delta))) };
}

export function dateAtColumn(scale: TimelineScale, column: number, weekends: ReadonlySet<number>): CalendarDate | undefined {
  const visible = scale.dates[column];
  if (visible) return visible;
  let date = column < 0 ? scale.dates[0] : scale.dates.at(-1);
  if (!date) return undefined;
  let remaining = column < 0 ? -column : column - scale.dates.length + 1;
  const direction = column < 0 ? -1 : 1;
  while (remaining > 0) {
    if ((direction === -1 && date === firstDate) || (direction === 1 && date === lastDate)) return date;
    date = addDays(date, direction);
    if (!weekends.has(new Date(`${date}T00:00:00Z`).getUTCDay())) remaining -= 1;
  }
  return date;
}
