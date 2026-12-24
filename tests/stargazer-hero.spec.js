// The student's own SE Gym hero beside the crew on Dead Air's board (js/voidbound/hero/hero-view.mjs): who gets a
// picture, that its mouth follows the student's line, that it can hold still, and that it covers nothing.
const { test, expect } = require('@playwright/test');

const BOARD = '/games/stargazer/?mission=dead-air&phase=criteria&view=deployment';
const QUESTION = 'What must never happen again?';
const talk = page => page.getByRole('region', { name: 'Conversation' });
const hero = page => talk(page).getByRole('img', { name: 'You, as your SE Gym hero' });
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const speechMouth = page => hero(page).locator('.song-hero-expression-mouth');

/** Saves the Gym's default hero with `changes`, as the Gym does. */
async function saveHero(page, changes) {
  await page.goto('/robots.txt');
  await page.addScriptTag({ url: '/js/se-gym-hero-avatar.js' });
  await page.evaluate(({ kind = 'human', appearance, accessories = [] }) => {
    const saved = structuredClone(window.HeroAvatar.DEFAULTS);
    saved.kind = kind;
    Object.assign(saved.appearance, appearance);
    saved.outfit.accessories = accessories;
    window.HeroAvatar.saveAvatar(saved);
  }, changes);
}
const OWN = { appearance: { hairStyle: 'curly-bob', skin: '#754b39' }, accessories: ['glasses'] };

async function openTalk(page) {
  await page.goto(BOARD);
  await button(page.locator('.board-kite'), 'Talk to the captain').click({ timeout: 30000 });
  await expect(talk(page).getByRole('status')).not.toBeEmpty();
}
async function ask(page) {
  await button(talk(page), 'Go on').click();
  await button(talk(page), QUESTION).click();
  await expect(talk(page).getByText('You: ' + QUESTION)).toBeVisible();
}

test('the person the student made stands beside the crew, and speaks their question', async ({ page }) => {
  await saveHero(page, OWN);
  await openTalk(page);
  await expect(hero(page)).toBeVisible({ timeout: 15000 });
  await expect(speechMouth(page)).toBeHidden();
  await ask(page);
  await expect(speechMouth(page)).toBeVisible();
  // The answer comes once the question is over; then the smile is the student's own again.
  await expect(talk(page).getByRole('status')).not.toBeEmpty();
  await expect(speechMouth(page)).toBeHidden();
});

for (const [who, changes] of Object.entries({
  'the Bruin': { kind: 'bruin', ...OWN },
  'the Prof': { kind: 'tobias', ...OWN },
  'the default person': {},
  'no saved hero': null,
})) {
  test(`${who} leaves the conversation as it was`, async ({ page }) => {
    if (changes) await saveHero(page, changes);
    const artwork = [];
    page.on('request', request => { if (/se-gym-hero-template/.test(request.url())) artwork.push(request.url()); });
    await openTalk(page);
    await ask(page);
    await expect(talk(page).getByRole('status')).not.toBeEmpty();
    await expect(hero(page)).toHaveCount(0);
    expect(artwork).toEqual([]);
  });
}

test('under reduced motion the hero is a still, also while the student speaks', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await saveHero(page, OWN);
  await openTalk(page);
  await expect(hero(page)).toBeVisible({ timeout: 15000 });
  await ask(page);
  // Inside the frame only: its edge lights up while the student speaks.
  const { x, y, width, height } = await hero(page).boundingBox();
  const face = () => page.screenshot({ clip: { x: x + 10, y: y + 10, width: width - 20, height: height - 20 } });
  const first = await face();
  for (let picture = 0; picture < 5; picture++) expect((await face()).equals(first)).toBe(true);
});

test('a hero whose artwork does not load leaves the conversation as it was', async ({ page }) => {
  await saveHero(page, OWN);
  await page.route('**/se-gym-hero-template.svg', route => route.fulfill({ status: 503 }));
  const missing = page.waitForResponse('**/se-gym-hero-template.svg');
  await openTalk(page);
  await missing;
  await ask(page);
  await expect(talk(page).getByRole('status')).not.toBeEmpty();
  await expect(hero(page)).toHaveCount(0);
});

test('the hero covers no words, no control and none of the diagram', async ({ page }) => {
  await saveHero(page, OWN);
  await openTalk(page);
  await expect(hero(page)).toBeVisible({ timeout: 15000 });
  await button(talk(page), 'Go on').click();
  await expect(button(talk(page), QUESTION)).toBeVisible();
  for (const [width, height] of [[1280, 720], [1710, 1066], [390, 844], [320, 640]]) {
    await page.setViewportSize({ width, height });
    const picture = await hero(page).boundingBox();
    for (const other of [page.locator('.board-stage'), page.getByLabel('Your voice'), talk(page).getByRole('status'), button(talk(page), QUESTION)]) {
      const box = await other.boundingBox();
      const apart = picture.x >= box.x + box.width || box.x >= picture.x + picture.width || picture.y >= box.y + box.height || box.y >= picture.y + picture.height;
      expect(apart, `${width} by ${height}: ${other}`).toBe(true);
    }
  }
});

test('the hero does not print', async ({ page }) => {
  await saveHero(page, OWN);
  await openTalk(page);
  await expect(hero(page)).toBeVisible({ timeout: 15000 });
  await page.emulateMedia({ media: 'print' });
  await expect(hero(page)).toHaveCount(0);
});
