"use client";

import { useId, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { calendarHeaderSpans, type TimelineAnchor, type CalendarDate } from "../index.js";
import { taskHeight, trackHeight } from "./layout.js";
import { ContextMenu } from "./context-menu.js";
import { useGantt } from "./use-gantt.js";
import { defaultGanttLabels, type GanttLabels, type GanttRow, type GanttTask, type UseGanttOptions } from "./types.js";

export type GanttProps = UseGanttOptions & Readonly<{
  locale?: string;
  labels?: Partial<GanttLabels>;
  today?: CalendarDate;
  loading?: boolean;
  emptyState?: ReactNode;
  renderRow?: (row: GanttRow) => ReactNode;
  renderTask?: (task: GanttTask) => ReactNode;
  className?: string;
  style?: CSSProperties;
}>;

export function Gantt(props: GanttProps) {
  const { view, rows, tasks, dependencies = [], locale = "en-US", today, loading = false, renderRow, renderTask, className = "", style, onViewChange } = props;
  const labels = { ...defaultGanttLabels, ...props.labels };
  const gantt = useGantt({ ...props, readOnly: loading || Boolean(props.readOnly) });
  const { scale, rowLayouts, taskLayouts, totalHeight } = gantt;
  const rootRef = useRef<HTMLElement>(null);
  const id = useId();
  const hintId = `${id}-hint`;
  const arrowId = `${id}-arrow`;
  const monthFormat = new Intl.DateTimeFormat(locale, { year: "numeric", month: "long", timeZone: "UTC" });
  const dayFormat = new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" });
  const dateFormat = new Intl.DateTimeFormat(locale, { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
  const asDate = (date: string) => new Date(`${date}T00:00:00Z`);
  const { months } = calendarHeaderSpans(scale.dates);
  const weekends = new Set<number>(view.weekendDays ?? [0, 6]);
  const empty = tasks.length === 0 || rows.length === 0;
  const chartStyle: CSSProperties & Record<"--gc-timeline-width", string> = { ...style, "--gc-timeline-width": `${scale.width}px` };

  const pendingAnchor = useRef<{ viewKey: string; fromKey: string; anchor: TimelineAnchor } | null>(null);
  useLayoutEffect(() => {
    const pending = pendingAnchor.current;
    if (pending && pending.viewKey === JSON.stringify(view)) {
      if (gantt.viewportRef.current) gantt.viewportRef.current.scrollLeft = scale.offsetAt(pending.anchor);
      pendingAnchor.current = null;
    } else if (pending && pending.fromKey !== JSON.stringify(view)) {
      pendingAnchor.current = null;
    }
  }, [view, scale, gantt.viewportRef]);

  function changeView(next: typeof view) {
    const anchor = scale.anchorAt(gantt.viewportRef.current?.scrollLeft ?? 0);
    pendingAnchor.current = anchor ? { viewKey: JSON.stringify(next), fromKey: JSON.stringify(view), anchor } : null;
    onViewChange?.(next);
  }

  return (
    <section ref={rootRef} className={`gc-gantt ${className}`} style={chartStyle} aria-label={labels.chart} aria-busy={loading}>
      <div className="gc-toolbar">
        <span className="gc-range">{dateFormat.format(asDate(view.start))} – {dateFormat.format(asDate(view.end))}</span>
        {onViewChange && <div className="gc-controls">
          <label className="gc-weekend-toggle"><input type="checkbox" checked={view.hideWeekends ?? false} onChange={(event) => changeView({ ...view, hideWeekends: event.target.checked })} />{labels.hideWeekends}</label>
          <button type="button" disabled={view.dayWidth <= 16} onClick={() => changeView({ ...view, dayWidth: Math.max(16, view.dayWidth - 12) })}>{labels.zoomOut}</button>
          <button type="button" disabled={view.dayWidth >= 96} onClick={() => changeView({ ...view, dayWidth: Math.min(96, view.dayWidth + 12) })}>{labels.zoomIn}</button>
        </div>}
      </div>
      <p id={hintId} className="gc-sr-only">{labels.keyboardHint}</p>
      <div className="gc-status" role="status" aria-live="polite">{loading ? labels.loading : !scale.dates.length ? labels.emptyDates : empty ? props.emptyState ?? labels.empty : null}</div>
      <div className="gc-viewport" ref={gantt.viewportRef} tabIndex={0} aria-label={labels.chart}>
        <div className="gc-grid">
          <div className="gc-header" ref={gantt.headerRef}>
            <div className="gc-corner" ref={gantt.labelRef}>{labels.rowHeader}</div>
            <div className="gc-months">{months.map((month) => <div key={month.key} style={{ width: month.days * scale.dayWidth }} title={monthFormat.format(asDate(month.from))}>{monthFormat.format(asDate(month.from))}</div>)}</div>
            <div className="gc-days">{scale.dates.map((date) => <div key={date} className="gc-day" style={{ width: scale.dayWidth }} data-weekend={weekends.has(asDate(date).getUTCDay()) || undefined} data-today={date === today || undefined} title={dateFormat.format(asDate(date))}>
              <time dateTime={date} aria-current={date === today ? "date" : undefined}>{Number(date.slice(8))}</time>
              {scale.dayWidth >= 36 && <span>{dayFormat.format(asDate(date))}</span>}
            </div>)}</div>
          </div>
          <div className="gc-body">
            <div className="gc-columns" aria-hidden="true">{scale.dates.map((date) => <div key={date} style={{ width: scale.dayWidth }} data-weekend={weekends.has(asDate(date).getUTCDay()) || undefined} data-today={date === today || undefined} />)}</div>
            {rowLayouts.map(({ row, height, tasks: layouts }) => <div key={row.id} className="gc-row" style={{ height }} data-row-id={row.id} data-drop-target={gantt.dropRowId === row.id && gantt.draggingTaskId !== null || undefined}>
              <div className="gc-row-label" title={row.label}>{renderRow ? renderRow(row) : row.label}</div>
              <div className="gc-track" {...gantt.getRowProps(row.id)} aria-label={row.label}>
                {layouts.map(({ task, left, width, lane }) => <div key={task.id} className="gc-task-wrap" data-task-id={task.id} data-selected={props.selectedTaskId === task.id || undefined} data-dragging={gantt.draggingTaskId === task.id || undefined} style={{ left, width, top: lane * trackHeight + 6, height: taskHeight }}>
                  <button {...gantt.getTaskProps(task.id)} className="gc-task" aria-label={labels.task(task)} aria-describedby={hintId} data-editable={gantt.editable(task) || undefined} style={task.color ? { backgroundColor: task.color } : undefined} title={labels.task(task)}>
                    {task.progress !== undefined && <span className="gc-progress" aria-hidden="true" style={{ width: `${task.progress * 100}%` }} />}
                    <span className="gc-task-content">{renderTask ? renderTask(task) : task.label}</span>
                  </button>
                  {gantt.editable(task) && <>
                    <button {...gantt.getTaskProps(task.id, "resize-start")} className="gc-resize gc-resize-start" aria-label={labels.resizeStart(task)} aria-describedby={hintId} />
                    <button {...gantt.getTaskProps(task.id, "resize-end")} className="gc-resize gc-resize-end" aria-label={labels.resizeEnd(task)} aria-describedby={hintId} />
                  </>}
                </div>)}
                {layouts.filter(({ task }) => task.deadline && task.deadline >= view.start && task.deadline <= view.end).map(({ task, lane }) => task.deadline ? <time key={task.id} className="gc-deadline" dateTime={task.deadline} aria-label={labels.deadline(task.deadline)} title={labels.deadline(task.deadline)} style={{ left: scale.markerOffset(task.deadline), top: lane * trackHeight + 3 }} /> : null)}
              </div>
            </div>)}
            {dependencies.length > 0 && <svg className="gc-dependencies" width={scale.width} height={totalHeight} aria-hidden="true">
              <defs><marker id={arrowId} markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M 0 0 L 6 3 L 0 6 z" /></marker></defs>
              {dependencies.map((link) => {
                const from = taskLayouts.find(({ task }) => task.id === link.from);
                const to = taskLayouts.find(({ task }) => task.id === link.to);
                if (!from || !to) return null;
                const x1 = from.left + from.width;
                const y1 = from.top + taskHeight / 2;
                const x2 = to.left;
                const y2 = to.top + taskHeight / 2;
                const elbow = x1 + 10;
                const path = x2 > elbow ? `M ${x1} ${y1} H ${elbow} V ${y2} H ${x2 - 2}` : `M ${x1} ${y1} H ${elbow} V ${y1 + 20} H ${x2 - 10} V ${y2} H ${x2 - 2}`;
                return <path key={JSON.stringify([link.from, link.to])} d={path} markerEnd={`url(#${arrowId})`} />;
              })}
            </svg>}
          </div>
        </div>
      </div>
      {gantt.contextMenu && <ContextMenu themeRef={rootRef} menu={gantt.contextMenu} menuRef={gantt.menuRef} label={labels.contextMenu} className={className} close={gantt.closeContextMenu} select={gantt.selectContextMenuItem} />}
      {dependencies.length > 0 && <ul className="gc-sr-only">{dependencies.map((link) => {
        const from = tasks.find((task) => task.id === link.from);
        const to = tasks.find((task) => task.id === link.to);
        return from && to ? <li key={JSON.stringify([link.from, link.to])}>{labels.dependency(from, to)}</li> : null;
      })}</ul>}
      <div className="gc-sr-only" role="status" aria-live="polite">{gantt.lastChange ? labels.changed(gantt.lastChange) : ""}</div>
    </section>
  );
}
