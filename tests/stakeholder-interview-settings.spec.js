const {test, expect} = require('@playwright/test');
const {enterInterview} = require('./helpers/stakeholder-interview');

test('interview control help works on hover and keyboard focus without covering question choices', async ({page}) => {
  await enterInterview(page, '/SEBook/interviews/mars-friends/');
  const pinQuote = page.getByRole('button', {name:'Pin quote to notebook'});
  const visibleHelp = text => page.getByText(text, {exact:true}).filter({visible:true});
  const pinHelp = visibleHelp('Add this reply to your notebook or remove it if it is already pinned.');
  await pinQuote.hover();
  await expect(pinHelp).toBeVisible();
  await pinHelp.hover();
  await expect(pinHelp).toBeVisible();

  const choice = page.getByRole('group', {name:'Your next turn'}).getByRole('button').first();
  await choice.hover();
  await expect(pinHelp).toBeHidden();
  await expect(choice).toHaveAccessibleDescription('');

  await page.getByRole('button', {name:'Notebook', exact:true}).click();
  const close = page.getByRole('button', {name:'Close notebook'});
  const bold = page.getByRole('button', {name:'Bold', exact:true});
  const boldDescription = 'Make selected text bold or toggle bold for new text.';
  await close.press('Tab');
  await expect(bold).toBeFocused();
  await expect(bold).toHaveAccessibleDescription(boldDescription);
  const boldHelp = visibleHelp(boldDescription);
  await expect(boldHelp).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(boldHelp).toBeHidden();
  await expect(bold).toBeFocused();
  await expect(page.getByRole('heading', {name:'Interview notebook'})).toBeVisible();
});

test('the interview toolbar switches themes and restores the selected theme after reload', async ({page}) => {
  await page.goto('/SEBook/interviews/mars-friends/');
  const tools = page.getByRole('navigation', {name:'Interview tools'});
  const darkMode = tools.getByRole('button', {name:'Dark mode', exact:true});
  const lightMode = tools.getByRole('button', {name:'Light mode', exact:true});
  const document = page.locator('html');
  await expect(darkMode.locator('.fa-sun')).toBeVisible();
  await expect(darkMode.locator('.fa-moon')).toBeHidden();
  await darkMode.press('Enter');
  await expect(document).toHaveClass(/\bdark-mode\b/);
  await expect(lightMode.locator('.fa-moon')).toBeVisible();
  await expect(lightMode.locator('.fa-sun')).toBeHidden();
  await page.reload();
  await expect(lightMode.locator('.fa-moon')).toBeVisible();
  await lightMode.click();
  await expect(document).not.toHaveClass(/\bdark-mode\b/);
  await expect(darkMode.locator('.fa-sun')).toBeVisible();
});

test('Mars interviews move between Earth, the surface and the orbital station and resume in the right place', async ({page}) => {
  await enterInterview(page, '/SEBook/interviews/mars-friends/');
  const stage = page.getByRole('region', {name:'Stakeholder reply'});
  await stage.getByLabel('Read dialogue aloud').uncheck();
  const locations = [
    ['Ari','Kitchen in Seattle, Earth','earth-kitchen.svg'],
    ['Noor','Surface habitat on Mars','mars-friends.svg'],
    ['Val','Space station in Mars orbit','mars-orbital-station.svg'],
  ];
  for (const [name, location, file] of locations) {
    await page.getByRole('group',{name:'Choose a stakeholder'}).getByRole('button',{name:new RegExp(name)}).click();
    await expect(stage.getByText(location, {exact:true})).toBeVisible();
    const background = stage.locator('img.interview-stage__set');
    await expect.poll(() => background.evaluate(img => img.naturalWidth > 0 && new URL(img.currentSrc).pathname.split('/').pop())).toBe(file);
    await expect(stage.locator('audio')).toHaveJSProperty('paused',true);
  }
  await page.reload();
  await expect(stage.getByText('Space station in Mars orbit', {exact:true})).toBeVisible();
});
