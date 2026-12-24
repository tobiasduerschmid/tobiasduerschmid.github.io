// The crew's voices on Dead Air's board (design section 39): each line plays its own recording while its words stay on
// screen, as fast and as silent as the student chose for Kite, and never before the student has pressed something.
const { test, expect } = require('@playwright/test');

const BOARD = '/games/stargazer/?mission=dead-air&view=deployment&phase=';
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const kite = page => page.locator('.board-kite');
const talk = page => page.getByRole('region', { name: 'Conversation' });
const crewHeard = async page => (await page.evaluate(() => window.heard)).filter(item => item.clip.startsWith('crew-'));
const clipOf = async text => (await import('../js/voidbound/crew-clips.mjs')).crewClip(text);

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1360, height: 860 });
  // Every sound that starts, with its speed. The page counts as used from the first real press on, as in a browser
  // whose student just opened a link (the test's own look at the page would count as one).
  await page.addInitScript(() => {
    window.heard = [];
    let used = false;
    for (const kind of ['pointerdown', 'keydown']) addEventListener(kind, () => { used = true; }, { capture: true });
    Object.defineProperty(Navigator.prototype, 'userActivation', { get: () => ({ hasBeenActive: used, isActive: used }) });
    const { play } = HTMLMediaElement.prototype;
    HTMLMediaElement.prototype.play = function () {
      const clip = (this.getAttribute('src') || this.currentSrc).split('/').pop().split('.mp3')[0];
      window.heard.push({ clip, rate: this.playbackRate });
      return play.call(this);
    };
  });
});

test('Mara’s lines are heard one at a time as they come up, with their words on screen, and the last ends with the talk', async ({ page }) => {
  await page.goto(BOARD + 'criteria');
  await button(kite(page), 'Talk to Mara').click({ timeout: 30000 });
  const first = 'Before you start, two things aren’t up for discussion. They’re mine, so I’m pinning them on your board.';
  await expect(talk(page).getByRole('status')).toHaveText(first);
  await expect.poll(async () => (await crewHeard(page)).map(item => item.clip)).toEqual([await clipOf(first)]);
  await button(talk(page), 'Go on').click();
  const second = await talk(page).getByRole('status').innerText();
  expect(second).toContain('five watts between them');
  await expect.poll(async () => (await crewHeard(page)).map(item => item.clip)).toEqual([await clipOf(first), await clipOf(second)]);
});

test('Kite’s speed and his switch are the crew’s too', async ({ page }) => {
  await page.goto(BOARD + 'criteria');
  await kite(page).getByLabel('Kite’s speed').selectOption('1.5');
  await button(kite(page), 'Talk to Mara').click({ timeout: 30000 });
  await expect.poll(async () => (await crewHeard(page)).map(item => item.rate)).toEqual([1.5]);
  await button(talk(page), 'Go on').click();
  await button(talk(page), 'And the second?').click();
  await button(talk(page), 'That’s all for now').click();
  await button(talk(page), 'Go on').click();
  await button(kite(page), 'Kite’s voice').click();
  const before = (await crewHeard(page)).length;
  await button(kite(page), 'Talk to the captain').click();
  await expect(talk(page).getByRole('status')).toContainText('our whole crew has been on reserve air');
  await button(talk(page), 'Go on').click();
  await expect(talk(page).getByRole('status')).toContainText('So ask me anything.');
  expect((await crewHeard(page)).length, 'with the voices off').toBe(before);
});

test('nothing is said before the first press, a remark is said once, and after it Kite goes on', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto(BOARD + 'design');
  await expect(button(kite(page), 'Run my scenarios')).toBeVisible({ timeout: 30000 });
  await expect(page.frameLocator('.board-studio iframe').locator('[data-diagram-select-node="host:RailA"]')).toBeVisible({ timeout: 30000 });
  expect(await page.evaluate(() => window.heard)).toEqual([]);
  await kite(page).getByLabel('Part', { exact: true }).selectOption({ label: 'Watchdog' });
  await kite(page).getByLabel('Runs on').selectOption({ label: 'Reserve computer' });
  await button(kite(page), 'Move').click();
  await button(kite(page), 'Run my scenarios').click();
  await button(kite(page), 'Skip').click();
  const remark = page.locator('.board-remark', { hasText: 'Mara Chawla' });
  await expect(remark).toBeVisible({ timeout: 30000 });
  const words = await remark.locator('blockquote').innerText();
  await expect.poll(async () => (await crewHeard(page)).map(item => item.clip), { timeout: 30000 }).toEqual([await clipOf(words)]);
  // Her line first, as it stands first, then Kite's under it.
  await expect.poll(async () => (await page.evaluate(() => window.heard)).at(-1).clip, { timeout: 30000 }).toMatch(/^kite-/);
  expect((await crewHeard(page)).length, 'said once').toBe(1);
  // Coming back to the page shows the remark again without a word.
  await page.reload();
  await expect(remark).toBeVisible({ timeout: 30000 });
  await kite(page).getByRole('button', { name: /^Hint/ }).focus();
  await page.keyboard.press('Shift');
  expect(await crewHeard(page)).toEqual([]);
});

test('the crew and the student are heard from players that a press has unlocked, as Safari asks of a sound that comes later', async ({ page }) => {
  // In Safari a player made or loaded during a press may start by itself at any later time; any other is refused.
  await page.addInitScript(() => {
    const unlocked = new WeakSet();
    const inPress = () => Boolean(window.event?.isTrusted && ['click', 'keydown'].includes(window.event.type));
    const { load, play } = HTMLMediaElement.prototype;
    window.locked = [];
    HTMLMediaElement.prototype.load = function () { if (inPress()) unlocked.add(this); return load.call(this); };
    HTMLMediaElement.prototype.play = function () { if (!unlocked.has(this) && /\/(crew|student)-/.test(this.src)) window.locked.push(this.src); return play.call(this); };
  });
  await page.goto(BOARD + 'criteria');
  await button(kite(page), 'Talk to Mara').click({ timeout: 30000 });
  await expect.poll(async () => (await crewHeard(page)).length).toBe(1);
  await button(talk(page), 'Go on').click();
  await button(talk(page), 'And the second?').click();
  await expect.poll(async () => (await crewHeard(page)).length, { timeout: 20000 }).toBe(3);
  expect(await page.evaluate(() => window.locked)).toEqual([]);
});
