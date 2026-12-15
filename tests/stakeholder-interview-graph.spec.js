const { test, expect } = require('@playwright/test');
const {enterInterview} = require('./helpers/stakeholder-interview');

const interview = '/SEBook/interviews/concert-cues/';
const repeatLine = 'Could you say that again?';

async function openConcert(page) {
  const response = await page.request.get(interview + 'scenario.json');
  const { scenario, clips } = await response.json();
  const byId = new Map(scenario.stakeholders.flatMap(person => person.turns.map(turn => [turn.id, turn])));
  await enterInterview(page, interview);
  await page.getByLabel('Read dialogue aloud').uncheck();
  const search = page.getByRole('searchbox');
  const choices = page.getByRole('group', {name: 'Your next turn'});
  const transcript = page.getByLabel('Reply transcript');
  const repeat = page.getByRole('button', {name: repeatLine, exact: true});
  async function find(id) {
    const turn = byId.get(id);
    await search.fill(turn.label);
    return choices.getByRole('button', {name: turn.label, exact: true});
  }
  async function ask(id) {
    await (await find(id)).click();
    await expect(transcript).toContainText(byId.get(id).reply);
  }
  async function visit(id) {
    const person = scenario.stakeholders.find(member => member.id === id);
    await page.getByRole('button', {name: person.name + ' ' + person.role}).click();
  }
  return {scenario, clips, byId, search, choices, transcript, repeat, find, ask, visit};
}

test('students hear what the desk sends before asking about its two kinds of entries or sampling the three public cues', async ({page}) => {
  const {ask, find, visit} = await openConcert(page);
  await expect(await find('desk-entry')).toHaveCount(0);
  await ask('desk-job');
  const localFollowUp = await find('desk-entry');
  await expect(localFollowUp).toBeVisible();
  await expect(localFollowUp).not.toHaveAccessibleDescription('Open lead available.');

  await ask('desk-artifact');
  await visit('archivist');
  await expect(await find('archive-sample')).toHaveCount(0);
  await visit('operator');
  await ask('desk-burst');
  await visit('archivist');
  await expect(await find('archive-sample')).toBeVisible();
});

test('a tentative readback opens after its incident and closes when the archivist supplies contrary evidence', async ({ page }) => {
  const {ask, find, visit} = await openConcert(page);
  await expect(await find('desk-wrong-readback')).toHaveCount(0);
  await ask('desk-incident');
  await expect(await find('desk-wrong-readback')).toBeVisible();
  await visit('archivist');
  await ask('archive-job');
  await ask('archive-proof');
  await visit('operator');
  await expect(await find('desk-wrong-readback')).toHaveCount(0);
  await expect(await find('desk-signal')).toBeVisible();
});

test('a stakeholder tile stays highlighted until all their open leads are answered', async ({page}) => {
  const {ask, byId, choices, find, visit} = await openConcert(page);
  const roster = page.getByRole('group', {name: 'Choose a stakeholder'});
  const mira = roster.getByRole('button', {name: /^Mira\b/});
  const ren = roster.getByRole('button', {name: /^Ren\b/});
  const openLead = /Open lead available\./;
  const defaultShadow = await ren.evaluate(button => getComputedStyle(button, '::before').boxShadow);
  await expect(ren).not.toHaveAccessibleDescription(openLead);
  await ask('desk-artifact');
  await ask('desk-burst');
  await expect(ren).toHaveAccessibleDescription(openLead);
  expect(await ren.evaluate(button => getComputedStyle(button, '::before').boxShadow)).not.toBe(defaultShadow);
  await expect(mira).not.toHaveAccessibleDescription(openLead);

  await ask('desk-incident');
  await ask('desk-signal');
  await expect(mira).toHaveAccessibleDescription(openLead);
  await visit('stage-manager');
  await ask('stage-cross-check');
  await expect(mira).not.toHaveAccessibleDescription(openLead);

  await page.reload();
  await page.getByLabel('Read dialogue aloud').uncheck();
  await expect(ren).toHaveAccessibleDescription(openLead);
  await visit('archivist');
  const nextLead = await find('archive-sample');
  await expect(nextLead).toHaveAccessibleDescription(openLead);
  const diamond = button => button.evaluate(node => getComputedStyle(node, '::before').backgroundColor);
  expect(await diamond(nextLead)).toBe('rgb(255, 209, 0)');
  await ask('archive-sample');
  const answered = choices.getByRole('button', {name:byId.get('archive-sample').label + ' Asked', exact:true});
  await expect(answered).toBeVisible();
  await expect(answered).not.toHaveAccessibleDescription(openLead);
  expect(await diamond(answered)).toBe('rgba(0, 0, 0, 0)');
  await expect(ren).toHaveAccessibleDescription(openLead);
  await ask('archive-timeline');
  await expect(ren).not.toHaveAccessibleDescription(openLead);
  expect(await ren.evaluate(button => getComputedStyle(button, '::before').boxShadow)).toBe(defaultShadow);
});

test('search puts an unasked matching prompt ahead of a stronger already-asked match', async ({ page }) => {
  const {ask, search, choices, byId, find} = await openConcert(page);
  await ask('desk-incident');
  await search.fill('green light');
  const ranked = choices.getByRole('button');
  await expect(ranked.filter({hasText:byId.get('desk-incident').label})).toBeVisible();
  const labels = await ranked.allTextContents();
  const asked = labels.findIndex(label => label.includes(byId.get('desk-incident').label));
  const clarification = labels.findIndex(label => label.includes(byId.get('desk-signal').label));
  expect(clarification).toBeGreaterThanOrEqual(0);
  expect(clarification).toBeLessThan(asked);
  await ask('desk-signal');
  await expect(await find('desk-wrong-readback')).toHaveCount(0);
});

test('repeat works on first meeting, after returning, and with empty search results without recording another exchange', async ({ page }) => {
  const {scenario, clips, byId, ask, visit, search, transcript, repeat} = await openConcert(page);
  const jules = scenario.stakeholders.find(person => person.id === 'operator');
  await expect(repeat).toBeVisible();
  await repeat.click();
  await expect(transcript).toContainText(jules.intro);
  await ask('desk-incident');
  await page.getByRole('button', {name:'Pin quote to notebook'}).click();
  await visit('archivist');
  await ask('archive-job');
  await visit('operator');
  await expect(transcript).toContainText(byId.get('desk-incident').reply);
  await search.fill('watermelons');
  await expect(page.getByText('No matching lines.', {exact:false})).toBeVisible();
  await repeat.click();
  await expect(transcript).toContainText(byId.get('desk-incident').reply);
  await page.getByLabel('Read dialogue aloud').check();
  await page.getByLabel('Your voice').selectOption('drama3-male-a');
  await repeat.click();
  const audio = page.getByRole('region', {name:'Stakeholder reply'}).locator('audio');
  const repeatClip = clips['student/drama3-male-a/repeat'];
  expect(repeatClip).toBeTruthy();
  await expect.poll(() => audio.evaluate(el => !el.paused && el.currentTime > 0 && el.currentSrc.split('/').pop())).toBe(repeatClip);
  await audio.evaluate(el => { el.currentTime = el.duration - .12; });
  await expect.poll(() => audio.evaluate(el => !el.paused && el.currentTime > 0 && el.currentSrc.split('/').pop())).toBe(clips['operator/desk-incident']);
  await page.getByRole('button', {name:'Notebook',exact:true}).click();
  await page.getByText('Conversation history',{exact:true}).click();
  const notebook = page.getByRole('region', {name:'Interview notebook'});
  const pinned = notebook.getByRole('listitem').filter({has: page.getByRole('button', {name: /^Unpin /})});
  await expect(pinned).toHaveCount(1);
  await expect(pinned).toContainText(byId.get('desk-incident').evidence);
  const entries = notebook.locator('details').filter({has: page.getByText('Conversation history', {exact:true})}).getByRole('listitem');
  await expect(entries).toHaveCount(2);
  await expect(entries.nth(0)).toContainText(byId.get('desk-incident').label);
  await expect(entries.nth(1)).toContainText(byId.get('archive-job').label);
});

test('reset clears asked questions and dependent leads across reloads while keeping written notes', async ({page}) => {
  const {ask, find} = await openConcert(page);
  await ask('desk-job');
  await expect(await find('desk-entry')).toBeVisible();
  const notes = page.getByLabel('Quick notes', {exact:true});
  await notes.fill('Ask about rehearsals.');
  const fullscreen = page.getByRole('button', {name:'Exit full screen'});
  await expect(fullscreen).toHaveAttribute('aria-pressed','true');
  const reset = page.getByRole('button', {name:'Reset Interview', exact:true});
  const modal = page.getByRole('dialog', {name:'Reset this interview?'});
  await reset.click();
  await expect(modal.getByRole('button', {name:'Cancel'})).toBeFocused();
  await modal.getByRole('button', {name:'Cancel'}).click();
  await expect(reset).toBeFocused();
  await expect(await find('desk-entry')).toBeVisible();
  await reset.click();
  await modal.getByRole('button', {name:'Reset Interview'}).click();
  await expect(modal).toBeHidden();
  await expect(fullscreen).toHaveAttribute('aria-pressed','true');
  for (const reload of [false, true]) {
    if (reload) await page.reload();
    await expect(await find('desk-entry')).toHaveCount(0);
    await expect(await find('desk-job')).toBeVisible();
    await expect(notes).toHaveText('Ask about rehearsals.');
  }
});

// Every interview the site builds suggests its next question in the same way.
const interviewIds = require('fs').readdirSync('_data/stakeholder_interviews')
  .filter(file => file.endsWith('.yml')).map(file => file.slice(0, -'.yml'.length));
for (const id of interviewIds) {
  test(`${id}: the first question listed glows as the suggested next one`, async ({page}) => {
    await enterInterview(page, '/SEBook/interviews/' + id + '/');
    const buttons = page.getByRole('group', {name: 'Your next turn'}).getByRole('button');
    await expect(buttons.first()).toHaveAccessibleDescription(/Suggested next question\./);
    await expect(buttons.nth(1)).not.toHaveAccessibleDescription(/Suggested next question\./);
    // Only the suggested question carries the glow around its edge.
    const shadow = button => button.evaluate(node => getComputedStyle(node).boxShadow);
    expect(await shadow(buttons.first())).not.toBe(await shadow(buttons.nth(1)));
  });
}

test('the question the conversation lists first is announced as the suggested next one, and a search suggests nothing', async ({page}) => {
  const {choices, search, transcript, byId} = await openConcert(page);
  const suggested = /Suggested next question\./;
  const buttons = choices.getByRole('button');
  await expect(buttons.first()).toHaveAccessibleDescription(suggested);
  await expect(buttons.nth(1)).not.toHaveAccessibleDescription(suggested);
  // Asking it moves the suggestion to the question the reply opens up next.
  const first = await buttons.first().textContent();
  await buttons.first().click();
  await expect(transcript).not.toBeEmpty();
  await expect(buttons.first()).not.toHaveText(first);
  await expect(buttons.first()).toHaveAccessibleDescription(suggested);
  await expect(choices.getByRole('button', {name: first})).not.toHaveAccessibleDescription(suggested);
  // A search orders the list by how well each line matches, which is no suggestion.
  await search.fill([...byId.values()][0].label);
  await expect(buttons.first()).not.toHaveAccessibleDescription(suggested);
});
