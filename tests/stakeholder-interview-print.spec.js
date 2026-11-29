const { execFileSync } = require('node:child_process');
const {enterInterview} = require('./helpers/stakeholder-interview');
const { test, expect } = require('@playwright/test');

test('printing an open interview notebook preserves every page and returns to the draft', async ({ page }) => {
  await enterInterview(page, '/SEBook/interviews/concert-cues/');
  await page.getByLabel('Read dialogue aloud').uncheck();
  await page.getByRole('button', { name: 'Take me back to the last time that happened.' }).click();
  await page.getByRole('button', { name: 'Pin quote to notebook' }).click();
  const open = page.getByRole('button', { name: 'Notebook', exact: true });
  await open.click();
  const editor = page.getByLabel('My requirements and open questions');
  const findings = Array.from({ length: 140 }, (_, index) => `Finding ${index + 1}. Confirm with the stage manager.`);
  await editor.fill(findings.join('\n'));
  await editor.evaluate(field => {
    const range = document.createRange();
    range.setStart(field.firstChild, 5);
    range.setEnd(field.firstChild, 12);
    window.getSelection().removeAllRanges();
    window.getSelection().addRange(range);
  });
  const selected = await page.evaluate(() => window.getSelection().toString());
  expect(selected).toBe('ng 1. C');
  const pdf = await page.pdf({ format: 'A4', printBackground: true });
  const printed = execFileSync('pdftotext', ['-layout', '-', '-'], { input: pdf, encoding: 'utf8' });
  expect(printed).toContain('Concert cues under pressure');
  expect(printed).toContain('Jules');
  expect(printed).toContain('The desk went green.');
  expect(printed.match(/Finding \d+\. Confirm with the stage manager\./g)).toEqual(findings);
  await expect(editor).toBeVisible();
  await expect(editor).toBeFocused();
  expect(await page.evaluate(() => window.getSelection().toString())).toBe(selected);
  await page.keyboard.press('Escape');
  await expect(open).toBeFocused();
});
