const { test, expect } = require('@playwright/test');
const { graphicsLaunchOptions } = require('../scripts/chromium-launch-options');

test.use({
  viewport: { width: 375, height: 720 },
  reducedMotion: 'reduce',
  launchOptions: graphicsLaunchOptions(),
});

test.beforeEach(async ({ page }) => {
  await page.goto('/games/stargazer/');
  test.skip(!await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')),
    'The still player has no animated overlays or model preparation.');
});

test('preparing the next picture during dialogue preserves the same frame as seeking straight to it', async ({ page }) => {
  test.slow();
  const comparisons = await page.evaluate(async () => {
    const { createVista } = await import('/js/voidbound/vista.mjs');
    const { contact } = await import('/js/voidbound/flight-time.mjs');
    const buffer = document.createElement('canvas');
    buffer.width = 640;
    buffer.height = 360;
    const ctx = buffer.getContext('2d', { willReadFrequently:true });
    const stage = document.createElement('div');
    async function sample(paint, scene, time) {
      stage.replaceChildren();
      while (!paint(stage,scene,time)) {
        if (paint.needsFallback()) throw new Error('Could not render '+scene);
        await new Promise(requestAnimationFrame);
      }
      ctx.drawImage(stage.querySelector('canvas'),0,0,640,360);
      return ctx.getImageData(0,0,640,360).data;
    }
    const warm = createVista(() => {},640);
    await sample(warm,'lost',1);
    const results = {};
    for (const [scene, time] of [['signal',3], ['jump',contact], ['blackout',2]]) {
      await warm.prepare(scene);
      const frame = await sample(warm,scene,time);
      const seek = createVista(() => {},640);
      const direct = await sample(seek,scene,time);
      seek(stage,null);
      let bright = 0, change = 0;
      for (let i=0; i<frame.length; i++) {
        if (i%4 === 3) continue;
        if (frame[i] > 90) bright++;
        change += Math.abs(direct[i]-frame[i]);
      }
      results[scene] = { bright, difference:change/(640*360*3) };
    }
    warm(stage,null);
    return results;
  });
  for (const [scene, frame] of Object.entries(comparisons)) {
    expect(frame.bright, scene+' has visible detail').toBeGreaterThan(1000);
    expect(frame.difference, scene+' matches the direct seek').toBeLessThan(1);
  }
});

test('on a phone the portrait and jump timer leave no trace over the next speaker', async ({ page }) => {
  const [speaker, clock, cleanClock, engineering, replay] = await page.evaluate(async () => {
    const { createCloseups } = await import('/js/voidbound/closeup.mjs');
    const { prologue } = await import('/js/voidbound/narrative.mjs');
    const { jumpStart } = await import('/js/voidbound/flight-clock.mjs');
    const paint = await createCloseups();
    const canvas = document.createElement('canvas');
    canvas.width = innerWidth;
    canvas.height = innerHeight;
    const ctx = canvas.getContext('2d',{ willReadFrequently:true });
    function visiblePixels(scene,time,overlay = true) {
      const shot = prologue.find(s => s.scene === scene);
      if (!overlay) ctx.clearRect(0,0,canvas.width,canvas.height);
      paint(ctx,shot,time,.72,overlay);
      const pixels = ctx.getImageData(0,0,canvas.width,canvas.height).data;
      let n = 0;
      for (let i=3; i<pixels.length; i+=4) if (pixels[i]) n++;
      return n;
    }
    // Mara is in the main picture. She needs no overlay.
    return [visiblePixels('lost',2), visiblePixels('jump',jumpStart+3), visiblePixels('jump',jumpStart+3,false),
      visiblePixels('blackout',2), visiblePixels('lost',2)];
  });
  expect(speaker).toBeGreaterThan(1000);
  expect(clock).toBeGreaterThan(100);
  expect(clock).toEqual(cleanClock);
  expect(engineering).toBe(0);
  expect(replay).toEqual(speaker);
});

// Large pictures come to the graphics card in bands, so that none of them holds
// up a sentence. A viewer must not see a seam, and a shot that has begun must
// not wait for the rest.
test('a picture that comes in bands is the same as one that comes whole', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { uploadInBands } = await import('/js/voidbound/gentle-upload.mjs');
    const width = 2000, height = 1301;
    const drawing = new OffscreenCanvas(width,height), ctx = drawing.getContext('2d');
    // No row looks like another.
    for (let y=0; y<height; y++) {
      ctx.fillStyle = `rgb(${y%256} ${y>>3} ${(y*37)%256})`;
      ctx.fillRect(0,y,width,1);
    }
    const picture = await createImageBitmap(drawing,{ imageOrientation:'flipY' });
    const gl = document.createElement('canvas').getContext('webgl2');
    const empty = () => {
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,width,height);
      return texture;
    };
    const pixels = texture => {
      gl.bindFramebuffer(gl.FRAMEBUFFER,gl.createFramebuffer());
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);
      const data = new Uint8Array(width*height*4);
      gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,data);
      return data;
    };
    const whole = empty();
    gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,picture);
    const banded = empty();
    let waits = 0;
    const complete = await uploadInBands(gl,banded,picture,async () => ++waits > 0);
    const expected = pixels(whole), seen = pixels(banded);
    let left = 1;
    const stopped = await uploadInBands(gl,empty(),picture,async () => left-- > 0);
    return { complete, waits, stopped, error:gl.getError(), same:expected.every((v,i) => v === seen[i]) };
  });
  expect(result.same, 'every row lies in its place').toBe(true);
  expect(result.error).toBe(0);
  expect(result.complete).toBe(true);
  expect(result.waits, 'the film gets a turn between the bands').toBeGreaterThan(1);
  expect(result.stopped, 'an upload that has to stop reports it').toBe(false);
});

// The worker only keeps the page free. A picture with clear places is the one
// that decoders treat differently.
for (const worker of ['with a worker', 'without a worker']) test('a picture '+worker+' decodes to the same pixels as on the page', async ({ page }) => {
  if (worker === 'without a worker') await page.route('**/decode-worker.mjs*', route => route.abort());
  const farthest = await page.evaluate(async () => {
    const { decodeBitmap } = await import('/js/voidbound/bitmaps.mjs');
    const file = await (await fetch('/assets/voidbound/collector.webp')).blob();
    const pixels = bitmap => {
      const canvas = new OffscreenCanvas(bitmap.width,bitmap.height), ctx = canvas.getContext('2d');
      ctx.drawImage(bitmap,0,0);
      return ctx.getImageData(0,0,bitmap.width,bitmap.height).data;
    };
    const way = { imageOrientation:'flipY' };
    const [expected, seen] = (await Promise.all([createImageBitmap(file,way), decodeBitmap(file,way)])).map(pixels);
    return expected.length === seen.length ? expected.reduce((most,v,i) => Math.max(most,Math.abs(v-seen[i])),0) : 'another size';
  });
  expect(farthest).toBe(0);
});

test('steady frames reuse shader locations even when a shader omits a uniform', async ({ page }) => {
  const repeated = await page.evaluate(async () => {
    const { createVista } = await import('/js/voidbound/vista.mjs');
    const paint = createVista(() => {}, 960), stage = document.createElement('div');
    // The voice clock brings the hill into view. Without it the same shot shows Earth.
    const draw = voice => paint(stage, 'lost', 3, 0, undefined, undefined, undefined, voice);
    const moments = [undefined, 3];
    for (const voice of moments) {
      while (!draw(voice)) {
        if (paint.needsFallback()) throw new Error('The opening could not be drawn');
        await new Promise(requestAnimationFrame);
      }
    }
    const gl = stage.querySelector('canvas').getContext('webgl2');
    const lookup = gl.getUniformLocation, seen = new Map(), repeats = new Set();
    gl.getUniformLocation = function (program, name) {
      if (!seen.has(program)) seen.set(program, new Set());
      if (seen.get(program).has(name)) repeats.add(name);
      seen.get(program).add(name);
      return lookup.call(this, program, name);
    };
    try {
      for (const voice of moments) {
        if (!draw(voice) || !draw(voice)) throw new Error('The opening stopped rendering');
      }
      return [...repeats];
    } finally {
      gl.getUniformLocation = lookup;
      paint(stage, null);
    }
  });
  expect(repeated).toEqual([]);
});
