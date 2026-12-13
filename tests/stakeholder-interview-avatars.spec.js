const { test, expect } = require('@playwright/test');
const {enterInterview, portraitArtwork} = require('./helpers/stakeholder-interview');

const interview = '/SEBook/interviews/concert-cues/';

async function expectCastFace(stage, person) {
  const head = portraitArtwork(stage).getByTestId('song-hero-head');
  expect(person.face?.appearance, person.name + ' has an authored face').toBeDefined();
  const look = person.face.appearance;
  await expect(head, person.name + ' wears the configured Gym Hero head').toBeVisible();
  await expect(head).toHaveCSS('--hero-skin-light', look.skin);
  for (const [slot, option] of [
    ['head-shape', look.headStyle], ['hair', look.hairStyle], ['eye-shape', look.eyeShape],
    ['nose-shape', look.noseShape],
    ...(look.faceFeature ? [['face-feature', look.faceFeature]] : []),
    ...(look.facialHair ? [['facial-hair', look.facialHair]] : []),
    ...(person.face.accessories || []).map(id => ['accessory', id]),
  ]) {
    await expect(head.locator(`[data-hero-slot="${slot}"][data-hero-option="${option}"]`), person.name + ' · ' + option).toBeVisible();
  }
  await expect(portraitArtwork(stage).getByTestId('oc-drawn-face')).toBeHidden();
}

test('each stakeholder wears their authored face and keeps it when revisited', async ({ page }) => {
  const { scenario } = await (await page.request.get(interview + 'scenario.json')).json();
  const people = scenario.stakeholders;
  await enterInterview(page, interview);
  const stage = page.getByRole('region', {name:'Stakeholder reply'});
  await page.getByLabel('Read dialogue aloud').uncheck();
  for (const person of [...people, people[0]]) {
    const select = page.getByRole('button', {name: person.name + ' ' + person.role, exact:true});
    await expect.poll(() => select.locator('img').evaluateAll(images => images.some(image => image.naturalWidth > 0)),
      {message: person.name + ' can be recognized in the cast before selection'}).toBe(true);
    await select.click();
    await expectCastFace(stage, person);
  }
});

test('a slow first visit and a crew change never paint a temporary song face', async ({ page }) => {
  const { scenario } = await (await page.request.get(interview + 'scenario.json')).json();
  const [first, second] = scenario.stakeholders;
  let release;
  const holdTemplate = new Promise(resolve => { release = resolve; });
  await page.route('**/assets/se-gym-hero-template.svg', async route => {
    await holdTemplate;
    await route.continue();
  });
  await page.addInitScript(() => {
    window.temporaryFacePainted = false;
    function sample() {
      const face = document.querySelector('[data-stage-portrait] iframe')?.contentDocument?.querySelector('[data-testid="oc-drawn-face"]');
      if (face?.checkVisibility({opacityProperty:true, visibilityProperty:true}) && face.getBoundingClientRect().width) {
        window.temporaryFacePainted = true;
      }
      requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
  });
  const templateRequested = page.waitForRequest('**/assets/se-gym-hero-template.svg');
  await enterInterview(page, interview, {waitUntil:'domcontentloaded'});
  const stage = page.getByRole('region', {name:'Stakeholder reply'});
  try {
    await templateRequested;
    await expect(stage.getByLabel('Reply transcript')).toContainText(first.intro);
    await page.getByLabel('Read dialogue aloud').uncheck();
    await page.getByRole('button', {name:second.name + ' ' + second.role}).click();
    await expect(stage.getByLabel('Reply transcript')).toContainText(second.intro);
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  } finally { release(); }
  await expectCastFace(stage, second);
  expect(await page.evaluate(() => window.temporaryFacePainted)).toBe(false);
});

test('the listener keeps their own face as they turn and speak the answer', async ({ page }) => {
  await page.emulateMedia({reducedMotion:'no-preference'});
  const { scenario, clips } = await (await page.request.get(interview + 'scenario.json')).json();
  const jules = scenario.stakeholders.find(person => person.id === 'operator');
  const incident = jules.turns.find(turn => turn.id === 'desk-incident');
  await enterInterview(page, interview);
  const stage = page.getByRole('region', {name:'Stakeholder reply'});
  await expectCastFace(stage, jules);
  const head = portraitArtwork(stage).getByTestId('song-hero-head');
  const mouth = head.locator('.song-hero-singing-mouth');
  const audio = stage.locator('audio');
  const restAngle = await head.evaluate(svg => { const m = svg.getScreenCTM(); return Math.atan2(m.b, m.a); });
  await page.getByRole('button', {name:incident.label, exact:true}).click();
  // Sample the listener during the student's recording, before the stakeholder answers.
  await expect.poll(() => audio.evaluate(clip => clip.currentTime)).toBeGreaterThan(.3);
  await expect(mouth).toBeHidden();
  const listenerAngle = await head.evaluate(svg => { const m = svg.getScreenCTM(); return Math.atan2(m.b, m.a); });
  expect(Math.abs(listenerAngle - restAngle)).toBeLessThan(.03);

  await audio.evaluate(clip => { clip.currentTime = clip.duration - .15; });
  await expect.poll(() => audio.evaluate(clip => clip.currentSrc.split('/').pop())).toBe(clips['operator/desk-incident']);
  // Read painted geometry on the real face; the surrounding costume could move even if the head were frozen.
  const openings = new Set();
  await Promise.all([
    expect.poll(() => head.evaluate(svg => {
      const matrix = svg.getScreenCTM();
      return Math.atan2(matrix.b, matrix.a);
    })).not.toBeCloseTo(restAngle, 3),
    expect.poll(async () => {
      if (await mouth.isVisible()) {
        const height = await mouth.evaluate(group => group.getBBox().height);
        if (height > 0) openings.add(Math.round(height * 10));
      }
      return openings.size;
    }).toBeGreaterThan(1),
  ]);
  await expectCastFace(stage, jules);
});

test('a crew member can still answer if their portrait fails, then wear their own face on return', async ({ page }) => {
  const { scenario } = await (await page.request.get(interview + 'scenario.json')).json();
  const [first, second] = scenario.stakeholders;
  const template = '**/assets/se-gym-hero-template.svg';
  await page.route(template, route => route.abort('failed'));
  await enterInterview(page, interview);
  const stage = page.getByRole('region', {name:'Stakeholder reply'});
  await page.getByLabel('Read dialogue aloud').uncheck();
  const portrait = stage.locator('[data-stage-portrait]');
  await expect(portrait).toHaveAttribute('data-face-state', 'fallback');
  await expect(portraitArtwork(stage).getByTestId('oc-drawn-face')).toBeVisible();
  await page.getByRole('button', {name:first.turns[0].label, exact:true}).click();
  await expect(stage.getByLabel('Reply transcript')).toContainText(first.turns[0].reply);

  await page.unroute(template);
  await page.getByRole('button', {name:second.name + ' ' + second.role}).click();
  await expectCastFace(stage, second);
  await page.getByRole('button', {name:first.name + ' ' + first.role}).click();
  await expectCastFace(stage, first);
});

test('Mars keeps the speaker and dialogue when a close-up cannot load, and recovers on return', async ({page}) => {
  const url = '/SEBook/interviews/mars-friends/';
  const {scenario} = await (await page.request.get(url + 'scenario.json')).json();
  const [ari, noor] = scenario.stakeholders;
  const missing = '**/cast/materials/ari.webp';
  await page.route(missing, route => route.abort());
  const unavailable = page.waitForEvent('requestfailed', request => request.url().endsWith('/cast/materials/ari.webp'));
  await enterInterview(page, url);
  const stage = page.getByRole('region', {name:'Stakeholder reply'});
  await stage.getByLabel('Read dialogue aloud').uncheck();
  await unavailable;
  await expectCastFace(stage, ari);
  await page.getByRole('button', {name:ari.turns[0].label, exact:true}).click();
  await expect(stage.getByLabel('Reply transcript')).toContainText(ari.turns[0].reply);

  await page.unroute(missing);
  const portrait = portraitArtwork(stage).getByTestId('song-hero-head');
  for (const person of [noor, ari]) {
    await page.getByRole('button', {name:person.name + ' ' + person.role, exact:true}).click();
    await expect(stage.getByText(person.name, {exact:true})).toBeVisible();
    await expect(portraitArtwork(stage).locator('[data-portrait-material]')).toHaveAttribute('data-portrait-material', person.id);
    // A lit texture may already be composited into a local image.
    await expect.poll(() => portrait.locator('image').evaluateAll(async images => {
      if (images.length !== 1) return false;
      try { await images[0].decode(); return true; } catch { return false; }
    })).toBe(true);
    await expect(portrait.locator('[clip-path] > [data-hero-eye-surface]')).toHaveCount(2);
    await expect(portrait.locator('.song-hero-expression-mouth')).toBeVisible();
  }
});

test('a blocked art document still shows the speaker and lets the interview continue', async ({page}) => {
  await page.route('**/assets/stakeholder-interviews/portrait.html', route => route.abort());
  await enterInterview(page, interview);
  const stage = page.getByRole('region', {name:'Stakeholder reply'});
  await expect(stage.getByTestId('song-hero-head')).toBeVisible();
  await page.getByRole('button', {name:'Take me back to the last time that happened.', exact:true}).click();
  await expect(stage.getByLabel('Reply transcript')).toContainText('desk went green');
});

test('a silent listener blinks, shifts slightly and settles when scenery is paused', async ({ page }) => {
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.clock.install();
  await enterInterview(page, '/SEBook/interviews/mars-friends/');
  await page.getByLabel('Read dialogue aloud').uncheck();
  const stage = page.getByRole('region', {name:'Stakeholder reply'});
  const head = portraitArtwork(stage).getByTestId('song-hero-head');
  await expect(head).toBeVisible();

  // Watch both visible eye openings. The underlying fallback face retains
  // its own blink mask, which can change even if the fitted lids freeze.
  await expect(head.locator('[clip-path] > [data-hero-eye-surface]')).toHaveCount(2);
  async function watchListener() {
    const frame = stage.getByTitle('Stakeholder portrait');
    // The player animates the script-free art document from its parent.
    await frame.evaluate(frame => {
      const svg = frame.contentDocument.querySelector('[data-testid="song-hero-head"]');
      const eyes = Array.from(svg.querySelectorAll('[clip-path] > [data-hero-eye-surface]'));
      const samples = {angles:[], blink:0, reopened:false};
      const observer = new MutationObserver(() => {
        const m = svg.getScreenCTM();
        samples.angles.push(Math.atan2(m.b, m.a));
        const visible = eyes.map(eye => Number(getComputedStyle(eye.parentNode).opacity));
        if (samples.blink > .8 && Math.min(...visible) > .9) samples.reopened = true;
        samples.blink = Math.max(samples.blink, 1 - Math.max(...visible));
      });
      observer.observe(svg, {attributes:true, subtree:true, attributeFilter:['opacity', 'transform']});
      frame.finishObservation = () => {
        observer.disconnect();
        // How far the head moved, whatever pose its expression holds it in.
        const travel = samples.angles.length ? Math.max(...samples.angles) - Math.min(...samples.angles) : 0;
        return {blink:samples.blink, reopened:samples.reopened, travel};
      };
    });
    await page.clock.runFor(6100);
    return frame.evaluate(frame => frame.finishObservation());
  }
  // Let the greeting's expression arrive first. The head pose it brings is not idle motion.
  await page.clock.runFor(1500);
  const listening = await watchListener();
  expect(listening.blink).toBeGreaterThan(.8);
  expect(listening.reopened).toBe(true);
  expect(listening.travel).toBeGreaterThan(.002);
  expect(listening.travel).toBeLessThan(.04);
  await expect(head.locator('.song-hero-singing-mouth')).toBeHidden();
  await expect(stage.locator('audio')).toHaveJSProperty('paused', true);
  await page.getByRole('button', {name:'Pause scenery'}).click();
  expect(await watchListener()).toEqual({blink:0, reopened:false, travel:0});
  await page.getByRole('button', {name:'Play scenery'}).click();
  expect((await watchListener()).blink).toBeGreaterThan(.8);
});

test('pausing midway through a reply holds the speaker’s gesture', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await enterInterview(page, interview);
  const stage = page.getByRole('region', { name: 'Stakeholder reply' });
  await stage.getByLabel('Read dialogue aloud').uncheck();
  const head = portraitArtwork(stage).getByTestId('song-hero-head');
  await expect(head).toBeVisible();
  // Where the painted hands are, and how the head leans.
  const picture = svg => {
    const m = svg.getScreenCTM();
    const hands = Array.from(svg.ownerDocument.querySelectorAll('[data-testid="oc-hand"]'), hand => {
      const { x, y } = hand.getBoundingClientRect();
      return [x, y];
    });
    return { hands, lean: Math.atan2(m.b, m.a) };
  };
  const farthest = (from, to) => Math.max(...from.hands.map(([x, y], i) => Math.hypot(x - to.hands[i][0], y - to.hands[i][1])));
  const rest = await head.evaluate(picture);
  await stage.getByRole('button', { name: 'Play dialogue', exact: true }).click();
  await expect(stage.locator('[data-stage-reply-line]')).toHaveAttribute('aria-current', 'true');
  // A hand has left its resting place for the gesture.
  await expect.poll(async () => farthest(rest, await head.evaluate(picture))).toBeGreaterThan(12);
  // Sample and pause together so a delayed test click cannot miss the gesture.
  const held = await head.evaluate((svg, read) => {
    const now = new Function('svg', 'return (' + read + ')(svg)')(svg);
    svg.ownerDocument.defaultView.frameElement.closest('.interview-stage').querySelector('audio').pause();
    return now;
  }, picture.toString());
  await expect(stage.getByRole('button', { name: 'Resume dialogue' })).toBeVisible();
  const paused = await head.evaluate(picture);
  expect(farthest(held, paused)).toBeLessThan(.05);
  expect(paused.lean).toBeCloseTo(held.lean, 4);
  await page.evaluate(() => {
    for (const hidden of [true,false]) {
      Object.defineProperty(document, 'hidden', {configurable:true, value:hidden});
      document.dispatchEvent(new Event('visibilitychange'));
    }
  });
  const returned = await head.evaluate(picture);
  expect(farthest(paused, returned)).toBeLessThan(.05);
  expect(returned.lean).toBeCloseTo(paused.lean, 4);
});

for (const [scenarioId, first, second] of [
  ['concert-cues','desk-job','desk-incident'], ['mars-friends','ari-ritual','ari-breakfast'],
]) {
  test(scenarioId + ' acts the reply while reading and restores it after the student speaks', async ({page}, testInfo) => {
    const reduced = scenarioId === 'concert-cues';
    // Concert Cues gives each reply one face. Mars directs the face sentence by sentence.
    const oneFace = scenarioId === 'concert-cues';
    await page.emulateMedia({reducedMotion:reduced ? 'reduce' : 'no-preference'});
    const url = '/SEBook/interviews/' + scenarioId + '/';
    const {scenario} = await (await page.request.get(url + 'scenario.json')).json();
    const person = scenario.stakeholders[0];
    await enterInterview(page, url);
    await page.getByLabel('Read dialogue aloud').uncheck();
    await page.getByRole('button',{name:person.name + ' ' + person.role,exact:true}).click();
    const portrait = page.locator('[data-stage-portrait][data-face-state="ready"]');
    const seam = portraitArtwork(portrait).locator('.song-hero-expression-seam');
    await seam.waitFor({state:'attached'});
    async function ask(id) {
      const turn = person.turns.find(t => t.id === id);
      // Observe the actual lip curve from the click through the settled expression.
      const choice = page.getByRole('button',{name:turn.label,exact:false});
      await choice.evaluate(button => button.addEventListener('click', () => {
        const lip = document.querySelector('[data-stage-portrait] iframe').contentDocument.querySelector('.song-hero-expression-seam');
        window.interviewLipFrames = new Promise(resolve => {
          const shapes = new Set([lip.getAttribute('d')]);
          let lastChange = performance.now();
          function sample(now) {
            const shape = lip.getAttribute('d');
            if (!shapes.has(shape)) {
              shapes.add(shape);
              lastChange = now;
            }
            if (now - lastChange >= 120) resolve([...shapes]);
            else requestAnimationFrame(sample);
          }
          requestAnimationFrame(sample);
        });
      }, {once:true,capture:true}));
      await choice.click();
      const shapes = await page.evaluate(() => window.interviewLipFrames);
      if (id === second && !reduced) expect(shapes.length).toBeGreaterThan(2);
      await expect(page.locator('[data-stage-caption]')).toHaveText(turn.reply);
      await expect(seam).toHaveAttribute('d', /./);
      await portrait.screenshot({path:testInfo.outputPath(id+'.png')});
      return seam.getAttribute('d');
    }
    const previous = await ask(first);
    const reply = await ask(second);
    expect(reply).not.toBe(previous);
    await page.getByRole('button',{name:'Play dialogue',exact:true}).click();
    const stage = page.locator('[data-interview-stage]');
    await expect(stage).toHaveAttribute('data-speaking','student');
    await expect(seam).not.toHaveAttribute('d',reply);
    await stage.locator('audio').evaluate(a=>{a.currentTime=a.duration-.08;});
    await expect(stage).toHaveAttribute('data-speaking','stakeholder');
    if (!reduced) await expect(portraitArtwork(portrait).locator('.song-hero-singing-mouth')).toHaveAttribute('display','inline');
    // Speaking, the stakeholder acts the reply again: its one face, or the face of the sentence being said.
    const acting = () => (oneFace ? expect(seam).toHaveAttribute('d',reply)
      : expect(portrait).not.toHaveAttribute('data-expression','listening'));
    await acting();
    await page.getByRole('button',{name:'Pause dialogue',exact:true}).click();
    await acting();
    await page.getByRole('button',{name:'Replay dialogue',exact:true}).click();
    await expect(stage).toHaveAttribute('data-speaking','student');
    await expect(seam).not.toHaveAttribute('d',reply);
  });
}

test('magnifying the interview and panning to its questions keeps the active actor moving', async ({page}) => {
  await page.emulateMedia({reducedMotion:'no-preference'});
  await enterInterview(page, '/SEBook/interviews/mars-friends/');
  await page.getByRole('button', {name:'Exit full screen',exact:true}).click();
  await expect(page.getByRole('button', {name:'Full screen',exact:true})).toBeVisible();
  await page.getByLabel('Read dialogue aloud').uncheck();
  const head = portraitArtwork(page).getByTestId('song-hero-head');
  await expect(head).toBeVisible();
  await page.setViewportSize({width:360,height:225});
  await page.locator('html').evaluate(root => { root.style.zoom = '200%'; });
  await page.getByRole('group',{name:'Your next turn'}).scrollIntoViewIfNeeded();
  await expect(head).not.toBeInViewport();
  const frame = page.getByTitle('Stakeholder portrait');
  await expect.poll(() => frame.evaluate(frame => new Promise(resolve => {
    const face = frame.contentDocument.querySelector('[data-testid="song-hero-head"]');
    const start = face.getScreenCTM();
    const observer = new MutationObserver(() => {
      if (face.getScreenCTM().b === start.b) return;
      observer.disconnect();
      resolve(true);
    });
    observer.observe(face, {attributes:true,subtree:true,attributeFilter:['transform']});
    setTimeout(() => {observer.disconnect(); resolve(false);},350);
  }))).toBe(true);
  // Pan back to the stationary frame; the face inside it keeps moving.
  await frame.evaluate(frame => frame.scrollIntoView({block:'start', inline:'center'}));
  await expect(head).toBeInViewport();
});

test('speech moves the lips at 200% zoom even before the recording duration is known', async ({page}) => {
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.addInitScript(() => {
    const duration = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'duration');
    Object.defineProperty(HTMLMediaElement.prototype, 'duration', {
      ...duration,
      get() {
        return this.matches('[data-stage-audio]') && this.closest('[data-speaking="stakeholder"]')
          ? Infinity : duration.get.call(this);
      },
    });
  });
  await expectSpeakingLipsAtZoom(page);
});

test('speech moves the lips at 200% zoom with reduced motion', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  await expectSpeakingLipsAtZoom(page, {stillHead:true});
});

async function expectSpeakingLipsAtZoom(page, {stillHead = false} = {}) {
  await enterInterview(page, '/SEBook/interviews/mars-friends/');
  await page.getByLabel('Read dialogue aloud').uncheck();
  await page.locator('html').evaluate(root => { root.style.zoom = '200%'; });
  const stage = page.getByRole('region', {name:'Stakeholder reply'});
  const head = portraitArtwork(stage).getByTestId('song-hero-head');
  const lips = head.locator('.song-hero-singing-mouth');
  const pose = () => head.evaluate(svg => svg.getScreenCTM().toString());
  await stage.getByRole('button', {name:'Play dialogue', exact:true}).click();
  await expect(stage).toHaveAttribute('data-speaking', 'student');
  await expect(lips).toBeHidden();
  await expect(stage).toHaveAttribute('data-speaking', 'stakeholder');
  await stage.locator('.interview-stage__scene').scrollIntoViewIfNeeded();
  const restingHead = await pose();
  const openings = new Set();
  await expect.poll(async () => {
    const aperture = await lips.evaluate(group => getComputedStyle(group).display === 'none'
      ? null : group.querySelector('path').getAttribute('d'));
    if (aperture) openings.add(aperture);
    return openings.size;
  }).toBeGreaterThan(1);
  if (stillHead) expect(await pose()).toBe(restingHead);
}

for (const scenarioId of ['mars-friends','concert-cues']) {
  test(scenarioId + ' stakeholders settle into a relaxed smile after their reply', async ({page}) => {
    await page.emulateMedia({reducedMotion:'reduce'});
    const url = '/SEBook/interviews/' + scenarioId + '/';
    const {scenario} = await (await page.request.get(url+'scenario.json')).json();
    await enterInterview(page,url);
    await page.getByLabel('Read dialogue aloud').uncheck();
    const stage = page.getByRole('region',{name:'Stakeholder reply'});
    const seam = portraitArtwork(stage).locator('.song-hero-expression-seam');
    const audio = stage.locator('audio');
    for (const person of scenario.stakeholders) {
      await page.getByRole('button',{name:person.name+' '+person.role,exact:true}).click();
      await stage.getByRole('button',{name:'Play dialogue',exact:true}).click();
      await expect(stage).toHaveAttribute('data-speaking','student');
      const listening = await seam.getAttribute('d');
      // The closed lip starts at the left corner; its first cubic ends at the centre.
      const points = listening.match(/-?\d+(?:\.\d+)?/g).map(Number);
      expect(points[7] - points[1],person.name+' has raised mouth corners').toBeGreaterThan(.1);
      await audio.evaluate(a=>{a.currentTime=a.duration-.08;});
      await expect(stage).toHaveAttribute('data-speaking','stakeholder');
      await audio.evaluate(a=>{a.currentTime=a.duration-.08;});
      await expect(stage.getByRole('button',{name:'Play dialogue',exact:true})).toBeVisible();
      await expect(seam).toHaveAttribute('d',listening);
    }
  });
}
