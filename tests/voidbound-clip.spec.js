const { test, expect } = require('@playwright/test');
const { finishedDeadAirVoyage } = require('./helpers/stargazer-voyages');
const { a11yCheckpoint } = require('./a11y-helpers');
const { graphicsLaunchOptions } = require('../scripts/chromium-launch-options');
const { installAreaFlashScreen, flashesAllowed } = require('./helpers/area-flash');

// The clip after the first exercise, by its own address: a cover, and then a film in the
// player of the opening.
test.describe.configure({ timeout: 120000 });
// Only Chromium knows these options.
test.use({ launchOptions: [async ({ browserName, launchOptions }, use) => use(browserName === 'chromium' ? graphicsLaunchOptions() : launchOptions), { scope: 'worker' }] });

const CLIP = '/games/stargazer/?clip=dead-air';
const button = (page, name) => page.getByRole('button', { name, exact: true });
const film = page => page.locator('#prologue');
const shotNamed = (page, title) => page.getByRole('dialog', { name: title, exact: true });
const captions = page => page.locator('#story');
/** The line that can be read now. The others wait in its place. */
const caption = page => captions(page).locator(':scope > span:not([aria-hidden])');
const place = page => Object.fromEntries(new URL(page.url()).searchParams);
const shots = page => page.evaluate(async () => (await import('/js/voidbound/narrative.mjs')).interludes['dead-air']);
const nextExercise = page => page.getByRole('heading', { name: 'A New Instrument Before Dawn', exact: true });

let errors;
test.beforeEach(async ({ page }) => {
  errors = [];
  // WebKit reports the game's own files this way if they were still on their way when the page was
  // left. A file of the same server can have no other trouble of this kind.
  const report = text => { if (!/due to access control checks\.$/.test(text)) errors.push(text); };
  page.on('pageerror', error => report(error.message));
  page.on('console', message => { if (message.type() === 'error') report(message.text()); });
  await page.addInitScript(voyage => {
    if (!localStorage.getItem('stargazer-voyage')) localStorage.setItem('stargazer-voyage', voyage);
    // The change to full screen takes the dialog out of the page for a moment, and with it a
    // key that is down. That is not the point here.
    Element.prototype.requestFullscreen = () => Promise.reject(new Error('Not in this test'));
    window.recordings = {};
    const { play } = HTMLMediaElement.prototype;
    HTMLMediaElement.prototype.play = function () {
      window.recordings[this.src.split('/').pop().split('.')[0]] = this;
      this.muted = true;
      return play.call(this);
    };
    // Nobody beside the computer should hear the tests. Chromium has a switch for that, WebKit has none:
    // whatever the mixer sends to the loudspeakers passes a volume of 0.
    const { connect } = AudioNode.prototype;
    AudioNode.prototype.connect = function (to, ...how) {
      if (!(to instanceof AudioDestinationNode) || to.context instanceof OfflineAudioContext) return connect.call(this, to, ...how);
      const silence = new GainNode(this.context, { gain:0 });
      connect.call(silence, to);
      connect.call(this, silence, ...how);
      return to;
    };
  }, JSON.stringify(await finishedDeadAirVoyage()));
});

/** Seconds of a recording that have been played. */
const heard = (page, name) => page.evaluate(name => window.recordings[name]?.currentTime ?? 0, name);
const sounding = page => page.evaluate(() => Object.keys(window.recordings).filter(name => !window.recordings[name].paused).sort());

/** Opens the clip at the shot with this title, by the keys that a student uses. */
async function openShot(page, title, { start = 'Play scene' } = {}) {
  await page.goto(CLIP);
  await button(page, start).press('Enter');
  const titles = (await shots(page)).map(shot => shot.title);
  expect(titles).toContain(title);
  for (const earlier of titles.slice(0, titles.indexOf(title))) {
    await expect(shotNamed(page, earlier)).toBeVisible();
    await button(page, 'Next scene').press('Enter');
  }
  await expect(shotNamed(page, title)).toBeVisible();
}

test.describe('with sound and motion', () => {
  test.use({ viewport: { width: 1280, height: 720 } });
  test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: 'no-preference' }));
  test.afterEach(() => expect(errors, 'errors in the console').toEqual([]));

  test('a pause also stops the scene that is dissolving away', async ({ page }) => {
    await openShot(page, 'On its way');
    // Let it move, so that a scene that runs on would show it.
    await page.waitForTimeout(1500);
    await page.evaluate(async () => {
      const named = name => [...document.querySelectorAll('button')].find(button => button.checkVisibility() && button.textContent.trim() === name);
      const until = async ready => {
        for (const end = performance.now()+8000; !ready(); await new Promise(requestAnimationFrame)) if (performance.now() > end) throw new Error(`never: ${ready}`);
      };
      named('Next scene').click();
      await until(() => document.querySelector('.last-frame')?.getAnimations().some(fade => fade.playState === 'running' && fade.currentTime > 100));
      named('Pause').click();
    });
    // A paused film draws again only when something asks for it, such as a window of another size.
    const redrawn = async () => {
      for (const height of [700, 720]) {
        await page.setViewportSize({ width: 1280, height });
        await page.waitForTimeout(300);
      }
      // The planet and the probe, 38 by 36 points small: that shows what has moved, and not how finely the
      // scene is drawn. Beside them the far side of the star may still catch up with its plates.
      return page.locator('.last-frame').evaluate(canvas => {
        const small = Object.assign(document.createElement('canvas'), { width: 64, height: 36 }), ink = small.getContext('2d');
        ink.imageSmoothingQuality = 'high';
        ink.drawImage(canvas, 0, 0, 64, 36);
        return [...ink.getImageData(0, 0, 38, 36).data];
      });
    };
    const first = await redrawn();
    await page.waitForTimeout(1500);
    const later = await redrawn(), moved = Math.max(...first.map((value, i) => Math.abs(value-later[i])));
    expect(moved, 'the old scene keeps still').toBeLessThan(12);
  });

  test('the address opens the clip behind a cover, and nothing sounds before the student presses Play', async ({ page }) => {
    const firstVoice = page.waitForResponse('**/speech/still-turning.mp3*');
    await page.goto(CLIP);
    await expect(shotNamed(page, 'Eyes on the star')).toBeVisible();
    await expect(button(page, 'Read silently')).toBeVisible();
    expect(await sounding(page)).toEqual([]);
    // On a slow line the first voice must not wait behind the pictures.
    expect((await firstVoice).ok()).toBe(true);
    await a11yCheckpoint(page, 'clip, the cover', { feature: 'stargazer', include: '#prologue' });
    await button(page, 'Play scene').click();
    await expect(shotNamed(page, 'Still turning')).toBeVisible();
    await expect.poll(() => sounding(page), { timeout: 30000 }).toEqual(['clip-1', 'clip-1-foley', 'still-turning']);
  });

  test('pause, next, previous, replay and skip do what they say', async ({ page }) => {
    await openShot(page, 'Still turning');
    await expect(button(page, 'Previous scene')).toBeHidden();
    await expect.poll(() => heard(page, 'still-turning'), { timeout: 30000 }).toBeGreaterThan(.3);
    await button(page, 'Pause').press('Enter');
    await expect(button(page, 'Resume')).toBeVisible();
    await expect.poll(() => sounding(page)).toEqual([]);
    await button(page, 'Next scene').press('Enter');
    await expect(shotNamed(page, 'The cabins open')).toBeVisible();
    await button(page, 'Previous scene').press('Enter');
    await expect(shotNamed(page, 'Still turning')).toBeVisible();
    // A replay begins to play again, also from a pause.
    await button(page, 'Replay dialogue').press('Enter');
    await expect(button(page, 'Pause')).toBeVisible();
    await expect.poll(() => heard(page, 'still-turning'), { timeout: 30000 }).toBeGreaterThan(.3);
    await button(page, 'Skip scene').press('Enter');
    await expect(film(page)).toBeHidden();
    await expect(nextExercise(page)).toBeFocused();
    expect(place(page)).toEqual({ screen: 'bridge' });
  });

  test('a jump to another shot takes the music and the effects along', async ({ page }) => {
    await openShot(page, 'Three theories');
    await expect.poll(() => heard(page, 'theories'), { timeout: 30000 }).toBeGreaterThan(1);
    const apart = await page.evaluate(async () => {
      const { clipCues } = await import('/js/voidbound/clip-clock.mjs');
      const { theories, 'clip-1': music, 'clip-1-foley': effects } = window.recordings;
      const now = clipCues.theories.lines[0] + theories.currentTime;
      return [music, effects].map(recording => Math.abs(recording.currentTime-now));
    });
    for (const seconds of apart) expect(seconds).toBeLessThan(.4);
  });

  test('each caption stands while its line is spoken, under the name of the speaker', async ({ page }) => {
    await openShot(page, 'Still turning');
    // The voice at the moment when the words can first be read.
    const spokenAt = async words => (await page.waitForFunction(words => {
      const line = [...document.querySelectorAll('#story > span')].find(cue => cue.textContent.includes(words));
      return line && !line.hasAttribute('aria-hidden') && getComputedStyle(line).visibility === 'visible'
        && { time: window.recordings['still-turning']?.currentTime ?? 0 };
    }, words, { timeout: 40000, polling: 20 })).jsonValue();
    const { starts } = await page.evaluate(async () => (await import('/js/voidbound/opening-cues.mjs')).openingAudio['still-turning']);
    const first = await spokenAt('Rail A is off. Listen.');
    await expect(caption(page)).toHaveText(/^Mara Chawla · Chief engineer .*Rail A is off\. Listen\.$/);
    const second = await spokenAt('Mara Chawla · Chief engineer Still turning.');
    expect(Math.abs(first.time-starts[0])).toBeLessThan(.4);
    expect(Math.abs(second.time-starts[1])).toBeLessThan(.4);
    await expect(caption(page)).toHaveText('Mara Chawla · Chief engineer Still turning.');
  });

  test('the shots follow each other by themselves, and after the last word comes the next exercise', async ({ page }) => {
    await openShot(page, 'On its way');
    await expect(shotNamed(page, 'Before dawn')).toBeVisible({ timeout: 40000 });
    await expect(caption(page)).toContainText('I want both cameras working before dawn.', { timeout: 40000 });
    await expect(film(page)).toBeHidden({ timeout: 20000 });
    await expect(nextExercise(page)).toBeFocused();
    expect(place(page)).toEqual({ screen: 'bridge' });
  });

  test('a reload in the middle comes back to the clip, and one after it to the bridge', async ({ page }) => {
    await openShot(page, 'The scan is done');
    expect(place(page)).toEqual({ clip: 'dead-air' });
    await page.reload();
    await expect(shotNamed(page, 'Eyes on the star')).toBeVisible();
    await button(page, 'Skip scene').press('Enter');
    await expect(nextExercise(page)).toBeFocused();
    await page.reload();
    await expect(nextExercise(page)).toBeVisible();
    await expect(film(page)).toBeHidden();
  });

  test('on an upright phone the still of a shot does not shine through the soft edges of the moving picture', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(CLIP);
    test.skip(!await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')), 'Needs the camera.');
    await button(page, 'Play scene').press('Enter');
    for (const { title, scene } of (await shots(page)).slice(0, -1)) {
      await expect(shotNamed(page, title)).toBeVisible();
      await expect(film(page).locator('canvas.orbital-view:not(.last-frame)')).toBeVisible({ timeout: 40000 });
      // While two shots dissolve, the page hides every still.
      await expect(film(page).locator('.last-frame')).toHaveCount(0, { timeout: 20000 });
      expect(await film(page).locator('.opening').evaluate(stage => getComputedStyle(stage).backgroundImage), scene).not.toContain('.webp');
      await button(page, 'Next scene').press('Enter');
    }
  });

  test('a clip that the game does not have plays the opening, whatever its name', async ({ page }) => {
    for (const name of ['no-such-clip', 'constructor', '__proto__']) {
      await page.goto('/games/stargazer/?clip=' + name);
      await expect(button(page, 'Play intro'), name).toBeVisible();
    }
  });

  test('the keyboard alone leads through the clip: Tab reaches every control in reading order, Space and Escape pause', async ({ page, browserName }) => {
    await page.goto(CLIP);
    await expect(shotNamed(page, 'Eyes on the star')).toBeVisible();
    // Safari leaves buttons out of the Tab order unless its user asks for them, with Option.
    const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
    const round = async names => {
      for (const name of names) {
        await page.keyboard.press(tab);
        await expect(button(film(page), name)).toBeFocused();
      }
    };
    await expect(page.getByRole('heading', { name: 'Eyes on the star' })).toBeFocused();
    await round(['Play scene']);
    await page.keyboard.press('Enter');
    await expect(button(page, 'Pause')).toBeFocused();
    await page.keyboard.press('Space');
    await expect(button(page, 'Resume')).toBeFocused();
    await round(['Skip scene', 'Next scene', 'Replay dialogue']);
    await button(page, 'Resume').focus();
    await page.keyboard.press('Space');
    await expect(button(page, 'Pause')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(button(page, 'Resume')).toBeVisible();
    await expect(film(page)).toBeVisible();
    await button(film(page), 'Audio settings').press('Enter');
    await expect(page.getByRole('dialog', { name: 'Audio settings' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(button(film(page), 'Audio settings')).toBeFocused();
    await expect(shotNamed(page, 'Still turning')).toBeVisible();
  });
});

test('the music plays untouched over a cut that comes late', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await openShot(page, 'The cabins open');
  // The captain has spoken, and the piece has begun.
  await expect.poll(() => heard(page, 'cabins-open'), { timeout: 30000 }).toBeGreaterThan(4.5);
  await page.evaluate(() => {
    const music = window.recordings['clip-1'];
    window.touched = [];
    for (const event of ['ratechange', 'seeking']) music.addEventListener(event, () => window.touched.push(event));
    // A busy computer holds the page up right at the cut.
    new MutationObserver(() => { const until = performance.now()+250; while (performance.now() < until); })
      .observe(document.querySelector('#prologue'), { attributes: true, attributeFilter: ['data-scene'] });
  });
  await expect.poll(() => heard(page, 'all-clear'), { timeout: 20000 }).toBeGreaterThan(4);
  expect(await page.evaluate(() => [window.touched, window.recordings['clip-1'].playbackRate])).toEqual([[], 1]);
});

test.describe('with missing files', () => {
  test.use({ viewport: { width: 1280, height: 720 } });
  test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: 'no-preference' }));

  for (const [what, files] of [['music', /\/music\/clip-1\.mp3/], ['effects', /\/clip-1-foley\.mp3/], ['pictures', /\/voidbound\/[^?]*\.(webp|png|jpg)/]]) {
    test(`the clip plays on without its ${what}`, async ({ page }) => {
      await page.route(files, route => route.fulfill({ status: 404, body: '' }));
      await openShot(page, 'Still turning');
      // The first scene is heard to its end, and the next one begins by itself.
      await expect(shotNamed(page, 'The cabins open')).toBeVisible({ timeout: 60000 });
      expect(await page.evaluate(() => window.recordings['still-turning'].ended)).toBe(true);
      await expect.poll(() => heard(page, 'cabins-open'), { timeout: 40000 }).toBeGreaterThan(.3);
    });
  }

  test('a missing voice leaves its words on screen, and the way on', async ({ page }) => {
    await page.route('**/speech/cabins-open.mp3*', route => route.fulfill({ status: 404, body: '' }));
    await openShot(page, 'The cabins open');
    await expect(captions(page)).toContainText('Dialogue stopped.', { timeout: 40000 });
    await expect(captions(page)).toContainText('Unseal all cabins.');
    await button(page, 'Next scene').press('Enter');
    await expect(shotNamed(page, 'The scan is done')).toBeVisible();
    // The film had stopped by itself. Whoever goes on hears the next scene.
    await expect.poll(() => heard(page, 'all-clear'), { timeout: 20000 }).toBeGreaterThan(.3);
  });

  test('a page that stood still for long goes on with its film', async ({ page }) => {
    await openShot(page, 'Not one object');
    await expect.poll(() => heard(page, 'plates'), { timeout: 20000 }).toBeGreaterThan(.3);
    await page.evaluate(() => { const until = performance.now()+11500; while (performance.now() < until); });
    const before = await heard(page, 'plates');
    await expect.poll(() => heard(page, 'plates')).toBeGreaterThan(before+.5);
    await expect(captions(page)).not.toContainText('Dialogue stopped.');
    await expect(button(page, 'Pause')).toBeVisible();
  });
});

test.describe('without motion', () => {
  test.use({ viewport: { width: 1280, height: 720 } });
  test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: 'reduce' }));
  test.afterEach(() => expect(errors, 'errors in the console').toEqual([]));

  /** The picture on the stage. It stays the last one until the next has arrived. */
  const still = page => film(page).locator('.opening')
    .evaluate(stage => getComputedStyle(stage).backgroundImage.match(/[\w-]+\.webp/)?.[0]);

  test('every shot shows its own still picture, tells what is in it, and leads on', async ({ page }) => {
    await openShot(page, 'Still turning');
    const all = await shots(page), described = await page.evaluate(async () => (await import('/js/voidbound/descriptions.mjs')).descriptions);
    for (const [i, { id, title, scene }] of all.entries()) {
      await expect(shotNamed(page, title)).toBeVisible();
      // Whoever pauses has the time to look, and no shot ends by itself.
      if (!i) await button(page, 'Pause').press('Enter');
      await expect.poll(() => still(page), { timeout: 15000, message: id }).toBe(scene === 'bridge' ? 'bridge.webp' : `clip-${scene}.webp`);
      await button(page, 'Replay dialogue').press('Enter');
      await expect(film(page).locator('p.sr-only[aria-live=polite]')).toHaveText(described[id][0][1]);
      await button(page, 'Pause').press('Enter');
      await expect(captions(page)).toContainText(all[i].lines[0].words.split(/[.,]/)[0]);
      await a11yCheckpoint(page, 'clip, ' + title, { feature: 'stargazer', include: '#prologue' });
      if (i < all.length-1) await button(page, 'Next scene').press('Enter');
    }
    await button(page, 'Enter bridge').press('Enter');
    await expect(nextExercise(page)).toBeFocused();
  });

  test('after “Read silently” every line and every description of a shot can be read', async ({ page }) => {
    await openShot(page, 'Still turning', { start: 'Read silently' });
    const all = await shots(page), described = await page.evaluate(async () => (await import('/js/voidbound/descriptions.mjs')).descriptions);
    for (const [i, { id, lines }] of all.entries()) {
      for (const words of [...lines.map(line => line.words), ...described[id].map(([, note]) => note)]) {
        await expect(captions(page).getByText(words)).toBeVisible();
      }
      await a11yCheckpoint(page, 'clip in silence, ' + id, { feature: 'stargazer', include: '#prologue' });
      if (i < all.length-1) await button(page, 'Next scene').press('Enter');
    }
    expect(await sounding(page)).toEqual([]);
    await button(page, 'Enter bridge').press('Enter');
    await expect(nextExercise(page)).toBeFocused();
  });

  for (const { name, width, height, text = 1 } of [
    { name: 'an upright phone', width: 390, height: 844 }, { name: 'a phone on its side', width: 844, height: 390 },
    { name: 'the narrowest screen', width: 320, height: 568 }, { name: 'text at 200 %', width: 1280, height: 720, text: 2 },
  ]) {
    test(`words, faces and controls keep apart on ${name}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await openShot(page, 'Still turning');
      if (text > 1) await page.evaluate(times => {
        const { style } = document.documentElement;
        style.fontSize = parseFloat(getComputedStyle(document.documentElement).fontSize)*times + 'px';
      }, text);
      const all = await shots(page);
      for (const [i, { title, lines }] of all.entries()) {
        // A shot that opens in a pause shows its first words.
        if (!i) for (const name of ['Pause', 'Next scene', 'Previous scene']) await button(page, name).press('Enter');
        await expect(shotNamed(page, title)).toBeVisible();
        // A narrator is only heard. Whoever speaks after her is not there yet.
        await expect.poll(() => page.evaluate(layoutFaults), { message: title }).toEqual(lines[0].narration ? ['nobody is in the picture'] : []);
        if (i < all.length-1) await button(page, 'Next scene').press('Enter');
      }
    });
  }
});

// The star fills much of this shot while it counts, more than twice a second.
test('the window of the bridge shows no count of the opening', async ({ page }) => {
  await page.goto('/games/stargazer/');
  const written = await page.evaluate(async () => {
    const [{ createVista }, { sceneTime, timing }, { dawnWatch }, { interludes }] =
      await Promise.all(['vista', 'edit', 'film-angles', 'narrative'].map(name => import(`/js/voidbound/${name}.mjs`)));
    const shot = interludes['dead-air'].find(({ id }) => id === 'before-dawn'), stage = document.createElement('div');
    const paint = createVista(() => {}, 960), copy = new OffscreenCanvas(960, 540).getContext('2d', { willReadFrequently: true });
    // The counts of the opening are written by the clock of the voice. Without it there are none.
    const picture = async (time, voice) => {
      const star = { plates:0, light:0, watch:dawnWatch(shot, time) };
      while (!paint(stage, shot.scene, sceneTime(shot.id, time+timing(shot.id).lead/1000), star, undefined, undefined, undefined, voice)) {
        if (paint.needsFallback()) throw new Error('WebGL unavailable');
        await new Promise(resolve => setTimeout(resolve, 10));
      }
      copy.drawImage(stage.querySelector('canvas'), 0, 0, 960, 540);
      return copy.getImageData(0, 0, 960, 540).data;
    };
    const changes = [];
    for (const time of [2, 6, 10, 13, 15]) {
      const plain = await picture(time), told = await picture(time, time);
      changes.push(told.reduce((most, value, i) => Math.max(most, Math.abs(value-plain[i])), 0));
    }
    return changes;
  });
  for (const change of written) expect(change).toBeLessThan(3);
});

test('the counting star does not flash', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'One browser is enough to judge the pictures.');
  test.setTimeout(240000);
  await page.goto(CLIP);
  test.skip(!await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')), 'Needs the camera.');
  await page.evaluate(installAreaFlashScreen);
  const { flashes, dims } = await page.evaluate(async () => {
    const [{ createVista }, { sceneTime, timing }, { dimming, lightShare }, { interludes }] =
      await Promise.all(['vista', 'edit', 'count', 'narrative'].map(name => import(`/js/voidbound/${name}.mjs`)));
    const shot = interludes['dead-air'].find(({ id }) => id === 'plates'), lead = timing(shot.id).lead/1000;
    const paint = createVista(() => {}, 960), stage = document.createElement('div');
    let dims = 0, shut = false;
    // The group of dims is over after ten seconds.
    const { flashes } = await window.areaFlashes(0, 10.5, async time => {
      const plates = dimming(shot, time-lead);
      if (plates > .9 && !shut) dims++;
      shut = plates > .1 && (shut || plates > .9);
      while (!paint(stage, shot.scene, sceneTime(shot.id, time), { plates, light:plates*lightShare(shot, time-lead) }, undefined, undefined, undefined, time-lead)) {
        if (paint.needsFallback()) throw new Error('Could not draw the star');
        await new Promise(requestAnimationFrame);
      }
      return stage.querySelector('canvas');
    });
    return { flashes, dims };
  });
  expect(dims, 'the star counts during the test').toBeGreaterThan(20);
  expect(flashes).toBeLessThanOrEqual(flashesAllowed);
});

/** Runs in the page: what overlaps, is cut off or is too small to press while the film pauses. */
function layoutFaults() {
  const room = document.querySelector('#prologue'), view = room.getBoundingClientRect();
  const box = element => element.getBoundingClientRect();
  const meet = (a, b) => a.left < b.right-1 && a.right > b.left+1 && a.top < b.bottom-1 && a.bottom > b.top+1;
  // A portrait is transparent around the person, mirrored on the right, and cut off below.
  function covers(face, line) {
    const own = box(face);
    const [left, top] = [Math.max(own.left, line.left)-own.left, Math.max(own.top, line.top)-own.top];
    const [width, height] = [Math.min(own.right, line.right)-own.left-left, Math.min(own.bottom, line.bottom)-own.top-top];
    if (width < 1 || height < 1) return false;
    const pen = new OffscreenCanvas(own.width, own.height).getContext('2d', { willReadFrequently: true });
    if (face.style.transform) pen.setTransform(-1, 0, 0, 1, own.width, 0);
    pen.drawImage(face, 0, 0, own.width, own.width*face.naturalHeight/face.naturalWidth);
    const { data } = pen.getImageData(left, top, width, height);
    return data.some((value, i) => i % 4 === 3 && value > 60);
  }
  const faults = [], faces = [...room.querySelectorAll('img.flight')].filter(face => face.complete);
  if (!faces.length && room.dataset.scene !== 'alone') faults.push('nobody is in the picture');
  if (room.scrollWidth > room.clientWidth) faults.push('the page scrolls sideways');
  const buttons = [...room.querySelectorAll('button')].filter(one => one.checkVisibility());
  // A stage taller than the screen scrolls, so only its sides cut anything off.
  const scrolls = room.scrollHeight > room.clientHeight+1;
  // Of the letters alone: the name of the speaker has a box as wide as the caption.
  const words = [...room.querySelectorAll('#story > span:not([aria-hidden])')].flatMap(cue => {
    const texts = document.createTreeWalker(cue, NodeFilter.SHOW_TEXT), lines = [];
    while (texts.nextNode()) {
      const range = document.createRange();
      range.selectNodeContents(texts.currentNode);
      lines.push(...range.getClientRects());
    }
    return lines.filter(line => line.width > 1);
  });
  if (!words.length) faults.push('there are no words to read');
  for (const one of buttons) {
    const own = box(one), name = one.textContent.trim();
    if (own.width < 24 || own.height < 24) faults.push(name + ' is too small');
    if (own.left < view.left-1 || own.right > view.right+1) faults.push(name + ' is cut off');
    if (!scrolls && (own.top < view.top-1 || own.bottom > view.bottom+1)) faults.push(name + ' is off the screen');
    if (one.scrollWidth > one.clientWidth+1 || one.scrollHeight > one.clientHeight+1) faults.push(name + ' does not fit its button');
    if (buttons.some(other => other !== one && meet(own, box(other)))) faults.push(name + ' overlaps another button');
    if (words.some(line => meet(own, line))) faults.push(name + ' covers the words');
  }
  for (const line of words) {
    if (line.left < view.left-1 || line.right > view.right+1) faults.push('the words are cut off');
    if (faces.some(face => covers(face, line))) faults.push('a face stands over the words');
  }
  return faults;
}

// A link to the clip can reach somebody who has not finished the exercise before it.
test('the clip leads to the second mission and leaves a voyage that has not come so far where it is', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { emptyVoyage } = await import('../js/voidbound/voyage-save.mjs');
  await page.addInitScript(voyage => localStorage.setItem('stargazer-voyage', voyage), JSON.stringify(emptyVoyage()));
  await page.goto(CLIP);
  await button(page, 'Read silently').press('Enter');
  for (const { title } of await shots(page)) {
    await expect(shotNamed(page, title)).toBeVisible();
    await page.keyboard.press('Tab');
    await page.locator('#prologue #advance').press('Enter');
  }
  await expect(nextExercise(page)).toBeFocused();
  await expect(page.getByText('Mission 02 / 05')).toBeVisible();
  await expect(page.getByRole('button', { name: /Continue/ })).toBeVisible();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('stargazer-voyage')));
  expect(saved.current).toBe('dead-air');
  expect(saved.finished).toEqual([]);
  expect(errors).toEqual([]);
});

// Whatever draws there between two frames makes the browser show a black picture for a moment.
test('while the cover prepares the film, only frames of the film draw its picture', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'The film has no graphics card there');
  await page.addInitScript(() => {
    const { prototype } = WebGL2RenderingContext, target = new WeakMap();
    const { requestAnimationFrame: ask } = window, { bindFramebuffer } = prototype;
    let frame = false;
    window.picture = { drawn: 0, between: 0 };
    window.requestAnimationFrame = draw => ask(now => {
      frame = true;
      try { draw(now); } finally { frame = false; }
    });
    prototype.bindFramebuffer = function (kind, buffer) {
      if (kind !== this.READ_FRAMEBUFFER) target.set(this, buffer);
      return bindFramebuffer.call(this, kind, buffer);
    };
    for (const name of ['clear', 'drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) {
      const draw = prototype[name];
      prototype[name] = function (...how) {
        if (!target.get(this) && this.canvas.matches?.('.orbital-view')) window.picture[frame ? 'drawn' : 'between']++;
        return draw.apply(this, how);
      };
    }
  });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto(CLIP);
  await expect.poll(() => page.evaluate(() => window.picture.drawn), { timeout: 60000 }).toBeGreaterThan(1500);
  expect(await page.evaluate(() => window.picture.between)).toBe(0);
});

for (const { name, address, cover, search } of [
  { name: 'the opening', address: '/games/stargazer/', cover: 'Stargazer', search: {} },
  { name: 'the clip', address: CLIP, cover: 'Eyes on the star', search: { clip: 'dead-air' } },
]) test(`Back returns from the bridge to ${name}, and Forward to the bridge`, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(address);
  await expect(shotNamed(page, cover)).toBeVisible();
  await film(page).locator('#skip-intro').press('Enter');
  await expect(nextExercise(page)).toBeFocused();
  expect(place(page)).toEqual({ screen: 'bridge' });
  await page.goBack();
  await expect(shotNamed(page, cover)).toBeVisible();
  expect(place(page)).toEqual(search);
  await page.goForward();
  await expect(film(page)).toBeHidden();
  await expect(nextExercise(page)).toBeVisible();
  expect(place(page)).toEqual({ screen: 'bridge' });
});
