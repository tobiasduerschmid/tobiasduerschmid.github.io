const { test, expect } = require('@playwright/test');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { chromiumLaunchOptions } = require('../scripts/chromium-launch-options');

test.use({
  viewport: { width: 1280, height: 720 },
  reducedMotion: 'reduce',
  launchOptions: { ...chromiumLaunchOptions(), args: process.platform === 'darwin'
    ? ['--enable-gpu', '--use-angle=metal', '--mute-audio'] : ['--enable-unsafe-swiftshader', '--mute-audio'] },
});

// One finished frame of a shot, at a time on the clock of its voice. The
// people can be at another time than the camera.
async function openFilm(page, width = 1280) {
  await page.goto('/games/stargazer/');
  await page.evaluate(async width => {
    const [{ createVista }, { prologue }, { timing, sceneTime }] = await Promise.all(
      ['vista', 'narrative', 'edit'].map(name => import(`/js/voidbound/${name}.mjs`)));
    const paint = createVista(() => {}, width);
    const stage = document.createElement('div');
    const frame = new OffscreenCanvas(width, width * 9 / 16);
    const ctx = frame.getContext('2d', { willReadFrequently: true });
    window.exposure = async (id, voiceTime, acting = voiceTime) => {
      const seconds = sceneTime(id, timing(id).lead / 1000 + voiceTime);
      const { scene } = prologue.find(shot => shot.id === id);
      while (!paint(stage, scene, seconds, 0, undefined, undefined, undefined, acting)) {
        if (paint.needsFallback()) throw new Error('No picture of ' + id);
        await new Promise(resolve => setTimeout(resolve, 30));
      }
      ctx.drawImage(stage.querySelector('canvas'), 0, 0);
      return ctx;
    };
  }, width);
}

const artwork = name => readFileSync(join(__dirname, '../assets/voidbound', name + '.webp'));

test('the bulkhead behind the vent does not show through its metal', async ({ page }) => {
  test.slow();
  // Centres of 24 pixel squares at 1280 by 720.
  const places = {
    wall: [[1075, 235], [192, 620], [896, 671]],
    ring: [[538, 543], [211, 427], [525, 30]],
    hub: [[540, 283]],
    blades: [[486, 146], [614, 184], [582, 402]],
    shaft: [[442, 140], [422, 402]],
  };
  const measure = async () => {
    await openFilm(page);
    return page.evaluate(async places => {
      const ctx = await window.exposure('charter', 2);
      return Object.fromEntries(Object.entries(places).map(([part, spots]) => [part,
        spots.map(([x, y]) => [...ctx.getImageData(x - 12, y - 12, 24, 24).data])]));
    }, places);
  };
  const film = await measure();
  await page.route('**/voidbound/machinery.webp*', route =>
    route.fulfill({ contentType: 'image/webp', body: artwork('basalt') }));
  const repainted = await measure();
  const change = part => film[part].map((spot, i) =>
    spot.reduce((sum, value, k) => sum + Math.abs(value - repainted[part][i][k]), 0) / spot.length);
  for (const part of ['ring', 'hub', 'blades', 'shaft']) {
    expect(Math.max(...change(part)), part + ' is solid').toBeLessThan(.5);
  }
  expect(Math.min(...change('wall')), 'the wall carries the picture').toBeGreaterThan(1);
});

test('the inspection platform is painted metal, whatever its neighbours are made of', async ({ page }) => {
  test.slow();
  // Two stretches of the first support, below the deck and below its collar.
  const plates = [[1091, 550, 10, 50], [1091, 630, 10, 40]];
  const measure = async () => {
    await openFilm(page);
    return page.evaluate(async plates => {
      const ctx = await window.exposure('shipyard', 24);
      return plates.map(([x, y, w, h]) => [...ctx.getImageData(x, y, w, h).data]);
    }, plates);
  };
  const film = await measure();
  await page.route('**/voidbound/machinery.webp*', route =>
    route.fulfill({ contentType: 'image/webp', body: artwork('basalt') }));
  const repainted = await measure();
  film.forEach((plate, i) => {
    const change = plate.reduce((sum, v, k) => sum + Math.abs(v - repainted[i][k]), 0) / plate.length;
    expect(change).toBeLessThan(.5);
  });
});

test('the two inspectors stay alive while the camera rests', async ({ page }) => {
  await openFilm(page);
  const moved = await page.evaluate(async () => {
    // Hold the camera still, so that only the people themselves can move.
    const box = [950, 290, 190, 190];
    const at = async voice => (await window.exposure('shipyard', 27, voice)).getImageData(...box).data;
    const a = Uint8ClampedArray.from(await at(25)), b = await at(26.4);
    let count = 0;
    for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i + 1] - b[i + 1]) > 12) count++;
    return count;
  });
  expect(moved).toBeGreaterThan(150);
});

test('the captain\'s chair keeps its painted gold rim in front of the ocean', async ({ page }) => {
  // Twice the size of the source picture, whose pixels the points refer to.
  await openFilm(page, 3344);
  // Walk along the lit edge of the headrest and the shoulder below it.
  const rim = [[[790, 498], [882, 498]], [[898, 518], [913, 535]]];
  const { gold, sky } = await page.evaluate(async rim => {
    const { glassMatte } = await import('/js/voidbound/vista.mjs');
    const ctx = await window.exposure('your-watch', 3);
    const matte = glassMatte().getContext('2d');
    const gold = [], sky = [];
    for (const [[x0, y0], [x1, y1]] of rim) for (let i = 0; i <= 20; i++) {
      const x = x0 + (x1 - x0) * i / 20, y = y0 + (y1 - y0) * i / 20;
      const [r, g, b] = ctx.getImageData(Math.round(2 * x), Math.round(2 * y), 1, 1).data;
      gold.push(r > 215 && g > 200 && r >= b);
      // Seven pixels further out the painted sky of the source is fully covered.
      const out = Math.hypot(x - 836, y - 560);
      sky.push(matte.getImageData(Math.round(x + 7 * (x - 836) / out), Math.round(y + 7 * (y - 560) / out), 1, 1).data[3]);
    }
    return { gold: gold.filter(Boolean).length / gold.length, sky: Math.min(...sky) };
  }, rim);
  expect(gold).toBeGreaterThan(.9);
  expect(sky).toBeGreaterThan(240);
});

test('Earth shows clear coasts, a dark evening sea and city lights only at night', async ({ page }) => {
  test.slow();
  const boxes = {
    mediterranean: ['preface', 13.6, [765, 500, 290, 100]],
    tyrrhenianSea: ['preface', 13.6, [798, 524, 28, 16]],
    madrid: ['preface', 13.6, [555, 540, 30, 30]],
    sunrise: ['preface', 13.6, [1040, 303, 60, 12]],
  };
  const measure = async () => {
    await openFilm(page);
    return page.evaluate(async boxes => {
      const parts = {};
      const { launchAt } = await import('/js/voidbound/launch.mjs');
      const timing = { lead: (await import('/js/voidbound/edit.mjs')).timing('preface').lead / 1000 };
      for (const [name, [shot, time, box]] of Object.entries(boxes)) {
        // The boxes stand where the coast lies once the ship has reached it.
        const ahead = Math.round(launchAt('departure', time + timing.lead).ground);
        const { data } = (await window.exposure(shot, time)).getImageData(box[0] + (name === 'sunrise' ? 0 : ahead), ...box.slice(1));
        parts[name] = [];
        for (let i = 0; i < data.length; i += 4) parts[name].push([data[i], data[i + 1], data[i + 2]]);
      }
      return parts;
    }, boxes);
  };
  const lit = await measure();
  const luma = ([r, g, b]) => .21 * r + .72 * g + .07 * b;
  const mean = values => values.reduce((sum, v) => sum + v, 0) / values.length;
  const black = lit.mediterranean.filter(pixel => luma(pixel) < 9).length / lit.mediterranean.length;
  expect.soft(black, 'no black line along the shore').toBeLessThan(.001);
  expect.soft(mean(lit.tyrrhenianSea.map(([r, , b]) => r - b)), 'the sea far from the sun is blue').toBeLessThan(-10);

  // Without its cities the night side changes and the day side does not.
  await page.route('**/voidbound/earth/*-{planes,lamps}*.webp*', route => route.fulfill({ status: 404 }));
  await page.route('**/voidbound/earth-night.webp*', async route => {
    const dark = await page.evaluate(() => {
      const map = document.createElement('canvas');
      map.width = 64;
      map.height = 32;
      map.getContext('2d').fillRect(0, 0, 64, 32);
      return map.toDataURL('image/webp').split(',')[1];
    });
    await route.fulfill({ contentType: 'image/webp', body: Buffer.from(dark, 'base64') });
  });
  const unlit = await measure();
  const loss = name => lit[name].map((pixel, i) => luma(pixel) - luma(unlit[name][i]));
  expect.soft(Math.max(...loss('madrid'))).toBeGreaterThan(40);
  expect.soft(Math.max(...loss('sunrise')), 'no city shines in daylight').toBeLessThan(15);
});

test('the pointing inspector follows the tug that really flies past', async ({ page }) => {
  await page.goto('/games/stargazer/');
  const misses = await page.evaluate(async () => {
    const [{ createShuttle }, { inspectionDeck }, { inspectors }, { dockCamera }, { timing, sceneTime }, { launchAt }, { createLaunch }] = await Promise.all(
      ['yard-shuttle', 'yard-watch', 'yard-crew-pose', 'scene-sun', 'edit', 'launch', 'launch-uniforms'].map(name => import(`/js/voidbound/${name}.mjs`)));
    const gl = document.createElement('canvas').getContext('webgl2');
    const launch = createLaunch(gl);
    // Run the film's own vertex shaders and read back where they put a point.
    function projector(create) {
      let source;
      try { create(gl, (_, fragment, vertex) => { source ??= vertex; throw new Error('captured'); }); } catch (error) {
        if (!source) throw error;
      }
      const program = gl.createProgram();
      for (const [type, text] of [[gl.VERTEX_SHADER, source], [gl.FRAGMENT_SHADER, '#version 300 es\nvoid main() {}']]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, text);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
      }
      gl.transformFeedbackVaryings(program, ['gl_Position'], gl.INTERLEAVED_ATTRIBS);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
      const target = gl.createBuffer();
      return (seconds, vertices, point = [0, 0, 0]) => {
        launch(launchAt('yard', seconds));
        gl.useProgram(program);
        gl.uniform1f(gl.getUniformLocation(program, 'time'), seconds);
        gl.vertexAttrib3f(0, ...point);
        gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, target);
        gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER, 16 * vertices, gl.STREAM_READ);
        gl.enable(gl.RASTERIZER_DISCARD);
        gl.beginTransformFeedback(gl.POINTS);
        gl.drawArrays(gl.POINTS, 0, vertices);
        gl.endTransformFeedback();
        gl.disable(gl.RASTERIZER_DISCARD);
        const clip = new Float32Array(4 * vertices);
        gl.getBufferSubData(gl.TRANSFORM_FEEDBACK_BUFFER, 0, clip);
        return clip;
      };
    }
    const tug = projector(createShuttle), gantry = projector(inspectionDeck);
    // Undo the lens: distance to the right, down and ahead of the camera.
    const focal = Number(dockCamera.match(/dockFocal\s*=\s*([\d.]+)/)[1]);
    const seen = (x, y, w) => [836 * x, -470.5 * y, focal * w];
    const minus = (a, b) => a.map((v, i) => v - b[i]);
    const unit = a => a.map(v => v / Math.hypot(...a));
    const misses = [];
    for (let voice = 20.5; voice < 22.65; voice += .25) {
      const seconds = sceneTime('shipyard', timing('shipyard').lead / 1000 + voice);
      const [{ root, size, sleeves: [arm] }] = inspectors(voice);
      const [from, to] = [arm.a, arm.c].map(p => {
        const [x, y, , w] = gantry(seconds, 1, p.map((v, i) => root[i] + size * v));
        return seen(x, y, w);
      });
      // Two opposite corners of the tug's frame. Its middle lies between them.
      const corners = tug(seconds, 3);
      const ship = seen((corners[0] + corners[8]) / 2, (corners[1] + corners[9]) / 2, corners[3]);
      const [reach, sight] = [minus(to, from), minus(ship, from)].map(unit);
      misses.push(Math.acos(reach.reduce((sum, v, i) => sum + v * sight[i], 0)) * 180 / Math.PI);
    }
    return misses;
  });
  expect(misses.length).toBeGreaterThan(5);
  expect(Math.max(...misses)).toBeLessThan(10);
});

test('the ground passes the captain’s window while its frame and the sun stay', async ({ page }) => {
  await openFilm(page);
  const change = await page.evaluate(async () => {
    const boxes = { ground:[70,230,560,70], rail:[20,60,60,90], sill:[330,335,90,12], sun:[316,112,16,10] };
    // The same acting and light, so that only the flight tells them apart.
    const { cabinView, viewPlate } = await import('/js/voidbound/cabin-view.mjs');
    const { compile } = await import('/js/voidbound/shader-program.mjs');
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [1672, 941];
    const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true });
    const image = new Image();
    image.src = '/assets/voidbound/signal-empty.webp';
    await image.decode();
    const plate = gl.createTexture(), textures = new Map([['signal-empty', plate]]);
    gl.bindTexture(gl.TEXTURE_2D, plate);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
    const view = cabinView(gl, compile), reader = gl.createFramebuffer();
    const at = seconds => {
      view.paint(textures, seconds);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, reader);
      gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, textures.get(viewPlate), 0);
      return Object.fromEntries(Object.entries(boxes).map(([name, box]) => {
        const [x, y, w, h] = box.map(v => Math.round(v * 1672 / 1280)), data = new Uint8Array(4 * w * h);
        gl.readPixels(x, 941 - y - h, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data);
        return [name, data];
      }));
    };
    const first = at(0), later = at(10);
    return Object.fromEntries(Object.keys(boxes).map(name =>
      [name, first[name].reduce((sum, v, i) => sum + Math.abs(v - later[name][i]), 0) / first[name].length]));
  });
  expect(change.ground).toBeGreaterThan(8);
  for (const part of ['rail', 'sill', 'sun']) expect(change[part], part).toBeLessThan(1);
});

test('the planet in the window of the engine bay is as fine as the film, up to a clean frame', async ({ page }) => {
  test.slow();
  await openFilm(page, 3344);
  const { fineness, line } = await page.evaluate(async () => {
    const ctx = await window.exposure('air-loss', 4);
    // How much neighbouring pixels differ, as a share of the whole contrast.
    const [w, h] = [400, 300], { data } = ctx.getImageData(280, 520, w, h);
    const light = Array.from({ length: w * h }, (_, i) => data[4 * i + 1]);
    const mean = light.reduce((sum, v) => sum + v) / light.length;
    const contrast = Math.sqrt(light.reduce((sum, v) => sum + (v - mean) ** 2, 0) / light.length);
    let step = 0;
    for (let i = 1; i < light.length; i++) if (i % w) step += Math.abs(light[i] - light[i - 1]);
    // Across the upper left edge of the frame: a pixel that is bluer than what
    // lies on both sides of it is a line that nothing in the room explains.
    const lines = [];
    for (let k = 0; k <= 20; k++) {
      const y = Math.round(2 * (66 + 2 * k)), edge = 2 * (127.6 - (y / 2 - 61) * 29.2 / 47.6);
      const row = ctx.getImageData(Math.round(edge) - 8, y, 24, 1).data;
      const blue = Array.from({ length: 24 }, (_, i) => row[4 * i + 2] - row[4 * i]);
      lines.push(Math.max(...blue) - Math.max(blue[0], ...blue.slice(14)));
    }
    return { fineness: step / light.length / contrast, line: lines.sort((a, b) => a - b)[10] };
  });
  // Large banks of cloud before a clear sea carry most of the contrast.
  expect.soft(fineness).toBeGreaterThan(.06);
  expect(line).toBeLessThan(12);
});

test('the yard’s light does not pump when the runabout passes the Sun', async ({ page }) => {
  test.slow();
  await openFilm(page);
  const sky = await page.evaluate(async () => {
    const levels = [];
    for (let time = 19.4; time < 21.4; time += .05) {
      const { data } = (await window.exposure('shipyard', time)).getImageData(384, 81, 44, 30);
      levels.push(data.reduce((sum, v, i) => sum + (i % 4 === 3 ? 0 : v), 0) / (44 * 30 * 3));
    }
    return levels;
  });
  const lowest = sky.indexOf(Math.min(...sky));
  sky.slice(1).forEach((level, i) => {
    const change = level - sky[i];
    if (i < lowest) expect(change, 'no flash while the boat covers it').toBeLessThan(1);
    // Switched on, it would do half of its way in one of these steps.
    expect(change, 'the light comes back slowly').toBeLessThan(.3 * (sky.at(-1) - sky[lowest]));
  });
});
