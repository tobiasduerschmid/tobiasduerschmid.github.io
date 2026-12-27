// The student speaks in Dead Air's conversations (design section 43): their line first, in the voice chosen for every
// interview of the site, its words on screen, then the crew's answer.
const { test, expect } = require('@playwright/test');
const { a11yCheckpoint } = require('./a11y-helpers');
const { graphicsLaunchOptions } = require('../scripts/chromium-launch-options.js');
const { finishedDeadAirVoyage } = require('./helpers/stargazer-voyages.js');

test.use({ launchOptions: graphicsLaunchOptions() });

const PREFERENCE = 'sebook-interview-student-voice';
const BOARD = '/games/stargazer/?mission=dead-air&view=deployment&phase=';
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const kite = page => page.locator('.board-kite');
const talk = page => page.getByRole('region', { name: 'Conversation' });
const yourVoice = page => talk(page).getByLabel('Your voice');
/** The clips that were started, with the moment each ended or was cut short. */
const heard = page => page.evaluate(() => window.heard);
const clips = async page => (await heard(page)).map(item => item.clip);
const saved = async page => (await page.context().cookies()).find(cookie => cookie.name === PREFERENCE)?.value;

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1360, height: 860 });
  await page.addInitScript(() => {
    window.heard = [];
    const { play } = HTMLMediaElement.prototype;
    HTMLMediaElement.prototype.play = function () {
      const clip = (this.getAttribute('src') || '').split('/').pop().split('.mp3')[0];
      if (/^(ask|crew|kite)-/.test(clip)) {
        const entry = { clip, rate: this.playbackRate, from: performance.now(), to: null };
        window.heard.push(entry);
        for (const end of ['ended', 'pause']) this.addEventListener(end, () => { entry.to ??= performance.now(); }, { once: true });
      }
      return play.call(this);
    };
  });
});

async function openMara(page) {
  await page.goto(BOARD + 'criteria');
  await button(kite(page), 'Talk to Mara').click({ timeout: 30000 });
  await button(talk(page), 'Go on').click();
  await expect(button(talk(page), 'And the second?')).toBeVisible();
}

test('the student asks first, their words on screen, and the answer comes once they are done', async ({ page }) => {
  await openMara(page);
  const before = (await clips(page)).length;
  await button(talk(page), 'And the second?').click();
  await expect(talk(page).getByText('And the second?')).toBeVisible();
  await expect.poll(async () => (await clips(page)).length, { timeout: 15000 }).toBe(before + 2);
  const [asked, answered] = (await heard(page)).slice(before);
  expect(asked.clip).toBe('ask-female-dead-air-mara-second');
  expect(answered.clip).toMatch(/^crew-/);
  expect(asked.to, 'the question is over').not.toBeNull();
  expect(answered.from).toBeGreaterThanOrEqual(asked.to);
  await expect(talk(page).locator('.board-crew-said')).toContainText('reserve computer');
  await expect(button(talk(page), 'What would you build?')).toBeFocused();
  expect((await clips(page)).filter(clip => clip === asked.clip)).toHaveLength(1);
  await a11yCheckpoint(page, 'a conversation with the student’s voice', { feature: 'voidbound', exclude: '.board-studio iframe' });
});

test('“Skip” and every other key end the student’s line, and the answer comes at once', async ({ page }) => {
  await openMara(page);
  await button(talk(page), 'And the second?').click();
  await expect(button(talk(page), 'Skip')).toBeFocused();
  await button(talk(page), 'Skip').click();
  await expect(talk(page).locator('.board-crew-said')).toContainText('reserve computer', { timeout: 700 });
  await expect.poll(async () => (await clips(page)).at(-1)).toMatch(/^crew-/);
});

test('without a choice made anywhere the voice is the first one, and a choice made here is the site’s from then on', async ({ page }) => {
  await openMara(page);
  await expect(yourVoice(page)).toHaveValue('drama3-female6');
  expect(await saved(page)).toBeUndefined();
  await yourVoice(page).selectOption({ label: 'Male' });
  await expect.poll(() => saved(page)).toBe('drama3-male-a');
  await button(talk(page), 'And the second?').click();
  await expect.poll(() => clips(page)).toContain('ask-male-dead-air-mara-second');
  await page.goto('/settings/');
  await expect(page.getByLabel('Your interview voice')).toHaveValue('drama3-male-a');
});

test('a choice made in another interview is used here', async ({ page, baseURL }) => {
  await page.context().addCookies([{ name: PREFERENCE, value: 'drama3-male-a', url: baseURL }]);
  await openMara(page);
  await expect(yourVoice(page)).toHaveValue('drama3-male-a');
  await button(talk(page), 'And the second?').click();
  await expect.poll(() => clips(page)).toContain('ask-male-dead-air-mara-second');
});

test('Kite’s speed and his switch hold for the student too; with the voices off the answer’s words come at once', async ({ page }) => {
  await page.goto(BOARD + 'criteria');
  await kite(page).getByLabel('Kite’s speed').selectOption('1.5');
  await button(kite(page), 'Talk to Mara').click({ timeout: 30000 });
  await button(talk(page), 'Go on').click();
  await button(talk(page), 'And the second?').click();
  await expect.poll(async () => (await heard(page)).find(item => item.clip.startsWith('ask-'))?.rate).toBe(1.5);
  await button(talk(page), 'That’s all for now').click();
  await expect.poll(() => clips(page)).toContain('ask-female-dead-air-talk-done');
  await button(talk(page), 'Go on').click();
  await button(kite(page), 'Kite’s voice').click();
  const before = (await clips(page)).length;
  await button(kite(page), 'Talk to the captain').click();
  await button(talk(page), 'Go on').click();
  await button(talk(page), 'What must never happen again?').click();
  await expect(button(talk(page), 'Skip')).toHaveCount(0);
  await expect(talk(page).locator('.board-crew-said')).toContainText('air stopping', { timeout: 700 });
  expect((await clips(page)).length).toBe(before);
});

test('a line that cannot be loaded stays text, and the answer comes', async ({ page }) => {
  await page.route(/\/speech\/ask-female-dead-air-mara-second\.mp3/, route => route.fulfill({ status: 404, body: '' }));
  await openMara(page);
  await button(talk(page), 'And the second?').click();
  await expect(talk(page).locator('.board-crew-said')).toContainText('reserve computer', { timeout: 3000 });
  await expect.poll(async () => (await clips(page)).at(-1)).toMatch(/^crew-/);
});

test('“Show me the log” is asked too, beside Kite’s keys, before Malik reads it', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto(BOARD + 'design');
  await expect(page.frameLocator('.board-studio iframe').locator('[data-diagram-select-node="host:RailA"]')).toBeVisible({ timeout: 30000 });
  for (const part of ['Warm spare', 'Watchdog']) {
    await kite(page).getByLabel('Part', { exact: true }).selectOption({ label: part });
    await kite(page).getByLabel('Runs on').selectOption({ label: 'Rail B computer' });
    await button(kite(page), 'Move').click();
    await expect.poll(() => page.frameLocator('.board-studio iframe').locator('[data-diagram-node="host:RailB"]').innerText()).toMatch(part === 'Watchdog' ? /monitor/ : /spare/);
  }
  await button(kite(page), 'Run my scenarios').click();
  await button(kite(page), 'Skip').click();
  await button(kite(page), 'No, go on').click({ timeout: 30000 });
  await button(kite(page), 'Show me the log').click();
  await expect(kite(page).getByText('You: Show me the log.')).toBeVisible();
  await expect.poll(async () => (await clips(page)).slice(-2), { timeout: 20000 }).toEqual(['ask-female-dead-air-malik-log', expect.stringMatching(/^crew-/)]);
  const [asked, read] = (await heard(page)).slice(-2);
  expect(read.from).toBeGreaterThanOrEqual(asked.to);
  await expect(kite(page).getByText('You: Show me the log.')).toHaveCount(0);
});

// Exercise 2's talks speak the student's question the same way: in the chosen voice, before the crew member answers.
for (const [voice, preference] of [['female', 'drama3-female6'], ['male', 'drama3-male-a']]) {
  test(`exercise 2: a question in a talk is said in the student’s ${voice} voice, and the answer comes after it`, async ({ page, baseURL }) => {
    test.setTimeout(90000);
    await page.context().addCookies([{ name: PREFERENCE, value: preference, url: baseURL }]);
    const voyage = structuredClone(await finishedDeadAirVoyage());
    voyage.current = 'new-instrument';
    await page.addInitScript(saved => { if (!localStorage.getItem('stargazer-voyage')) localStorage.setItem('stargazer-voyage', saved); }, JSON.stringify(voyage));
    await page.goto('/games/stargazer/?mission=new-instrument&phase=requirements');
    await button(page, 'Skip intro').click().catch(() => {});
    await button(page, 'Continue').click().catch(() => {});
    await button(kite(page), 'Talk to Mara').click({ timeout: 30000 });
    const question = button(talk(page), 'Is the heat camera the same kind as the optical one?');
    for (let turn = 0; turn < 6 && !(await question.count()); turn++) await button(talk(page), 'Go on').click();
    const before = (await clips(page)).length;
    await question.click();
    await expect.poll(async () => (await clips(page)).length, { timeout: 15000 }).toBeGreaterThanOrEqual(before + 2);
    const [asked, answered] = (await heard(page)).slice(before);
    expect(asked.clip).toBe(`ask-${voice}-new-instrument-m-q-format`);
    expect(answered.clip).toMatch(/^crew-/);
    expect(answered.from).toBeGreaterThanOrEqual(asked.to ?? Infinity);
  });
}

/**
 * The question keys of a talk keep the height of all their lines: no two keys overlap, and each key's words lie inside
 * its own box; the list scrolls inside the panel instead.
 */
async function expectKeysWhole(page, label) {
  const keys = await talk(page).locator('.board-crew-reply').evaluateAll(nodes => nodes.map(node => {
    const box = node.getBoundingClientRect();
    return { top: box.top, bottom: box.bottom, left: box.left, right: box.right, inside: node.scrollHeight <= node.clientHeight + 1 && node.scrollWidth <= node.clientWidth + 1, text: node.textContent };
  }));
  expect(keys.length, label).toBeGreaterThan(1);
  for (const key of keys) expect(key.inside, `${label}: “${key.text}” inside its box`).toBe(true);
  for (let i = 1; i < keys.length; i++) expect(keys[i].top, `${label}: “${keys[i].text}” below “${keys[i - 1].text}”`).toBeGreaterThanOrEqual(keys[i - 1].bottom - 0.5);
}

for (const [width, height] of [[1360, 860], [1280, 720]]) {
  test(`a talk’s question keys keep their whole height at ${width} by ${height}, in exercise 1 and in exercise 2`, async ({ page }) => {
    test.setTimeout(120000);
    await page.setViewportSize({ width, height });
    await openMara(page);
    await button(talk(page), 'And the second?').click();
    await expect(button(talk(page), 'What would you build?')).toBeVisible({ timeout: 20000 });
    await expectKeysWhole(page, 'exercise 1, Mara');
    const voyage = structuredClone(await finishedDeadAirVoyage());
    voyage.current = 'new-instrument';
    await page.evaluate(saved => localStorage.setItem('stargazer-voyage', saved), JSON.stringify(voyage));
    await page.goto('/games/stargazer/?mission=new-instrument&phase=requirements');
    await button(page, 'Skip intro').click().catch(() => {});
    await button(page, 'Continue').click().catch(() => {});
    await button(kite(page), 'Talk to Sophia').click({ timeout: 30000 });
    for (let turn = 0; turn < 6 && (await talk(page).locator('.board-crew-reply').count()) < 3; turn++) await button(talk(page), 'Go on').click();
    await expectKeysWhole(page, 'exercise 2, Sophia');
  });
}
