import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  addDays,
  barInset,
  calendarHeaderSpans,
  createTimelineScale,
  dateRange,
  daysBetween,
  parseDate,
} from "../dist/index.js";

const dates = (...values) => values.map(parseDate);
const scale = (options = {}) => createTimelineScale({
  start: parseDate("2026-12-04"),
  end: parseDate("2026-12-08"),
  dayWidth: 36,
  ...options,
});

describe("calendar dates", () => {
  it("accepts real calendar dates throughout the supported years", () => {
    for (const value of ["0001-01-01", "0099-12-31", "2000-02-29", "2028-02-29", "9999-12-31"]) {
      assert.equal(parseDate(value), value);
    }
  });

  it("rejects timestamps, noncanonical dates, and impossible calendar dates", () => {
    for (const value of [
      "", "2026-2-01", "2026-02-1", "2026/02/01", " 2026-02-01",
      "2026-02-01T00:00:00Z", "2026-02-29", "1900-02-29", "2026-04-31",
      "2026-00-01", "2026-13-01", "2026-01-00", "0000-01-01", "10000-01-01",
    ]) {
      assert.throws(() => parseDate(value), RangeError, value);
    }
  });

  it("adds signed integer calendar days across leap days and year boundaries", () => {
    assert.equal(addDays(parseDate("2028-02-28"), 1), "2028-02-29");
    assert.equal(addDays(parseDate("2028-02-28"), 2), "2028-03-01");
    assert.equal(addDays(parseDate("2027-01-01"), -1), "2026-12-31");
    assert.equal(addDays(parseDate("0099-12-31"), 1), "0100-01-01");
    assert.equal(addDays(parseDate("0001-01-01"), 0), "0001-01-01");
    assert.equal(addDays(parseDate("9999-12-31"), 0), "9999-12-31");
  });

  it("rejects fractional day counts and results outside supported years", () => {
    for (const count of [0.5, NaN, Infinity, -Infinity]) {
      assert.throws(() => addDays(parseDate("2026-01-01"), count), RangeError);
    }
    assert.throws(() => addDays(parseDate("0001-01-01"), -1), RangeError);
    assert.throws(() => addDays(parseDate("9999-12-31"), 1), RangeError);
  });

  it("counts calendar days across daylight-saving transitions", () => {
    assert.equal(daysBetween(parseDate("2026-03-07"), parseDate("2026-03-09")), 2);
    assert.equal(daysBetween(parseDate("2026-10-31"), parseDate("2026-11-02")), 2);
    assert.equal(daysBetween(parseDate("2026-03-09"), parseDate("2026-03-07")), -2);
    assert.equal(addDays(parseDate("2026-03-07"), 2), "2026-03-09");
  });

  it("includes both endpoints and returns no dates for a reversed range", () => {
    assert.deepEqual(dateRange(parseDate("2028-02-28"), parseDate("2028-03-01")), [
      "2028-02-28", "2028-02-29", "2028-03-01",
    ]);
    assert.deepEqual(dateRange(parseDate("2026-12-08"), parseDate("2026-12-08")), ["2026-12-08"]);
    assert.deepEqual(dateRange(parseDate("2026-12-08"), parseDate("2026-12-04")), []);
    assert.deepEqual(dateRange(parseDate("9999-12-31"), parseDate("9999-12-31")), ["9999-12-31"]);
  });
});

describe("timeline scale", () => {
  it("shows weekends by default and derives the pixel width from visible dates", () => {
    const timeline = scale();
    assert.deepEqual(timeline.dates, ["2026-12-04", "2026-12-05", "2026-12-06", "2026-12-07", "2026-12-08"]);
    assert.equal(timeline.dayWidth, 36);
    assert.equal(timeline.width, 180);
  });

  it("hides Saturday and Sunday only when requested", () => {
    const timeline = scale({ hideWeekends: true });
    assert.deepEqual(timeline.dates, ["2026-12-04", "2026-12-07", "2026-12-08"]);
    assert.equal(timeline.width, 108);
  });

  it("uses a caller-provided weekend definition", () => {
    const timeline = scale({ hideWeekends: true, weekendDays: [5, 6] });
    assert.deepEqual(timeline.dates, ["2026-12-06", "2026-12-07", "2026-12-08"]);
    assert.deepEqual(scale({ hideWeekends: true, weekendDays: [] }).dates, scale().dates);
  });

  it("rejects nonpositive or nonfinite column widths", () => {
    for (const dayWidth of [0, -1, NaN, Infinity, -Infinity]) {
      assert.throws(() => scale({ dayWidth }), RangeError);
    }
  });

  it("supports an empty visible calendar", () => {
    for (const timeline of [
      scale({ start: parseDate("2026-12-08"), end: parseDate("2026-12-04") }),
      scale({ start: parseDate("2026-12-05"), end: parseDate("2026-12-06"), hideWeekends: true }),
    ]) {
      assert.deepEqual(timeline.dates, []);
      assert.equal(timeline.width, 0);
      assert.equal(timeline.anchorAt(0), null);
      assert.deepEqual(timeline.segments(dates("2026-12-04")), []);
      assert.equal(timeline.offsetAt({ date: parseDate("2026-12-04"), fraction: 0 }), 0);
      assert.equal(timeline.markerOffset(parseDate("2026-12-04")), 0);
    }
  });

  it("splits bars across unoccupied visible dates and clips outside the calendar", () => {
    assert.deepEqual(scale().segments(dates(
      "2026-12-03", "2026-12-04", "2026-12-07", "2026-12-08", "2026-12-09",
    )), [
      { column: 0, days: ["2026-12-04"] },
      { column: 3, days: ["2026-12-07", "2026-12-08"] },
    ]);
    assert.deepEqual(scale().segments([]), []);
    assert.deepEqual(scale().segments(dates("2026-12-01", "2026-12-09")), []);
  });

  it("merges bar dates that become adjacent after hiding weekends", () => {
    assert.deepEqual(scale({ hideWeekends: true }).segments(dates(
      "2026-12-04", "2026-12-05", "2026-12-06", "2026-12-07", "2026-12-08",
    )), [{ column: 0, days: ["2026-12-04", "2026-12-07", "2026-12-08"] }]);
  });

  it("rejects unordered and duplicate bar dates even outside the viewport", () => {
    for (const input of [
      dates("2026-12-07", "2026-12-04"),
      dates("2026-12-04", "2026-12-04"),
      dates("2026-12-01", "2026-12-01"),
    ]) {
      assert.throws(() => scale().segments(input), RangeError);
    }
  });

  it("converts pixel offsets to anchors without losing the fractional column", () => {
    const timeline = scale({ hideWeekends: true });
    assert.deepEqual(timeline.anchorAt(45), { date: "2026-12-07", fraction: 0.25 });
    assert.deepEqual(timeline.anchorAt(-9), { date: "2026-12-04", fraction: 0 });
    assert.equal(timeline.anchorAt(108), null);
    assert.equal(timeline.anchorAt(109), null);
    assert.equal(timeline.offsetAt({ date: parseDate("2026-12-07"), fraction: 0.25 }), 45);
  });

  it("preserves an anchor across zoom and weekend visibility changes", () => {
    const anchor = scale().anchorAt(117);
    assert.deepEqual(anchor, { date: "2026-12-07", fraction: 0.25 });
    assert.equal(scale({ hideWeekends: true, dayWidth: 16 }).offsetAt(anchor), 20);
  });

  it("snaps hidden anchor dates forward and clamps out-of-range dates", () => {
    const timeline = scale({ hideWeekends: true });
    assert.equal(timeline.offsetAt({ date: parseDate("2026-12-05"), fraction: 0.5 }), 36);
    assert.equal(timeline.offsetAt({ date: parseDate("2026-12-03"), fraction: 0.5 }), 0);
    assert.equal(timeline.offsetAt({ date: parseDate("2026-12-09"), fraction: 0.5 }), 108);
  });

  it("rejects anchors with fractions outside [0, 1)", () => {
    for (const fraction of [-0.1, 1, 2, NaN, Infinity, -Infinity]) {
      assert.throws(() => scale().offsetAt({ date: parseDate("2026-12-04"), fraction }), RangeError);
    }
  });

  it("centers visible deadline markers and aligns hidden dates to boundaries", () => {
    const timeline = scale({ hideWeekends: true });
    assert.equal(timeline.markerOffset(parseDate("2026-12-04")), 18);
    assert.equal(timeline.markerOffset(parseDate("2026-12-07")), 54);
    assert.equal(timeline.markerOffset(parseDate("2026-12-05")), 36);
    assert.equal(timeline.markerOffset(parseDate("2026-12-06")), 36);
    assert.equal(timeline.markerOffset(parseDate("2026-12-03")), 0);
    assert.equal(timeline.markerOffset(parseDate("2026-12-09")), 108);
  });

  it("preserves proportional bar padding at small zoom levels", () => {
    assert.equal(barInset(4), 0.8);
    assert.equal(barInset(8), 1.6);
    assert.equal(barInset(16), 3);
    assert.equal(barInset(36), 3);
  });
});

describe("calendar header groups", () => {
  const summary = (spans) => spans.map(({ from, to, days, year, month, weekOfMonth }) => ({
    from, to, days, year, month, ...(weekOfMonth === undefined ? {} : { weekOfMonth }),
  }));

  it("uses the month-relative calendar week even when the range starts midweek", () => {
    const groups = calendarHeaderSpans(dateRange(parseDate("2026-11-25"), parseDate("2026-12-08")));
    assert.deepEqual(summary(groups.months), [
      { from: "2026-11-25", to: "2026-11-30", days: 6, year: 2026, month: 11 },
      { from: "2026-12-01", to: "2026-12-08", days: 8, year: 2026, month: 12 },
    ]);
    assert.deepEqual(summary(groups.weeks), [
      { from: "2026-11-25", to: "2026-11-29", days: 5, year: 2026, month: 11, weekOfMonth: 5 },
      { from: "2026-11-30", to: "2026-11-30", days: 1, year: 2026, month: 11, weekOfMonth: 6 },
      { from: "2026-12-01", to: "2026-12-06", days: 6, year: 2026, month: 12, weekOfMonth: 1 },
      { from: "2026-12-07", to: "2026-12-08", days: 2, year: 2026, month: 12, weekOfMonth: 2 },
    ]);
  });

  it("splits weeks at year boundaries and includes leap days", () => {
    assert.deepEqual(summary(calendarHeaderSpans(dateRange(parseDate("2026-12-28"), parseDate("2027-01-04"))).weeks), [
      { from: "2026-12-28", to: "2026-12-31", days: 4, year: 2026, month: 12, weekOfMonth: 5 },
      { from: "2027-01-01", to: "2027-01-03", days: 3, year: 2027, month: 1, weekOfMonth: 1 },
      { from: "2027-01-04", to: "2027-01-04", days: 1, year: 2027, month: 1, weekOfMonth: 2 },
    ]);
    assert.deepEqual(summary(calendarHeaderSpans(dates("2028-02-28", "2028-02-29", "2028-03-01")).weeks), [
      { from: "2028-02-28", to: "2028-02-29", days: 2, year: 2028, month: 2, weekOfMonth: 5 },
      { from: "2028-03-01", to: "2028-03-01", days: 1, year: 2028, month: 3, weekOfMonth: 1 },
    ]);
  });

  it("can start weeks on Sunday", () => {
    const groups = calendarHeaderSpans(dates("2026-12-05", "2026-12-06", "2026-12-07"), { weekStartsOn: 0 });
    assert.deepEqual(summary(groups.weeks), [
      { from: "2026-12-05", to: "2026-12-05", days: 1, year: 2026, month: 12, weekOfMonth: 1 },
      { from: "2026-12-06", to: "2026-12-07", days: 2, year: 2026, month: 12, weekOfMonth: 2 },
    ]);
  });

  it("counts visible columns instead of elapsed days in each header", () => {
    const groups = calendarHeaderSpans(scale({ hideWeekends: true }).dates);
    assert.deepEqual(summary(groups.months), [
      { from: "2026-12-04", to: "2026-12-08", days: 3, year: 2026, month: 12 },
    ]);
    assert.deepEqual(summary(groups.weeks), [
      { from: "2026-12-04", to: "2026-12-04", days: 1, year: 2026, month: 12, weekOfMonth: 1 },
      { from: "2026-12-07", to: "2026-12-08", days: 2, year: 2026, month: 12, weekOfMonth: 2 },
    ]);
  });

  it("returns empty groups for no dates and rejects duplicate or unordered dates", () => {
    assert.deepEqual(calendarHeaderSpans([]), { months: [], weeks: [] });
    assert.throws(() => calendarHeaderSpans(dates("2026-12-08", "2026-12-04")), RangeError);
    assert.throws(() => calendarHeaderSpans(dates("2026-12-04", "2026-12-04")), RangeError);
  });
});
