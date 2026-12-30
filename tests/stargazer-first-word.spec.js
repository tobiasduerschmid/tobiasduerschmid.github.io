// The story clip after exercise 3: it is drawn live in the shared player and leads into exercise 4.
const { test, expect } = require('@playwright/test');
const { finishedVoyage } = require('./helpers/stargazer-voyages');
const { auditInteractiveState } = require('./a11y-helpers');
const { graphicsLaunchOptions } = require('../scripts/chromium-launch-options');

test.describe.configure({ timeout: 120000 });
test.use({ launchOptions: [async ({ browserName, launchOptions }, use) => use(browserName === 'chromium' ? graphicsLaunchOptions() : launchOptions), { scope: 'worker' }] });

const film = page => page.getByRole('dialog', { name: 'The First Word', exact: true });
const button = (page, name) => film(page).getByRole('button', { name, exact: true });
const sound = page => film(page).locator('[data-film-sound]');
const caption = page => film(page).locator('[data-film-caption]');
const heard = page => sound(page).evaluate(audio => audio.currentTime);
// The scenes in the glass library take a while to load for somebody who jumps into them.
const patient = { timeout: 200000 };
const jumpTo = (page, time) => film(page).getByRole('slider').evaluate((slider, to) => {
  slider.value = to;
  for (const name of ['input', 'change']) slider.dispatchEvent(new Event(name, { bubbles: true }));
}, time);
/** How bright the picture is on average, 0 to 1, and how much its parts differ. */
async function lightOf(page) {
  const picture = await film(page).locator('[data-film-picture]').screenshot();
  return page.evaluate(async png => {
    const bitmap = await createImageBitmap(await (await fetch('data:image/png;base64,'+png)).blob());
    const pen = Object.assign(document.createElement('canvas'), { width: 64, height: 36 }).getContext('2d');
    pen.drawImage(bitmap, 0, 0, 64, 36);
    const { data } = pen.getImageData(0, 0, 64, 36), light = Array.from({ length: 64*36 }, (_, i) => (data[4*i]+data[4*i+1]+data[4*i+2])/765);
    return { mean: light.reduce((a, b) => a+b)/light.length, contrast: Math.max(...light)-Math.min(...light) };
  }, picture.toString('base64'));
}

let problems;
test.beforeEach(async ({ page }) => {
  problems = [];
  page.on('pageerror', error => problems.push(error.message));
  page.on('response', answer => { if (answer.status() >= 400) problems.push(`${answer.status()} ${answer.url()}`); });
  await page.addInitScript(() => { Element.prototype.requestFullscreen = () => Promise.reject(new Error('Not in this test')); });
  await page.addInitScript(voyage => localStorage.setItem('stargazer-voyage', voyage), JSON.stringify(await finishedVoyage('keep-watching')));
  await page.goto('/games/stargazer/?clip=keep-watching');
});
test.afterEach(() => expect(problems).toEqual([]));

test('the title page of The First Word is accessible', async ({ page }) => {
  await expect(button(page, 'Play clip')).toBeVisible();
  await auditInteractiveState(page, 'the title page of The First Word');
});

test('The First Word plays with its captions, and they leave what one reads free', async ({ page }) => {
  await button(page, 'Play clip').click();
  await expect.poll(() => heard(page), { timeout: 60000 }).toBeGreaterThan(2.5);
  await expect(caption(page)).toContainText('Malik: We’re through the rubble, Captain.');
  const middle = locator => locator.evaluate(element => { const { top, bottom } = element.getBoundingClientRect(); return (top+bottom)/2; });
  const picture = await middle(film(page).locator('[data-film-picture]'));
  expect(await middle(caption(page))).toBeGreaterThan(picture);
  // Mara asks what the sign at the lower edge means.
  await jumpTo(page, 128);
  await expect(caption(page)).toContainText('Big one, something, little one.', { timeout: 60000 });
  expect(await middle(caption(page))).toBeLessThan(picture);
});

test('the Captain’s call stays clear of the controls on a paused landscape phone', async ({ page }) => {
  const { said } = await import('../js/voidbound/first-word/first-word-times.mjs');
  await button(page, 'Reduce motion').click();
  await button(page, 'Play clip').click();
  await expect.poll(() => heard(page), { timeout: 60000 }).toBeGreaterThan(.5);
  await button(page, 'Pause').click();
  await page.setViewportSize({ width: 780, height: 390 });
  const top = button(page, 'Read the scene');
  const bottom = button(page, 'Captions');
  for (const [time, words] of [[said('That was one fifty-seven')+.2, 'That was one fifty-seven'], [said('Come back')+.2, 'Come back.']]) {
    await jumpTo(page, time);
    await expect(caption(page)).toContainText(words);
    const text = await caption(page).boundingBox();
    const above = await top.boundingBox();
    expect(text.y).toBeGreaterThan(above.y + above.height);
    expect(text.y + text.height).toBeLessThan((await bottom.boundingBox()).y);
  }
});

test('whoever jumps into the glass library sees it, and the clip goes on from there to its last scene', async ({ page }) => {
  test.setTimeout(400000);
  await button(page, 'Play clip').click();
  await expect.poll(() => heard(page), { timeout: 60000 }).toBeGreaterThan(.5);
  await jumpTo(page, 446.4);
  await expect(caption(page)).toContainText('Sophia: It’s the light through the plate.', patient);
  await expect.poll(() => heard(page), patient).toBeGreaterThan(447);
  const { mean, contrast } = await lightOf(page);
  expect(mean).toBeGreaterThan(.02);
  expect(contrast).toBeGreaterThan(.3);
  const { said } = await import('../js/voidbound/first-word/first-word-times.mjs');
  const { cross, riseTime } = await import('../js/voidbound/first-word/glass-edit.mjs');
  const { begins, onDescent, onReturn } = await import('../js/voidbound/first-word/glass-scenes.mjs');
  const position = film(page).getByRole('slider');
  await jumpTo(page, begins + onDescent.depth + .2);
  await expect(position).toHaveAttribute('aria-valuetext', /No floor in sight/, patient);
  await expect(caption(page)).toContainText('A breath inside the helmet', patient);
  await jumpTo(page, cross + .5);
  await expect(position).toHaveAttribute('aria-valuetext', /Six each/, patient);
  await expect(caption(page)).toContainText('Two soft puffs of gas', patient);
  await jumpTo(page, begins + onReturn.inside + .68);
  await expect(position).toHaveAttribute('aria-valuetext', /Through her visor/, patient);
  await expect(caption(page)).toContainText('A breath inside the helmet', patient);
  await jumpTo(page, begins + onReturn.inside + 5.2);
  await expect(position).toHaveAttribute('aria-valuetext', /Through her visor/, patient);
  await expect(caption(page)).toContainText('A softer breath', patient);
  await jumpTo(page, riseTime(5.4));
  await expect(position).toHaveAttribute('aria-valuetext', /She waits/, patient);
  await expect(caption(page)).toContainText('Gloves rustle', patient);
  await jumpTo(page, said('Come back') - 1.2);
  await expect(caption(page)).toHaveText('Captain: That was one fifty-seven, Sophia.', patient);
  await expect(caption(page)).toHaveText('Captain: Come back.', patient);
  await expect(caption(page)).toContainText('Captain: Mara, give them all the light we have.', patient);
  await expect.poll(() => heard(page), patient).toBeGreaterThan(said('Mara, give them') + 1.5);
});

test('the clip plays from the landing into the glass library', async ({ page }) => {
  test.setTimeout(400000);
  await button(page, 'Play clip').click();
  await expect.poll(() => heard(page), { timeout: 60000 }).toBeGreaterThan(.5);
  await jumpTo(page, 336.5);
  await expect(caption(page)).toContainText('Sophia: Captain, we’ve found them!', patient);
  await expect.poll(() => heard(page), patient).toBeGreaterThan(341.5);
  expect((await lightOf(page)).contrast).toBeGreaterThan(.2);
});

test('if the glass library cannot be loaded, its scenes stand as pictures while the voices go on', async ({ page }) => {
  await page.route('**/first-word-archive-*', route => route.abort());
  await button(page, 'Play clip').click();
  await expect.poll(() => heard(page), { timeout: 60000 }).toBeGreaterThan(.5);
  await jumpTo(page, 442.5);
  await expect(caption(page)).toContainText('Malik: Hold still.', patient);
  await expect(film(page).locator('[data-film-picture] img')).toBeVisible();
  const { contrast } = await lightOf(page);
  expect(contrast).toBeGreaterThan(.3);
  await expect.poll(() => heard(page), patient).toBeGreaterThan(444);
});

test('without motion one picture of the glass library stands while its scene is heard', async ({ page }) => {
  test.setTimeout(400000);
  await button(page, 'Reduce motion').click();
  await button(page, 'Play clip').click();
  await expect.poll(() => heard(page), { timeout: 60000 }).toBeGreaterThan(.5);
  await jumpTo(page, 435.2);
  await expect.poll(() => heard(page), patient).toBeGreaterThan(436);
  await button(page, 'Captions').click();
  const picture = () => film(page).locator('[data-film-picture]').screenshot();
  const before = await picture();
  await expect.poll(() => heard(page), patient).toBeGreaterThan(438);
  expect((await picture()).equals(before)).toBe(true);
});

test('The First Word leads into the exercise after it', async ({ page }) => {
  await button(page, 'Skip clip').click();
  await expect(page.getByRole('dialog', { name: 'Last Light' })).toBeVisible();
});

test('with reduced flicker the picture darkens where the camera flies past bright stone', async ({ page }) => {
  await button(page, 'Reduce flicker').click();
  await button(page, 'Play clip').click();
  await expect.poll(() => heard(page), { timeout: 60000 }).toBeGreaterThan(.5);
  const brightness = async time => {
    await jumpTo(page, time);
    await expect.poll(() => heard(page), { timeout: 60000 }).toBeGreaterThan(time+.1);
    return film(page).locator('.clip-veil').evaluate(veil => 1-Number(veil.style.opacity));
  };
  expect(await brightness(30)).toBeLessThan(.6);
  expect(await brightness(60)).toBe(1);
});

test('partly covered pixels follow the glass across a bright backdrop without flicker', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const T = await import('/js/vendor/three/0.185.1/three.module.min.js');
    const { glassFocus, learn, tell } = await import('/js/voidbound/first-word/archive-soft.mjs');
    const renderer = new T.WebGLRenderer();
    const size = 48;
    const target = new T.WebGLRenderTarget(size, size, { type:T.HalfFloatType, samples:4 });
    const camera = new T.PerspectiveCamera(90, 1, .03, 420);
    const scene = new T.Scene();
    scene.userData.behind = new T.Color(0, 0, 0);
    const plane = (width, distance, colour, transparent) => {
      const material = new T.ShaderMaterial({
        vertexShader:'void main(){ gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader:'void main(){ gl_FragColor=vec4('+colour+'); }',
        transparent, depthWrite:!transparent,
      });
      const mesh = new T.Mesh(new T.PlaneGeometry(width, width), material);
      mesh.position.z = -distance;
      scene.add(mesh);
      return mesh;
    };
    const wall = plane(12, 4, '.75,.75,.75,1.', false);
    const pane = plane(2, 2, '.25,.75,.75,.5', true);
    pane.rotation.z = .32;
    const focus = glassFocus();
    focus.on(pane);
    const read = new Uint16Array(4*size*size);
    let maxError = 0, edges = 0, minContrast = Infinity;
    try {
      for (const offset of [0, .024, .049, .071]) {
        pane.position.x = offset;
        learn(scene);
        tell(renderer, scene, camera, new T.Vector3(4, .018, .036));
        renderer.setRenderTarget(target);
        renderer.render(scene, camera);
        renderer.setRenderTarget(null);
        renderer.readRenderTargetPixels(target, 0, 0, size, size, read);
        const pixels = Float32Array.from(read, T.DataUtils.fromHalfFloat);
        // Red measures the actual fraction of each pixel covered by the
        // moving pane. Its blur must interpolate by that very same fraction.
        const centre = 4*(size+1)*size/2;
        const wallBlur = pixels[3], paneBlur = pixels[centre+3];
        const contrast = wallBlur-paneBlur;
        minContrast = Math.min(minContrast, contrast);
        maxError = Math.max(maxError, Math.abs(pixels[centre]-.50), Math.abs(pixels[0]-.75));
        for (let i = 0; i < pixels.length; i += 4) {
          const coverage = (.75-pixels[i])/.25;
          if (coverage > .01 && coverage < .99) edges++;
          const expected = wallBlur-coverage*contrast;
          maxError = Math.max(maxError, Math.abs(pixels[i+3]-expected), Math.abs(pixels[i+1]-.75));
        }
      }
    } finally {
      focus.dispose();
      for (const mesh of [wall, pane]) { mesh.geometry.dispose(); mesh.material.dispose(); }
      target.dispose();
      renderer.dispose();
    }
    return { edges, minContrast, maxError };
  });
  expect(result.edges).toBeGreaterThan(0);
  expect(result.minContrast).toBeGreaterThan(.1);
  expect(result.maxError).toBeLessThan(.01);
});
