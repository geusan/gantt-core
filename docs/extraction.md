# Extraction evidence

The reference implementation was read from WBS revision `9e095b9f151e239dad957141974af2dd06c5ffb9`. The reference working tree was clean before extraction.

| Reference | Extracted contract |
| --- | --- |
| `src/features/planner/domain/calendar.ts` | UTC date arithmetic and inclusive date ranges |
| `src/features/planner/presentation/calendar-header.ts` | Month groups and weeks split at month boundaries |
| `src/features/planner/presentation/schedule-timeline.tsx`, `TaskBar` | Clip occupied dates to the display and split at gaps between visible columns |
| `schedule-timeline.tsx`, `anchorAt` | Preserve a date and fractional column position when zoom changes |
| `schedule-timeline.tsx`, `DeadlineMarker` | Center visible deadlines and place hidden deadlines between visible dates |
| `schedule-timeline.tsx`, `barInset` | Preserve the original bar inset formula |

`scripts/verify-wbs-parity.mjs` reads these functions from a supplied WBS checkout and evaluates only their calculation code. It compares headers, dates, segments, anchors, markers, and insets across range, weekend visibility, and zoom combinations. The check fails when its source extraction points no longer match. It does not import or launch the WBS application.

The header comparison recreates the original Korean labels from numeric core spans. Labels are excluded from the public core API. The core adds explicit date validation, configurable weekends and week starts, and input-order errors. Parity applies to the original valid-input contract, not those new options.

The original three calendar-header tests passed. The original Gantt component test worker failed before executing tests on Node.js 22.14.0 because `undici/lib/interceptor/decompress.js` attempted to bind an undefined value under jsdom. No UI compatibility claim is based on that failed run.

The standalone core uses Node's test runner and has no jsdom dependency. Its public behavior tests and packed consumer check run independently of WBS. WBS runtime, build, and full-suite checks remain for the later integration change.
