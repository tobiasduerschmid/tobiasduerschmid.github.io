const {test, expect} = require('@playwright/test');
const {enterInterview} = require('./helpers/stakeholder-interview');

const interview = '/SEBook/interviews/concert-cues/';
const example = 'Could you give me an example of the two kinds of entries?';
const incident = 'Take me back to the last time that happened.';
const signal = 'What did you actually see when the light changed?';
const tolerance = 2;

// Document coordinates distinguish a reflow from scrolling a control into view on a phone.
async function rectangle(locator) {
  return locator.evaluate(element => {
    const {x, y, width, height} = element.getBoundingClientRect();
    return {x:x + window.scrollX, y:y + window.scrollY, width, height};
  });
}

async function stagePositions(page) {
  const portrait = page.locator('[data-stage-portrait]');
  const scene = page.locator('.interview-stage__scene');
  const speaker = page.getByRole('region', {name:'Stakeholder reply'}).getByText('Jules', {exact:true});
  const play = page.locator('[data-stage-play]');
  const consoleTitle = page.getByRole('heading', {name:'Your next turn'});
  const [picture, artwork, byline, playback, choices] = await Promise.all([
    rectangle(portrait), rectangle(scene), rectangle(speaker), rectangle(play), rectangle(consoleTitle),
  ]);
  return {picture, artwork, byline:{y:byline.y}, playback, choices:{y:choices.y}};
}

function assertStable(before, after, state) {
  const shifts = [];
  for (const [anchor, box] of Object.entries(before)) {
    for (const [edge, prior] of Object.entries(box)) {
      const delta = after[anchor][edge] - prior;
      if (Math.abs(delta) > tolerance) shifts.push(`${anchor}.${edge} moved ${delta.toFixed(1)} px`);
    }
  }
  expect.soft(shifts, state).toEqual([]);
}

for (const [device, viewport] of [
  ['desktop', {width:1440, height:900}],
  ['phone', {width:375, height:812}],
]) {
  test(`the stage and playback targets stay in place during a real conversation on ${device}`, async ({page}) => {
    await page.setViewportSize(viewport);
    await enterInterview(page, interview);
    const stage = page.getByRole('region', {name:'Stakeholder reply'});
    const transcript = stage.getByLabel('Reply transcript');
    const audio = stage.locator('audio');
    const choices = page.getByRole('group', {name:'Your next turn'});
    const button = name => stage.getByRole('button', {name,exact:true});
    const replay = button('Replay dialogue');
    const pin = button('Pin quote to notebook');
    async function extraControls() {
      return {pin:await rectangle(pin), replay:await rectangle(replay)};
    }
    async function ask(label) {
      await page.getByRole('searchbox').fill(label);
      await choices.getByRole('button', {name:label,exact:true}).click();
      await expect(transcript.locator('[aria-current=true]')).toContainText(label);
    }
    async function finishClip() {
      await audio.evaluate(clip => { clip.currentTime = clip.duration - .12; });
    }
    await expect(stage.locator('[data-stage-portrait]')).toHaveAttribute('data-face-state', 'ready');
    const intro = await stagePositions(page);
    expect(intro.playback.y - (intro.artwork.y + intro.artwork.height),
      'the playback bar sits directly below the artwork').toBeLessThan(24);
    if (device === 'desktop') {
      expect(intro.artwork.width, 'the illustration uses the wider share of the interview').toBeGreaterThan(viewport.width * .70);
    }
    await ask('What are you trying to get done during a changeover?');
    assertStable(intro, await stagePositions(page), 'first student question');
    await ask(example);
    const playing = await extraControls();
    await button('Pause dialogue').click();
    await expect(audio).toHaveJSProperty('paused', true);
    assertStable(intro, await stagePositions(page), 'paused dialogue');
    assertStable(playing, await extraControls(), 'paused replay and pin buttons');
    await button('Resume dialogue').click();
    await expect(transcript.locator('[aria-current=true]')).toContainText(example);
    assertStable(intro, await stagePositions(page), 'resumed dialogue');

    // Hold the real recording at the network boundary so a fast cache cannot skip the handoff.
    const media = await (await page.request.get(interview + 'scenario.json')).json();
    const replyPath = '**/' + media.clips['operator/desk-entry'];
    let releaseReply;
    const holdReply = new Promise(resolve => { releaseReply = resolve; });
    await page.route(replyPath, async route => { await holdReply; await route.continue(); }, {times:1});
    try {
      const requested = page.waitForRequest(replyPath);
      await finishClip();
      await requested;
      assertStable(intro, await stagePositions(page), 'waiting for the stakeholder recording');
      assertStable({pin:playing.pin}, {pin:await rectangle(pin)}, 'pin during the handoff');
    } finally {
      releaseReply();
    }
    await expect(transcript.locator('[aria-current=true]')).toContainText('Chorus in blue');
    assertStable(intro, await stagePositions(page), 'stakeholder speaking');
    assertStable(playing, await extraControls(), 'stakeholder replay and pin buttons');
    await finishClip();
    await expect(audio).toHaveJSProperty('ended', true);
    assertStable(intro, await stagePositions(page), 'finished dialogue');
    assertStable({pin:playing.pin}, {pin:await rectangle(pin)}, 'pin after playback ends');
    await replay.click();
    await expect(transcript.locator('[aria-current=true]')).toContainText(example);
    assertStable(intro, await stagePositions(page), 'replaying the student question');
    await ask(incident);
    await ask(signal);
    await expect(page.getByRole('button', {name:'Follow lead with Mira'})).toBeVisible();
    assertStable(intro, await stagePositions(page), 'new evidence and lead notice');
  });
}

for (const viewport of [{width:390, height:844}, {width:320, height:640}]) {
  test(`on a ${viewport.width}px phone the first two questions fit above Quick notes`, async ({page}) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.addInitScript(() => Object.defineProperty(document, 'fullscreenEnabled', {value:false}));
    await enterInterview(page, '/SEBook/interviews/mars-friends/');
    const cast = page.getByRole('group', {name:'Choose a stakeholder'});
    const stage = page.getByRole('region', {name:'Stakeholder reply'});
    const choices = page.getByRole('group', {name:'Your next turn'});
    const notes = page.getByRole('region', {name:'Interview notes'});

    // Keep the heading available to assistive technology without a row of title text.
    const heading = await page.getByRole('heading', {level:1}).boundingBox();
    expect(heading.height).toBeLessThanOrEqual(1);
    const transport = [
      stage.getByRole('button', {name:'Back 15 seconds'}),
      stage.getByRole('button', {name:'Forward 15 seconds'}),
      stage.getByRole('button', {name:/^(Play|Pause|Resume) dialogue$/}),
      stage.getByRole('button', {name:'Replay dialogue'}),
      stage.getByRole('button', {name:/Pin quote/}),
      stage.getByRole('button', {name:/^Closed captions/}),
      stage.getByLabel('Sound and voice'),
    ];
    const transportBoxes = await Promise.all(transport.map(control => control.boundingBox()));
    for (const [index, box] of transportBoxes.entries()) {
      expect(box.width).toBeGreaterThanOrEqual(24);
      expect(Math.abs(box.y + box.height / 2 - (transportBoxes[0].y + transportBoxes[0].height / 2))).toBeLessThan(4);
      if (index > 0) expect(box.x).toBeGreaterThan(transportBoxes[index - 1].x);
    }
    for (const [name, role, location] of [
      ['Ari', 'Friend on Earth', 'Kitchen in Seattle, Earth'],
      ['Val', 'Orbital relay steward', 'Space station in Mars orbit'],
    ]) {
      const stakeholder = cast.getByRole('button', {name:name + ' ' + role, exact:true});
      await stakeholder.click();
      const subtitle = await stakeholder.getByText(role, {exact:true}).boundingBox();
      expect(subtitle.height).toBeLessThanOrEqual(1);
      await page.evaluate(() => window.scrollTo(0, 0));
      const byline = stage.getByText(role, {exact:true});
      const locationBadge = stage.locator('.interview-stage__location').filter({hasText:location});
      await expect(byline).toBeInViewport({ratio:1});
      await expect(locationBadge).toBeInViewport({ratio:1});
      const marker = await locationBadge.boundingBox();
      const identity = await byline.boundingBox();
      const scene = await stage.locator('.interview-stage__scene').boundingBox();
      expect(marker.height).toBeGreaterThan(16);
      expect(marker.x + marker.width).toBeLessThanOrEqual(identity.x);
      expect(Math.max(marker.y, identity.y)).toBeLessThan(scene.y + scene.height / 2);

      const firstTwo = choices.getByRole('button');
      const dock = await notes.boundingBox();
      for (const index of [0, 1]) {
        await expect(firstTwo.nth(index)).toBeInViewport({ratio:1});
        const choice = await firstTwo.nth(index).boundingBox();
        expect(choice.y + choice.height).toBeLessThanOrEqual(dock.y);
      }
    }
  });
}

test('one-line questions use less height than wrapped questions on a phone', async ({page}) => {
  await page.setViewportSize({width:390, height:844});
  await page.addInitScript(() => Object.defineProperty(document, 'fullscreenEnabled', {value:false}));
  await enterInterview(page, '/SEBook/interviews/mars-friends/');
  const choices = page.getByRole('group', {name:'Your next turn'});
  await choices.getByRole('button', {name:'How did these breakfasts with Noor get started?'}).click();
  const short = choices.getByRole('button', {name:'What do you mean by “hers and mine”?'});
  const wrapped = choices.getByRole('button', {name:"Back at the apartment, was there ever a morning when breakfast didn't go to plan? What happened?"});
  const [shortCard, wrappedCard] = await Promise.all([rectangle(short), rectangle(wrapped)]);
  expect(shortCard.height).toBeGreaterThanOrEqual(24);
  expect(shortCard.height).toBeLessThan(wrappedCard.height);
});

test('selecting an already-visible question preserves the reader’s position on a scrolled phone', async ({page}) => {
  await page.setViewportSize({width:375, height:812});
  await enterInterview(page, interview);
  const question = page.getByRole('button', {name:incident, exact:true});
  await question.evaluate(element => element.scrollIntoView({block:'start',behavior:'instant'}));
  await expect(question).toBeInViewport({ratio:1});
  const before = await page.evaluate(() => window.scrollY);
  expect(before).toBeGreaterThan(0);
  await question.click();
  await expect(page.getByLabel('Reply transcript')).toContainText(incident);
  const after = await page.evaluate(() => window.scrollY);
  expect(Math.abs(after - before), 'selecting a question should leave the viewport in place').toBeLessThanOrEqual(tolerance);
});
