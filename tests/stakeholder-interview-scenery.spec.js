const {test, expect} = require('@playwright/test');
const {PNG} = require('playwright-core/lib/utilsBundle');
const {enterInterview, portraitArtwork, withoutLivingPaintings} = require('./helpers/stakeholder-interview');

const mars = '/SEBook/interviews/mars-friends/';
const concert = '/SEBook/interviews/concert-cues/';
const animation = /\/scenes\/(?:motion\/[^/]+|opening\/[^/]+\/motion)\.svg$/;
const seattleMotion = {
  ferry:'#ferry-crossing', rain:'.rain-sheet', clouds:'.cloud-bank',
  leaves:'.vine-leaf', vine:'.vine-shoot', treetops:'.fir-tip',
  ripples:'.water-gust', reflections:'.reflection',
};

// The scenery lives in an SVG iframe. Its local matrices capture both CSS and
// SVG animation independently of the briefing camera panning over the iframe.
async function sampleScenery(frame, {selectors, minFrames = 1, minDuration = 0}) {
  const details = Object.entries(selectors).map(([name, selector]) => {
    const item = frame.contentDocument.querySelector(selector);
    if (!item) throw new Error('Missing scenery detail ' + name);
    return [name, item];
  });
  const samples = [];
  const start = performance.now();
  do {
    await new Promise(resolve => requestAnimationFrame(resolve));
    samples.push(Object.fromEntries(details.map(([name, item]) => {
      const {a, b, c, d, e, f} = item.getCTM();
      return [name, [a, b, c, d, e, f].join(',')];
    })));
  } while (samples.length < minFrames || performance.now() - start < minDuration);
  return samples;
}

function meanColorChange(first, second, left, right) {
  let sum = 0, channels = 0;
  for (let y = Math.floor(first.height * .18); y < first.height * .7; y++) {
    for (let x = Math.floor(first.width * left); x < first.width * right; x++) {
      const offset = (y * first.width + x) * 4;
      for (let c = 0; c < 3; c++) sum += Math.abs(first.data[offset + c] - second.data[offset + c]);
      channels += 3;
    }
  }
  return sum / channels;
}

test('page dark styling preserves the painted scenery and the speaker’s colors', async ({page}) => {
  await page.emulateMedia({colorScheme:'dark', reducedMotion:'reduce'});
  await enterInterview(page, mars);
  const stage = page.getByRole('region', {name:'Stakeholder reply'});
  await stage.getByLabel('Read dialogue aloud').uncheck();
  await expect(stage.locator('[data-stage-portrait]')).toHaveAttribute('data-face-state', 'ready');
  const scene = stage.locator('.interview-stage__scene');
  const still = PNG.sync.read(await scene.screenshot());
  await page.emulateMedia({colorScheme:'dark', reducedMotion:'no-preference'});
  await expect(stage.locator('.interview-scene-motion')).toBeVisible();
  await page.getByRole('button', {name:'Pause scenery', exact:true}).click();
  const before = PNG.sync.read(await scene.screenshot());

  // Reproduce two separate effects of a page-level dark theme: a dark frame
  // canvas and new paint colors for inline SVG. The interface may take either.
  await page.addStyleTag({content:`
    @layer browserTheme { html, iframe { color-scheme: dark !important; } }
    svg [fill]:not([fill^="url"]):not([fill="none"]) { fill: #cabfaf !important; }
    svg stop { stop-color: #362d28 !important; }
  `});
  const after = PNG.sync.read(await scene.screenshot());
  expect.soft(meanColorChange(still, before, .12, .32), 'adding the weather preserves the still painting').toBeLessThan(5);
  expect.soft(meanColorChange(before, after, .12, .32), 'the kitchen stays visible through the weather').toBeLessThan(3);
  expect.soft(meanColorChange(before, after, .45, .55), 'Ari keeps his skin and costume colors').toBeLessThan(3);
});

test('Chrome automatic darkening preserves the Mars surface through the orbital window', async ({page, browserName}) => {
  test.skip(browserName !== 'chromium', 'Chrome browser setting');
  await page.emulateMedia({colorScheme:'dark', reducedMotion:'reduce'});
  await enterInterview(page, mars);
  const stage = page.getByRole('region', {name:'Stakeholder reply'});
  await stage.getByLabel('Read dialogue aloud').uncheck();
  await page.getByRole('button', {name:/^Val Orbital/}).click();
  await expect(stage.getByText('Space station in Mars orbit', {exact:true})).toBeVisible();
  const scene = stage.locator('.interview-stage__scene');
  const before = PNG.sync.read(await scene.screenshot());
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setAutoDarkModeOverride', {enabled:true});
  const after = PNG.sync.read(await scene.screenshot());
  expect(meanColorChange(before, after, .16, .32), 'the Martian terrain keeps its painted colors').toBeLessThan(3);
});

test('the page preloads interview scenes even while the conversation data is still arriving', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  const backdrop = '/assets/stakeholder-interviews/scenes/mars-orbital-station.svg';
  let release;
  const delayed = new Promise(resolve => { release = resolve; });
  await page.route('**/mars-friends/scenario.json', async route => { await delayed; await route.continue(); });
  const transfers = [];
  page.on('requestfinished', request => {
    if (new URL(request.url()).pathname === backdrop) transfers.push(request);
  });
  try {
    await page.goto(mars, {waitUntil:'commit'});
    await expect.poll(() => transfers.length, {message:'Val’s backdrop is available before the player starts'}).toBe(1);
    release();
    await page.getByRole('button', {name:'Skip to interviews'}).click();
    await page.getByRole('button', {name:/Val Orbital/}).click();
    const stage = page.getByRole('region', {name:'Stakeholder reply'});
    await expect(stage.getByText('Space station in Mars orbit', {exact:true})).toBeVisible();
    await expect(stage.locator('img.interview-stage__set')).toHaveJSProperty('complete', true);
    expect(transfers).toHaveLength(1);
  } finally {
    release();
  }
});

test('the briefing preloads interview scenes and a slow backdrop never replaces a complete frame', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  const {scenario} = await (await page.request.get(mars + 'scenario.json')).json();
  const [ari, noor, val] = scenario.stakeholders;
  let releaseAri, releaseNoor;
  const waitingAri = new Promise(resolve => { releaseAri = resolve; });
  const waitingNoor = new Promise(resolve => { releaseNoor = resolve; });
  await page.route('**' + ari.scene.backdrop, async route => { await waitingAri; await route.continue(); });
  await page.route('**' + noor.scene.backdrop, async route => { await waitingNoor; await route.continue(); });
  const requested = [ari, noor].map(person => page.waitForRequest('**' + person.scene.backdrop));
  try {
    await page.goto(mars, {waitUntil:'domcontentloaded'});
    await page.getByRole('region', {name:'Opening briefing'}).waitFor();
    await Promise.all(requested);
    await page.getByRole('button', {name:'Skip to interviews'}).click();
    const stage = page.getByRole('region', {name:'Stakeholder reply'});
    const scene = stage.locator('.interview-stage__scene');
    const head = portraitArtwork(stage).getByTestId('song-hero-head');
    const image = scene.locator('img.interview-stage__set');

    await expect(stage.getByText('Loading the scene for Ari…')).toBeVisible();
    await expect(head).toHaveCount(0);
    await expect(image).toHaveCount(0);
    releaseAri();

    async function expectCompleteScene(person) {
      await expect(scene.getByText(person.name, {exact:true})).toBeVisible();
      await expect(head).toBeVisible();
      await expect(image).toHaveAttribute('src', person.scene.backdrop);
      await expect.poll(() => image.evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);
    }
    await expectCompleteScene(ari);

    const choose = person => page.getByRole('button', {name:person.name + ' ' + person.role, exact:true}).click();
    await choose(noor);
    await expectCompleteScene(ari);
    await choose(val);
    await expectCompleteScene(val);
    const finishing = page.waitForResponse('**' + noor.scene.backdrop);
    releaseNoor();
    await finishing;
    await expectCompleteScene(val);
    await choose(noor);
    await expectCompleteScene(noor);
  } finally {
    releaseAri();
    releaseNoor();
  }
});

test('the briefing preloads interview scenes and Val appears together with the Mars surface', async ({page}) => {
  const surface = '**/underlays/mars-orbital-station.webp';
  let release;
  const delayed = new Promise(resolve => { release = resolve; });
  await page.route(surface, async route => { await delayed; await route.continue(); });
  try {
    await page.goto(mars, {waitUntil:'domcontentloaded'});
    await page.getByRole('button', {name:'Skip to interviews'}).click();
    const stage = page.getByRole('region', {name:'Stakeholder reply'});
    const location = place => stage.getByText(place, {exact:true});
    await expect(location('Kitchen in Seattle, Earth')).toBeVisible();
    await page.getByRole('button', {name:/Val Orbital/}).click();
    await expect(stage.getByText('Loading the scene for Val…')).toBeVisible();
    await expect(location('Kitchen in Seattle, Earth')).toBeVisible();
    await expect(location('Space station in Mars orbit')).toBeHidden();
    release();
    await expect(location('Space station in Mars orbit')).toBeVisible();
    const terrain = stage.locator('img[src$="/underlays/mars-orbital-station.webp"]');
    await expect(terrain).toBeVisible();
    expect(await terrain.evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);
  } finally {
    release();
  }
});

test('a missing painting gets a complete still and revisiting the speaker retries the scene', async ({page}) => {
  await page.emulateMedia({reducedMotion:'no-preference'});
  const painting = '**/underlays/mars-friends.webp';
  await page.route(painting, route => route.abort());
  await enterInterview(page, mars);
  const stage = page.getByRole('region', {name:'Stakeholder reply'});
  const noor = page.getByRole('button', {name:/^Noor Astronaut/});
  await noor.click();
  const still = stage.locator('img.interview-stage__set');
  await expect(still).toHaveAttribute('src', /habitat-breakfast\/vector\.svg$/);
  await expect.poll(() => still.evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
  await expect(stage.locator('.interview-scene-motion')).toHaveCount(0);
  await expect(stage.getByLabel('Reply transcript')).not.toBeEmpty();
  await page.unroute(painting);
  await page.getByRole('button', {name:/^Ari Friend/}).click();
  await expect(stage.getByText('Ari', {exact:true})).toBeVisible();
  await noor.click();
  await expect(still).toHaveAttribute('src', /mars-friends\.svg#in-motion$/);
  await expect(stage.locator('.interview-scene-motion')).toBeVisible();
});

test('a slow moving layer keeps the full static station visible until it can take over', async ({page}) => {
  await page.emulateMedia({reducedMotion:'no-preference'});
  const backdrop = '/assets/stakeholder-interviews/scenes/mars-orbital-station.svg';
  const motion = backdrop.replace('/scenes/', '/scenes/motion/');
  let release;
  const waiting = new Promise(resolve => { release = resolve; });
  await page.route('**' + motion, async route => { await waiting; await route.continue(); });
  try {
    await page.goto(mars);
    await page.getByRole('button', {name:'Skip to interviews'}).click();
    const moving = page.waitForRequest('**' + motion);
    await page.getByRole('button', {name:/Val Orbital/}).click();
    await moving;
    const stage = page.getByRole('region', {name:'Stakeholder reply'});
    const image = stage.locator('img.interview-stage__set');
    const layer = stage.locator('.interview-scene-motion iframe');
    await expect(image).toHaveAttribute('src', backdrop);
    await expect(layer).toBeHidden();
    await page.getByRole('button', {name:'Pause scenery'}).click();
    release();
    await expect.poll(() => layer.evaluate(frame => frame.contentDocument?.documentElement.localName)).toBe('svg');
    await expect(layer).toBeHidden();
    await expect(image).toHaveAttribute('src', backdrop);
    await page.getByRole('button', {name:'Play scenery'}).click();
    await expect(layer).toHaveAttribute('src', motion);
    await expect(layer).toBeVisible();
    await expect(image).toHaveAttribute('src', backdrop + '#in-motion');
  } finally {
    release();
  }
});

test('pausing scenery holds the painted frame and resumes its motion in the briefing and interview', async ({page}) => {
  await withoutLivingPaintings(page);
  // Keep the toolbar stationary while moving from the briefing into the interview.
  await page.addInitScript(() => Object.defineProperty(document, 'fullscreenEnabled', {value:false}));
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto(mars);
  const pause = page.getByRole('button', {name:'Pause scenery', exact:true});
  const play = page.getByRole('button', {name:'Play scenery', exact:true});

  async function checkPauseAndResume(scene, selectors, readTime) {
    const frame = scene.getByTitle('Background scenery');
    await expect(frame).toBeVisible();
    await pause.click();
    await expect(play).toBeVisible();
    await expect(frame).toBeVisible();
    // A CSS pause takes effect on the SVG document's next painted frame.
    await frame.evaluate(async frame => {
      await Promise.all(frame.contentDocument.getAnimations().map(animation => animation.ready));
      await new Promise(resolve => frame.contentWindow.requestAnimationFrame(resolve));
    });
    // Observe long enough to catch motion even at the slower dialogue cadence.
    const [held, ...paused] = await frame.evaluate(sampleScenery, {selectors, minFrames:6, minDuration:250});
    for (const pose of paused) expect(pose).toEqual(held);
    const time = () => frame.evaluate(readTime);
    const pausedTime = await time();
    await play.click();
    await expect.poll(time).toBeGreaterThan(pausedTime);
    for (const [name, value] of Object.entries(held)) {
      await expect.poll(async () => {
        const [pose] = await frame.evaluate(sampleScenery, {selectors});
        return pose[name];
      }, {message:name + ' resumes after playing scenery'}).not.toEqual(value);
    }
    await expect(pause).toBeVisible();
  }

  const briefing = page.getByRole('region', {name:'Opening briefing'});
  await checkPauseAndResume(briefing, {dust:'.drift', leaves:'.vine-leaf'},
    frame => frame.contentDocument.querySelector('.drift').getAnimations()[0].currentTime);

  await page.getByRole('button', {name:'Skip to interviews'}).click();
  const stage = page.getByRole('region', {name:'Stakeholder reply'});
  const sceneTime = frame => frame.contentDocument.documentElement.getCurrentTime();
  await checkPauseAndResume(stage, {...seattleMotion, crests:'.wave-crest', rings:'.rain-rings ellipse'}, sceneTime);

  await page.getByRole('button', {name:/^Noor Astronaut/}).click();
  await expect(stage.getByText('Surface habitat on Mars', {exact:true})).toBeVisible();
  await checkPauseAndResume(stage, {
    vortex:'.dust-lift', vine:'.vine-shoot', leaves:'.vine-leaf', rover:'#survey-rover',
  }, sceneTime);
});

// Compare motion with the frames delivered on this display, independent of refresh rate.
function motionChanges(samples, motion) {
  return samples.filter((pose, i) => i > 0 && pose[motion] !== samples[i - 1][motion]).length;
}

async function checkDialogueMotion(stage, selectors) {
  const layer = stage.getByTitle('Background scenery');
  for (const speaker of ['student', 'stakeholder']) {
    await expect(stage).toHaveAttribute('data-speaking', speaker);
    const samples = await layer.evaluate(sampleScenery, {selectors, minFrames:9, minDuration:450});
    for (const motion of Object.keys(selectors)) {
      const changes = motionChanges(samples, motion);
      expect(changes, motion + ' keeps moving during ' + speaker).toBeGreaterThan(0);
      expect(changes, motion + ' yields to the portrait during ' + speaker).toBeLessThan(samples.length / 2);
    }
    if (speaker === 'student') await stage.locator('audio').evaluate(clip => { clip.currentTime = clip.duration - .1; });
  }
}

test('the portrait gets most frames while the ferry, weather and plants move through the question and the reply', async ({page}) => {
  await page.emulateMedia({reducedMotion:'no-preference'});
  await enterInterview(page, mars);
  const stage = page.getByRole('region', {name:'Stakeholder reply'});
  await expect(stage.getByTitle('Background scenery')).toBeVisible();
  await page.getByRole('group', {name:'Your next turn'}).getByRole('button', {name:/last Saturday didn't go to plan/}).click();
  await checkDialogueMotion(stage, seattleMotion);
});

test('Val’s satellites and terrain yield frames during dialogue and resume full motion after her reply', async ({page}) => {
  await page.emulateMedia({reducedMotion:'no-preference'});
  await enterInterview(page, mars);
  const stage = page.getByRole('region', {name:'Stakeholder reply'});
  await page.getByRole('button', {name:/^Val Orbital/}).click();
  const layer = stage.getByTitle('Background scenery');
  await expect(layer).toHaveAttribute('src', /mars-orbital-station\.svg$/);
  await expect(layer).toBeVisible();
  await page.getByRole('group', {name:'Your next turn'}).getByRole('button', {name:/when do you get involved/}).click();
  const selectors = {terrain:'#ground-track', relay:'#relay-satellite', orbiter:'#survey-orbiter'};
  await checkDialogueMotion(stage, selectors);

  await stage.locator('audio').evaluate(clip => { clip.currentTime = clip.duration - .1; });
  await expect(stage).not.toHaveAttribute('data-speaking', /.+/);
  const samples = await layer.evaluate(sampleScenery, {selectors, minFrames:9, minDuration:450});
  for (const motion of Object.keys(selectors)) {
    expect(motionChanges(samples, motion), motion + ' returns to normal motion').toBeGreaterThan(samples.length / 2);
  }
});

test('scenery can be stopped across a change of speaker and resumed with its own button', async ({page}) => {
  await withoutLivingPaintings(page);
  await page.emulateMedia({reducedMotion:'no-preference'});
  const active = [];
  page.on('request', request => { if (animation.test(request.url())) active.push(new URL(request.url()).pathname); });
  const {scenario} = await (await page.request.get(mars + 'scenario.json')).json();
  await page.goto(mars);
  const pause = page.getByRole('button', {name:'Pause scenery', exact:true});
  const play = page.getByRole('button', {name:'Play scenery', exact:true});
  await expect(pause).toBeVisible();
  await expect(pause.locator('.fa-play')).toBeVisible();
  await expect.poll(() => active).toContain(scenario.opening.beats[0].artwork + '/motion.svg');
  await page.getByRole('button', {name:'Next scene'}).click();
  await expect.poll(() => active).toContain(scenario.opening.beats[1].artwork + '/motion.svg');
  await pause.click();
  await page.getByRole('button', {name:'Skip to interviews'}).click();
  await expect(play).toBeVisible();
  await expect(play.locator('.fa-pause')).toBeVisible();
  await page.getByRole('button', {name:/Val Orbital/}).click();
  await expect(page.getByText('Space station in Mars orbit', {exact:true})).toBeVisible();
  const station = '/assets/stakeholder-interviews/scenes/motion/mars-orbital-station.svg';
  expect(active).not.toContain(station);
  const layers = page.getByRole('region', {name:'Stakeholder reply'}).locator('.interview-scene-motion iframe');
  await expect(layers).toHaveCount(0);
  await play.click();
  await expect(pause.locator('.fa-play')).toBeVisible();
  await expect(layers).toHaveAttribute('src', station);
  await page.getByRole('button', {name:/Ari Friend/}).click();
  await expect(layers).toHaveAttribute('src', '/assets/stakeholder-interviews/scenes/motion/earth-kitchen.svg');
});

test('reduced motion shows scenery as paused and loads only the still scenes', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  const requests = [];
  page.on('request', request => { if (animation.test(request.url())) requests.push(request.url()); });
  await page.goto(mars);
  const paused = page.getByRole('button', {name:'Scenery paused', exact:true});
  await expect(paused).toBeVisible();
  await expect(paused).toBeDisabled();
  await page.getByRole('button', {name:'Skip to interviews'}).click();
  await page.getByRole('button', {name:/Val Orbital/}).click();
  const background = page.locator('img.interview-stage__set');
  await expect.poll(() => background.evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
  await expect(paused).toBeVisible();
  await expect(paused).toBeDisabled();
  expect(requests).toEqual([]);
  await page.emulateMedia({reducedMotion:'no-preference'});
  const pause = page.getByRole('button', {name:'Pause scenery', exact:true});
  await expect(pause).toBeEnabled();
  await expect.poll(() => requests.length).toBeGreaterThan(0);
  await pause.click();
  await page.emulateMedia({reducedMotion:'reduce'});
  await expect(paused).toBeDisabled();
  await page.emulateMedia({reducedMotion:'no-preference'});
  await expect(page.getByRole('button', {name:'Play scenery', exact:true})).toBeEnabled();
  await page.goto(concert);
  await expect(page.getByRole('button', {name:'Start briefing'})).toBeVisible();
  await expect(page.getByRole('button', {name:/scenery/i})).toHaveCount(0);
});

async function freezeScenery(page, scene) {
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.setViewportSize({width:1200, height:740});
  await page.goto('/assets/stakeholder-interviews/scenes/motion/' + scene + '.svg');
  await page.evaluate(async () => {
    document.documentElement.pauseAnimations();
    await Promise.all(document.getAnimations().map(animation => {
      animation.pause();
      return animation.ready;
    }));
  });
}

test('Noor’s relay crosses the glass and the downlink stays attached to the mast and the spacecraft', async ({page}) => {
  await freezeScenery(page, 'mars-friends');
  const at = time => page.evaluate(time => {
    const scene = document.documentElement;
    scene.setCurrentTime(time);
    const relay = document.getElementById('relay-pass');
    const line = document.getElementById('habitat-link');
    const endpoint = (x, y) => new DOMPoint(x.animVal.value, y.animVal.value).matrixTransform(line.getCTM());
    const mast = endpoint(line.x1, line.y1);
    const target = endpoint(line.x2, line.y2);
    const {e:x, f:y} = relay.getCTM();
    return {
      visible:relay.getBoundingClientRect().width > 0, x, y,
      contact:Number(getComputedStyle(document.getElementById('habitat-contact')).opacity),
      mast:[mast.x, mast.y], miss:Math.hypot(target.x - x, target.y - y),
      signal:getComputedStyle(line).strokeDashoffset,
    };
  }, time);

  expect(await at(30)).toMatchObject({visible:false, contact:0});
  const rise = await at(90);
  expect(rise).toMatchObject({visible:true, contact:0});
  const east = await at(121), west = await at(166);
  for (const frame of [east, west]) {
    expect(frame.visible).toBe(true);
    expect(frame.contact).toBeGreaterThan(.5);
    expect(frame.miss, 'the signal reaches the spacecraft').toBeLessThan(1);
    expect(frame.mast, 'the receiving mast next to the dome').toEqual([1044, 315]);
  }
  expect(east.signal).not.toEqual(west.signal);
  expect(west.x).toBeLessThan(east.x);
  expect(west.y).toBeLessThan(rise.y);
  const setting = await at(230);
  expect(setting).toMatchObject({visible:true, contact:0});
  expect(setting.y).toBeGreaterThan(west.y);
  expect(await at(280)).toMatchObject({visible:false, contact:0});
});

test('Noor’s name and location leave room for the relay on a phone', async ({page}) => {
  await page.setViewportSize({width:390, height:844});
  await page.emulateMedia({reducedMotion:'no-preference'});
  await enterInterview(page, mars);
  await page.getByRole('button', {name:/^Noor Astronaut/}).click();
  const stage = page.getByRole('region', {name:'Stakeholder reply'});
  await expect(stage.getByText('Surface habitat on Mars', {exact:true})).toBeVisible();
  const layer = stage.getByTitle('Background scenery');
  await expect(layer).toBeVisible();
  await page.getByRole('button', {name:'Pause scenery', exact:true}).click();
  const pass = await layer.evaluate(frame => {
    frame.contentDocument.documentElement.setCurrentTime(125);
    const craft = frame.contentDocument.getElementById('relay-pass').getBoundingClientRect();
    const origin = frame.getBoundingClientRect();
    return {left:origin.left + craft.left, right:origin.left + craft.right};
  });
  const location = await stage.locator('.interview-stage__location').boundingBox();
  const name = await stage.locator('.interview-stage__byline').boundingBox();
  const window = await stage.locator('.interview-stage__scene').boundingBox();
  expect(location.x + location.width).toBeLessThanOrEqual(name.x);
  expect(name.x + name.width).toBeLessThan(pass.left);
  expect(pass.right).toBeLessThanOrEqual(window.x + window.width);
});

test('Val sees the survey orbiter go behind Mars while the ground moves beneath the fixed displays', async ({page}) => {
  await freezeScenery(page, 'mars-orbital-station');
  const orbiter = page.locator('#survey-orbiter');
  // Count the pixels the spacecraft contributes, even as a wing slips behind the limb.
  // A bounding box alone would still report a spacecraft entirely hidden by Mars.
  async function pass(time) {
    await page.evaluate(time => document.documentElement.setCurrentTime(time), time);
    const clip = await orbiter.boundingBox();
    const photograph = async () => PNG.sync.read(await page.screenshot({clip})).data;
    const visible = await photograph();
    await orbiter.evaluate(el => { el.style.visibility = 'hidden'; });
    const sky = await photograph();
    await orbiter.evaluate(el => { el.style.visibility = ''; });
    let pixels = 0;
    for (let i = 0; i < sky.length; i += 4) {
      if ([0,1,2].some(c => Math.abs(visible[i+c] - sky[i+c]) > 10)) pixels++;
    }
    return {x:clip.x, pixels};
  }
  const start = await pass(0);
  const ground = page.locator('#surface-stations'), relay = page.locator('#relay-satellite'), deck = page.locator('#orrery');
  const terrain = await ground.boundingBox(), craft = await relay.boundingBox(), display = await deck.boundingBox();
  const setting = await pass(14);
  const hidden = await pass(42);
  expect(start.pixels).toBeGreaterThan(100);
  expect(setting.pixels).toBeGreaterThan(0);
  expect(setting.pixels).toBeLessThan(start.pixels);
  expect(setting.x).toBeLessThan(start.x);
  expect(hidden.x).toBeLessThan(setting.x);
  expect(hidden.pixels).toBe(0);
  expect((await ground.boundingBox()).x).toBeLessThan(terrain.x - 20);
  expect((await relay.boundingBox()).x).not.toBeCloseTo(craft.x, 0);
  expect(await deck.boundingBox()).toEqual(display);
  expect((await pass(150)).pixels, 'the orbiter returns on the next pass').toBeGreaterThan(100);
});

test('a failed orbital terrain leaves Val with the complete still', async ({page}) => {
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.route('**/underlays/mars-relief.webp', route => route.abort());
  await enterInterview(page, mars);
  const failed = page.waitForEvent('requestfailed', request => request.url().endsWith('/mars-relief.webp'));
  await page.getByRole('button', {name:/^Val Orbital/}).click();
  await failed;
  const stage = page.getByRole('region', {name:'Stakeholder reply'});
  await expect(stage.getByText('Space station in Mars orbit', {exact:true})).toBeVisible();
  await expect(stage.getByTitle('Background scenery')).toHaveCount(0);
  await expect(stage.locator('img.interview-stage__set')).toHaveAttribute('src', /mars-orbital-station\.svg$/);
});

test('rain and water reflections stay behind the kitchen vine', async ({page}) => {
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.setViewportSize({width:1200, height:740});
  await page.goto('/assets/stakeholder-interviews/scenes/motion/earth-kitchen.svg');
  const vine = page.locator('.vine-shoot');
  await expect(vine).toBeVisible();
  // Freeze one gust with the trailing leaves across the city lights.
  await page.evaluate(async () => {
    document.documentElement.pauseAnimations();
    document.documentElement.setCurrentTime(6.2);
    await Promise.all(document.getAnimations().map(animation => {
      animation.pause();
      animation.currentTime = 6200;
      return animation.ready;
    }));
    document.documentElement.style.backgroundColor = 'black';
  });
  const clip = await vine.boundingBox();
  const pixels = async () => PNG.sync.read(await page.screenshot({clip})).data;
  const scene = await pixels();
  await vine.evaluate(group => { group.style.visibility = 'hidden'; });
  const outdoors = await pixels();
  await vine.evaluate(group => { group.style.visibility = 'visible'; });
  await page.locator('.bay, .weather').evaluateAll(groups => {
    for (const group of groups) group.style.visibility = 'hidden';
  });
  const onBlack = await pixels();
  await page.evaluate(() => { document.documentElement.style.backgroundColor = 'white'; });
  const onWhite = await pixels();

  // Opaque interiors keep their color on either backing. Ignore antialiased edges.
  let overlap = 0, leaked = 0;
  for (let i = 0; i < scene.length; i += 4) {
    const rgb = [i, i + 1, i + 2];
    if (rgb.some(c => onBlack[c] !== onWhite[c]) || rgb.every(c => outdoors[c] < 12)) continue;
    overlap++;
    if (rgb.some(c => Math.abs(scene[c] - onBlack[c]) > 3)) leaked++;
  }
  expect(overlap, 'the vine covers outdoor light').toBeGreaterThan(0);
  expect(leaked, 'rain and reflected light stay behind the leaves').toBe(0);
});

test('the moving Seattle ferry and its wake pass behind shoreline trees', async ({page}) => {
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto(mars);
  await page.getByRole('button', {name:'Skip to interviews'}).click();
  await page.getByRole('button', {name:/Ari Friend/}).click();
  const still = page.locator('img.interview-stage__set');
  const motion = page.locator('.interview-scene-motion iframe');
  await expect.poll(() => still.evaluate(img => new URL(img.src).hash)).toBe('#in-motion');
  const sources = {still: await still.evaluate(img => img.src), motion: await motion.evaluate(img => img.src)};
  await page.getByRole('button', {name:'Pause scenery'}).click();
  await expect(motion).toBeVisible();
  await expect.poll(() => still.evaluate(img => new URL(img.src).hash)).toBe('#in-motion');

  // The moving ferry is drawn in the motion layer above the still. Wherever the still's
  // shoreline is opaque, the layer must leave the ferry out so it passes behind the trees.
  const evidence = await page.evaluate(async ({still, motion}) => {
    const parse = async url => new DOMParser().parseFromString(await (await fetch(url)).text(), 'image/svg+xml');
    const [scene, layer] = await Promise.all([parse(still), parse(motion)]);
    const canvas = Object.assign(document.createElement('canvas'), {width:1200, height:740});
    const ctx = canvas.getContext('2d', {willReadFrequently:true});
    async function pixels(source, drawing) {
      const svg = source.documentElement.cloneNode(false);
      svg.removeAttribute('id');
      svg.setAttribute('width', '1200');
      svg.setAttribute('height', '740');
      svg.append(source.querySelector('style')?.cloneNode(true) ?? '', source.querySelector('defs').cloneNode(true), drawing);
      const picture = new Image();
      picture.src = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], {type:'image/svg+xml'}));
      try {
        await picture.decode();
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(picture, 0, 0);
        return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      } finally {
        URL.revokeObjectURL(picture.src);
      }
    }
    const sound = scene.getElementById('puget-sound');
    const shoreline = sound.cloneNode(false);
    shoreline.append(scene.getElementById('near-shore').cloneNode(true));
    const shore = await pixels(scene, shoreline);
    const harbour = layer.getElementById('ferry-crossing').closest('.harbour');
    let occluded = 0, leaked = 0, exposed = 0;
    for (const x of [241, 499, 746, 924]) {
      const moored = harbour.cloneNode(true);
      const ferry = moored.querySelector('#ferry-crossing');
      ferry.style.animation = 'none';
      ferry.setAttribute('transform', `translate(${x} 280)`);
      const drawn = await pixels(layer, moored);
      const unmasked = moored.cloneNode(true);
      unmasked.querySelector('[mask]').removeAttribute('mask');
      const vessel = await pixels(layer, unmasked);
      for (let i = 3; i < vessel.length; i += 4) {
        if (vessel[i] < 245) continue;
        if (shore[i] === 255) {
          occluded++;
          if (drawn[i] > 10) leaked++;
        } else if (shore[i] === 0 && drawn[i] >= 245) exposed++;
      }
    }
    return {occluded, leaked, exposed};
  }, sources);
  expect(evidence.occluded, 'the route crosses real tree silhouettes').toBeGreaterThan(30);
  expect(evidence.exposed, 'the ferry is visible on open water').toBeGreaterThan(100);
  expect(evidence.leaked, 'opaque shore pixels cover the vessel').toBe(0);
});
