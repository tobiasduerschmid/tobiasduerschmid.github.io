const {test,expect} = require('@playwright/test');
const {finishedDeadAirVoyage,seedVoyage} = require('./helpers/stargazer');

for (const {width,firstMission} of [{width:390,firstMission:true},{width:1280,firstMission:false}]) {
  test('the Ship library opens the sector replay and late-shadow evidence at '+width, async ({page})=>{
    await page.setViewportSize({width,height:844});
    await page.emulateMedia({reducedMotion:'reduce'});
    if (!firstMission) await seedVoyage(page,await finishedDeadAirVoyage());
    await page.goto('/games/stargazer/');
    const button = name => page.getByRole('button',{name,exact:true});
    await button('Skip intro').click();
    await expect(button('Eclipse lattice')).toHaveCount(0);
    await button('Ship library').click();
    if (firstMission) await button('Ask the ship’s library').click();
    const library = page.getByRole('dialog',{name:'Ship library'});
    const diagnostic = library.getByRole('button',{name:'Eclipse lattice'});
    await diagnostic.click();
    const panel = page.getByRole('dialog',{name:'Eclipse lattice'});
    await expect(panel.getByRole('checkbox')).toBeChecked();
    await expect(panel).toContainText('Sector 1 of 12');
    await button('Step forward').click();
    await expect(panel).toContainText('Sector 2 of 12');
    await panel.getByRole('combobox').selectOption({label:'Inspect a late shadow'});
    await expect(panel).toContainText('100 ms late');
    await expect(panel).toContainText('748.62 s');
    await button('Step forward').click();
    await expect(panel).toContainText('140 ms');
    expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
    await panel.getByRole('combobox').selectOption({label:'Last seven of 157'});
    await button('Replay').click();
    await expect(panel).toContainText('Pulse 157 of 157');
    await page.keyboard.press('Escape');
    await expect(diagnostic).toBeFocused();
  });
}
