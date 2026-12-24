const { test, expect } = require('@playwright/test');
const { chromiumLaunchOptions } = require('../scripts/chromium-launch-options');

test.use({
  viewport: { width: 1280, height: 720 }, reducedMotion: 'no-preference',
  launchOptions: { ...chromiumLaunchOptions(), args: process.platform === 'darwin'
    ? ['--enable-gpu', '--use-angle=metal', '--mute-audio'] : ['--enable-unsafe-swiftshader', '--mute-audio'] },
});

// Draw the film's picture for any moment of Sophia's sentence, without
// captions. Word times come from her recording's cue table.
async function openCamera(page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/games/stargazer/');
  await page.evaluate(async () => {
    const load = name => import('/js/voidbound/' + name + '.mjs');
    const [{ createVista }, { sceneTime, timing }, { openingAudio }, { openingPerformances }, { boardEnd }, { dockSun }] =
      await Promise.all(['vista', 'edit', 'opening-cues', 'speech-cues', 'reaction-cues', 'scene-sun'].map(load));
    const width = 960, height = 540;
    const words = openingPerformances['shipyard-2'][1];
    const said = Object.fromEntries(Object.entries(words)
      .map(([word, at]) => [word, openingAudio.shipyard.starts[2] + at / 100]));
    function player() {
      const vista = createVista(() => {}, width);
      const stage = document.createElement('div');
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      const show = (time, scene = 'yard') => {
        const elapsed = scene === 'yard' ? sceneTime('shipyard', time + timing('shipyard').lead / 1000) : time;
        return vista(stage, scene, elapsed, 0, undefined, undefined, undefined, time);
      };
      const read = () => {
        ctx.drawImage(stage.querySelector('canvas'), 0, 0, width, height);
        return ctx.getImageData(0, 0, width, height).data;
      };
      return { stage, show, read };
    }
    function camera() {
      const { stage, show, read } = player();
      async function draw(time, scene) {
        const start = performance.now();
        while (!show(time, scene)) {
          if (performance.now() - start > 20000) throw new Error('The camera has no picture');
          await new Promise(done => setTimeout(done, 20));
        }
        return read();
      }
      return Object.assign(draw, { stage });
    }
    // The film as it runs: one picture for each moment, or none.
    function live() {
      const { show, read } = player();
      return time => show(time) && read();
    }
    async function loseContext({ stage }) {
      const canvas = stage.querySelector('canvas'), lost = canvas.getContext('webgl2').getExtension('WEBGL_lose_context');
      const next = name => new Promise(done => canvas.addEventListener(name, done, { once: true }));
      const gone = next('webglcontextlost');
      lost.loseContext();
      await gone;
      const back = next('webglcontextrestored');
      setTimeout(() => lost.restoreContext(), 50);
      await back;
    }
    window.film = { camera, live, loseContext, said, cut: boardEnd, sun: dockSun.map(v => v * width / 1672), width, height };
  });
}

test('the picture never rests between “Telescopes” and the cut to the shipyard', async ({ page }) => {
  await openCamera(page);
  const speeds = await page.evaluate(async () => {
    const { camera, said, cut, width, height } = window.film;
    const draw = camera();
    const luma = (d, i) => .25 * d[i] + .625 * d[i + 1] + .125 * d[i + 2];
    // Points of light must overlap from picture to picture.
    const step = .05, found = [];
    let before = await draw(said.telescopes);
    for (let t = said.telescopes + step; t < cut; t += step) {
      const now = await draw(t);
      // Change over time divided by detail across the frame estimates how
      // far the detail moved. Steam and dust alone hardly register.
      let change = 0, detail = 0;
      for (let y = 1; y < height; y++) for (let x = 1; x < width; x++) {
        const i = 4 * (y * width + x), value = luma(now, i);
        change += Math.abs(value - luma(before, i));
        detail += Math.hypot(value - luma(now, i - 4), value - luma(now, i - 4 * width));
      }
      found.push({ time: +t.toFixed(2), speed: change / detail / step * 1672 / width });
      before = now;
    }
    return found;
  });
  // On a screen that fills forty degrees, ten of 1672 units per second are
  // about fourteen arc minutes per second. Slower than that reads as a still.
  for (const { time, speed } of speeds) expect(speed, `movement at ${time} s`).toBeGreaterThan(10);
});

test('the flight has no jump from “Telescopes” to the cut', async ({ page }) => {
  await openCamera(page);
  const steps = await page.evaluate(async () => {
    const { camera, said, cut } = window.film;
    const draw = camera(), found = [];
    let before = await draw(said.telescopes);
    for (let i = 1; said.telescopes + i / 60 < cut; i++) {
      const now = await draw(said.telescopes + i / 60);
      let change = 0;
      for (let p = 0; p < now.length; p += 4) change += Math.abs(now[p + 1] - before[p + 1]);
      found.push({ time: +(said.telescopes + i / 60).toFixed(3), change: change / (now.length / 4) });
      before = now;
    }
    return found;
  });
  // In one move each picture differs from the last about as much as its
  // neighbours do. The small constant leaves room for rounded pixel values.
  const jumps = steps.filter(({ change }, i) => i > 0 && i < steps.length - 1
    && change > 1.25 * Math.max(steps[i - 1].change, steps[i + 1].change) + .2);
  expect(jumps, 'steps of a sixtieth of a second that stand out').toEqual([]);
});

// Stand two straight rods in the telescope's place, along its own optical
// axis, and see where they point in the film. The axis comes from the main
// mirror as it is built: it is hollow on the side that it looks from. With no
// rod asked for, the photograph shows only its sky.
const rods = `
import { finishes } from './space-telescope-finishes.mjs';
export function spaceTelescope() {
  const optics = modelKit(), outer = [0, 0], inner = [0, 0];
  mirrors(optics);
  const { vertices } = optics.finish();
  for (let i = 0; i < vertices.length; i += 9) {
    const [x, y, z] = vertices.subarray(i, i + 3), r = Math.hypot(x, y);
    if (vertices[i + 6] !== finishes.primary || Math.abs(vertices[i + 5]) < .5) continue;
    const ring = r > 2 ? outer : inner;
    ring[0] += z;
    ring[1]++;
  }
  const forward = Math.sign(outer[0] / outer[1] - inner[0] / inner[1]);
  const kit = modelKit();
  const [side, from, to] = globalThis.rod ?? [];
  if (side) kit.rod([1.8 * side, 1.2 * side, forward * from], [1.8 * side, 1.2 * side, forward * to], .06, finishes.whitePaint);
  const model = kit.finish();
  return { vertices: pack(model.vertices), indices: model.indices };
}`;

// Without a worker the page builds the model itself, where a test can reach it.
async function replaceTelescope(page) {
  await page.route('**/voidbound/model-worker.mjs*', route => route.abort());
  await page.route('**/voidbound/space-telescope-shape.mjs*', async route => {
    const response = await route.fetch();
    const body = (await response.text()).replace('export function spaceTelescope()', 'function telescopeItself()') + rods;
    await route.fulfill({ response, body });
  });
}

test('the telescope turns its back to us and looks at that star', async ({ page }) => {
  await replaceTelescope(page);
  await openCamera(page);
  const aims = await page.evaluate(async () => {
    const { camera, said, width, height } = window.film;
    async function shots(rod, times) {
      globalThis.rod = rod;
      const draw = camera(), pictures = [];
      for (const time of times) pictures.push((await draw(time)).slice());
      return pictures;
    }
    // The paper has left the picture before these moments, the rods leave after.
    const times = [said.enormously - .2, said.enormously + .1, said.enormously + .3];
    const empty = await shots(undefined, times);
    const drawn = {};
    for (const side of [1, -1]) drawn[side] = await shots([side, -2, 6], times);
    const ahead = await shots([-1, 4, 6], times), behind = await shots([-1, 0, 2], times);
    const light = (d, i) => d[i] + d[i + 1] + d[i + 2];
    // The line through everything that a rod changes in the picture.
    function trace(picture, plain) {
      let n = 0, x = 0, y = 0, xx = 0, xy = 0, yy = 0;
      for (let i = 0; i < picture.length; i += 4) {
        const w = Math.abs(light(picture, i) - light(plain, i));
        if (w < 90) continue;
        const px = i / 4 % width, py = Math.floor(i / 4 / width);
        n += w; x += w * px; y += w * py; xx += w * px * px; xy += w * px * py; yy += w * py * py;
      }
      x /= n; y /= n;
      const angle = .5 * Math.atan2(2 * (xy / n - x * y), xx / n - x * x - (yy / n - y * y));
      return { x, y, angle };
    }
    return times.map((time, k) => {
      let peak = 0, star;
      for (let y = 20; y < height * .4; y++) for (let x = 60; x < width * .4; x++) {
        const i = 4 * (y * width + x);
        let sum = 0;
        for (const step of [0, 4, -4, 4 * width, -4 * width]) sum += light(empty[k], i + step);
        if (sum > peak) { peak = sum; star = { x, y }; }
      }
      const a = trace(drawn[1][k], empty[k]), b = trace(drawn[-1][k], empty[k]);
      const cross = Math.sin(b.angle - a.angle);
      const along = ((b.x - a.x) * Math.sin(b.angle) - (b.y - a.y) * Math.cos(b.angle)) / cross;
      const meet = { x: a.x + along * Math.cos(a.angle), y: a.y + along * Math.sin(a.angle) };
      const toStar = p => Math.hypot(p.x - star.x, p.y - star.y);
      return { time, off: toStar(meet), front: toStar(trace(ahead[k], empty[k])), back: toStar(trace(behind[k], empty[k])) };
    });
  });
  for (const { time, off, front, back } of aims) {
    expect.soft(off, `pixels between the star and the point the telescope looks at, ${time} s`).toBeLessThan(6);
    // Lines run away from us towards their vanishing point.
    expect.soft(front, `the front of the telescope is the end nearer to the star, ${time} s`).toBeLessThan(back);
  }
});

test('the telescope has left the frame well before the star’s light returns on “opens”', async ({ page, context }) => {
  const without = await context.newPage();
  await replaceTelescope(without);
  const pictures = [];
  for (const view of [page, without]) {
    await openCamera(view);
    pictures.push(await view.evaluate(async () => {
      const { camera, said } = window.film, draw = camera(), shots = [];
      for (const time of [said.enormously, said.opens - .25]) shots.push(Array.from((await draw(time)).filter((_, i) => i % 4 === 1)));
      return shots;
    }));
  }
  const [during, after] = [0, 1].map(k => {
    const [full, empty] = pictures.map(shots => shots[k]);
    return full.filter((value, i) => Math.abs(value - empty[i]) > 3).length / full.length;
  });
  expect(during, 'share of the picture that the telescope covers while the camera passes').toBeGreaterThan(.1);
  expect(after, 'share of the picture that still shows it').toBeLessThan(.0002);
});

test('the star’s light follows “opens”, “closes” and “that star” without going out or flashing', async ({ page }) => {
  await openCamera(page);
  const result = await page.evaluate(async () => {
    const { camera, said, cut, sun, width, height } = window.film;
    const draw = camera();
    async function light(time) {
      const d = await draw(time);
      const reach = 42;
      let total = 0, core = 0;
      for (let y = Math.max(0, Math.round(sun[1]) - reach); y < Math.min(height, sun[1] + reach); y++) {
        for (let x = Math.round(sun[0]) - reach; x < sun[0] + reach; x++) {
          const i = 4 * (y * width + x), value = Math.max(d[i], d[i + 1], d[i + 2]);
          total += value;
          core = Math.max(core, value);
        }
      }
      // What the nebula behind it adds is the same with and without its light.
      const edge = [];
      for (let x = Math.round(sun[0]) - reach; x < sun[0] + reach; x += 3) {
        const i = 4 * (Math.min(height - 1, Math.round(sun[1]) + reach) * width + x);
        edge.push(Math.max(d[i], d[i + 1], d[i + 2]));
      }
      edge.sort((a, b) => a - b);
      return { total: total - edge[edge.length >> 1] * 4 * reach * reach * .75, core };
    }
    const moments = {
      beforeOpens: said.opens - .03, open: said.closes - .03, closed: said.front,
      thatStar: cut - .02,
    };
    const seen = {};
    for (const [name, time] of Object.entries(moments)) seen[name] = await light(time);
    const curve = [];
    for (let t = said.opens - .3; t < cut; t += .05) curve.push((await light(t)).total);
    return { seen, curve };
  });
  const { beforeOpens, open, closed, thatStar } = result.seen;
  expect(open.total, 'brighter after “opens”').toBeGreaterThan(1.25 * beforeOpens.total);
  expect(closed.total, 'darker after “closes”').toBeLessThan(.8 * open.total);
  expect(thatStar.total, 'bright again on “that star”').toBeGreaterThan(1.25 * closed.total);
  for (const { core } of [beforeOpens, closed]) expect(core, 'the star never goes out').toBeGreaterThan(170);
  // Two opposing changes make one flash. Count every swing of a tenth of
  // the full light within any second.
  const full = Math.max(...result.curve), low = Math.min(...result.curve), swings = [];
  let extreme = result.curve[0], direction = 0;
  result.curve.forEach((value, i) => {
    if (direction >= 0 && value < extreme - .1 * (full - low) || direction <= 0 && value > extreme + .1 * (full - low)) {
      direction = Math.sign(value - extreme);
      swings.push(i * .05);
      extreme = value;
    } else if (direction * (value - extreme) > 0) extreme = value;
  });
  for (const at of swings) {
    expect(swings.filter(other => other >= at && other < at + 1).length, 'fewer than three flashes a second').toBeLessThan(6);
  }
});

test('seeking to a moment shows the same picture as playing up to it', async ({ page }) => {
  await openCamera(page);
  const differences = await page.evaluate(async () => {
    const { camera, said, cut } = window.film;
    const playing = camera();
    const targets = [said.something - 1.5, said.something + .5, said.opens + .2, cut - .1];
    const played = [];
    let next = 0;
    // Start among the newspapers, so that the photograph is made on the way,
    // and no faster than a screen shows it.
    for (let t = 4; next < targets.length; t += .025) {
      await new Promise(requestAnimationFrame);
      if (t >= targets[next]) played.push((await playing(targets[next++])).slice());
      else await playing(t);
    }
    const worst = [];
    async function compare(seek, order) {
      for (const i of order) {
        const picture = await seek(targets[i]);
        worst.push(picture.reduce((most, value, p) => Math.max(most, Math.abs(value - played[i][p])), 0));
      }
    }
    // Arrive from after the moment, and in a camera that has drawn nothing.
    await compare(playing, [3, 0, 2, 1]);
    await compare(camera(), [0, 3, 1, 2]);
    // Replay: the film has been elsewhere and gave its pictures back.
    await playing(20, 'lost');
    await compare(playing, [0, 2]);
    return worst;
  });
  // Each camera makes its own photograph, 48 exposures added up in half
  // precision, and rounds again when it turns light into eight bits. Single
  // pixels may differ by 2 of 255, which nobody can see. A picture that
  // depended on how the film got there would differ by far more.
  expect(differences.filter(difference => difference > 2), `largest differences ${differences}`).toEqual([]);
});

test('a model that comes late appears softly in the running film', async ({ page }) => {
  let deliver;
  const late = new Promise(resolve => { deliver = resolve; });
  await page.exposeFunction('deliver', () => deliver());
  let held = false;
  await page.route('**/voidbound/model-worker.mjs*', async route => {
    if (held) await late;
    await route.continue();
  });
  await openCamera(page);
  await page.exposeFunction('holdWorker', () => { held = true; });
  const result = await page.evaluate(async () => {
    const { camera, live } = window.film;
    const punctual = camera();
    let last;
    const times = Array.from({ length: 420 }, (_, i) => 9.6 + i / 400);
    await punctual(9.6);
    await window.holdWorker();
    const film = live();
    let refused = 0;
    // The images of the shot come first. From then on the film may not stop.
    while (!film(7)) await new Promise(done => setTimeout(done, 20));
    const began = performance.now();
    // Hold it for longer than any other model may take. The film runs on and
    // does not build the telescope itself, which would stop it.
    for (let t = 7; t < 9.6; t = Math.min(t + 1 / 60, 7 + 2.6 * (performance.now() - began) / 12000)) {
      await new Promise(requestAnimationFrame);
      if (!film(t)) refused++;
    }
    void window.deliver();
    const apart = [];
    for (const t of times) {
      await new Promise(requestAnimationFrame);
      const picture = film(t);
      if (!picture) { refused++; continue; }
      const wanted = await punctual(t);
      let sum = 0, most = 0;
      for (let i = 1; i < wanted.length; i += 4) {
        const d = Math.abs(picture[i] - wanted[i]);
        sum += d;
        most = Math.max(most, d);
      }
      apart.push(sum / (wanted.length / 4));
      last = most;
      if (most <= 1 && apart.length > 5) break;
    }
    return { refused, apart, last };
  });
  expect(result.refused, 'pictures that the running film left out').toBe(0);
  const missing = result.apart[0];
  expect(missing, 'the telescope is not there yet').toBeGreaterThan(.5);
  expect(result.last, 'the finished picture is the punctual one').toBeLessThanOrEqual(1);
  const steps = result.apart.slice(1).map((value, i) => Math.abs(value - result.apart[i]));
  expect(Math.max(...steps), 'share of the telescope that appears between two pictures').toBeLessThan(.1 * missing);
});

test('a jump to the photograph does not wait for ever for its telescope', async ({ page }) => {
  let deliver;
  const late = new Promise(resolve => { deliver = resolve; });
  await page.route('**/voidbound/model-worker.mjs*', async route => {
    await late;
    await route.continue();
  });
  await page.exposeFunction('deliver', () => deliver());
  await openCamera(page);
  const { early, end } = await page.evaluate(async () => {
    const { camera, said } = window.film;
    const draw = camera(), time = said.enormously;
    const brightest = picture => picture.filter((value, i) => i % 4 === 1 && value > 90).length / (picture.length / 4);
    const early = brightest(await draw(time));
    void window.deliver();
    let end = early;
    for (let i = 0; i < 600 && end < early + .05; i++) {
      await new Promise(requestAnimationFrame);
      end = brightest(await draw(time));
    }
    return { early, end };
  });
  expect(end, 'the telescope arrives in the resting picture').toBeGreaterThan(early + .05);
});

test('the photograph survives a lost graphics context', async ({ page }) => {
  await openCamera(page);
  const changed = await page.evaluate(async () => {
    const { camera, said, loseContext, width } = window.film;
    const draw = camera();
    const before = (await draw(said.something)).slice();
    await loseContext(draw);
    const after = await draw(said.something);
    const points = new Set();
    after.forEach((value, i) => { if (Math.abs(value - before[i]) > 1) points.add(i >> 2); });
    return { points: points.size, of: after.length / 4, first: [...points].slice(0, 3).map(i => [i % width, i / width | 0]) };
  });
  // Even two cameras side by side can round a point or two of the half million
  // differently. A part that did not come back changes thousands.
  expect(changed.points, `points that changed, first ${JSON.stringify(changed.first)}`).toBeLessThan(changed.of / 20000);
});

test('a device that cannot add up light in float textures shows the same telescope', async ({ page }) => {
  await openCamera(page);
  const { differs, covered } = await page.evaluate(async () => {
    const { camera, said } = window.film;
    const fine = (await camera()(said.enormously)).slice();
    const ask = WebGL2RenderingContext.prototype.getExtension;
    WebGL2RenderingContext.prototype.getExtension = function (name) {
      return name.startsWith('EXT_color_buffer') ? null : ask.call(this, name);
    };
    const plain = await camera()(said.enormously);
    let sum = 0, bright = 0;
    for (let i = 1; i < fine.length; i += 4) {
      sum += Math.abs(fine[i] - plain[i]);
      if (plain[i] > 90) bright++;
    }
    return { differs: sum / (fine.length / 4), covered: bright / (fine.length / 4) };
  });
  expect(covered, 'share of the picture in sunlight').toBeGreaterThan(.05);
  expect(differs, 'mean difference of 255').toBeLessThan(3);
});

// Seek the real player, with its crop for this window, to a voice time.
async function showMoment(page, time) {
  await page.evaluate(async time => {
    const { project } = await import('/js/voidbound/motion.mjs');
    const { prologue } = await import('/js/voidbound/narrative.mjs');
    const { sceneTime, timing } = await import('/js/voidbound/edit.mjs');
    await new Promise(ready => project(prologue.find(shot => shot.id === 'shipyard'), {
      paused: true, ready, remaining: () => Infinity,
      seconds: () => sceneTime('shipyard', time + timing('shipyard').lead / 1000), voiceTime: () => time,
    }));
    await Promise.all(document.getAnimations().filter(a => a.effect.getTiming().iterations === 1)
      .map(a => a.finished.catch(() => {})));
  }, time);
}

// The middle of the light of the brightest point in the left half above
// the captions, in shares of the window.
async function brightestPoint(page) {
  const picture = (await page.screenshot()).toString('base64');
  return page.evaluate(async source => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + source;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d');
    // Average over a point's size so that no single small star competes.
    ctx.filter = `blur(${Math.max(1, image.width / 420)}px)`;
    ctx.drawImage(image, 0, 0);
    const { data } = ctx.getImageData(0, 0, image.width, image.height);
    let peak = 0, sum = 0, x = 0, y = 0;
    const each = visit => {
      for (let row = 0; row < image.height * .55; row++) for (let column = 0; column < image.width * .5; column++) {
        const i = 4 * (row * image.width + column);
        visit(data[i] + data[i + 1] + data[i + 2], column, row);
      }
    };
    each(value => { peak = Math.max(peak, value); });
    each((value, column, row) => {
      const weight = Math.max(0, value - .94 * peak);
      sum += weight;
      x += weight * column;
      y += weight * row;
    });
    return { x: x / sum, y: y / sum, unit: image.width / 1672 };
  }, picture);
}

for (const [name, width, height] of [['wide', 1720, 720], ['16:9', 1280, 720], ['square', 900, 900], ['phone', 375, 812]]) {
  test(`that star gives its place to the Sun in a ${name} window`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/games/stargazer/');
    await page.getByRole('button', { name: 'Read silently' }).click();
    await page.getByRole('button', { name: 'Next scene' }).click();
    // Compare pictures only: hide Sophia, captions, titles, controls and shades.
    await page.addStyleTag({ content: '.opening > :not(.orbital-view) { visibility: hidden !important; } .opening::after { display: none !important; }' });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const cut = await page.evaluate(async () => (await import('/js/voidbound/reaction-cues.mjs')).boardEnd);
    await showMoment(page, cut - .02);
    const star = await brightestPoint(page);
    await showMoment(page, cut + .02);
    const sun = await brightestPoint(page);
    // Less than the Sun's own glare: the eye need not search after the cut.
    expect(Math.hypot(star.x - sun.x, star.y - sun.y)).toBeLessThan(Math.max(4, 14 * star.unit));
  });
}
