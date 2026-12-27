// The story clip after exercise 2, by its own address: a film that the browser draws live to its recording
// (js/voidbound/story-film.mjs) and that leads straight into exercise 3.
const { test, expect } = require('@playwright/test');
const { finishedVoyage } = require('./helpers/stargazer-voyages');
const { auditInteractiveState } = require('./a11y-helpers');
const { graphicsLaunchOptions } = require('../scripts/chromium-launch-options');

test.describe.configure({ timeout: 90000 });
// Only Chromium knows these options.
test.use({ launchOptions: [async ({ browserName, launchOptions }, use) => use(browserName === 'chromium' ? graphicsLaunchOptions() : launchOptions), { scope: 'worker' }] });

const CLIP = '/games/stargazer/?clip=new-instrument';
const button = (page, name) => page.getByRole('button', { name, exact: true });
const film = page => page.getByRole('dialog', { name: 'Cold Plates', exact: true });
const text = page => page.getByRole('region', { name: 'The scene in words' });
const exercise = page => page.getByRole('dialog', { name: 'Keep Watching the Star' });
const place = page => Object.fromEntries(new URL(page.url()).searchParams);
const slider = page => film(page).getByRole('slider', { name: 'Time in the clip' });
/** The film comes in two recordings, its voices ('sound') and its 'music'. The voices are its clock, which a student sees in the slider and hears. */
const clock = (page, recording = 'sound') => film(page).locator(`[data-film-${recording}]`).evaluate(sound => ({ at: sound.currentTime, paused: sound.paused }));
/** Moves the slider to a second of the film, as a hand would. */
const seek = (page, seconds) => slider(page).evaluate((control, to) => {
  control.value = to;
  control.dispatchEvent(new Event('input', { bubbles: true }));
}, seconds);
/** What the picture looks like, as the student sees it, small enough to compare. */
const look = async page => (await film(page).locator('.film-picture').screenshot()).toString('base64');

/** The share of two looks, 0 to 1, that differs clearly. */
const apart = (page, ...looks) => page.evaluate(async pictures => {
  const [one, other] = await Promise.all(pictures.map(async picture => {
    const image = Object.assign(new Image(), { src: `data:image/png;base64,${picture}` });
    await image.decode();
    const sheet = new OffscreenCanvas(image.width, image.height).getContext('2d');
    sheet.drawImage(image, 0, 0);
    return sheet.getImageData(0, 0, image.width, image.height).data;
  }));
  let differ = 0;
  for (let i = 0; i < one.length; i += 4) if (Math.abs(one[i]-other[i]) + Math.abs(one[i+1]-other[i+1]) + Math.abs(one[i+2]-other[i+2]) > 90) differ++;
  return differ / (one.length/4);
}, looks);

/** Moves a stopped film whose captions are off to a second, and waits until its picture has come and stands. */
async function standAt(page, seconds) {
  const before = await look(page);
  await seek(page, seconds);
  await expect(async () => {
    const now = await look(page);
    // The words of a card can come before the picture. They are small.
    expect(await apart(page, before, now), 'another picture').toBeGreaterThan(.03);
    // A slow computer reads here that it is still loading.
    await expect(film(page).getByRole('status')).toHaveText('');
    expect(await look(page) === now, 'a picture that stands').toBe(true);
  }).toPass({ timeout: 30000 });
  return look(page);
}

let errors;
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', error => errors.push(error.message));
  // Full screen would change the size of the window under a test that compares pictures. One test wants it back.
  await page.addInitScript(() => {
    window.fullScreen = Element.prototype.requestFullscreen;
    Element.prototype.requestFullscreen = () => Promise.reject(new Error('Not in this test'));
  });
  await page.addInitScript(voyage => localStorage.setItem('stargazer-voyage', voyage), JSON.stringify(await finishedVoyage('new-instrument')));
});
test.afterEach(() => expect(errors).toEqual([]));

/** The clip by its address, waiting behind its cover. */
async function openClip(page) {
  await page.goto(CLIP);
  await expect(button(page, 'Play clip')).toBeFocused({ timeout: 30000 });
}

async function play(page) {
  await openClip(page);
  await button(page, 'Play clip').click();
  // The first scene has to be made ready, which takes a slow computer a while.
  await expect.poll(async () => (await clock(page)).at, { timeout: 30000 }).toBeGreaterThan(.3);
}

/**
 * The clip as it follows directly on an exercise: it begins by itself, without its cover. To play the exercise first would
 * take minutes, so the game is told to leave the cover out, and a click on the bridge stands for the exercise's last button.
 */
async function followExercise(page) {
  await page.route('**/js/voidbound/game.mjs', async route => {
    const answer = await route.fetch(), code = await answer.text(), uncovered = code.replace('screenFilm(place.clip, true)', 'screenFilm(place.clip, false)');
    expect(uncovered === code, 'the game opens the clip of an address with its cover').toBe(false);
    await route.fulfill({ response: answer, body: uncovered });
  });
  await page.goto('/games/stargazer/?screen=bridge');
  await expect(button(page, 'Continue')).toBeVisible({ timeout: 30000 });
  await page.mouse.click(5, 5);
  await page.evaluate(address => {
    history.pushState({}, '', address);
    dispatchEvent(new PopStateEvent('popstate'));
  }, CLIP);
}

test('the clip starts in full screen and plays on there, and Escape does not cost it', async ({ page }) => {
  await page.addInitScript(() => { Element.prototype.requestFullscreen = window.fullScreen; });
  await play(page);
  await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(true);
  // On top of the page again, so a hand reaches it.
  await button(page, 'Pause').click();
  await expect(button(page, 'Play')).toBeVisible();
  await page.evaluate(() => document.exitFullscreen());
  await page.keyboard.press('Escape');
  await expect(film(page)).toBeVisible();
});

test('a button leaves full screen and returns to it, and the clip goes on', async ({ page }) => {
  await openClip(page);
  await page.evaluate(() => { Element.prototype.requestFullscreen = window.fullScreen; });
  await button(page, 'Play clip').click();
  await button(page, 'Full screen').or(button(page, 'Leave full screen')).first().waitFor();
  const isFull = () => page.evaluate(() => Boolean(document.fullscreenElement));
  if (!await isFull()) await button(page, 'Full screen').click();
  await expect.poll(isFull).toBe(true);
  await page.mouse.move(300, 300);
  await button(page, 'Leave full screen').click();
  await expect.poll(isFull).toBe(false);
  await expect(button(page, 'Full screen')).toBeVisible();
  const { at } = await clock(page);
  await expect.poll(async () => (await clock(page)).at, { timeout: 30000 }).toBeGreaterThan(at);
});

test('after an exercise the clip begins by itself, and Space stops it', async ({ page }) => {
  await followExercise(page);
  await expect.poll(async () => (await clock(page)).at, { timeout: 30000 }).toBeGreaterThan(.3);
  await page.keyboard.press('Space');
  await expect.poll(async () => (await clock(page)).paused).toBe(true);
  await expect(button(page, 'Play')).toBeVisible();
});

test('nothing plays before the student asks, and the end of the film is the beginning of exercise 3', async ({ page }) => {
  await openClip(page);
  expect(await clock(page)).toEqual({ at: 0, paused: true });
  await button(page, 'Play clip').click();
  await expect.poll(async () => (await clock(page)).at, { timeout: 30000 }).toBeGreaterThan(.3);
  await seek(page, 268.5);
  await expect(exercise(page)).toBeVisible({ timeout: 30000 });
  await expect(film(page)).toBeHidden();
  expect(place(page).mission).toBe('keep-watching');
});

test('a picture of the film stands behind the cover, although the film itself begins in the dark', async ({ page }) => {
  await openClip(page);
  // How bright the brightest place of the picture is, away from the button.
  const brightest = async () => page.evaluate(async picture => {
    const image = new Image(), pen = new OffscreenCanvas(64, 36).getContext('2d');
    image.src = 'data:image/png;base64,' + picture;
    await image.decode();
    pen.drawImage(image, 0, 0, 64, 36);
    return Math.max(...pen.getImageData(0, 24, 64, 12).data.filter((_, i) => i % 4 < 3));
  }, await look(page));
  await expect.poll(brightest, { timeout: 30000 }).toBeGreaterThan(40);
});

test('the title page says what the clip is about, and goes away when it begins', async ({ page }) => {
  await openClip(page);
  const about = film(page).getByText('Now the crew of the Stargazer looks into the shell around the star');
  await expect(about).toBeVisible();
  await expect(film(page).getByText('After the new instrument')).toBeVisible();
  await button(page, 'Play clip').click();
  await expect(about).toBeHidden();
});

test('Play works before the pictures behind the cover have loaded', async ({ page }) => {
  await page.route('**/js/voidbound/cold-plates-shots.mjs', async route => {
    await new Promise(resolve => setTimeout(resolve, 1500));
    await route.continue();
  });
  await play(page);
});

test('the music starts, jumps and stops with the voices', async ({ page }) => {
  await play(page);
  const together = async () => {
    const [voices, music] = await Promise.all([clock(page), clock(page, 'music')]);
    return voices.paused === music.paused && Math.abs(voices.at-music.at) < .25;
  };
  await expect.poll(together).toBe(true);
  await seek(page, 120);
  await expect.poll(async () => (await clock(page)).at, { timeout: 30000 }).toBeGreaterThan(120.3);
  await expect.poll(together).toBe(true);
  await button(page, 'Pause').click();
  await expect.poll(async () => (await clock(page, 'music')).paused).toBe(true);
  expect(await together()).toBe(true);
});

test('the film goes on without its music if that cannot be loaded', async ({ page }) => {
  await page.route('**/cold-plates-music.m4a', route => route.fulfill({ status: 404 }));
  await play(page);
});

test('the sound effects are a recording of their own: they keep to the voices, and the film goes on without them', async ({ page }) => {
  await play(page);
  const apart = async () => { const [voices, effects] = [await clock(page), await clock(page, 'effects')]; return effects.paused ? Infinity : Math.abs(effects.at-voices.at); };
  await expect.poll(apart).toBeLessThan(.5);
  await button(page, 'Pause').click();
  await expect.poll(async () => (await clock(page, 'effects')).paused).toBe(true);
  await film(page).locator('[data-film-effects]').evaluate(effects => { effects.removeAttribute('src'); effects.load(); });
  await button(page, 'Play').click();
  const from = (await clock(page)).at;
  await expect.poll(async () => (await clock(page)).at).toBeGreaterThan(from+.5);
});

test('Skip leads to exercise 3 at once, also before the film has begun', async ({ page }) => {
  await openClip(page);
  await button(page, 'Skip clip').click();
  await expect(exercise(page)).toBeVisible();
  await expect(film(page)).toBeHidden();
});

test('Back from the exercise returns to the film', async ({ page }) => {
  await openClip(page);
  await button(page, 'Skip clip').click();
  await expect(film(page)).toBeHidden();
  await page.goBack();
  await expect(button(page, 'Play clip')).toBeVisible({ timeout: 30000 });
  expect(place(page)).toEqual({ clip: 'new-instrument' });
});

test('Escape stops the film but never leaves it', async ({ page }) => {
  await play(page);
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await clock(page)).paused).toBe(true);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(film(page)).toBeVisible();
});

test('the line that is spoken can be read, once, with the name of the speaker', async ({ page }) => {
  await play(page);
  // The line runs from 61.62 to 65.02. Seek into it so the check
  // also works when the computer needs time to prepare this scene.
  await seek(page, 63);
  const line = film(page).getByText('Malik: You can’t wrap a star in soap bubbles.').filter({ visible: true });
  await expect(line).toHaveCount(1);
  // A caption can have its place and still lie under the picture. Hit testing says what is on top.
  expect(await line.evaluate(words => {
    words.parentElement.style.pointerEvents = 'auto';
    const { x, y, width, height } = words.getBoundingClientRect(), top = document.elementFromPoint(x+width/2, y+height/2);
    words.parentElement.style.pointerEvents = '';
    return words.contains(top);
  }), 'the caption lies over the picture').toBe(true);
  await expect(film(page).getByText('So I was wrong about the power plant.').filter({ visible: true })).toHaveCount(0);
});

test('the picture moves while the film plays and stands while it is stopped', async ({ page }) => {
  await play(page);
  await seek(page, 72);
  await expect.poll(async () => (await clock(page)).at).toBeGreaterThan(72.2);
  const before = await look(page);
  await expect.poll(() => look(page)).not.toBe(before);
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await clock(page)).paused).toBe(true);
  // The last picture may still be on its way.
  await expect(async () => expect(await look(page)).toBe(await look(page))).toPass();
});

test('a film that stands still keeps its picture while the next scenes are made ready', async ({ page }) => {
  await play(page);
  await page.keyboard.press('Space');
  await button(page, 'Captions').click();
  const stands = await standAt(page, 31);
  // Nothing says when the scenes behind it are ready. Six seconds is longer than they take here.
  for (let second = 0; second < 6; second++) {
    await page.waitForTimeout(1000);
    expect(await look(page) === stands, `the same picture after ${second + 1} seconds`).toBe(true);
  }
});

test('a moment looks the same whatever was shown before it', async ({ page }) => {
  await play(page);
  await page.keyboard.press('Space');
  await button(page, 'Captions').click();
  const first = await standAt(page, 223);
  await standAt(page, 250);
  expect(await standAt(page, 223) === first, 'the four at the window').toBe(true);
});

test('a scene that the film plays into looks as it does after a jump to it', async ({ page }) => {
  // The mugs before the blurred star. Their scene is made ready bit by bit while the one before it is on screen, if that lasts long enough.
  const mugs = 152;
  await play(page);
  await seek(page, mugs-7);
  await expect.poll(async () => (await clock(page)).at, { timeout: 30000 }).toBeGreaterThan(mugs-1);
  await page.keyboard.press('Space');
  await button(page, 'Captions').click();
  await expect.poll(async () => (await clock(page)).paused).toBe(true);
  const { at } = await clock(page), played = await look(page);
  // The slider goes in tenths of a second, and this is about the very same moment.
  await slider(page).evaluate(control => { control.step = 'any'; });
  await standAt(page, 223);
  const jumped = await standAt(page, at);
  // Steam and grain make up to half a hundredth. A star without its shell made nearly three.
  expect(await apart(page, played, jumped), 'the share of the picture that differs').toBeLessThan(.012);
});

test('the film goes on moving after the graphics card was taken away for a moment', async ({ page }) => {
  await play(page);
  // The scenery and the game's camera draw on the card. The browser gives a page its contexts back after a while.
  await film(page).locator('canvas.film-scenery, .film-engine canvas').evaluateAll(canvases => {
    for (const canvas of canvases) {
      const card = canvas.getContext('webgl2').getExtension('WEBGL_lose_context');
      card.loseContext();
      if (!canvas.matches('.film-scenery')) setTimeout(() => card.restoreContext(), 500);
    }
  });
  await expect.poll(() => film(page).locator('canvas.film-scenery').evaluate(canvas => canvas.getContext('webgl2').isContextLost()).catch(() => true), { timeout: 30000 }).toBe(false);
  const { at } = await clock(page);
  await expect.poll(async () => (await clock(page)).at, { timeout: 30000 }).toBeGreaterThan(at+.5);
  const before = await look(page);
  await expect.poll(() => look(page)).not.toBe(before);
});

test('a computer that cannot draw the clip sees stills, and hears everything', async ({ page }) => {
  await page.addInitScript(() => {
    const { getContext } = HTMLCanvasElement.prototype;
    HTMLCanvasElement.prototype.getContext = function (kind, ...options) { return kind === 'webgl2' ? null : getContext.call(this, kind, ...options); };
  });
  await play(page);
  await expect(film(page).locator('.film-picture img')).toHaveCount(1);
  await expect(film(page).getByRole('status')).toHaveText('This computer shows stills instead of the moving clip.');
});

test('a scene whose files do not come stops the film with a way on, and plays once they are there', async ({ page }) => {
  let broken = true;
  await page.route('**/night-desk.webp', route => broken ? route.fulfill({ status: 503 }) : route.fallback());
  await play(page);
  await seek(page, 152);
  await expect(button(page, 'Play clip')).toBeVisible({ timeout: 30000 });
  await expect(film(page).getByRole('status')).toHaveText('The clip could not be loaded. Try again, or skip it and go on.');
  broken = false;
  await button(page, 'Play clip').click();
  await expect.poll(async () => (await clock(page)).at, { timeout: 30000 }).toBeGreaterThan(152.3);
  await expect(film(page).locator('canvas.film-scenery')).toHaveCount(1);
});

test('Play retries a missing portrait and returns to live faces', async ({ page }) => {
  const address = '**/voidbound/hana.webp';
  await page.route(address, route => route.fulfill({ status: 503 }));
  await openClip(page);
  await expect(film(page).getByRole('status')).toContainText('Try again', { timeout: 30000 });
  await page.unroute(address);
  await button(page, 'Play clip').click();
  await expect.poll(async () => (await clock(page)).at, { timeout: 30000 }).toBeGreaterThan(.3);
  await seek(page, 33);
  await expect(film(page).getByText('Sophia: Nice work, Architect.').filter({ visible: true })).toHaveCount(1, { timeout: 30000 });
  await expect(film(page).locator('canvas.film-scenery')).toBeVisible();
  await expect(film(page).getByRole('status')).toHaveText('');
});

test('a headset or a media key can stop the film, and one click lets it go on', async ({ page }) => {
  await play(page);
  await film(page).locator('[data-film-sound]').evaluate(voices => voices.pause());
  await button(page, 'Play').click();
  await expect(button(page, 'Pause')).toBeVisible();
  await expect.poll(async () => (await clock(page)).paused).toBe(false);
});

test('whoever is told to skip can see how, also when the controls had gone', async ({ page }) => {
  await play(page);
  await expect(film(page).locator('.film-bar')).toHaveCSS('opacity', '0', { timeout: 15000 });
  await film(page).locator('[data-film-sound]').evaluate(voices => voices.dispatchEvent(new Event('error')));
  await expect(film(page).getByRole('status')).toHaveText('The clip could not be loaded. Try again, or skip it and go on.');
  await expect(film(page).locator('.film-bar')).toHaveCSS('opacity', '1');
});

test('an arrow key moves the film by about a sentence, wherever the focus is', async ({ page }) => {
  await play(page);
  await page.keyboard.press('Space');
  await seek(page, 60);
  for (const place of [film(page), button(page, 'Captions'), slider(page)]) {
    await place.focus();
    await page.keyboard.press('ArrowRight');
    await expect(slider(page)).toHaveValue('65');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await expect(slider(page)).toHaveValue('55');
    await expect.poll(async () => (await clock(page)).at).toBeCloseTo(55, 0);
    await page.keyboard.press('ArrowRight');
    await expect(slider(page)).toHaveValue('60');
  }
});

test('End leads to the last scene, not out of the film', async ({ page }) => {
  await play(page);
  await slider(page).focus();
  await page.keyboard.press('End');
  await expect(slider(page)).toHaveAttribute('aria-valuetext', /Your task/);
  // It plays from there.
  const { at } = await clock(page);
  await expect.poll(async () => (await clock(page)).at).toBeGreaterThan(at+.5);
  await expect(exercise(page)).toBeHidden();
});

test('a click on the picture stops the film and lets it go on, even if the mouse has rested', async ({ page }) => {
  await play(page);
  await page.mouse.move(640, 300);
  await expect(film(page)).toHaveClass(/is-quiet/);
  await page.mouse.down();
  await page.mouse.up();
  await expect.poll(async () => (await clock(page)).paused).toBe(true);
  await expect(button(page, 'Play')).toBeVisible();
  await page.mouse.click(640, 300);
  await expect.poll(async () => (await clock(page)).paused).toBe(false);
});

test('captions can be switched off and on again', async ({ page }) => {
  await play(page);
  await page.keyboard.press('Space');
  await seek(page, 60.8);
  const line = film(page).getByText('Malik: You can’t wrap a star in soap bubbles.').filter({ visible: true });
  await seek(page, 63);
  await expect(line).toHaveCount(1);
  await button(page, 'Captions').click();
  await expect(button(page, 'Captions')).toHaveAttribute('aria-pressed', 'false');
  await expect(line).toHaveCount(0);
  await button(page, 'Captions').click();
  await expect(line).toHaveCount(1);
});

test('the slider leads to any moment, and says which one in words', async ({ page }) => {
  await play(page);
  await page.keyboard.press('Space');
  await seek(page, 152);
  await expect(slider(page)).toHaveAttribute('aria-valuetext', '2:32, Waiting');
  await expect.poll(async () => (await clock(page)).at).toBeCloseTo(152, 0);
  await slider(page).focus();
  await page.keyboard.press('Home');
  await expect(slider(page)).toHaveAttribute('aria-valuetext', '0:00, Night watch');
});

test('whoever wants no motion sees one held picture for each scene, drawn like the film, and hears everything', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await play(page);
  await expect(film(page).locator('.film-picture img')).toHaveCount(0);
  await page.keyboard.press('Space');
  await button(page, 'Captions').click();
  // The film flies around the star here. The held picture stands, while the voices go on.
  const shown = await standAt(page, 38), { at } = await clock(page);
  await button(page, 'Play').click();
  await expect.poll(async () => (await clock(page)).at, { timeout: 15000 }).toBeGreaterThan(at+1.5);
  await button(page, 'Pause').click();
  expect(await apart(page, shown, await look(page))).toBeLessThan(.005);
  expect(await apart(page, shown, await standAt(page, 72))).toBeGreaterThan(.05);
});

test('motion can be switched off and on again in the middle of the film', async ({ page }) => {
  await play(page);
  const motion = film(page).getByRole('button', { name: 'Reduce motion', exact: true });
  await page.keyboard.press('Space');
  await button(page, 'Captions').click();
  const moving = await standAt(page, 38);
  await motion.click();
  await expect.poll(async () => apart(page, moving, await look(page)), { message: 'the picture that stands for the scene', timeout: 20000 }).toBeGreaterThan(.03);
  await motion.click();
  await expect.poll(async () => apart(page, moving, await look(page)), { message: 'the moment itself again', timeout: 20000 }).toBeLessThan(.005);
});

test('flicker can be reduced before the film and in the middle of it: then the star goes on shining in a dim', async ({ page }) => {
  await openClip(page);
  const flicker = film(page).getByRole('button', { name: 'Reduce flicker', exact: true });
  await expect(flicker).toHaveAttribute('aria-pressed', 'false');
  await button(page, 'Play clip').click();
  await expect.poll(async () => (await clock(page)).at, { timeout: 30000 }).toBeGreaterThan(.3);
  await page.keyboard.press('Space');
  await button(page, 'Captions').click();
  // In the middle of the first of five dims, before the whole ball.
  const dark = await standAt(page, 82.2);
  await flicker.click();
  await expect(flicker).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => apart(page, dark, await look(page)), { message: 'the star shines', timeout: 20000 }).toBeGreaterThan(.03);
  await flicker.click();
  await expect(flicker).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(async () => apart(page, dark, await look(page)), { message: 'the full dim is back', timeout: 20000 }).toBeLessThan(.005);
});

test('Space stops the film and lets it go on', async ({ page }) => {
  await play(page);
  await page.keyboard.press('Space');
  await expect.poll(async () => (await clock(page)).paused).toBe(true);
  await page.keyboard.press('Space');
  await expect.poll(async () => (await clock(page)).paused).toBe(false);
});

test('the scene can be read instead: the text opens where the film is and stops it, and Escape returns to the button', async ({ page }) => {
  await play(page);
  await seek(page, 72);
  await button(page, 'Read the scene').click();
  const here = text(page).getByRole('heading', { name: 'Into the dark (1:07)' });
  await expect(here).toBeFocused();
  await expect(here).toBeInViewport();
  await expect(text(page).getByRole('heading', { name: 'Waiting (2:30)' })).not.toBeInViewport();
  expect((await clock(page)).paused).toBe(true);
  await expect(text(page).getByRole('heading').first()).toHaveText('Night watch (0:00)');
  await expect(text(page)).toContainText('Make it work for both of them.');
  // A line that is shown in three captions is one paragraph here.
  await expect(text(page).getByText('Sophia: The plates never warmed up, not once in the whole count. Do you know what that means? They’re mirrors!')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(text(page)).toBeHidden();
  await expect(button(page, 'Read the scene')).toBeFocused();
});

test('the text goes away when the film goes on, because it lies over the picture', async ({ page }) => {
  await play(page);
  await button(page, 'Read the scene').click();
  await expect(text(page)).toBeVisible();
  await button(page, 'Play').click();
  await expect(text(page)).toBeHidden();
  await expect.poll(async () => (await clock(page)).paused).toBe(false);
});

test('a screen reader hears what each scene shows as it begins', async ({ page }) => {
  await play(page);
  const told = film(page).locator('[aria-live]');
  await expect(told).toContainText('The Stargazer');
  await seek(page, 134);
  await expect(told).toContainText('telescope');
});

for (const [name, size] of [['a laptop', { width: 1280, height: 720 }], ['a phone', { width: 375, height: 812 }], ['a phone held sideways', { width: 812, height: 375 }]]) {
  test(`the whole picture and every control fit on ${name}`, async ({ page }) => {
    await page.setViewportSize(size);
    await openClip(page);
    const bar = ['Audio settings', 'Reduce motion', 'Reduce flicker', 'Read the scene', 'Skip clip'];
    const fits = async (names, ...others) => {
      for (const part of [...names.map(name => film(page).getByRole('button', { name, exact: true })), ...others]) await expect(part).toBeInViewport({ ratio: 1 });
      expect(await film(page).evaluate(room => room.scrollWidth <= room.clientWidth && room.scrollHeight <= room.clientHeight), 'nothing to scroll').toBe(true);
    };
    // Behind the title page the picture fills the room, and its sides may be cut off.
    await fits([...bar, 'Play clip'], film(page).getByText('After the new instrument'), film(page).getByText('Now the crew of the Stargazer looks into'));
    await button(page, 'Play clip').click();
    await expect.poll(async () => (await clock(page)).at, { timeout: 30000 }).toBeGreaterThan(.3);
    await page.keyboard.press('Space');
    await fits([...bar, 'Play', 'Captions', 'Full screen'], slider(page), film(page).locator('.film-picture'));
  });
}

test('a phone held sideways gives the film its whole height', async ({ page }) => {
  await page.setViewportSize({ width: 740, height: 340 });
  await play(page);
  expect((await film(page).locator('.film-picture').boundingBox()).height).toBeCloseTo(340, 0);
});

test('nothing reaches beyond a narrow screen while somebody speaks', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await play(page);
  await page.keyboard.press('Space');
  await seek(page, 58);
  await expect(film(page).getByText('They’re as thin as a soap bubble, with a mirror on both sides.').filter({ visible: true })).toHaveCount(1);
  expect(await film(page).evaluate(room => room.scrollWidth <= room.clientWidth)).toBe(true);
});

test.describe('with a finger', () => {
  test.use({ hasTouch: true, viewport: { width: 812, height: 375 } });
  test('a tap where Skip was only brings the controls back', async ({ page }) => {
    await play(page);
    const { x, y, width, height } = await button(page, 'Skip clip').boundingBox();
    await expect(film(page).locator('.film-bar')).toHaveCSS('opacity', '0', { timeout: 15000 });
    await page.touchscreen.tap(x+width/2, y+height/2);
    await expect(film(page).locator('.film-bar')).toHaveCSS('opacity', '1');
    // The film is still going on a second later.
    const { at } = await clock(page);
    await expect.poll(async () => (await clock(page)).at).toBeGreaterThan(at+1);
  });
  test('a tap on the picture shows the controls and lets the film go on', async ({ page }) => {
    await play(page);
    for (const quiet of ['0', '1']) {
      await expect(film(page).locator('.film-bar')).toHaveCSS('opacity', quiet, { timeout: 15000 });
      await page.touchscreen.tap(400, 180);
      await expect(film(page).locator('.film-bar')).toHaveCSS('opacity', '1');
    }
    const { at } = await clock(page);
    await expect.poll(async () => (await clock(page)).at).toBeGreaterThan(at+1);
  });
});

test('the cover and the text meet WCAG 2.2 AA', async ({ page }) => {
  await openClip(page);
  await auditInteractiveState(page, 'the film’s cover');
  await button(page, 'Read the scene').click();
  await auditInteractiveState(page, 'the film’s text');
});

// A reader can have the page of yesterday in the cache and the scripts of today.
test('a page from before the film starts the game, and the clip’s address leads on to exercise 3', async ({ page }) => {
  await page.route('**/games/stargazer/**', async route => {
    const answer = await route.fetch();
    const html = await answer.text();
    await route.fulfill({ response: answer, body: html.replace(/<dialog id="story-film"[^]*?<\/dialog>/, '') });
  });
  await page.goto('/games/stargazer/?screen=bridge');
  await expect(button(page, 'Continue')).toBeVisible({ timeout: 30000 });
  await page.goto(CLIP);
  await expect(exercise(page)).toBeVisible({ timeout: 30000 });
});

test('a film that cannot be loaded says so, and the student can go on or try again', async ({ page }) => {
  let broken = true;
  await page.route(/\/assets\/voidbound\/film\/.*\.m4a/, route => broken ? route.fulfill({ status: 404 }) : route.fallback());
  await openClip(page);
  await button(page, 'Play clip').click();
  await expect(film(page).getByRole('status')).toHaveText('The clip could not be loaded. Try again, or skip it and go on.');
  await expect(button(page, 'Skip clip')).toBeVisible();
  broken = false;
  await button(page, 'Play clip').click();
  await expect.poll(async () => (await clock(page)).at, { timeout: 30000 }).toBeGreaterThan(.3);
  await expect(film(page).getByRole('status')).toHaveText('');
});

test('a paused jump into the roll call shows Mara’s name and role on the first picture', async ({ page }) => {
  await page.goto('/games/stargazer/?clip=all');
  await button(page, 'Play intro').click();
  await button(page, 'Pause').click();
  const intro = page.getByRole('dialog', { name:'Stargazer', exact:true });
  await intro.getByRole('slider', { name:'Time in the intro' }).evaluate(control => {
    control.value = '83.5';
    control.dispatchEvent(new Event('input', { bubbles:true }));
  });
  await expect(intro.getByText('Mara Chawla Chief engineer', { exact:true })).toBeVisible({ timeout:30000 });
  await expect(button(page, 'Play')).toBeVisible();
});

test('one address shows the opening and every story clip in order, and then the bridge', async ({ page }) => {
  await page.goto('/games/stargazer/?clip=all');
  const shown = name => page.getByRole('dialog', { name, exact: true });
  // Nothing plays before the student asks; after that each film follows the one before by itself.
  await expect(shown('Stargazer').getByRole('button', { name: 'Play intro' })).toBeVisible();
  for (const [name, skip, next] of [['Stargazer', 'Skip intro', 'Eyes on the star'], ['Eyes on the star', 'Skip clip', 'Cold Plates'], ['Cold Plates', 'Skip clip', 'The Other Astronomers']]) {
    await shown(name).getByRole('button', { name: skip }).click();
    await expect(shown(next)).toBeVisible();
    await expect(shown(next).getByRole('button', { name: 'Play clip' }), 'a later film begins without another click').toBeHidden();
  }
  await expect.poll(() => shown('The Other Astronomers').locator('[data-film-sound]').evaluate(sound => sound.currentTime), { timeout: 60000 }).toBeGreaterThan(.3);
  await shown('The Other Astronomers').getByRole('button', { name: 'Skip clip' }).click();
  await expect(page.locator('#story-film')).toBeHidden();
  await expect.poll(() => place(page)).toEqual({ screen: 'bridge' });
});

test('seeking within a second keeps the clock and scene card intact until their text changes', async ({ page }) => {
  await play(page);
  await button(page, 'Pause').click();
  await seek(page, 36.2);
  const display = film(page).locator('[data-film-clock]');
  const card = film(page).locator('[data-film-card]');
  await expect(display).toHaveText('0:36');
  await expect(card).toHaveText('After the whole count');
  const changes = await film(page).evaluateHandle(room => {
    let changed = 0;
    const observer = new MutationObserver(records => { changed += records.length; });
    for (const el of room.querySelectorAll('[data-film-clock], [data-film-card]')) {
      observer.observe(el, { childList:true, characterData:true, subtree:true });
    }
    return () => { observer.disconnect(); return changed; };
  });
  await seek(page, 36.9);
  await expect(slider(page)).toHaveValue('36.9');
  expect(await changes.evaluate(count => count())).toBe(0);
  await seek(page, 81.7);
  await expect(display).toHaveText('1:21');
  await expect(card).toHaveText('Recorded during the count');
  await seek(page, 36.2);
  await expect(display).toHaveText('0:36');
  await expect(card).toHaveText('After the whole count');
});
