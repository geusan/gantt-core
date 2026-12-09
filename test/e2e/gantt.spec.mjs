import { test, expect } from "@playwright/test";

const chart = (page) => page.getByRole("region", { name: "Project schedule", exact: true });
const task = (page, id = "research") => chart(page).locator(`[data-task-id="${id}"] .gc-task`);
const handle = (page, side, id = "research") => chart(page).locator(`[data-task-id="${id}"] .gc-resize-${side}`);
async function drag(page, locator, dx) {
  const box = await locator.boundingBox();
  if (!box) throw new Error("Missing drag target");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + dx, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
}

test.beforeEach(async ({ page }) => { await page.goto("/"); });

test("renders stacked rows, progress, dependencies, today and independent charts", async ({ page }) => {
  await expect(task(page)).toBeVisible();
  await expect(chart(page).locator('.gc-task-wrap')).toHaveCount(5);
  await expect(chart(page).locator('.gc-dependencies > path')).toHaveCount(2);
  await expect(chart(page).locator('time[aria-current="date"]')).toHaveAttribute("datetime", "2026-12-09");
  const first = await chart(page).locator('[data-task-id="research"]').boundingBox();
  const second = await chart(page).locator('[data-task-id="prototype"]').boundingBox();
  expect(second.y).toBeGreaterThan(first.y);
  await page.screenshot({ path: "test-results/demo-desktop.png", fullPage: true });
});

test("selects, moves and resizes using the keyboard", async ({ page }) => {
  await task(page).click();
  await expect(page.getByTestId("selected")).toHaveText("research");
  await task(page).press("ArrowRight");
  await expect(page.getByTestId("dates-research")).toHaveText("Research: 2026-12-03 → 2026-12-05");
  await handle(page, "end").press("ArrowRight");
  await expect(page.getByTestId("dates-research")).toHaveText("Research: 2026-12-03 → 2026-12-06");
  await handle(page, "start").press("ArrowLeft");
  await expect(page.getByTestId("dates-research")).toHaveText("Research: 2026-12-02 → 2026-12-06");
  await expect(page.getByRole("region", { name: "Reference schedule", exact: true }).getByRole("button", { name: /^Research,/ })).toHaveAttribute("aria-label", /2026-12-02 to 2026-12-04/);
});

test("pointer move crosses hidden weekend by real calendar days", async ({ page }) => {
  // Press the Friday part of the three-day task, then move one visible column.
  const box = await task(page).boundingBox();
  await page.mouse.move(box.x + box.width - 18, box.y + 14);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 18 + 48, box.y + 14, { steps: 5 });
  await page.mouse.up();
  await expect(page.getByTestId("dates-research")).toHaveText("Research: 2026-12-05 → 2026-12-07");
  await expect(page.getByTestId("last-change")).toContainText('"source":"pointer"');
});

test("pointer resizes and cancels without a mutation", async ({ page }) => {
  await drag(page, handle(page, "end"), 48);
  await expect(page.getByTestId("dates-research")).toHaveText("Research: 2026-12-02 → 2026-12-07");
  await page.getByRole("button", { name: "Reset sample" }).click();
  const box = await task(page).boundingBox();
  await page.mouse.move(box.x + 20, box.y + 14);
  await page.mouse.down();
  await page.mouse.move(box.x + 68, box.y + 14);
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(page.getByTestId("last-change")).toHaveText("No changes");
  await task(page).click();
  await expect(page.getByTestId("last-change")).toHaveText("No changes");
});

test("resizes hidden and clipped starts to the actual hovered date", async ({ page }) => {
  await page.goto("/?case=hidden-edge");
  await drag(page, handle(page, "start"), 48);
  await expect(page.getByTestId("dates-research")).toHaveText("Research: 2026-12-08 → 2026-12-09");
  await page.goto("/?case=clipped-edge");
  await drag(page, handle(page, "start"), 48);
  await expect(page.getByTestId("dates-research")).toHaveText("Research: 2026-12-02 → 2026-12-04");
});

test("accounts for scroll during a captured pointer drag", async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 900 });
  const box = await task(page).boundingBox();
  await page.mouse.move(box.x + 20, box.y + 14);
  await page.mouse.down();
  await chart(page).locator('.gc-viewport').evaluate((element) => { element.scrollLeft = 48; });
  await page.mouse.move(box.x + 20, box.y + 14);
  await page.mouse.up();
  await expect(page.getByTestId("dates-research")).toHaveText("Research: 2026-12-03 → 2026-12-05");
});

test("read-only, disabled and loading charts never emit edits", async ({ page }) => {
  await page.getByLabel("Read only", { exact: true }).check();
  await expect(chart(page).locator('.gc-resize')).toHaveCount(0);
  await task(page).press("ArrowRight");
  await drag(page, task(page), 48);
  await expect(page.getByTestId("last-change")).toHaveText("No changes");
  await expect(task(page, "locked")).toBeDisabled();
  await page.getByLabel("Read only", { exact: true }).uncheck();
  await page.getByLabel("Loading", { exact: true }).check();
  await expect(chart(page)).toHaveAttribute("aria-busy", "true");
  await expect(chart(page).locator('.gc-resize')).toHaveCount(0);
  await task(page).press("ArrowRight");
  await expect(page.getByTestId("last-change")).toHaveText("No changes");
});

test("pointer cancellation and becoming read-only discard preview", async ({ page }) => {
  const box = await task(page).boundingBox();
  await page.mouse.move(box.x + 20, box.y + 14);
  await page.mouse.down();
  await page.mouse.move(box.x + 68, box.y + 14);
  await task(page).dispatchEvent("pointercancel", { pointerId: 1 });
  await page.mouse.up();
  await expect(page.getByTestId("last-change")).toHaveText("No changes");
  const next = await task(page).boundingBox();
  await page.mouse.move(next.x + 20, next.y + 14);
  await page.mouse.down();
  await page.mouse.move(next.x + 68, next.y + 14);
  await page.getByLabel("Read only", { exact: true }).evaluate((element) => element.click());
  await page.mouse.up();
  await expect(page.getByTestId("last-change")).toHaveText("No changes");
});

test("controlled zoom/weekend changes preserve date anchor and rejected changes keep scroll", async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 900 });
  const viewport = chart(page).locator('.gc-viewport');
  await viewport.evaluate((element) => { element.scrollLeft = 144; });
  await chart(page).getByRole("button", { name: "Zoom in" }).click();
  await expect.poll(() => viewport.evaluate((element) => element.scrollLeft)).toBe(180);
  await chart(page).getByLabel("Hide weekends").uncheck();
  await expect.poll(() => viewport.evaluate((element) => element.scrollLeft)).toBe(180);
  await page.goto("/?reject-view");
  await viewport.evaluate((element) => { element.scrollLeft = 96; });
  await chart(page).getByRole("button", { name: "Zoom in" }).click();
  await expect.poll(() => viewport.evaluate((element) => element.scrollLeft)).toBe(96);
});

test("custom rendering, empty state, mobile containment, and headless hook work", async ({ page }) => {
  await page.getByLabel("Custom content and theme").check();
  await expect(chart(page).getByText("Design team", { exact: true })).toBeVisible();
  await expect(task(page)).toContainText("Research / 100%");
  await page.getByLabel("Empty schedule").check();
  await expect(chart(page).getByText("No tasks in this schedule.")).toBeVisible();
  await page.getByLabel("Empty schedule").uncheck();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await chart(page).locator('.gc-viewport').evaluate((element) => { element.scrollLeft = 200; });
  const row = await chart(page).locator('.gc-row-label').first().boundingBox();
  expect(row.x).toBeGreaterThanOrEqual(12);
  await page.getByRole("region", { name: "Headless example", exact: true }).getByRole("button", { name: "Research", exact: true }).press("ArrowRight");
  await expect(page.getByTestId("headless-date")).toHaveText("2026-12-03");
  await page.screenshot({ path: "test-results/demo-mobile.png", fullPage: true });
});

test("invalid consumer input reaches the application's error boundary", async ({ page }) => {
  await page.goto("/?invalid");
  await expect(page.getByRole("alert")).toContainText("Task IDs must be nonempty and unique");
});
