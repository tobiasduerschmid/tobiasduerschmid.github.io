// The address of the place on screen (js/voidbound/voyage-address.mjs, design section 38): a reload or a pasted link
// lands on the same screen, phase and diagram view, without the film and the bridge before it.
const { test, expect } = require('@playwright/test');

const GAME = '/games/stargazer/';
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const film = page => page.locator('#prologue');
const board = page => page.locator('#exercise-room.is-board');
const phaseKey = (page, name) => page.getByRole('navigation', { name: 'Parts of this exercise' }).getByRole('button', { name: new RegExp(`^\\d\\. ${name}`) });
const viewKey = (page, name) => button(page.getByRole('group', { name: 'Diagram views' }), name);
const diagram = page => page.frameLocator('.board-studio iframe');
/** What the address says about the place, in the order it is written. */
const place = page => Object.fromEntries(new URL(page.url()).searchParams);

test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: 'reduce' }));

async function toCriteria(page) {
  await page.goto(GAME);
  await button(page, 'Skip intro').click();
  await button(page, 'Continue').click();
  await phaseKey(page, 'Requirements').click();
  await expect(viewKey(page, 'Availability')).toBeVisible({ timeout: 30000 });
}

test('a reload lands on the same phase and diagram view, straight away', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await toCriteria(page);
  const entries = await page.evaluate(() => history.length);
  await viewKey(page, 'Availability').click();
  await expect.poll(() => place(page)).toEqual({ mission: 'dead-air', phase: 'criteria', view: 'availability' });
  expect(await page.evaluate(() => history.length), 'Back is not filled with the places').toBe(entries);
  await page.reload();
  await expect(board(page)).toBeVisible();
  await expect(film(page)).toBeHidden();
  await expect(phaseKey(page, 'Requirements')).toHaveAttribute('aria-current', 'step');
  await expect(viewKey(page, 'Availability')).toHaveAttribute('aria-pressed', 'true', { timeout: 30000 });
  await expect(diagram(page).locator('[data-diagram-node="connector-instance:watch"]')).toBeVisible();
  expect(place(page)).toEqual({ mission: 'dead-air', phase: 'criteria', view: 'availability' });
  // Hearing Kite again changes nothing about the place.
  await button(page.locator('.board-kite'), 'Hear again').click();
  await expect(viewKey(page, 'Availability')).toHaveAttribute('aria-pressed', 'true');
  expect(errors).toEqual([]);
});

test('the address follows the phase, and goes back to the bridge with the student', async ({ page }) => {
  await page.goto(GAME);
  await button(page, 'Skip intro').click();
  await expect.poll(() => place(page)).toEqual({ screen: 'bridge' });
  await page.reload();
  await expect(button(page, 'Continue')).toBeVisible();
  await expect(film(page)).toBeHidden();
  await button(page, 'Continue').click();
  await expect.poll(() => place(page)).toEqual({ mission: 'dead-air', phase: 'understand', view: 'architecture' });
  await phaseKey(page, 'Design').click();
  await expect.poll(() => place(page)).toEqual({ mission: 'dead-air', phase: 'design', view: 'deployment' });
  await page.locator('#exercise-room [data-bridge]').click();
  await expect.poll(() => place(page)).toEqual({ screen: 'bridge' });
});

test('a pasted link wins over the saved place, and works for someone who never played', async ({ page }) => {
  await page.goto(GAME + '?mission=dead-air&phase=design&view=architecture');
  await expect(phaseKey(page, 'Design')).toHaveAttribute('aria-current', 'step', { timeout: 30000 });
  await expect(viewKey(page, 'Architecture')).toHaveAttribute('aria-pressed', 'true', { timeout: 30000 });
  await page.goto(GAME + '?mission=dead-air&phase=criteria&view=deployment');
  await expect(phaseKey(page, 'Requirements')).toHaveAttribute('aria-current', 'step', { timeout: 30000 });
  await expect(viewKey(page, 'Deployment')).toHaveAttribute('aria-pressed', 'true', { timeout: 30000 });
});

test('what the address gets wrong falls back to the saved place, and other settings in it stay', async ({ page }) => {
  await page.goto(GAME + '?mission=dead-air&phase=criteria&look=plain');
  await expect(phaseKey(page, 'Requirements')).toHaveAttribute('aria-current', 'step', { timeout: 30000 });
  await page.goto(GAME + '?look=plain&mission=dead-air&phase=launch&view=blueprint');
  await expect(phaseKey(page, 'Requirements')).toHaveAttribute('aria-current', 'step', { timeout: 30000 });
  await expect.poll(() => place(page)).toEqual({ look: 'plain', mission: 'dead-air', phase: 'criteria', view: 'deployment' });
  await expect(board(page)).not.toHaveAttribute('data-look', 'ship');
  // A view that Understand has not introduced yet gives way to the one it opens with.
  await page.evaluate(() => localStorage.clear());
  await page.goto(GAME + '?mission=dead-air&phase=understand&view=deployment');
  await expect.poll(() => place(page), { timeout: 30000 }).toEqual({ mission: 'dead-air', phase: 'understand', view: 'architecture' });
  // An exercise that is not open plays the film, as the plain address does.
  await page.goto(GAME + '?mission=no-such-exercise');
  await expect(button(page, 'Skip intro')).toBeVisible();
});
