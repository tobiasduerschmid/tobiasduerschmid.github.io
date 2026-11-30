const {test, expect} = require('@playwright/test');
const {enterInterview, muteTestSpeakers} = require('./helpers/stakeholder-interview');
const AxeBuilder = require('@axe-core/playwright').default;

const path = '/SEBook/interviews/concert-cues/';

async function renderedStyle(locator, properties) {
  return locator.evaluate((element, names) => {
    const style = getComputedStyle(element);
    return Object.fromEntries(names.map(name => [name, style[name]]));
  }, properties);
}

for (const theme of ['light', 'dark']) {
  test(`the interview carries the chapter’s ${theme} reading and navigation styles into the conversation`, async ({page}) => {
    const chapter = '/SEBook/requirements.html';
    await page.goto(chapter);
    if (theme === 'dark') {
      const toggle = page.getByRole('checkbox', {name:'Toggle dark mode'});
      await toggle.focus();
      await toggle.press('Space');
      await expect(toggle).toBeChecked();
      await page.reload();
    }
    const heading = await renderedStyle(page.getByRole('heading', {name:'Examples',exact:true}), ['fontFamily','color']);
    const prose = await renderedStyle(page.getByText(/^Requirements define the problem space/), ['fontFamily','fontSize']);
    const navigation = await renderedStyle(page.getByRole('navigation', {name:'Main navigation'}), ['backgroundColor','borderBottomColor']);

    await enterInterview(page, path);
    const consoleHeading = page.getByRole('heading', {name:'Your next turn',exact:true});
    const caption = page.locator('[data-stage-subtitle-text]');
    const question = page.getByRole('button', {name:'Take me back to the last time that happened.'});
    const header = page.locator('header').filter({has:page.getByRole('navigation', {name:'Interview tools'})});
    await expect(consoleHeading).toBeVisible();
    await page.getByLabel('Read dialogue aloud').uncheck();
    expect(await renderedStyle(consoleHeading, Object.keys(heading))).toEqual(heading);
    await expect(caption).toBeInViewport({ratio:1});
    await expect(caption).toHaveCSS('font-family', prose.fontFamily);
    const captionSize = await caption.evaluate(el => parseFloat(getComputedStyle(el).fontSize));
    expect(captionSize).toBeGreaterThanOrEqual(parseFloat(prose.fontSize));
    expect(await renderedStyle(header, Object.keys(navigation))).toEqual(navigation);
    await expect(question).toHaveCSS('font-family', prose.fontFamily);
    await question.click();
    await expect(page.getByRole('group', {name:'Reply transcript'})).toContainText('desk went green');
  });
}

test('a student follows evidence across three interviews and brings the resulting trace to the notebook', async ({page}) => {
  await enterInterview(page, path);
  const interview = page.locator('[data-interview]');
  await interview.getByLabel('Read dialogue aloud').uncheck();
  await expect(interview.getByRole('heading', { name:'Open leads' })).toBeHidden();
  await interview.getByRole('button',{name:'Take me back to the last time that happened.'}).click();
  await interview.getByRole('button',{name:'What did you actually see when the light changed?'}).click();
  await interview.getByRole('button',{name:'Follow lead with Mira'}).click();
  const corroborate = interview.getByRole('button',{name:/Jules saw the desk accept/});
  await expect(corroborate).toBeFocused();
  await expect(interview.getByRole('button',{name:'Follow lead with Ren'})).toHaveCount(0);
  await corroborate.click();
  await interview.getByRole('button',{name:'Follow lead with Ren'}).click();
  await interview.getByRole('button',{name:/Mira remembers a different cue/}).click();
  await interview.getByRole('button',{name:'Pin quote to notebook'}).click();
  await interview.getByRole('button',{name:'Notebook',exact:true}).click();
  await interview.getByLabel('My requirements and open questions').fill('Time each outcome from its own desk offer. Check outage policy with the venue.');
  await page.reload();
  await interview.getByLabel('Read dialogue aloud').uncheck();
  await interview.getByRole('button',{name:'Follow lead with Jules'}).click();
  await interview.getByRole('button',{name:/Ren can match each cue by number/}).click();
  await expect(interview.getByRole('group',{name:'Reply transcript'})).toContainText('sixty milliseconds');
  await interview.getByRole('button',{name:'Pin quote to notebook'}).click();
  await interview.getByRole('button',{name:'Notebook',exact:true}).click();
  await interview.getByRole('button',{name:'Review my evidence'}).click();
  const review = interview.getByRole('region',{name:'Evidence review'});
  await expect(review.getByRole('listitem').filter({hasText:'Which cue could you trace'})).toContainText('Supporting sources pinned.');
  await expect(interview.getByLabel('My requirements and open questions')).toHaveText(/outage/);
  const saved = page.waitForEvent('download');
  await interview.getByRole('button',{name:'Download notebook'}).click();
  const notebook = await saved;
  const content = require('node:fs').readFileSync(await notebook.path(),'utf8');
  expect(content).toContain('Ren');
  expect(content).toContain('sixty milliseconds');
  expect(content).toContain('outage policy');
  await expect(interview.getByRole('link',{name:'Open Architecture Studio'})).toHaveAttribute('href',/architecture-studio/);
});

test('a learner can browse reactions or suggest a line without revealing a locked interview answer', async ({page}) => {
  await enterInterview(page, path);
  const work = page.locator('[data-interview]');
  await work.getByLabel('Read dialogue aloud').uncheck();
  await work.getByLabel('Conversation move').selectOption('React');
  await work.getByRole('button',{name:/A message bus would fix/}).click();
  await expect(work.getByRole('group',{name:'Reply transcript'})).toContainText('green light');
  await work.getByRole('button',{name:/Ren Show archivist/}).click();
  const search = work.getByRole('searchbox');
  await search.fill('rainbows');
  await expect(work.getByText('No matching lines.',{exact:false})).toBeVisible();
  await search.fill('deadline');
  await expect(work.getByRole('button',{name:/How long after an offer/})).toHaveCount(0);
  await search.fill('outage');
  await work.getByRole('button',{name:/What have you agreed to do/}).click();
  await expect(work.getByRole('group',{name:'Reply transcript'})).toContainText("haven't agreed");
});

test('interview stays readable with keyboard, reduced motion, and narrow screens in both themes', async ({page}) => {
  await page.setViewportSize({width:375,height:820});
  await page.emulateMedia({reducedMotion:'reduce'});
  await enterInterview(page, path);
  const work = page.locator('[data-interview]');
  await expect(work.getByRole('heading',{name:'Your next turn'})).toBeVisible();
  for (const dark of [false,true]) {
    await page.evaluate(dark=>document.documentElement.classList.toggle('dark-mode',dark),dark);
    const audit = await new AxeBuilder({page}).include('[data-interview]').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
    expect(audit.violations.map(v=>({id:v.id, elements:v.nodes.map(n=>n.target)}))).toEqual([]);
    const box = await work.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(376);
  }
  await work.getByLabel('Sound and voice', {exact:true}).click();
  await work.getByLabel('Read dialogue aloud').uncheck();
  const {scenario} = await (await page.request.get(path + 'scenario.json')).json();
  const jules = scenario.stakeholders.find(person => person.name === 'Jules');
  const eligible = jules.turns.filter(turn => !turn.requires?.length);
  const choices = work.getByRole('group', {name:'Your next turn'});
  const lines = choices.getByRole('button');
  await expect(lines).toHaveCount(eligible.length);
  expect((await lines.allTextContents()).sort()).toEqual(eligible.map(turn => turn.label).sort());
  await expect(work.getByRole('button', {name:/^(More|Previous) choices$/})).toHaveCount(0);
  const lastLabel = await lines.last().innerText();
  const last = eligible.find(turn => turn.label === lastLabel);
  await lines.first().focus();
  const firstScroll = await choices.evaluate(list => list.scrollTop);
  for (let index = 1; index < eligible.length; index++) await page.keyboard.press('Tab');
  await expect(lines.last()).toBeFocused();
  expect(await choices.evaluate(list => list.scrollTop)).toBeGreaterThan(firstScroll);
  await page.keyboard.press('Enter');
  await expect(work.getByLabel('Reply transcript')).toContainText(last.reply);
  await expect(choices.getByRole('button').filter({hasText:last.label})).toContainText('Asked');
  await expect(work.getByRole('button', {name:'Could you say that again?',exact:true})).toBeVisible();
});

test('starting with the stage manager opens a different route to the same downstream evidence', async ({page}) => {
  await enterInterview(page, path);
  const work = page.locator('[data-interview]');
  await work.getByLabel('Read dialogue aloud').uncheck();
  await work.getByRole('button',{name:'Mira Stage manager'}).click();
  await work.getByRole('button',{name:/where you were standing/}).click();
  await work.getByRole('button',{name:'Follow lead with Ren'}).click();
  await work.getByRole('button',{name:/compare her video with your record/}).click();
  await expect(work.getByRole('group',{name:'Reply transcript'})).toContainText('The cue number ties our accounts together.');
  await expect(work.getByRole('button',{name:'Follow lead with Jules'})).toBeVisible();
});

test('the interview uses the student voice selected in My Settings and remembers an in-game change', async ({page}) => {
  await page.goto('/settings/');
  await page.getByLabel('Your interview voice', {exact:true}).selectOption({label:'Male'});
  await enterInterview(page, path);
  const voice = page.getByRole('combobox', {name:'Your voice',exact:true});
  await expect(voice).toHaveValue('drama3-male-a');
  await voice.selectOption({label:'Female'});
  await page.goto('/settings/');
  await expect(page.getByLabel('Your interview voice', {exact:true})).toHaveValue('drama3-female6');
});

test('starting the briefing enters full screen and manual exit preserves the current interview', async ({page}) => {
  await page.setViewportSize({width:1440,height:900});
  await muteTestSpeakers(page);
  await page.goto(path);
  const fullscreen = page.getByRole('button', {name:'Full screen',exact:true});
  const exit = page.getByRole('button', {name:'Exit full screen',exact:true});
  await expect(fullscreen).toBeInViewport();
  await page.getByRole('button', {name:'Start briefing',exact:true}).click();
  await expect(exit).toBeVisible();
  await page.getByRole('button', {name:'Skip to interviews',exact:true}).click();
  await expect(page.getByRole('button', {name:'Take me back to the last time that happened.'})).toBeInViewport();
  await page.getByLabel('Read dialogue aloud').uncheck();
  await exit.click();
  await page.getByRole('button', {name:'Take me back to the last time that happened.'}).click();
  await expect(fullscreen).toBeVisible();
  await expect(page.getByRole('group',{name:'Reply transcript'})).toContainText('desk went green');
});

for (const [title, slug, keyboard] of [
  ['Concert cues under pressure', 'concert-cues', false],
  ['Friendly Messages between Planets', 'mars-friends', true],
]) {
  test(`${title} opens fullscreen from the scenario list and returns to the selected link`, async ({page}) => {
    await muteTestSpeakers(page);
    await page.goto('/SEBook/interviews/');
    const launch = page.getByRole('link', {name:title,exact:true});
    if (keyboard) await launch.press('Enter');
    else await launch.click();
    await expect(page).toHaveURL(new RegExp(`/SEBook/interviews/${slug}/$`));
    const interview = page.frameLocator(`iframe[title="${title}"]`);
    await expect(interview.getByRole('heading', {level:1, name:title,exact:true})).toBeVisible();
    const start = interview.getByRole('button', {name:'Start briefing',exact:true});
    const exit = interview.getByRole('button', {name:'Exit full screen',exact:true});
    await expect(exit).toBeInViewport();
    await start.click();
    await expect(interview.getByRole('button', {name:'Pause briefing',exact:true})).toBeVisible();
    await expect(exit).toBeVisible();
    await exit.click();
    await expect(interview.getByRole('button', {name:'Full screen',exact:true})).toBeVisible();
    if (keyboard) await interview.getByRole('button', {name:'Full screen',exact:true}).press('Escape');
    else await interview.getByRole('link', {name:'Back to stakeholder interviews'}).click();
    await expect(page).toHaveURL(/\/SEBook\/interviews\/$/);
    await expect(launch).toBeFocused();
  });
}
