const { test, expect } = require('@playwright/test');
const { chromiumLaunchOptions } = require('../scripts/chromium-launch-options');

// Stargazer leaves the lunar dock in one shot and flies on in the next. These
// tests look at the rendered pictures on both sides of that cut.
test.use({
  reducedMotion: 'reduce',
  launchOptions: { ...chromiumLaunchOptions(), args: process.platform === 'darwin'
    ? ['--mute-audio', '--enable-gpu', '--use-angle=metal'] : ['--mute-audio', '--enable-unsafe-swiftshader'] },
});

// All boxes are in the pixels of this picture.
const size = { width: 1280, height: 720 };
const hull = [420, 214, 260, 66];
const bells = [264, 222, 22, 26];
// Parts of the ship as she stands at the cut, and scenery she never covers.
const parts = { bow: [780, 254, 70, 24], tower: [722, 218, 70, 16], stern: [290, 182, 90, 80] };
const deck = [600, 584, 420, 50], planet = [900, 440, 260, 130];

test.beforeEach(async ({ page }) => {
  test.slow();
  await page.goto('/games/stargazer/');
  await page.evaluate(async ({ width, height }) => {
    const { createVista } = await import('/js/voidbound/vista.mjs');
    const { sceneTime, timing } = await import('/js/voidbound/edit.mjs');
    const { openingAudio } = await import('/js/voidbound/opening-cues.mjs');
    const { dockSun } = await import('/js/voidbound/scene-sun.mjs');
    const { lead, tail } = timing('shipyard');
    const cut = lead/1000 + openingAudio.shipyard.duration + tail/1000;
    window.dissolve = timing('preface').dissolve/1000;
    async function expose(paint, ...frame) {
      const stage = document.createElement('div');
      while (!paint(stage, ...frame)) {
        if (paint.needsFallback()) throw new Error('The launch failed to render in WebGL');
        await new Promise(requestAnimationFrame);
      }
      const copy = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true });
      copy.drawImage(stage.querySelector('canvas'), 0, 0, width, height);
      return copy.getImageData(0, 0, width, height).data;
    }
    const camera = () => createVista(() => {}, width);
    const paint = camera();
    // Seconds after the cut. The dock is the shot before zero.
    window.dock = (s, from = paint) => expose(from, 'yard', sceneTime('shipyard', cut+s),
      0, undefined, undefined, undefined, cut+s-lead/1000);
    window.orbit = (s, from = paint) => expose(from, 'departure', s,
      0, undefined, undefined, undefined, s-timing('preface').lead/1000);
    // The dock and the orbit in one frame, as the player draws them together. It
    // left the dock at `leave`, and the dock is gone once the dissolve is over.
    const spare = new OffscreenCanvas(width, height).getContext('2d');
    window.crossing = (leave, s) => {
      const clock = cut+leave+s;
      const outgoing = s < window.dissolve ? { scene:'yard', context:spare, seconds:sceneTime('shipyard', clock), count:0, voiceTime:clock-lead/1000 } : undefined;
      return expose(paint, 'departure', s, 0, outgoing, undefined, undefined, s-timing('preface').lead/1000);
    };
    // As the player does while the dock is on screen.
    window.prepareOrbit = () => paint.prepare('departure');
    // Play up to the cut, so that the orbit has the whole launch behind it.
    window.launched = async () => { await window.dock(0); return window.orbit(0); };
    window.idle = seconds => expose(paint, 'yard', seconds);
    window.freshCamera = camera;
    // White pixels where the Sun stands in the dock. The lens may move it
    // down the picture, never sideways.
    window.sunDisc = data => {
      const [x, y] = dockSun.map(v => Math.round(v*width/1672));
      let count = 0;
      for (let row = y-20; row < y+170; row++) for (let column = x-12; column < x+12; column++) {
        const i = 4*(row*width+column);
        if (data[i] > 245 && data[i+1] > 235 && data[i+2] > 190) count++;
      }
      return count;
    };

    const grey = (data, x, y) => {
      const i = 4*(y*width+x);
      return .3*data[i] + .59*data[i+1] + .11*data[i+2];
    };
    // How far the content of a box has moved between two pictures, to a fraction
    // of a pixel. Compare the pattern, not the brightness, because the light
    // changes on the way. Start the search near a guess, so that a repeated
    // pattern cannot mislead it.
    window.moved = (before, after, [left, top, w, h], [gx, gy] = [0,0], reach = 18) => {
      const values = (data, dx, dy) => {
        const list = [];
        for (let y = top; y < top+h; y += 2) for (let x = left; x < left+w; x += 2) list.push(grey(data,x+dx,y+dy));
        const mean = list.reduce((sum,v) => sum+v)/list.length;
        const spread = Math.hypot(...list.map(v => v-mean)) || 1;
        return list.map(v => (v-mean)/spread);
      };
      const wanted = values(before,0,0);
      const match = (dx, dy) => values(after,dx,dy).reduce((sum,v,i) => sum+v*wanted[i],0);
      let best = -1, x, y;
      for (let dy = Math.round(gy)-reach; dy <= Math.round(gy)+reach; dy++) {
        for (let dx = Math.round(gx)-reach; dx <= Math.round(gx)+reach; dx++) {
          const m = match(dx,dy);
          if (m > best) [best, x, y] = [m, dx, dy];
        }
      }
      const top3 = (a, b, c) => (a-c)/(2*(a-2*b+c) || 1);
      return [x+top3(match(x-1,y),best,match(x+1,y)), y+top3(match(x,y-1),best,match(x,y+1))];
    };
    window.mean = (data, [left, top, w, h]) => {
      const sum = [0,0,0];
      for (let y = top; y < top+h; y++) for (let x = left; x < left+w; x++) {
        for (let c = 0; c < 3; c++) sum[c] += data[4*(y*width+x)+c];
      }
      return sum.map(v => v/(w*h));
    };
  }, size);
});

test('the ship crosses the cut in the same light and thrust', async ({ page }) => {
  const { light, thrust } = await page.evaluate(async ({ hull, bells }) => {
    const before = await window.dock(0), after = await window.orbit(0);
    const both = box => [window.mean(before,box), window.mean(after,box)];
    return { light: both(hull), thrust: both(bells) };
  }, { hull, bells });
  // Steps of ten in 255 over a second of dissolve are too small to see.
  for (const channel of [0,1,2]) {
    expect(Math.abs(light[0][channel]-light[1][channel]), 'Hull light, channel ' + channel).toBeLessThan(10);
  }
  expect(Math.abs(thrust[0][2]-thrust[1][2]), 'Blue light at the engines').toBeLessThan(10);
});

test('the camera opens alike in both shots while they share the screen', async ({ page }) => {
  // Her round lamp burns with one light of its own through the whole launch.
  const lamp = [480, 232, 14, 14];
  const [dock, orbit] = await page.evaluate(async lamp => {
    const light = async shoot => { const [red, green] = window.mean(await shoot(.7),lamp); return red+green; };
    const before = await light(window.dock);
    await window.launched();
    return [before, await light(window.orbit)];
  }, lamp);
  expect(Math.abs(orbit/dock-1)).toBeLessThan(.06);
});

test('the sunlight leaves the hull when the hull covers the Sun', async ({ page }) => {
  const samples = await page.evaluate(async hull => {
    const result = [];
    for (let s = -3; s < 0; s += .125) {
      const picture = await window.dock(s);
      const [red,, blue] = window.mean(picture,hull);
      result.push({ s, disc:window.sunDisc(picture), warmth:red-blue });
    }
    return result;
  }, hull);
  const halfway = value => {
    const first = samples[0][value], last = samples.at(-1)[value];
    return samples.find(sample => sample[value] <= (first+last)/2).s;
  };
  expect(samples[0].disc, 'The Sun starts in the open').toBeGreaterThan(40);
  expect(samples.at(-1).disc, 'White pixels left of the Sun').toBe(0);
  expect(samples.at(-1).warmth, 'Warm light left on the hull').toBeLessThan(.7*samples[0].warmth);
  expect(Math.abs(halfway('disc')-halfway('warmth')), 'Seconds between the two').toBeLessThanOrEqual(.375);
});

test('the Sun stays behind her for as long as the dock can be seen', async ({ page }) => {
  const discs = await page.evaluate(async () => {
    const result = [];
    for (let s = 0; s < window.dissolve; s += .1) result.push(window.sunDisc(await window.dock(s)));
    return result;
  });
  // The disc has five hundred white pixels. A lit window may count as one or two.
  expect(Math.max(...discs)).toBeLessThan(10);
});

test('an idle dock keeps the ship in her berth for as long as it is shown', async ({ page }) => {
  const { moved, light, suns } = await page.evaluate(async hull => {
    const early = await window.idle(12), late = await window.idle(612);
    return { moved: Math.hypot(...window.moved(early,late,hull)), light: [early,late].map(p => window.mean(p,hull)),
      suns: [early,late].map(window.sunDisc) };
  }, hull);
  expect(moved).toBeLessThan(.1);
  for (const disc of suns) expect(disc, 'The hull stays below the Sun').toBeGreaterThan(40);
  // The work light that sweeps along her keeps going.
  for (const channel of [0,1,2]) expect(Math.abs(light[0][channel]-light[1][channel])).toBeLessThan(10);
});

test('seeking into the launch shows the picture that playback shows there', async ({ page }) => {
  const differences = await page.evaluate(async () => {
    const played = [];
    for (const s of [-4,-2.5,-1.4,-.4]) played.push(await window.dock(s));
    await window.launched();
    for (const s of [.5,2]) played.push(await window.orbit(s));
    const sought = [await window.dock(-1.4,window.freshCamera()), await window.orbit(.5,window.freshCamera())];
    return [[played[2],sought[0]],[played[4],sought[1]]].map(([a,b]) => a.reduce((most,v,i) => Math.max(most,Math.abs(v-b[i])),0));
  });
  for (const difference of differences) expect(difference).toBeLessThanOrEqual(2);
});

// Pixels per second of the scenery behind her, seen at one moment.
async function sceneryAt(page, moments) {
  return page.evaluate(async ({ moments, deck, planet }) => {
    const step = .1, speeds = [];
    let launched = false;
    // The patch of the deck falls with the dock. Find where it starts.
    const reference = await window.dock(0);
    let patch, guess = [0,0];
    for (const { s, dock } of moments) {
      if (dock) {
        const here = await window.dock(s);
        if (!patch) {
          // Walk back from the cut in small steps.
          patch = [...deck];
          let later = reference;
          for (let t = -step; t > s-.01; t -= step) {
            const earlier = await window.dock(t);
            const [dx, dy] = window.moved(later,earlier,patch.map(Math.round),guess);
            guess = [dx,dy];
            patch[0] += dx; patch[1] += dy;
            later = earlier;
          }
          guess = [0,0];
        }
        const shift = window.moved(here,await window.dock(s+step),patch.map(Math.round),guess);
        const next = moments[moments.findIndex(m => m.s === s && m.dock)+1];
        const wait = next?.dock ? next.s-s : 0;
        patch[1] += shift[1]*wait/step;
        guess = shift;
        speeds.push(shift.map(v => v/step));
      } else {
        if (!launched) await window.launched();
        launched = true;
        // In a tenth of a second the settled orbit moves by a fraction of a pixel, less
        // than the resting light of the sunrise lets one measure. Watch it for longer.
        const span = s < 10 ? step : .6;
        const shift = window.moved(await window.orbit(s),await window.orbit(s+span),planet,guess);
        guess = shift.map(v => v*step/span);
        speeds.push(shift.map(v => v/span));
      }
    }
    return speeds;
  }, { moments, deck, planet });
}

test('the dock and the planet fall past her together while one dissolves into the other', async ({ page }) => {
  const [[, dock], ...earth] = await sceneryAt(page, [{ s:0, dock:true }, ...[0,.5,1].map(s => ({ s, dock:false }))]);
  expect(dock, 'The dock falls').toBeGreaterThan(80);
  for (const [across, down] of earth) {
    expect(Math.abs(down/dock-1), `The planet falls with ${down} of ${dock} pixels per second`).toBeLessThan(.1);
    expect(Math.abs(across), 'Sideways').toBeLessThan(.12*dock);
  }
});

test('she never seems to hover or to brake, and the world behind her never jerks', async ({ page }) => {
  const moments = [];
  for (let s = -2.25; s < 6; s += .25) moments.push({ s, dock:s < 0 });
  for (let s = 6; s <= 36; s += 2) moments.push({ s, dock:false });
  const speeds = await sceneryAt(page, moments);
  for (const [i, [x, y]] of speeds.entries()) {
    const { s } = moments[i];
    // She starts with weight. An orbit at this scale drifts by a few pixels.
    expect(Math.hypot(x,y), `Speed at ${s} s`).toBeGreaterThan(s < 10 ? 12 : 2);
    if (!i) continue;
    const [px, py] = speeds[i-1], since = s-moments[i-1].s;
    // Less than half of the full fall in a second.
    expect(Math.hypot(x-px,y-py)/since, `Change of speed before ${s} s`).toBeLessThan(s < 6 ? 110 : 14);
  }
});

test('bow, tower and stern stay on their marks through the dissolve', async ({ page }) => {
  const offsets = await page.evaluate(async parts => {
    const held = await window.dock(0);
    const frames = { 'dock at .7': await window.dock(.7), 'dock at 1.4': await window.dock(1.4), 'the cut': await window.dock(0),
      'orbit at 0': await window.orbit(0), 'orbit at .7': await window.orbit(.7), 'orbit at 1.4': await window.orbit(1.4) };
    return Object.entries(frames).flatMap(([name,frame]) => Object.entries(parts).map(([part,box]) =>
      ({ where:part+', '+name, off:Math.hypot(...window.moved(held,frame,box)) })));
  }, parts);
  // One pixel of a film 1920 wide.
  for (const { where, off } of offsets) expect(off, where).toBeLessThan(1280/1920);
});

test('her own path across the picture has no kink', async ({ page }) => {
  const path = await page.evaluate(async parts => {
    const result = [];
    for (let s = -3; s < 6; s += .25) {
      if (!s) await window.launched();
      const shoot = s < 0 ? window.dock : window.orbit;
      const [before, after] = [await shoot(s), await shoot(s+.2)];
      result.push({ s, speed:Object.values(parts).map(box => window.moved(before,after,box).map(v => v/.2)) });
    }
    return result;
  }, { tower:parts.tower, stern:parts.stern });
  for (const [i, { s, speed }] of path.entries()) if (i) {
    speed.forEach(([x,y],k) => {
      const [px, py] = path[i-1].speed[k];
      // She is the anchor of the picture and moves by less than a tenth of the world's speed.
      expect(Math.hypot(x-px,y-py), `Change of speed before ${s} s`).toBeLessThan(12);
    });
  }
});

test('the far Earth stays bright until the cut and melts into the near one', async ({ page }) => {
  const left = await page.evaluate(async () => {
    // Its share of the picture, as the outgoing shot fades out.
    const there = async s => window.mean(await window.dock(s),[960,50,180,110])[2];
    // What is left when it has gone is the sky.
    const sky = await there(window.dissolve-.01);
    const blue = async s => {
      const share = Math.max(0,Math.min(1,s/window.dissolve));
      return (await there(s)-sky)*(1-share*share*(3-2*share));
    };
    const full = await blue(-1);
    return { cut:await blue(0)/full, early:await blue(.23)/full, late:await blue(.8)/full };
  });
  expect(left.cut, 'At the cut').toBeGreaterThan(.9);
  expect(left.early, 'While the dock is still bright').toBeGreaterThan(.75);
  expect(left.late, 'Once the land behind it can be read').toBeLessThan(.1);
});

for (const [name, leave] of Object.entries({
  'at 21 seconds': () => window.dock(21-30.48),
  'at 28.5 seconds': () => window.dock(28.5-30.48),
  'after 3 idle seconds': () => window.idle(3),
  'after 8 idle seconds': () => window.idle(8),
})) test(`a viewer who leaves the dock ${name} sees one ship`, async ({ page }) => {
  await page.evaluate(`window.leave = ${leave}`);
  const offsets = await page.evaluate(async boxes => {
    const dock = await window.leave(), orbit = await window.orbit(0);
    return boxes.map(box => Math.hypot(...window.moved(dock,orbit,box,[0,0],30)));
  }, [[460, 245, 110, 40], [620, 245, 110, 35]]);
  for (const off of offsets) expect(off).toBeLessThan(1280/1920);
});

for (const voice of [27.5, 28.5]) test(`a viewer who leaves the dock at ${voice} seconds sees her go on rising when the dock has gone`, async ({ page }) => {
  const speeds = await page.evaluate(async ({ leave, box }) => {
    const speeds = [];
    await window.dock(leave);
    await window.prepareOrbit();
    await window.dock(leave);
    let before = await window.crossing(leave, 0);
    for (let s = .1; s < 2.55; s += .1) {
      const after = await window.crossing(leave, s);
      if (s > .95) speeds.push(window.moved(before,after,box,[0,0],8)[1]/.1);
      before = after;
    }
    return speeds;
  }, { leave: voice-30.48, box: [500, 225, 160, 50] });
  for (const [i, speed] of speeds.entries()) if (i) {
    // She may slow down by a few pixels per second in a tenth of a second, never stop at once.
    expect(Math.abs(speed-speeds[i-1]), `Change of speed ${(1+i*.1).toFixed(1)} s after the cut`).toBeLessThan(6);
  }
});

test('the dock keeps falling through the dissolve on a machine that has lost detail', async ({ page }) => {
  const fallen = await page.evaluate(async deck => {
    const { createVista } = await import('/js/voidbound/vista.mjs');
    const { sceneTime, timing } = await import('/js/voidbound/edit.mjs');
    const { openingAudio } = await import('/js/voidbound/opening-cues.mjs');
    const { lead, tail } = timing('shipyard');
    const cut = lead/1000 + openingAudio.shipyard.duration + tail/1000;
    // Without a fixed width the camera watches the clock and saves light.
    const stage = document.createElement('div');
    stage.style.cssText = 'position:fixed;inset:0';
    document.body.append(stage);
    const paint = createVista(() => {});
    const dock = s => [sceneTime('shipyard', cut+s), 0, cut+s-lead/1000];
    const show = (scene, [seconds, count, voice], outgoing) => paint(stage, scene, seconds, count, outgoing, undefined, 1000/60, voice);
    while (!show('yard', dock(-3))) await new Promise(requestAnimationFrame);
    for (let i = 0; i < 40; i++) {
      show('yard', dock(-3+i*.07));
      await new Promise(resolve => setTimeout(resolve, 60));
    }
    show('yard', dock(0));
    const canvas = stage.querySelector('canvas'), copy = document.createElement('canvas');
    copy.width = 1280; copy.height = 720;
    const context = copy.getContext('2d', { willReadFrequently: true });
    context.drawImage(canvas, 0, 0, 1280, 720);
    const picture = () => context.getImageData(0, 0, 1280, 720).data;
    const before = picture();
    const [seconds, count, voiceTime] = dock(.1);
    const outgoing = { scene: 'yard', context, seconds, count, voiceTime };
    while (!show('departure', [.1, 0, .1-timing('preface').lead/1000], outgoing)) await new Promise(requestAnimationFrame);
    return window.moved(before, picture(), deck)[1];
  }, deck);
  // A tenth of a second at full speed is about ten pixels.
  expect(fallen).toBeGreaterThan(6);
});

test('the lift jets light the ground before she rises', async ({ page }) => {
  const [dark, lit] = await page.evaluate(async () => {
    const cold = async s => { const [red,, blue] = window.mean(await window.dock(s),[330, 540, 480, 40]); return blue-red; };
    return [await cold(-4), await cold(-2.6)];
  });
  expect(lit-dark).toBeGreaterThan(2);
});

test('the sky turns past her at one speed on both sides of the cut', async ({ page }) => {
  const [dock, orbit] = await page.evaluate(async () => {
    const down = async (shoot, s, box) => window.moved(await shoot(s),await shoot(s+.3),box,[0,4],10)[1]/.3;
    const before = await down(window.dock,-.3,[420, 20, 260, 110]);
    await window.launched();
    // The Milky Way above the horizon.
    return [before, await down(window.orbit,window.dissolve-.35,[1040, 6, 180, 40])];
  });
  expect(dock).toBeGreaterThan(20);
  expect(Math.abs(orbit/dock-1)).toBeLessThan(.2);
});

test('neither lamps nor clouds flicker as they fall past', async ({ page }) => {
  test.setTimeout(240000);
  // The rule of scripts/video-tools/check-flashes.swift on the busiest second: a
  // spot flashes if it swings by a tenth of full light more than six times.
  const shares = await page.evaluate(async () => {
    const across = 480, down = 270, cells = across*down;
    const small = new OffscreenCanvas(across, down).getContext('2d', { willReadFrequently: true });
    const linear = Float32Array.from({ length:256 }, (_, v) => v < 11 ? v/3294.6 : ((v/255+.055)/1.055)**2.4);
    const busiest = async (shoot, from) => {
      const last = new Float32Array(cells), way = new Int8Array(cells), swings = new Uint8Array(cells);
      for (let i = 0; i <= 60; i++) {
        const data = await shoot(from+i/60);
        const full = new OffscreenCanvas(1280, 720);
        full.getContext('2d').putImageData(new ImageData(data, 1280, 720), 0, 0);
        small.drawImage(full, 0, 0, across, down);
        const p = small.getImageData(0, 0, across, down).data;
        for (let c = 0; c < cells; c++) {
          const light = .2126*linear[p[4*c]] + .7152*linear[p[4*c+1]] + .0722*linear[p[4*c+2]];
          if (!i) { last[c] = light; continue; }
          const change = light-last[c];
          if (Math.abs(change) >= .1 && Math.sign(change) !== way[c]) { swings[c]++; way[c] = Math.sign(change); last[c] = light; }
          else if (Math.sign(change) === way[c]) last[c] = light;
        }
      }
      let most = 0;
      for (let top = 0; top <= down-120; top += 10) for (let left = 0; left <= across-160; left += 10) {
        let flashing = 0;
        for (let y = top; y < top+120; y++) for (let x = left; x < left+160; x++) if (swings[y*across+x] > 6) flashing++;
        most = Math.max(most, flashing/(120*160));
      }
      return most;
    };
    const dock = await busiest(window.dock,-1.5);
    await window.launched();
    return { dock, orbit: await busiest(window.orbit,1.2) };
  });
  // Parts of a visual field of ten degrees. The rule allows a quarter of it in
  // a film 1920 wide. This smaller picture is a little sharper on its cells.
  expect(shares.dock).toBeLessThan(.2);
  expect(shares.orbit).toBeLessThan(.2);
});

test('without WebGL the gas leaves the engines, not the hull', async ({ page }) => {
  const [glow, bells] = await page.evaluate(async () => {
    // The middle of everything nearly as blue as the bluest spot.
    const middle = (data, w, [left, top, across, down]) => {
      const spots = [];
      for (let y = top; y < top+down; y++) for (let x = left; x < left+across; x++) spots.push([data[4*(y*w+x)+2]-data[4*(y*w+x)], x, y]);
      const most = spots.reduce((top, [blue]) => Math.max(top, blue), 0), near = spots.filter(([blue]) => blue > .8*most);
      return [1,2].map(i => near.reduce((sum, spot) => sum+spot[i], 0)/near.length);
    };
    const { lightPlate } = await import('/js/voidbound/flight-effects.mjs');
    const ctx = new OffscreenCanvas(1280, 720).getContext('2d');
    ctx.fillRect(0, 0, 1280, 720);
    lightPlate(ctx, 1280, 720, 'departure', 10, true, false, false);
    const glow = middle(ctx.getImageData(0, 0, 1280, 720).data, 1280, [100, 60, 600, 280]);
    await window.launched();
    return [glow, middle(await window.orbit(1.3), 1280, [200, 140, 110, 130])];
  });
  expect(Math.hypot(glow[0]-bells[0], glow[1]-bells[1])).toBeLessThan(30);
});

// The narration on the page itself, close to its end.
async function playDock(page, voice) {
  await page.addInitScript(() => {
    window.players = [];
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () { if (!window.players.includes(this)) window.players.push(this); return play.call(this); };
  });
  await page.goto('/games/stargazer/');
  await page.getByRole('button', { name: 'Play intro', exact: true }).click();
  await page.waitForFunction(() => window.players.some(p => p.currentTime > .1));
  await page.locator('#advance').dispatchEvent('click');
  await page.waitForFunction(() => window.players.some(p => /shipyard/.test(p.src || p.currentSrc) && p.currentTime > .2));
  await page.evaluate(voice => { window.players.find(p => /shipyard/.test(p.src || p.currentSrc)).currentTime = voice; }, voice);
}

test('with reduced motion the still changes to the ship above her dock', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await playDock(page, 27);
  // A jump in the sound does not wake the still player. Coming back to the page does.
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.waitForFunction(() => document.querySelector('#prologue').matches('[data-scene=yard][data-aloft]')
    && /flight\/launch\.webp/.test(getComputedStyle(document.querySelector('#prologue .opening')).backgroundImage));
});

test('a pause stops the dissolve and the falling dock with it', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await playDock(page, 26);
  const read = () => page.evaluate(() => {
    const dock = document.querySelector('.last-frame[data-scene=yard]');
    const fade = (dock.closest('.flight') ?? dock).getAnimations()[0];
    // The brightness of each row across the deck shows how far it has fallen.
    const strip = new OffscreenCanvas(1, 720).getContext('2d', { willReadFrequently: true });
    strip.drawImage(dock, dock.width*.45, 0, dock.width*.35, dock.height, 0, 0, 1, 720);
    const data = strip.getImageData(0, 0, 1, 720).data;
    const others = document.querySelector('.opening').getAnimations({ subtree: true })
      .filter(one => one.effect.target.matches('.last-frame, .held-speaker')).map(one => one.playState);
    return { time: fade.currentTime, state: fade.playState, others, rows: Array.from({ length:720 }, (_, y) => data[4*y]+data[4*y+1]) };
  });
  await page.waitForFunction(() => (document.querySelector('.last-frame[data-scene=yard]')?.getAnimations()[0]?.currentTime ?? 0) > 150);
  await page.evaluate(() => document.querySelector('#pause-intro').click());
  await expect.poll(async () => (await read()).state).toBe('paused');
  const held = await read();
  expect(held.others).not.toContain('running');
  await page.waitForTimeout(900);
  expect((await read()).time).toBe(held.time);
  await page.evaluate(() => {
    document.querySelector('#pause-intro').click();
    return new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(done))));
  });
  const on = await read();
  expect(on.time-held.time, 'Milliseconds of dissolve since the pause').toBeLessThan(500);
  const apart = down => held.rows.slice(300, 600).reduce((sum, v, i) => sum+Math.abs(v-on.rows[300+i+down]), 0);
  const fallen = Array.from({ length:120 }, (_, down) => down).reduce((best, down) => apart(down) < apart(best) ? down : best);
  // It would fall by ninety pixels in the time that the pause took.
  expect(fallen, 'Pixels the dock fell since the pause').toBeLessThan(50);
});

for (const [name, viewport] of Object.entries({ wide: { width: 1280, height: 720 }, phone: { width: 390, height: 844 } })) {
  test(`a dissolve begins without a step in the picture on a ${name} screen`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await playDock(page, 27);
    await page.waitForFunction(() => document.querySelector('.orbital-view:not([hidden])') && document.querySelector('#story').textContent);
    await page.waitForTimeout(1200);
    await page.evaluate(() => document.querySelector('#pause-intro').click());
    // The title comes back when the film is paused.
    await page.waitForTimeout(1200);
    // The held picture of the same moment lies over the live one.
    const before = await page.screenshot();
    await page.evaluate(async () => (await import('/js/voidbound/motion.mjs')).holdFrame(0));
    await expect(page.locator('.last-frame').first()).toBeAttached();
    // Judge the held layers alone. Scenery and speaker have soft edges, and the
    // same edge twice is brighter than once.
    await page.evaluate(() => {
      for (const live of document.querySelectorAll('#prologue .orbital-view, #prologue canvas.flight:not(.held-speaker)')) live.style.visibility = 'hidden';
    });
    const after = await page.screenshot();
    const steps = await page.evaluate(async pictures => {
      const rows = await Promise.all(pictures.map(async picture => {
        const image = await createImageBitmap(await (await fetch('data:image/png;base64,'+picture)).blob());
        const full = new OffscreenCanvas(image.width, image.height).getContext('2d', { willReadFrequently: true });
        full.drawImage(image, 0, 0);
        const { data } = full.getImageData(0, 0, image.width, image.height), high = image.height/36, rows = [];
        for (let row = 0; row < 36; row++) {
          let sum = 0, count = 0;
          for (let y = Math.floor(row*high); y < Math.floor((row+1)*high); y++) for (let x = 0; x < image.width; x++) {
            const i = 4*(y*image.width+x);
            sum += (data[i]+data[i+1]+data[i+2])/3;
            count++;
          }
          rows.push(sum/count);
        }
        return rows;
      }));
      return rows[1].map((v, row) => v-rows[0][row]);
    }, [before, after].map(picture => picture.toString('base64')));
    for (const [row, step] of steps.entries()) expect(Math.abs(step), `Row ${row} of 36`).toBeLessThan(2);
  });
}

test('a pause on a small device also stops the far Earth that melts off its held dock', async ({ page }) => {
  await page.setViewportSize({ width: 740, height: 416 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await playDock(page, 26);
  // The blue light of that Earth in the held picture, and the clock of the dissolve.
  const read = () => page.evaluate(() => {
    const dock = document.querySelector('.last-frame');
    const spot = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });
    spot.drawImage(dock, dock.width*.6, dock.height*.02, dock.width*.25, dock.height*.25, 0, 0, 1, 1);
    return { blue: spot.getImageData(0, 0, 1, 1).data[2], time: dock.getAnimations()[0].currentTime };
  });
  // Pause as soon as it has begun to go.
  await page.evaluate(() => new Promise(done => {
    const look = () => {
      if (!(document.querySelector('.last-frame')?.getAnimations()[0]?.currentTime > 0)) return requestAnimationFrame(look);
      document.querySelector('#pause-intro').click();
      requestAnimationFrame(() => requestAnimationFrame(done));
    };
    look();
  }));
  const held = await read();
  await page.waitForTimeout(400);
  expect(await read()).toEqual(held);
});
