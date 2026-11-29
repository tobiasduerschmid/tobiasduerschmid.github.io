const { test, expect } = require('@playwright/test');
const { enterInterview } = require('./helpers/stakeholder-interview');

test('two accounts of “tomorrow” unlock a follow-up and accompany the learner into the Mars design exercise', async ({ page }) => {
  await enterInterview(page, '/SEBook/interviews/mars-friends/');
  await page.getByLabel('Read dialogue aloud').uncheck();
  const choices = page.getByRole('group', { name: 'Your next turn' });
  const transcript = page.getByRole('group', { name: 'Reply transcript' });
  const pin = page.getByRole('button', { name: 'Pin quote to notebook' });
  const invitation = choices.getByRole('button', { name: /What does that change for you/ });
  await expect(choices.getByRole('button')).toHaveCount(3);
  await choices.getByRole('button', { name: 'Walk me through last Saturday morning, step by step.' }).click();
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
  await expect(transcript).toContainText('Two breakfasts, one date');

  const draft = 'Ari wants to agree which two breakfasts they mean before either friend sends an ending.';
  await page.getByLabel('Quick notes').fill(draft);
  const notebook = page.getByRole('button', { name: 'Notebook', exact: true });
  await notebook.click();
  const notes = page.getByRole('region', { name: 'Interview notebook' });
  await expect(notes.getByRole('listitem').filter({ hasText: 'Nothing about Seattle' })).toContainText('Ari');
  await expect(notes.getByRole('listitem').filter({ hasText: 'My first breakfast after I\'d slept' })).toContainText('Noor');
  await notes.getByRole('link', { name: 'Design the next breakfast' }).click();
  await expect(page.getByRole('heading', { name: 'Give two designs the same bad morning' })).toBeVisible();
  await page.getByRole('link', { name: 'Reopen the interviews and notebook' }).click();
  await expect(transcript).toContainText('Two breakfasts, one date');
  await notebook.click();
  await expect(page.getByLabel('My requirements and open questions')).toHaveValue(draft);
  await expect(notes.getByRole('button', { name: /^Unpin/ })).toHaveCount(2);
});
