import { assertAscendingDates, assertWeekday, dateRange, weekday, type CalendarDate, type Weekday } from "./dates.js";

export type TimelineAnchor = Readonly<{ date: CalendarDate; fraction: number }>;
export type BarSegment = Readonly<{ column: number; days: readonly CalendarDate[] }>;
export type TimelineScaleOptions = Readonly<{
  start: CalendarDate;
  end: CalendarDate;
  dayWidth: number;
  hideWeekends?: boolean;
  weekendDays?: readonly Weekday[];
}>;
export type TimelineScale = Readonly<{
  dates: readonly CalendarDate[];
  dayWidth: number;
  width: number;
  segments: (days: readonly CalendarDate[]) => BarSegment[];
  anchorAt: (offset: number) => TimelineAnchor | null;
  offsetAt: (anchor: TimelineAnchor) => number;
  markerOffset: (date: CalendarDate) => number;
}>;

function assertDayWidth(dayWidth: number): void {
  if (!Number.isFinite(dayWidth) || dayWidth <= 0) throw new RangeError("Day width must be finite and positive.");
}

export function barInset(dayWidth: number): number {
  assertDayWidth(dayWidth);
  return Math.min(3, dayWidth / 5);
}

export function createTimelineScale({
  start, end, dayWidth, hideWeekends = false, weekendDays = [0, 6],
}: TimelineScaleOptions): TimelineScale {
  assertDayWidth(dayWidth);
  weekendDays.forEach(assertWeekday);
  const weekends = new Set<number>(weekendDays);
  const dates = Object.freeze(dateRange(start, end).filter((date) => !hideWeekends || !weekends.has(weekday(date))));
  const columnByDate = new Map(dates.map((date, column) => [date, column]));
  const width = dates.length * dayWidth;
  if (!Number.isFinite(width)) throw new RangeError("Timeline width must be finite.");

  function boundaryColumn(date: CalendarDate): number {
    const next = dates.findIndex((visible) => visible > date);
    return next === -1 ? dates.length : next;
  }

  return Object.freeze({
    dates,
    dayWidth,
    width,
    segments(days: readonly CalendarDate[]): BarSegment[] {
      assertAscendingDates(days);
      const segments: { column: number; days: CalendarDate[] }[] = [];
      for (const date of days) {
        const column = columnByDate.get(date);
        if (column === undefined) continue;
        const last = segments.at(-1);
        if (last && last.column + last.days.length === column) last.days.push(date);
        else segments.push({ column, days: [date] });
      }
      return segments;
    },
    anchorAt(offset: number): TimelineAnchor | null {
      if (!Number.isFinite(offset)) throw new RangeError("Offset must be finite.");
      const position = Math.max(0, offset) / dayWidth;
      const column = Math.floor(position);
      const date = dates[column];
      return date === undefined ? null : { date, fraction: position - column };
    },
    offsetAt({ date, fraction }: TimelineAnchor): number {
      if (!Number.isFinite(fraction) || fraction < 0 || fraction >= 1) {
        throw new RangeError("Anchor fraction must be in [0, 1).");
      }
      const column = columnByDate.get(date);
      return (column === undefined ? boundaryColumn(date) : column + fraction) * dayWidth;
    },
    markerOffset(date: CalendarDate): number {
      const column = columnByDate.get(date);
      return (column === undefined ? boundaryColumn(date) : column + 0.5) * dayWidth;
    },
  });
}
