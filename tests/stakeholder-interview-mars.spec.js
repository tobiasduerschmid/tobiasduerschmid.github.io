const { test, expect } = require('@playwright/test');
const { enterInterview, muteTestSpeakers, portraitArtwork } = require('./helpers/stakeholder-interview');

test('two accounts of “tomorrow” unlock a follow-up and accompany the learner into the Mars design exercise', async ({ page }) => {
  await enterInterview(page, '/SEBook/interviews/mars-friends/');
  await page.getByLabel('Read dialogue aloud').uncheck();
  const choices = page.getByRole('group', { name: 'Your next turn' });
  const transcript = page.getByRole('group', { name: 'Reply transcript' });
  const pin = page.getByRole('button', { name: 'Pin quote to notebook' });
  const invitation = choices.getByRole('button', { name: /What does that change for you/ });
  await expect(choices.getByRole('button')).toHaveCount(3);
  await choices.getByRole('button', { name: /last Saturday didn't go to plan/ }).click();
  await expect(choices.getByRole('button').first()).toHaveAccessibleName('When you wrote “tomorrow”, which morning were you picturing?');
  await expect(choices.getByRole('button').nth(1)).toHaveAccessibleName("You'd written a whole apology by lunch. What did you think had happened?");
  await choices.getByRole('button', { name: 'When you wrote “tomorrow”, which morning were you picturing?' }).click();
  await expect(transcript).toContainText('Nothing about Seattle. Nothing about eight.');
  await pin.click();
  await expect(invitation).toHaveCount(0);

  await page.getByRole('group', { name: 'Choose a stakeholder' }).getByRole('button', { name: /^Noor\b/ }).click();
  await choices.getByRole('button', { name: /your last breakfast with Ari second-hand/ }).click();
  await choices.getByRole('button', { name: 'When you said tomorrow, what did you have in mind?' }).click();
  await expect(transcript).toContainText('My first breakfast after I\'d slept');
  await pin.click();
  const lead = page.getByRole('listitem').filter({ hasText: 'Noor had her own idea of “tomorrow”' });
  await lead.getByRole('button', { name: 'Follow lead with Ari' }).click();
  await expect(invitation).toBeFocused();
  await invitation.click();
  await expect(transcript).toContainText('What time would that have been for me?');

  const draft = 'Ari wants to agree which two breakfasts they mean before either friend sends an ending.';
  await page.getByLabel('Quick notes').fill(draft);
  const notebook = page.getByRole('button', { name: 'Notebook', exact: true });
  await notebook.click();
  const notes = page.getByRole('region', { name: 'Interview notebook' });
  await expect(notes.getByRole('listitem').filter({ hasText: 'Nothing about Seattle' })).toContainText('Ari');
  await expect(notes.getByRole('listitem').filter({ hasText: 'My first breakfast after I\'d slept' })).toContainText('Noor');
  await notes.getByRole('button', { name: 'Finish and debrief' }).click();
  await page.getByRole('region', { name: 'Debrief' }).getByRole('link', { name: 'Design the next breakfast' }).click();
  await expect(page.getByRole('heading', { name: 'Give two designs the same bad morning' })).toBeVisible();
  await page.getByRole('link', { name: 'Reopen the interviews and notebook' }).click();
  await expect(transcript).toContainText('What time would that have been for me?');
  await notebook.click();
  await expect(page.getByLabel('My requirements and open questions')).toHaveJSProperty('innerText', draft);
  await expect(notes.getByRole('button', { name: /^Unpin/ })).toHaveCount(2);
});

// Ask a question, skip to the end of its recording, and wait for the reply's recording to play.
async function hearReply(page, stage, question, recording) {
  const audio = stage.locator('audio');
  await page.getByRole('group', {name:'Your next turn'}).getByRole('button', {name:question}).click();
  await expect(stage).toHaveAttribute('data-speaking', 'student');
  // A new clip can already be playing while its duration is still NaN.
  // Wait for the media clock before seeking either half of the exchange.
  await expect.poll(() => audio.evaluate(clip => Number.isFinite(clip.duration))).toBe(true);
  await audio.evaluate(clip => { clip.currentTime = Math.max(0, clip.duration - .12); });
  await expect.poll(() => audio.evaluate(clip =>
    !clip.paused && Number.isFinite(clip.duration) && clip.currentSrc.split('/').pop())).toBe(recording);
}

test('Ari’s face follows what his voice is told to feel, sentence by sentence, and he laughs where the recording does', async ({ page }) => {
  await page.emulateMedia({reducedMotion:'no-preference'});
  await enterInterview(page, '/SEBook/interviews/mars-friends/');
  const {scenario, clips, sentences, words = {}} = await (await page.request.get('/SEBook/interviews/mars-friends/scenario.json')).json();
  const turn = scenario.stakeholders[0].turns.find(({id}) => id === 'ari-ritual');
  const recording = clips['ari/ari-ritual'];
  const stage = page.getByRole('region', {name:'Stakeholder reply'});
  const audio = stage.locator('audio');
  const portrait = stage.locator('[data-stage-portrait]');
  await hearReply(page, stage, /how did these breakfasts get started/, recording);
  // The same cues the page uses, placed on this recording's clock.
  const track = await page.evaluate(async ({turn, marks, starts}) => {
    const {expressionCues, expressionTrack} = await import('/js/stakeholder-interview/expression-cues.mjs');
    const clip = document.querySelector('[data-stage-audio]');
    return expressionTrack(expressionCues(turn.reply, turn), {marks, sentences:starts, duration:clip.duration, length:turn.reply.length});
  }, {turn, marks:words[recording] ?? [], starts:sentences[recording] ?? []});
  const feelings = track.faces.map(({face}) => face);
  expect(feelings).toEqual(['warm', 'wistful', 'amused', 'earnest', 'tender']);
  const laugh = track.sounds.find(({kind}) => kind === 'laugh');
  expect(laugh.end).toBeGreaterThan(laugh.start);
  async function faceAt(time) {
    await audio.evaluate((clip, at) => { clip.currentTime = at; return clip.play(); }, time);
    return portrait;
  }
  await expect(await faceAt(track.faces[1].time + .6)).toHaveAttribute('data-expression', 'wistful');
  await expect(await faceAt((laugh.start + laugh.end) / 2)).toHaveAttribute('data-expression', 'laughing');
  await expect(await faceAt(track.faces[3].time + .6)).toHaveAttribute('data-expression', 'earnest');
});

test('rewinding a paused reply restores the head position carried over from the question', async ({page}) => {
  await page.emulateMedia({reducedMotion:'no-preference'});
  const url = '/SEBook/interviews/mars-friends/';
  await enterInterview(page,url);
  const {scenario,clips} = await (await page.request.get(url+'scenario.json')).json();
  const turn = scenario.stakeholders[0].turns.find(turn => turn.id === 'ari-breakfast');
  const recording = clips['ari/ari-breakfast'];
  const stage = page.getByRole('region',{name:'Stakeholder reply'});
  const audio = stage.locator('audio');
  const head = portraitArtwork(stage).getByTestId('song-hero-head');
  await expect(head).toBeVisible();
  // Capture the first painted frame in the playback event, before the
  // media clock has advanced past the transition to speaking.
  const opening = await audio.evaluateHandle((clip,file) => {
    const sample = {};
    clip.addEventListener('playing', function first() {
      if (!clip.currentSrc.endsWith(file)) return;
      clip.removeEventListener('playing',first);
      const picture = clip.closest('[data-interview-stage]').querySelector('[data-stage-portrait] iframe');
      const {e,f} = picture.contentDocument.querySelector('[data-testid="song-hero-head"]').getScreenCTM();
      Object.assign(sample,{time:clip.currentTime,x:e,y:f});
    });
    return sample;
  },recording);
  await hearReply(page,stage,turn.label,recording);
  await expect(stage).toHaveAttribute('data-speaking','stakeholder');
  await stage.getByRole('button',{name:'Pause dialogue',exact:true}).click();
  const {time,x,y} = await opening.jsonValue();
  expect(time).toBeLessThan(.15);
  for (const at of [5,time]) {
    await audio.evaluate((clip,at) => new Promise(resolve => {
      clip.addEventListener('seeked',() => resolve(),{once:true});
      clip.currentTime = at;
    }),at);
    const distance = await head.evaluate((svg,{x,y}) => {
      const {e,f} = svg.getScreenCTM();
      return Math.hypot(e-x,f-y);
    },{x,y});
    if (at === time) expect(distance).toBeLessThan(.5);
    else expect(distance).toBeGreaterThan(1);
  }
});

test('Noor softens on the word home and returns to the earlier feeling when the student seeks back', async ({page}) => {
  const url = '/SEBook/interviews/mars-friends/';
  const {scenario, clips, words} = await (await page.request.get(url+'scenario.json')).json();
  const noor = scenario.stakeholders.find(person => person.id === 'noor');
  const story = noor.turns.find(turn => turn.id === 'noor-story');
  const clip = clips['noor/noor-story'];
  await enterInterview(page,url);
  await page.getByRole('button',{name:/^Noor\b/}).click();
  const stage = page.getByRole('region',{name:'Stakeholder reply'});
  await hearReply(page,stage,story.label,clip);
  const portrait = stage.locator('[data-stage-portrait]');
  const audio = stage.locator('audio');
  await expect(stage).toHaveAttribute('data-speaking','stakeholder');
  await stage.getByRole('button',{name:'Pause dialogue',exact:true}).click();
  await expect(stage.getByRole('button',{name:'Resume dialogue'})).toBeVisible();
  for (const [word,feeling] of [['one hour','wistful'], ['home.', 'tender'], ['one hour','wistful']]) {
    const [,start,end] = words[clip].find(([offset]) => offset === story.reply.indexOf(word));
    await audio.evaluate((el, time) => { el.currentTime = time; }, (start+end)/2);
    await expect(portrait).toHaveAttribute('data-expression',feeling);
    await expect(audio).toHaveJSProperty('paused',true);
  }
});

test('Noor listens without smiling after describing breakfast alone', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  const url = '/SEBook/interviews/mars-friends/';
  const {clips} = await (await page.request.get(url+'scenario.json')).json();
  await enterInterview(page,url);
  await page.getByRole('button',{name:/^Noor\b/}).click();
  const stage = page.getByRole('region',{name:'Stakeholder reply'});
  await hearReply(page,stage,/your last breakfast with Ari second-hand/,clips['noor/noor-breakfast']);
  await stage.locator('audio').evaluate(el=>{ el.currentTime = el.duration-.12; });
  await expect(stage.getByRole('button',{name:'Play dialogue',exact:true})).toBeVisible();
  await expect(stage.locator('[data-stage-portrait]')).toHaveAttribute('data-expression','listening');
  const head = portraitArtwork(stage).getByTestId('song-hero-head');
  await expect(head.locator('.song-hero-singing-mouth')).toBeHidden();
  // Sample the visible lip line from corner to corner. Positive y is down.
  const smile = await head.locator('.song-hero-expression-seam').evaluate(path=>{
    const at = fraction => path.getPointAtLength(path.getTotalLength()*fraction).y;
    return at(.25) - (at(0)+at(.5))/2;
  });
  expect(smile).toBeLessThanOrEqual(0);
});

test('the feeling a reply ends on lingers after the last word, then Ari settles back to listening', async ({ page }) => {
  await page.emulateMedia({reducedMotion:'no-preference'});
  await enterInterview(page, '/SEBook/interviews/mars-friends/');
  const {clips} = await (await page.request.get('/SEBook/interviews/mars-friends/scenario.json')).json();
  const stage = page.getByRole('region', {name:'Stakeholder reply'});
  const audio = stage.locator('audio');
  await hearReply(page, stage, /how did these breakfasts get started/, clips['ari/ari-ritual']);
  // Note the face at the last word, and how long it stays before the listening face replaces it.
  const afterLastWord = audio.evaluate(clip => new Promise(resolve => {
    const portrait = clip.closest('[data-interview-stage]').querySelector('[data-stage-portrait]');
    clip.addEventListener('ended', () => {
      const ended = performance.now();
      const face = portrait.dataset.expression;
      new MutationObserver((changes, observer) => {
        if (portrait.dataset.expression !== 'listening') return;
        observer.disconnect();
        resolve({face, lingered:performance.now() - ended});
      }).observe(portrait, {attributes:true, attributeFilter:['data-expression']});
    }, {once:true});
    clip.currentTime = clip.duration - .4;
  }));
  const {face, lingered} = await afterLastWord;
  expect(face).toBe('tender');
  expect(lingered).toBeGreaterThan(800);
});

test('without sound, Ari’s face follows the caption being read, laugh included', async ({ page }) => {
  await enterInterview(page, '/SEBook/interviews/mars-friends/');
  await page.getByLabel('Read dialogue aloud').uncheck();
  const stage = page.getByRole('region', {name:'Stakeholder reply'});
  const portrait = stage.locator('[data-stage-portrait]');
  const caption = stage.locator('[data-stage-subtitle-text]');
  const next = stage.getByRole('button', {name:'Next caption'});
  await page.getByRole('group', {name:'Your next turn'}).getByRole('button', {name:/how did these breakfasts get started/}).click();
  await expect(stage.locator('[data-stage-subtitle-speaker]')).toHaveText('You:');
  const read = [];
  for (;;) {
    read.push([await caption.innerText(), await portrait.getAttribute('data-expression')]);
    if (await next.getAttribute('aria-disabled') === 'true') break;
    await next.click();
  }
  const faceAt = words => read.find(([text]) => text.includes(words))?.[1];
  expect(faceAt('Before we design anything'), 'the question is met with the feeling the reply opens on').toBe('warm');
  expect(faceAt('By the time she left')).toBe('wistful');
  expect(faceAt('It was probably me')).toBe('laughing');
  expect(faceAt('Hers and mine.')).toBe('tender');
  const faces = read.map(([, face]) => face).filter((face, index, all) => face !== all[index - 1]);
  expect(faces).toEqual(['warm', 'wistful', 'laughing', 'amused', 'earnest', 'tender']);
});

test('background music starts with the briefing, follows locations and pauses in a hidden tab', async ({ page }) => {
  await muteTestSpeakers(page);
  await page.goto('/SEBook/interviews/mars-friends/');
  const musicSwitch = page.getByRole('button', { name: 'Music', exact: true });
  const music = page.getByRole('navigation', { name: 'Interview tools' }).locator('audio');
  await expect(musicSwitch).toHaveAttribute('aria-pressed', 'true');
  await expect(music).toHaveJSProperty('controls', false);
  await expect(music).toBeHidden();
  await expect(music).toHaveJSProperty('paused', true);
  await expect(music).toHaveJSProperty('currentSrc', '');
  await page.getByRole('button', { name: 'Start briefing' }).click();
  const expectPlaying = async track => {
    await expect(music).toHaveAttribute('src', new RegExp('/' + track + '\\.mp3$'));
    await expect(music).toHaveJSProperty('paused', false);
    await expect.poll(() => music.evaluate(audio => audio.currentTime)).toBeGreaterThan(.05);
  };
  await expectPlaying('intro');
  await page.getByRole('button', { name: 'Skip to interviews' }).click();
  await expectPlaying('ari');
  await page.getByRole('group', { name: 'Choose a stakeholder' }).getByRole('button', { name: /^Noor\b/ }).click();
  await expectPlaying('noor');
  await page.getByRole('group', { name: 'Choose a stakeholder' }).getByRole('button', { name: /^Val\b/ }).click();
  await expectPlaying('val');
  await page.getByRole('button', { name: 'Briefing', exact: true }).click();
  await page.getByRole('button', { name: 'Watch opening again' }).click();
  await expectPlaying('intro');
  await page.getByRole('button', { name: 'Skip to interviews' }).click();
  await expectPlaying('val');

  const stage = page.getByRole('region', { name: 'Stakeholder reply' });
  await stage.getByLabel('Playback speed').selectOption('1.5');
  await expect(stage.locator('audio')).toHaveJSProperty('playbackRate', 1.5);
  await expect(music).toHaveJSProperty('playbackRate', 1);
  // The soundtrack stays under the voices, which play at full volume.
  expect(await music.evaluate(audio => audio.volume)).toBeLessThan(1);
  async function setTabHidden(hidden) {
    await page.evaluate(value => {
      Object.defineProperty(document, 'hidden', { configurable: true, value });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
  }
  await setTabHidden(true);
  await expect(music).toHaveJSProperty('paused', true);
  await setTabHidden(false);
  await expectPlaying('val');
  await musicSwitch.click();
  await expect(musicSwitch).toHaveAttribute('aria-pressed', 'false');
  await expect(music).toHaveJSProperty('paused', true);
  await setTabHidden(true);
  await setTabHidden(false);
  await page.getByRole('group', { name: 'Choose a stakeholder' }).getByRole('button', { name: /^Ari\b/ }).click();
  await expect(music).toHaveJSProperty('paused', true);
  await musicSwitch.press('Space');
  await expectPlaying('ari');
});

test('Music offers a retry after a track fails to load', async ({ page }) => {
  const introTrack = '**/music/mars-friends/intro.mp3';
  // Exercise a temporary network failure, followed by the real file on retry.
  await page.route(introTrack, route => route.abort('internetdisconnected'));
  await muteTestSpeakers(page);
  await page.goto('/SEBook/interviews/mars-friends/');
  await page.getByRole('button', { name: 'Start briefing' }).click();
  const status = page.getByRole('status').filter({ hasText: 'Background music could not play' });
  const toggle = page.getByRole('button', { name: 'Music', exact: true });
  await expect(status).toBeVisible();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');

  await page.unroute(introTrack);
  await toggle.click();
  const music = page.getByRole('navigation', { name: 'Interview tools' }).locator('audio');
  await expect.poll(() => music.evaluate(audio => audio.currentTime)).toBeGreaterThan(.05);
  await expect(status).toHaveCount(0);
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
});
