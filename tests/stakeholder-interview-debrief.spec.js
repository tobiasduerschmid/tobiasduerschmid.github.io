const { execFileSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const { test, expect } = require('@playwright/test');
const { enterInterview } = require('./helpers/stakeholder-interview');

const interview = '/SEBook/interviews/mars-friends/';
const firstQuestion = /^One of the three explained how messages reach Mars/;

// Ask the first question on offer, so the test does not depend on a stakeholder's wording.
async function askFirstQuestion(page, person) {
  if (person) await page.getByRole('button', { name: new RegExp('^' + person + '\\b') }).click();
  await page.getByRole('group', { name: 'Your next turn' }).getByRole('button').first().click();
}
async function openDebrief(page) {
  await page.getByRole('button', { name: 'Notebook', exact: true }).click();
  await page.getByRole('button', { name: 'Finish and debrief' }).click();
  return page.getByRole('region', { name: 'Debrief' });
}

test('the debrief waits for every stakeholder, then sets the questions beside the learner’s own pins and notes', async ({ page }) => {
  await enterInterview(page, interview);
  await page.getByLabel('Read dialogue aloud').uncheck();
  await askFirstQuestion(page);
  await page.getByRole('button', { name: 'Pin quote to notebook' }).click();
  const pinned = await page.getByRole('group', { name: 'Reply transcript' }).innerText();
  await page.getByLabel('Quick notes').fill('Ari needs to know whether to keep waiting.\nOpen: who sets the wake time?');

  let debrief = await openDebrief(page);
  await expect(debrief).toContainText('Still to interview: Noor, Val.');
  await expect(debrief.getByRole('textbox')).toHaveCount(0);
  await expect(debrief.getByRole('link', { name: 'Design the next breakfast' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Debrief' })).toBeFocused();
  await expect(page.getByRole('region', { name: 'Interview notebook' }), 'one overlay at a time').toBeHidden();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Notebook', exact: true })).toBeFocused();

  await askFirstQuestion(page, 'Noor');
  await askFirstQuestion(page, 'Val');
  debrief = await openDebrief(page);
  await expect(debrief).not.toContainText('Still to interview');
  await expect(debrief.getByRole('textbox')).toHaveCount(7);
  const evidence = debrief.getByRole('region', { name: 'Your evidence' });
  const quote = await evidence.getByRole('listitem').locator('p').last().innerText();
  expect(pinned, 'the pinned quote is the stakeholder’s own words').toContain(quote.slice(1, -1));
  await expect(evidence.getByRole('listitem')).toContainText('Ari');
  await expect(evidence).toContainText('Ari needs to know whether to keep waiting.\nOpen: who sets the wake time?');
  await expect(evidence.getByRole('textbox'), 'the evidence is for reading while answering').toHaveCount(0);

  const answer = debrief.getByRole('textbox', { name: firstQuestion });
  await expect(answer).toHaveAccessibleDescription(/Who was in a position to know\?/);
  await answer.fill('They took “Sent” to mean delivered.\nThe relay steward corrected it.');
  await page.reload();
  debrief = await openDebrief(page);
  await expect(debrief.getByRole('textbox', { name: firstQuestion })).toHaveValue('They took “Sent” to mean delivered.\nThe relay steward corrected it.');

  const download = page.waitForEvent('download');
  await debrief.getByRole('button', { name: 'Download notebook' }).click();
  const saved = readFileSync(await (await download).path(), 'utf8');
  expect(saved).toMatch(/Debrief\n\nOne of the three explained[^\n]+\nThey took “Sent” to mean delivered\.\nThe relay steward corrected it\./);
});

test('resetting the interview closes the debrief questions again and keeps what was written', async ({ page }) => {
  await enterInterview(page, interview);
  await page.getByLabel('Read dialogue aloud').uncheck();
  await askFirstQuestion(page);
  await askFirstQuestion(page, 'Noor');
  await askFirstQuestion(page, 'Val');
  let debrief = await openDebrief(page);
  await debrief.getByRole('textbox', { name: firstQuestion }).fill('Checked with the steward.');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Reset Interview' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Reset Interview' }).click();
  debrief = await openDebrief(page);
  await expect(debrief).toContainText('Still to interview: Ari, Noor, Val.');
  await page.keyboard.press('Escape');
  for (const person of [undefined, 'Noor', 'Val']) await askFirstQuestion(page, person);
  debrief = await openDebrief(page);
  await expect(debrief.getByRole('textbox', { name: firstQuestion })).toHaveValue('Checked with the steward.');
});

test('a printed notebook carries every debrief answer in full, under a saved dark theme', async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: 'dark-mode', value: 'true', url: baseURL }]);
  await enterInterview(page, interview);
  await page.getByLabel('Read dialogue aloud').uncheck();
  for (const person of [undefined, 'Noor', 'Val']) await askFirstQuestion(page, person);
  const debrief = await openDebrief(page);
  const lines = Array.from({ length: 60 }, (_, index) => `Reason ${index + 1}: the steward saw the log.`);
  const answer = debrief.getByRole('textbox', { name: firstQuestion });
  await answer.fill(lines.join('\n'));
  const printed = execFileSync('pdftotext', ['-layout', '-', '-'], { input: await page.pdf({ format: 'A4', printBackground: true }), encoding: 'utf8' });
  expect(printed).toContain('Debrief');
  expect(printed).toContain('One of the three explained how messages reach Mars');
  expect(printed.match(/Reason \d+: the steward saw the log\./g)).toEqual(lines);
  expect(printed, 'the notebook prints the pins once').not.toContain('Your pinned quotes');
  await expect(answer, 'the open debrief returns after printing').toBeVisible();

  await page.emulateMedia({ media: 'print' });
  const paper = await page.evaluate(() => {
    const panel = document.querySelector('#interview-debrief');
    return { dark: document.documentElement.classList.contains('dark-mode'), background: getComputedStyle(panel).backgroundColor,
      text: getComputedStyle(panel.querySelector('label')).color };
  });
  expect(paper).toEqual({ dark: false, background: 'rgb(255, 255, 255)', text: expect.stringMatching(/^rgb\((\d+), \1, \1\)$|^rgb\(0, 0, 0\)$/) });
});

for (const [name, width, height] of [['phone', 320, 640], ['laptop', 1280, 800]]) {
  test(`on a ${name} the debrief keeps pins and questions readable without sideways scrolling`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await enterInterview(page, interview);
    await page.getByLabel('Read dialogue aloud').uncheck();
    for (const person of [undefined, 'Noor', 'Val']) {
      await askFirstQuestion(page, person);
      await page.getByRole('button', { name: 'Pin quote to notebook' }).click();
    }
    const debrief = await openDebrief(page);
    const last = debrief.getByRole('textbox').last();
    await last.focus();
    await expect(last).toBeInViewport({ ratio: 1 });
    const evidence = debrief.getByRole('region', { name: 'Your evidence' });
    await expect(evidence, 'the evidence stays in view beside the last question').toBeInViewport();
    const layout = await page.evaluate(() => {
      const panel = document.querySelector('#interview-debrief');
      const pane = panel.querySelector('.interview-debrief-evidence').getBoundingClientRect();
      const field = document.activeElement.getBoundingClientRect();
      return { sideways: panel.scrollWidth > panel.clientWidth + 1,
        covered: field.top < pane.bottom && field.bottom > pane.top && field.left < pane.right && field.right > pane.left };
    });
    expect(layout).toEqual({ sideways: false, covered: false });
  });
}
