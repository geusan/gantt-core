# React API

Import components, hooks and their types from `@gantt-core/core/react`. Import the default stylesheet from `@gantt-core/core/styles.css`.

## Data and ownership

| Type | Fields |
| --- | --- |
| `GanttRow` | `id`, `label` |
| `GanttTask` | `id`, `rowId`, `label`, `start`, `end`; optional `progress`, `color`, `deadline`, `disabled` |
| `GanttView` | `start`, `end`, `dayWidth`; optional `hideWeekends`, `weekendDays` |
| `GanttDependency` | `from`, `to` task IDs |

Dates are `CalendarDate` values returned by `parseDate`. Intervals include both endpoints. Progress is a number in `[0, 1]`. IDs must be nonempty and unique within their collection. Rows and dependency endpoints must exist. Invalid inputs throw `RangeError`; use the host application's error boundary to display an error. Dependencies are finish-to-start visual links and do not change dates.

The consumer owns all task data, view and selection. The library owns an active gesture preview and an open context menu. Duplicate IDs, invalid dates, reversed task intervals, invalid progress, self-dependencies, missing endpoints and duplicate dependency links are rejected.

## Gantt props

`rows`, `tasks` and `view` are required.

| Prop | Behavior |
| --- | --- |
| `selectedTaskId`, `onSelectTask(id)` | Controlled selection; omitted callback makes selection inert |
| `onTaskChange(change)` | Enables date editing; update `tasks` to accept a change |
| `onViewChange(view)` | Enables the built-in zoom/weekend controls; update `view` to accept |
| `readOnly` | Disables edits and context actions while preserving selection |
| `allowRowMove` | Opt-in pointer and Alt+Up/Down row relocation; default `false` |
| `canMoveTaskToRow(task, targetRow)` | Optional synchronous guard for a different destination row |
| `autoScroll` | Local viewport edge scrolling during an active drag; default `true`, `false` disables |
| `getContextMenuItems(target)` | Optional consumer action provider for the right-click/keyboard menu |
| `dependencies` | Display links between tasks |
| `locale` | `Intl.DateTimeFormat` locale, default `en-US`; UTC formatting |
| `labels` | Partial override of `GanttLabels`; all default English strings can be replaced |
| `today` | Explicit date to highlight; no implicit server/client clock |
| `loading` | Busy status and disabled date editing |
| `emptyState` | React content for an empty task list |
| `renderRow(row)` | Row label content |
| `renderTask(task)` | Non-interactive content inside the existing task button |
| `className`, `style` | Host styling hooks |

`GanttTaskChange` contains `taskId`, `previous: { start, end, rowId }`, `next: { start, end, rowId }`, `action` and `source`. Action is `move`, `resize-start` or `resize-end`; source is `pointer` or `keyboard`. A click without a date change emits no change. Escape, pointer cancellation, removal or replacement of the active task, a changed view, or a transition to read-only discards the active preview. A consumer that rejects a callback keeps its original data. Async persistence, saving states and error handling are consumer responsibilities.

Move preserves calendar duration. Resize clamps to a one-day minimum. Pointer moves use visible columns and actual calendar dates across hidden weekends. Pointer resize of an off-screen or hidden edge targets the hovered visible date after movement. Keyboard arrows always change one calendar day. The viewport reference accounts for scrolling during a gesture. When `autoScroll` is enabled, a stationary pointer near a visible timeline edge keeps scrolling the attached viewport. Vertical edge scrolling is enabled for row movement. It never scrolls the document. Release, Escape, pointer cancellation, data replacement, read-only changes and unmount stop the loop. A pointer-down without movement does not start scrolling.

With `allowRowMove`, dragging a task body can change its row and dates together. Resizing only changes dates. Alt+Up/Down proposes the adjacent row while preserving dates and retains keyboard focus after the consumer accepts. Offscreen destinations are revealed by scrolling only the attached viewport. A denied adjacent row is not skipped. `canMoveTaskToRow` is evaluated against the latest props at drop; an invalid or outside drop emits no event. No edit callback means no row editing. The change event retains action `move` and includes both previous and next `rowId`. The source task stays mounted during preview, with the candidate row highlighted; accepted data moves and restacks it.

Custom task content must not contain links, buttons, inputs or other interactive elements. The renderer owns task selection, resize controls and accessible names. A custom task background must retain sufficient text contrast.

## Headless useGantt

`useGantt(options)` accepts the data, view, selection, change callbacks and read-only props above. It does not render or import styles.

| Returned value | Meaning |
| --- | --- |
| `scale` | Core date scale with `dates`, `dayWidth`, `width` and coordinate methods |
| `rowLayouts` | Each row, top position, height and task layouts |
| `taskLayouts` | Flat task layouts with `task`, `left`, `width`, `top`, `lane` |
| `totalHeight` | Total row height |
| `viewportRef` | Attach to the scrollable viewport for geometry and scoped scrolling |
| `headerRef`, `labelRef` | Attach to sticky calendar header and row-label element, if present, to exclude overlays from hit testing |
| `getRowProps(rowId)` | Spread on each row's calendar track, excluding its sticky label; registers geometry and context events |
| `dropRowId` | Accepted current drop row or null |
| `contextMenu`, `menuRef` | Current target/items/x/y state and ref for a custom menu container |
| `closeContextMenu(restoreFocus?)` | Close the menu; optional focus restoration to its trigger |
| `selectContextMenuItem(id)` | Invoke the latest enabled action once and close the menu |
| `getTaskProps(taskId, action?)` | Native button props for movement or either resize action |
| `editable(task)` | Whether this task can emit date changes |
| `cancel()` | Discard an active preview |
| `draggingTaskId`, `preview` | Active gesture ID and proposed dates, or null |
| `lastChange` | Last emitted change, suitable for a localized live announcement |

Use `getTaskProps(id)` on the task's positioned button. Use `getTaskProps(id, 'resize-start')` and `getTaskProps(id, 'resize-end')` on separate sibling edge buttons. Render the returned layout so pointer coordinates correspond to its left edge and width. Attach `viewportRef`. For row movement, context menus and edge hit testing, render each row track at the returned height and spread `getRowProps(row.id)` onto it. Track geometry starts at the first calendar column, not at the row label. Attach `headerRef` and `labelRef` to any sticky overlays; omit them for a label-free renderer. Provide accessible labels and keyboard instructions, and preserve the returned event handlers. The hook's buttons provide pointer capture and keyboard events, not visual styles or complete accessibility copy. Selection and view remain controlled by your application.

The example includes a custom renderer that uses the hook without the default chart UI.

## Labels

Text labels are `contextMenu`, `chart`, `rowHeader`, `zoomIn`, `zoomOut`, `hideWeekends`, `empty`, `emptyDates`, `loading` and `keyboardHint`.

Function labels are `task(task)`, `resizeStart(task)`, `resizeEnd(task)`, `deadline(date)`, `dependency(from, to)` and `changed(change)`. Set these for complete localization. `locale` alone does not translate text controls.

## CSS variables

| Variable | Default |
| --- | --- |
| `--gc-background` | `#fff` |
| `--gc-foreground` | `#202938` |
| `--gc-muted` | `#556174` |
| `--gc-border` | `#dbe0e8` |
| `--gc-accent`, `--gc-task-background` | `#2857c8` |
| `--gc-task-foreground` | `#fff` |
| `--gc-weekend-background` | `#f3f5f8` |
| `--gc-today-background` | `#edf3ff` |
| `--gc-focus` | `#163d9c` |
| `--gc-label-width` | `180px`, `120px` below 560px viewport width |

All selectors are scoped to `gc-` classes. The stylesheet does not reset host elements or load fonts. Override variables on your own class attached to the chart. Task height and track placement are currently fixed at 28 and 40 pixels respectively, matching the layout calculations; changing those CSS dimensions alone is unsupported.

## Server rendering and delivery

The ESM package preserves `use client` on its React entry. Root core imports do not require React. React is an optional peer for core-only consumers; consumers importing `/react` must install React 19. ReactDOM 19 is also an optional peer; the default context menu uses its portal support. Consumers importing `/react` must install both React and ReactDOM. Core-only imports require neither.

Server rendering uses explicit date inputs, the default `en-US` locale and `useId` for instance-specific IDs. Hydrate with the same data, locale and component tree. The default UI has native buttons and keyboard controls; it does not claim an ARIA spreadsheet/grid navigation model.

## Context actions

`GanttContextMenuTarget` contains `row`, `task` (or `null` for empty track space), and the clicked visible `date`. `GanttContextMenuItem` contains a unique stable `id`, text `label`, optional `disabled`, and `onSelect(target)`. Supply actions rather than a business-specific menu implementation.

```tsx
<Gantt
	rows={rows}
	tasks={tasks}
	view={view}
	allowRowMove
	canMoveTaskToRow={(task, row) => canAssign(task.id, row.id)}
	getContextMenuItems={(target) => [
		{ id: "inspect", label: "Inspect date", onSelect: ({ date, row }) => inspect(row.id, date) },
		{ id: "edit", label: "Edit task", disabled: target.task === null,
			onSelect: ({ task }) => { if (task) edit(task.id); } },
	]}
/>
```

No menu opens without a provider or when it returns no enabled items; the native browser context menu remains available. Task-specific empty actions do not fall through to row actions. Read-only/loading charts and disabled tasks suppress custom menus. Consumer actions are arbitrary callbacks, so the host still owns permissions and validation.

The default menu supports right-click, ContextMenu/Shift+F10, arrows, Home/End, Enter/Space, Escape and Tab. Keyboard row context uses the first visible date. Escape and action selection restore trigger focus; outside interaction closes without stealing focus. Scrolling or resizing dismisses the menu. Data/view/read-only changes invalidate it. Changes to menu items preserve an enabled focused item or focus the first enabled item, and recalculate viewport placement. Actions are resolved from current props when selected.

The menu is portaled to the document body to escape chart clipping. It copies the chart's computed `--gc-*` variables and font and retains its custom class. CSS selectors that rely on a parent outside the chart will not match the portal; use chart variables or its own class.

Headless consumers render `contextMenu.items` themselves, attach `menuRef`, and call `selectContextMenuItem`. The hook owns dismissal on outside interaction, scroll, and resize; a custom renderer owns its menu roles, keyboard focus/navigation, positioning, and keyboard dismissal.
