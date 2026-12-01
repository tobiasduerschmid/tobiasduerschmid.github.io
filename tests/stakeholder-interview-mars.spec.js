const { test, expect } = require('@playwright/test');
const { enterInterview, muteTestSpeakers } = require('./helpers/stakeholder-interview');

test('two accounts of “tomorrow” unlock a follow-up and accompany the learner into the Mars design exercise', async ({ page }) => {
  await enterInterview(page, '/SEBook/interviews/mars-friends/');
  await page.getByLabel('Read dialogue aloud').uncheck();
  const choices = page.getByRole('group', { name: 'Your next turn' });
  const transcript = page.getByRole('group', { name: 'Reply transcript' });
  const pin = page.getByRole('button', { name: 'Pin quote to notebook' });
  const invitation = choices.getByRole('button', { name: /What does that change for you/ });
  await expect(choices.getByRole('button')).toHaveCount(3);
  await choices.getByRole('button', { name: 'Walk me through last Saturday morning, step by step.' }).click();
  await expect(choices.getByRole('button').first()).toHaveAccessibleName('When you wrote “tomorrow”, which morning were you picturing?');
  await expect(choices.getByRole('button').nth(1)).toHaveAccessibleName("You'd written a whole apology by lunch. What did you think had happened?");
  await choices.getByRole('button', { name: 'When you wrote “tomorrow”, which morning were you picturing?' }).click();
  await expect(transcript).toContainText('Nothing about Seattle. Nothing about eight.');
  await pin.click();
  await expect(invitation).toHaveCount(0);

  await page.getByRole('button', { name: /^Noor\b/ }).click();
  await choices.getByRole('button', { name: 'Walk me through the last time you two tried breakfast.' }).click();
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
  await page.getByRole('button', { name: /^Noor\b/ }).click();
  await expectPlaying('noor');
  await page.getByRole('button', { name: /^Val\b/ }).click();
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
  await page.getByRole('button', { name: /^Ari\b/ }).click();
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
