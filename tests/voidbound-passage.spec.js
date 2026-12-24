const { createServer } = require('node:http');
const { test, expect } = require('@playwright/test');
const { graphicsLaunchOptions } = require('../scripts/chromium-launch-options');
const { installAreaFlashScreen, flashesAllowed } = require('./helpers/area-flash');

// What a viewer sees of the jump, read from the finished picture of the film
// at moments of the pilot's count.
test.use({ launchOptions: graphicsLaunchOptions() });

const width = 960, height = 540;

test.beforeEach(async ({ page }) => {
  await page.goto('/games/stargazer/');
  test.skip(!await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')),
    'The still player shows no moving passage.');
  await page.evaluate(async ({ width, height }) => {
    const { createVista } = await import('/js/voidbound/vista.mjs');
    const { sceneTime, timing } = await import('/js/voidbound/edit.mjs');
    const marks = await import('/js/voidbound/flight-clock.mjs');
    const paint = createVista(() => {}, width);
    const host = document.createElement('div');
    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const linear = Float32Array.from({ length: 256 }, (_, v) =>
      v <= 10 ? v / 3294.6 : ((v / 255 + .055) / 1.055) ** 2.4);
    async function draw(voice) {
      const seconds = sceneTime('crossing', timing('crossing').lead / 1000 + voice);
      while (!paint(host, 'jump', seconds)) {
        if (paint.needsFallback()) throw new Error('Could not render the jump');
        await new Promise(requestAnimationFrame);
      }
      ctx.drawImage(host.querySelector('canvas'), 0, 0, width, height);
      return ctx;
    }
    // Mean relative luminance and mean colour of a part of the picture.
    function measure(x = 0, y = 0, w = width, h = height) {
      const { data } = ctx.getImageData(x, y, w, h);
      let light = 0, red = 0, blue = 0;
      for (let i = 0; i < data.length; i += 4) {
        light += .2126 * linear[data[i]] + .7152 * linear[data[i+1]] + .0722 * linear[data[i+2]];
        red += data[i];
        blue += data[i+2];
      }
      const n = data.length / 4;
      return { light: light/n, red: red/n, blue: blue/n };
    }
    function gray() {
      const { data } = ctx.getImageData(0, 0, width, height);
      return Float32Array.from({ length: width*height }, (_, i) => (data[4*i] + data[4*i+1] + data[4*i+2]) / 3);
    }
    // The pilot's count from 1 to 12, on the clock of the voices.
    const count = n => marks.collapseStart - 12 + n;
    // Where the edge of the bubble runs, and which way is out: the shader of
    // the sky with another last step.
    async function edgeOfBubble(voice, width, height) {
      const { jumpShader } = await import('/js/voidbound/vortex.mjs');
      const { jumpTime } = await import('/js/voidbound/flight-time.mjs');
      const { compile } = await import('/js/voidbound/shader-program.mjs');
      const time = jumpTime(sceneTime('crossing', timing('crossing').lead / 1000 + voice));
      const gl = Object.assign(document.createElement('canvas'), { width, height }).getContext('webgl2');
      const pass = compile(gl, jumpShader.slice(0, jumpShader.lastIndexOf('void main()')) + `void main() {
        vec3 edge = bubbleEdge(vec2(uv.x,1.-uv.y)*vec2(1672.,941.),time);
        float slope = length(edge.yz), away = (edge.x-1.)/slope;
        color = vec4(abs(away) < .9 ? 1. : 0.,.5+.5*edge.yz/slope,1.);
      }`);
      gl.useProgram(pass.program);
      gl.uniform1f(gl.getUniformLocation(pass.program, 'time'), time);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const pixels = new Uint8Array(4 * width * height), points = [];
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      for (let i = 0; i < width * height; i++) {
        if (!pixels[4*i]) continue;
        points.push({ x: i % width, y: height-1-Math.floor(i / width), ux: pixels[4*i+1]/127.5-1, uy: pixels[4*i+2]/127.5-1 });
      }
      return points;
    }
    window.film = { draw, measure, gray, count, marks, ctx, linear, edgeOfBubble };
  }, { width, height });
});

test('the walls stream past, and the near ones pass faster than the far ones', async ({ page }) => {
  const speed = await page.evaluate(({ width, height }) => {
    const { draw, gray, count } = window.film;
    // The course of the ship meets the picture here.
    const goal = [1392/1672*width, 283/941*height];
    // Follow small patches along the line that leads away from this point.
    function outward(a, b, distance) {
      const steps = [];
      for (let k = 0; k < 24; k++) {
        const angle = 2*Math.PI*k/24, ux = Math.cos(angle), uy = Math.sin(angle);
        const px = goal[0]+ux*distance, py = goal[1]+uy*distance;
        if (px < 60 || px > width-60 || py < 60 || py > height-60) continue;
        // The hull and its jets cross the picture to the left of the goal.
        if (Math.abs(py-190) < 80 && px < goal[0]) continue;
        let best = Infinity, step = 0;
        for (let s = -24; s <= 36; s++) {
          let error = 0;
          for (let v = -18; v <= 18; v += 2) for (let u = -18; u <= 18; u += 2) {
            const from = Math.round(py+v)*width+Math.round(px+u);
            const to = Math.round(py+v+uy*s)*width+Math.round(px+u+ux*s);
            error += Math.abs(a[from]-b[to]);
          }
          if (error < best) { best = error; step = s; }
        }
        steps.push(step);
      }
      return steps.sort((x, y) => x-y)[steps.length >> 1];
    }
    return (async () => {
      const near = [], far = [];
      for (const n of [2, 5, 8, 10]) {
        await draw(count(n));
        const before = gray();
        await draw(count(n)+.1);
        const after = gray();
        far.push(outward(before, after, 100));
        near.push(outward(before, after, 330));
      }
      const mean = list => list.reduce((x, y) => x+y)/list.length;
      return { near: mean(near), far: mean(far) };
    })();
  }, { width, height });
  expect(speed.far, 'the far walls come towards the viewer').toBeGreaterThanOrEqual(0);
  expect(speed.near, 'a near wall moves visibly within a tenth of a second').toBeGreaterThan(4);
  expect(speed.near, 'parallax').toBeGreaterThan(2*speed.far);
});

test('the light of the passage builds up from “four” to “eleven” and is gone after “twelve”', async ({ page }) => {
  const light = await page.evaluate(async () => {
    const { draw, measure, count, marks } = window.film;
    // A cloud that passes must not decide the comparison.
    async function around(n) {
      let sum = 0;
      for (const offset of [-.4, -.2, 0, .2, .4]) { await draw(count(n)+offset); sum += measure().light/5; }
      return sum;
    }
    const result = { two: await around(2), four: await around(4), eight: await around(8), eleven: await around(11) };
    await draw(marks.fieldOff+.1);
    result.after = measure().light;
    return result;
  });
  expect(light.two, 'the walls are there from the start').toBeGreaterThan(.05);
  expect(light.eight).toBeGreaterThan(light.four);
  expect(light.eleven, 'the strain shows').toBeGreaterThan(1.4*light.four);
  expect(light.after, 'dark space after the collapse').toBeLessThan(.25*light.eleven);
});

test('the passage never grows darker again while the pilot counts', async ({ page }) => {
  const light = await page.evaluate(async () => {
    const { draw, measure, count } = window.film;
    const steps = [];
    for (const n of [2, 3, 4, 5, 6, 7, 8, 9, 9.5, 10, 10.5, 11, 11.25, 11.5, 11.75, 11.95]) {
      await draw(count(n));
      steps.push({ n, light: measure().light });
    }
    return steps;
  });
  let brightest = 0;
  for (const { n, light: value } of light) {
    // The eye does not see a step of less than a twentieth in moving clouds.
    expect(value, `at ${n}`).toBeGreaterThan(.95*brightest);
    brightest = Math.max(brightest, value);
  }
});

test('no dark outline is drawn around the ship', async ({ page }) => {
  const longest = await page.evaluate(async ({ width }) => {
    const { draw, gray, count } = window.film;
    const runs = [];
    for (const n of [2, 4, 6, 9]) {
      await draw(count(n));
      const picture = gray();
      const at = (x, y) => picture[Math.round(y)*width+Math.round(x)];
      // Walk out from the ship in all directions and note each narrow dark
      // gap between brighter neighbours. Gaps between clouds are short. An
      // outline continues from one direction to the next.
      const directions = 240;
      let before = [], best = 0;
      for (let k = 0; k < 2*directions; k++) {
        const ux = Math.cos(2*Math.PI*k/directions), uy = Math.sin(2*Math.PI*k/directions);
        const gaps = [];
        for (let r = 90; r < 300; r++) {
          const x = 610+ux*r, y = 200+uy*r;
          if (x < 8 || x > width-9 || y < 8 || y > 531) break;
          const beside = Math.min(at(x-6*ux, y-6*uy), at(x+6*ux, y+6*uy));
          if (at(x, y) > .8*beside || beside < 14) continue;
          const run = 1+Math.max(0, ...before.filter(g => Math.abs(g.r-r) <= 4).map(g => g.run));
          gaps.push({ r, run });
          best = Math.max(best, run);
        }
        before = gaps;
      }
      runs.push(best/directions);
    }
    return runs;
  }, { width });
  for (const run of longest) expect(run, 'part of a full turn').toBeLessThan(.2);
});

test('the clouds keep their detail across the edge of the bubble', async ({ page }) => {
  // The shader tells where the edge runs. The rest is read from the picture:
  // how much neighbouring pixels differ along the edge, in the clouds just
  // outside it compared with those just inside. At this width the detail is
  // about as fine as on a laptop's screen.
  const share = await page.evaluate(async size => {
    const { createVista } = await import('/js/voidbound/vista.mjs');
    const { sceneTime, timing } = await import('/js/voidbound/edit.mjs');
    const { count, edgeOfBubble } = window.film;
    const [w, h] = size, host = document.createElement('div'), paint = createVista(() => {}, w);
    const ctx = Object.assign(document.createElement('canvas'), { width: w, height: h })
      .getContext('2d', { willReadFrequently: true });
    let inside = 0, outside = 0;
    for (let n = 9; n <= 11.75; n += .25) {
      while (!paint(host, 'jump', sceneTime('crossing', timing('crossing').lead/1000+count(n)))) {
        if (paint.needsFallback()) throw new Error('Could not render the jump');
        await new Promise(requestAnimationFrame);
      }
      ctx.drawImage(host.querySelector('canvas'), 0, 0, w, h);
      const { data } = ctx.getImageData(0, 0, w, h);
      const at = (x, y) => {
        const i = 4*(Math.round(y)*w+Math.round(x));
        return (data[i]+data[i+1]+data[i+2])/3;
      };
      for (const { x, y, ux, uy } of await edgeOfBubble(count(n), w, h)) {
        if (x < 30 || x > w-30 || y < 30 || y > h-30) continue;
        const detail = away => Math.abs(at(x+ux*away-uy*1.5, y+uy*away+ux*1.5)-at(x+ux*away+uy*1.5, y+uy*away-ux*1.5));
        inside += detail(-6)+detail(-12);
        outside += detail(6)+detail(12);
      }
    }
    return outside/inside;
  }, [1728, 972]);
  expect(share).toBeGreaterThan(.92);
});

test('no bright arc stands behind the ship while the passage is calm', async ({ page }) => {
  const longest = await page.evaluate(async ({ width, height }) => {
    const { draw, gray, count } = window.film;
    const lengths = [];
    for (const n of [2.1, 2.4, 2.7]) {
      // Clouds stream past and blur in the mean of half a second. A line at
      // the edge of the bubble would stand still and remain.
      const mean = new Float32Array(width*height), moments = 13;
      for (let m = 0; m < moments; m++) {
        await draw(count(n)+m/20);
        gray().forEach((v, i) => { mean[i] += v/moments; });
      }
      // Follow each thin bright spot down from row to row, to the left of the
      // engines. A soft stream of cloud is wider than the three pixels on
      // either side.
      let above = new Map(), best = 0;
      for (let y = 110; y < 320; y++) {
        const here = new Map();
        for (let x = 250; x < 400; x++) {
          const i = y*width+x;
          if (mean[i] < 1.06*Math.max(mean[i-3], mean[i+3])) continue;
          let run = 1;
          for (let step = -2; step <= 2; step++) run = Math.max(run, 1+(above.get(x+step) ?? 0));
          here.set(x, run);
          best = Math.max(best, run);
        }
        above = here;
      }
      lengths.push(best);
    }
    return lengths;
  }, { width, height });
  for (const rows of longest) expect(rows, 'length of the arc in rows').toBeLessThan(20);
});

test('the hull takes the colour of the light around it', async ({ page }) => {
  const hull = await page.evaluate(async ({ width, height }) => {
    const { draw, measure, count, marks } = window.film;
    // The plating between the engines and the hoops.
    const plating = (x, y) => measure(Math.round(x*width), Math.round(y*height), 48, 18);
    await draw(count(6));
    const inside = plating(.605, .295);
    await draw(marks.fieldOff+.05);
    return { inside, arrived: plating(.66, .315) };
  }, { width, height });
  expect(hull.inside.blue, 'blue light of the passage').toBeGreaterThan(1.1*hull.inside.red);
  expect(hull.arrived.red, 'warm light of the foreign star').toBeGreaterThan(1.1*hull.arrived.blue);
});

test('the foreign star has a hard core and leaves the sky around it dark', async ({ page }) => {
  const [core, sky] = await page.evaluate(async ({ width, height }) => {
    const { draw, measure, marks } = window.film;
    await draw(marks.fieldOff+.05);
    const x = Math.round(1392/1672*width), y = Math.round(283/941*height);
    return [measure(x-2, y-2, 4, 4).light, measure(x-8, y-72, 16, 16).light];
  }, { width, height });
  expect(core).toBeGreaterThan(.7);
  expect(sky, 'an eighth of the picture height above the star').toBeLessThan(.02);
});

test('the rock flies in on a straight line before it strikes', async ({ page }) => {
  const path = await page.evaluate(async ({ width }) => {
    const { draw, gray, marks } = window.film;
    // Between the bow and the right edge, below the glare of the star, the
    // rock is the largest thing that moves. It is where the picture differs
    // both from the one before and from the one after. One neighbour alone
    // would also mark the place it flies to, where it will cover the glare.
    const [left, right, top, bottom] = [Math.round(.755*width), width-4, 190, 330];
    function largest(changed) {
      let best = { n: 0 };
      for (const start of changed) {
        const open = [start];
        let n = 0, x = 0, y = 0;
        changed.delete(start);
        while (open.length) {
          const i = open.pop();
          n++; x += i%width; y += Math.floor(i/width);
          // Its lit edges lie a few pixels apart around the dark body.
          for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
            const next = i+dy*width+dx;
            if (changed.delete(next)) open.push(next);
          }
        }
        if (n > best.n) best = { n, x: x/n, y: y/n };
      }
      return best;
    }
    const shots = [];
    // From here on the stars rest again and only the stones move.
    for (const lead of [.16, .13, .10, .07]) {
      await draw(marks.hullStrike-lead-.12);
      const earlier = gray();
      await draw(marks.hullStrike-lead);
      const now = gray();
      await draw(marks.hullStrike-lead+.12);
      const later = gray(), changed = new Set();
      for (let py = top; py < bottom; py++) for (let px = left; px < right; px++) {
        const i = py*width+px;
        if (now[i] >= 12 && Math.abs(now[i]-later[i]) >= 6 && Math.abs(now[i]-earlier[i]) >= 6) changed.add(i);
      }
      shots.push(largest(changed));
    }
    return shots;
  }, { width });
  for (const { n } of path) expect(n, 'the rock can be seen').toBeGreaterThan(40);
  const steps = path.slice(1).map((p, i) => ({ x: p.x-path[i].x, y: p.y-path[i].y }));
  for (const step of steps) expect(step.x, 'it closes in on the hull').toBeLessThan(-5);
  const [first] = path, last = path.at(-1);
  const length = Math.hypot(last.x-first.x, last.y-first.y);
  for (const p of path.slice(1, -1)) {
    const off = Math.abs((p.x-first.x)*(last.y-first.y)-(p.y-first.y)*(last.x-first.x))/length;
    expect(off, 'no bend in its path').toBeLessThan(5);
  }
});

test('seeking into the passage shows the same picture as playing to it', async ({ page }) => {
  const largest = await page.evaluate(async () => {
    const { draw, gray, count, marks } = window.film;
    let difference = 0;
    for (const moment of [count(5), count(11), marks.hullStrike-.1]) {
      await draw(moment-6);
      await draw(moment);
      const sought = gray();
      for (let k = 10; k >= 0; k--) await draw(moment-k/30);
      const played = gray();
      sought.forEach((v, i) => { difference = Math.max(difference, Math.abs(v-played[i])); });
    }
    return difference;
  });
  expect(largest).toBeLessThan(2);
});

test('the clock can be read at any moment of the count and of the emergency', async ({ page }) => {
  const contrast = await page.evaluate(async ({ width, height }) => {
    const { draw, ctx, count, linear } = window.film;
    const { clockReading, flightClock } = await import('/js/voidbound/flight-clock.mjs');
    const luminance = (r, g, b) => .2126*linear[r]+.7152*linear[g]+.0722*linear[b];
    const blue = luminance(0xce, 0xf6, 0xff), alarm = luminance(0xff, 0xc4, 0x6b);
    // Leave out the glyphs and keep the shade the clock puts behind them.
    ctx.fillText = () => {};
    let worst = Infinity;
    for (let n = 1; n < 15.7; n += .25) {
      const text = clockReading(count(n)).turned ? alarm : blue;
      await draw(count(n));
      flightClock(ctx, count(n));
      // One cell is about the size of a letter.
      const [x, y, w, h] = [.074*width, .19*height-10, 160, 12];
      for (let cell = 0; cell < w/8; cell++) {
        const { data } = ctx.getImageData(x+8*cell, y, 8, h);
        let sum = 0;
        for (let i = 0; i < data.length; i += 4) sum += luminance(data[i], data[i+1], data[i+2]);
        worst = Math.min(worst, (text+.05)/(sum/(data.length/4)+.05));
      }
    }
    delete ctx.fillText;
    return worst;
  }, { width, height });
  expect(contrast).toBeGreaterThan(4.5);
});

// The windows and plates of the ship glide past many spots of the picture when
// she races ahead. Only an area that turns bright and dark as one is a flash.
test('no area of the jump flashes', async ({ page }) => {
  test.setTimeout(240_000);
  await page.evaluate(installAreaFlashScreen);
  const { flashes } = await page.evaluate(() => {
    const { draw, marks } = window.film;
    return window.areaFlashes(marks.jumpStart-.9, marks.fieldOff+.3, async time => (await draw(time)).canvas);
  });
  expect(flashes).toBeLessThanOrEqual(flashesAllowed);
});

test('“Reduce motion” shows the same passage as the film', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  const still = await page.evaluate(() => {
    const prologue = document.querySelector('#prologue');
    prologue.dataset.scene = 'jump';
    return getComputedStyle(prologue).getPropertyValue('--shot').match(/url\(["']?(.+?)["']?\)/)[1];
  });
  const difference = await page.evaluate(async ({ still, width, height }) => {
    const { createVista } = await import('/js/voidbound/vista.mjs');
    const { sceneTime, timing } = await import('/js/voidbound/edit.mjs');
    const { collapseStart } = await import('/js/voidbound/flight-clock.mjs');
    const picture = new Image();
    picture.src = new URL(still, new URL('/css/', location.href)).href;
    await picture.decode();
    const paint = createVista(() => {}, width), host = document.createElement('div');
    const nine = sceneTime('crossing', timing('crossing').lead/1000+collapseStart-3);
    while (!paint(host, 'jump', nine)) {
      if (paint.needsFallback()) throw new Error('Could not render the jump');
      await new Promise(requestAnimationFrame);
    }
    // The mean colour of each block of 20 × 20 pixels. Browsers shrink a
    // photo and a canvas in different ways, so do not leave it to them.
    const blocks = source => {
      const canvas = Object.assign(document.createElement('canvas'), { width, height });
      const ctx = canvas.getContext('2d');
      ctx.drawImage(source, 0, 0, width, height);
      const { data } = ctx.getImageData(0, 0, width, height);
      const sums = new Float32Array(width/20*height/20*3);
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) for (let k = 0; k < 3; k++) {
        sums[3*((y/20|0)*width/20+(x/20|0))+k] += data[4*(y*width+x)+k]/400;
      }
      return sums;
    };
    const [a, b] = [blocks(picture), blocks(host.querySelector('canvas'))];
    return a.reduce((sum, v, i) => sum+Math.abs(v-b[i]), 0)/a.length;
  }, { still, width, height });
  expect(difference, 'mean difference in grey levels').toBeLessThan(6);
});

test('the software player shows its ship after a slow start', async ({ page }) => {
  // A slow connection: this server sends the first half of the ship's
  // picture, and the rest only when the test lets it.
  const picture = await (await page.request.get('/assets/voidbound/jump.webp')).body();
  let sendRest;
  const rest = new Promise(resolve => { sendRest = resolve; });
  const server = createServer(async (request, response) => {
    response.writeHead(200, { 'Content-Type': 'image/webp', 'Content-Length': picture.length,
      'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' });
    response.write(picture.subarray(0, picture.length/2));
    await rest;
    response.end(picture.subarray(picture.length/2));
  });
  await new Promise(ready => server.listen(0, '127.0.0.1', ready));
  try {
    await page.route('**/assets/voidbound/jump.webp', route => route.continue({
      url: `http://127.0.0.1:${server.address().port}/jump.webp` }), { times: 1 });
    await page.evaluate(async () => {
      const { sceneTime, timing } = await import('/js/voidbound/edit.mjs');
      const seconds = sceneTime('crossing', timing('crossing').lead/1000+5);
      const ctx = Object.assign(document.createElement('canvas'), { width: 1600, height: 900 })
        .getContext('2d', { willReadFrequently: true });
      // Each address gives a player of its own, with nothing prepared yet.
      window.player = async name => {
        const { prepareJump, jumpFlight } = await import('/js/voidbound/jump-flight.mjs?'+name);
        const loaded = new Promise(ready => { let left = 2; prepareJump(() => { if (!--left) ready(); }); });
        return { loaded, draw() {
          ctx.reset();
          jumpFlight(ctx, seconds);
          return ctx.getImageData(200, 100, 1000, 400).data;
        } };
      };
      window.slow = await window.player('slow');
      // A second image of the same address shows how far the loading is.
      const probe = new Image();
      probe.src = '/assets/voidbound/jump.webp';
      while (!probe.naturalWidth) await new Promise(requestAnimationFrame);
      if (probe.complete) throw new Error('The picture arrived too early');
      window.slow.draw();
    });
    sendRest();
    const difference = await page.evaluate(async () => {
      await window.slow.loaded;
      const after = window.slow.draw();
      const whole = await window.player('ready');
      await whole.loaded;
      const expected = whole.draw();
      return after.reduce((sum, v, i) => sum+Math.abs(v-expected[i]), 0)/after.length;
    });
    expect(difference, 'mean difference in grey levels').toBeLessThan(1);
  } finally {
    sendRest();
    server.close();
  }
});
