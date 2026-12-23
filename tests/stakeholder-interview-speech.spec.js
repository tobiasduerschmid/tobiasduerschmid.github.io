const { test, expect } = require('@playwright/test');
const {enterInterview, muteTestSpeakers, portraitArtwork} = require('./helpers/stakeholder-interview');

const interview = '/SEBook/interviews/concert-cues/';
const clipUrl = '**/assets/stakeholder-interviews/speech/*.mp3';
const incident = 'Take me back to the last time that happened.';

async function openConcert(page) {
  await enterInterview(page, interview);
  const payload = await (await page.request.get(interview + 'scenario.json')).json();
  const stage = page.getByRole('region', { name: 'Stakeholder reply' });
  return { stage, audio: stage.locator('audio'), clips: payload.clips };
}

async function expectRecording(audio, name) {
  expect(name, 'A published recording must exist for the selected voice and line').toBeTruthy();
  await expect.poll(() => audio.evaluate(clip => clip.currentTime > 0 && !clip.paused ? clip.currentSrc.split('/').pop() : '')).toBe(name);
}

async function finishRecording(audio) {
  await audio.evaluate(clip => { clip.currentTime = Math.max(0, clip.duration - .12); });
}

async function expectStillPortrait(stage, clock) {
  // Compare painted pixels during actual playback without depending on SVG internals.
  const portrait = stage.locator('[data-stage-portrait]');
  await expect(portrait).toHaveAttribute('data-face-state', /^(ready|drawn|fallback)$/);
  const still = await portrait.screenshot();
  const measuredAt = await clock.evaluate(clip => clip.currentTime);
  await expect.poll(() => clock.evaluate(clip => clip.currentTime)).toBeGreaterThan(measuredAt + .3);
  expect((await portrait.screenshot()).equals(still), 'the reduced-motion portrait stays still during playback').toBe(true);
}

async function expectSpeechWithoutHeadMotion(stage) {
  const head = portraitArtwork(stage).getByTestId('song-hero-head');
  const mouth = head.locator('.song-hero-singing-mouth');
  await expect(mouth).toBeVisible();
  const transform = () => head.evaluate(svg => svg.getScreenCTM().toString());
  const initialPose = await transform();
  const aperture = mouth.locator('path').first();
  const initialShape = await aperture.getAttribute('d');
  await expect(aperture).not.toHaveAttribute('d', initialShape);
  expect(await transform()).toBe(initialPose);
}

test('the briefing, captions and speaker finish playing without native reverse array searches', async ({page}) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    delete Array.prototype.findLast;
    delete Array.prototype.findLastIndex;
  });
  await muteTestSpeakers(page);
  const mars = '/SEBook/interviews/mars-friends/';
  const {scenario, clips} = await (await page.request.get(mars + 'scenario.json')).json();
  const ari = scenario.stakeholders[0];
  await page.goto(mars);
  const opening = page.getByRole('region', {name:'Opening briefing'});
  await opening.getByRole('button', {name:'Start briefing'}).click();
  await expectRecording(opening.locator('audio'), clips['opening/' + scenario.opening.beats[0].id]);
  await opening.getByRole('button', {name:'Skip to interviews'}).click();
  const stage = page.getByRole('region', {name:'Stakeholder reply'});
  const audio = stage.locator('audio');
  await expectRecording(audio, clips[ari.id + '/intro']);
  await expect(stage.locator('#interview-stage-captions')).toContainText(ari.name + ':');
  await finishRecording(audio);
  await expect(audio).toHaveJSProperty('ended', true);
  await expect(stage.getByRole('button', {name:'Forward 15 seconds'})).toBeDisabled();
  await expect(stage.getByRole('button', {name:'Back 15 seconds'})).toBeEnabled();
  expect(errors).toEqual([]);
});

test('first meetings voice Hi and the introduction while the next questions are available', async ({page}) => {
  await page.addInitScript(() => {
    window.interviewRecordings = [];
    document.addEventListener('playing', event => {
      if (event.target.matches('audio[data-stage-audio]')) {
        window.interviewRecordings.push(event.target.currentSrc.split('/').pop());
      }
    }, true);
  });
  const {stage, audio, clips} = await openConcert(page);
  const transcript = stage.getByLabel('Reply transcript');
  const voice = await page.getByLabel('Your voice').inputValue();
  const choices = page.getByRole('group', {name:'Your next turn'});
  await expect(transcript.getByText('Hi', {exact:true})).toBeVisible();
  await expectRecording(audio, clips['operator/intro']);
  expect(await page.evaluate(() => window.interviewRecordings)).toEqual([clips['student/' + voice + '/intro'], clips['operator/intro']]);
  await expect(choices.getByRole('button', {name:incident})).toBeEnabled();
  await page.getByLabel('Your voice').selectOption('drama3-male-a');
  await page.getByRole('button', {name:'Mira Stage manager'}).click();
  await expectRecording(audio, clips['stage-manager/intro']);
  expect(await page.evaluate(() => window.interviewRecordings.slice(-2))).toEqual([clips['student/drama3-male-a/intro'], clips['stage-manager/intro']]);
  await choices.getByRole('button', {name:/where you were standing/}).click();
  await expectRecording(audio, clips['student/drama3-male-a/stage-moment']);

  await page.getByRole('button', {name:'Jules Cue operator'}).click();
  // Nothing has been asked of Jules yet, so arriving again starts with the greeting.
  await expect(transcript.getByText('Hi', {exact:true})).toBeVisible();
  await expectRecording(audio, clips['operator/intro']);
  expect(await page.evaluate(() => window.interviewRecordings.slice(-2))).toEqual([clips['student/drama3-male-a/intro'], clips['operator/intro']]);
  // Returning before asking anything starts with the greeting once more.
  await page.reload();
  await expect(transcript.getByText('Hi', {exact:true})).toBeVisible();
  await expectRecording(audio, clips['operator/intro']);
  expect(await page.evaluate(() => window.interviewRecordings)).toEqual([clips['student/drama3-male-a/intro'], clips['operator/intro']]);
});

test('a browser that refuses sound after a reload starts the greeting with the first click, without reporting a failure', async ({page}) => {
  const {stage, audio, clips} = await openConcert(page);
  await expectRecording(audio, clips['operator/intro']);
  // Refuse sound the way a browser does on a page nobody has used yet.
  await page.addInitScript(() => {
    let used = false;
    addEventListener('click', () => { used = true; }, true);
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      if (used) return play.call(this);
      return Promise.reject(new DOMException('Sound needs a gesture', 'NotAllowedError'));
    };
  });
  await page.reload();
  await expect(stage.getByLabel('Reply transcript').getByText('Hi', {exact:true})).toBeVisible();
  await expect(stage.getByRole('button', {name:'Play dialogue', exact:true})).toBeEnabled();
  await expect(audio).toHaveJSProperty('paused', true);
  await expect(stage.getByText(/could not play/)).toHaveCount(0);
  // Any click on the page counts, here one on the speaker's name.
  await stage.getByText('Cue operator', {exact:true}).click();
  await expectRecording(audio, clips['operator/intro']);
});

test('a Play press the browser still refuses is reported, with the captions as the way to read on', async ({page}) => {
  const {stage, audio, clips} = await openConcert(page);
  await expectRecording(audio, clips['operator/intro']);
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = () => Promise.reject(new DOMException('Sound is blocked', 'NotAllowedError'));
  });
  await page.reload();
  await expect(stage.getByText(/could not play/)).toHaveCount(0);
  await stage.getByRole('button', {name:'Play dialogue', exact:true}).click();
  await expect(stage.getByText(/could not play/)).toBeVisible();
  await expect(stage.getByText(/closed captions/)).toBeVisible();
});

test('on-scene captions follow the active recording across pause, replay and toggling CC', async ({page}) => {
  const {stage, audio, clips} = await openConcert(page);
  const caption = stage.locator('[data-stage-subtitles]');
  const phrase = stage.locator('[data-stage-subtitle-text]');
  const toggle = stage.getByRole('button', {name:/^Closed captions/});
  const voice = await stage.getByLabel('Your voice').inputValue();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(stage.getByRole('button', {name:'Transcript', exact:true})).toHaveCount(0);
  await page.getByRole('button', {name:incident, exact:true}).click();
  await expect(caption).toBeVisible();
  await expect(phrase).toHaveText(/^Take me back/);
  const firstCue = await phrase.textContent();
  expect(incident.startsWith(firstCue)).toBe(true);
  await toggle.press('Space');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(caption).toBeHidden();
  await finishRecording(audio);
  await expectRecording(audio, clips['operator/desk-incident']);
  await stage.getByRole('button', {name:'Pause dialogue', exact:true}).click();
  await audio.evaluate(clip => {clip.currentTime = 2.1;});
  await expect(caption).toBeHidden();
  await toggle.press('Enter');
  await expect(caption).toHaveText('Jules: The desk went green.');
  await expect(caption).toBeVisible();
  await expect(audio).toHaveJSProperty('paused', true);
  await stage.getByRole('button', {name:'Replay dialogue', exact:true}).click();
  await expect(phrase).toHaveText(firstCue);
  await stage.getByLabel('Read dialogue aloud').uncheck();
  await expect(caption).toBeVisible();
  await expect(stage.getByRole('button', {name:'Next caption'})).toBeEnabled();
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(caption).toBeHidden();
  await expect(stage.getByRole('button', {name:'Next caption'})).toBeHidden();
  await toggle.click();
  await stage.getByLabel('Read dialogue aloud').check();
  await stage.getByRole('button', {name:'Play dialogue', exact:true}).click();
  await expectRecording(audio, clips['student/' + voice + '/desk-incident']);
  await finishRecording(audio);
  await expectRecording(audio, clips['operator/desk-incident']);
  await finishRecording(audio);
  await expect(audio).toHaveJSProperty('ended', true);
  await expect(caption).toBeHidden();
  await expect(stage.getByRole('button', {name:'Next caption'})).toBeHidden();
});

test('pinned evidence replays the original question and reply and can be unpinned on stage', async ({page}) => {
  const {stage, audio, clips} = await openConcert(page);
  const voice = await stage.getByLabel('Your voice').inputValue();
  const choices = page.getByRole('group', {name:'Your next turn'});
  const pin = stage.getByRole('button', {name:'Pin quote to notebook', exact:true});
  await stage.getByLabel('Read dialogue aloud').uncheck();
  await choices.getByRole('button', {name:incident, exact:true}).click();
  await pin.click();
  await page.getByRole('button', {name:/^Ren\b/}).click();
  await choices.getByRole('button', {name:'Walk me through your work after a rehearsal.', exact:true}).click();
  await pin.click();

  const notebookButton = page.getByRole('button', {name:'Notebook', exact:true});
  const notebook = page.getByRole('region', {name:'Interview notebook'});
  const exchange = notebook.getByRole('button', {name:'Play exchange with Jules for “' + incident + '”', exact:true});
  await notebookButton.click();
  await expect(notebook.getByRole('button', {name:/^Play exchange with/})).toHaveCount(2);
  await exchange.press('Enter');
  await expect(notebook).toBeHidden();
  const transcript = stage.getByRole('region', {name:'Conversation text'});
  await expect(stage.getByRole('button', {name:'Pause dialogue'})).toBeFocused();
  await expect(transcript).toContainText(incident);
  await expectRecording(audio, clips['student/' + voice + '/desk-incident']);
  await finishRecording(audio);
  await expectRecording(audio, clips['operator/desk-incident']);
  await finishRecording(audio);
  await expect(audio).toHaveJSProperty('ended', true);

  await stage.getByRole('button', {name:'Unpin quote from notebook', exact:true}).click();
  await expect(pin).toBeEnabled();
  await notebookButton.click();
  await expect(exchange).toHaveCount(0);
  await expect(notebook.getByRole('button', {name:/^Play exchange with Ren/})).toBeVisible();
  await notebook.getByText('Conversation history', {exact:true}).click();
  await expect(notebook.getByRole('button', {name:'Revisit reply'})).toHaveCount(2);
});

test('both interviews and My Settings share the closed captions choice', async ({page}) => {
  const setting = page.getByRole('checkbox', {name:'Narration closed captions'});
  const cc = page.getByRole('button', {name:/^Closed captions/});
  await page.goto('/settings/');
  await expect(setting).toBeChecked();
  await setting.press('Space');
  for (const slug of ['mars-friends', 'concert-cues']) {
    await enterInterview(page, '/SEBook/interviews/' + slug + '/');
    await expect(cc).toHaveAttribute('aria-pressed', 'false');
  }
  await cc.press('Space');
  await page.reload();
  await expect(cc).toHaveAttribute('aria-pressed', 'true');
  await page.goto('/settings/');
  await expect(setting).toBeChecked();
});

test('on-scene captions let a phone reader step through every word at double caption size', async ({page}) => {
  await page.setViewportSize({width:390, height:844});
  await page.addInitScript(() => Object.defineProperty(document, 'fullscreenEnabled', {value:false}));
  await page.goto('/settings/');
  await page.getByLabel('Narration caption size', {exact:true}).selectOption('2');
  const mars = '/SEBook/interviews/mars-friends/';
  const {scenario} = await (await page.request.get(mars + 'scenario.json')).json();
  const question = scenario.stakeholders[0].turns.find(turn => turn.id === 'ari-ritual');
  await enterInterview(page, mars);
  const stage = page.getByRole('region', {name:'Stakeholder reply'});
  const soundOptions = stage.getByLabel('Sound and voice', {exact:true});
  await soundOptions.click();
  await stage.getByLabel('Read dialogue aloud').uncheck();
  await soundOptions.click();
  await page.getByRole('button', {name:question.label, exact:true}).click();
  const previous = stage.getByRole('button', {name:'Previous caption'});
  const next = stage.getByRole('button', {name:'Next caption'});
  const phrase = stage.locator('[data-stage-subtitle-text]');
  const speaker = stage.locator('[data-stage-subtitle-speaker]');
  await expect(previous).toBeDisabled();
  await expect(next).toBeEnabled();
  const firstPhrase = await phrase.innerText();
  await next.press('Enter');
  await expect(phrase).not.toHaveText(firstPhrase);
  await previous.press('Enter');
  await expect(phrase).toHaveText(firstPhrase);
  const arrow = await next.boundingBox();
  const spoken = {'You:':[], 'Ari:':[]};
  while (true) {
    await expect(phrase).toBeInViewport({ratio:1});
    const text = await phrase.innerText();
    const lines = await phrase.evaluate(el => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return new Set(Array.from(range.getClientRects(), rect => Math.round(rect.top))).size;
    });
    expect(lines, text).toBeLessThanOrEqual(4);
    spoken[await speaker.innerText()].push(text);
    if (!await next.isEnabled()) break;
    // A reader can keep tapping the same arrow as the caption changes length.
    await page.mouse.click(arrow.x + arrow.width / 2, arrow.y + arrow.height / 2);
    await expect(phrase).not.toHaveText(text);
  }
  expect(spoken['You:'].join(' ')).toBe(question.label);
  expect(spoken['Ari:'].join(' ')).toBe(question.reply);
  await expect(stage.locator('audio')).toHaveJSProperty('paused', true);
  await expect(stage.getByRole('button', {name:/^Closed captions/})).toBeInViewport({ratio:1});
});

test('on-scene captions advance within a long recorded sentence and follow a backward seek', async ({page}) => {
  const path = '/SEBook/interviews/mars-friends/';
  const {scenario, clips, sentences} = await (await page.request.get(path + 'scenario.json')).json();
  const ari = scenario.stakeholders.find(person => person.id === 'ari');
  const turn = ari.turns.find(turn => turn.id === 'ari-ritual');
  const clip = clips['ari/ari-ritual'];
  const band = sentences[clip];
  const lineIndex = band.findIndex(([end]) => end > turn.reply.indexOf('Anyway,'));
  const start = band[lineIndex][1];
  const end = band[lineIndex + 1][1];
  const line = turn.reply.slice(band[lineIndex - 1][0], band[lineIndex][0]).trim();
  await enterInterview(page, path);
  const stage = page.getByRole('region', {name:'Stakeholder reply'});
  const audio = stage.locator('audio');
  const phrase = stage.locator('[data-stage-subtitle-text]');
  await page.getByRole('button', {name:turn.label, exact:true}).click();
  await expect(stage).toHaveAttribute('data-speaking', 'student');
  await finishRecording(audio);
  await expectRecording(audio, clip);
  await stage.getByRole('button', {name:'Pause dialogue'}).click();
  await audio.evaluate((el, time) => { el.currentTime = time; }, start + .05);
  await expect(phrase).toHaveText(/^Anyway,/);
  const openingWords = await phrase.innerText();
  expect(line.startsWith(openingWords)).toBe(true);
  expect(openingWords.length).toBeLessThan(line.length);
  await audio.evaluate((el, time) => { el.currentTime = time; }, end - .05);
  await expect(phrase).toHaveText(/under our mug\.$/);
  expect(line.endsWith(await phrase.innerText())).toBe(true);
  await audio.evaluate((el, time) => { el.currentTime = time; }, start + .05);
  await expect(phrase).toHaveText(openingWords);
});

test('playback speed applies immediately to both voices, replays, and the next visit on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { stage, audio, clips } = await openConcert(page);
  const speed = stage.getByLabel('Playback speed');
  async function openSoundOptions() {
    if (!await speed.isVisible()) await stage.getByLabel('Sound and voice', {exact:true}).click();
  }
  await openSoundOptions();
  await speed.selectOption('1.5');
  await page.getByRole('button', { name: incident, exact: true }).click();
  const voice = await page.getByLabel('Your voice').inputValue();
  await expectRecording(audio, clips['student/' + voice + '/desk-incident']);
  await expect(audio).toHaveJSProperty('playbackRate', 1.5);
  await speed.selectOption('0.75');
  await expect(audio).toHaveJSProperty('playbackRate', .75);
  await finishRecording(audio);
  await expectRecording(audio, clips['operator/desk-incident']);
  await expect(audio).toHaveJSProperty('playbackRate', .75);
  await stage.getByRole('button', { name: 'Replay dialogue' }).click();
  await expectRecording(audio, clips['student/' + voice + '/desk-incident']);
  await expect(audio).toHaveJSProperty('playbackRate', .75);
  await page.reload();
  await openSoundOptions();
  await expect(speed).toHaveValue('0.75');
  await stage.getByRole('button', { name: 'Play dialogue', exact: true }).click();
  await expectRecording(audio, clips['student/' + voice + '/desk-incident']);
  await expect(audio).toHaveJSProperty('playbackRate', .75);
});

test('a question asked during a slow speaker change can only be played, skipped or pinned once its speaker appears', async ({page}) => {
  const mars = '/SEBook/interviews/mars-friends/';
  const {scenario, clips} = await (await page.request.get(mars + 'scenario.json')).json();
  const [ari, noor] = scenario.stakeholders;
  const question = noor.turns.find(turn => turn.id === 'noor-story');
  let release;
  const held = new Promise(resolve => { release = resolve; });
  await page.route('**' + noor.scene.backdrop, async route => {
    await held;
    await route.continue();
  });
  const stage = page.getByRole('region', {name:'Stakeholder reply'});
  const play = stage.getByRole('button', {name:'Play dialogue', exact:true});
  const forward = stage.getByRole('button', {name:'Forward 15 seconds'});
  const pin = stage.getByRole('button', {name:'Pin quote to notebook'});
  const transcript = stage.getByRole('group', {name:'Reply transcript'});
  const voice = 'drama3-male-a';
  try {
    await enterInterview(page, mars, {waitUntil:'domcontentloaded'});
    await stage.getByText(ari.name, {exact:true}).waitFor();
    await page.getByRole('button', {name:noor.name + ' ' + noor.role, exact:true}).click();
    await page.getByRole('button', {name:question.label, exact:true}).click();
    await stage.getByLabel('Read dialogue aloud').uncheck();
    await stage.getByLabel('Your voice').selectOption(voice);
    await expect(stage.getByRole('status')).toContainText('Loading the scene for Noor');
    await expect(transcript).toContainText(ari.intro);
    await expect(play).toBeDisabled();
    await expect(forward).toBeDisabled();
    await expect(pin).toBeDisabled();
  } finally {
    release();
  }
  await expect(transcript).toHaveAccessibleDescription(noor.name + ' ' + noor.role);
  await expect(transcript).toContainText(question.reply);
  await expect(forward).toBeEnabled();
  await expect(pin).toBeEnabled();
  await expect(stage.locator('audio')).toHaveJSProperty('paused', true);
  await play.click();
  await expectRecording(stage.locator('audio'), clips['student/' + voice + '/' + question.id]);
});

test('paused jumps show Ari’s expression at the destination and restore listening on the question', async ({page}) => {
  await enterInterview(page, '/SEBook/interviews/mars-friends/');
  const stage = page.getByRole('region', {name:'Stakeholder reply'});
  const portrait = stage.locator('[data-stage-portrait]');
  const mouth = portraitArtwork(stage).getByTestId('song-hero-head').locator('.song-hero-singing-mouth');
  const audio = stage.locator('audio');
  await page.getByLabel('Your voice').selectOption('drama3-female6');
  await page.getByRole('button', {name:/how did these breakfasts get started/}).click();
  await expect(stage).toHaveAttribute('data-speaking', 'student');
  await stage.getByRole('button', {name:'Pause dialogue', exact:true}).click();
  // Anchor the first jump within the question. The two jumps land in
  // the memory of Noor leaving and the later, amused part of the story.
  await audio.evaluate(clip => { clip.currentTime = .5; });
  const forward = stage.getByRole('button', {name:'Forward 15 seconds'});
  const back = stage.getByRole('button', {name:'Back 15 seconds'});
  for (const [jump, expression] of [[forward,'wistful'], [forward,'amused'], [back,'wistful'], [back,'listening']]) {
    await jump.click();
    await expect(portrait).toHaveAttribute('data-expression', expression);
    await expect(audio).toHaveJSProperty('paused', true);
    if (expression === 'wistful') await expect(mouth).toBeVisible();
  }
  await expect(stage.locator('[data-stage-subtitle-speaker]')).toHaveText('You:');
  await expect(mouth).toBeHidden();
});

test('15-second jumps cross exchanges at twice the playback speed without changing the live speaker', async ({page}) => {
  const url = '/SEBook/interviews/mars-friends/';
  const {scenario, clips, sentences} = await (await page.request.get(url + 'scenario.json')).json();
  const [ari, noor] = scenario.stakeholders;
  const first = ari.turns.find(turn => turn.id === 'ari-ritual');
  const second = noor.turns.find(turn => turn.id === 'noor-story');
  await enterInterview(page, url);
  const stage = page.getByRole('region', {name:'Stakeholder reply'});
  const audio = stage.locator('audio');
  await page.getByLabel('Read dialogue aloud').uncheck();
  await stage.getByLabel('Playback speed').selectOption('2');
  const play = stage.getByRole('button', {name:'Play dialogue', exact:true});
  const pause = stage.getByRole('button', {name:'Pause dialogue', exact:true});
  const back = stage.getByRole('button', {name:'Back 15 seconds'});
  const forward = stage.getByRole('button', {name:'Forward 15 seconds'});
  const transcript = stage.getByLabel('Reply transcript');
  await page.getByRole('button', {name:first.label, exact:true}).click();
  await expect(back).toBeDisabled();
  await expect(forward).toBeEnabled();
  await play.click();
  await expect(stage).toHaveAttribute('data-speaking', 'student');
  await finishRecording(audio);
  await expectRecording(audio, clips['ari/ari-ritual']);
  const firstReplyLength = await audio.evaluate(clip => clip.duration);
  expect(firstReplyLength).toBeGreaterThan(15);

  const nextSpeaker = page.getByRole('button', {name:`${noor.name} ${noor.role}`, exact:true});
  await nextSpeaker.click();
  await page.getByRole('button', {name:second.label, exact:true}).click();
  await play.click();
  await expect(stage).toHaveAttribute('data-speaking', 'student');
  await pause.click();
  await audio.evaluate(clip => { clip.currentTime = .5; });
  await back.click();
  await expect(transcript).toContainText(first.label);
  await expect.poll(() => audio.evaluate(clip => clip.currentTime)).toBeCloseTo(firstReplyLength - 14.5, 1);
  const captionSpeaker = stage.locator('[data-stage-subtitle-speaker]');
  const phrase = stage.locator('[data-stage-subtitle-text]');
  await expect(captionSpeaker).toHaveText('Ari:');
  // The caption shows words from the sentence being spoken at the time the jump lands on.
  const band = sentences[clips['ari/ari-ritual']];
  const landed = band.findLastIndex(([, start]) => start <= firstReplyLength - 14.5);
  const recalledSentence = first.reply.slice(landed ? band[landed - 1][0] : 0, band[landed][0]);
  await expect.poll(async () => {
    const words = await phrase.innerText();
    return words.length > 0 && recalledSentence.includes(words);
  }).toBe(true);
  await expect(audio).toHaveJSProperty('paused', true);
  await expect(nextSpeaker).toHaveAttribute('aria-pressed', 'true');

  await forward.click();
  await expect(transcript).toContainText(second.label);
  await expect.poll(() => audio.evaluate(clip => clip.currentTime)).toBeCloseTo(.5, 1);
  await expect(captionSpeaker).toHaveText('You:');
  expect(second.label.startsWith(await phrase.innerText())).toBe(true);
  await expect(audio).toHaveJSProperty('playbackRate', 2);
  await back.click();
  await expect(transcript).toContainText(first.label);
  await back.click({clickCount:4});
  await expect.poll(() => audio.evaluate(clip => clip.currentTime)).toBe(0);
  await expect(back).toBeDisabled();
  await stage.getByRole('button', {name:'Resume dialogue'}).click();
  await expect(stage).toHaveAttribute('data-speaking', 'student');
  await finishRecording(audio);
  await expect(stage).toHaveAttribute('data-speaking', 'stakeholder');
  await finishRecording(audio);
  await expect(transcript).toContainText(second.label);
  await expect(stage).toHaveAttribute('data-speaking', 'student');
  await finishRecording(audio);
  await expect(stage).toHaveAttribute('data-speaking', 'stakeholder');
  await finishRecording(audio);
  await expect(forward).toBeDisabled();
});

test('the narrated briefing highlights the current sentence and follows playback', async ({page}) => {
  await muteTestSpeakers(page);
  await page.addInitScript(() => Object.defineProperty(document, 'fullscreenEnabled', {value:false}));
  await page.goto('/SEBook/interviews/mars-friends/');
  const briefing = page.getByRole('region', {name:'Opening briefing'});
  const audio = briefing.locator('audio');
  const first = briefing.getByText('Welcome to the future!', {exact:true});
  const secondText = 'Several hundred people live in a settlement on Mars, and nearly all of them have someone on Earth they miss';
  const second = briefing.getByText(secondText, {exact:true});
  const withPeriod = briefing.getByText(secondText + '.', {exact:true});
  const start = briefing.getByRole('button', {name:'Start briefing', exact:true});
  const pause = briefing.getByRole('button', {name:'Pause briefing', exact:true});
  await expect(first).toHaveCSS('text-decoration-line', 'none');
  await start.click();
  await expect(first).toHaveCSS('text-decoration-line', 'underline');
  await pause.click();
  await audio.evaluate(clip => { clip.currentTime = 4; });
  await expect(second).toHaveCSS('text-decoration-line', 'underline');
  await expect(withPeriod).toHaveCSS('text-decoration-line', 'none');
  await expect(first).toHaveCSS('text-decoration-line', 'none');

  await page.evaluate(() => document.documentElement.classList.remove('dark-mode'));
  await expect(second).toHaveCSS('color', await first.evaluate(sentence => getComputedStyle(sentence).color));
  await page.evaluate(() => document.documentElement.classList.add('dark-mode'));
  await expect(second).toHaveCSS('color', await first.evaluate(sentence => getComputedStyle(sentence).color));
  await briefing.getByRole('button', {name:'Replay briefing', exact:true}).click();
  await expect(first).toHaveCSS('text-decoration-line', 'underline');
  await expect(second).toHaveCSS('text-decoration-line', 'none');
  await briefing.getByRole('button', {name:'Skip to interviews', exact:true}).click();
  await expect(briefing).toBeHidden();
});

test('asking for a repeat voices the request and repeats the exact reply, including an introduction', async ({ page }) => {
  const { stage, audio, clips } = await openConcert(page);
  const repeat = page.getByRole('button', { name: 'Could you say that again?', exact: true });
  const sound = page.getByLabel('Read dialogue aloud');
  const intro = await stage.locator('[data-stage-caption]').textContent();
  const voice = page.getByLabel('Your voice');
  await voice.selectOption('drama3-female6');
  await repeat.click();
  await expectRecording(audio, clips['student/drama3-female6/repeat']);
  await expect(stage.getByLabel('Reply transcript')).toContainText('Could you say that again?');
  await finishRecording(audio);
  await expectRecording(audio, clips['operator/intro']);
  await expect(stage.getByLabel('Reply transcript')).toContainText(intro);
  await sound.uncheck();
  await page.getByRole('button', { name: incident, exact: true }).click();
  const answer = await stage.locator('[data-stage-caption]').textContent();
  expect(answer).not.toBe(intro);
  await repeat.click();
  await expect(audio).toHaveJSProperty('paused', true);
  await expect(stage.getByLabel('Reply transcript')).toContainText('Could you say that again?');
  await expect(stage.getByLabel('Reply transcript')).toContainText(answer);
  await voice.selectOption('drama3-male-a');
  await stage.getByRole('button', { name: 'Play dialogue', exact: true }).click();
  await expectRecording(audio, clips['student/drama3-male-a/repeat']);
  await finishRecording(audio);
  await expectRecording(audio, clips['operator/desk-incident']);
});

test('a selected student voice asks first, the stakeholder answers second, and replay starts with the question', async ({ page }) => {
  const { stage, audio, clips } = await openConcert(page);
  const voice = 'drama3-male-a';
  await page.getByLabel('Your voice').selectOption(voice);
  await page.getByRole('button', { name: incident, exact: true }).click();
  const student = clips['student/' + voice + '/desk-incident'];
  await expectRecording(audio, student);
  await expect(stage.getByLabel('Reply transcript')).toContainText(incident);
  await expect(stage.locator('[aria-current=true]')).toContainText(incident);
  const face = portraitArtwork(stage).getByTestId('song-hero-head');
  await expect(face).toBeVisible();
  await expect(face.locator('.song-hero-singing-mouth')).toBeHidden();
  await stage.getByRole('button', { name: 'Pause dialogue' }).click();
  await expect.poll(() => audio.evaluate(clip => clip.paused)).toBe(true);
  await stage.getByRole('button', { name: 'Resume dialogue' }).click();
  await expectRecording(audio, student);
  await finishRecording(audio);
  await expectRecording(audio, clips['operator/desk-incident']);
  await expect(stage.locator('[aria-current=true]')).toContainText('desk went green');
  await stage.getByRole('button', { name: 'Replay dialogue' }).click();
  await expectRecording(audio, student);
});

test('an unavailable student recording still plays the answer and preserves both printed lines', async ({ page }) => {
  const { stage, audio, clips } = await openConcert(page);
  await page.getByLabel('Your voice').selectOption('drama3-female6');
  await page.route('**/' + clips['student/drama3-female6/desk-incident'], route => route.abort('failed'));
  await page.getByRole('button', { name: incident, exact: true }).click();
  await expectRecording(audio, clips['operator/desk-incident']);
  await expect(stage.getByRole('status')).toContainText('your question');
  const transcript = stage.getByLabel('Reply transcript');
  await expect(transcript).toContainText(incident);
  await expect(transcript).toContainText('desk went green');
  await expect(stage.locator('[data-stage-subtitle-speaker]')).toHaveText('Jules:');
  await expect(stage.locator('[data-stage-subtitles]')).toBeVisible();
  await finishRecording(audio);
  await expect(stage.getByRole('button', {name:'Next caption'})).toBeEnabled();
  await expect(stage.locator('[data-stage-subtitle-speaker]')).toHaveText('You:');
});

test('changing voices interrupts a student mid-question, leaves an answer playing, and affects the next replay', async ({ page }) => {
  const { stage, audio, clips } = await openConcert(page);
  const choices = page.getByLabel('Your voice');
  const female = clips['student/drama3-female6/desk-incident'];
  const male = clips['student/drama3-male-a/desk-incident'];
  await choices.selectOption('drama3-female6');
  await page.getByRole('button', { name: incident, exact: true }).click();
  await expectRecording(audio, female);
  await choices.selectOption('drama3-male-a');
  await expect.poll(() => audio.evaluate(clip => clip.paused)).toBe(true);
  await stage.getByRole('button', { name: 'Play dialogue', exact: true }).click();
  await expectRecording(audio, male);
  await finishRecording(audio);
  await expectRecording(audio, clips['operator/desk-incident']);
  await choices.selectOption('drama3-female6');
  await expectRecording(audio, clips['operator/desk-incident']);
  await stage.getByRole('button', { name: 'Replay dialogue' }).click();
  await expectRecording(audio, female);
});

test('switching stakeholders while a question buffers cancels the pending answer', async ({ page }) => {
  const { stage, audio, clips } = await openConcert(page);
  const delayed = clips['student/drama3-female6/desk-incident'];
  const observed = new Set();
  page.on('request', request => observed.add(new URL(request.url()).pathname.split('/').pop()));
  let release;
  const hold = new Promise(resolve => { release = resolve; });
  await page.route('**/' + delayed, async route => {
    await hold;
    // The old URL may have already been cancelled by the browser.
    await route.abort('failed').catch(() => {});
  });
  await page.getByLabel('Your voice').selectOption('drama3-female6');
  const buffering = page.waitForRequest(request => request.url().endsWith('/' + delayed));
  await page.getByRole('button', { name: incident, exact: true }).click();
  await buffering;
  try {
    await page.getByRole('button', { name: /Mira.*Stage manager/i }).click();
  } finally {
    release();
  }
  await expectRecording(audio, clips['stage-manager/intro']);
  await expect(stage.getByLabel('Reply transcript')).not.toContainText(incident);
  await page.getByRole('button', {name:/where you were standing/}).click();
  await expectRecording(audio, clips['student/drama3-female6/stage-moment']);
  expect(observed.has(clips['operator/desk-incident'])).toBe(false);
});

test('a saved reduced-motion preference keeps the portrait still except for the speaking lips', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto(interview + '?reduce-motion=1');
  const { stage, audio, clips } = await openConcert(page);
  await page.getByLabel('Your voice').selectOption('drama3-male-a');
  await page.getByRole('button', { name: incident, exact: true }).click();
  await expectRecording(audio, clips['student/drama3-male-a/desk-incident']);
  await expectStillPortrait(stage, audio);
  await finishRecording(audio);
  await expectRecording(audio, clips['operator/desk-incident']);
  await expectSpeechWithoutHeadMotion(stage);
});

test('with sound off a new meeting can be read, played on demand, paused and replayed', async ({ page }) => {
  const {stage:speaker, audio:recordedReply, clips} = await openConcert(page);
  await page.getByLabel('Read dialogue aloud').uncheck();
  await page.getByRole('button', {name:'Mira Stage manager'}).click();
  const play = speaker.getByRole('button', { name: 'Play dialogue', exact: true });
  const voice = await speaker.getByLabel('Your voice').inputValue();
  await expect(play).toBeEnabled();
  await expect(speaker.getByLabel('Reply transcript').getByText('Hi', {exact:true})).toBeVisible();
  await expect(recordedReply).toHaveJSProperty('paused', true);
  await play.click();
  await expectRecording(recordedReply, clips['stage-manager/intro']);
  await speaker.getByRole('button', { name: 'Pause dialogue' }).click();
  await expect(recordedReply).toHaveJSProperty('paused', true);
  await speaker.getByRole('button', { name: 'Replay dialogue' }).click();
  await expectRecording(recordedReply, clips['student/' + voice + '/intro']);
  await expectRecording(recordedReply, clips['stage-manager/intro']);
});

test('a missing recording preserves the visible reply and permits retry', async ({ page }) => {
  await page.route(clipUrl, route => route.abort('failed'));
  await enterInterview(page, interview);
  const speaker = page.getByRole('region', { name: 'Stakeholder reply' });
  const { scenario, clips } = await (await page.request.get(interview + 'scenario.json')).json();
  await expect(speaker.getByRole('status')).toContainText('Audio could not play');
  const phrases = speaker.locator('[data-stage-subtitle-text]');
  await expect(phrases).toHaveText('Hi');
  await speaker.getByRole('button', {name:'Next caption'}).click();
  expect(scenario.stakeholders[0].intro.startsWith(await phrases.innerText())).toBe(true);
  await page.unroute(clipUrl);
  await speaker.getByRole('button', { name: 'Play dialogue', exact: true }).click();
  await expectRecording(speaker.locator('audio'), clips['operator/intro']);
});

test('a speaker change interrupts the old recording and preserves reduced motion for the next speaker', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const {stage:speaker, audio:clock, clips} = await openConcert(page);
  await page.getByRole('checkbox', { name: 'Read dialogue aloud' }).uncheck();
  const play = speaker.getByRole('button', { name: 'Play dialogue', exact: true });
  await play.click();
  await expectRecording(clock, clips['operator/intro']);
  await page.getByRole('button', { name: /Mira.*Stage manager/i }).click();
  await expect(speaker.getByLabel('Reply transcript')).toHaveAccessibleDescription('Mira Stage manager');
  await expect.poll(() => clock.evaluate(clip => clip.paused)).toBe(true);
  await play.click();
  await expectRecording(clock, clips['stage-manager/intro']);
  await expectSpeechWithoutHeadMotion(speaker);
});

test('voice migrates to a cookie and both voice and speed follow the student to another interview', async ({page, context}) => {
  const concert = '/SEBook/interviews/concert-cues/';
  await page.goto('/settings/');
  await page.evaluate(() => localStorage.setItem('sebook-interview-student-voice','drama3-male-a'));
  await enterInterview(page, concert);
  const voice = page.getByRole('combobox',{name:'Your voice',exact:true});
  const speed = page.locator('[data-interview-stage]').getByRole('combobox',{name:'Playback speed'});
  await expect(voice).toHaveValue('drama3-male-a');
  expect(await page.evaluate(() => localStorage.getItem('sebook-interview-student-voice'))).toBeNull();
  await voice.selectOption({label:'Female'});
  await speed.selectOption('1.5');
  const cookies = await context.cookies();
  expect(cookies.find(c=>c.name==='sebook-interview-student-voice')?.value).toBe('drama3-female6');
  expect(JSON.parse(decodeURIComponent(cookies.find(c=>c.name==='sebook-narration-preferences').value)).speed).toBe(1.5);
  await enterInterview(page, '/SEBook/interviews/mars-friends/');
  await expect(voice).toHaveValue('drama3-female6');
  await expect(speed).toHaveValue('1.5');
  await expect(page.locator('[data-stage-audio]')).toHaveJSProperty('playbackRate',1.5);
  await page.goto('/cookies/');
  for (const key of ['sebook-interview-student-voice','sebook-narration-preferences']) {
    await page.getByRole('button',{name:'Delete '+key,exact:true}).click();
    expect((await context.cookies()).some(cookie => cookie.name === key)).toBe(false);
  }
  await enterInterview(page, concert);
  await expect(voice).toHaveValue('drama3-female6');
  await expect(speed).toHaveValue('1');
});
