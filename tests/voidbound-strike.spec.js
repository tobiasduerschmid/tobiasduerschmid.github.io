const { test, expect } = require('@playwright/test');
const { graphicsLaunchOptions } = require('../scripts/chromium-launch-options');
const { installAreaFlashScreen, flashesAllowed } = require('./helpers/area-flash');

// The two turns of the opening that a light has to tell: the rock that hits the
// ship, and the core of the coding agent that comes on and speaks. Read from
// the finished picture of the film.
test.use({ launchOptions: graphicsLaunchOptions() });

const width = 960, height = 540;

test.beforeEach(async ({ page }) => {
  await page.goto('/games/stargazer/');
  test.skip(!await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')),
    'The still player shows neither.');
  await page.evaluate(async ({ width, height }) => {
    const { createVista } = await import('/js/voidbound/vista.mjs');
    const { sceneTime, timing } = await import('/js/voidbound/edit.mjs');
    const marks = await import('/js/voidbound/flight-clock.mjs');
    const { openingAudio } = await import('/js/voidbound/opening-cues.mjs');
    const { openingPerformances } = await import('/js/voidbound/speech-cues.mjs');
    const host = document.createElement('div'), paint = createVista(() => {}, width);
    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    const pen = canvas.getContext('2d', { willReadFrequently: true });
    async function draw(id, voice) {
      const scene = { crossing: 'jump', kite: 'core' }[id];
      const seconds = sceneTime(id, timing(id).lead/1000+voice);
      while (!paint(host, scene, seconds, 0, undefined, undefined, undefined, voice)) {
        if (paint.needsFallback()) throw new Error('No picture of '+id);
        await new Promise(requestAnimationFrame);
      }
      pen.drawImage(host.querySelector('canvas'), 0, 0, width, height);
      return canvas;
    }
    const pixels = (x = 0, y = 0, w = width, h = height) => pen.getImageData(x, y, w, h).data;
    // Mean level of the eye in the middle of the core, from 0 to 255.
    async function eye(voice) {
      await draw('kite', voice);
      const data = pixels(Math.round(.5*width)-30, Math.round(250/900*height)-30, 60, 60);
      return data.reduce((sum, v, i) => i%4 === 3 ? sum : sum+v, 0)/(.75*data.length);
    }
    window.film = { draw, pixels, eye, marks, starts: openingAudio.kite.starts,
      online: openingAudio.kite.starts[1]+openingPerformances['kite-1'][1].online/100 };
  }, { width, height });
});

test('the strike fills about a quarter of the picture’s width', async ({ page }) => {
  const share = await page.evaluate(async width => {
    const { draw, pixels, marks } = window.film;
    let widest = 0;
    for (const after of [.4, .5, .6, .7]) {
      await draw('crossing', marks.hullStrike+after);
      const data = pixels(), columns = [];
      for (let i = 0; i < data.length; i += 4) {
        const x = i/4%width, y = Math.floor(i/4/width);
        const [r, g, b] = [data[i], data[i+1], data[i+2]];
        // Glowing orange, redder than sunlit rock. The star and its streak stand still, so leave them out.
        if (r > 110 && r > 1.55*g && g > b && Math.hypot(x-1392/1672*width, y-283/941*540) > 45) columns.push(x);
      }
      columns.sort((a, b) => a-b);
      widest = Math.max(widest, (columns[Math.floor(.97*columns.length)]-columns[Math.floor(.03*columns.length)])/width);
    }
    return widest;
  }, width);
  expect(share).toBeGreaterThan(.2);
  expect(share).toBeLessThan(.45);
});

test('the rock is a compact lump and not a flat splinter', async ({ page }) => {
  // On a wide screen, where its outline is sharp.
  const { area, aspect } = await page.evaluate(async width => {
    const { createVista } = await import('/js/voidbound/vista.mjs');
    const { sceneTime, timing } = await import('/js/voidbound/edit.mjs');
    const host = document.createElement('div'), paint = createVista(() => {}, width);
    // Under the star, right of the bow. The stationary glare can be larger
    // than the rock and even touch its edge. Compare with the same sky
    // once the rock has moved more than its own width towards the ship.
    const size = 300, left = Math.round(1350/1672*width)-size/2, top = Math.round(370/941*width*9/16)-size/2;
    const pen = Object.assign(document.createElement('canvas'), { width: size, height: size }).getContext('2d');
    async function frame(lead) {
      const time = sceneTime('crossing', timing('crossing').lead/1000+window.film.marks.hullStrike-lead);
      while (!paint(host, 'jump', time)) {
        if (paint.needsFallback()) throw new Error('No picture of the rock');
        await new Promise(requestAnimationFrame);
      }
      pen.drawImage(host.querySelector('canvas'), -left, -top);
      const { data } = pen.getImageData(0, 0, size, size);
      return Float32Array.from({ length: size*size }, (_, i) => (data[4*i]+data[4*i+1]+data[4*i+2])/3);
    }
    const gray = await frame(.13), later = await frame(.05);
    const open = new Set([...gray.keys()].filter(i => gray[i] > 24 && Math.abs(gray[i]-later[i]) >= 6));
    let rock = [];
    for (const start of open) {
      const patch = [start];
      open.delete(start);
      for (let k = 0; k < patch.length; k++) for (const step of [1, -1, size, -size]) {
        if (open.delete(patch[k]+step)) patch.push(patch[k]+step);
      }
      if (patch.length > rock.length) rock = patch;
    }
    const mean = list => list.reduce((sum, v) => sum+v, 0)/list.length;
    const xs = rock.map(i => i%size), ys = rock.map(i => Math.floor(i/size)), mx = mean(xs), my = mean(ys);
    const xx = mean(xs.map(x => (x-mx)**2)), yy = mean(ys.map(y => (y-my)**2)), xy = mean(xs.map((x, i) => (x-mx)*(ys[i]-my)));
    const half = Math.hypot((xx-yy)/2, xy), middle = (xx+yy)/2;
    return { area: rock.length/(size*size), aspect: Math.sqrt((middle+half)/(middle-half)) };
  }, 2560);
  expect(area, 'a distinct moving rock, larger than stray specks in the sky').toBeGreaterThan(.01);
  expect(aspect, 'length to width').toBeLessThan(1.8);
});

test('the camera goes to the ship and the distant stars stay where they are', async ({ page }) => {
  const moved = await page.evaluate(async () => {
    const { draw, pixels, marks } = window.film;
    // A quiet corner of the sky that nothing flies through.
    const corner = () => pixels(20, 400, 260, 120).slice();
    await draw('crossing', marks.fieldOff+.05);
    const before = corner();
    await draw('crossing', marks.fieldOff+2.6);
    return corner().reduce((sum, v, i) => sum+Math.abs(v-before[i]), 0)/before.length;
  });
  expect(moved, 'mean difference in grey levels').toBeLessThan(.6);
});

test('neither the strike nor the core on its way up flashes', async ({ page }) => {
  test.setTimeout(240_000);
  await page.evaluate(installAreaFlashScreen);
  const [strike, wake, speech] = await page.evaluate(async () => {
    const { draw, marks, online, starts } = window.film;
    const screen = async (id, from, to) => (await window.areaFlashes(from, to, time => draw(id, time))).flashes;
    return [await screen('crossing', marks.fieldOff-.1, marks.hullStrike+3),
      await screen('kite', online-.1, online+2.2), await screen('kite', starts[2]-.1, starts[2]+4.4)];
  });
  expect(strike).toBeLessThanOrEqual(flashesAllowed);
  expect(wake).toBeLessThanOrEqual(1);
  expect(speech).toBe(0);
});

test('the eye of the core is dark until it is called online and lit before it speaks', async ({ page }) => {
  const { standby, called, ready } = await page.evaluate(async () => {
    const { eye, online, starts } = window.film;
    const standby = [];
    for (const time of [.3, 2, 4]) standby.push(await eye(time));
    return { standby: Math.max(...standby), called: await eye(online), ready: await eye(starts[2]-.1) };
  });
  expect(called, 'nothing happens before the word').toBeLessThan(1.15*standby);
  expect(ready).toBeGreaterThan(2*standby);
});

test('the eye is brighter while Kite speaks than between its words', async ({ page }) => {
  const { loud, quiet } = await page.evaluate(async () => {
    const { eye, starts } = window.film;
    // Measure the voices the player actually uses. The picture takes time
    // within Kite's shot, while the recording starts at the opening.
    const { storyFilms } = await import('/js/voidbound/story-films.mjs');
    const { openingReel } = await import('/js/voidbound/opening-film.mjs');
    const { voice } = openingReel.cuts.find(({ shot }) => shot.id === 'kite');
    const file = await (await fetch(storyFilms.opening.sound)).arrayBuffer();
    const sound = (await new OfflineAudioContext(1, 1, 16000).decodeAudioData(file)).getChannelData(0);
    const moments = [];
    for (let time = starts[2]+.1; time < starts[2]+4.2; time += .1) {
      const at = voice+time;
      const end = Math.round(at*16000);
      if (end > sound.length) {
        throw new Error(`Opening audio ended at ${sound.length/16000}s before Kite’s sample at ${at}s`);
      }
      let sum = 0;
      for (let i = Math.round((at-.12)*16000); i < end; i++) sum += sound[i]**2;
      moments.push({ level: Math.sqrt(sum/1920), light: await eye(time) });
    }
    moments.sort((a, b) => a.level-b.level);
    const mean = list => list.reduce((sum, { light }) => sum+light, 0)/list.length;
    return { quiet: mean(moments.slice(0, 8)), loud: mean(moments.slice(-12)) };
  });
  expect(loud).toBeGreaterThan(1.2*quiet);
});

test('a jump into Kite’s answer shows the same light as playing to it', async ({ page }) => {
  const [played, sought] = await page.evaluate(async () => {
    const { eye, online, starts } = window.film;
    for (const time of [online-1, online+.6, starts[2]+.2]) await eye(time);
    const played = await eye(starts[2]+.5);
    await eye(.2);
    return [played, await eye(starts[2]+.5)];
  });
  expect(sought).toBeCloseTo(played, 1);
});
