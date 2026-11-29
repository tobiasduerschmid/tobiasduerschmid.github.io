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
  const transcriptGroup = page.getByLabel('Reply transcript');
  const speaker = page.getByRole('region', {name:'Stakeholder reply'}).getByText('Jules', {exact:true});
  const play = page.locator('[data-stage-play]');
  const consoleTitle = page.getByRole('heading', {name:'Your next turn'});
  const [picture, transcript, byline, playback, choices] = await Promise.all([
    rectangle(portrait), rectangle(transcriptGroup), rectangle(speaker), rectangle(play), rectangle(consoleTitle),
  ]);
  return {picture, transcript, byline:{y:byline.y}, playback, choices:{y:choices.y}};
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
    await expect(stage.getByRole('link', {name:'See open leads'})).toBeVisible();
    assertStable(intro, await stagePositions(page), 'new evidence and lead notice');
  });
}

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
