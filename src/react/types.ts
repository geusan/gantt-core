import type { CalendarDate, TimelineScaleOptions } from "../index.js";

export type GanttRow = Readonly<{ id: string; label: string }>;
export type GanttTask = Readonly<{
  id: string;
  rowId: string;
  label: string;
  start: CalendarDate;
  end: CalendarDate;
  progress?: number;
  color?: string;
  deadline?: CalendarDate;
  disabled?: boolean;
}>;
export type GanttDependency = Readonly<{ from: string; to: string }>;
export type GanttView = TimelineScaleOptions;
export type GanttAction = "move" | "resize-start" | "resize-end";
export type GanttTaskChange = Readonly<{
  taskId: string;
  previous: Pick<GanttTask, "start" | "end" | "rowId">;
  next: Pick<GanttTask, "start" | "end" | "rowId">;
  action: GanttAction;
  source: "pointer" | "keyboard";
}>;
export type GanttContextMenuTarget = Readonly<{ row: GanttRow; task: GanttTask | null; date: CalendarDate }>;
export type GanttContextMenuItem = Readonly<{
  id: string;
  label: string;
  disabled?: boolean;
  onSelect: (target: GanttContextMenuTarget) => void;
}>;
export type UseGanttOptions = Readonly<{
  rows: readonly GanttRow[];
  tasks: readonly GanttTask[];
  view: GanttView;
  dependencies?: readonly GanttDependency[];
  selectedTaskId?: string | null;
  onSelectTask?: (taskId: string) => void;
  onTaskChange?: (change: GanttTaskChange) => void;
  onViewChange?: (view: GanttView) => void;
  readOnly?: boolean;
  allowRowMove?: boolean;
  canMoveTaskToRow?: (task: GanttTask, targetRow: GanttRow) => boolean;
  autoScroll?: boolean;
  getContextMenuItems?: (target: GanttContextMenuTarget) => readonly GanttContextMenuItem[];
}>;

export type GanttLabels = Readonly<{
  chart: string;
  contextMenu: string;
  rowHeader: string;
  zoomIn: string;
  zoomOut: string;
  hideWeekends: string;
  empty: string;
  emptyDates: string;
  loading: string;
  keyboardHint: string;
  task: (task: GanttTask) => string;
  resizeStart: (task: GanttTask) => string;
  resizeEnd: (task: GanttTask) => string;
  deadline: (date: CalendarDate) => string;
  dependency: (from: GanttTask, to: GanttTask) => string;
  changed: (change: GanttTaskChange) => string;
}>;

export const defaultGanttLabels: GanttLabels = {
  chart: "Schedule",
  contextMenu: "Schedule actions",
  rowHeader: "Resource",
  zoomIn: "Zoom in",
  zoomOut: "Zoom out",
  hideWeekends: "Hide weekends",
  empty: "No tasks in this schedule.",
  emptyDates: "No visible dates in this range.",
  loading: "Loading schedule…",
  keyboardHint: "Use Left and Right arrow keys to move a task by one calendar day. Use the start and end handles to resize. Use Alt+Up and Alt+Down to move between rows when enabled. Use Shift+F10 for available actions. Press Escape to cancel a drag.",
  task: (task) => `${task.label}, ${task.start} to ${task.end}${task.progress === undefined ? "" : `, ${Math.round(task.progress * 100)}% complete`}`,
  resizeStart: (task) => `Resize start of ${task.label}`,
  resizeEnd: (task) => `Resize end of ${task.label}`,
  deadline: (date) => `Deadline ${date}`,
  dependency: (from, to) => `${from.label} must finish before ${to.label}`,
  changed: (change) => `${change.taskId}: ${change.next.start} to ${change.next.end}, ${change.next.rowId}`,
};
