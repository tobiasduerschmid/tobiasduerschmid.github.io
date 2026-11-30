const { test, expect } = require('@playwright/test');
const {enterInterview} = require('./helpers/stakeholder-interview');

const interview = '/SEBook/interviews/concert-cues/';

async function expectCastFace(stage, person) {
  const head = stage.getByTestId('song-hero-head');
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
  await expect(stage.getByTestId('oc-drawn-face')).toBeHidden();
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
      const face = document.querySelector('[data-stage-portrait] [data-testid="oc-drawn-face"]');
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
  const head = stage.getByTestId('song-hero-head');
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
  await expect(stage.getByTestId('oc-drawn-face')).toBeVisible();
  await page.getByRole('button', {name:first.turns[0].label, exact:true}).click();
  await expect(stage.getByLabel('Reply transcript')).toContainText(first.turns[0].reply);

  await page.unroute(template);
  await page.getByRole('button', {name:second.name + ' ' + second.role}).click();
  await expectCastFace(stage, second);
  await page.getByRole('button', {name:first.name + ' ' + first.role}).click();
  await expectCastFace(stage, first);
});

test('a silent listener blinks, shifts slightly and settles when scenery is paused', async ({ page }) => {
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.clock.install();
  await enterInterview(page, '/SEBook/interviews/mars-friends/');
  await page.getByLabel('Read dialogue aloud').uncheck();
  const stage = page.getByRole('region', {name:'Stakeholder reply'});
  const head = stage.getByTestId('song-hero-head');
  await expect(head).toBeVisible();

  // Observe the actual eye mask and head transform of the face students see.
  async function watchListener() {
    await head.evaluate(svg => {
      const closed = svg.querySelector('mask[id$="-eyes-shut"] rect');
      const samples = {angles:[], blink:0};
      const observer = new MutationObserver(() => {
        const m = svg.getScreenCTM();
        samples.angles.push(Math.atan2(m.b, m.a));
        samples.blink = Math.max(samples.blink, Number(closed.getAttribute('fill-opacity')));
      });
      observer.observe(closed, {attributes:true, attributeFilter:['fill-opacity']});
      svg.finishObservation = () => {
        observer.disconnect();
        return {blink:samples.blink, travel:Math.max(0, ...samples.angles) - Math.min(0, ...samples.angles)};
      };
    });
    await page.clock.runFor(6100);
    return head.evaluate(svg => svg.finishObservation());
  }
  const listening = await watchListener();
  expect(listening.blink).toBeGreaterThan(.8);
  expect(listening.travel).toBeGreaterThan(.002);
  expect(listening.travel).toBeLessThan(.04);
  await expect(head.locator('.song-hero-singing-mouth')).toBeHidden();
  await expect(stage.locator('audio')).toHaveJSProperty('paused', true);
  await page.getByRole('button', {name:'Pause scenery'}).click();
  expect(await watchListener()).toEqual({blink:0, travel:0});
  await page.getByRole('button', {name:'Play scenery'}).click();
  expect((await watchListener()).blink).toBeGreaterThan(.8);
});

test('pausing midway through a reply holds the speaker’s gesture', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await enterInterview(page, interview);
  const stage = page.getByRole('region', { name: 'Stakeholder reply' });
  await stage.getByLabel('Read dialogue aloud').uncheck();
  const head = stage.getByTestId('song-hero-head');
  await expect(head).toBeVisible();
  const angle = () => head.evaluate(svg => {
    const m = svg.getScreenCTM();
    return Math.atan2(m.b, m.a);
  });
  const rest = await angle();
  await stage.getByRole('button', { name: 'Play dialogue', exact: true }).click();
  await expect(stage.locator('[data-stage-reply-line]')).toHaveAttribute('aria-current', 'true');
  await expect.poll(angle).not.toBeCloseTo(rest, 2);
  // Sample and pause together so a delayed test click cannot miss the gesture.
  const held = await head.evaluate(svg => {
    const m = svg.getScreenCTM();
    svg.closest('[data-stage-portrait]').closest('.interview-stage').querySelector('audio').pause();
    return Math.atan2(m.b, m.a);
  });
  await expect(stage.getByRole('button', { name: 'Resume dialogue' })).toBeVisible();
  expect(await angle()).toBeCloseTo(held, 4);
});

for (const [scenarioId, first, second] of [
  ['concert-cues','desk-job','desk-incident'], ['mars-friends','ari-ritual','ari-breakfast'],
]) {
  test(scenarioId + ' acts the reply while reading and restores it after the student speaks', async ({page}, testInfo) => {
    const reduced = scenarioId === 'concert-cues';
    await page.emulateMedia({reducedMotion:reduced ? 'reduce' : 'no-preference'});
    const url = '/SEBook/interviews/' + scenarioId + '/';
    const {scenario} = await (await page.request.get(url + 'scenario.json')).json();
    const person = scenario.stakeholders[0];
    await enterInterview(page, url);
    await page.getByLabel('Read dialogue aloud').uncheck();
    await page.getByRole('button',{name:person.name + ' ' + person.role,exact:true}).click();
    const portrait = page.locator('[data-stage-portrait][data-face-state="ready"]');
    const seam = portrait.locator('.song-hero-expression-seam');
    await seam.waitFor({state:'attached'});
    async function ask(id) {
      const turn = person.turns.find(t => t.id === id);
      // Observe the actual lip curve from the click through the settled expression.
      const choice = page.getByRole('button',{name:turn.label,exact:false});
      await choice.evaluate(button => button.addEventListener('click', () => {
        const lip = document.querySelector('.song-hero-expression-seam');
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
    if (!reduced) await expect(portrait.locator('.song-hero-singing-mouth')).toHaveAttribute('display','inline');
    await expect(seam).toHaveAttribute('d',reply);
    await page.getByRole('button',{name:'Pause dialogue',exact:true}).click();
    await expect(seam).toHaveAttribute('d',reply);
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
  const head = page.getByTestId('song-hero-head');
  await expect(head).toBeVisible();
  await page.setViewportSize({width:360,height:225});
  await page.locator('html').evaluate(root => { root.style.zoom = '200%'; });
  await page.getByRole('group',{name:'Your next turn'}).scrollIntoViewIfNeeded();
  await expect(head).not.toBeInViewport();
  const eyelid = head.locator('mask[id$="-eyes-shut"] rect').first();
  await expect.poll(() => eyelid.evaluate(rect => new Promise(resolve => {
    const observer = new MutationObserver(() => {observer.disconnect(); resolve(true);});
    observer.observe(rect,{attributes:true,attributeFilter:['fill-opacity']});
    setTimeout(() => {observer.disconnect(); resolve(false);},350);
  }))).toBe(true);
  await head.scrollIntoViewIfNeeded();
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
  const head = stage.getByTestId('song-hero-head');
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
    const seam = stage.locator('[data-face-state="ready"] .song-hero-expression-seam');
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
