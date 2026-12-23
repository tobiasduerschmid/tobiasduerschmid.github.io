const { test, expect } = require('@playwright/test');
const { graphicsLaunchOptions } = require('../scripts/chromium-launch-options');
const { installAreaFlashScreen, flashesAllowed } = require('./helpers/area-flash');

// The last picture of the count over Earth becomes the photograph on the
// front page. These tests look at what a viewer sees around that cut.
test.use({ viewport: { width: 1280, height: 720 }, reducedMotion: 'no-preference', launchOptions: graphicsLaunchOptions() });

const windows = [['16:9', 1280, 720], ['wide', 1720, 720], ['4:3', 1024, 768], ['phone', 390, 844], ['phone on its side', 844, 390]];

// Opens the real player with nothing on the page but the camera's picture.
async function openPlayer(page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/games/stargazer/');
  await page.getByRole('button', { name: 'Play intro' }).click();
  await page.getByRole('button', { name: 'Pause dialogue' }).press('Enter');
  await page.addStyleTag({ content: '.opening > :not(.orbital-view) { visibility: hidden !important; } .opening::after { display: none !important; }' });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
}

// Seeks the player. `end` is the last moment of a shot, `start` its first.
async function show(page, id, moment) {
  await page.evaluate(async ([id, moment]) => {
    const load = name => import('/js/voidbound/' + name + '.mjs');
    const [{ project }, { prologue }, { sceneTime, timing }, { openingAudio }] =
      await Promise.all(['motion', 'narrative', 'edit', 'opening-cues'].map(load));
    const { lead, tail } = timing(id);
    const shot = prologue.find(shot => shot.id === id);
    const time = moment === 'end' ? openingAudio[id].duration + tail / 1000 : moment === 'start' ? -lead / 1000 : moment;
    document.querySelector('#prologue').dataset.scene = shot.scene;
    await new Promise(ready => project(shot, {
      paused: true, ready, remaining: () => Infinity,
      seconds: () => sceneTime(id, time + lead / 1000), voiceTime: () => time,
    }));
    // The player has drawn it. Let the last shot melt away and the browser
    // put the picture on the screen.
    await Promise.all(document.getAnimations().filter(a => a.effect.getTiming().iterations === 1)
      .map(a => a.finished.catch(() => {})));
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
  }, [id, moment]);
}

async function difference(page, one, other) {
  return page.evaluate(async sources => {
    const [a, b] = await Promise.all(sources.map(async source => {
      const image = new Image();
      image.src = 'data:image/png;base64,' + source;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(image, 0, 0);
      return ctx.getImageData(0, 0, image.width, image.height).data;
    }));
    let sum = 0, most = 0, light = 0;
    for (let i = 0; i < a.length; i++) if (i % 4 < 3) {
      const d = Math.abs(a[i] - b[i]);
      sum += d;
      light += a[i];
      most = Math.max(most, d);
    }
    return { mean: sum / (a.length * .75), most, light: light / (a.length * .75) };
  }, [one.toString('base64'), other.toString('base64')]);
}

// The fine city lights come in while the count already runs. A paused picture
// is at rest once two in a row are the same.
async function settled(page) {
  let picture = await page.screenshot(), alike = 0;
  await page.waitForResponse(/-lamps\.webp/, { timeout: 1500 }).catch(() => {});
  await expect.poll(async () => {
    const next = await page.screenshot();
    alike = next.equals(picture) ? alike + 1 : 0;
    picture = next;
    return alike;
  }, { intervals: [250] }).toBeGreaterThan(1);
  return picture;
}

for (const [name, width, height] of windows) {
  test(`the cut from the count to its photograph cannot be seen in a ${name} window`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openPlayer(page);
    await show(page, 'lost', 'end');
    const before = await settled(page);
    await show(page, 'shipyard', 'start');
    const cut = await difference(page, before, await page.screenshot());
    await show(page, 'shipyard', 0);
    const rest = await difference(page, before, await page.screenshot());
    expect(cut.light, 'the count is on screen').toBeGreaterThan(3);
    // A line that moved by half a pixel would change single pixels by far more.
    for (const { mean, most } of [cut, rest]) {
      expect(mean).toBeLessThan(.2);
      expect(most).toBeLessThan(12);
    }
    await show(page, 'shipyard', 1);
    expect((await difference(page, before, await page.screenshot())).mean, 'then the camera pulls back').toBeGreaterThan(4);
  });
}

// Draws the film's picture for a moment on the clock of a shot's voice.
async function openCamera(page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/games/stargazer/');
  await page.evaluate(async () => {
    const load = name => import('/js/voidbound/' + name + '.mjs');
    const [{ createVista }, { sceneTime, timing }, { openingAudio }, { primes, question }, { prologue }] =
      await Promise.all(['vista', 'edit', 'opening-cues', 'reaction-cues', 'narrative'].map(load));
    const width = 960, height = 540;
    function camera() {
      const vista = createVista(() => {}, width), stage = document.createElement('div');
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      const draw = async (id, time) => {
        const start = performance.now(), { scene } = prologue.find(shot => shot.id === id);
        while (!vista(stage, scene, sceneTime(id, time + timing(id).lead / 1000), 0, undefined, undefined, undefined, time)) {
          if (performance.now() - start > 20000) throw new Error('WebGL film unavailable');
          await new Promise(done => setTimeout(done, 20));
        }
        ctx.drawImage(stage.querySelector('canvas'), 0, 0, width, height);
        return ctx.getImageData(0, 0, width, height).data;
      };
      return Object.assign(draw, { stage });
    }
    const apart = (a, b) => a.reduce((sum, value, i) => sum + Math.abs(value - b[i]), 0) / (a.length * .75);
    window.film = { camera, apart, primes, question, leadOf: id => timing(id).lead / 1000, lastOf: id => openingAudio[id].duration + timing(id).tail / 1000 };
  });
}

test('the photograph follows the view of Earth without anybody drawing it again', async ({ page }) => {
  test.slow();
  // The land in the photograph, and the text below it, as pixels of the page.
  const look = () => page.evaluate(async () => {
    const { camera, apart, lastOf } = window.film, draw = camera();
    const last = (await draw('lost', lastOf('lost'))).slice();
    const cut = apart(last, await draw('shipyard', 0)), page = await draw('shipyard', 3.2);
    const region = (left, top, width, height) => Array.from({ length: height },
      (_, y) => Array.from(page.subarray(4 * (960 * (top + y) + left), 4 * (960 * (top + y) + left + width)))).flat();
    return { cut, land: region(400, 300, 160, 60), text: region(300, 420, 360, 100) };
  });
  await openCamera(page);
  const usual = await look();
  // Somebody turns off the lights of the cities and exposes the land longer.
  await page.route('**/voidbound/earth-views.mjs*', async route => {
    const response = await route.fetch(), source = await response.text();
    await route.fulfill({ response, body: source + '\nObject.assign(earthViews.lost, { exposure: 6, cities: 0 });' });
  });
  await openCamera(page);
  const changed = await look();
  expect(changed.cut, 'the cut with the other view').toBeLessThan(.2);
  const change = part => usual[part].reduce((sum, value, i) => sum + Math.abs(value - changed[part][i]), 0) / usual[part].length;
  expect(change('land')).toBeGreaterThan(3);
  expect(change('text')).toBeLessThan(.5);
});

test('a jump, a replay and the running film show the same newspapers', async ({ page }) => {
  test.slow();
  await openCamera(page);
  const differences = await page.evaluate(async () => {
    const { camera, apart, lastOf } = window.film, moments = [.4, 1.2, 3.2];
    const running = camera(), played = [];
    await running('lost', lastOf('lost'));
    for (let t = -.39; played.length < moments.length; t += .05) {
      await running('shipyard', t);
      const moment = moments[played.length];
      if (t + .05 > moment) played.push([moment, (await running('shipyard', moment)).slice()]);
    }
    const result = {}, jumping = camera();
    for (const [moment, picture] of [...played].reverse()) result['jump to ' + moment] = apart(picture, await jumping('shipyard', moment));
    // The papers are gone and the photograph was given back. Then a replay.
    await running('shipyard', 20);
    for (const [moment, picture] of played) result['replay of ' + moment] = apart(picture, await running('shipyard', moment));
    // The graphics card forgets everything.
    const canvas = running.stage.querySelector('canvas'), lost = canvas.getContext('webgl2').getExtension('WEBGL_lose_context');
    const next = name => new Promise(done => canvas.addEventListener(name, done, { once: true }));
    const gone = next('webglcontextlost');
    lost.loseContext();
    await gone;
    const back = next('webglcontextrestored');
    setTimeout(() => lost.restoreContext(), 50);
    await back;
    const [moment, picture] = played.at(-1);
    result['new context'] = apart(picture, await running('shipyard', moment));
    return result;
  });
  expect(Object.keys(differences)).toHaveLength(7);
  for (const [way, difference] of Object.entries(differences)) expect(difference, way).toBeLessThan(.1);
});

// The film's own vertex shader tells where the pages lie, in shares of the
// picture from its upper left corner. For every tenth of a second up to the
// question: the outline of the photograph, and those of the pages over it.
async function outlines(page, seen) {
  return page.evaluate(async seen => {
    const { papers, paperVertex, leadPicture } = await import('/js/voidbound/newsprint.mjs');
    const { primes, question } = window.film;
    const gl = document.createElement('canvas').getContext('webgl2');
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, paperVertex], [gl.FRAGMENT_SHADER, '#version 300 es\nvoid main() {}']]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.transformFeedbackVaryings(program, ['gl_Position', 'local', 'paper'], gl.INTERLEAVED_ATTRIBS);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.enable(gl.RASTERIZER_DISCARD);
    const count = 48 * 28 * 6, out = new Float32Array(count * 8);
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, gl.createTransformFeedback());
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, gl.createBuffer());
    gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER, out.byteLength, gl.STREAM_READ);
    const at = name => gl.getUniformLocation(program, name);
    function corners([index, x, y, width, angle, when], story) {
      gl.uniform1f(at('story'), story);
      gl.uniform1f(at('phase'), 0);
      gl.uniform1f(at('seen'), seen);
      gl.uniform4f(at('placement'), x, y, width, angle);
      gl.uniform2f(at('edition'), index, when);
      gl.beginTransformFeedback(gl.TRIANGLES);
      gl.drawArrays(gl.TRIANGLES, 0, count);
      gl.endTransformFeedback();
      gl.getBufferSubData(gl.TRANSFORM_FEEDBACK_BUFFER, 0, out);
      return Array.from({ length: count }, (_, i) => {
        const [px, py, , , u, v, s, t] = out.subarray(8 * i, 8 * i + 8);
        return { x: .5 + px / 2, y: .5 - py / 2, u, v, s, t };
      });
    }
    const around = ({ u, v }) => v < .001 ? u : u > .999 ? 1 + v : v > .999 ? 3 - u : 4 - v;
    const outline = points => points.filter(({ u, v }) => Math.min(u, v) < .001 || Math.max(u, v) > .999)
      .sort((a, b) => around(a) - around(b)).map(({ x, y }) => [x, y]);
    // The page is flat between its vertices. Weigh the three around a spot.
    function spotOn(points, s, t) {
      const cell = Math.min(47, Math.floor(s / 1024 * 48)) + 48 * Math.floor(t / 1216 * 28);
      for (const i of [6 * cell, 6 * cell + 3]) {
        const [a, b, c] = points.slice(i, i + 3);
        const area = (b.s - a.s) * (c.t - a.t) - (c.s - a.s) * (b.t - a.t);
        const p = ((s - a.s) * (c.t - a.t) - (c.s - a.s) * (t - a.t)) / area;
        const q = ((b.s - a.s) * (t - a.t) - (s - a.s) * (b.t - a.t)) / area;
        if (p >= -1e-4 && q >= -1e-4 && p + q <= 1.0002) return [a.x + p * (b.x - a.x) + q * (c.x - a.x), a.y + p * (b.y - a.y) + q * (c.y - a.y)];
      }
      throw new Error('The photograph is not on the page');
    }
    const [left, top, width, height] = leadPicture;
    const edge = [[0, 0], [1, 0], [1, 1], [0, 1]].flatMap(([x, y], i, all) => {
      const [nx, ny] = all[(i + 1) % 4];
      return Array.from({ length: 12 }, (_, k) => [left + width * (x + (nx - x) * k / 12), top + height * (y + (ny - y) * k / 12)]);
    });
    const lead = papers.findIndex(([index]) => index === -1);
    const moments = [];
    for (let step = 0; step / 10 <= question; step++) {
      const story = step / 10, front = corners(papers[lead], story);
      moments.push({ story, photograph: edge.map(([s, t]) => spotOn(front, s, t)),
        above: papers.slice(lead + 1).filter(([, , , , , when]) => story >= primes + when)
          .map(paper => ({ index: paper[0], outline: outline(corners(paper, story)) })) });
    }
    return moments;
  }, seen);
}

function inside([x, y], polygon) {
  let odd = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [ax, ay] = polygon[i], [bx, by] = polygon[j];
    if (ay > y !== by > y && x < ax + (y - ay) * (bx - ax) / (by - ay)) odd = !odd;
  }
  return odd;
}

test('no page touches the photograph before the question lands', async ({ page }) => {
  test.slow();
  await openCamera(page);
  for (const seen of [1, .75]) {
    const moments = await outlines(page, seen);
    expect(moments.length).toBeGreaterThan(40);
    expect(moments.at(-1).above, 'pages that arrived').toHaveLength(4);
    for (const { story, photograph, above } of moments) for (const { index, outline } of above) {
      const touching = outline.some(point => inside(point, photograph)) || photograph.some(point => inside(point, outline));
      expect(touching, `page ${index} at ${story} s`).toBe(false);
    }
  }
});

for (const [name, width, height] of windows) {
  test(`all of the photograph is in view on the page in a ${name} window`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openPlayer(page);
    await show(page, 'shipyard', 3.2);
    const crop = await page.evaluate(() => {
      const view = document.querySelector('.opening .orbital-view'), box = view.getBoundingClientRect();
      const [across, down] = getComputedStyle(view).objectPosition.split(' ').map(share => parseFloat(share) / 100);
      const scale = Math.max(box.width / 16, box.height / 9), size = [16 * scale, 9 * scale];
      return { size, corner: [(box.width - size[0]) * across, (box.height - size[1]) * down], box: [box.width, box.height] };
    });
    await openCamera(page);
    const moments = await outlines(page, Math.min(1, crop.box[0] / crop.box[1] * 9 / 16));
    const { photograph } = moments.find(({ story }) => story === 3.2);
    for (const point of photograph) point.forEach((share, axis) => {
      const place = crop.corner[axis] + share * crop.size[axis];
      expect(place).toBeGreaterThan(0);
      expect(place).toBeLessThan(crop.box[axis]);
    });
  });
}

// How much of a headline is neither paper nor ink, compared with its ink. The
// region is given in shares of the picture. Streaks turn edges into grey.
const smearOf = (page, time, region) => page.evaluate(async ([time, [left, top, right, bottom]]) => {
  const { sharp } = window.film, { data, width, height } = await sharp(time);
  const light = [];
  for (let y = Math.round(top * height); y < bottom * height; y++) for (let x = Math.round(left * width); x < right * width; x++) {
    const i = 4 * (y * width + x);
    light.push(.3 * data[i] + .59 * data[i + 1] + .11 * data[i + 2]);
  }
  const sorted = light.toSorted((a, b) => a - b), ink = sorted[Math.floor(.02 * sorted.length)], paper = sorted[Math.floor(.8 * sorted.length)];
  const depth = light.map(value => (paper - value) / (paper - ink));
  return depth.filter(d => d > .25 && d < .75).length / depth.filter(d => d >= .75).length;
}, [time, region]);

test('headlines stay as sharp while they move as when they rest', async ({ page }) => {
  await openCamera(page);
  await page.evaluate(async () => {
    const { createVista } = await import('/js/voidbound/vista.mjs');
    const { sceneTime, timing } = await import('/js/voidbound/edit.mjs');
    const vista = createVista(() => {}, 1920), stage = document.createElement('div');
    window.film.sharp = async time => {
      const start = performance.now();
      while (!vista(stage, 'yard', sceneTime('shipyard', time + timing('shipyard').lead / 1000), 0, undefined, undefined, undefined, time)) {
        if (performance.now() - start > 20000) throw new Error('WebGL film unavailable');
        await new Promise(done => setTimeout(done, 20));
      }
      const picture = Object.assign(document.createElement('canvas'), { width: 1920, height: 1080 });
      const ctx = picture.getContext('2d');
      ctx.drawImage(stage.querySelector('canvas'), 0, 0);
      return ctx.getImageData(0, 0, 1920, 1080);
    };
  });
  // The camera leaves "A star that counts", and later finds the desk under
  // "WHO IS COUNTING?".
  for (const [headline, rest, moving] of [
    ['A star that counts', [3.5, [.31, .24, .68, .31]], [1.1, [.23, .08, .75, .17]]],
    ['WHO IS COUNTING?', [5.8, [.24, .33, .74, .43]], [7.1, [.24, .23, .74, .34]]],
  ]) {
    const [still, moved] = [await smearOf(page, ...rest), await smearOf(page, ...moving)];
    expect(moved, `${headline}: ${still} at rest`).toBeLessThan(1.5 * still);
  }
});

test('the measure finds an area that blinks and lets type glide', async ({ page }) => {
  await page.goto('/games/stargazer/');
  await page.evaluate(installAreaFlashScreen);
  const found = await page.evaluate(async () => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 960, height: 540 }), ctx = canvas.getContext('2d');
    const sheet = color => { ctx.fillStyle = color; ctx.fillRect(0, 0, 960, 540); };
    const flashes = async paint => (await window.areaFlashes(0, 2, time => { paint(time); return canvas; })).flashes;
    return {
      blinking: await flashes(time => { sheet('#e8e0cc'); ctx.fillStyle = Math.floor(time * 10) % 2 ? '#222' : '#ddd'; ctx.fillRect(100, 60, 600, 360); }),
      pulsing: await flashes(time => sheet(`hsl(40 20% ${50 + 35 * Math.sin(time * 8 * Math.PI)}%)`)),
      gliding: await flashes(time => {
        sheet('#e8e0cc');
        ctx.fillStyle = '#111';
        ctx.font = 'bold 46px Georgia';
        for (let y = -60; y < 700; y += 56) ctx.fillText('WHO IS COUNTING? A star that counts', 10, y + time * 300 % 56);
      }),
    };
  });
  expect(found.blinking).toBeGreaterThan(flashesAllowed);
  expect(found.pulsing).toBeGreaterThan(flashesAllowed);
  expect(found.gliding).toBeLessThanOrEqual(flashesAllowed);
});

test('nothing flashes from the count over the papers and the desk to the star', async ({ page }) => {
  test.setTimeout(300_000);
  await openCamera(page);
  await page.evaluate(installAreaFlashScreen);
  const { flashes, at } = await page.evaluate(async () => {
    const { camera, lastOf, leadOf } = window.film, draw = camera();
    const last = lastOf('lost'), lead = leadOf('shipyard');
    // The telescope photograph takes a while to make. A jump waits for it, and
    // the pictures after it then show all of it.
    await draw('shipyard', 9);
    // Time 0 is the cut. The voice clock of the next shot starts before its voice.
    return window.areaFlashes(-1, 13.5, async time => {
      await (time < -1e-6 ? draw('lost', last + time) : draw('shipyard', time - lead));
      return draw.stage.querySelector('canvas');
    });
  });
  expect(flashes, `largest area ${at} s after the cut`).toBeLessThanOrEqual(flashesAllowed);
});
