declare const calendarDate: unique symbol;

export type CalendarDate = string & { readonly [calendarDate]: true };
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

const millisecondsPerDay = 86_400_000;

function isCalendarDate(value: string): value is CalendarDate {
  if (typeof value !== "string" || !/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const timestamp = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value;
}

export function parseDate(value: string): CalendarDate {
  if (!isCalendarDate(value)) throw new RangeError("Expected a valid YYYY-MM-DD date in years 0001–9999.");
  return value;
}

export function addDays(date: CalendarDate, count: number): CalendarDate {
  if (!Number.isSafeInteger(count)) throw new RangeError("Day count must be a safe integer.");
  const result = new Date(`${date}T00:00:00Z`);
  result.setUTCDate(result.getUTCDate() + count);
  const year = result.getUTCFullYear();
  if (!Number.isFinite(year) || year < 1 || year > 9999) {
    throw new RangeError("Result is outside years 0001–9999.");
  }
  return parseDate(result.toISOString().slice(0, 10));
}

export function daysBetween(start: CalendarDate, end: CalendarDate): number {
  return (Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / millisecondsPerDay;
}

export function dateRange(start: CalendarDate, end: CalendarDate): CalendarDate[] {
  const dates: CalendarDate[] = [];
  for (let date = start; date <= end; date = addDays(date, 1)) {
    dates.push(date);
    if (date === end) break;
  }
  return dates;
}

export function weekday(date: CalendarDate): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

export function assertWeekday(day: Weekday): void {
  if (!Number.isInteger(day) || day < 0 || day > 6) throw new RangeError("Weekday must be an integer from 0 to 6.");
}

export function assertAscendingDates(dates: readonly CalendarDate[]): void {
  for (let index = 1; index < dates.length; index += 1) {
    const previous = dates[index - 1];
    const date = dates[index];
    if (previous !== undefined && date !== undefined && date <= previous) {
      throw new RangeError("Dates must be ascending and unique.");
    }
  }
}
