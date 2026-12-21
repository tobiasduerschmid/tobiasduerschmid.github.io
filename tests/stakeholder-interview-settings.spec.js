const {test, expect} = require('@playwright/test');
const {PNG} = require('playwright-core/lib/utilsBundle');
const {enterInterview} = require('./helpers/stakeholder-interview');

test('holding Enter asks only the focused question until the key is released', async ({page}) => {
  await enterInterview(page, '/SEBook/interviews/mars-friends/');
  await page.getByLabel('Read dialogue aloud').uncheck();
  const first = page.getByRole('group', {name:'Your next turn'}).getByRole('button').first();
  const question = await first.innerText();
  await first.focus();
  try {
    await page.keyboard.down('Enter');
    await page.keyboard.down('Enter');
    await page.keyboard.down('Enter');
  } finally {
    await page.keyboard.up('Enter');
  }
  await expect(page.getByLabel('Reply transcript')).toContainText(question);
  await expect(first).toBeFocused();
  const followUp = await first.innerText();
  await page.keyboard.press('Enter');
  await page.getByRole('button', {name:'Notebook', exact:true}).click();
  await page.getByText('Conversation history', {exact:true}).click();
  await expect(page.getByRole('button', {name:'Revisit reply'})).toHaveCount(2);
  await expect(page.getByLabel('Reply transcript')).toContainText(followUp);
});

test('phone controls still show their symbols with the icon CDN blocked', async ({page}) => {
  await page.setViewportSize({width:320, height:640});
  await page.addInitScript(() => Object.defineProperty(document, 'fullscreenEnabled', {value:false}));
  await page.route('**/fontawesome-free*/**', route => route.abort());
  await enterInterview(page, '/SEBook/interviews/mars-friends/');

  // An accessible name and a full-size button can still leave sighted readers with a blank target.
  async function expectSymbol(name) {
    const button = page.getByRole('button', {name, exact:true});
    const {width, height, data} = PNG.sync.read(await button.screenshot());
    const tones = [];
    // Ignore borders and focus rings.
    for (let y = Math.ceil(height / 5); y < height * .8; y++) {
      for (let x = Math.ceil(width / 5); x < width * .8; x++) {
        const i = (y * width + x) * 4;
        tones.push((data[i] + data[i + 1] + data[i + 2]) / 3);
      }
    }
    expect(Math.max(...tones) - Math.min(...tones), name).toBeGreaterThan(50);
  }
  await expectSymbol('Briefing');
  await expectSymbol('Dark mode');
  await page.getByRole('button', {name:'Dark mode', exact:true}).click();
  await expectSymbol('Light mode');
  await expectSymbol('Closed captions');
  await expectSymbol('Forward 15 seconds');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.emulateMedia({forcedColors:'active'});
  await expectSymbol('Briefing');
});

test('without browser popovers, briefing, control help, notes and debrief remain usable', async ({page}) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    delete HTMLElement.prototype.showPopover;
    delete HTMLElement.prototype.hidePopover;
    // Keep Escape available to the dialog in browsers that reserve it for fullscreen.
    Object.defineProperty(document, 'fullscreenEnabled', {value:false});
  });
  await enterInterview(page, '/SEBook/interviews/mars-friends/');
  const briefing = page.getByRole('button', {name:'Briefing', exact:true});
  await briefing.click();
  await page.getByRole('button', {name:'Close briefing'}).click();
  await expect(briefing).toBeFocused();

  const opener = page.getByRole('button', {name:'Notebook', exact:true});
  await opener.click();
  const notebook = page.getByRole('dialog', {name:'Interview notebook'});
  await notebook.getByRole('button', {name:'Close notebook'}).press('Tab');
  // Some platforms skip toolbar buttons during Tab navigation.
  const bold = notebook.getByRole('button', {name:'Bold', exact:true});
  await bold.focus();
  const help = notebook.getByText('Make selected text bold or toggle bold for new text.', {exact:true});
  await expect(help).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(help).toBeHidden();
  await expect(bold).toBeFocused();
  const note = 'Ari and Noor need to agree on the day.';
  await notebook.getByRole('textbox', {name:'My requirements and open questions'}).fill(note);
  await notebook.getByRole('button', {name:'Finish and debrief'}).click();
  const debrief = page.getByRole('dialog', {name:'Debrief'});
  await expect(notebook).toBeHidden();
  await expect(debrief.getByRole('region', {name:'Your evidence'})).toContainText(note);
  await page.keyboard.press('Escape');
  await expect(opener).toBeFocused();
  await expect(page.getByLabel('Quick notes')).toHaveText(note);
  expect(errors).toEqual([]);
});

test('interview control help works on hover and keyboard focus without covering question choices', async ({page}) => {
  await enterInterview(page, '/SEBook/interviews/mars-friends/');
  const pinQuote = page.getByRole('button', {name:'Pin quote to notebook'});
  const visibleHelp = text => page.getByText(text, {exact:true}).filter({visible:true});
  const pinHelp = visibleHelp('Add this reply to your notebook or remove it if it is already pinned.');
  await pinQuote.hover();
  await expect(pinHelp).toBeVisible();
  await pinHelp.hover();
  await expect(pinHelp).toBeVisible();

  const choices = page.getByRole('group', {name:'Your next turn'}).getByRole('button');
  await choices.first().hover();
  await expect(pinHelp).toBeHidden();
  await expect(choices.first()).toHaveAccessibleDescription('Suggested next question.');
  await choices.nth(1).hover();
  await expect(choices.nth(1)).toHaveAccessibleDescription('');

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
