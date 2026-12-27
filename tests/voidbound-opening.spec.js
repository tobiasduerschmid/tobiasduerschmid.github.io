const { test, expect } = require('@playwright/test');
const { serveStargazerAudio } = require('./helpers/stargazer-audio');
const { auditInteractiveState } = require('./a11y-helpers');
const { graphicsLaunchOptions } = require('../scripts/chromium-launch-options');
const { installAreaFlashScreen, flashesAllowed } = require('./helpers/area-flash');

// The opening. It plays in the player of the story films, which has its tests in stargazer-story-film.spec.js. Here are those of what the opening brings along: its
// words, the answer that is heard over the picture before, its music that hands over to the theme of the bridge, its counting star, and where it leads.
test.beforeEach(serveStargazerAudio);
test.describe.configure({ timeout: 120000 });
// Only Chromium knows these options.
test.use({ launchOptions: [async ({ browserName, launchOptions }, use) => use(browserName === 'chromium' ? graphicsLaunchOptions() : launchOptions), { scope: 'worker' }], viewport: { width: 1280, height: 720 } });

const button = (page, name) => page.getByRole('button', { name, exact: true });
const film = page => page.getByRole('dialog', { name: 'Stargazer', exact: true });
const caption = page => film(page).locator('[data-film-caption]');
const mission = page => page.getByRole('heading', { name: 'Dead Air', exact: true });
const record = page => page.evaluate(async () => {
  const { opening, openingReel, themeBegins } = await import('/js/voidbound/opening-film.mjs');
  return { ...opening, themeBegins, cuts:openingReel.cuts.map(({ shot, scene, from, voice }) => ({ id:shot.id, scene, from, voice })) };
});
const recording = (page, name) => film(page).locator(`[data-film-${name}]`).evaluate(({ currentTime, paused, playbackRate }) => ({ at:currentTime, paused, rate:playbackRate }));
const seek = (page, seconds) => film(page).getByRole('slider', { name: 'Time in the intro' }).evaluate((control, to) => {
  control.value = to;
  control.dispatchEvent(new Event('input', { bubbles: true }));
}, seconds);
const playsFrom = (page, seconds) => expect.poll(async () => (await recording(page, 'sound')).at, { timeout: 40000 }).toBeGreaterThan(seconds);

let errors;
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    // The change to full screen would take the dialog out of the page for a moment.
    Element.prototype.requestFullscreen = () => Promise.reject(new Error('Not in this test'));
    // What plays outside of the page, such as the theme of the bridge.
    window.played = {};
    const { play } = HTMLMediaElement.prototype;
    HTMLMediaElement.prototype.play = function () {
      window.played[this.src.split('/').pop().split(/[.?]/)[0]] = this;
      return play.call(this);
    };
  });
});
test.afterEach(() => expect(errors).toEqual([]));

async function openIntro(page) {
  await page.goto('/games/stargazer/');
  await expect(button(page, 'Play intro')).toBeFocused({ timeout: 30000 });
}
async function play(page, from) {
  await openIntro(page);
  await button(page, 'Play intro').press('Enter');
  await playsFrom(page, .2);
  if (from === undefined) return;
  await seek(page, from);
  await playsFrom(page, from+.2);
}

test('the cover names the game and its subject, and nothing sounds before the student presses Play', async ({ page }) => {
  await openIntro(page);
  await expect(film(page)).toContainText('A software architecture adventure');
  await expect(film(page)).toContainText('A star twelve light-years away is counting in prime numbers.');
  expect(await page.evaluate(() => Object.values(window.played).filter(({ paused }) => !paused).length)).toBe(0);
  await auditInteractiveState(page, { label: 'opening, its cover' });
});

test('every line stands under the name of its speaker while it is spoken', async ({ page }) => {
  await play(page);
  await page.keyboard.press('Space');
  const { lines, length } = await record(page);
  for (const [i, { at, until, words }] of lines.entries()) {
    expect(until, words).toBeGreaterThan(at+.25);
    expect(until, words).toBeLessThanOrEqual((lines[i+1]?.at ?? length)+.001);
  }
  for (const { at, until, speaker, words } of lines) {
    await seek(page, (at+until)/2);
    await expect(caption(page)).toHaveText((speaker ? (speaker.role === 'Captain' ? 'Captain' : speaker.name.split(' ')[0])+': ' : '')+words);
  }
});

test('the captain answers Sophia in the picture of the private channel, and gives his order over the ship', async ({ page }) => {
  await openIntro(page);
  const { lines, cuts } = await record(page), sceneOf = words => {
    const { at } = lines.find(line => line.words.startsWith(words));
    return cuts.findLast(({ from }) => from <= at).scene;
  };
  expect(sceneOf('What might be waiting')).toBe('signal');
  expect(sceneOf('Let’s go and find out.')).toBe('signal');
  expect(sceneOf('All hands, brace for the jump.')).toBe('jump');
});

test('voices, music and effects stay together over that cut, and nothing ever plays faster or slower', async ({ page }) => {
  await play(page, 114);
  await playsFrom(page, 121);
  const [voices, ...others] = await Promise.all(['sound', 'music', 'effects'].map(name => recording(page, name)));
  for (const other of others) {
    expect(other.paused).toBe(false);
    expect(other.rate).toBe(1);
    expect(Math.abs(other.at-voices.at)).toBeLessThan(.25);
  }
});

test('under the last words the theme of the bridge takes over, and the film leads to the first mission', async ({ page }) => {
  await play(page, 216);
  const { themeBegins } = await record(page), theme = () => page.evaluate(() => window.played['hollow-signal'] && !window.played['hollow-signal'].paused);
  expect(themeBegins).toBeGreaterThan(217);
  expect(await theme()).toBeFalsy();
  await expect.poll(theme, { timeout: 30000 }).toBe(true);
  expect((await recording(page, 'sound')).at).toBeGreaterThan(themeBegins-.5);
  // Whoever goes back hears the music of the film again.
  await seek(page, 214);
  await expect.poll(theme).toBe(false);
  await seek(page, themeBegins-.5);
  await expect(film(page)).toBeHidden({ timeout: 30000 });
  await expect(mission(page)).toBeFocused();
  expect(await theme()).toBe(true);
  expect(new URL(page.url()).search).toBe('?screen=bridge');
  // The bridge comes up calmly, and any key brings all of it.
  await expect(page.locator('body')).toHaveAttribute('data-opening', /./);
  await page.keyboard.press('Shift');
  await expect(button(page, 'Continue')).toBeVisible();
});

test('whoever skips the opening before it begins gets a silent bridge', async ({ page }) => {
  await openIntro(page);
  await button(page, 'Skip intro').press('Enter');
  await expect(mission(page)).toBeFocused();
  await expect(button(page, 'Background music')).toHaveAttribute('aria-pressed', 'false');
  await expect(button(page, 'Automatic crew voices')).toHaveAttribute('aria-pressed', 'false');
});

test('with less flicker the star counts in shallow waves that do not flash', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'One browser is enough to judge the pictures.');
  await openIntro(page);
  await button(page, 'Reduce flicker').press('Enter');
  await expect(button(page, 'Reduce flicker')).toHaveAttribute('aria-pressed', 'true');
  test.skip(!await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')), 'Needs the camera.');
  await page.evaluate(installAreaFlashScreen);
  const seen = await page.evaluate(async () => {
    const [{ createVista }, { sceneTime, timing }, { dimming, dims }, { prologue }] = await Promise.all(['vista', 'edit', 'count', 'narrative'].map(name => import(`/js/voidbound/${name}.mjs`)));
    const shot = prologue.find(({ id }) => id === 'arrival-dark'), lead = timing(shot.id).lead/1000, all = dims(shot), from = all[0]-.5+lead;
    const paint = createVista(() => {}, 960), stage = document.createElement('div');
    const deepest = Math.max(...Array.from({ length:3000 }, (_, i) => dimming(shot, i/100)));
    const { flashes } = await window.areaFlashes(from, from+9, async time => {
      const plates = dimming(shot, time-lead);
      while (!paint(stage, shot.scene, sceneTime(shot.id, time), { plates, light:plates }, undefined, undefined, undefined, time-lead)) {
        if (paint.needsFallback()) throw new Error('Could not draw the star');
        await new Promise(requestAnimationFrame);
      }
      return stage.querySelector('canvas');
    });
    return { flashes, deepest, count:all.length };
  });
  expect(seen.count).toBe(18);
  expect(seen.deepest).toBeGreaterThan(.2);
  expect(seen.deepest).toBeLessThan(.4);
  expect(seen.flashes).toBeLessThanOrEqual(flashesAllowed);
});

test('without motion each scene shows one picture, and the text tells everything', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await play(page, 70);
  // Without the upper and lower edge, where the controls fade out.
  const { x, y, width, height } = await film(page).locator('.film-picture').boundingBox();
  const picture = () => page.screenshot({ clip: { x, y: y+height*.2, width, height: height*.5 } });
  // It is drawn a moment after the sound has begun.
  await expect(film(page).locator('.film-picture canvas').first()).toBeVisible();
  await page.waitForTimeout(700);
  const before = await picture();
  await page.waitForTimeout(1500); // The voices go on, and nothing else may move.
  expect((await picture()).equals(before)).toBe(true);
  await button(page, 'Read the scene').press('Enter');
  const text = page.getByRole('region', { name: 'The scene in words' }), { scenes, lines } = await record(page);
  expect(scenes).toHaveLength(10);
  for (const { title, picture } of scenes) {
    await expect(text.getByRole('heading', { name: new RegExp(title) })).toHaveCount(1);
    await expect(text).toContainText(picture);
  }
  for (const { words } of lines) await expect(text).toContainText(words);
  await auditInteractiveState(page, { label: 'opening, its text' });
});

test('a computer that cannot draw it shows a still for each scene and plays every voice', async ({ page }) => {
  await page.addInitScript(() => {
    const { getContext } = HTMLCanvasElement.prototype;
    HTMLCanvasElement.prototype.getContext = function (kind, ...how) { return /webgl/.test(kind) ? null : getContext.call(this, kind, ...how); };
  });
  await play(page, 80);
  const still = film(page).locator('.film-picture img');
  await expect(still).toBeVisible();
  await expect.poll(() => still.evaluate(({ naturalWidth }) => naturalWidth)).toBeGreaterThan(600);
  await playsFrom(page, 81);
});

for (const { name, width, height } of [{ name: 'an upright phone', width: 390, height: 844 }, { name: 'a phone on its side', width: 844, height: 390 }, { name: 'the narrowest screen', width: 320, height: 568 }]) {
  test(`words and controls stay on ${name} and keep apart`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await play(page);
    await page.keyboard.press('Space');
    const { lines } = await record(page);
    // The longest lines need the most room.
    for (const { at, until, words } of lines.toSorted((a, b) => b.words.length-a.words.length).slice(0, 4)) {
      await seek(page, (at+until)/2);
      await expect(caption(page)).toContainText(words);
      const { left, right, top, bottom } = await caption(page).locator('p').evaluate(line => line.getBoundingClientRect().toJSON());
      expect(left).toBeGreaterThanOrEqual(0);
      expect(right).toBeLessThanOrEqual(width);
      const controls = await film(page).locator('.film-controls').boundingBox(), bar = await film(page).locator('.film-bar').boundingBox();
      expect(bottom, words).toBeLessThanOrEqual(controls.y+1);
      expect(top, words).toBeGreaterThanOrEqual(bar.y+bar.height-1);
    }
  });
}
