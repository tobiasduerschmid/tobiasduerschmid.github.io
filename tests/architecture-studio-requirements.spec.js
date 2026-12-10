const { expect, test } = require('@playwright/test');
const { openStudio, chooseView, newDesign, openMenu, closeMenu, setAutoRun } = require('./helpers/architecture-studio');
const { a11yCheckpoint } = require('./a11y-helpers');

const button = (area, name) => area.getByRole('button', { name, exact: true });
const requirements = area => area.getByRole('region', { name: 'Requirements', exact: true });
const field = (area, name) => area.getByLabel(name, { exact: true });

test('bold combines with italic before typing and persists after saving', async ({ page }) => {
  const studio = await openStudio(page);
  await chooseView(studio, 'Requirements');
  const panel = requirements(studio);
  await button(panel, '+ Functional requirement').click();
  await field(panel, 'Title').fill('Archive retention');
  const editor = panel.getByRole('textbox', { name: 'Description' });
  await editor.press('Meta+b');
  await editor.press('Meta+i');
  await page.keyboard.insertText('Keep every frame.');
  await button(panel, 'Save functional requirement').click();
  const description = panel.getByText('Keep every frame.', { exact: true });
  await expect(description).toHaveCSS('font-weight', '700');
  await expect(description).toHaveCSS('font-style', 'italic');
});

test('requirement formatting shortcuts preserve the selection, focus and saved formatting', async ({ page }) => {
  const studio = await openStudio(page);
  await chooseView(studio, 'Requirements');
  const panel = requirements(studio);
  await button(panel, '+ Functional requirement').click();
  const title = field(panel, 'Title');
  await title.fill('Archive retention');
  await title.press('Control+k');
  await expect(field(panel, 'Link address')).toBeHidden();
  const editor = panel.getByRole('textbox', { name: 'Description' });
  await editor.fill('Read the archive policy');
  await editor.selectText();
  await editor.press('Control+b');
  await editor.press('Meta+i');
  await editor.press('Control+Shift+7');
  await expect(editor.getByRole('listitem')).toHaveText('Read the archive policy');
  await editor.press('Meta+Shift+8');
  await expect(editor.getByRole('list')).toHaveCSS('list-style-type', 'disc');
  await editor.selectText();
  await editor.press('Meta+k');
  const address = field(panel, 'Link address');
  await expect(address).toBeFocused();
  await address.fill('https://example.com/policy');
  const apply = button(panel, 'Apply link');
  await apply.press('Enter');
  await expect(editor).toBeFocused();
  await button(panel, 'Save functional requirement').click();
  const link = panel.getByRole('link', { name: 'Read the archive policy' });
  await expect(link).toHaveAttribute('href', 'https://example.com/policy');
  await expect(link).toHaveCSS('font-weight', '700');
  await expect(link).toHaveCSS('font-style', 'italic');
});

async function createRequirement(panel) {
  await button(panel, '+ Functional requirement').click();
  await field(panel, 'Title').fill('Archive frames');
  const editor = panel.getByRole('textbox', { name: 'Description' });
  await editor.fill('Retain every frame.');
  await editor.selectText();
  await button(panel, 'Bold').click();
  await button(panel, 'Save functional requirement').click();
  await expect(panel.getByRole('heading', { name: 'Archive frames' })).toBeVisible();
}

async function describeScenario(panel) {
  for (const [label, value] of [
    ['Title', 'Archive promptly'], ['Quality attribute', 'Performance'], ['Source of stimulus', 'A spacecraft'],
    ['Stimulus', 'one telemetry frame'], ['Environment', 'During contact'], ['Affected artifact', 'the relay'],
    ['Expected response', 'archive the frame'],
  ]) await field(panel, label).fill(value);
  await field(panel, 'Response measure').selectOption({ label: 'Requests on time' });
  await field(panel, 'At least (%)').fill('95');
  await field(panel, 'Deadline (ms)').fill('1000');
}

test('students edit rendered text on an empty design and keep formatted requirements across reload and DSL export', async ({ page }) => {
  const studio = await openStudio(page);
  await newDesign(studio);
  await chooseView(studio, 'Requirements');
  const panel = requirements(studio);
  await createRequirement(panel);
  await page.reload();
  await chooseView(studio, 'Requirements');
  await button(panel, 'Edit').click();
  const editor = panel.getByRole('textbox', { name: 'Description' });
  await expect(editor).toHaveText('Retain every frame.');
  await expect(editor.getByText('Retain every frame.', { exact: true })).toHaveCSS('font-weight', /[6-9]00/);
  await field(panel, 'Title').fill('Receive and archive');
  await button(panel, 'Save functional requirement').click();
  await openMenu(studio, 'Model DSL');
  await expect(field(studio, 'Model DSL source')).toHaveValue(/Requirement FR-1 \{[^}]*Markdown "\*\*Retain every frame\.\*\*";/);
  await chooseView(studio, 'Requirements');
  await button(panel, 'Add linked scenario').click();
  await describeScenario(panel);
  await button(panel, 'Save quality attribute scenario').click();
  await expect(panel).toContainText('Needs mapping');
  await expect(button(panel, 'FR-1 · Receive and archive')).toBeVisible();
  await button(panel, 'Check scenario').click();
  await expect(field(panel, 'Stimulus workload')).toBeFocused();
  await expect(panel.getByRole('alert')).toContainText('Choose a stimulus workload');
  await expect(button(panel, 'Ask assistant to fix')).toBeHidden();
});

test('a mapped scenario checks its own deadline, shows evidence in Results and loses stale evidence after editing', async ({ page }) => {
  const studio = await openStudio(page);
  await setAutoRun(studio, false);
  await chooseView(studio, 'Requirements');
  const panel = requirements(studio);
  await button(panel, '+ Quality attribute scenario').click();
  await describeScenario(panel);
  await field(panel, 'Stimulus workload').selectOption('contact');
  await expect(panel).toContainText('receiver.receive');
  await expect(field(panel, 'Response output')).toContainText('archive.written');
  await button(panel, 'Save quality attribute scenario').click();
  await button(panel, 'Check scenario').click();
  await expect(panel).toContainText('640 of 640 eligible requests on time');
  await expect(panel).toContainText('Observed 100 %');
  await button(panel, 'Open Results').click();
  const results = studio.getByRole('region', { name: 'Results', exact: true });
  await expect(results).toContainText('95 % within 1000 ms');
  await button(results, 'QS-1 · Archive promptly').click();
  await button(panel, 'Edit').click();
  await field(panel, 'Deadline (ms)').fill('1');
  await button(panel, 'Save quality attribute scenario').click();
  await expect(panel).not.toContainText('640 of 640');
  await expect(panel).toContainText('Ready to run');
  await button(panel, 'Check scenario').click();
  await expect(panel).toContainText('Missed');
  await expect(panel).toContainText('0 of 640 eligible requests on time');
  await a11yCheckpoint(page, 'Mapped quality attribute scenario with deadline evidence', { feature: 'architecture-studio', include: '[data-architecture-studio]' });
});

test('a linked Requirements window tracks edits and protects concurrent unsaved changes', async ({ page }) => {
  const studio = await openStudio(page);
  await chooseView(studio, 'Requirements');
  const panel = requirements(studio);
  await createRequirement(panel);
  await openMenu(studio);
  const [popup] = await Promise.all([page.waitForEvent('popup'), button(studio, 'Pop out current view').click()]);
  const other = requirements(popup);
  await button(other, 'Edit').click();
  await field(other, 'Title').fill('Unsaved change');
  await button(panel, 'Edit').click();
  await field(panel, 'Title').fill('New title');
  await button(panel, 'Save functional requirement').click();
  await button(other, 'Save functional requirement').click();
  await expect(other.getByRole('alert')).toContainText('changed in another editor');
  await expect(field(other, 'Title')).toHaveValue('Unsaved change');
  await button(other, 'Cancel').click();
  await expect(other.getByRole('heading', { name: 'New title' })).toBeVisible();
  await button(other, 'Edit').click();
  await field(other, 'Title').fill('From the second screen');
  await button(other, 'Save functional requirement').click();
  await expect(panel.getByRole('heading', { name: 'From the second screen' })).toBeVisible();
  await popup.close();
});

test('a DSL error only goes to an enabled assistant on request and preserves an existing chat draft', async ({ page }) => {
  let body;
  await page.route('https://api.openai.com/v1/responses', async route => {
    body = JSON.stringify(route.request().postDataJSON());
    await route.fulfill({ json: { output: [{ type: 'message', role: 'assistant', content: [
      { type: 'output_text', text: 'Restore the missing System declaration.' },
    ] }] } });
  });
  const studio = await openStudio(page);
  await openMenu(studio);
  const toggle = field(studio, 'Enable AI assistant for this project');
  await toggle.uncheck();
  await button(studio, 'Model DSL').click();
  await field(studio, 'Model DSL source').fill('broken source sk-test-private-key');
  await button(studio, 'Apply DSL model').click();
  await expect(button(studio, 'Ask assistant to fix')).toBeHidden();
  await openMenu(studio);
  await toggle.check();
  await closeMenu(studio);
  await button(studio, 'Open ThinkMate chat').click();
  const chat = studio.getByRole('region', { name: 'ThinkMate', exact: true });
  await button(chat, 'ThinkMate options').click();
  const dialog = page.getByRole('dialog', { name: 'ThinkMate options' });
  await field(dialog, 'API key').fill('private-test-credential');
  await button(dialog, 'Use key').click();
  await expect(button(dialog, 'Lock key')).toBeVisible();
  await button(dialog, 'Done').click();
  await field(chat, 'Message').fill('Question in progress');
  await button(chat, 'Minimize chat').click();
  expect(body).toBeUndefined();
  await button(studio, 'Ask assistant to fix').click();
  await expect(chat).toContainText('Restore the missing System declaration.');
  await expect(field(chat, 'Message')).toHaveValue('Question in progress');
  await expect(chat).toContainText(/cause.*fix.*check/i);
  expect(body).toContain('broken source');
  expect(body).not.toContain('sk-test-private-key');
  expect(body).not.toContain('private-test-credential');
});

// An empty field's hint defines the field (js/architecture-studio/field-definitions.mjs). It is never a sample value,
// which reads as a default and ties the form to one domain.
test('the empty fields of the requirement and scenario forms say what belongs in them, not an example', async ({ page }) => {
  const { fieldDefinitions } = await import('../js/architecture-studio/field-definitions.mjs');
  const studio = await openStudio(page);
  await chooseView(studio, 'Requirements');
  const panel = requirements(studio);
  const hint = name => field(panel, name).getAttribute('placeholder');

  await button(panel, '+ Functional requirement').click();
  expect(await hint('Title')).toBe(fieldDefinitions.requirement.title);
  await field(panel, 'Requirement format').selectOption({ label: 'User story' });
  expect(await hint('Title')).toBe(fieldDefinitions.requirement.titleOfStory);
  expect(await hint('As a')).toBe(fieldDefinitions.story.asA);
  expect(await hint('I want')).toBe(fieldDefinitions.story.iWant);
  expect(await hint('So that')).toBe(fieldDefinitions.story.soThat);
  await button(panel, 'Add criterion').click();
  expect(await hint('Given')).toBe(fieldDefinitions.criterion.given);
  expect(await hint('When')).toBe(fieldDefinitions.criterion.when);
  expect(await hint('Then')).toBe(fieldDefinitions.criterion.then);
  // Every hint the form shows is one of the definitions: none was written beside the table.
  const known = new Set(Object.values(fieldDefinitions).flatMap(group => Object.values(group)));
  const shown = () => panel.locator('input[placeholder]:visible, textarea[placeholder]:visible')
    .evaluateAll(controls => controls.map(control => control.placeholder).filter(Boolean));
  for (const text of await shown()) expect(known, `"${text}" is a definition`).toContain(text);

  await button(panel, 'Cancel').click();
  await button(panel, '+ Quality attribute scenario').click();
  expect(await hint('Title')).toBe(fieldDefinitions.scenario.title);
  expect(await hint('Quality attribute')).toBe(fieldDefinitions.scenario.quality);
  expect(await hint('Source of stimulus')).toBe(fieldDefinitions.scenario.source);
  expect(await hint('Stimulus')).toBe(fieldDefinitions.scenario.stimulus);
  expect(await hint('Environment')).toBe(fieldDefinitions.scenario.environment);
  expect(await hint('Affected artifact')).toBe(fieldDefinitions.scenario.artifact);
  expect(await hint('Expected response')).toBe(fieldDefinitions.scenario.response);
  for (const text of await shown()) expect(known, `"${text}" is a definition`).toContain(text);
});

test('a user story combines structured criteria and rich free text across reload, edits and undo', async ({ page }) => {
  const studio = await openStudio(page);
  await chooseView(studio, 'Requirements');
  const panel = requirements(studio);
  await button(panel, '+ Functional requirement').click();
  await field(panel, 'Title').fill('Retrieve a frame');
  await field(panel, 'Requirement format').selectOption({ label: 'User story' });
  await field(panel, 'As a').fill('mission operator');
  await field(panel, 'I want').fill('to retrieve a frame');
  await field(panel, 'So that').fill('I can investigate a signal loss');
  await button(panel, 'Add criterion').click();
  await field(panel, 'Given').fill('an archived frame');
  await field(panel, 'When').fill('I search for its identifier');
  await field(panel, 'Then').fill('I see its timestamp');
  await button(panel, 'Add criterion').click();
  const other = panel.getByRole('group', { name: 'Criterion 2', exact: true });
  await field(other, 'Criterion format').selectOption({ label: 'Free text' });
  const prose = other.getByRole('textbox', { name: 'Acceptance criterion' });
  await prose.fill('Explain missing frames.');
  await prose.selectText();
  await prose.press('Control+i');
  await prose.press('Meta+u');
  await a11yCheckpoint(page, 'Writing a user story with two kinds of acceptance criteria', { feature: 'architecture-studio', include: '[data-architecture-studio]' });
  await button(panel, 'Save functional requirement').click();
  await expect(panel).toContainText('As a mission operator, I want to retrieve a frame so that I can investigate a signal loss.');
  await page.reload();
  await chooseView(studio, 'Requirements');
  await expect(panel.getByText('Explain missing frames.', { exact: true })).toHaveCSS('font-style', 'italic');
  await expect(panel.locator('u').filter({ hasText: 'Explain missing frames.' })).toBeVisible();
  await expect(panel.getByText('I see its timestamp', { exact: true })).toBeVisible();
  await button(panel, 'Edit').click();
  await expect(panel.getByRole('textbox', { name: 'When', exact: true })).toHaveValue('I search for its identifier');
  await expect(field(panel, 'So that')).toHaveValue('I can investigate a signal loss');
  const format = field(panel, 'Requirement format');
  await format.selectOption({ label: 'Free text' });
  await expect(panel.getByRole('textbox', { name: 'Description' })).toHaveText(
    'As a mission operator, I want to retrieve a frame so that I can investigate a signal loss.');
  await format.selectOption({ label: 'User story' });
  const first = panel.getByRole('group', { name: 'Criterion 1', exact: true });
  await field(first, 'Criterion format').selectOption({ label: 'Free text' });
  await expect(first.getByRole('textbox', { name: 'Acceptance criterion' })).toHaveText(
    'Given an archived frame When I search for its identifier Then I see its timestamp');
  await button(panel, 'Remove criterion 1').click();
  await button(panel, 'Save functional requirement').click();
  await expect(panel).not.toContainText('I see its timestamp');
  await expect(panel).toContainText('Explain missing frames.');
  await button(studio, 'Undo').click();
  await expect(panel).toContainText('I see its timestamp');
  await page.setViewportSize({ width: 320, height: 720 });
  await expect(panel.getByText('I see its timestamp', { exact: true })).toBeVisible();
  expect(await panel.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
});

test('assistant-created stories are reviewed as formatted requirements and can be accepted without a second proposal', async ({ page }) => {
  const tool = (name, args) => ({ type: 'function_call', name, arguments: JSON.stringify(args), call_id: name });
  const output = [
    tool('edit_requirements', {
      designId: 'baseline', requirements: [{
        id: 'FR-1', title: 'Receive telemetry', story: { asA: 'mission operator', iWant: 'to see telemetry', soThat: 'I can spot anomalies' },
        markdown: '## Frame status\n\n- **Show** a timestamp.',
        criteria: [{ id: 'Timestamp', given: 'an incoming frame', when: 'it arrives', then: 'the timestamp is visible' }],
      }, { id: 'FR-2', title: 'Transmit telemetry' }],
    }),
    tool('propose_design', { designId: 'candidate-1', reason: 'Review two user goals.' }),
    { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'I drafted two requirements.' }] },
  ];
  await page.route('https://api.openai.com/v1/responses', route => route.fulfill({ json: { output: [output.shift()] } }));
  const studio = await openStudio(page);
  await newDesign(studio);
  await openMenu(studio);
  await field(studio, 'Enable AI assistant for this project').check();
  await closeMenu(studio);
  await chooseView(studio, 'Requirements');
  const panel = requirements(studio);
  await button(panel, 'Draft with assistant').click();
  const chat = studio.getByRole('region', { name: 'ThinkMate', exact: true });
  await expect(field(chat, 'Message')).toHaveValue(/one user story.*linked.*scenario.*assumption to check/i);
  await button(chat, 'ThinkMate options').click();
  const dialog = page.getByRole('dialog', { name: 'ThinkMate options' });
  await field(dialog, 'API key').fill('private-test-credential');
  await button(dialog, 'Use key').click();
  await expect(button(dialog, 'Lock key')).toBeVisible();
  await button(dialog, 'Done').click();
  await field(chat, 'Message').fill('Write requirements for the ground station.');
  await button(chat, 'Send message').click();
  await expect(chat).toContainText('I drafted two requirements.');
  await button(chat, 'Review changes').click();
  const review = studio.getByRole('region', { name: 'Review proposed changes', exact: true });
  await expect(review.getByRole('heading', { name: 'Frame status' })).toBeVisible();
  await expect(review.getByText('the timestamp is visible', { exact: true })).toBeVisible();
  await button(review, 'Accept change').click();
  await button(review, 'Reject change').click();
  await button(review, 'Apply accepted changes').click();
  await expect(panel.getByRole('heading', { name: 'Receive telemetry' })).toBeVisible();
  await expect(panel).not.toContainText('Transmit telemetry');
  await button(chat, 'Minimize chat').click();
  await button(panel, 'Suggest scenarios').click();
  await expect(field(chat, 'Message')).toHaveValue(/FR-1.*one measurable.*scenario.*choose a target/i);
  await button(chat, 'Minimize chat').click();
  await button(panel, 'Edit').click();
  await expect(field(panel, 'As a')).toHaveValue('mission operator');
  await expect(panel.getByRole('textbox', { name: 'Description' })).toContainText('Show a timestamp.');
  await expect(field(panel, 'Then')).toHaveValue('the timestamp is visible');
});
