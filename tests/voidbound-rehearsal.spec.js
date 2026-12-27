const { test, expect } = require('@playwright/test');
const { graphicsLaunchOptions } = require('../scripts/chromium-launch-options');

test.use({ reducedMotion: 'reduce', launchOptions: graphicsLaunchOptions() });

test.beforeEach(async ({ page }) => {
  test.setTimeout(240000);
  await page.goto('/games/stargazer/');
  test.skip(!await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')), 'WebGL2 unavailable');
});

test('the cover can rehearse both plain and multisampled views of the shell without WebGL errors', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { watchStates, paperContext, drawOnce } = await import('/js/voidbound/rehearsal.mjs');
    const { compile } = await import('/js/voidbound/shader-program.mjs');
    const gl = document.createElement('canvas').getContext('webgl2');
    const paper = paperContext(gl, gl.canvas), planned = watchStates(paper), drawn = watchStates(gl);
    const { program } = compile(gl, '#version 300 es\nprecision highp float; out vec4 colour; void main() { colour = vec4(1.); }');
    paper.useProgram(program);
    // The same shader needs two pipelines. The shell uses a combined depth and stencil buffer.
    for (const samples of [0, 4]) {
      paper.bindFramebuffer(gl.FRAMEBUFFER, paper.createFramebuffer());
      for (const [point, format] of [[gl.COLOR_ATTACHMENT0, gl.RGBA8], [gl.DEPTH_STENCIL_ATTACHMENT, gl.DEPTH24_STENCIL8]]) {
        const part = paper.createRenderbuffer();
        paper.bindRenderbuffer(gl.RENDERBUFFER, part);
        if (samples) paper.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, 4, 4);
        else paper.renderbufferStorage(gl.RENDERBUFFER, format, 4, 4);
        paper.framebufferRenderbuffer(gl.FRAMEBUFFER, point, gl.RENDERBUFFER, part);
      }
      paper.drawArrays(gl.TRIANGLES, 0, 3);
    }
    for (const state of planned.fresh()) drawOnce(gl, state);
    return { error: gl.getError(), planned: planned.described(), drawn: drawn.described() };
  });
  expect(result.error, 'WebGL error during the cover rehearsal').toBe(0);
  expect(result.planned).toHaveLength(2);
  expect(result.drawn).toEqual(result.planned);
});

// On a first visit the graphics card knows none of the programs. The first draw
// of each, and of each new way to blend or kind of picture, stops the film for
// a tenth of a second or more. So the cover must have met them all.
test('the film draws in no state that the cover has not rehearsed', async ({ page }) => {
  const { missing, met } = await page.evaluate(async () => {
    const load = name => import('/js/voidbound/' + name + '.mjs');
    const [{ createVista, createRehearsal }, { watchStates, momentsOf }, { prologue }] = await Promise.all(['vista', 'rehearsal', 'narrative'].map(load));
    const open = HTMLCanvasElement.prototype.getContext;
    let watch, card;
    HTMLCanvasElement.prototype.getContext = function (...how) {
      const context = open.apply(this, how);
      if (this.className === 'orbital-view' && !watch) watch = watchStates(card = context);
      return context;
    };
    const stage = document.createElement('div'), film = createVista(() => {}, 640), seen = [];
    for (const shot of prologue) for (const [seconds, count, voice] of momentsOf(shot, .23)) {
      while (!film(stage, shot.scene, seconds, count, undefined, undefined, undefined, voice)) {
        if (film.needsFallback()) throw new Error('No picture of ' + shot.id);
        await new Promise(resolve => setTimeout(resolve, 20));
      }
      const all = watch.described();
      for (const state of all.slice(seen.length)) seen.push([`${shot.id} ${voice.toFixed(1)} s`, state]);
    }
    HTMLCanvasElement.prototype.getContext = open;
    const twin = createRehearsal(card);
    for (const shot of prologue) for await (const _ of twin.statesOf(shot));
    const rehearsed = new Set(twin.described());
    twin.release();
    const missing = seen.filter(([, state]) => !rehearsed.has(state)).map(([moment, state]) => `${moment}: …${state.slice(-200)}`);
    return { missing, met: seen.length };
  });
  expect(met, 'states in which the film draws').toBeGreaterThan(50);
  expect(missing, 'states that nobody rehearsed').toEqual([]);
});

// The rehearsal uses the programs of the film. It must leave no trace in them.
test('the film looks the same after its rehearsal', async ({ page }) => {
  const differences = await page.evaluate(async () => {
    const load = name => import('/js/voidbound/' + name + '.mjs');
    const [{ createVista }, { momentsOf }, { prologue }] = await Promise.all(['vista', 'rehearsal', 'narrative'].map(load));
    const [lost, yard] = ['lost', 'shipyard'].map(id => prologue.find(shot => shot.id === id));
    async function pictures(rehearse) {
      const film = createVista(() => {}, 640), stage = document.createElement('div');
      const sheet = document.createElement('canvas'), taken = [];
      sheet.width = 640;
      sheet.height = 360;
      const ink = sheet.getContext('2d', { willReadFrequently: true });
      async function show(shot, [seconds, count, voice]) {
        while (!film(stage, shot.scene, seconds, count, undefined, undefined, undefined, voice)) {
          if (film.needsFallback()) throw new Error('No picture of ' + shot.id);
          await new Promise(resolve => setTimeout(resolve, 20));
        }
        ink.drawImage(stage.querySelector('canvas'), 0, 0);
        taken.push(ink.getImageData(0, 0, 640, 360).data);
      }
      await show(lost, momentsOf(lost).next().value);
      if (rehearse) await film.warm(prologue, () => new Promise(resolve => setTimeout(resolve, 0, true)));
      for (const shot of [lost, yard]) for (const moment of momentsOf(shot, 5)) await show(shot, moment);
      film(stage, null);
      return taken;
    }
    const plain = await pictures(false), rehearsed = await pictures(true);
    return plain.map((data, i) => data.reduce((most, value, k) => Math.max(most, Math.abs(value - rehearsed[i][k])), 0));
  });
  expect(differences.length).toBeGreaterThan(10);
  expect(Math.max(...differences), 'largest difference of a channel').toBeLessThanOrEqual(2);
});
