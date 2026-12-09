# Gantt design

The React chart extends the original WBS table-and-timeline arrangement for external use. Its mode is Operate. Preserve compact rows, aligned calendar columns, sticky labels, and blue task bars. No new marketing page or visual identity is needed.

Use a white work surface, quiet gray dividers, dark readable labels, and a blue focus/selection accent. Use the host font with tabular date numerals. Default bars have a small radius. Controls are plain labeled buttons and checkboxes; task geometry carries the information.

All library CSS is scoped under gc- classes. CSS custom properties expose foreground, background, border, accent, muted text, row-label width, and task colors. Custom row/task render callbacks change content while the component retains interaction and accessibility attributes. Native keyboard focus stays visible. At narrow widths the chart scrolls inside its region and keeps row labels visible.

The demo is an integration example with explicit sample data, editable and read-only modes, zoom/weekend controls, selection details, and a compact event log. It is not a marketing site. Verify desktop and mobile layout, empty/loading states, keyboard and pointer input, and two independent charts.
