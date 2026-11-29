const {test, expect} = require('@playwright/test');
const {enterInterview} = require('./helpers/stakeholder-interview');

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
