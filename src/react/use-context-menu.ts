"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import type { CalendarDate, TimelineScale } from "../index.js";
import { dateAtPoint, visibleBounds, type GanttGeometry } from "./geometry.js";
import type { GanttContextMenuTarget, UseGanttOptions } from "./types.js";

type OpenMenu = {
  rowId: string;
  taskId: string | null;
  date: CalendarDate;
  x: number;
  y: number;
  trigger: HTMLElement;
  dataKey: string;
  trackLeft: number;
  trackTop: number;
};

export function useContextMenu(options: UseGanttOptions, scale: TimelineScale, geometry: GanttGeometry, dataKey: string) {
  const [open, setOpen] = useState<OpenMenu | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const openRef = useRef<OpenMenu | null>(null);
  const row = open && options.rows.find((item) => item.id === open.rowId);
  const task = open?.taskId ? options.tasks.find((item) => item.id === open.taskId) : null;
  const target: GanttContextMenuTarget | null = open && row && (!open.taskId || task) && !task?.disabled && !options.readOnly && open.dataKey === dataKey
    ? { row, task: task ?? null, date: open.date } : null;
  const items = target ? options.getContextMenuItems?.(target) ?? [] : [];
  const contextMenu = open && target && items.some((item) => !item.disabled)
    ? { target, items, x: open.x, y: open.y } : null;

  function closeContextMenu(restoreFocus = false) {
    const trigger = openRef.current?.trigger;
    openRef.current = null;
    setOpen(null);
    if (restoreFocus && trigger?.isConnected) trigger.focus({ preventScroll: true });
  }

  useEffect(() => {
    if (open && !contextMenu) closeContextMenu();
  }, [open, Boolean(contextMenu)]);

  useEffect(() => {
    if (!open) return;
    const outside = (event: Event) => {
      if (event.target instanceof Node && menuRef.current?.contains(event.target)) return;
      closeContextMenu();
    };
    const scroll = (event: Event) => {
      if (event.target instanceof Node && menuRef.current?.contains(event.target)) return;
      const rect = geometry.tracks.get(open.rowId)?.getBoundingClientRect();
      if (!rect || rect.left !== open.trackLeft || rect.top !== open.trackTop) closeContextMenu();
    };
    document.addEventListener("pointerdown", outside, true);
    window.addEventListener("scroll", scroll, true);
    window.addEventListener("resize", outside);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("scroll", scroll, true);
      window.removeEventListener("resize", outside);
    };
  }, [open]);

  function openMenu(rowId: string, taskId: string | null, x: number, y: number, date: CalendarDate | undefined, trigger: HTMLElement) {
    if (!date || options.readOnly) return false;
    const row = options.rows.find((item) => item.id === rowId);
    const task = taskId ? options.tasks.find((item) => item.id === taskId) : null;
    if (!row || (taskId && !task) || task?.disabled) return false;
    const target = { row, task: task ?? null, date };
    if (!options.getContextMenuItems?.(target).some((item) => !item.disabled)) return false;
    const rect = geometry.tracks.get(rowId)?.getBoundingClientRect();
    if (!rect) return false;
    const next = { rowId, taskId, x, y, date, trigger, dataKey, trackLeft: rect.left, trackTop: rect.top };
    openRef.current = next;
    setOpen(next);
    return true;
  }

  function contextProps(rowId: string, taskId: string | null = null) {
    return {
      onContextMenu(event: MouseEvent<HTMLElement>) {
        if (taskId !== null) event.stopPropagation();
        const bounds = visibleBounds(geometry);
        if (!bounds || event.clientX < bounds.left || event.clientX >= bounds.right || event.clientY < bounds.top || event.clientY >= bounds.bottom) return;
        if (openMenu(rowId, taskId, event.clientX, event.clientY, dateAtPoint(geometry, scale, rowId, event.clientX), event.currentTarget)) {
          event.preventDefault();
          event.stopPropagation();
        }
      },
      onKeyDown(event: KeyboardEvent<HTMLElement>) {
        if (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10")) return;
        if (taskId !== null) event.stopPropagation();
        const bounds = visibleBounds(geometry);
        const rect = event.currentTarget.getBoundingClientRect();
        if (!bounds) return;
        const x = Math.max(bounds.left, Math.min(bounds.right - 1, rect.left + 4));
        const y = Math.max(bounds.top, Math.min(bounds.bottom - 1, rect.bottom));
        if (openMenu(rowId, taskId, x, y, dateAtPoint(geometry, scale, rowId, x), event.currentTarget)) {
          event.preventDefault();
          event.stopPropagation();
        }
      },
    };
  }

  function selectContextMenuItem(id: string) {
    if (!contextMenu || !openRef.current || openRef.current !== open) return;
    const item = contextMenu.items.find((item) => item.id === id);
    if (!item || item.disabled) return;
    const currentTarget = contextMenu.target;
    closeContextMenu(true);
    item.onSelect(currentTarget);
  }

  return { contextMenu, menuRef, closeContextMenu, selectContextMenuItem, contextProps };
}
