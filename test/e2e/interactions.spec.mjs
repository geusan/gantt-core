import { test, expect } from "@playwright/test";

const chart = (page) => page.getByRole("region", { name: "Project schedule", exact: true });
const task = (page, id = "research") => chart(page).locator(`[data-task-id="${id}"] .gc-task`);
const viewport = (page) => chart(page).locator('.gc-viewport');
const row = (page, id) => chart(page).locator(`[data-row-id="${id}"] .gc-track`);
async function startDrag(page, target = task(page)) {
  const box = await target.boundingBox();
  if (!box) throw new Error("Missing drag target");
  const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await page.mouse.move(point.x, point.y);
  await page.mouse.down();
  return point;
}
async function moveRow(page, id, dx = 0) {
  const point = await startDrag(page);
  const destination = await row(page, id).boundingBox();
  await page.mouse.move(point.x + dx, destination.y + destination.height / 2, { steps: 5 });
  await page.mouse.up();
}

test.beforeEach(async ({ page }) => { await page.goto('/'); });

test('row relocation is opt-in and preserves dates and repeated keyboard focus', async ({ page }) => {
  await moveRow(page, 'engineering');
  await expect(page.getByTestId('research-row')).toHaveText('design');
  await expect(page.getByTestId('last-change')).toHaveText('No changes');
  await page.getByLabel('Move between rows').check();
  await moveRow(page, 'engineering');
  await expect(page.getByTestId('research-row')).toHaveText('engineering');
  await expect(page.getByTestId('dates-research')).toHaveText('Research: 2026-12-02 → 2026-12-04');
  await expect(page.getByTestId('last-change')).toContainText('"rowId":"engineering"');
  await task(page).focus();
  await page.keyboard.press('Alt+ArrowDown');
  await expect(page.getByTestId('research-row')).toHaveText('release');
  await expect(task(page)).toBeFocused();
  await page.keyboard.press('Alt+ArrowUp');
  await expect(page.getByTestId('research-row')).toHaveText('engineering');
  await expect(task(page)).toBeFocused();
});

test('denied and outside drops do not commit dates or rows; resize does not move rows', async ({ page }) => {
  await page.getByLabel('Move between rows').check();
  await page.getByLabel('Block Engineering drops').check();
  await moveRow(page, 'engineering', 48);
  await expect(page.getByTestId('last-change')).toHaveText('No changes');
  await task(page).focus();
  await page.keyboard.press('Alt+ArrowDown');
  await expect(page.getByTestId('research-row')).toHaveText('design');
  const point = await startDrag(page);
  await page.mouse.move(point.x + 48, 5, { steps: 5 });
  await page.mouse.up();
  await expect(page.getByTestId('last-change')).toHaveText('No changes');
  const handle = chart(page).getByRole('button', { name: 'Resize end of Research' });
  const edge = await startDrag(page, handle);
  const target = await row(page, 'release').boundingBox();
  await page.mouse.move(edge.x + 48, target.y + 15);
  await page.mouse.up();
  await expect(page.getByTestId('research-row')).toHaveText('design');
  await expect(page.getByTestId('dates-research')).toHaveText('Research: 2026-12-02 → 2026-12-07');
});

test('consumer can reject a row change and headless bindings support relocation', async ({ page }) => {
  await page.goto('/?reject-change');
  await page.getByLabel('Move between rows').check();
  await moveRow(page, 'engineering');
  await expect(page.getByTestId('last-change')).toContainText('"rowId":"engineering"');
  await expect(page.getByTestId('research-row')).toHaveText('design');
  const headless = page.getByRole('region', { name: 'Headless example', exact: true });
  await headless.getByRole('button', { name: 'Research', exact: true }).focus();
  await page.keyboard.press('Alt+ArrowDown');
  await expect(page.getByTestId('headless-row')).toHaveText('engineering');
  await expect(headless.getByRole('button', { name: 'Research', exact: true })).toBeFocused();
});

test('context menu targets clicked dates and keyboard navigation skips disabled actions', async ({ page }) => {
  await page.getByLabel('Context actions').check();
  await task(page).click({ button: 'right', position: { x: 10, y: 14 } });
  const menu = page.getByRole('menu', { name: 'Schedule actions' });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('menuitem', { name: 'Inspect target' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(menu.getByRole('menuitem', { name: 'Second action' })).toBeFocused();
  await page.keyboard.press('Home');
  await page.keyboard.press('Enter');
  await expect(menu).toHaveCount(0);
  await expect(page.getByTestId('menu-action')).toHaveText('design:research:2026-12-02');
  await expect(page.getByTestId('menu-count')).toHaveText('1');
  await expect(task(page)).toBeFocused();
  await page.keyboard.press('Shift+F10');
  await expect(menu).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(task(page)).toBeFocused();
  await expect(page.getByTestId('menu-count')).toHaveText('1');
});

test('scrolled row context uses visible dates and menu inherits theme with viewport clamping', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByLabel('Context actions').check();
  await page.getByLabel('Custom content and theme').check();
  await viewport(page).evaluate((element) => { element.scrollLeft = 192; });
  await row(page, 'design').focus();
  await page.keyboard.press('Shift+F10');
  const menu = page.getByRole('menu');
  await menu.getByRole('menuitem', { name: 'Inspect target' }).click();
  await expect(page.getByTestId('menu-action')).toHaveText('design:empty:2026-12-07');
  const rect = await viewport(page).boundingBox();
  const track = await row(page, 'release').boundingBox();
  await page.mouse.click(rect.x + rect.width - 5, track.y + 15, { button: 'right' });
  await expect(menu).toBeVisible();
  const box = await menu.boundingBox();
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  expect(box.y + box.height).toBeLessThanOrEqual(844);
  expect(await menu.evaluate((element) => getComputedStyle(element).getPropertyValue('--gc-accent').trim())).toBe('#7a382f');
  await page.screenshot({ path: 'test-results/context-menu-mobile.png' });
});

test('menus dismiss on scroll, outside interaction and read-only updates', async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 900 });
  await page.getByLabel('Context actions').check();
  await task(page).focus();
  await page.keyboard.press('Shift+F10');
  await page.getByRole('heading', { name: 'Gantt React example' }).click();
  await expect(page.getByRole('menu')).toHaveCount(0);
  await task(page).focus();
  await page.keyboard.press('Shift+F10');
  await viewport(page).evaluate((element) => { element.scrollLeft = 48; });
  await expect(page.getByRole('menu')).toHaveCount(0);
  await task(page).focus();
  await page.keyboard.press('Shift+F10');
  await page.getByLabel('Read only', { exact: true }).evaluate((element) => element.click());
  await expect(page.getByRole('menu')).toHaveCount(0);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('menu-count')).toHaveText('0');
});

test('native menu fallback and disabled tasks do not open row actions', async ({ page }) => {
  await page.goto('/?menu-task-empty');
  await page.getByLabel('Context actions').check();
  const prevented = await task(page).evaluate((element) => !element.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: element.getBoundingClientRect().left + 15, clientY: element.getBoundingClientRect().top + 10 })));
  expect(prevented).toBe(false);
  await expect(page.getByRole('menu')).toHaveCount(0);
  await task(page, 'locked').dispatchEvent('contextmenu', { clientX: 500, clientY: 400 });
  await expect(page.getByRole('menu')).toHaveCount(0);
  await page.getByRole('region', { name: 'Reference schedule', exact: true }).getByRole('button', { name: /^Research,/ }).click({ button: 'right' });
  await expect(page.getByRole('menu')).toHaveCount(0);
});

test('stationary edge pointer scrolls horizontally and stops on Escape and release', async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 900 });
  const point = await startDrag(page);
  const rect = await viewport(page).boundingBox();
  await page.mouse.move(rect.x + rect.width - 6, point.y, { steps: 5 });
  await expect.poll(() => viewport(page).evaluate((element) => element.scrollLeft)).toBeGreaterThan(90);
  await page.keyboard.press('Escape');
  const stopped = await viewport(page).evaluate((element) => element.scrollLeft);
  await page.waitForTimeout(150);
  expect(await viewport(page).evaluate((element) => element.scrollLeft)).toBe(stopped);
  await page.mouse.up();
  await expect(page.getByTestId('last-change')).toHaveText('No changes');
  await page.reload();
  await page.getByLabel('Auto scroll').uncheck();
  const start = await startDrag(page);
  const bounds = await viewport(page).boundingBox();
  await page.mouse.move(bounds.x + bounds.width - 6, start.y, { steps: 5 });
  await page.waitForTimeout(150);
  expect(await viewport(page).evaluate((element) => element.scrollLeft)).toBe(0);
  await page.mouse.up();
});

test('resize edge scroll stops on read-only and vertical row drag reaches offscreen rows', async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 1000 });
  const handle = chart(page).getByRole('button', { name: 'Resize end of Research' });
  const point = await startDrag(page, handle);
  const rect = await viewport(page).boundingBox();
  await page.mouse.move(rect.x + rect.width - 6, point.y, { steps: 5 });
  await expect.poll(() => viewport(page).evaluate((element) => element.scrollLeft)).toBeGreaterThan(30);
  await page.getByLabel('Read only', { exact: true }).evaluate((element) => element.click());
  const stopped = await viewport(page).evaluate((element) => element.scrollLeft);
  await page.waitForTimeout(150);
  expect(await viewport(page).evaluate((element) => element.scrollLeft)).toBe(stopped);
  await page.mouse.up();
  await expect(page.getByTestId('last-change')).toHaveText('No changes');
  await page.goto('/?many-rows');
  await page.getByLabel('Move between rows').check();
  const begin = await startDrag(page);
  const bounds = await viewport(page).boundingBox();
  await page.mouse.move(begin.x, bounds.y + bounds.height - 8, { steps: 5 });
  await expect.poll(() => viewport(page).evaluate((element) => element.scrollTop)).toBeGreaterThan(90);
  await page.mouse.up();
  await expect(page.getByTestId('research-row')).toHaveText(/^extra-/);
  const end = await viewport(page).evaluate((element) => element.scrollTop);
  await page.waitForTimeout(150);
  expect(await viewport(page).evaluate((element) => element.scrollTop)).toBe(end);
});

test('open menu action changes reclamp and restore focus to an enabled item', async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 700 });
  await page.getByLabel('Context actions').check();
  await task(page).focus();
  await page.keyboard.press('Shift+F10');
  await page.keyboard.press('End');
  await expect(page.getByRole('menuitem', { name: 'Second action' })).toBeFocused();
  await page.getByLabel('Alternate actions').evaluate((element) => element.click());
  const menu = page.getByRole('menu');
  await expect(menu.getByRole('menuitem')).toHaveCount(20);
  await expect(menu.getByRole('menuitem', { name: 'Alternate action 1', exact: true })).toBeFocused();
  const box = await menu.boundingBox();
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(700);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('menu-count')).toHaveText('1');
  await expect(menu).toHaveCount(0);
});

test('stale task removal and unmount cancel active gestures and edge scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 900 });
  const point = await startDrag(page);
  await page.mouse.move(point.x + 48, point.y);
  await page.getByLabel('Empty schedule').evaluate((element) => element.click());
  await page.mouse.up();
  await expect(page.getByTestId('last-change')).toHaveText('No changes');
  await page.getByLabel('Empty schedule').uncheck();
  const begin = await startDrag(page);
  const bounds = await viewport(page).boundingBox();
  await page.mouse.move(bounds.x + bounds.width - 6, begin.y, { steps: 5 });
  await expect.poll(() => viewport(page).evaluate((element) => element.scrollLeft)).toBeGreaterThan(30);
  const detached = await viewport(page).elementHandle();
  await page.getByLabel('Show chart').evaluate((element) => element.click());
  const stopped = await detached.evaluate((element) => element.scrollLeft);
  await page.waitForTimeout(150);
  expect(await detached.evaluate((element) => element.scrollLeft)).toBe(stopped);
  await page.mouse.up();
  await expect(page.getByTestId('last-change')).toHaveText('No changes');
  await expect(chart(page)).toHaveCount(0);
});

test('repeated keyboard row moves reveal the focused task without scrolling the document', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 1000 });
  await page.goto('/?many-rows');
  await page.getByLabel('Move between rows').check();
  await task(page).focus();
  const documentScroll = await page.evaluate(() => window.scrollY);
  for (let index = 0; index < 14; index += 1) {
    await page.keyboard.press('Alt+ArrowDown');
    await expect(task(page)).toBeFocused();
  }
  expect(await viewport(page).evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  const target = await task(page).boundingBox();
  const bounds = await viewport(page).boundingBox();
  expect(target.y + target.height).toBeLessThanOrEqual(bounds.y + bounds.height + 1);
  expect(await page.evaluate(() => window.scrollY)).toBe(documentScroll);
});

test('row movement and date movement combine across a hidden weekend after scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 900 });
  await page.getByLabel('Move between rows').check();
  await page.getByLabel('Auto scroll').uncheck();
  await viewport(page).evaluate((element) => { element.scrollLeft = 48; });
  const source = await task(page).boundingBox();
  const destination = await row(page, 'engineering').boundingBox();
  await page.mouse.move(source.x + source.width - 18, source.y + 14);
  await page.mouse.down();
  await page.mouse.move(source.x + source.width - 18 + 48, destination.y + 15, { steps: 5 });
  await page.mouse.up();
  await expect(page.getByTestId('research-row')).toHaveText('engineering');
  await expect(page.getByTestId('dates-research')).toHaveText('Research: 2026-12-05 → 2026-12-07');
});
