"use client";

import { useEffect, useMemo, useRef, useState, type ButtonHTMLAttributes, type PointerEvent } from "react";
import { barInset, createTimelineScale, dateRange, daysBetween, type CalendarDate } from "../index.js";
import { changeTaskDates, dateAtColumn, layoutGantt, validateGantt } from "./layout.js";
import type { GanttAction, GanttTask, GanttTaskChange, UseGanttOptions } from "./types.js";

type Gesture = {
  task: GanttTask;
  action: GanttAction;
  pointerId: number;
  clientX: number;
  scrollLeft: number;
  column: number;
  date: CalendarDate;
  next: Pick<GanttTask, "start" | "end">;
  viewKey: string;
};

export function useGantt(options: UseGanttOptions) {
  const { tasks, rows, view } = options;
  const [gesture, setGesture] = useState<Gesture | null>(null);
  const active = useRef<Gesture | null>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const [lastChange, setLastChange] = useState<GanttTaskChange | null>(null);
  const viewKey = JSON.stringify(view);
  const scale = useMemo(() => createTimelineScale(view), [view]);
  useMemo(() => validateGantt(options), [rows, tasks, options.dependencies, view]);
  const rowLayouts = layoutGantt(rows, tasks, scale).map((row) => ({
    ...row,
    tasks: row.tasks.map((layout) => {
      if (!gesture || layout.task.id !== gesture.task.id) return layout;
      const task = { ...layout.task, ...gesture.next };
      const segment = scale.segments(dateRange(task.start, task.end))[0];
      const inset = barInset(scale.dayWidth);
      return { ...layout, task, left: segment ? segment.column * scale.dayWidth + inset : scale.markerOffset(task.start), width: segment ? segment.days.length * scale.dayWidth - 2 * inset : 1 };
    }),
  }));
  const taskLayouts = rowLayouts.flatMap((row) => row.tasks);
  const totalHeight = rowLayouts.reduce((sum, row) => sum + row.height, 0);

  function cancel() {
    active.current = null;
    setGesture(null);
  }

  function editable(task: GanttTask) {
    return !options.readOnly && !task.disabled && Boolean(options.onTaskChange);
  }

  useEffect(() => {
    const current = active.current;
    if (!current) return;
    const task = tasks.find((item) => item.id === current.task.id);
    if (!task || task.start !== current.task.start || task.end !== current.task.end || task.disabled || options.readOnly || !options.onTaskChange || current.viewKey !== viewKey) {
      active.current = null;
      setGesture(null);
    }
  }, [tasks, options.readOnly, options.onTaskChange, viewKey]);

  useEffect(() => {
    if (!gesture) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        active.current = null;
        setGesture(null);
      }
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [Boolean(gesture)]);

  function emit(task: GanttTask, action: GanttAction, next: Pick<GanttTask, "start" | "end">, source: GanttTaskChange["source"]) {
    if (!editable(task) || (next.start === task.start && next.end === task.end)) return;
    const change: GanttTaskChange = { taskId: task.id, previous: { start: task.start, end: task.end }, next, action, source };
    options.onTaskChange?.(change);
    setLastChange(change);
  }

  function update(event: PointerEvent<HTMLButtonElement>) {
    const current = active.current;
    if (!current || current.pointerId !== event.pointerId) return;
    const dx = event.clientX - current.clientX + (viewportRef.current?.scrollLeft ?? 0) - current.scrollLeft;
    const column = current.column + Math.round(dx / scale.dayWidth);
    const weekends = new Set<number>(view.hideWeekends ? view.weekendDays ?? [0, 6] : []);
    const date = dateAtColumn(scale, column, weekends);
    if (!date) return;
    const origin = current.action === "move" ? current.date : current.action === "resize-start" ? current.task.start : current.task.end;
    const next = column === current.column
      ? { start: current.task.start, end: current.task.end }
      : changeTaskDates(current.task, current.action, daysBetween(origin, date));
    const nextGesture = { ...current, next };
    active.current = nextGesture;
    setGesture(nextGesture);
  }

  function getTaskProps(taskId: string, action: GanttAction = "move"): ButtonHTMLAttributes<HTMLButtonElement> {
    const task = tasks.find((item) => item.id === taskId);
    if (!task) throw new RangeError(`Unknown task ${taskId}`);
    return {
      type: "button",
      disabled: task.disabled ?? false,
      "aria-pressed": action === "move" ? options.selectedTaskId === taskId : undefined,
      onClick: () => options.onSelectTask?.(taskId),
      onKeyDown: (event) => {
        if (!editable(task) || active.current || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
        event.preventDefault();
        emit(task, action, changeTaskDates(task, action, event.key === "ArrowRight" ? 1 : -1), "keyboard");
      },
      onPointerDown: (event) => {
        if (!editable(task) || event.button !== 0 || !event.isPrimary || active.current) return;
        const layout = taskLayouts.find((item) => item.task.id === taskId);
        if (!layout) return;
        const column = action === "resize-start"
          ? Math.floor(layout.left / scale.dayWidth)
          : action === "resize-end"
            ? Math.floor((layout.left + layout.width) / scale.dayWidth)
            : Math.floor((layout.left + event.clientX - event.currentTarget.getBoundingClientRect().left) / scale.dayWidth);
        const date = scale.dates[column];
        if (!date) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        const nextGesture = { task, action, pointerId: event.pointerId, clientX: event.clientX, scrollLeft: viewportRef.current?.scrollLeft ?? 0, column, date, next: { start: task.start, end: task.end }, viewKey };
        active.current = nextGesture;
        setGesture(nextGesture);
      },
      onPointerMove: update,
      onPointerUp: (event) => {
        update(event);
        const current = active.current;
        if (!current || current.pointerId !== event.pointerId) return;
        cancel();
        emit(task, current.action, current.next, "pointer");
      },
      onPointerCancel: cancel,
      onLostPointerCapture: cancel,
    };
  }

  return { scale, rowLayouts, taskLayouts, totalHeight, viewportRef, getTaskProps, cancel, editable, preview: gesture?.next ?? null, draggingTaskId: gesture?.task.id ?? null, lastChange };
}
