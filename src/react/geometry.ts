import type { RefObject } from "react";
import type { CalendarDate, TimelineScale } from "../index.js";

export type GanttGeometry = {
  viewportRef: RefObject<HTMLDivElement | null>;
  headerRef: RefObject<HTMLDivElement | null>;
  labelRef: RefObject<HTMLDivElement | null>;
  tracks: Map<string, HTMLDivElement>;
};

export function visibleBounds(geometry: GanttGeometry) {
  const viewport = geometry.viewportRef.current;
  if (!viewport) return null;
  const rect = viewport.getBoundingClientRect();
  const track = geometry.tracks.values().next().value?.getBoundingClientRect();
  return {
    left: Math.max(0, rect.left + (geometry.labelRef.current?.getBoundingClientRect().width ?? 0)),
    right: Math.min(window.innerWidth, rect.left + viewport.clientWidth, track?.right ?? Infinity),
    top: Math.max(0, rect.top + (geometry.headerRef.current?.getBoundingClientRect().height ?? 0)),
    bottom: Math.min(window.innerHeight, rect.top + viewport.clientHeight),
  };
}

export function rowAtPoint(geometry: GanttGeometry, x: number, y: number): string | null {
  const bounds = visibleBounds(geometry);
  if (!bounds || x < bounds.left || x >= bounds.right || y < bounds.top || y >= bounds.bottom) return null;
  for (const [id, element] of geometry.tracks) {
    const rect = element.getBoundingClientRect();
    if (x >= rect.left && x < rect.right && y >= rect.top && y < rect.bottom) return id;
  }
  return null;
}

export function dateAtPoint(geometry: GanttGeometry, scale: TimelineScale, rowId: string, x: number): CalendarDate | undefined {
  const rect = geometry.tracks.get(rowId)?.getBoundingClientRect();
  return rect ? scale.dates[Math.floor((x - rect.left) / scale.dayWidth)] : undefined;
}

export function scrollAtEdge(geometry: GanttGeometry, x: number, y: number, vertical: boolean, elapsed: number): boolean {
  const viewport = geometry.viewportRef.current;
  const bounds = visibleBounds(geometry);
  if (!viewport || !bounds || x < bounds.left || x > bounds.right || y < bounds.top || y > bounds.bottom) return false;
  const speed = (point: number, start: number, end: number) => {
    const threshold = Math.min(32, (end - start) / 3);
    if (threshold <= 0) return 0;
    if (point < start + threshold) return -(1 - (point - start) / threshold);
    if (point > end - threshold) return 1 - (end - point) / threshold;
    return 0;
  };
  const left = viewport.scrollLeft;
  const top = viewport.scrollTop;
  viewport.scrollLeft += speed(x, bounds.left, bounds.right) * Math.min(elapsed, 32) * .65;
  if (vertical) viewport.scrollTop += speed(y, bounds.top, bounds.bottom) * Math.min(elapsed, 32) * .65;
  return viewport.scrollLeft !== left || viewport.scrollTop !== top;
}

export function revealElement(geometry: GanttGeometry, element: HTMLElement): void {
  const viewport = geometry.viewportRef.current;
  const bounds = visibleBounds(geometry);
  if (!viewport || !bounds) return;
  const rect = element.getBoundingClientRect();
  if (rect.left < bounds.left) viewport.scrollLeft += rect.left - bounds.left;
  else if (rect.right > bounds.right) viewport.scrollLeft += rect.right - bounds.right;
  if (rect.top < bounds.top) viewport.scrollTop += rect.top - bounds.top;
  else if (rect.bottom > bounds.bottom) viewport.scrollTop += rect.bottom - bounds.bottom;
}
