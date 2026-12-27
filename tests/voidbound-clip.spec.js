const { test, expect } = require('@playwright/test');
const { serveStargazerAudio } = require('./helpers/stargazer-audio');
const { finishedDeadAirVoyage } = require('./helpers/stargazer-voyages');
const { auditInteractiveState } = require('./a11y-helpers');
const { graphicsLaunchOptions } = require('../scripts/chromium-launch-options');
const { installAreaFlashScreen, flashesAllowed } = require('./helpers/area-flash');

// The clip after the first exercise, by its own address. It plays in the player of the story films, which has its tests in
// stargazer-story-film.spec.js. Here are those of what the clip brings along: its pictures, its words, its times and where it leads.
test.beforeEach(serveStargazerAudio);
test.describe.configure({ timeout: 120000 });
// Only Chromium knows these options.
test.use({ launchOptions: [async ({ browserName, launchOptions }, use) => use(browserName === 'chromium' ? graphicsLaunchOptions() : launchOptions), { scope: 'worker' }], viewport: { width: 1280, height: 720 } });

const CLIP = '/games/stargazer/?clip=dead-air';
const button = (page, name) => page.getByRole('button', { name, exact: true });
const film = page => page.getByRole('dialog', { name: 'Eyes on the star', exact: true });
const caption = page => film(page).locator('[data-film-caption]');
const place = page => Object.fromEntries(new URL(page.url()).searchParams);
const nextExercise = page => page.getByRole('heading', { name: 'A New Instrument Before Dawn', exact: true });
/** The record that the player plays: its scenes, its lines and its length. */
const record = page => page.evaluate(async () => {
  const { length, scenes, lines } = (await import('/js/voidbound/dead-air-film.mjs')).deadAir;
  return { length, scenes, lines:lines.map(({ at, until, speaker, words }) => ({ at, until, words, by:speaker && (speaker.role === 'Captain' ? 'Captain' : speaker.name.split(' ')[0]) })) };
});
const recording = (page, name) => film(page).locator(`[data-film-${name}]`).evaluate(({ currentTime, paused, playbackRate }) => ({ at:currentTime, paused, rate:playbackRate }));
const seek = (page, seconds) => film(page).getByRole('slider', { name: 'Time in the clip' }).evaluate((control, to) => {
  control.value = to;
  control.dispatchEvent(new Event('input', { bubbles: true }));
}, seconds);
const playsFrom = (page, seconds) => expect.poll(async () => (await recording(page, 'sound')).at, { timeout: 40000 }).toBeGreaterThan(seconds);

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
test.afterEach(() => expect(errors, 'errors in the console').toEqual([]));

async function openClip(page) {
  await page.goto(CLIP);
  await expect(button(page, 'Play clip')).toBeFocused({ timeout: 30000 });
}
async function play(page, from) {
  await openClip(page);
  await button(page, 'Play clip').press('Enter');
  await playsFrom(page, .2);
  if (from === undefined) return;
  await seek(page, from);
  await playsFrom(page, from+.2);
}

test('behind the cover the star shines, nothing dims it, and nobody stands before it', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'The film has no graphics card there.');
  await openClip(page);
  expect((await recording(page, 'sound')).paused).toBe(true);
  const camera = film(page).locator('.orbital-view');
  await expect(camera).toBeVisible({ timeout: 20000 });
  // The brightness of the star's disc, for longer than two dims of the film last. The canvas is empty between two pictures, a film of it is not.
  const seen = await camera.evaluate(async canvas => {
    const pen = new OffscreenCanvas(32, 18).getContext('2d', { willReadFrequently: true }), tones = [], begins = performance.now();
    const film = Object.assign(document.createElement('video'), { muted:true, srcObject:canvas.captureStream() });
    await film.play();
    while (performance.now()-begins < 9000) {
      await new Promise(resolve => film.requestVideoFrameCallback(resolve));
      const { videoWidth:wide, videoHeight:tall } = film;
      pen.drawImage(film, .44*wide, .36*tall, .12*wide, .16*tall, 0, 0, 32, 18);
      const tone = pen.getImageData(0, 0, 32, 18).data.reduce((sum, value, i) => sum+(i % 4 < 3 ? value : 0), 0)/(32*18*3);
      if (tone > 1) tones.push(tone);
    }
    return { pictures:tones.length, share:Math.min(...tones)/Math.max(...tones) };
  });
  expect(seen.pictures).toBeGreaterThan(40);
  expect(seen.share, 'the star never dims, and no other picture comes').toBeGreaterThan(.8);
  await expect(film(page).locator('.clip-people')).toHaveCSS('opacity', '0');
});

test('every line stands under the name of its speaker while it is spoken, and sounds are named where nobody speaks', async ({ page }) => {
  await play(page);
  await page.keyboard.press('Space');
  const { lines, length } = await record(page);
  // Nobody misses a word, and no line hides another one.
  for (const [i, { at, until }] of lines.entries()) {
    expect(until).toBeGreaterThan(at+.25);
    expect(until).toBeLessThanOrEqual(Math.min(length, lines[i+1]?.at ?? length)+.001);
  }
  for (const { at, until, by, words } of lines) {
    await seek(page, (at+until)/2);
    await expect(caption(page)).toHaveText((by ? by+': ' : '')+words);
  }
});

test('the voices speak their lines when the captions show them', async ({ page }) => {
  await openClip(page);
  // How loud the recording of all voices is while a line is spoken, and in the longest pause between two.
  const { lines } = await record(page), spoken = lines.filter(({ by }) => by);
  const pauses = spoken.slice(1).map(({ at }, i) => [spoken[i].until, at]), silence = pauses.sort((a, b) => b[1]-b[0]-a[1]+a[0])[0];
  const loudness = await page.evaluate(async parts => {
    const { storyFilms } = await import('/js/voidbound/story-films.mjs');
    const context = new OfflineAudioContext(1, 1, 24000), voices = await context.decodeAudioData(await (await fetch(storyFilms['dead-air'].sound)).arrayBuffer()), sound = voices.getChannelData(0);
    return parts.map(([from, until]) => {
      const part = sound.subarray(Math.round(from*24000), Math.round(until*24000));
      return Math.sqrt(part.reduce((sum, value) => sum+value*value, 0)/part.length);
    });
  }, [[silence[0]+.2, silence[1]-.2], ...spoken.map(({ at, until }) => [at, until])]);
  for (const [i, line] of spoken.entries()) expect(loudness[i+1], line.words).toBeGreaterThan(10*loudness[0]);
});

test('music and effects keep to the voices through cuts and jumps, and nothing ever plays faster or slower', async ({ page }) => {
  await play(page, 20);
  const together = async () => {
    const [voices, ...others] = await Promise.all(['sound', 'music', 'effects'].map(name => recording(page, name)));
    for (const other of others) {
      expect(other.paused).toBe(false);
      expect(other.rate).toBe(1);
      expect(Math.abs(other.at-voices.at)).toBeLessThan(.25);
    }
  };
  await playsFrom(page, 27.5);
  await together();
  await seek(page, 95);
  await playsFrom(page, 96.5);
  await together();
});

test('a moment in a dissolve stands still when the film is stopped', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'The film has no graphics card there.');
  await play(page);
  const { scenes } = await record(page), at = scenes.find(({ title }) => title === 'Before dawn').at+.3;
  await page.keyboard.press('Space');
  await seek(page, at);
  await expect(film(page).locator('.clip-before')).not.toHaveCSS('opacity', '0');
  await expect(film(page).getByRole('status')).toHaveText('');
  await page.waitForTimeout(3000); // The controls stay, and what is prepared behind the picture must not show.
  const picture = () => film(page).locator('.film-picture').screenshot();
  const before = await picture();
  await page.waitForTimeout(1200);
  expect((await picture()).equals(before)).toBe(true);
});

test('the last word leads to the bridge, where the next exercise waits', async ({ page }) => {
  await play(page, 166);
  await expect(caption(page)).toContainText('I want both cameras working before dawn.', { timeout: 40000 });
  await expect(film(page)).toBeHidden({ timeout: 20000 });
  // The bridge comes up calmly: one sees the probe arrive before anything asks for the student.
  await expect(nextExercise(page)).toBeFocused();
  await expect(page.locator('body')).toHaveAttribute('data-opening', /./);
  expect(place(page)).toEqual({ screen: 'bridge' });
});

test('a reload in the middle comes back to the clip, and one after it to the bridge', async ({ page }) => {
  await play(page, 20);
  expect(place(page)).toEqual({ clip: 'dead-air' });
  await page.reload();
  await expect(button(page, 'Play clip')).toBeFocused({ timeout: 30000 });
  await button(page, 'Skip clip').press('Enter');
  await expect(nextExercise(page)).toBeFocused();
  await page.reload();
  await expect(nextExercise(page)).toBeVisible();
  await expect(film(page)).toBeHidden();
});

test('a clip that the game does not have plays the opening, whatever its name', async ({ page }) => {
  for (const name of ['no-such-clip', 'constructor', '__proto__']) {
    await page.goto('/games/stargazer/?clip=' + name);
    await expect(button(page, 'Play intro'), name).toBeVisible();
  }
});

for (const [what, files] of [['music', /\/music\/clip-1\.mp3/], ['effects', /\/clip-1-foley\.mp3/], ['pictures', /\/voidbound\/[^?]*\.(webp|png|jpg)/]]) {
  test(`the clip plays on without its ${what}`, async ({ page }) => {
    await page.route(files, route => route.fulfill({ status: 404, body: '' }));
    await openClip(page);
    await button(page, 'Play clip').press('Enter');
    // Through the first cut.
    await playsFrom(page, 9);
    await expect(caption(page)).toContainText('Unseal all cabins.', { timeout: 20000 });
    errors.length = 0;
  });
}

test('without motion each scene shows one picture, and the text tells everything', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await play(page, 30);
  const picture = () => film(page).locator('.film-picture').screenshot(), before = await picture();
  await page.waitForTimeout(1500);
  expect((await picture()).equals(before)).toBe(true);
  await button(page, 'Read the scene').press('Enter');
  const text = page.getByRole('region', { name: 'The scene in words' }), { scenes, lines } = await record(page);
  for (const { title, picture } of scenes) {
    await expect(text.getByRole('heading', { name: new RegExp(title) })).toHaveCount(1);
    await expect(text).toContainText(picture);
  }
  for (const { words } of lines) await expect(text).toContainText(words);
  await auditInteractiveState(page, { label: 'clip 1, its text' });
});

test('with less flicker the star dims in shallow, slow waves', async ({ page }) => {
  await openClip(page);
  // The fastest change of the star's light in the scene where its plates shut all the way.
  const steepest = () => page.evaluate(async () => {
    const [{ dimming }, { interludes }] = await Promise.all([import('/js/voidbound/count.mjs'), import('/js/voidbound/narrative.mjs')]);
    const shot = interludes['dead-air'].find(({ id }) => id === 'plates'), at = Array.from({ length:900 }, (_, i) => dimming(shot, i/60));
    return { deepest:Math.max(...at), change:Math.max(...at.slice(1).map((v, i) => Math.abs(v-at[i])*60)) };
  });
  const hard = await steepest();
  await button(page, 'Reduce flicker').press('Enter');
  await expect(button(page, 'Reduce flicker')).toHaveAttribute('aria-pressed', 'true');
  const gentle = await steepest();
  expect(hard.deepest).toBeGreaterThan(.95);
  expect(gentle.deepest).toBeGreaterThan(.1);
  expect(gentle.deepest).toBeLessThan(.4);
  expect(gentle.change).toBeLessThan(hard.change/8);
});

test('the clip leads to the second mission and leaves a voyage that has not come so far where it is', async ({ page }) => {
  const { emptyVoyage } = await import('../js/voidbound/voyage-save.mjs');
  await page.addInitScript(voyage => localStorage.setItem('stargazer-voyage', voyage), JSON.stringify(emptyVoyage()));
  await openClip(page);
  await button(page, 'Skip clip').press('Enter');
  await expect(nextExercise(page)).toBeFocused();
  await expect(page.getByText('Mission 02 / 05')).toBeVisible();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('stargazer-voyage')));
  expect(saved.current).toBe('dead-air');
  expect(saved.finished).toEqual([]);
});

for (const { name, address, open, skip, search } of [
  { name: 'the opening', address: '/games/stargazer/', open: 'Play intro', skip: 'Skip intro', search: {} },
  { name: 'the clip', address: CLIP, open: 'Play clip', skip: 'Skip clip', search: { clip: 'dead-air' } },
]) test(`Back returns from the bridge to ${name}, and Forward to the bridge`, async ({ page }) => {
  await page.goto(address);
  await expect(button(page, open)).toBeVisible({ timeout: 30000 });
  await button(page, skip).press('Enter');
  await expect(nextExercise(page)).toBeFocused();
  expect(place(page)).toEqual({ screen: 'bridge' });
  await page.goBack();
  await expect(button(page, open)).toBeVisible({ timeout: 30000 });
  expect(place(page)).toEqual(search);
  await page.goForward();
  await expect(button(page, open)).toBeHidden();
  await expect(nextExercise(page)).toBeVisible();
  expect(place(page)).toEqual({ screen: 'bridge' });
});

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
    const [{ createVista }, { sceneTime, timing }, { dimming, lightLost }, { interludes }] =
      await Promise.all(['vista', 'edit', 'count', 'narrative'].map(name => import(`/js/voidbound/${name}.mjs`)));
    const shot = interludes['dead-air'].find(({ id }) => id === 'plates'), lead = timing(shot.id).lead/1000;
    const paint = createVista(() => {}, 960), stage = document.createElement('div');
    let dims = 0, shut = false;
    // The star from afar, and through the telescope, where it fills the picture.
    const { flashes } = await window.areaFlashes(0, 19, async time => {
      const plates = dimming(shot, time-lead);
      if (plates > .1 && !shut) dims++;
      shut = plates > .03 && (shut || plates > .1);
      while (!paint(stage, shot.scene, sceneTime(shot.id, time), { plates, light:lightLost(shot, plates) }, undefined, undefined, undefined, time-lead)) {
        if (paint.needsFallback()) throw new Error('Could not draw the star');
        await new Promise(requestAnimationFrame);
      }
      return stage.querySelector('canvas');
    });
    return { flashes, dims };
  });
  expect(dims, 'the star counts during the test').toBeGreaterThan(4);
  expect(flashes).toBeLessThanOrEqual(flashesAllowed);
});

test('in a dim everything that the star lights darkens as far as the star, and no less in one scene than in another', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'One browser is enough to judge the pictures.');
  test.setTimeout(120000);
  await page.goto(CLIP);
  test.skip(!await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')), 'Needs the camera.');
  const left = await page.evaluate(async () => {
    const [{ createVista }, { sceneTime, timing }, { clipDims }, { interludes }, { lightLost }] =
      await Promise.all(['vista', 'edit', 'count', 'narrative', 'count'].map(name => import(`/js/voidbound/${name}.mjs`)));
    const paint = createVista(() => {}, 1600), stage = document.createElement('div'), copy = new OffscreenCanvas(480, 270).getContext('2d', { willReadFrequently:true });
    // Left, top, width and height of the places, as shares of the picture.
    const places = {
      'cabins-open':[9.34, { star:[.80,.36,.12,.16], ship:[.36,.33,.12,.08], clouds:[.80,.75,.18,.20] }],
      'far-from-home':[3.27, { dish:[.40,.12,.15,.15] }],
      theories:[7.54, { star:[.50,.28,.09,.14], ship:[.38,.60,.20,.20], clouds:[.65,.55,.20,.12] }],
    };
    const result = {};
    for (const [id, [time, regions]] of Object.entries(places)) {
      const shot = interludes['dead-air'].find(one => one.id === id), tones = [];
      for (const plates of [0, clipDims.depth]) {
        while (!paint(stage, shot.scene, sceneTime(id, time+timing(id).lead/1000), { plates, light:lightLost(shot, plates) }, undefined, undefined, undefined, time)) {
          if (paint.needsFallback()) throw new Error('Could not draw the scene');
          await new Promise(requestAnimationFrame);
        }
        copy.drawImage(stage.querySelector('canvas'), 0, 0, 480, 270);
        tones.push(Object.values(regions).map(([x, y, w, h]) => {
          const { data } = copy.getImageData(x*480, y*270, w*480, h*270);
          return data.reduce((sum, value, i) => sum+(i % 4 < 3 ? value : 0), 0);
        }));
      }
      Object.keys(regions).forEach((name, i) => { result[`${name}, ${id}`] = tones[1][i]/tones[0][i]; });
    }
    return result;
  });
  for (const [place, share] of Object.entries(left)) {
    expect.soft(share, `${place}: one sees the dim`).toBeLessThan(.70);
    expect.soft(share, `${place}: it does not go black`).toBeGreaterThan(.38);
  }
});
