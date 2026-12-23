const { test, expect } = require('@playwright/test');
const {muteTestSpeakers, withoutLivingPaintings} = require('./helpers/stakeholder-interview');

const interview = '/SEBook/interviews/concert-cues/';
const mars = '/SEBook/interviews/mars-friends/';

// The browser may resize its viewport when entering native fullscreen. These
// layout checks keep the supplied widths fixed; fullscreen is tested separately.
test.beforeEach(async ({page}) => {
  await page.addInitScript(() => Object.defineProperty(document, 'fullscreenEnabled', {value:false}));
});

for (const {viewport, deviceScaleFactor, source} of [
  {viewport:{width:3840, height:2160}, deviceScaleFactor:1, source:3840},
  {viewport:{width:390, height:844}, deviceScaleFactor:1, source:3840},
  {viewport:{width:4096, height:2304}, deviceScaleFactor:1.5, source:6400},
]) {
  test.describe(`${deviceScaleFactor}x at ${viewport.width}px`, () => {
    test.use({viewport, deviceScaleFactor});
    test(`the Mars briefing loads each ${source === 6400 ? 6 : 4}K painting once, ahead of its scene, and fills the stage at ${viewport.width}px`, async ({page}) => {
      const url = '/SEBook/interviews/mars-friends/';
      const requested = [];
      page.on('request', request => {
        const path = new URL(request.url()).pathname;
        if (path.includes('/scenes/opening/')) requested.push(path);
      });
      await page.goto(url);
      const opening = page.getByRole('region', {name:'Opening briefing'});
      const scene = opening.locator('[data-opening-scene]');
      const frame = scene.locator('img.interview-opening__set');
      const {scenario} = await (await page.request.get(url + 'scenario.json')).json();
      for (const [index, beat] of scenario.opening.beats.entries()) {
        await expect(opening.getByRole('heading', {name:beat.title})).toBeVisible();
        await expect.poll(() => frame.evaluate(img => img.complete && img.naturalWidth > 0 &&
          new URL(img.currentSrc).pathname)).toBe(beat.artwork + `/${source}.webp`);
        await expect(frame).toHaveCSS('object-fit', 'cover');
        const area = await scene.boundingBox();
        expect(area.width).toBeGreaterThanOrEqual(viewport.width - 4);
        expect(await frame.evaluate(img => [img.naturalWidth, img.naturalHeight])).toEqual([source, source * 9 / 16]);
        if (index < scenario.opening.beats.length - 1) await opening.getByRole('button', {name:'Next scene'}).click();
      }
      expect(requested.filter(path => path.endsWith('.webp')).sort())
        .toEqual(scenario.opening.beats.map(beat => beat.artwork + `/${source}.webp`).sort());
      expect(requested.filter(url => url.endsWith('/vector.svg'))).toEqual([]);
    });
  });
}

function painting(opening, beat) {
  return opening.locator(`img[src="${beat.artwork}/3840.webp"]`);
}

function watchPaintings(page) {
  const paintings = [];
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (path.includes('/scenes/opening/') && path.endsWith('.webp')) paintings.push(path);
  });
  return paintings;
}

test('skipping the Mars briefing on scene one requests only the first two paintings', async ({page}) => {
  const {scenario} = await (await page.request.get(mars + 'scenario.json')).json();
  const [first, second] = scenario.opening.beats.map(beat => beat.artwork + '/3840.webp');
  const paintings = watchPaintings(page);
  await muteTestSpeakers(page);
  await page.goto(mars);
  await expect.poll(() => paintings).toContain(second);
  await page.getByRole('button', {name:'Skip to interviews'}).click();
  await expect(cast(page)).toBeVisible();
  expect(paintings).toEqual([first, second]);
});

test('the 6K painting replaces a window-sized shot when the stage grows', async ({page}) => {
  await page.setViewportSize({width:1440, height:900});
  await page.goto(mars);
  const frame = page.locator('[data-opening-scene] img.interview-opening__set');
  await expect(frame).toHaveJSProperty('naturalWidth', 3840);
  await page.setViewportSize({width:5120, height:2880});
  await expect(frame).toHaveJSProperty('naturalWidth', 6400);
  await page.getByRole('button', {name:'Next scene'}).click();
  await expect(frame).toHaveAttribute('src', /habitat-breakfast\/6400\.webp$/);
});

test('a failed 6K painting retries at 4K before using the vector fallback', async ({page}) => {
  await page.setViewportSize({width:5120, height:2880});
  const paintings = watchPaintings(page);
  await page.route('**/6400.webp', route => route.abort());
  await page.goto(mars);
  const frame = page.locator('[data-opening-scene] img.interview-opening__set');
  await expect(frame).toHaveJSProperty('naturalWidth', 3840);
  expect(paintings.slice(0, 2)).toEqual([expect.stringMatching(/\/6400\.webp$/), paintings[0].replace('6400.webp', '3840.webp')]);
});

test('data saver downloads only the 4K scenes the learner visits', async ({page}) => {
  await page.setViewportSize({width:5120, height:2880});
  const {scenario} = await (await page.request.get(mars + 'scenario.json')).json();
  const [first, second] = scenario.opening.beats;
  await page.addInitScript(() => Object.defineProperty(navigator, 'connection', {value:{saveData:true}}));
  await page.emulateMedia({reducedMotion:'reduce'});
  const paintings = watchPaintings(page);
  await page.goto(mars);
  const opening = page.getByRole('region', {name:'Opening briefing'});
  await expect(painting(opening, first)).toBeVisible();
  expect(paintings).toEqual([first.artwork + '/3840.webp']);
  await opening.getByRole('button', {name:'Next scene'}).click();
  await expect(painting(opening, second)).toBeVisible();
  expect(paintings).toEqual([first.artwork + '/3840.webp', second.artwork + '/3840.webp']);
});

async function breakfastPainting(page) {
  const {scenario} = await (await page.request.get(mars + 'scenario.json')).json();
  await page.goto(mars);
  const opening = page.getByRole('region', {name:'Opening briefing'});
  await opening.getByRole('button', {name:'Next scene'}).click();
  const frame = painting(opening, scenario.opening.beats[1]);
  await expect(frame).toBeVisible();
  return frame;
}

test.describe('briefing camera on a high-density display', () => {
  test.use({deviceScaleFactor:1.5, reducedMotion:'no-preference'});

  test('when the whole painting height is visible, a pan crosses the cropped sides without further zoom', async ({page}) => {
    // At this size the stage takes the 6K painting, which has height to spare, so the camera pans up as authored.
    // Data saver keeps the 4K painting, whose whole height the stage already shows.
    await page.addInitScript(() => Object.defineProperty(navigator, 'connection', {value:{saveData:true}}));
    await page.setViewportSize({width:1024, height:1850});
    await page.goto(mars);
    const frame = page.locator('.interview-opening__camera .interview-opening__set');
    await expect(frame).toHaveJSProperty('naturalWidth', 3840);
    await holdCamera(frame, false);
    const start = await frame.boundingBox();
    await holdCamera(frame, true);
    const end = await frame.boundingBox();
    expect(Math.abs(end.x - start.x)).toBeGreaterThan(15);
    expect(end.height).toBeCloseTo(start.height, 0);
    expect((await overhang(frame)).spare).toBeCloseTo(0, 0);
  });

  test('the camera keeps 4K paintings sharp at native size and can zoom on smaller screens', async ({page}) => {
    await page.setViewportSize({width:1280, height:720});
    await page.goto('/SEBook/interviews/mars-friends/');
    const frame = page.locator('.interview-opening__camera .interview-opening__set');
    await expect(frame).toHaveJSProperty('naturalWidth', 3840);
    // Measure the shot at the far end of its camera move without waiting for the narration.
    await frame.evaluate(img => {
      for (const animation of img.parentElement.getAnimations()) {
        animation.pause();
        animation.currentTime = animation.effect.getTiming().duration;
      }
    });
    const paintedWidth = () => frame.evaluate(img => img.getBoundingClientRect().width * devicePixelRatio);
    await expect.poll(paintedWidth).toBeGreaterThan(1280 * 1.5 + 1);
    await page.setViewportSize({width:2560, height:1440});
    await expect.poll(paintedWidth).toBeCloseTo(3840, 0);
    await page.setViewportSize({width:1280, height:720});
    await expect.poll(paintedWidth).toBeGreaterThan(1280 * 1.5 + 1);
  });
});

// Hold the one-off camera move at its first or last frame, with the endless breathing zoom at rest.
async function holdCamera(frame, end) {
  await frame.evaluate((img, atEnd) => {
    for (const animation of img.parentElement.getAnimations()) {
      const {duration, iterations} = animation.effect.getTiming();
      animation.pause();
      animation.currentTime = atEnd && iterations === 1 ? duration : 0;
    }
  }, end);
}

// How far the painting's top edge sits above the stage, and how much of it does not fit.
function overhang(frame) {
  return frame.evaluate(img => {
    const stage = img.closest('[data-opening-scene]');
    const painting = img.getBoundingClientRect();
    return {above: stage.getBoundingClientRect().top + stage.clientTop - painting.top, spare: painting.height - stage.clientHeight};
  });
}

test.describe('authored camera moves in the Mars briefing', () => {
  test('a pan crosses the whole painting from one edge to the other', async ({page}) => {
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.setViewportSize({width:1280, height:720});
    await page.goto('/SEBook/interviews/mars-friends/');
    const {scenario} = await (await page.request.get('/SEBook/interviews/mars-friends/scenario.json')).json();
    const [beat] = scenario.opening.beats;
    expect(beat.move).toBe('pan-up');
    const frame = page.locator('.interview-opening__camera .interview-opening__set');
    await expect(frame).toHaveJSProperty('naturalWidth', 3840);
    await holdCamera(frame, false);
    const start = await overhang(frame);
    expect(start.spare).toBeGreaterThan(50);
    expect(start.above).toBeCloseTo(start.spare, 0);
    await holdCamera(frame, true);
    // The gentle push-in at the end of a move enlarges the painting by a few percent.
    const rest = await overhang(frame);
    expect(rest.above).toBeLessThan(rest.spare * 0.08);
  });

  for (const viewport of [{width:1280, height:720}, {width:390, height:844}]) {
    test(`scene two stays up at the Martian window while it moves in on breakfast at ${viewport.width}px`, async ({page}) => {
      await page.emulateMedia({reducedMotion:'no-preference'});
      await page.setViewportSize(viewport);
      const frame = await breakfastPainting(page);
      await holdCamera(frame, false);
      const start = await overhang(frame);
      const width = await frame.evaluate(img => img.getBoundingClientRect().width);
      await holdCamera(frame, true);
      const end = await overhang(frame);
      expect(start.above).toBeCloseTo(0, 0);
      expect(await frame.evaluate(img => img.getBoundingClientRect().width)).toBeGreaterThan(width * 1.05);
      // The horizon outside the window, a sixth of the way down the painting, stays in view.
      const stageHeight = await frame.evaluate(img => img.closest('[data-opening-scene]').clientHeight);
      expect(end.above).toBeLessThan((end.spare + stageHeight) / 6);
    });
  }

  test('with reduced motion the shot simply rests on its focal point', async ({page}) => {
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.setViewportSize({width:1280, height:720});
    await page.goto('/SEBook/interviews/mars-friends/');
    const {scenario} = await (await page.request.get('/SEBook/interviews/mars-friends/scenario.json')).json();
    const [beat] = scenario.opening.beats;
    const frame = page.locator('.interview-opening__camera .interview-opening__set');
    await expect(frame).toHaveJSProperty('naturalWidth', 3840);
    const rest = await overhang(frame);
    expect(rest.above).toBeCloseTo(rest.spare * beat.focus[1] / 100, 0);
    expect(await frame.evaluate(img => img.parentElement.getAnimations().length)).toBe(0);
  });
});

async function firstVisit(page, url = interview) {
  await muteTestSpeakers(page);
  const requests = [];
  page.on('request', request => {
    if (request.url().includes('/stakeholder-interviews/speech/')) requests.push(request.url().split('/').pop());
  });
  const { scenario, clips } = await (await page.request.get(url + 'scenario.json')).json();
  await page.goto(url);
  const opening = page.getByRole('region', { name: 'Opening briefing' });
  await expect(opening).toBeVisible();
  // The media element must also be inspectable after the briefing is dismissed.
  return { opening, audio: page.locator('audio[data-opening-audio]'), beats: scenario.opening.beats, clips, requests };
}

async function playing(audio, filename) {
  expect(filename, 'the authored beat has a published recording').toBeTruthy();
  await expect.poll(() => audio.evaluate(el => !el.paused && el.currentTime > 0 && el.currentSrc.split('/').pop())).toBe(filename);
}

const cast = page => page.getByRole('group', { name: 'Choose a stakeholder' });

for (const viewport of [{width:1440, height:900}, {width:390, height:844}]) {
  test('the Mars briefing keeps its layout fixed between scenes at ' + viewport.width + 'px', async ({page}) => {
    await page.setViewportSize(viewport);
    const {opening, beats} = await firstVisit(page, '/SEBook/interviews/mars-friends/');
    await page.evaluate(() => document.fonts.ready);
    const controls = opening.locator('.interview-opening__controls');
    const footer = await controls.boundingBox();
    expect(Math.abs(footer.y + footer.height - viewport.height), 'briefing controls meet the bottom of the viewport').toBeLessThanOrEqual(2);
    const anchors = [
      opening.locator('[data-opening-scene]'),
      controls,
      opening.getByRole('button', {name:/^(Pause|Resume|Start) briefing$/}),
      opening.getByRole('button', {name:/^(Next scene|Enter interviews)$/}),
      opening.getByRole('button', {name:'Skip to interviews'}),
      opening.getByLabel('Playback speed'),
    ];
    async function geometry() {
      const frame = await opening.boundingBox();
      const boxes = await Promise.all(anchors.map(anchor => anchor.boundingBox()));
      return {
        anchors: boxes.map(({x, y, width, height}, index) => {
          // A phone can scroll the caption under the docked controls.
          const top = index > 0 && viewport.width === 390 ? y : y - frame.y;
          return [x - frame.x, top, width, height].map(Math.round);
        }),
        title: Math.round((await opening.getByRole('heading', {level:2}).boundingBox()).y - frame.y),
        caption: Math.round((await opening.locator('[data-opening-caption]').boundingBox()).y - frame.y),
      };
    }
    const initial = await geometry();
    await opening.getByRole('button', {name:'Start briefing'}).click();
    await expect(opening.getByRole('button', {name:'Pause briefing'})).toBeVisible();
    expect(await geometry()).toEqual(initial);
    await opening.getByRole('button', {name:'Pause briefing'}).click();
    await expect(opening.getByRole('button', {name:'Resume briefing'})).toBeVisible();
    expect(await geometry()).toEqual(initial);
    for (const [index, beat] of beats.entries()) {
      await expect(opening.getByRole('heading', {name:beat.title})).toBeVisible();
      await expect(opening.getByText(beat.text, {exact:true})).toBeVisible();
      expect(await geometry()).toEqual(initial);
      if (index < beats.length - 1) await opening.getByRole('button', {name:'Next scene'}).click();
    }
  });
}

test('Ari reads the first greeting in order after entering or resetting the Mars interview', async ({page}) => {
  await page.addInitScript(() => {
    window.greetingRecordings = [];
    document.addEventListener('playing', ({target}) => {
      if (target.matches('audio[data-stage-audio]')) window.greetingRecordings.push(target.currentSrc.split('/').pop());
    }, true);
  });
  const {opening, clips} = await firstVisit(page, '/SEBook/interviews/mars-friends/');
  const stage = page.getByRole('region', {name:'Stakeholder reply'});
  const audio = stage.locator('audio');
  async function expectGreeting() {
    await expect(stage.getByLabel('Reply transcript').getByText('Hi', {exact:true})).toBeVisible();
    const voice = await stage.getByLabel('Your voice').inputValue();
    const sequence = [clips['student/' + voice + '/intro'], clips['ari/intro']];
    await playing(audio, sequence[1]);
    expect(await page.evaluate(() => window.greetingRecordings)).toEqual(sequence);
  }
  await opening.getByRole('button', {name:'Skip to interviews'}).click();
  await expectGreeting();

  // Nothing has been asked of Ari yet, so a separate visit greets again. So does a reset.
  await page.evaluate(() => { window.greetingRecordings.length = 0; });
  await page.reload();
  await expect(cast(page).getByRole('button', {name:'Ari Friend on Earth'})).toHaveAttribute('aria-pressed', 'true');
  await expectGreeting();
  await page.evaluate(() => { window.greetingRecordings.length = 0; });
  await page.getByRole('button', {name:'Reset Interview',exact:true}).click();
  await page.getByRole('dialog', {name:'Reset this interview?'}).getByRole('button', {name:'Reset Interview'}).click();
  await expectGreeting();
});

test('the opening uses the notes area for the painting and restores the interview draft after a replay', async ({ page }) => {
  await page.setViewportSize({width:1728, height:943});
  await muteTestSpeakers(page);
  await page.goto('/SEBook/interviews/mars-friends/', {waitUntil:'domcontentloaded'});
  const opening = page.getByRole('region', {name:'Opening briefing'});
  const quick = page.getByLabel('Quick notes');
  const notebook = page.getByRole('button', { name:'Notebook', exact:true });
  await expect(opening).toBeVisible();
  await expect(quick).toBeHidden();
  await expect(notebook).toBeHidden();
  await opening.getByRole('button', {name:'Next scene'}).click();
  const frame = await opening.boundingBox();
  const game = await page.getByRole('main').boundingBox();
  expect(Math.abs(game.y + game.height - frame.y - frame.height), 'the briefing fills the space below the header').toBeLessThan(2);
  await opening.getByRole('button', {name:'Skip to interviews'}).click();
  const draft = 'Ask what an arrival stamp means to Noor.';
  await quick.fill(draft);
  await notebook.click();
  await expect(page.getByLabel('My requirements and open questions')).toHaveJSProperty('innerText', draft);
  await page.getByRole('button', {name:'Close notebook'}).click();
  await page.getByRole('button', {name:'Briefing', exact:true}).click();
  await page.getByRole('button', {name:'Watch opening again'}).click();
  await expect(opening).toBeVisible();
  await expect(quick).toBeHidden();
  await expect(notebook).toBeHidden();
  await opening.getByRole('button', {name:'Skip to interviews'}).click();
  await expect(quick).toHaveJSProperty('innerText', draft);
  await page.reload({waitUntil:'domcontentloaded'});
  await expect(opening).toBeHidden();
  await expect(quick).toHaveJSProperty('innerText', draft);
});

test('an existing interview draft saved before the opening was introduced resumes at the cast', async ({ page }) => {
  await page.goto(interview);
  await page.evaluate(() => localStorage.setItem('tutorial-progress-interview-concert-cues',
    JSON.stringify({ version:1, speaker:'stage-manager', notes:'Find out what Mira saw.', history:[], pins:[] })));
  await page.reload();
  await expect(cast(page).getByRole('button', {name:'Mira Stage manager'})).toHaveAttribute('aria-pressed','true');
  await expect(page.getByLabel('Quick notes')).toHaveText('Find out what Mira saw.');
  await expect(page.getByRole('region', {name:'Opening briefing'})).toBeHidden();
});

test('Mars Friends defaults to a 1× briefing and 1.25× dialogue until the student chooses a speed', async ({page}) => {
  const {opening, audio} = await firstVisit(page, mars);
  await expect(opening.getByLabel('Playback speed')).toHaveValue('1');
  await expect(audio).toHaveJSProperty('playbackRate', 1);
  await opening.getByRole('button', {name:'Skip to interviews'}).click();
  const stage = page.getByRole('region', {name:'Stakeholder reply'});
  const speed = stage.getByLabel('Playback speed');
  await expect(speed).toHaveValue('1.25');
  await expect(stage.locator('audio')).toHaveJSProperty('playbackRate', 1.25);
  await speed.selectOption('1');
  await expect(stage.locator('audio')).toHaveJSProperty('playbackRate', 1);
  await page.reload();
  await expect(speed).toHaveValue('1');
});

test('a learner whose saved preferences predate the dialogue default still hears Mars dialogue at 1.25×', async ({page, context, baseURL}) => {
  // Saving any narration preference used to store 1× along with it.
  const saved = {captions:true, speed:1, finalCheckOnly:false, captionSize:1, landscape:true, predictions:true, motion:null, volume:1, muted:false};
  await context.addCookies([{name:'sebook-narration-preferences', value:encodeURIComponent(JSON.stringify(saved)), url:baseURL}]);
  const {opening} = await firstVisit(page, mars);
  await expect(opening.getByLabel('Playback speed')).toHaveValue('1');
  await opening.getByRole('button', {name:'Skip to interviews'}).click();
  const stage = page.getByRole('region', {name:'Stakeholder reply'});
  await expect(stage.getByLabel('Playback speed')).toHaveValue('1.25');
  await expect(stage.locator('audio')).toHaveJSProperty('playbackRate', 1.25);
});

test('choosing 1× in My Settings plays Mars dialogue at 1×, and Default returns it to 1.25×', async ({page}) => {
  await page.goto('/settings/');
  const setting = page.getByRole('combobox', {name:'Narration playback speed', exact:true});
  await expect(setting).toHaveValue('');
  await setting.selectOption('1');
  const {opening} = await firstVisit(page, mars);
  await opening.getByRole('button', {name:'Skip to interviews'}).click();
  const stage = page.getByRole('region', {name:'Stakeholder reply'});
  await expect(stage.getByLabel('Playback speed')).toHaveValue('1');
  await page.goto('/settings/');
  await expect(setting).toHaveValue('1');
  await setting.selectOption('');
  await page.goto(mars);
  await expect(page.getByRole('region', {name:'Stakeholder reply'}).getByLabel('Playback speed')).toHaveValue('1.25');
});

test('the opening is user-started, captioned against each recording, and hands off to the first greeting', async ({ page }) => {
  const { opening, audio, beats, clips, requests } = await firstVisit(page);
  await expect(cast(page)).toBeHidden();
  await expect(opening.getByRole('heading', { name: beats[0].title })).toBeVisible();
  await expect(opening).toContainText(beats[0].text);
  expect(requests).toEqual([]);
  await opening.getByLabel('Playback speed').selectOption('1.5');
  await opening.getByRole('button', { name: 'Start briefing' }).click();
  for (const [index, beat] of beats.entries()) {
    await playing(audio, clips['opening/' + beat.id]);
    await expect(audio).toHaveJSProperty('playbackRate', 1.5);
    await expect(opening).toContainText(beat.text);
    await expect(opening).toHaveAttribute('data-view', beat.view);
    if (index === 0) {
      await opening.getByRole('button', { name: 'Pause briefing' }).click();
      await expect(audio).toHaveJSProperty('paused', true);
      await opening.getByRole('button', { name: 'Resume briefing' }).click();
      await playing(audio, clips['opening/' + beat.id]);
    }
    await audio.evaluate((el, finalScene) => {
      if (finalScene) {
        el.addEventListener('ended', () => {
          const endedAt = performance.now();
          const scene = el.closest('[data-interview-opening]');
          const checkHandoff = new MutationObserver(() => {
            if (!scene.hidden) return;
            checkHandoff.disconnect();
            window.finalBriefingHold = performance.now() - endedAt;
          });
          checkHandoff.observe(scene, {attributes:true, attributeFilter:['hidden']});
        }, {once:true});
      }
      el.currentTime = el.duration - .12;
    }, index === beats.length - 1);
  }
  await expect(audio).toHaveJSProperty('ended', true);
  await expect(opening.getByRole('heading', {name:beats.at(-1).title})).toBeVisible();
  await expect(cast(page)).toBeHidden();
  await expect(cast(page)).toBeVisible();
  await expect(opening).toBeHidden();
  expect(await page.evaluate(() => window.finalBriefingHold)).toBeGreaterThanOrEqual(1950);
  const voice = await page.getByLabel('Your voice').inputValue();
  await playing(page.locator('audio[data-stage-audio]'), clips['operator/intro']);
  const played = [...beats.map(beat => clips['opening/' + beat.id]), clips['student/' + voice + '/intro'], clips['operator/intro']];
  // The shared “Hi” may already have been fetched ahead, so only membership is fixed here.
  expect(new Set(requests.filter(name => played.includes(name)))).toEqual(new Set(played));
  // With sound started, the questions nearest in the conversation are fetched before they are asked.
  await expect.poll(() => requests).toContain(clips['student/' + voice + '/desk-incident']);
  await expect.poll(() => requests).toContain(clips['operator/desk-incident']);
});

test('silent reading and skipping restore directly to the interview, with the opening available to replay', async ({ page }) => {
  const { opening, audio, beats, clips, requests } = await firstVisit(page);
  await opening.getByRole('button', { name: 'Next scene' }).click();
  await expect(opening).toContainText(beats[1].text);
  expect(requests).toEqual([]);
  await opening.getByRole('button', { name: 'Skip to interviews' }).click();
  await expect(cast(page)).toBeVisible();
  await playing(page.locator('audio[data-stage-audio]'), clips['operator/intro']);
  await page.reload();
  await expect(cast(page)).toBeVisible();
  // Nothing has been asked yet, so the return starts with the greeting again.
  await playing(page.locator('audio[data-stage-audio]'), clips['operator/intro']);
  await page.getByRole('button', { name: 'Briefing', exact: true }).click();
  await page.getByRole('button', { name: 'Watch opening again' }).click();
  await playing(audio, clips['opening/' + beats[0].id]);
  await opening.getByRole('button', { name: 'Next scene' }).click();
  await playing(audio, clips['opening/' + beats[1].id]);
  await opening.getByRole('button', { name: 'Replay briefing' }).click();
  await playing(audio, clips['opening/' + beats[0].id]);
  await opening.getByRole('button', { name: 'Skip to interviews' }).click();
  await expect(audio).toHaveJSProperty('paused', true);
  await expect(cast(page)).toBeVisible();
});

test('a denied audio start leaves each caption readable and every subsequent scene reachable', async ({ page }) => {
  await page.addInitScript(() => {
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      if (this.hasAttribute('data-opening-audio')) return Promise.reject(new DOMException('Playback is blocked', 'NotAllowedError'));
      return play.call(this);
    };
  });
  const { opening, beats } = await firstVisit(page);
  await opening.getByRole('button', { name: 'Start briefing' }).click();
  await expect(opening.getByRole('status')).toContainText('Audio is unavailable');
  for (const [index, beat] of beats.entries()) {
    await expect(opening).toContainText(beat.text);
    await opening.getByRole('button', { name: index < beats.length - 1 ? 'Next scene' : 'Enter interviews' }).click();
  }
  await expect(cast(page)).toBeVisible();
});

test('skipping a buffered opening releases the audio before the first interview question', async ({page}) => {
  const { opening, audio, beats, clips, requests } = await firstVisit(page);
  const first = clips['opening/' + beats[0].id];
  let release;
  const delayed = new Promise(resolve => { release = resolve; });
  await page.route('**/' + first, async route => {
    await delayed;
    await route.abort('failed').catch(() => {});
  });
  const requested = page.waitForRequest(request => request.url().endsWith('/' + first));
  await opening.getByRole('button', {name:'Start briefing'}).click();
  await requested;
  try {
    await opening.getByRole('button', {name:'Skip to interviews'}).click();
    await page.getByRole('button', {name:'Take me back to the last time that happened.'}).click();
  } finally {
    release();
  }
  const stage = page.getByRole('region', {name:'Stakeholder reply'});
  const voice = await stage.getByLabel('Your voice').inputValue();
  await playing(stage.locator('audio'), clips['student/' + voice + '/desk-incident']);
  await expect(audio).toHaveJSProperty('paused', true);
  await expect(opening).toBeHidden();
  expect(requests).not.toContain(clips['opening/' + beats[1].id]);
});

async function delayMedia(page, ...sources) {
  let release;
  const waiting = new Promise(resolve => { release = resolve; });
  for (const source of sources) {
    await page.route(source, async route => { await waiting; await route.continue(); });
  }
  return release;
}

for (const {when, shot} of [{when:'opens the briefing', shot:0}, {when:'follows another shot', shot:1}]) {
  test(`a painting that ${when} may take half a minute to arrive without the plain illustration taking its place`, async ({page}) => {
    const {beats} = (await (await page.request.get(mars + 'scenario.json')).json()).scenario.opening;
    await page.clock.install();
    const release = await delayMedia(page, '**' + beats[shot].artwork + '/3840.webp');
    const asked = page.waitForRequest('**' + beats[shot].artwork + '/3840.webp', {timeout:0});
    await page.goto(mars, {waitUntil:'domcontentloaded'});
    const opening = page.getByRole('region', {name:'Opening briefing'});
    try {
      await asked;
      if (shot > 0) {
        await opening.getByRole('button', {name:'Next scene'}).click();
        await expect(painting(opening, beats[shot - 1])).toBeVisible();
      }
      await expect(opening.getByRole('heading', {name:beats[shot].title})).toBeVisible();
      await page.clock.fastForward(30_000);
    } finally { release(); }
    // Once the drawing has taken a shot, the painting does not come back.
    await expect(painting(opening, beats[shot])).toBeVisible();
  });
}

test('pausing scenery during a slow transition leaves only the new still on screen', async ({page}) => {
  await withoutLivingPaintings(page);
  const {scenario} = await (await page.request.get(mars + 'scenario.json')).json();
  const [first, second] = scenario.opening.beats;
  // Hold the motion timeout so only the pause action can complete the transition.
  await page.clock.install({time:new Date('2026-01-01T12:00:00Z')});
  await page.clock.pauseAt(new Date('2026-01-01T12:01:00Z'));
  const release = await delayMedia(page, '**' + second.artwork + '/motion.svg');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto(mars, {waitUntil:'domcontentloaded'});
  const opening = page.getByRole('region', {name:'Opening briefing'});
  try {
    await expect(opening.getByTitle('Background scenery')).toBeVisible();
    await opening.getByRole('button', {name:'Next scene'}).click();
    await expect(painting(opening, second)).toBeVisible();
    await expect(painting(opening, first)).toBeVisible();
    await page.getByRole('button', {name:'Pause scenery'}).click();
    await expect(painting(opening, first)).toBeHidden();
  } finally { release(); }
  await page.getByRole('button', {name:'Play scenery'}).click();
  await expect(opening.getByTitle('Background scenery')).toHaveAttribute('src', second.artwork + '/motion.svg');
  await expect(opening.getByTitle('Background scenery')).toBeVisible();
  await expect(painting(opening, second)).toBeVisible();
});

test('replaying the Mars briefing while a scene and voice load keeps the restarted picture and voice together', async ({page}) => {
  const {scenario, clips} = await (await page.request.get(mars + 'scenario.json')).json();
  const [first, second, third] = scenario.opening.beats;
  const slowPainting = '**' + third.artwork + '/3840.webp';
  const slowVoice = '**/' + clips['opening/' + third.id];
  const release = await delayMedia(page, slowPainting, slowVoice);
  const loading = Promise.all([page.waitForRequest(slowPainting), page.waitForRequest(slowVoice)]);
  await muteTestSpeakers(page);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto(mars, {waitUntil:'domcontentloaded'});
  const opening = page.getByRole('region', {name:'Opening briefing'});
  const next = opening.getByRole('button', {name:'Next scene'});
  const audio = opening.locator('audio');
  try {
    await opening.getByRole('button', {name:'Start briefing'}).click();
    await next.click();
    await expect(painting(opening, second)).toBeVisible();
    await next.click();
    await loading;
    await opening.getByRole('button', {name:'Replay briefing'}).click();
    await expect(painting(opening, first)).toBeVisible();
  } finally { release(); }
  await playing(audio, clips['opening/' + first.id]);
  await expect(opening.getByRole('heading', {name:first.title})).toBeVisible();
  await expect(painting(opening, first)).toBeVisible();
  await expect(painting(opening, third)).toHaveCount(0);
});

test('a slow shot keeps its predecessor and its motion together, and a fallback shows the plain illustration', async ({page}) => {
  await withoutLivingPaintings(page);
  const url = '/SEBook/interviews/mars-friends/';
  await page.emulateMedia({reducedMotion:'no-preference'});
  const {scenario} = await (await page.request.get(url + 'scenario.json')).json();
  const [first, second, third] = scenario.opening.beats;
  let release;
  const waiting = new Promise(resolve => { release = resolve; });
  await page.route('**' + second.artwork + '/3840.webp', async route => { await waiting; await route.abort(); });
  // Every painting is requested ahead of its scene, so the stalled one is already on its way.
  const loading = page.waitForRequest(request => new URL(request.url()).pathname === second.artwork + '/3840.webp');
  await page.goto(url, {waitUntil:'domcontentloaded'});
  const briefing = page.getByRole('region', {name:'Opening briefing'});
  const frame = briefing.locator('img.interview-opening__set');
  const motion = briefing.locator('.interview-scene-motion iframe');
  await expect.poll(() => frame.evaluate(img => img.naturalWidth)).toBe(3840);
  await expect(motion).toHaveAttribute('src', first.artwork + '/motion.svg');
  try {
    await briefing.getByRole('button', {name:'Next scene'}).click();
    await loading;
    await expect(briefing.locator(`img[src="${first.artwork}/3840.webp"]`)).toBeVisible();
    await expect(motion).toHaveAttribute('src', first.artwork + '/motion.svg');
    await expect(briefing.getByRole('heading', {name:second.title})).toBeVisible();
  } finally { release(); }
  await expect.poll(() => frame.evaluate(img => img.complete && img.naturalWidth && new URL(img.currentSrc).pathname))
    .toBe(second.artwork + '/vector.svg');
  await expect(motion).toHaveCount(0);
  await briefing.getByRole('button', {name:'Next scene'}).click();
  await expect.poll(() => frame.evaluate(img => img.complete && img.naturalWidth && new URL(img.currentSrc).pathname))
    .toBe(third.artwork + '/3840.webp');
  await expect(motion).toHaveAttribute('src', third.artwork + '/motion.svg');
});
