import { assertAscendingDates, assertWeekday, parseDate, weekday, type CalendarDate, type Weekday } from "./dates.js";

export type CalendarSpan = Readonly<{
  key: string;
  from: CalendarDate;
  to: CalendarDate;
  days: number;
  year: number;
  month: number;
}>;
export type CalendarWeekSpan = CalendarSpan & Readonly<{ weekOfMonth: number }>;
export type CalendarHeaderOptions = Readonly<{ weekStartsOn?: Weekday }>;

function appendDate<T extends CalendarSpan>(spans: T[], span: T): void {
  const previous = spans.at(-1);
  if (previous?.key === span.key) {
    spans[spans.length - 1] = { ...previous, to: span.to, days: previous.days + 1 };
  } else {
    spans.push(span);
  }
}

export function calendarHeaderSpans(
  dates: readonly CalendarDate[],
  { weekStartsOn = 1 }: CalendarHeaderOptions = {},
): { months: CalendarSpan[]; weeks: CalendarWeekSpan[] } {
  assertWeekday(weekStartsOn);
  assertAscendingDates(dates);
  const months: CalendarSpan[] = [];
  const weeks: CalendarWeekSpan[] = [];
  for (const date of dates) {
    const monthKey = date.slice(0, 7);
    const year = Number(date.slice(0, 4));
    const month = Number(date.slice(5, 7));
    const day = Number(date.slice(8, 10));
    const daysBeforeFirst = (weekday(parseDate(`${monthKey}-01`)) - weekStartsOn + 7) % 7;
    const weekOfMonth = Math.floor((daysBeforeFirst + day - 1) / 7) + 1;
    const span = { key: monthKey, from: date, to: date, days: 1, year, month };
    appendDate(months, span);
    appendDate(weeks, { ...span, key: `${monthKey}-${weekOfMonth}`, weekOfMonth });
  }
  return { months, weeks };
}
