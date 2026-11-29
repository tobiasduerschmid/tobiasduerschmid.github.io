const {readFile} = require('node:fs/promises');
const {enterInterview} = require('./helpers/stakeholder-interview');
const {a11yCheckpoint} = require('./a11y-helpers');
const {test, expect} = require('@playwright/test');

const interview = '/SEBook/interviews/concert-cues/';
const incident = 'Take me back to the last time that happened.';

async function titleLines(title) {
  return title.evaluate(heading => {
    const range = document.createRange();
    range.selectNodeContents(heading);
    const bounds = heading.getBoundingClientRect();
    // With tight leading, font metrics can extend past the line box and still
    // paint inside the header. Check the actual clipping boundary.
    const vertical = ['hidden','clip'].includes(getComputedStyle(heading).overflowY)
      ? bounds : heading.closest('header').getBoundingClientRect();
    const lines = Array.from(range.getClientRects()).filter(rect => rect.width && rect.height);
    const style = getComputedStyle(heading);
    const context = document.createElement('canvas').getContext('2d');
    context.font = style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily;
    const font = context.measureText(heading.textContent);
    const aboveInk = Math.max(0, font.fontBoundingBoxAscent - font.actualBoundingBoxAscent);
    const belowInk = Math.max(0, font.fontBoundingBoxDescent - font.actualBoundingBoxDescent);
    return {
      count: new Set(lines.map(rect => Math.round(rect.top))).size,
      fits: lines.every(rect => rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1
        && rect.top + aboveInk >= vertical.top - 1 && rect.bottom - belowInk <= vertical.bottom + 1),
    };
  });
}

test('the desktop toolbar drops its button labels to keep the scenario title on one line', async ({page}) => {
  await page.setViewportSize({width:1728,height:972});
  await page.addInitScript(() => Object.defineProperty(document, 'fullscreenEnabled', {value:false}));
  await enterInterview(page, '/SEBook/interviews/mars-friends/');
  const title = page.getByRole('heading', {level:1});
  await page.evaluate(() => document.fonts.ready);
  await expect(title).toHaveText('Friendly Messages between Planets');
  expect(await titleLines(title), 'the published title fits on a wide screen').toEqual({count:1, fits:true});
  const briefing = page.getByRole('button', {name:'Briefing', exact:true});
  const label = briefing.getByText('Briefing', {exact:true});
  const briefingLabel = await label.boundingBox();
  const autosaveLabel = await page.getByRole('navigation', {name:'Interview tools'}).getByText('Autosave', {exact:true}).boundingBox();
  expect(briefingLabel.height).toBeGreaterThan(1);
  expect(Math.abs(autosaveLabel.y - briefingLabel.y)).toBeLessThanOrEqual(1);
  for (const width of [1024,780]) {
    await page.setViewportSize({width,height:740});
    expect((await label.boundingBox()).height).toBeLessThanOrEqual(1);
    expect(await titleLines(title)).toEqual({count:1, fits:true});
  }
  const box = await title.boundingBox();
  const tools = await page.getByRole('navigation', {name:'Interview tools'}).boundingBox();
  expect(box.x + box.width).toBeLessThanOrEqual(tools.x + 1);
});

for (const [width, height, visibleLines] of [[1440,900,5],[375,812,3]]) {
  test(`at ${width}px quick notes show multiple typed lines and a usable writing width`, async ({page}) => {
    await page.setViewportSize({width,height});
    await enterInterview(page, interview);
    const quick = page.getByRole('textbox', {name:'Quick notes',exact:true});
    await quick.fill(['What happened?', 'Who saw it?', 'How long?', 'Who decides?', 'Who checks?'].slice(0,visibleLines).join('\n'));
    await expectBottomField(page,quick);
    const geometry = await quick.evaluate(field => {
      const style = getComputedStyle(field);
      const font = document.createElement('canvas').getContext('2d');
      font.font = style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily;
      const textWidth = field.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      const textHeight = field.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
      return { columns:textWidth / font.measureText('0').width, rows:textHeight / parseFloat(style.lineHeight),
        overflows:field.scrollHeight > field.clientHeight + 1 };
    });
    expect(geometry.rows).toBeGreaterThanOrEqual(visibleLines - .1);
    expect(geometry.overflows, 'the complete short draft can be read at once').toBe(false);
    expect(geometry.columns).toBeGreaterThan(18);
    if (width > 1000) {
      expect(geometry.columns, 'a readable desktop writing measure').toBeLessThanOrEqual(90);
      const rail = await page.getByRole('complementary', {name:'Conversation controls'}).boundingBox();
      const dock = await page.getByRole('region', {name:'Interview notes'}).boundingBox();
      expect(rail.y + rail.height, 'the question rail reaches the bottom alongside the notes').toBeGreaterThanOrEqual(height - 2);
      expect(dock.x + dock.width, 'the dock uses the space beneath the scene').toBeLessThanOrEqual(rail.x + 1);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    await expect(page.getByRole('button',{name:'Notebook',exact:true})).toBeInViewport({ratio:1});
  });
}

async function expectBottomField(page, field) {
  await expect(field).toBeInViewport({ratio:1});
  await expect(field).toBeEditable();
  const box = await field.boundingBox();
  expect(box.y).toBeGreaterThan(page.viewportSize().height / 2);
  const size = await field.evaluate(element => parseFloat(getComputedStyle(element).fontSize));
  expect(size, 'notes should be readable while listening').toBeGreaterThanOrEqual(16);
}

test('notes typed while Jules is speaking stay in the full notebook, on reload, and in the download', async ({page}) => {
  await page.setViewportSize({width:1440, height:900});
  await enterInterview(page, interview);
  const quick = page.getByRole('textbox', {name:'Quick notes',exact:true});
  await expectBottomField(page, quick);
  await page.getByRole('button', {name:incident,exact:true}).click();
  const stage = page.getByRole('region', {name:'Stakeholder reply'});
  const audio = stage.locator('audio');
  const currentLine = stage.getByLabel('Reply transcript').locator('[aria-current=true]');
  await expect(currentLine).toContainText(incident);
  await audio.evaluate(clip => { clip.currentTime = clip.duration - .12; });
  await expect(currentLine).toContainText('desk went green');
  const firstDraft = 'Jules saw desk acceptance.\nWho saw what happened on stage?';
  await quick.fill(firstDraft);
  await expect(currentLine).toContainText('desk went green');
  await expect(audio).toHaveJSProperty('paused', false);

  const open = page.getByRole('button', {name:'Notebook',exact:true});
  const draft = page.getByRole('textbox', {name:'My requirements and open questions',exact:true});
  await open.click();
  await expect(draft).toHaveJSProperty('innerText', firstDraft);
  const revised = firstDraft + '\nCheck the cue number with Mira.';
  await draft.fill(revised);
  await page.getByRole('button', {name:'Close notebook'}).click();
  await expect(quick).toHaveJSProperty('innerText', revised);
  await page.reload();
  await expect(quick).toHaveJSProperty('innerText', revised);
  await open.click();
  await expect(draft).toHaveJSProperty('innerText', revised);
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', {name:'Download notebook'}).click();
  const file = await downloaded;
  expect(await readFile(await file.path(), 'utf8')).toContain(revised);
});

test('Quick notes and the notebook preserve formatted edits, clipboard content, and autosave in both directions', async ({page, context}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await enterInterview(page, interview);
  const quick = page.getByRole('textbox', {name:'Quick notes'});
  const draft = page.getByRole('textbox', {name:'My requirements and open questions'});
  const open = page.getByRole('button', {name:'Notebook', exact:true});
  const close = page.getByRole('button', {name:'Close notebook'});

  await quick.fill('Urgent');
  await quick.press('ControlOrMeta+A');
  await quick.press('ControlOrMeta+b');
  await open.click();
  await expect(draft.locator('strong')).toHaveText('Urgent');

  await draft.press('ControlOrMeta+A');
  await page.getByRole('button', {name:'Italic', exact:true}).click();
  await expect(page.getByRole('button', {name:'Italic', exact:true})).toHaveAttribute('aria-pressed', 'true');
  await a11yCheckpoint(page, 'interview notebook with formatted draft', {feature:'interview-notebook'});
  await page.getByRole('button', {name:'Copy formatted text'}).click();
  await expect(page.getByText('Draft copied.')).toBeVisible();
  await close.click();
  await expect(quick.locator('strong')).toHaveText('Urgent');
  await expect(quick.locator('em')).toHaveText('Urgent');

  await quick.fill('');
  await quick.press('ControlOrMeta+v');
  await expect(quick).toHaveText('Urgent');
  await quick.press('ControlOrMeta+A');
  await quick.press('ControlOrMeta+u');
  await page.reload();
  await expect(quick.locator('strong')).toHaveText('Urgent');
  await expect(quick.locator('em')).toHaveText('Urgent');
  await expect(quick.locator('u')).toHaveText('Urgent');
});

test('bold works before typing using both Quick notes shortcuts and notebook buttons', async ({page}) => {
  await enterInterview(page, interview);
  const quick = page.getByRole('textbox', {name:'Quick notes'});
  const draft = page.getByRole('textbox', {name:'My requirements and open questions'});
  const bold = page.getByRole('button', {name:'Bold', exact:true});
  const textIsBold = field => field.evaluate(element => {
    const text = document.createTreeWalker(element, NodeFilter.SHOW_TEXT).nextNode();
    return Boolean(text && Number(getComputedStyle(text.parentElement).fontWeight) >= 600);
  });
  await quick.press('ControlOrMeta+b');
  await quick.pressSequentially('Priority');
  await expect.poll(() => textIsBold(quick)).toBe(true);

  await page.getByRole('button', {name:'Notebook',exact:true}).click();
  await expect(draft.locator('strong')).toHaveText('Priority');
  await draft.fill('');
  await bold.click();
  await expect(bold).toHaveAttribute('aria-pressed', 'true');
  await draft.pressSequentially('Delivery');
  await expect.poll(() => textIsBold(draft)).toBe(true);
  await page.reload({waitUntil:'domcontentloaded'});
  await expect(quick.locator('strong')).toHaveText('Delivery');
});

test('user story cues lay out on separate lines and retain emphasis in a rich-text download', async ({page}) => {
  await enterInterview(page, '/SEBook/interviews/mars-friends/');
  const quick = page.getByRole('textbox', {name:'Quick notes'});
  const story = 'aS aN astronaut I WANT TO read Noor’s notes {even offline} so THAT I stay in touch.';
  const lines = ['aS aN astronaut', 'I WANT TO read Noor’s notes {even offline}', 'so THAT I stay in touch.'];
  await quick.fill(story);
  await expect(quick).toHaveJSProperty('innerText', lines.join('\n'));
  await page.getByRole('button', {name:'Notebook', exact:true}).click();
  const draft = page.getByRole('textbox', {name:'My requirements and open questions'});
  await expect(draft.locator('strong')).toHaveText(['aS aN', 'I WANT TO', 'so THAT']);

  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', {name:'Download rich text (.rtf)'}).click();
  const file = await downloaded;
  expect(file.suggestedFilename()).toBe('mars-friends-notebook.rtf');
  const rtf = await readFile(await file.path(), 'utf8');
  expect(rtf).toMatch(/^\{\\rtf1\\ansi/);
  expect(rtf).toContain(String.raw`{\b aS aN} astronaut\par`);
  expect(rtf).toContain(String.raw`{\b I WANT TO} read Noor\u8217?s notes \{even offline\}\par`);
  expect(rtf).toContain(String.raw`{\b so THAT} I stay in touch.`);
});

for (const viewport of [{width:1440,height:900}, {width:375,height:812}]) {
  test(`at ${viewport.width}px the header leaves room for the interview and keeps its tools reachable`, async ({page}) => {
    await page.setViewportSize(viewport);
    await enterInterview(page, interview);
    const title = page.getByRole('heading', {level:1, name:'Concert cues under pressure'});
    const header = page.locator('header').filter({has:title});
    await expect(title).toBeVisible();
    await expect(page.locator('summary').filter({hasText:/^Change speaker$/})).toHaveCount(0);
    const roster = [['Mira','Stage manager'], ['Ren','Show archivist'], ['Jules','Cue operator']];
    const stage = page.getByRole('region', {name:'Stakeholder reply'});
    const scene = stage.locator('.interview-stage__scene');
    const reply = stage.getByLabel('Reply transcript');
    for (const [speaker, role] of roster) {
      const person = page.getByRole('button', {name:speaker + ' ' + role,exact:true});
      await expect(person).toBeVisible();
      await person.click();
      await expect(person).toHaveAttribute('aria-pressed', 'true');
      await expect(reply).toHaveAccessibleDescription(speaker + ' ' + role);
      const art = await scene.boundingBox();
      const label = scene.getByText(role, {exact:true});
      await expect(label).toBeVisible();
      const box = await label.boundingBox();
      expect(box.y, 'the speaker label sits on the live scene').toBeGreaterThanOrEqual(art.y);
      expect(box.y + box.height).toBeLessThanOrEqual(art.y + art.height);
    }
    await page.evaluate(() => window.scrollTo({top:0, behavior:'instant'}));
    expect((await header.boundingBox()).height, 'single compact header at normal text size').toBeLessThanOrEqual(45);
    expect(await title.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16);
    const tools = [
      page.getByRole('link', {name:'Back to stakeholder interviews'}),
      page.getByRole('button', {name:'Briefing',exact:true}),
      page.getByRole('button', {name:'Exit full screen',exact:true}),
      page.getByRole('button', {name:'Notebook',exact:true}),
    ];
    for (const tool of tools) {
      await expect(tool).toBeInViewport({ratio:1});
      const {width,height} = await tool.boundingBox();
      expect(Math.min(width, height), 'an accessible control remains easy to target').toBeGreaterThanOrEqual(24);
    }
  });
}

test('a phone reader can write from the dock at the bottom of the question list', async ({page}) => {
  await page.setViewportSize({width:375, height:812});
  await enterInterview(page, interview);
  const quick = page.getByRole('textbox', {name:'Quick notes',exact:true});
  await expectBottomField(page, quick);
  const lastFilter = page.getByRole('combobox', {name:'Conversation move'});
  await page.evaluate(() => window.scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'}));
  const scrolled = await page.evaluate(() => window.scrollY);
  expect(scrolled, 'the mobile question list has been scrolled').toBeGreaterThan(0);
  await expect(lastFilter).toBeInViewport({ratio:1});
  await lastFilter.selectOption('Probe');
  await expectBottomField(page, quick);
  await quick.click();
  await quick.fill('Ask about the time between cues.');
  await expect(quick).toBeFocused();
  await expect(quick).toHaveText('Ask about the time between cues.');
});

test('the toolbar saves the current draft when enabled and preserves the last saved draft when disabled', async ({page}) => {
  await enterInterview(page, interview);
  const toggle = page.getByRole('switch', {name:'Autosave'});
  const draft = page.getByLabel('Quick notes');
  await expect(toggle).toBeChecked();
  await toggle.uncheck();
  await draft.fill('Keep the rehearsal evidence');
  await expect(page.locator('[data-notes-warning]')).toContainText('Autosave is off');
  await toggle.check();
  await expect(page.locator('[data-notes-warning]')).toBeHidden();
  await page.reload();
  await expect(draft).toHaveText('Keep the rehearsal evidence');
  await toggle.uncheck();
  await draft.fill('Private addition');
  await page.reload();
  await expect(toggle).not.toBeChecked();
  await expect(draft).toHaveText('Keep the rehearsal evidence');
  await page.goto('/settings/');
  await expect(page.getByLabel('Autosave tutorial work')).not.toBeChecked();
});

test('blocked storage leaves a usable notebook and reports that autosave is unavailable', async ({page}) => {
  await page.addInitScript(() => Object.defineProperty(window,'localStorage',{get(){throw new DOMException('Blocked','SecurityError');}}));
  await enterInterview(page, interview);
  await page.getByLabel('Quick notes').fill('Still editable');
  const toggle = page.getByRole('switch',{name:'Autosave'});
  await toggle.click();
  await expect(toggle).not.toBeChecked();
  await expect(page.locator('[data-notes-warning]')).toContainText('storage is unavailable');
  await expect(page.getByLabel('Quick notes')).toHaveText('Still editable');
});
