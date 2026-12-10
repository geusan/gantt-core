"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ButtonHTMLAttributes, type HTMLAttributes, type RefCallback } from "react";
import { barInset, createTimelineScale, dateRange, daysBetween, type CalendarDate } from "../index.js";
import { changeTaskDates, dateAtColumn, layoutGantt, validateGantt } from "./layout.js";
import { revealElement, rowAtPoint, scrollAtEdge, visibleBounds } from "./geometry.js";
import { useContextMenu } from "./use-context-menu.js";
import type { GanttAction, GanttTask, GanttTaskChange, UseGanttOptions } from "./types.js";

type Gesture = {
  task: GanttTask;
  action: GanttAction;
  pointerId: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  scrollLeft: number;
  scrollTop: number;
  column: number;
  date: CalendarDate;
  next: GanttTaskChange["next"];
  dataKey: string;
  moved: boolean;
  valid: boolean;
};

export function useGantt(options: UseGanttOptions) {
  const { tasks, rows, view } = options;
  const [gesture, setGesture] = useState<Gesture | null>(null);
  const active = useRef<Gesture | null>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLDivElement>(null);
  const tracks = useRef(new Map<string, HTMLDivElement>()).current;
  const geometry = { viewportRef, headerRef, labelRef, tracks };
  const frame = useRef<number | null>(null);
  const suppressClick = useRef(false);
  const taskButtons = useRef(new Map<string, HTMLButtonElement>()).current;
  const pendingFocus = useRef<{ taskId: string; rowId: string } | null>(null);
  const [lastChange, setLastChange] = useState<GanttTaskChange | null>(null);
  const dataKey = JSON.stringify({ rows, tasks, view, readOnly: Boolean(options.readOnly), allowRowMove: Boolean(options.allowRowMove) });
  const scale = useMemo(() => createTimelineScale(view), [view]);
  useMemo(() => validateGantt(options), [rows, tasks, options.dependencies, view]);
  const menu = useContextMenu(options, scale, geometry, dataKey);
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

  const stopScrolling = useCallback(() => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
  }, []);
  const cancel = useCallback(() => {
    active.current = null;
    stopScrolling();
    setGesture(null);
  }, [stopScrolling]);

  function editable(task: GanttTask) {
    return !options.readOnly && !task.disabled && Boolean(options.onTaskChange);
  }
  function canMoveTo(task: GanttTask, rowId: string) {
    if (rowId === task.rowId) return true;
    const row = rows.find((item) => item.id === rowId);
    return Boolean(options.allowRowMove && row && (options.canMoveTaskToRow?.(task, row) ?? true));
  }

  useLayoutEffect(() => {
    const current = active.current;
    if (current && (current.dataKey !== dataKey || !options.onTaskChange)) cancel();
  }, [dataKey, options.onTaskChange, cancel]);
  useLayoutEffect(() => {
    const pending = pendingFocus.current;
    if (!pending) return;
    const task = tasks.find((task) => task.id === pending.taskId);
    if (!task) pendingFocus.current = null;
    else if (task.rowId === pending.rowId) {
      const button = taskButtons.get(`${task.id}:move`);
      if (button) {
        button.focus({ preventScroll: true });
        revealElement(geometry, button);
      }
      pendingFocus.current = null;
    }
  }, [tasks, taskButtons]);
  useEffect(() => () => { active.current = null; stopScrolling(); }, [stopScrolling]);
  useEffect(() => {
    if (!gesture) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); cancel(); }
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [Boolean(gesture), cancel]);

  function emit(task: GanttTask, action: GanttAction, next: GanttTaskChange["next"], source: GanttTaskChange["source"]) {
    if (!editable(task) || !canMoveTo(task, next.rowId) || (next.start === task.start && next.end === task.end && next.rowId === task.rowId)) return;
    const change: GanttTaskChange = { taskId: task.id, previous: { start: task.start, end: task.end, rowId: task.rowId }, next, action, source };
    if (source === "keyboard" && next.rowId !== task.rowId) pendingFocus.current = { taskId: task.id, rowId: next.rowId };
    options.onTaskChange?.(change);
    setLastChange(change);
  }

  function update(x: number, y: number) {
    const current = active.current;
    if (!current || current.dataKey !== dataKey) return;
    const dx = x - current.startX + (viewportRef.current?.scrollLeft ?? 0) - current.scrollLeft;
    const dy = y - current.startY + (viewportRef.current?.scrollTop ?? 0) - current.scrollTop;
    const moved = current.moved || Math.hypot(dx, dy) >= 5;
    if (moved) suppressClick.current = true;
    const column = current.column + Math.round(dx / scale.dayWidth);
    const weekends = new Set<number>(view.hideWeekends ? view.weekendDays ?? [0, 6] : []);
    const date = dateAtColumn(scale, column, weekends);
    if (!date) return;
    const origin = current.action === "move" ? current.date : current.action === "resize-start" ? current.task.start : current.task.end;
    const dates = column === current.column
      ? { start: current.task.start, end: current.task.end }
      : changeTaskDates(current.task, current.action, daysBetween(origin, date));
    const bounds = visibleBounds(geometry);
    const inside = Boolean(bounds && x >= bounds.left && x < bounds.right && y >= bounds.top && y < bounds.bottom);
    const targetRow = current.action === "move" && options.allowRowMove ? rowAtPoint(geometry, x, y) : current.task.rowId;
    const valid = inside && targetRow !== null && canMoveTo(current.task, targetRow);
    const next = { ...dates, rowId: valid && targetRow ? targetRow : current.task.rowId };
    const value = { ...current, x, y, moved, valid, next };
    active.current = value;
    setGesture(value);
  }

  const tickRef = useRef<(elapsed: number) => boolean>(() => false);
  useLayoutEffect(() => {
    tickRef.current = (elapsed) => {
      const current = active.current;
      if (!current?.moved || current.dataKey !== dataKey || options.autoScroll === false || !editable(current.task)) return false;
      const changed = scrollAtEdge(geometry, current.x, current.y, current.action === "move" && Boolean(options.allowRowMove), elapsed);
      if (changed) update(current.x, current.y);
      return changed;
    };
  });
  function startScrolling() {
    if (frame.current !== null || options.autoScroll === false) return;
    let previous = performance.now() - 16;
    const tick = (now: number) => {
      frame.current = null;
      const changed = tickRef.current(now - previous);
      previous = now;
      if (changed && active.current) frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  }

  function getRowProps(rowId: string): HTMLAttributes<HTMLDivElement> & { ref: RefCallback<HTMLDivElement> } {
    if (!rows.some((row) => row.id === rowId)) throw new RangeError(`Unknown row ${rowId}`);
    return {
      ref: (element) => { if (element) tracks.set(rowId, element); else tracks.delete(rowId); },
      tabIndex: options.getContextMenuItems && !options.readOnly ? 0 : undefined,
      ...menu.contextProps(rowId),
    };
  }

  function getTaskProps(taskId: string, action: GanttAction = "move"): ButtonHTMLAttributes<HTMLButtonElement> & { ref: RefCallback<HTMLButtonElement> } {
    const task = tasks.find((item) => item.id === taskId);
    if (!task) throw new RangeError(`Unknown task ${taskId}`);
    const context = menu.contextProps(task.rowId, task.id);
    return {
      ref: (element) => { const key = `${taskId}:${action}`; if (element) taskButtons.set(key, element); else taskButtons.delete(key); },
      type: "button",
      disabled: task.disabled ?? false,
      "aria-pressed": action === "move" ? options.selectedTaskId === taskId : undefined,
      onContextMenu: context.onContextMenu,
      onClick: (event) => { if (event.detail === 0 || !suppressClick.current) options.onSelectTask?.(taskId); },
      onKeyDown: (event) => {
        context.onKeyDown(event);
        if (event.defaultPrevented || !editable(task) || active.current) return;
        if (action === "move" && event.altKey && (event.key === "ArrowUp" || event.key === "ArrowDown") && options.allowRowMove) {
          event.preventDefault();
          const row = rows[rows.findIndex((row) => row.id === task.rowId) + (event.key === "ArrowDown" ? 1 : -1)];
          if (row) emit(task, action, { start: task.start, end: task.end, rowId: row.id }, "keyboard");
        } else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
          event.preventDefault();
          emit(task, action, { ...changeTaskDates(task, action, event.key === "ArrowRight" ? 1 : -1), rowId: task.rowId }, "keyboard");
        }
      },
      onPointerDown: (event) => {
        suppressClick.current = false;
        if (!editable(task) || event.button !== 0 || !event.isPrimary || active.current) return;
        const layout = taskLayouts.find((item) => item.task.id === taskId);
        if (!layout) return;
        const column = action === "resize-start" ? Math.floor(layout.left / scale.dayWidth)
          : action === "resize-end" ? Math.floor((layout.left + layout.width) / scale.dayWidth)
            : Math.floor((layout.left + event.clientX - event.currentTarget.getBoundingClientRect().left) / scale.dayWidth);
        const date = scale.dates[column];
        if (!date) return;
        menu.closeContextMenu();
        event.currentTarget.setPointerCapture(event.pointerId);
        const nextGesture: Gesture = { task, action, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, x: event.clientX, y: event.clientY, scrollLeft: viewportRef.current?.scrollLeft ?? 0, scrollTop: viewportRef.current?.scrollTop ?? 0, column, date, next: { start: task.start, end: task.end, rowId: task.rowId }, dataKey, moved: false, valid: true };
        active.current = nextGesture;
        setGesture(nextGesture);
      },
      onPointerMove: (event) => {
        if (active.current?.pointerId !== event.pointerId) return;
        update(event.clientX, event.clientY);
        if (active.current?.moved) startScrolling();
      },
      onPointerUp: (event) => {
        if (active.current?.pointerId !== event.pointerId) return;
        update(event.clientX, event.clientY);
        const current = active.current;
        cancel();
        if (current?.moved && current.valid && current.dataKey === dataKey) emit(task, current.action, current.next, "pointer");
      },
      onPointerCancel: cancel,
      onLostPointerCapture: cancel,
    };
  }

  return { scale, rowLayouts, taskLayouts, totalHeight, viewportRef, headerRef, labelRef, getRowProps, getTaskProps, cancel, editable, preview: gesture?.next ?? null, draggingTaskId: gesture?.moved ? gesture.task.id : null, dropRowId: gesture?.moved && gesture.valid ? gesture.next.rowId : null, lastChange, contextMenu: menu.contextMenu, menuRef: menu.menuRef, closeContextMenu: menu.closeContextMenu, selectContextMenuItem: menu.selectContextMenuItem };
}
