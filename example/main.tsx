import { Component, StrictMode, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { parseDate } from "@gantt-core/core";
import { Gantt, useGantt, type GanttTask, type GanttTaskChange, type GanttView } from "@gantt-core/core/react";
import "@gantt-core/core/styles.css";
import "./style.css";

const rows = [{ id: "design", label: "Design" }, { id: "engineering", label: "Engineering" }, { id: "release", label: "Release" }];
const initialTasks: GanttTask[] = [
  { id: "research", rowId: "design", label: "Research", start: parseDate("2026-12-02"), end: parseDate("2026-12-04"), progress: 1 },
  { id: "prototype", rowId: "design", label: "Prototype", start: parseDate("2026-12-04"), end: parseDate("2026-12-08"), progress: .45, deadline: parseDate("2026-12-09") },
  { id: "build", rowId: "engineering", label: "Build", start: parseDate("2026-12-07"), end: parseDate("2026-12-14"), progress: .25, color: "#32695a" },
  { id: "review", rowId: "release", label: "Review", start: parseDate("2026-12-15"), end: parseDate("2026-12-17"), progress: 0, color: "#6a4bb0" },
  { id: "locked", rowId: "release", label: "Locked milestone", start: parseDate("2026-12-18"), end: parseDate("2026-12-18"), disabled: true, color: "#5a6474" },
];
const initialView: GanttView = { start: parseDate("2026-12-01"), end: parseDate("2026-12-21"), dayWidth: 48, hideWeekends: true };
const dependencies = [{ from: "research", to: "build" }, { from: "build", to: "review" }];

class ErrorBoundary extends Component<{ children: ReactNode }, { error: string | null }> {
  state: { error: string | null } = { error: null };
  static getDerivedStateFromError(error: Error) { return { error: error.message }; }
  render() { return this.state.error ? <p role="alert">Invalid schedule: {this.state.error}</p> : this.props.children; }
}

function HeadlessExample() {
  const [tasks, setTasks] = useState(initialTasks.slice(0, 1));
  const api = useGantt({ rows: rows.slice(0, 1), tasks, view: initialView, onTaskChange: (change) => setTasks((current) => current.map((task) => task.id === change.taskId ? { ...task, ...change.next } : task)) });
  return <section aria-label="Headless example"><h2>Custom renderer with useGantt</h2><div ref={api.viewportRef} style={{ overflow: "auto", border: "1px solid #dbe0e8" }}><div style={{ width: api.scale.width, height: api.totalHeight, position: "relative" }}>{api.taskLayouts.map(({ task, left, width, top }) => <button key={task.id} {...api.getTaskProps(task.id)} style={{ position: "absolute", left, width, top, height: 28 }}>{task.label}</button>)}</div></div><output data-testid="headless-date">{tasks[0]?.start}</output></section>;
}

function App() {
  const params = new URLSearchParams(window.location.search);
  const [tasks, setTasks] = useState(() => initialTasks.map((task) => task.id !== "research" ? task : params.get("case") === "hidden-edge" ? { ...task, start: parseDate("2026-12-05"), end: parseDate("2026-12-09") } : params.get("case") === "clipped-edge" ? { ...task, start: parseDate("2026-11-28") } : task));
  const [view, setView] = useState(initialView);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [lastChange, setLastChange] = useState<GanttTaskChange | null>(null);
  const [readOnly, setReadOnly] = useState(false);
  const [loading, setLoading] = useState(false);
  const [empty, setEmpty] = useState(false);
  const [custom, setCustom] = useState(false);
  const invalid = new URLSearchParams(window.location.search).has("invalid");
  function change(change: GanttTaskChange) {
    setTasks((current) => current.map((task) => task.id === change.taskId ? { ...task, ...change.next } : task));
    setLastChange(change);
  }
  return <main>
    <header><h1>Gantt React example</h1><p>Sample project data. Move a bar or drag either edge to change its dates. Arrow keys move the focused task or resize handle by one calendar day.</p></header>
    <div className="example-options">
      <label><input type="checkbox" checked={readOnly} onChange={(event) => setReadOnly(event.target.checked)} />Read only</label>
      <label><input type="checkbox" checked={loading} onChange={(event) => setLoading(event.target.checked)} />Loading</label>
      <label><input type="checkbox" checked={empty} onChange={(event) => setEmpty(event.target.checked)} />Empty schedule</label>
      <label><input type="checkbox" checked={custom} onChange={(event) => setCustom(event.target.checked)} />Custom content and theme</label>
      <button type="button" onClick={() => { setTasks(initialTasks); setView(initialView); setLastChange(null); setSelectedTaskId(null); }}>Reset sample</button>
    </div>
    <ErrorBoundary>
      <Gantt rows={rows} tasks={invalid ? [...tasks, tasks[0]].filter((task): task is GanttTask => Boolean(task)) : empty ? [] : tasks} view={view} dependencies={empty ? [] : dependencies} onViewChange={params.has("reject-view") ? () => {} : setView} selectedTaskId={selectedTaskId} onSelectTask={setSelectedTaskId} onTaskChange={change} readOnly={readOnly} loading={loading} today={parseDate("2026-12-09")} labels={{ chart: "Project schedule" }} className={custom ? "example-theme" : ""} {...(custom ? { renderRow: (row: typeof rows[number]) => <span>{row.label} team</span>, renderTask: (task: GanttTask) => <span>{task.label} / {Math.round((task.progress ?? 0) * 100)}%</span> } : {})} />
    </ErrorBoundary>
    <div className="example-details">
      <p>Selected task: <output data-testid="selected">{selectedTaskId ?? "None"}</output></p>
      <p>Last change: <output data-testid="last-change">{lastChange ? JSON.stringify(lastChange) : "No changes"}</output></p>
      <details><summary>Current task dates</summary><ul>{tasks.map((task) => <li key={task.id}><output data-testid={`dates-${task.id}`}>{task.label}: {task.start} → {task.end}</output></li>)}</ul></details>
    </div>
    <h2>Independent read-only instance</h2>
    <Gantt rows={rows.slice(0, 1)} tasks={initialTasks.slice(0, 2)} view={{ ...initialView, end: parseDate("2026-12-10") }} labels={{ chart: "Reference schedule" }} readOnly />
    <HeadlessExample />
  </main>;
}

const element = document.getElementById("root");
if (element) createRoot(element).render(<StrictMode><App /></StrictMode>);
