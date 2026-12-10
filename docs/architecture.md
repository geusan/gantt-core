# Gantt core extraction

This repository standardizes the calendar and geometry calculations used by WBS. The original application stays unchanged.

## Boundary

The core owns calendar dates, visible date columns, bar segments, scroll anchors, deadline offsets, and calendar header groups. It has no runtime dependencies and no React, Next.js, DOM, database, or WBS imports.

The consuming application owns scheduling, working hours, holidays that affect allocation, dependencies between tasks, permissions, assignees, status, labels, colors, links, and persistence. Hidden dates change display geometry only.

## Alternatives

1. Extract the existing ScheduleTimeline React component with its Task and Workspace models. This would retain WBS policies and Next.js dependencies in the public API.
2. Extract a framework-independent calculation core, then build a reusable React renderer for external applications. Chosen because date and coordinate calculations already have an independent contract.

## API sketch

- CalendarDate is a validated, branded YYYY-MM-DD string in years 0001 through 9999. Date values have no timezone. UTC arithmetic prevents DST changes from changing column counts.
- parseDate(value: string): CalendarDate. Invalid dates throw RangeError.
- addDays(date: CalendarDate, count: number): CalendarDate. Integer count, bounded calendar years.
- daysBetween(start: CalendarDate, end: CalendarDate): number. Signed calendar-day distance.
- dateRange(start: CalendarDate, end: CalendarDate): CalendarDate[]. Inclusive endpoints; reversed ranges return an empty array.
- createTimelineScale({ start, end, dayWidth, hideWeekends?, weekendDays? }): TimelineScale. Inputs start/end are CalendarDate. dayWidth must be finite and positive. Defaults are visible weekends and Sunday/Saturday weekends. WBS passes hideWeekends: true.
- TimelineScale has readonly dates, dayWidth, width, and methods segments(days), anchorAt(offset), offsetAt(anchor), markerOffset(date). A closure owns its date-to-column map; consumers cannot mutate it.
- segments accepts ascending, unique CalendarDate values, clips off-calendar dates, and returns { column, days }[]. Unsorted or duplicate input throws RangeError rather than silently reordering caller data. Visible adjacent dates merge even across hidden weekends.
- anchorAt returns { date, fraction } or null outside the right edge. Negative offsets clamp to zero. offsetAt preserves fractional position on visible dates and snaps hidden dates to the next visible column. Fractions are finite in [0, 1).
- markerOffset centers visible dates and puts hidden dates at the boundary between neighboring visible dates. Dates outside the range map to its edges.
- barInset(dayWidth) preserves min(3, dayWidth / 5).
- calendarHeaderSpans(dates, { weekStartsOn? }): { months, weeks }. Week starts default to Monday. Groups contain key, from, to, days, year, month; week groups add weekOfMonth. Weeks split at month boundaries, matching WBS. Labels remain application-owned. Dates must be ascending and unique.

## Delivery order

1. Validate this core as an independent ESM package with type declarations, behavior tests, original-source parity, and a packed consumer check.
2. Add headless React interaction and a reusable default renderer. WBS integration is explicitly out of scope.
3. Validate generic rows and tasks, render callbacks, controlled interactions, CSS tokens, and app-provided labels in an external consumer. Keep React as an optional peer dependency for core-only consumers.
4. Set the public package name and license, add a public demo and release CI, and publish the packages after verifying an external consumer.

The package name is provisional and package.json remains private during extraction. No remote repository or registry release is part of this step.

## React contract

The user approved default UI with style and content customization. Keep a single package with additive `./react` and `./styles.css` exports. The existing root export stays framework-independent. An alternative separate workspace package would add release/version coupling without benefiting this initial distribution.

- `GanttRow`: readonly id and label.
- `GanttTask`: readonly id, rowId, label, CalendarDate start/end (inclusive), optional progress (0..1), color, deadline, disabled. Task intervals are calendar days. Overlapping tasks stack within a resource row.
- `GanttDependency`: readonly from/to task IDs; finish-to-start display connectors only, no automatic rescheduling.
- `GanttView`: readonly start/end, dayWidth, optional hideWeekends/weekendDays.
- `UseGanttOptions`: rows, tasks, view, optional dependencies, selectedTaskId, onSelectTask, onTaskChange, onViewChange, readOnly. Task/view/selection data are controlled by the consumer. An active gesture preview and context-menu state belong to the hook.
- `GanttTaskChange`: taskId, previous {start,end,rowId}, next {start,end,rowId}, action (move/resize-start/resize-end), source (pointer/keyboard). No persistence or optimistic data store inside the library.
- `useGantt`: returns scale/layout and interaction bindings used by the default renderer, available to custom renderers. Drag is modeled as idle or active with one owner; Escape/pointer cancellation discards preview. Dragging includes scroll movement and commits at release, never on every pointer move.
- `<Gantt>`: default React renderer of the same hook. Props add locale, labels, today, loading, emptyState, renderRow, renderTask, className/style. Fixed native controls and accessible names remain outside customizable content.
- Row labels and calendar headers remain sticky inside an internally scrollable viewport. Month/day headers, weekends, today, progress, deadline markers, and dependency connectors communicate timeline meaning.
- Pointer move and start/end resize; keyboard arrows move dates, with resize handles accepting arrows. Read-only or disabled tasks emit no date-change events. No callback means no edit capability.
- Every user-facing string is overridable through labels or locale. React entry keeps `use client`; core import never loads React or CSS. Gesture preview preserves original track order to retain pointer capture while tasks overlap; accepted data restacks after commit.

No WBS links, identities, task states, server, Next.js modules, global reset CSS, or remote service are included. Publication remains a later explicit action.

## Generic interaction extension

The December 11 update reuses the existing controlled interaction path for optional row relocation, context commands and viewport edge scrolling. Copying WBS placement menus and scheduler dependencies was rejected. The default renderer and headless consumers share explicit track and sticky-overlay refs.

Row movement defaults off. Its guard receives generic task/row data, and the change event contains rowId and dates. A captured task remains in the source row during preview; only accepted data relocates its DOM node. Keyboard relocation restores focus after acceptance.

Context menu actions are supplied by the host. The hook owns target data and dismissal; the default renderer supplies an accessible, clamped portal. ReactDOM is an optional peer alongside React so root core consumers still have no runtime dependencies.

Auto-scroll runs only for an active gesture in the registered viewport. It uses actual scroll travel for date mapping and does not alter document scrolling or schedule policy. Core date calculations are unchanged.
