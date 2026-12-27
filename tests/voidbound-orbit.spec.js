const { test, expect } = require('@playwright/test');
const { chromiumLaunchOptions } = require('../scripts/chromium-launch-options');

// The view through the bridge window: the ringed planet and the planet below.
test.use({
  viewport: { width: 1728, height: 972 },
  reducedMotion: 'reduce',
  launchOptions: { ...chromiumLaunchOptions(), args: ['--mute-audio', ...(process.platform === 'darwin'
    ? ['--enable-gpu', '--use-angle=metal'] : ['--enable-unsafe-swiftshader'])] },
});

test.beforeEach(async ({ page }) => {
  test.slow();
  await page.goto('/games/stargazer/');
  await page.evaluate(async () => {
    const { createVista } = await import('/js/voidbound/vista.mjs');
    // A camera on the bridge. WIDTH fixes the size of the film, without it
    // the film fits the page and adapts to the computer. LOOK returns the
    // brightness by place in the 1600 x 900 frame, measured from the top.
    window.bridgeCamera = (width, options) => {
      const stage = document.createElement('div');
      const paint = createVista(() => {}, width, options);
      const copy = document.createElement('canvas');
      const canvas = () => stage.querySelector('canvas');
      const draw = (time, count) => paint(stage, 'bridge', time, count);
      const look = async (time, count) => {
        const start = performance.now();
        while (!draw(time, count)) {
          if (paint.needsFallback() || performance.now() - start > 40000) throw new Error('Nothing to look at');
          await new Promise(resolve => setTimeout(resolve, 5));
        }
        const gpu = canvas();
        copy.width = gpu.width;
        copy.height = gpu.height;
        const ctx = copy.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(gpu, 0, 0);
        const { data } = ctx.getImageData(0, 0, copy.width, copy.height);
        const light = (x, y) => {
          const i = 4 * (Math.round(y) * copy.width + Math.round(x));
          return .2126 * data[i] + .7152 * data[i+1] + .0722 * data[i+2];
        };
        return { width: copy.width, scale: copy.width / 1600, data: data.slice(), light };
      };
      const camera = { stage, draw, look, canvas };
      // Held by the page: nobody else holds a canvas outside the document while
      // its graphics card is away, and the browser may clear it away.
      (window.cameras ??= []).push(camera);
      return camera;
    };
    // Where the ringed planet stands after so many seconds: its middle, the
    // radius of its disc and the slant of its rings.
    window.ringedPlanet = time => ({ x: 603 + 23*Math.sin(time*.041), y: 900 - 681 - 9*Math.sin(time*.064), radius: 86, slant: .287, tilt: 6.13 });
  });
});

// Steps of brightness from one pixel to the next, in a part of the frame.
const detail = ({ page }, args) => page.evaluate(async ({ film, box, time, late }) => {
  const camera = window.orbitCamera ??= window.bridgeCamera(film);
  if (!film) document.body.append(camera.stage);
  if (late) {
    // Simulate a device limited by the main lighting pass, the first full
    // 16:9 viewport. The star's translated viewport is clipped to a small
    // crop and the final display pass costs the same at every light scale.
    const gl = camera.canvas().getContext('webgl2');
    const { viewport } = gl;
    let pixels, full;
    gl.viewport = (x, y, width, height) => {
      if (x === 0 && y === 0 && width * 9 === height * 16) pixels ??= width * height;
      viewport.call(gl, x, y, width, height);
    };
    try {
      for (let i = 0; i < 120; i++) {
        await window.wait(full ? 5 + 60*pixels/full : 65);
        pixels = undefined;
        camera.draw(time);
        if (!pixels) throw new Error(`No lighting pass in frame ${i}`);
        full ??= pixels;
      }
    } finally {
      delete gl.viewport;
    }
  }
  const { scale, light } = await camera.look(time);
  camera.stage.remove();
  let change = 0, energy = 0;
  for (let y = Math.round(box.top*scale); y < box.bottom*scale; y++) for (let x = Math.round(box.left*scale); x < box.right*scale; x++) {
    const step = light(x+1, y) - light(x, y);
    change += Math.abs(step);
    energy += step*step;
  }
  return energy / change;
}, args);

for (const { part, box } of [
  // The left edge of the disc and the ring behind it.
  { part: 'the edge of the ringed planet', box: { left: 505, right: 560, top: 180, bottom: 270 } },
  { part: 'the pattern of the clouds', box: { left: 1230, right: 1480, top: 440, bottom: 520 } },
]) test(`${part} stays as sharp when the computer misses frames`, async ({ page }) => {
  const quick = await detail({ page }, { box, time: 6 });
  await page.clock.install();
  await page.exposeFunction('wait', ms => page.clock.fastForward(ms));
  await page.clock.pauseAt(new Date(Date.now() + 60000));
  const slow = await detail({ page }, { box, time: 6, late: true });
  expect(quick).toBeGreaterThan(5);
  expect(slow).toBeGreaterThan(quick * .95);
});

for (const width of [1728, 3456]) test(`the gap in the ring is one dark line at ${width} px`, async ({ page }) => {
  const open = await page.evaluate(async width => {
    const { scale, light } = await window.bridgeCamera(width, { windowOnly: true }).look(6);
    const { x, y, radius, slant, tilt } = window.ringedPlanet(6);
    // Across the night of the planet, where the ring is narrowest. Farther
    // left it lies in the shadow of the planet, farther right the day shines
    // through the gap.
    const at = (orbit, turn) => {
      const along = orbit * Math.cos(turn), down = orbit * Math.sin(turn) / tilt;
      return light((x + radius*(along*Math.cos(slant) + down*Math.sin(slant)))*scale,
        (y + radius*(down*Math.cos(slant) - along*Math.sin(slant)))*scale);
    };
    const places = [];
    for (let turn = 1.15; turn < 1.45; turn += .002) {
      const between = [], inside = [], outside = [];
      for (let orbit = 1.74; orbit <= 1.9; orbit += .01) between.push(at(orbit, turn));
      for (let orbit = 1.55; orbit <= 1.72; orbit += .01) inside.push(at(orbit, turn));
      for (let orbit = 1.94; orbit <= 2.14; orbit += .01) outside.push(at(orbit, turn));
      const mean = values => values.reduce((a, b) => a + b, 0) / values.length;
      // Here and there the rubble beside the gap is thin itself.
      places.push(Math.min(...between) / Math.max(mean(inside), mean(outside)));
    }
    return places;
  }, width);
  expect(open.length).toBeGreaterThan(100);
  // Nowhere does ice bridge the gap.
  expect(Math.max(...open)).toBeLessThan(.96);
});

for (const width of [960, 1728]) test(`the lanes of the ring do not break into dots at ${width} px`, async ({ page }) => {
  // How far each place in front of the planet's night stands out from the
  // two beside it on the same lane, in steps of brightness.
  const dots = await page.evaluate(async width => {
    const { scale, light } = await window.bridgeCamera(width, { windowOnly: true }).look(8);
    const { x, y, radius, slant, tilt } = window.ringedPlanet(8);
    let sum = 0, count = 0;
    for (let orbit = 1.4; orbit < 2.15; orbit += .02) {
      if (orbit > 1.72 && orbit < 1.94) continue;
      const lane = [];
      for (let across = .1; across < .75; across += 2 / (radius*scale)) {
        const down = Math.sqrt(orbit*orbit - across*across) / tilt;
        lane.push(light((x + radius*(across*Math.cos(slant) + down*Math.sin(slant)))*scale,
          (y + radius*(down*Math.cos(slant) - across*Math.sin(slant)))*scale));
      }
      for (let i = 1; i < lane.length-1; i++) {
        sum += Math.abs(lane[i] - (lane[i-1] + lane[i+1])/2);
        count++;
      }
    }
    return sum / count;
  }, width);
  // Lit dust and single stones lie in the lanes.
  expect(dots).toBeLessThan(4.7);
});

test('the clouds have shapes as small as a pixel of a large screen', async ({ page }) => {
  // How much of the contrast is lost when each block of 2 x 2 pixels is one.
  const fine = await page.evaluate(async () => {
    const { scale, light } = await window.bridgeCamera(3456, { windowOnly: true }).look(6);
    const share = (left, top, right, bottom) => {
      let within = 0, all = 0, sum = 0, count = 0;
      const blocks = [];
      for (let y = Math.round(top*scale); y < bottom*scale; y += 2) for (let x = Math.round(left*scale); x < right*scale; x += 2) {
        const four = [light(x, y), light(x+1, y), light(x, y+1), light(x+1, y+1)];
        const mean = four.reduce((a, b) => a + b) / 4;
        for (const value of four) within += (value-mean)**2;
        blocks.push(mean);
        sum += mean;
        count++;
      }
      for (const mean of blocks) all += 4*(mean-sum/count)**2;
      return within / all;
    };
    return { near: share(1300, 480, 1560, 560), middle: share(700, 420, 900, 470) };
  });
  // Most of the contrast is that of large banks before a clear sea.
  expect(fine.near).toBeGreaterThan(.02);
  expect(fine.middle).toBeGreaterThan(.02);
});

test('clouds, sea and rings do not flicker', async ({ page }) => {
  // The same moments drawn four times as fine are what a perfect camera
  // sees. What changes only in the coarse picture is flicker.
  const share = await page.evaluate(async () => {
    const width = 640, factor = 4, parts = { rings: [440, 160, 760, 300], horizon: [200, 330, 900, 470], clouds: [900, 330, 1560, 560] };
    const coarse = window.bridgeCamera(width, { windowOnly: true }), fine = window.bridgeCamera(width*factor, { windowOnly: true });
    const result = {}, before = {};
    for (let frame = 0; frame < 6; frame++) {
      const time = 8 + frame/60, a = await coarse.look(time), b = await fine.look(time);
      for (const [name, [left, top, right, bottom]] of Object.entries(parts)) {
        const error = [], s = width/1600;
        for (let y = Math.round(top*s); y < bottom*s; y++) for (let x = Math.round(left*s); x < right*s; x++) {
          let sum = 0;
          for (let j = 0; j < factor; j++) for (let i = 0; i < factor; i++) sum += b.light(factor*x+i, factor*y+j);
          error.push(a.light(x, y) - sum/factor**2);
        }
        result[name] ??= error.map(() => 0);
        before[name]?.forEach((last, i) => { result[name][i] += Math.abs(error[i]-last)/5; });
        before[name] = error;
      }
    }
    return Object.fromEntries(Object.entries(result).map(([name, jitter]) => [name, jitter.filter(value => value > 6).length / jitter.length]));
  });
  for (const [part, pixels] of Object.entries(share)) expect(pixels, part).toBeLessThan(.01);
});

test('the cracks of the ringed planet glow on while the collector dims the star', async ({ page }) => {
  const kept = await page.evaluate(async () => {
    const { look } = window.bridgeCamera(1728, { windowOnly: true });
    const open = await look(6, 0), closed = await look(6, 1);
    const { x, y, radius } = window.ringedPlanet(6);
    const cracks = [0, 0], rock = [0, 0];
    for (let j = -1; j <= 1; j += .01) for (let i = -1; i <= 1; i += .01) {
      if (Math.hypot(i, j) > .97) continue;
      const at = 4 * (Math.round((y + radius*j)*open.scale) * open.width + Math.round((x + radius*i)*open.scale));
      const [red, green, blue] = open.data.subarray(at, at+3);
      // The cracks are orange, the sunlit rock and the ring are pale.
      const group = red > 140 && blue < .3*red ? cracks : red > 90 && blue > .4*red && green > .6*red ? rock : null;
      if (!group) continue;
      group[0] += red;
      group[1] += closed.data[at];
    }
    return { cracks: cracks[1] / cracks[0], rock: rock[1] / rock[0] };
  });
  // The crust between the finest cracks has its light from the star.
  expect(kept.cracks).toBeGreaterThan(.78);
  expect(kept.rock).toBeLessThan(.75);
});

test('every window of the ship shows the same clouds and the same ringed planet', async ({ page }) => {
  const agreement = await page.evaluate(async () => {
    const bridge = await window.bridgeCamera(960).look(9), pane = await window.bridgeCamera(960, { windowOnly: true }).look(9);
    const alike = (left, top, right, bottom) => {
      const pairs = [];
      for (let y = Math.round(top*.6); y < bottom*.6; y++) for (let x = Math.round(left*.6); x < right*.6; x++) pairs.push([bridge.light(x, y), pane.light(x, y)]);
      const mean = k => pairs.reduce((sum, pair) => sum + pair[k], 0) / pairs.length;
      const a = mean(0), b = mean(1);
      let ab = 0, aa = 0, bb = 0;
      for (const [p, q] of pairs) { ab += (p-a)*(q-b); aa += (p-a)**2; bb += (q-b)**2; }
      return ab / Math.sqrt(aa*bb);
    };
    return { clouds: alike(1100, 330, 1500, 520), ringed: alike(520, 150, 700, 300) };
  });
  expect(agreement.clouds).toBeGreaterThan(.97);
  expect(agreement.ringed).toBeGreaterThan(.9);
});

test('the view is the same after a jump in time and after the graphics card drops it', async ({ page }) => {
  const changes = await page.evaluate(async () => {
    const playing = window.bridgeCamera(960), jumping = window.bridgeCamera(960);
    for (const time of [7.9, 8, 8.1]) await playing.look(time);
    const played = await playing.look(8.2);
    await jumping.look(20);
    const most = other => played.data.reduce((max, value, i) => Math.max(max, Math.abs(value - other.data[i])), 0);
    const jumped = most(await jumping.look(8.2));
    const card = playing.canvas().getContext('webgl2').getExtension('WEBGL_lose_context');
    const event = name => new Promise(resolve => playing.canvas().addEventListener(name, resolve, { once: true }));
    const lost = event('webglcontextlost');
    card.loseContext();
    await lost;
    const back = event('webglcontextrestored');
    setTimeout(() => card.restoreContext(), 20);
    await back;
    return { jumped, restored: most(await playing.look(8.2)) };
  });
  expect(changes).toEqual({ jumped: 0, restored: 0 });
});

test('no field of small clouds faces its own mirror image', async ({ page }) => {
  // An even sky instead of the banks, fronts and the storm. What is left are
  // the small forms that the page paints itself.
  const evenGrey = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAE0lEQVR4nGO0sbFhgAEmOAsvBwAkLAC8sO/iqwAAAABJRU5ErkJggg==', 'base64');
  await page.route('**/{clouds,cyclone}.webp*', route => route.fulfill({ contentType: 'image/png', body: evenGrey }));
  const likeness = await page.evaluate(async () => {
    const unit = v => v.map(x => x / Math.hypot(...v));
    const cross = (a, b) => [a[1]*b[2] - a[2]*b[1], a[2]*b[0] - a[0]*b[2], a[0]*b[1] - a[1]*b[0]];
    // The globe below, by its horizon and its height in the picture.
    const lens = 1260, tangent = .144, radius = Math.sqrt(1 - tangent**2);
    const forward = unit([230, 177, lens]), down = unit(cross([1, .187, 0], forward)), east = cross(forward, down);
    // Seen straight from above, with the wind along the rows.
    const across = 520, along = 320, step = .004, wind = .19, soft = 7;
    const fromAbove = ({ light, scale }) => Array.from({ length: along + 2*soft }, (_, j) => Array.from({ length: across + 2*soft }, (_, i) => {
      const u = (i - across/2)*step, v = (j - along/2)*step;
      const x = -.2 + Math.cos(wind)*u + Math.sin(wind)*v, y = -12 - Math.sin(wind)*u + Math.cos(wind)*v;
      const deep = Math.sqrt(1 - (x*x + y*y)/1e4);
      const ray = [0, 1, 2].map(k => forward[k]*tangent + down[k]*radius*(1 - deep) + radius*(east[k]*x + forward[k]*y)/100);
      return light((800 + lens*ray[0]/ray[2])*scale, (450 - lens*ray[1]/ray[2])*scale);
    }));
    // The best likeness of the two sides of any axis, in any band across it.
    const mirrored = (rows, columns, value) => {
      const band = 80, reach = 40;
      let best = 0;
      for (let top = 0; top + band <= rows; top += band/2) for (let axis = reach; axis < columns - reach; axis++) {
        let across = 0, left = 0, right = 0;
        for (let j = top; j < top + band; j += 2) for (let away = 1; away <= reach; away++) {
          const a = value(j, axis - away), b = value(j, axis + away);
          across += a*b;
          left += a*a;
          right += b*b;
        }
        best = Math.max(best, across / Math.sqrt(left*right));
      }
      return best;
    };
    const { look } = window.bridgeCamera(3456, { windowOnly: true });
    const result = [];
    // The clouds drift, so another part of them is in view each time.
    for (const time of [6, 120]) {
      const map = fromAbove(await look(time));
      // Without the slow change of the light only the clouds count.
      const clouds = Array.from({ length: along }, (_, j) => Array.from({ length: across }, (_, i) => {
        let sum = 0;
        for (let b = 0; b <= 2*soft; b++) for (let a = 0; a <= 2*soft; a++) sum += map[j+b][i+a];
        return map[j+soft][i+soft] - sum / (2*soft + 1)**2;
      }));
      result.push(mirrored(along, across, (j, i) => clouds[j][i]), mirrored(across, along, (i, j) => clouds[j][i]));
    }
    return result;
  });
  for (const value of likeness) expect(value).toBeLessThan(.35);
});

test.describe('on a phone', () => {
  // Wide enough that the picture can still get smaller.
  test.use({ viewport: { width: 760, height: 1100 } });
  test('the view is drawn coarser when the phone misses frames', async ({ page }) => {
    const box = { left: 640, right: 800, top: 420, bottom: 500 };
    const quick = await detail({ page }, { box, time: 6 });
    await page.clock.install();
    await page.exposeFunction('wait', ms => page.clock.fastForward(ms));
    await page.clock.pauseAt(new Date(Date.now() + 60000));
    const slow = await detail({ page }, { box, time: 6, late: true });
    expect(quick).toBeGreaterThan(5);
    expect(slow).toBeLessThan(quick * .9);
  });
});
