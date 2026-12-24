const { readFile } = require('node:fs/promises');
const { test, expect } = require('@playwright/test');
const { a11yCheckpoint } = require('./a11y-helpers');
const { luminance, paletteOf } = require('./print-helpers');
const { readProject } = require('./helpers/architecture-studio-files');
const { exerciseRoom, seedVoyage } = require('./helpers/stargazer');
const { finishedVoyage } = require('./helpers/stargazer-voyages');

const button = (page, name) => page.getByRole('button', { name, exact: true });
const checkpoint = (page, label) => a11yCheckpoint(page, label, { feature: 'voidbound' });
const note = 'Test each supply while the other is disconnected.';

const crewFrame = page => page.frameLocator('iframe[title="Crew interviews"]');

async function prepareRenderingTest(page) {
  const supported = await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'));
  test.slow(supported, 'Headless Chromium may render the 3D scenes in software.');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  return supported;
}

async function bridge(page) {
  await page.goto('/games/stargazer/');
  await button(page, 'Skip intro').click();
}

// Dead Air is played as places, where the crew answer in the place's own talks (place-talk.mjs). The crew interview
// frame serves exercises 2 to 5, so these checks of it start at exercise 2, A New Instrument Before Dawn, with Dead Air
// finished and its check-ins answered, and open its crew interviews from the Listen step of the exercise room.
const nextRoom = page => page.locator('#exercise-room');
const BACK_TO_ROOM = /Back to A New Instrument Before Dawn/;

async function answeredExercise2Voyage() {
  const { answerCheckIn, dueCheckIns } = await import('../js/voidbound/check-ins.mjs');
  let voyage = await finishedVoyage('dead-air');
  for (const { lesson, check } of dueCheckIns(voyage, voyage.current)) {
    voyage = answerCheckIn(voyage, lesson, voyage.current, check.choices.findIndex(choice => choice.correct));
  }
  return voyage;
}

async function bridgeAtExercise2(page) {
  await seedVoyage(page, await answeredExercise2Voyage());
  await bridge(page);
}

async function openCrewInterviews(page) {
  await button(page, 'Continue').click();
  await button(nextRoom(page), 'Crew interviews').click();
}

// After the last exercise the bridge debriefs, and the ship's library opens for itself instead of the handbook.
async function bridgeAfterVoyage(page, designs) {
  await seedVoyage(page, await finishedVoyage('builders-machine', designs));
  await bridge(page);
  await expect(page.locator('#mission-number')).toHaveText('Voyage complete');
}

const sceneTitles = ['A star that counts', 'So we built a ship', 'One last sunrise', 'Private channel', 'Twelve seconds',
  'Out of the jump', 'The fans stop', 'A call from engineering', 'Meet Kite', 'Keep the crew breathing'];

test('the opening uses the supplied score and introduces the first assignment', async ({ page }) => {
  await page.goto('/games/stargazer/');
  const cover = page.getByRole('dialog', { name: 'Stargazer' });
  await expect(cover).toBeVisible();
  await expect(cover).toContainText('A star twelve light-years away is counting in prime numbers');
  await expect(cover).toContainText('the Stargazer, the ship built to find out who is counting');
  const intro = page.waitForResponse(response => response.ok() && response.url().endsWith('/first-contact.mp3'));
  const theme = page.waitForResponse(response => response.ok() && response.url().endsWith('/hollow-signal.mp3'));
  const speech = page.waitForResponse(response => response.ok() && response.url().includes('/speech/lost.mp3'));
  await button(page, 'Play intro').click();
  await Promise.all([intro, speech]);
  await expect(page.getByRole('heading', { name: sceneTitles[0] })).toBeVisible();
  // The narrator's first caption arrives with her voice, after the score opens the film.
  await expect(page.getByText('Dr. Sophia Ko · Astrophysicist', { exact: true }).filter({ visible: true })).toHaveCount(1);
  // The controls fade while the film plays. Moving the pointer brings them back.
  await page.mouse.move(40, 40);
  await page.mouse.move(60, 60);
  await button(page, 'Pause').click();
  for (const heading of sceneTitles.slice(1)) {
    await button(page, 'Next scene').click();
    await expect(page.getByRole('heading', { name: heading })).toBeVisible();
  }
  await expect(page.getByText(/You’re our software architect/)).toBeVisible();
  await theme;
  await button(page, 'Enter bridge').click();
  await expect(button(page, 'Background music')).toHaveAttribute('aria-pressed', 'true');
  await button(page, 'Background music').click();
  await expect(button(page, 'Background music')).toHaveAttribute('aria-pressed', 'false');
  await button(page, 'Ship log').click();
  const log = page.getByRole('dialog', { name: 'Ship log' });
  for (const name of ['astrophysicist Sophia Ko', 'Minho Ko', 'Stargazer']) await expect(log).toContainText(name);
  await button(log, 'Back to bridge').click();
  await button(page, 'Game menu').click();
  await button(page, 'Replay intro').click();
  await button(page, 'Read silently').click();
  // Reading silently shows every line of each scene, in the order it is spoken.
  const { prologue } = await page.evaluate(() => import('/js/voidbound/narrative.mjs'));
  for (const [i, shot] of prologue.entries()) {
    const scene = page.getByRole('dialog', { name: sceneTitles[i] });
    await expect(scene).toBeVisible();
    const text = await scene.locator('#story').innerText();
    const positions = shot.lines.map(line => text.indexOf(line.words));
    expect(positions, shot.title).not.toContain(-1);
    expect(positions, shot.title).toEqual([...positions].sort((x, y) => x - y));
    if (i === 0) {
      await expect(scene).toContainText('Dr. Sophia Ko · Astrophysicist');
      await expect(scene).toContainText('[Star dims twice]');
    }
    if (i === 3) {
      await expect(scene).toContainText('Radio crackles');
      await checkpoint(page, 'Private channel transcript');
    }
    if (i < prologue.length - 1) await button(page, 'Next scene').click();
  }
  await button(page, 'Skip intro').click();
  await expect(button(page, 'Continue')).toBeVisible();
  await expect(button(page, 'Automatic crew voices')).toHaveAttribute('aria-pressed', 'false');
});

test('the game is called Stargazer and no old name appears anywhere a player can read', async ({ page }) => {
  await page.goto('/games/stargazer/');
  await expect(page).toHaveTitle('Stargazer | A software architecture adventure');
  await expect(page.getByRole('dialog', { name: 'Stargazer' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: 'Stargazer' })).toBeAttached();
  const visible = async () => page.evaluate(() => document.body.innerText + ' ' + document.title +
    ' ' + (document.querySelector('meta[name=description]')?.content ?? ''));
  // The old titles and ship name; the story itself still asks who is counting.
  const check = async () => {
    const text = await visible();
    expect(text).not.toMatch(/voidbound/i);
    expect(text).not.toMatch(/Who Is Counting|First Light/);
  };
  await check();
  await button(page, 'Skip intro').click();
  await expect(button(page, 'Continue')).toBeVisible();
  await check();
  await page.goto('/games/stargazer/interview/');
  await check();
});

test('a still introduction needs no editor, motion tracks or planet textures', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const heavy = [];
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (/\/js\/architecture-studio\/|\/assets\/voidbound\/(?:metahuman\/|.*-depth\.bin|earth-.*\.webp|opening-performances\.json)/.test(path)) heavy.push(path);
  });
  await bridge(page);
  await expect(button(page, 'Continue')).toBeVisible();
  await expect(page.locator('#next-step')).toHaveText('Next: read how the air system works, with Kite');
  expect(heavy).toEqual([]);
});

for (const mode of ['reduced motion', 'software rendering']) {
  test(`the opening shows Sophia and the named crew with ${mode}`, async ({ page }) => {
    const still = mode === 'reduced motion';
    await page.emulateMedia({ reducedMotion: still ? 'reduce' : 'no-preference' });
    if (still) await page.setViewportSize({ width: 360, height: 720 });
    else await page.addInitScript(() => {
      const getContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...options) {
        return type.startsWith('webgl') ? null : getContext.call(this, type, ...options);
      };
    });

    await page.goto('/games/stargazer/');
    await button(page, 'Play intro').click();
    // Decorative pictures have no accessible name. Check that the visible
    // shot actually decoded its portrait, including each silent listener.
    const picture = page.getByRole('dialog').locator('img[data-speaker]');
    async function onCamera(person) {
      await expect(picture).toHaveAttribute('data-speaker', person, { timeout: 12000 });
      await expect(picture).toBeInViewport();
      await expect.poll(() => picture.evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
      // Dock the shoulders against the bottom edge or, on a phone, the
      // caption strip. Neither the words nor transport can cover the face.
      await expect.poll(() => picture.evaluate(image => {
        const box = image.getBoundingClientRect();
        const stage = image.closest('.opening');
        const copy = stage.querySelector('.opening-copy > div').getBoundingClientRect();
        // The picture is clear beside the shoulders, a fifth of it on either side.
        const clear = box.width / 5;
        const beside = box.right - clear <= copy.left || box.left + clear >= copy.right;
        const edge = beside ? stage.getBoundingClientRect().bottom : copy.top;
        return Math.abs(edge - box.bottom);
      })).toBeLessThan(2);
    }
    await onCamera('hana');
    await button(page, 'Next scene').click();
    await button(page, 'Next scene').click();
    const film = page.getByRole('dialog');
    for (const [person, title] of [
      ['captain', 'Minho Ko Captain'],
      ['pilot', 'Malik Wright Pilot'],
      ['engineer', 'Mara Chawla Chief engineer'],
    ]) {
      await onCamera(person);
      await expect(film.getByText(title, { exact: true })).toBeInViewport();
      await expect(film.getByText('Dr. Sophia Ko · Astrophysicist', { exact: true }).filter({ visible: true })).toBeVisible();
    }
    await onCamera('hana');
    await expect(film.getByText('Mara Chawla Chief engineer', { exact: true })).toBeHidden();
    // The transport auto-hides while watching the roll call.
    await button(page, 'Next scene').press('Enter');
    await onCamera('pilot');
    await button(page, 'Skip intro').click();
    await expect(page.locator('img[data-speaker]')).toHaveCount(0);
  });
}

test('a missing recording offers the transcript and silent progression even without a canvas', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
  await page.route('**/speech/shipyard.mp3*', route => route.fulfill({ status: 404, body: '' }));
  await page.goto('/games/stargazer/');
  await button(page, 'Play intro').click();
  await button(page, 'Next scene').click();
  await expect(button(page, 'Retry dialogue')).toBeVisible({ timeout: 15000 });
  await expect(page.getByText(/produces the primes in order/)).toBeVisible();
  await expect(page.getByText(/named her the Stargazer/)).toBeVisible();
  await button(page, 'Continue silently').click();
  await button(page, 'Next scene').click();
  await expect(page.getByText(/Your software controls the ship/)).toBeVisible();
  await button(page, 'Skip intro').click();
  await expect(button(page, 'Continue')).toBeVisible();
});

test('an unavailable interview leaves the player an exit and can reconnect', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await bridgeAtExercise2(page);
  const frame = '**/games/stargazer/interview/';
  await page.route(frame, route => route.fulfill({ status: 503, body: 'Unavailable' }));
  await openCrewInterviews(page);
  const crew = button(nextRoom(page), 'Crew interviews');
  await expect(button(page, 'Retry interview')).toBeVisible();
  await checkpoint(page, 'Crew connection failed');
  await button(page.locator('#interview-room'), 'Back to bridge').click();
  await expect(crew).toBeFocused();
  await crew.click();
  await expect(button(page, 'Retry interview')).toBeVisible();
  await page.unroute(frame);
  await button(page, 'Retry interview').click();
  await expect(button(crewFrame(page), /What do you want to find out/)).toBeVisible();
});

test('a delayed scene holds the previous picture until the new one is ready', async ({ page }) => {
  const gpu = await prepareRenderingTest(page);
  let release;
  const waiting = new Promise(resolve => { release = resolve; });
  await page.route('**/assets/voidbound/signal.webp', async route => { await waiting; await route.continue(); });
  await page.goto('/games/stargazer/');
  const next = button(page, 'Next scene');
  // The two decorative layers in voidbound-workspace.css are hidden from assistive technology.
  const camera = page.locator('.orbital-view');
  const picture = page.locator('.last-frame');
  let firstFrame;
  try {
    await button(page, 'Read silently').click();
    await next.click();
    await next.click();
    await expect(page.getByRole('heading', { name: 'One last sunrise' })).toBeVisible();
    await expect(camera).toBeHidden();
    await button(page, 'Reduce motion').click();
    await expect(camera).toBeVisible({ visible: gpu, timeout: 12000 });
    await next.click();
    await expect(page.getByRole('heading', { name: 'Private channel' })).toBeVisible();
    if (gpu) {
      await expect(picture).toBeVisible();
      await expect(camera).toBeHidden();
      await expect(picture).toHaveCSS('opacity', '1');
      // A cleared WebGL back buffer would leave a single solid color across the scene.
      const painted = await picture.evaluate(canvas => {
        const row = canvas.getContext('2d').getImageData(0, canvas.height / 2, canvas.width, 1);
        return new Set(new Uint32Array(row.data.buffer)).size > 1;
      });
      expect(painted).toBe(true);
      firstFrame = await camera.evaluateHandle(canvas => ({
        overlaps: new Promise(resolve => {
          const observer = new MutationObserver(() => {
            if (canvas.hidden) return;
            observer.disconnect();
            resolve(Boolean(canvas.closest('.opening').querySelector('.last-frame')));
          });
          observer.observe(canvas, { attributes:true, attributeFilter:['hidden'] });
        }),
      }));
    }
  } finally { release(); }
  if (gpu) {
    // The first frame of Private channel replaces the sunrise in one
    // cut. The picture held while loading must not dissolve over it.
    await expect(camera).toBeVisible();
    expect(await firstFrame.evaluate(frame => frame.overlaps)).toBe(false);
  } else await expect(page.locator('.opening')).toHaveCSS('background-image', /signal\.webp/);
  await expect(picture).toBeHidden();
  await button(page, 'Reduce motion').click();
  await next.click();
  await expect(camera).toBeHidden();
  await expect(picture).toBeHidden();
  await expect(page.locator('.opening')).toHaveCSS('background-image', /jump\.webp/);
});

test('the bridge guide opens Dead Air on its board, and the way back leads to the bridge', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await bridge(page);
  await expect(page.getByRole('group', { name: 'Bridge stations' })).toBeHidden();
  await expect(button(page, 'Continue')).toBeInViewport();
  await button(page, 'How to play').click();
  const guide = page.getByRole('dialog', { name: 'How to play' });
  await checkpoint(page, 'Bridge instructions on a phone');
  await button(guide, 'Continue').click();
  // Dead Air opens on its board (design section 25): Kite's column has the focus, the parts of the exercise are named.
  await expect(exerciseRoom(page).getByRole('heading', { name: 'Kite · Your guide', exact: true })).toBeFocused();
  await expect(exerciseRoom(page).getByRole('navigation', { name: 'Parts of this exercise' })).toBeVisible();
  // The bridge's monitor in Kite's column has a second one.
  await button(exerciseRoom(page).locator('.mission-bar'), 'Back to bridge').click();
  await expect(exerciseRoom(page)).toBeHidden();
  await expect(button(page, 'How to play')).toBeVisible();
});

async function openCrewOverlay(page, viewport) {
  await page.setViewportSize(viewport);
  // Use the ship's still backdrop so the layout contract also runs without WebGL.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await bridgeAtExercise2(page);
  await openCrewInterviews(page);
  // These checks are about reading the conversation silently, so choose that as a student would.
  // Below 41em the sound controls sit behind their own disclosure.
  const crew = crewFrame(page);
  if (viewport.width < 656) await crew.getByLabel('Sound and voice').click();
  await crew.getByRole('checkbox', { name: 'Read dialogue aloud' }).uncheck();
  return crew;
}

async function readSophiaAnswer(room) {
  const reply = room.getByRole('region', { name: 'Stakeholder reply' });
  await button(room, /What do you want to find out/).click();
  await expect(reply.locator('[aria-live="polite"]').filter({ hasText: /When the plates close/ })).toBeVisible();
  await button(reply, 'Previous caption').click();
  await expect(reply.locator('[aria-live="polite"]').filter({ hasText: /What do you want to find out/ })).toBeVisible();
  await button(reply, 'Next caption').click();
  // The live caption is visible. The full transcript also contains these words off screen.
  return reply.locator('[aria-live="polite"]').filter({ hasText: /When the plates close/ });
}

for (const theme of ['default', 'dark']) {
  test(`crew interviews keep the full-screen scene behind dark controls in the ${theme} site theme`, async ({ page, context, baseURL }) => {
    if (theme === 'dark') await context.addCookies([{ name: 'dark-mode', value: 'true', url: baseURL }]);
    const viewport = { width: 1440, height: 900 };
    const room = await openCrewOverlay(page, viewport);
    const reply = room.getByRole('region', { name: 'Stakeholder reply' });
    const backdrop = reply.getByAltText('', { exact: true });
    await expect(backdrop).toBeVisible();
    await expect.poll(async () => {
      const { x, y, width, height } = await backdrop.boundingBox();
      return Math.max(x, y, viewport.width - x - width, viewport.height - y - height);
    }, { message: 'The ship artwork must reach all four viewport edges' }).toBeLessThanOrEqual(1);

    const question = button(room, /What do you want to find out/);
    const voice = reply.getByRole('combobox', { name: 'Your voice' });
    for (const control of [question, voice, button(reply, 'Play dialogue'), reply.getByRole('combobox', { name: 'Playback speed' })]) {
      await expect(control).toBeInViewport({ ratio: 0.99 });
    }
    for (const control of [question, voice]) {
      await expect.poll(async () => luminance((await paletteOf(control)).background),
        { message: `${control} stays dark over the scene` }).toBeLessThan(0.2);
    }
    await expect(await readSophiaAnswer(room)).toBeInViewport({ ratio: 0.99 });
    await checkpoint(page, `Full-screen crew reply in the ${theme} site theme`);
  });
}

// Removed with Dead Air's crew interview (the exercise is played as places): "at 320px a player can read Mara’s captions,
// pin her answer and follow the lead to Minho". Captions at narrow widths are the interview player's own
// (stakeholder-interview-layout.spec.js); Mara's lead to Minho no longer exists.

test('audio settings keep music and voice levels separate across the intro, bridge and interviews', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await seedVoyage(page, await answeredExercise2Voyage());
  await page.goto('/games/stargazer/');
  const settings = page.getByRole('dialog', { name: 'Audio settings' });
  const music = settings.getByRole('slider', { name: 'Music volume' });
  const voice = settings.getByRole('slider', { name: 'Voice volume' });
  await button(page.getByRole('dialog', { name: 'Stargazer' }), 'Audio settings').click();
  await expect(music).toBeFocused();
  await music.press('Home');
  await voice.fill('63');
  await expect(music).toHaveAttribute('aria-valuetext', '0%');
  await expect(voice).toHaveAttribute('aria-valuetext', '63%');
  await checkpoint(page, 'Audio settings with music muted');
  await page.keyboard.press('Escape');

  await button(page, 'Skip intro').click();
  await expect(button(page, 'Background music')).toHaveAttribute('aria-pressed', 'false');
  await expect(button(page, 'Automatic crew voices')).toHaveAttribute('aria-pressed', 'false');
  await openCrewInterviews(page);
  const interviewSettings = button(crewFrame(page), 'Audio settings');
  await interviewSettings.click();
  await expect(music).toHaveValue('0');
  await expect(voice).toHaveValue('63');
  await music.press('End');
  await voice.press('ArrowLeft');
  await button(settings, 'Done').click();
  await expect(interviewSettings).toBeFocused();

  await crewFrame(page).getByRole('link', { name: BACK_TO_ROOM }).click();
  await button(nextRoom(page), 'Audio settings').click();
  await expect(music).toHaveValue('100');
  await expect(voice).toHaveValue('62');
});

test('players without Web Audio can rebalance live dialogue without interrupting the music', async ({ page }) => {
  // Observe the actual browser players, including audio that plays outside the DOM.
  await page.addInitScript(() => {
    window.AudioContext = undefined;
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      window.lastPlayer = this;
      return play.call(this);
    };
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await bridge(page);
  await button(page, 'Background music').click();
  const score = await page.evaluateHandle(() => window.lastPlayer);
  const initialVolume = await score.evaluate(player => player.volume);
  expect(initialVolume, 'the score starts audible').toBeGreaterThan(0);
  await button(page, 'Play voice').click();
  const dialogue = await page.evaluateHandle(() => window.lastPlayer);
  await button(page, 'Audio settings').click();
  const music = page.getByRole('slider', { name: 'Music volume' });
  const voice = page.getByRole('slider', { name: 'Voice volume' });
  await music.press('Home');
  await voice.fill('37');
  await expect.poll(() => score.evaluate(player => player.volume)).toBe(0);
  await expect.poll(() => dialogue.evaluate(player => player.volume)).toBeCloseTo(.37);
  await voice.press('Home');
  await music.press('End');
  await expect.poll(() => dialogue.evaluate(player => player.volume)).toBe(0);
  await expect.poll(() => score.evaluate(player => !player.paused && player.volume > 0)).toBe(true);
});

test('crew voices are opt-in and can be stopped during a conversation', async ({ page }) => {
  await bridgeAtExercise2(page);
  const sound = button(page, 'Automatic crew voices');
  await expect(sound).toHaveAttribute('aria-pressed', 'false');
  await button(page, 'Play voice').click();
  await button(page, 'Stop voice').click();
  await expect(sound).toHaveAttribute('aria-pressed', 'false');
  await sound.click();
  await expect(sound).toHaveAttribute('aria-pressed', 'true');
  await openCrewInterviews(page);
  const talk = crewFrame(page);
  // The greeting plays by itself once voices are on, and can be stopped.
  await expect(button(talk, 'Pause dialogue')).toBeVisible();
  await button(talk, 'Pause dialogue').click();
  await expect(button(talk, 'Resume dialogue')).toBeVisible();
  await talk.getByRole('link', { name: BACK_TO_ROOM }).click();
  await button(nextRoom(page), 'Back to bridge').click();
  await sound.click();
  await expect(button(page, 'Play voice')).toBeVisible();
});

test('the introduction shows each speaker on one side and keeps the Prime Star clear', async ({ page }) => {
  test.skip(!await prepareRenderingTest(page), 'The still fallback has no facial motion.');
  await page.goto('/games/stargazer/');
  const samples = await page.evaluate(async () => {
    const { createCloseups } = await import('/js/voidbound/closeup.mjs');
    const { prologue } = await import('/js/voidbound/narrative.mjs');
    const { openingAudio } = await import('/js/voidbound/opening-cues.mjs');
    const paint = await createCloseups();
    const frame = document.createElement('canvas');
    const ctx = frame.getContext('2d', { willReadFrequently:true });
    const views = [];
    function measure(id, line, width, height, captionTop, start, span) {
      const pixels = ctx.getImageData(start,0,span,height).data;
      let left = width, right = 0, top = height, bottom = 0, area = 0;
      for (let i = 0; i < span * height; i++) {
        if (pixels[i*4+3] < 128) continue;
        const x = start + i % span, y = Math.floor(i / span);
        left = Math.min(left,x);
        right = Math.max(right,x);
        top = Math.min(top,y);
        bottom = Math.max(bottom,y);
        area++;
      }
      const fill = area / ((right-left+1)*(bottom-top+1));
      views.push({ id, line, width, fill, area:area/(width*height), side:left>width/2 || right<width/2,
        rightHalf:left > width/2,
        clearOfCaptions:bottom < captionTop*height,
        lowerEdge:(bottom+1)/(captionTop*height), aboveHorizon:top < height*.55, belowStar:top > height*.22 });
    }
    // Long subtitles and wrapped controls can take more than half of a
    // short phone.
    for (const [width, height, captionTop] of [[1280, 720, 1], [1024, 600, .62], [360, 720, 1], [320, 640, .47]]) {
      frame.width = width;
      frame.height = height;
      for (const [id, line, offset = 1] of [
        ['lost',0], ['shipyard',1], ['preface',0], ['preface',1], ['preface',2], ['preface',4],
        ['distress',0], ['distress',1], ['arrival-dark',0], ['arrival-dark',1,.4],
        ['arrival-dark',2], ['arrival-dark',3], ['arrival-dark',4], ['arrival-dark',5], ['kite',0],
      ]) {
        const shot = prologue.find(item => item.id === id);
        ctx.clearRect(0,0,width,height);
        paint(ctx, shot, openingAudio[id].starts[line] + offset, captionTop);
        // During the roll call Sophia narrates on the left and a silent
        // listener appears on the right. While Minho asks, Malik stays on
        // the right until he answers. Both must fit independently.
        if (id === 'preface' && line < 3 || id === 'arrival-dark' && line === 1) {
          measure(id,line,width,height,captionTop,0,width/2);
          measure(id,line,width,height,captionTop,width/2,width/2);
        } else measure(id,line,width,height,captionTop,0,width);
      }
    }
    return views;
  });
  for (const sample of samples) {
    const { id, line, width, area, side, fill } = sample;
    const view = id + ' line ' + line + ' at ' + width + 'px';
    // Narration included, the person speaking or being named is on camera.
    expect(area, view).toBeGreaterThan(.02);
    expect(area, view).toBeLessThan(.12);
    expect(side, view).toBe(true);
    expect(sample.clearOfCaptions, view).toBe(true);
    expect(sample.lowerEdge, view).toBeGreaterThan(.94);
    if (width === 1280) expect(sample.aboveHorizon, view).toBe(false);
    // A rectangular background would fill the entire bounding box.
    expect(fill, view).toBeLessThan(.9);
    // The star shines in the upper left of the first shot, above Sophia.
    if (id === 'lost') {
      expect(sample.rightHalf, view).toBe(false);
      expect(sample.belowStar, view).toBe(true);
    }
    if (id === 'arrival-dark' && line !== 1) expect(sample.rightHalf, view).toBe(line === 0 || line === 2);
  }
});

test('Sophia’s cheek stays opaque up to the edge as she counts on the bridge', async ({ page }) => {
  test.skip(!await prepareRenderingTest(page), 'The still fallback has no cutout.');
  await page.goto('/games/stargazer/');
  const samples = await page.evaluate(async () => {
    const { createCloseups } = await import('/js/voidbound/closeup.mjs');
    const { prologue } = await import('/js/voidbound/narrative.mjs');
    const { openingAudio } = await import('/js/voidbound/opening-cues.mjs');
    const paint = await createCloseups();
    const shot = prologue.find(s => s.id === 'arrival-dark');
    const frame = document.createElement('canvas');
    frame.width = 1920;
    frame.height = 1080;
    const ctx = frame.getContext('2d', { willReadFrequently:true });
    return [.85, 2.6].map(offset => {
      ctx.clearRect(0, 0, frame.width, frame.height);
      paint(ctx, shot, openingAudio['arrival-dark'].starts[3] + offset);
      // She stands on the left. Scan from the sky into the cheek below her
      // fringe. Measure the 10–90% opacity transition independently of the
      // moving contour.
      const strip = ctx.getImageData(310, 886, 144, 50);
      const widths = [];
      for (let y = 0; y < strip.height; y++) {
        let start = -1;
        for (let x = strip.width - 1; x >= 0; x--) {
          const alpha = strip.data[(y * strip.width + x) * 4 + 3];
          if (start < 0 && alpha >= 26) start = x;
          if (alpha >= 230) {
            if (start > 0 && start < strip.width - 1) widths.push(start - x);
            break;
          }
        }
      }
      widths.sort((a, b) => a - b);
      return { offset, rows:widths.length, median:widths[Math.floor(widths.length / 2)] };
    });
  });
  for (const { offset, rows, median } of samples) {
    expect(rows, 'Visible cheek at ' + offset + 's').toBeGreaterThan(30);
    expect(median, 'Edge width at ' + offset + 's').toBeLessThanOrEqual(3);
  }
});

test('Mara speaks in the engineering bay without a second portrait covering her', async ({ page }) => {
  test.skip(!await prepareRenderingTest(page), 'The still fallback has no facial motion.');
  await page.goto('/games/stargazer/');
  const changes = await page.evaluate(async () => {
    const { createCloseups } = await import('/js/voidbound/closeup.mjs');
    const { createVista } = await import('/js/voidbound/vista.mjs');
    const { prologue } = await import('/js/voidbound/narrative.mjs');
    const shot = prologue.find(s => s.id === 'air-loss');
    const actors = await createCloseups();
    const bay = createVista(() => {}, 1280);
    const stage = document.createElement('div');
    const frame = document.createElement('canvas');
    frame.width = 1280;
    frame.height = 720;
    const ctx = frame.getContext('2d', { willReadFrequently:true });

    // Keep her nod and head angle identical. A second close-up would
    // also change the monitors and shoulder strap.
    const { nod, incline } = actors.receiver(shot,2.3);
    async function capture(time) {
      const face = { ...actors.receiver(shot,time), nod, incline };
      while (!bay(stage,shot.scene,2,false,undefined,face)) {
        if (bay.needsFallback()) throw new Error('The engineering bay could not render');
        await new Promise(requestAnimationFrame);
      }
      ctx.drawImage(stage.querySelector('canvas'),0,0);
      actors(ctx,shot,time);
      return [[865,236,58,24],[999,181,165,211],[388,382,200,80],[873,209,25,14],[862,263,13,6]]
        .map(box => ctx.getImageData(...box).data);
    }
    const silent = await capture(-.7);
    const speaking = await capture(8.55);
    return silent.map((region,i) => {
      let changed = 0;
      for (let p = 0; p < region.length; p += 4) {
        if ([0,1,2].some(c => Math.abs(region[p+c]-speaking[i][p+c]) > 12)) changed++;
      }
      return changed/(region.length/4);
    });
  });
  // Each number is the share of a region's pixels that changed. A crease
  // beside the nose may tip a single pixel over the limit while nothing moves.
  const crease = .02;
  const [mouth, shoulder, monitors, nose, microphone] = changes;
  expect(mouth, 'Mara’s mouth moves as she speaks').toBeGreaterThan(10*crease);
  expect(nose, 'Mara’s nose stays aligned with her head during speech').toBeLessThanOrEqual(crease);
  expect(microphone, 'The microphone stays on the headset as her chin lowers').toBe(0);
  expect(shoulder, 'Mara’s shoulder keeps still').toBe(0);
  expect(monitors, 'No second portrait covers the monitors').toBe(0);
});

test('speaking moves lips without stretching hair, headsets or uniforms', async ({ page }) => {
  test.skip(!await prepareRenderingTest(page), 'The still fallback has no facial motion.');
  await bridge(page);
  const changes = await page.evaluate(async () => {
    const { createActor } = await import('/js/voidbound/crew-actor.mjs');
    const host = document.createElement('div');
    document.body.append(host);
    const render = createActor(host);
    const portrait = host.querySelector('canvas');
    const capture = document.createElement('canvas');
    capture.width = capture.height = 724;
    const view = capture.getContext('2d', { willReadFrequently: true });
    const rest = { nod: .08, turn: -.11, breath: .5, blink: 0, gazeX: 0, gazeY: 0,
      jaw: 0, wide: 0, round: 0, smile: 0, brow: 0 };
    const speaking = { ...rest, jaw: .74, wide: .59, smile: .19, brow: .34, lateral: .08,
      inner: .74, press: .55 };
    const changes = {};
    for (const person of ['engineer', 'pilot', 'captain']) {
      // Hold posture and lighting fixed. Sample the same anatomical regions
      // within this run so different GPUs need no reference screenshots.
      const regions = { lips: [412,328,98,54], hair: [563,258,48,138],
        crown: [275,34,175,72], collar: [184,508,316,70] };
      if (person === 'engineer') {
        regions.headset = [195,264,48,70];
        // Stay inside the capsule. The cheek around it moves with her jaw.
        regions.microphone = [350,409,50,18];
        regions.lowerLocks = [522,444,49,28];
      }
      if (person === 'pilot') {
        // Short curls end above the ear. The far side of the face is exposed.
        regions.hair = [205,130,62,98];
        regions.ear = [209,273,41,68];
        regions.lips = [425,321,119,52];
      }
      function capturePose(pose) {
        render(person, pose);
        if (portrait.hidden) return null;
        view.drawImage(portrait,0,0,724,724);
        return Object.entries(regions).map(([name,box]) => [name,view.getImageData(...box).data]);
      }
      let still;
      while (!still) {
        await new Promise(requestAnimationFrame);
        still = capturePose({ ...rest });
      }
      const reply = new Map(capturePose(speaking));
      for (const [name,reference] of still) {
        const now = reply.get(name);
        changes[person + ' ' + name] = reference.some((v,i) => Math.abs(v-now[i]) > 8);
      }
    }
    host.remove();
    return changes;
  });
  for (const [region, moved] of Object.entries(changes)) {
    expect(moved, region).toBe(region.endsWith(' lips'));
  }
});

test('crew gaze, eyelids and brows move independently of speech and hair', async ({ page }) => {
  test.skip(!await prepareRenderingTest(page), 'The still fallback has no facial motion.');
  await page.goto('/games/stargazer/');
  const results = await page.evaluate(async () => {
    const { createRig } = await import('/js/voidbound/crew-actor.mjs');
    const { faces } = await import('/js/voidbound/crew-geometry.mjs');
    const canvas = document.createElement('canvas');
    const capture = document.createElement('canvas');
    capture.width = capture.height = canvas.width = canvas.height = 724;
    const gl = canvas.getContext('webgl2', { alpha:false, antialias:true });
    const view = capture.getContext('2d', { willReadFrequently:true });
    async function load(name) {
      const image = new Image();
      image.src = '/assets/voidbound/' + name + '.webp';
      await image.decode();
      return createRig(gl, image);
    }
    const crew = await load('crew'), hana = await load('hana');
    const rest = { nod:0, turn:0, breath:.5, blink:0, gazeX:0, gazeY:0, follow:0,
      jaw:0, wide:0, round:0, smile:0, brow:0 };
    const look = { gazeX:-.67, gazeY:.57 };
    const results = {};
    const hairline = { pilot:[437,38,24,15], hana:[454,198,18,16] };
    const noses = {
      engineer:[425,263,69,33], captain:[404,259,77,35],
      pilot:[454,250,73,36], hana:[433,307,53,26],
    };
    // Crop each pair of eyes just above the cheek. Keep head pose and
    // lid tracking fixed so a change in gaze tests iris visibility alone.
    for (const [name, bottom] of Object.entries({ engineer:233, captain:218, pilot:219, hana:263 })) {
      const draw = name === 'hana' ? hana : crew;
      function crop(pose, box = [310,172,245,bottom-172]) {
        draw(faces[name], { ...rest, ...pose });
        view.drawImage(canvas,0,0);
        return view.getImageData(...box).data;
      }
      function changed(a,b) {
        return a.reduce((n,v,i) => n + (Math.abs(v-b[i]) > 8), 0);
      }
      const open = crop({}), closed = crop({ blink:1 });
      const raised = { brow:.5, inner:.45, arch:.2 };
      const vowel = { jaw:.76, mandible:.55, wide:.39, raise:.24 };
      const rounded = { jaw:.32, round:.83, forward:.2, smile:-.18 };
      const nose = crop({}, noses[name]);
      results[name] = {
        gaze: changed(open, crop(look)),
        blink: changed(open, closed),
        brows: changed(open, crop(raised)),
        behindLids: changed(closed, crop({ ...look, blink:1 })),
        speech: changed(open, crop(vowel)),
        noseWide: changed(nose, crop({ ...vowel, smile:.17 }, noses[name])),
        noseRound: changed(nose, crop(rounded, noses[name])),
        noseTurn: changed(nose, crop({ turn:.22, nod:.12 }, noses[name])),
      };
      if (hairline[name]) {
        results[name].hair = changed(crop({}, hairline[name]), crop(raised, hairline[name]));
      }
    }
    return results;
  });
  for (const [name, changes] of Object.entries(results)) {
    expect(changes.gaze, name + ' gaze').toBeGreaterThan(20);
    expect(changes.blink, name + ' blink').toBeGreaterThan(20);
    expect(changes.brows, name + ' brows').toBeGreaterThan(20);
    // One soft pixel of skin between two strands may go with the brow.
    if ('hair' in changes) expect(changes.hair, name + ' hairline').toBeLessThanOrEqual(4);
    expect(changes.behindLids, name + ' closed eyes').toBe(0);
    expect(changes.speech, name + ' speech').toBe(0);
    expect(changes.noseWide, name + ' nose during an open vowel').toBe(0);
    expect(changes.noseRound, name + ' nose during a rounded vowel').toBe(0);
    expect(changes.noseTurn, name + ' nose turns with the head').toBeGreaterThan(20);
  }
});

// Removed with Dead Air's crew interview, which the exercise no longer opens (it is played as places): "the crew
// portrait pauses with dialogue and switches to a still under reduced motion" (Mara's face and greeting), "Escape
// returns to the exercise room and reopening the interview keeps the first quote and notes" (Dead Air's scenario card
// and Mara's lead to Minho), "the full question list is available from the start without pinning a clue" (Mara's
// question about yesterday's drill), and "Male and Female interviewer asks the question before Mara replies" (Mara's
// recorded outage reply, which Dead Air replaced with a line still to record). The interview player's own pausing,
// notes, question list and interviewer voices are tested in the stakeholder-interview specs.

test('the voyage ends after The Builders’ Machine, with Last Light’s ending and a Studio project of all five designs', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await bridgeAfterVoyage(page, { 'last-light': 'call-charts-full' });
  await expect(page.getByRole('heading', { name: 'Another Blue World' })).toBeVisible();
  await button(page, 'Debrief').click();
  const log = page.getByRole('dialog', { name: 'Voyage debrief' });
  await log.locator('summary').filter({ hasText: /^Dead Air$/ }).click();
  await expect(log.getByText(/^Run the controllers on different rails/).first()).toBeVisible();
  await expect(log.getByRole('table', { name: 'What each decision did to each quality' })).toContainText('8 ticks');
  await checkpoint(page, 'Voyage debrief');
  const pending = page.waitForEvent('download');
  await button(page, 'Download Studio project').click();
  const file = await pending;
  expect(file.suggestedFilename()).toMatch(/\.arch$/);
  const { versions } = await readProject(await readFile(await file.path(), 'utf8'));
  expect(versions.map(version => version.name)).toEqual(['Dead Air', 'A New Instrument Before Dawn', 'Keep Watching the Star', 'Last Light', 'The Builders Machine']);
  const { decisions } = versions[0].design.review;
  expect(decisions[0].id).toBe('dead-air-decision');
  expect(decisions[0].choice).toMatch(/^Run the controllers on different rails/);
  expect(versions.map(version => version.design.review.decisions[0].id)).toEqual(
    ['dead-air-decision', 'new-instrument-decision', 'keep-watching-decision', 'last-light-decision', 'builders-machine-decision']);
  expect(errors).toEqual([]);
});

test('the air drill teaches common power failures and records the successful retry', async ({ page }) => {
  await bridge(page);
  await button(page, 'Ship log').click();
  await button(page, 'Practice this mission').click();
  await button(page, 'Trip rail A').click();
  await expect(page.getByRole('status')).toContainText('both copies');
  await button(page, 'Replica on B').click();
  await button(page, 'Trip rail A').click();
  await button(page, 'Trip rail B').click();
  await expect(page.getByRole('status')).toContainText('Drill complete');
  await checkpoint(page, 'Engineering drill aboard the Stargazer');
  await button(page, 'Back').click();
  await expect(page.getByRole('heading', { name: 'Engineering drills · 1 of 4' })).toBeVisible();
});

test('the ship library connects architecture questions and predictions to the voyage log', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await bridgeAfterVoyage(page);
  const launch = button(page, 'Ship library');
  await launch.click();
  const library = page.getByRole('dialog', { name: 'Ship library' });
  const question = library.getByRole('textbox', { name: 'Ask Lyra' });
  await expect(library).toContainText('All 24 of us are aboard');
  await checkpoint(page, 'Ship library aboard the Stargazer');
  await question.fill('What is the difference between tactics and styles?');
  await question.press('Enter');
  await expect(library).toContainText('A style sets rules');
  await button(library, 'Quiz me').click();
  await button(library, 'Only the bridge and the recorder').click();
  await expect(library).toContainText('new subscription');
  await expect(library).toContainText('0 of 7 checks passed');
  await question.fill('The third one');
  await button(library, 'Ask').click();
  await expect(library).toContainText('1 of 7 checks passed');
  await button(library, 'Close library').click();
  await expect(launch).toBeFocused();
  await button(page, 'Debrief').click();
  const log = page.getByRole('dialog', { name: 'Voyage debrief' });
  await expect(log).toContainText(/publish-subscribe.*shared work queue/i);
});

test('during Dead Air the ship library opens the handbook', async ({ page }) => {
  await bridge(page);
  await button(page, 'Ship library').click();
  await expect(page.getByRole('dialog', { name: 'Handbook' })).toBeVisible();
});

test('the ship library accepts questions without a microphone at phone width', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await bridgeAfterVoyage(page);
  await button(page, 'Ship library').click();
  const library = page.getByRole('dialog', { name: 'Ship library' });
  await library.getByRole('combobox', { name: 'Choose a topic' }).selectOption({ label: 'Architectural styles' });
  await library.getByRole('textbox', { name: 'Ask Lyra' }).fill('What is a heartbeat?');
  await button(library, 'Ask').click();
  await expect(library).toContainText('My watchdog');
  await library.getByRole('textbox', { name: 'Ask Lyra' }).fill('quiz me');
  await button(library, 'Ask').click();
  await expect(library).toContainText('A camera sends heartbeats');
  await checkpoint(page, 'Library prediction on a narrow phone');
  expect(await library.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
});

test('ship library dictation waits for review and speech stops on close', async ({ page }) => {
  // Model only the browser boundary. No test should need a live microphone.
  await page.addInitScript(() => {
    window.SpeechRecognition = class {
      start() {
        this.onresult({ results: [[{ transcript: 'What is caching?' }]] });
      }
    };
    const voice = { localService: true, lang: 'en-US' };
    window.SpeechSynthesisUtterance = class {
      constructor(text) { this.text = text; }
    };
    Object.defineProperty(window, 'speechSynthesis', { value: {
      getVoices: () => [{ localService: false, default: true, lang: 'en-US' }, voice],
      speak(line) {
        window.reading = { local: line.voice === voice, text: line.text };
        line.onstart();
      },
      cancel() { window.reading = null; },
    } });
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await bridgeAfterVoyage(page);
  await button(page, 'Ship library').click();
  const library = page.getByRole('dialog', { name: 'Ship library' });
  const input = library.getByRole('textbox', { name: 'Ask Lyra' });
  await expect(input).toHaveValue('');
  await button(library, 'Speak question').click();
  await expect(input).toHaveValue('What is caching?');
  await input.fill('What is a heartbeat?');
  await button(library, 'Ask').click();
  await expect(library).toContainText('My watchdog');
  expect(await page.evaluate(() => window.reading)).toBeUndefined();
  await button(library, 'Read replies aloud').click();
  expect(await page.evaluate(() => window.reading)).toMatchObject({ local: true, text: expect.stringMatching(/heartbeat/i) });
  await button(library, 'Close library').click();
  await expect.poll(() => page.evaluate(() => window.reading)).toBeNull();
});
