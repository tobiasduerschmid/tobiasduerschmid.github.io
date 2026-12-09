// Behavior as sentences (type-first flow, spec section 3): a component type's rules read and edit as sentences in
// Properties, in the Components view and in a component's Properties, and every edit is one undoable change of the same
// records the type's diagram shows.
const { test, expect } = require('@playwright/test');
const studioFiles = require('./helpers/architecture-studio-files');
const {
  chooseView, loadExample, openMenu, openStudio, showProperties, viewButton, studioAudit, typeCard, useDarkMode,
} = require('./helpers/architecture-studio');
const { a11yCheckpoint } = require('./a11y-helpers');

const audit = studioAudit;
const button = (area, name) => area.getByRole('button', { name, exact: typeof name === 'string' });
const canvas = studio => studio.getByRole('region', { name: 'Diagram canvas', exact: true });
const properties = studio => studio.getByRole('region', { name: 'Properties', exact: true });
const group = (area, name) => area.getByRole('group', { name, exact: true });
const rule = (area, input) => group(area, `Rule for ${input}`);
const field = (area, label) => area.getByLabel(label, { exact: true });
const sends = area => area.getByRole('list', { name: 'then sends', exact: true });
const card = typeCard;
const focusedIsInside = area => area.evaluate(element => element.contains(element.ownerDocument.activeElement));

/**
 * The relay example with three more things to edit: a second output on Decoder (`trace`), and two types that no
 * component uses yet, Breaker (a guarded rule that changes state and schedules a timer, and a routed output) and
 * Spare (one rule).
 */
async function rulesDesign() {
  const { studioExamples } = await import('../js/architecture-studio/examples.mjs');
  const model = structuredClone(studioExamples.find(item => item.id === 'relay').model);
  model.title = 'Relay with rules to edit';
  model.types.find(type => type.id === 'Decoder').outputs.push({ id: 'trace', event: 'Frame' });
  model.types.push({
    id: 'Breaker', states: ['Closed', 'Open'], initialState: 'Closed',
    inputs: [{ id: 'place', event: 'Order' }, { id: 'retry', event: 'Order' }],
    outputs: [{ id: 'charge', event: 'Order' }, { id: 'route', event: 'Order' }],
    handlers: [
      { input: 'place', state: 'Open', requestClass: 'stage', outcomes: [{
        probability: 1, durationMs: 50, emit: ['charge'], nextState: 'Closed', timers: [{ input: 'retry', delayMs: 500 }],
      }] },
      { input: 'retry', outcomes: [{ probability: 1, durationMs: 5, emit: ['route'] }] },
    ],
    routes: [{ output: 'route', policy: 'least-outstanding' }],
  }, {
    id: 'Spare', inputs: [{ id: 'take', event: 'Item' }], outputs: [{ id: 'given', event: 'Item' }],
    handlers: [{ input: 'take', outcomes: [{ probability: 1, durationMs: 15, emit: ['given'] }] }],
  });
  return model;
}

async function openDesign(page, model) {
  const studio = await openStudio(page);
  await openMenu(studio);
  await studio.getByLabel('Open DSL design', { exact: true }).setInputFiles(await studioFiles.file(model, 'rules.arch'));
  await expect(studio.getByRole('heading', { name: model.title, exact: true })).toBeVisible();
  return studio;
}

/** Open the Components view and select the type's card; returns the Properties region. */
async function selectType(studio, type) {
  await chooseView(studio, 'Components');
  await button(canvas(studio), type).click();
  const region = properties(studio);
  await expect(group(region, `Behavior of ${type}`)).toBeVisible();
  return region;
}

/** Set a number field of the sentence and commit it with Enter. */
async function enter(control, value) {
  await control.fill(String(value));
  await control.press('Enter');
}

test('a type’s behavior reads as a sentence', async ({ page }) => {
  const studio = await openStudio(page);
  const decode = rule(await selectType(studio, 'Decoder'), 'decode');
  await expect(field(decode, 'When')).toHaveValue('decode');
  await expect(field(decode, 'When').getByRole('option', { name: 'decode : Frame', exact: true })).toHaveCount(1);
  await expect(decode.getByText('arrives', { exact: true })).toBeVisible();
  await expect(field(decode, 'it works for')).toHaveValue('820');
  await expect(sends(decode).getByRole('listitem')).toHaveCount(1);
  await expect(sends(decode).getByText('decoded', { exact: true })).toBeVisible();
  await expect(button(decode, 'Remove decoded')).toBeVisible();
});

test('changing the time changes the card, and one Undo restores it', async ({ page }) => {
  const studio = await openStudio(page);
  const decode = rule(await selectType(studio, 'Decoder'), 'decode');
  await enter(field(decode, 'it works for'), 400);
  await expect(card(studio, 'Decoder').getByText('decode → 400 ms → decoded', { exact: true })).toBeVisible();
  await expect(field(decode, 'it works for'), 'focus stays on the field that was used').toBeFocused();
  await button(studio, 'Undo').click();
  await expect(field(decode, 'it works for')).toHaveValue('820');
  await expect(card(studio, 'Decoder').getByText('decode → 820 ms → decoded', { exact: true })).toBeVisible();
});

test('an output can be added and removed, and the port stays', async ({ page }) => {
  const studio = await openDesign(page, await rulesDesign());
  const region = await selectType(studio, 'Decoder');
  const decode = rule(region, 'decode');
  await field(decode, 'Add output').selectOption({ label: 'trace : Frame' });
  await expect(sends(decode).getByRole('listitem')).toHaveCount(2);
  await expect(card(studio, 'Decoder').getByText('decode → 820 ms → decoded, trace', { exact: true })).toBeVisible();
  await expect(field(decode, 'Add output')).toBeFocused();

  await button(decode, 'Remove trace').click();
  await expect(sends(decode).getByRole('listitem')).toHaveCount(1);
  await expect(card(studio, 'Decoder').getByText('decode → 820 ms → decoded', { exact: true })).toBeVisible();
  await region.getByText('Ports (3)', { exact: true }).click();
  await expect(group(region, 'Output port trace')).toBeVisible();
});

test('New output… creates the port and sends on it', async ({ page }) => {
  const studio = await openStudio(page);
  const region = await selectType(studio, 'Decoder');
  const decode = rule(region, 'decode');
  await field(decode, 'Add output').selectOption({ label: 'New output…' });
  const added = group(decode, 'New output');
  await expect(field(added, 'Port ID')).toBeFocused();
  await expect(field(added, 'Event type'), 'the event type starts as the input’s').toHaveValue('Frame');
  await field(added, 'Port ID').fill('logged');
  await field(added, 'Event type').fill('Log');
  await button(added, 'Add output').click();
  await expect(sends(decode).getByText('logged', { exact: true })).toBeVisible();
  await region.getByText('Ports (3)', { exact: true }).click();
  await expect(group(region, 'Output port logged')).toBeVisible();
});

test('Cancel closes New output… without a change', async ({ page }) => {
  const studio = await openStudio(page);
  const decode = rule(await selectType(studio, 'Decoder'), 'decode');
  await field(decode, 'Add output').selectOption({ label: 'New output…' });
  await button(group(decode, 'New output'), 'Cancel').click();
  await expect(group(decode, 'New output')).toHaveCount(0);
  await expect(field(decode, 'Add output')).toBeFocused();
  await expect(field(decode, 'Add output')).toHaveValue('');
  await expect(button(studio, 'Undo')).toHaveAttribute('aria-disabled', 'true');
});

test('a rule can get a second outcome and lose it again', async ({ page }) => {
  const studio = await openStudio(page);
  const decode = rule(await selectType(studio, 'Decoder'), 'decode');
  await button(decode, 'Add another possible outcome').click();
  const [first, second] = [group(decode, 'Outcome 1'), group(decode, 'Outcome 2')];
  await expect(field(first, 'In')).toHaveValue('50');
  await expect(field(second, 'In')).toHaveValue('50');
  await expect(field(second, 'it works for'), 'the new outcome takes the first one’s time').toHaveValue('820');
  await expect(card(studio, 'Decoder').getByText('decode → 2 outcomes, mean 820 ms', { exact: true })).toBeVisible();

  await enter(field(first, 'In'), 70);
  await expect(field(second, 'In')).toHaveValue('30');

  await button(second, 'Remove outcome').click();
  await expect(decode.getByRole('group', { name: /^Outcome / })).toHaveCount(0);
  await expect(field(decode, 'it works for')).toHaveValue('820');
  await expect(button(decode, 'Add another possible outcome')).toBeFocused();
});

test('Add what it receives adds a port and its rule in one step', async ({ page }) => {
  const studio = await openStudio(page);
  const region = await selectType(studio, 'Decoder');
  await button(region, 'Add what it receives').click();
  const added = group(region, 'New input');
  await expect(field(added, 'Port ID')).toBeFocused();
  await field(added, 'Port ID').fill('tick');
  await field(added, 'Event type').fill('Tick');
  await button(added, 'Add input').press('Enter');

  const tick = rule(region, 'tick');
  await expect(field(tick, 'it works for')).toBeFocused();
  await expect(field(tick, 'it works for')).toHaveValue('10');
  await expect(sends(tick).getByRole('listitem')).toHaveCount(0);
  await expect(card(studio, 'Decoder').getByText('tick → 10 ms → nothing', { exact: true })).toBeVisible();

  await button(studio, 'Undo').click();
  await expect(rule(region, 'tick')).toHaveCount(0);
  await expect(card(studio, 'Decoder').getByText('tick : Tick', { exact: true }), 'the port went with the rule').toHaveCount(0);
});

test('Remove rule is refused while a connector uses its port, and removes rule and port otherwise', async ({ page }) => {
  const studio = await openDesign(page, await rulesDesign());
  const decoder = await selectType(studio, 'Decoder');
  await button(rule(decoder, 'decode'), 'Remove rule').click();
  await expect(studio.getByRole('alert')).toContainText('dispatch1');
  await expect(rule(decoder, 'decode')).toBeVisible();
  await expect(button(rule(decoder, 'decode'), 'Remove rule'), 'focus stays on the control used').toBeFocused();

  await button(canvas(studio), 'Spare').click();
  const spare = properties(studio);
  await button(rule(spare, 'take'), 'Remove rule').click();
  await expect(rule(spare, 'take')).toHaveCount(0);
  await expect(spare.getByText('This type receives nothing yet.', { exact: true })).toBeVisible();
  await expect(spare.getByText('Ports (1)', { exact: true })).toBeVisible();
});

test('what the sentence form cannot edit is still shown, and Edit in diagram selects it there', async ({ page }) => {
  const studio = await openDesign(page, await rulesDesign());
  const region = await selectType(studio, 'Breaker');
  const place = rule(region, 'place, state = Open, request class = stage');
  for (const clause of ['only in state Open', 'only for request class stage', 'then becomes Closed', 'then schedules retry after 500 ms']) {
    await expect(place.getByText(clause, { exact: true })).toBeVisible();
  }
  const retry = rule(region, 'retry');
  await expect(retry.getByText('route is routed by least-outstanding', { exact: true })).toBeVisible();
  await expect(button(place, 'Edit in diagram')).toHaveCount(4);

  await button(retry, 'Edit in diagram').click();
  await expect(studio.getByRole('heading', { name: 'Breaker behavior', exact: true })).toBeVisible();
  await expect(studio.getByRole('heading', { name: 'Route route', exact: true })).toBeVisible();
  await button(studio.getByRole('navigation', { name: 'Scope', exact: true }), 'Back to Components').click();

  await button(canvas(studio), 'Breaker').click();
  await button(place, 'Edit in diagram').first().click();
  await expect(studio.getByRole('heading', { name: 'Handle place', exact: true })).toBeVisible();
  await button(studio.getByRole('navigation', { name: 'Scope', exact: true }), 'Back to Components').click();

  await button(canvas(studio), 'Breaker').click();
  await button(place, 'Edit in diagram').last().click();
  await expect(studio.getByRole('heading', { name: 'Outcome 1', exact: true })).toBeVisible();
  await expect(field(properties(studio), 'Service time (ms)')).toHaveValue('50');
});

test('editing one field keeps the clauses it cannot edit', async ({ page }) => {
  const studio = await openDesign(page, await rulesDesign());
  const region = await selectType(studio, 'Breaker');
  const place = rule(region, 'place, state = Open, request class = stage');
  await enter(field(place, 'it works for'), 75);
  for (const clause of ['only in state Open', 'only for request class stage', 'then becomes Closed', 'then schedules retry after 500 ms']) {
    await expect(place.getByText(clause, { exact: true })).toBeVisible();
  }
  await expect(field(place, 'it works for')).toHaveValue('75');
});

test('a monitoring rule is read-only', async ({ page }) => {
  const studio = await openStudio(page);
  await loadExample(studio, 'watched-worker', 'Watched worker · ping/echo and restart');
  const region = await selectType(studio, 'Worker');
  const ping = rule(region, 'ping');
  await expect(ping.getByText('monitoring', { exact: true })).toBeVisible();
  await expect(ping.getByText('Managed by its watchdog. Edit it in Availability.', { exact: true })).toBeVisible();
  await expect(ping.getByRole('button')).toHaveCount(0);
  await expect(ping.getByRole('combobox')).toHaveCount(0);
  await expect(ping.getByRole('spinbutton')).toHaveCount(0);
  const receive = rule(region, 'receive');
  await expect(field(receive, 'it works for')).toBeEditable();
  await expect(field(receive, 'Add output').getByRole('option', { name: /^echo/ }), 'a monitoring output is not offered').toHaveCount(0);
});

test('the sentence form and the diagram are one model', async ({ page }) => {
  const studio = await openStudio(page);
  const region = await selectType(studio, 'Decoder');
  await enter(field(rule(region, 'decode'), 'it works for'), 400);
  await button(region, 'Open as diagram').click();
  await expect(studio.getByRole('heading', { name: 'Decoder behavior', exact: true })).toBeVisible();
  await button(canvas(studio), 'Outcome 1').click();
  const time = field(properties(studio), 'Service time (ms)');
  await expect(time).toHaveValue('400');
  await time.fill('300');
  await time.press('Enter');
  await expect(canvas(studio).getByText(/\b300 ms\b/).first()).toBeVisible();
  await button(studio.getByRole('navigation', { name: 'Scope', exact: true }), 'Back to Components').click();
  await button(canvas(studio), 'Decoder').click();
  await expect(field(rule(properties(studio), 'decode'), 'it works for')).toHaveValue('300');
});

test('Place in Architecture adds a component of the type and shows it', async ({ page }) => {
  const studio = await openDesign(page, await rulesDesign());
  const region = await selectType(studio, 'Spare');
  await button(region, 'Place in Architecture').click();
  await expect(viewButton(studio, 'Architecture')).toHaveAttribute('aria-pressed', 'true');
  await expect(field(properties(studio), 'Component type')).toHaveValue('Spare');
  await expect(group(properties(studio), 'Behavior of Spare')).toContainText('Only this component uses type Spare.');
});

test('a component’s Properties show the same rules', async ({ page }) => {
  const studio = await openStudio(page);
  await button(canvas(studio), 'decoder1').click();
  const behavior = group(properties(studio), 'Behavior of Decoder');
  await expect(rule(behavior, 'decode')).toBeVisible();
  await expect(behavior).toContainText('Shared by 4 components of type Decoder.');
  await expect(properties(studio).getByLabel('Processing time for decode (ms)')).toHaveCount(0);
  await expect(button(behavior, 'Open as diagram'), 'the type actions belong to the Components view').toHaveCount(0);
  await enter(field(rule(behavior, 'decode'), 'it works for'), 500);
  await expect(field(rule(behavior, 'decode'), 'it works for')).toHaveValue('500');
  await chooseView(studio, 'Components');
  await expect(card(studio, 'Decoder').getByText('decode → 500 ms → decoded', { exact: true })).toBeVisible();
});

test('one rule can be edited from the keyboard alone, and focus never falls to the page', async ({ page }) => {
  const studio = await openDesign(page, await rulesDesign());
  const decode = rule(await selectType(studio, 'Decoder'), 'decode');
  const keepsFocus = async step => expect(await focusedIsInside(decode), `focus stays in the rule after ${step}`).toBe(true);

  await field(decode, 'When').focus();
  await page.keyboard.press('Tab');
  await expect(field(decode, 'it works for')).toBeFocused();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.type('600');
  await page.keyboard.press('Enter');
  await expect(field(decode, 'it works for')).toHaveValue('600');
  await keepsFocus('changing the time');

  await page.keyboard.press('Tab');
  await expect(button(decode, 'Remove decoded')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(field(decode, 'Add output')).toBeFocused();
  await field(decode, 'Add output').selectOption({ label: 'trace : Frame' });
  await expect(sends(decode).getByRole('listitem')).toHaveCount(2);
  await keepsFocus('adding an output');

  await page.keyboard.press('Tab');
  await expect(button(decode, 'Add another possible outcome')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(group(decode, 'Outcome 2')).toBeVisible();
  await keepsFocus('adding an outcome');
  await page.keyboard.press('Shift+Tab');
  await expect(button(group(decode, 'Outcome 2'), 'Remove outcome')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(group(decode, 'Outcome 2')).toHaveCount(0);
  await keepsFocus('removing an outcome');
});

test('a time typed and left with Tab is saved, and focus goes on to the next control', async ({ page }) => {
  const studio = await openStudio(page);
  const decode = rule(await selectType(studio, 'Decoder'), 'decode');
  await field(decode, 'it works for').fill('650');
  await page.keyboard.press('Tab');
  await expect(card(studio, 'Decoder').getByText('decode → 650 ms → decoded', { exact: true })).toBeVisible();
  await expect(button(decode, 'Remove decoded')).toBeFocused();
});

test('the rule list works in the phone Properties sheet at 320 CSS pixels', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const studio = await openStudio(page);
  await chooseView(studio, 'Components');
  await button(canvas(studio), 'Decoder').click();
  const sheet = await showProperties(studio);
  const behavior = group(sheet, 'Behavior of Decoder');
  await expect(rule(behavior, 'decode')).toBeVisible();
  const overflow = await sheet.evaluate(element => [element, ...element.querySelectorAll('*')]
    .filter(item => item.scrollWidth > item.clientWidth + 1 && ['auto', 'scroll'].includes(getComputedStyle(item).overflowX))
    .map(item => item.className || item.tagName));
  expect(overflow, 'nothing in the sheet scrolls sideways').toEqual([]);
  const [outer, inner] = [await sheet.boundingBox(), await behavior.boundingBox()];
  expect(inner.x + inner.width, 'the rule list fits the sheet').toBeLessThanOrEqual(outer.x + outer.width);
  const small = await behavior.evaluate(element => [...element.querySelectorAll('button, input, select, summary')]
    .filter(item => item.offsetParent)
    .map(item => ({ name: item.getAttribute('aria-label') ?? item.textContent.trim(), box: item.getBoundingClientRect() }))
    .filter(({ box }) => box.width < 24 || box.height < 24).map(({ name }) => name));
  expect(small, 'every control is at least 24 by 24').toEqual([]);
});

test('a type with clauses and several outcomes passes the accessibility checkpoint in light and dark mode', async ({ page }) => {
  const studio = await openDesign(page, await rulesDesign());
  const region = await selectType(studio, 'Breaker');
  await button(rule(region, 'retry'), 'Add another possible outcome').click();
  await expect(group(rule(region, 'retry'), 'Outcome 2')).toBeVisible();
  await region.getByText('Ports (4)', { exact: true }).click();
  await a11yCheckpoint(page, 'a type with clauses in Properties', audit);
  await useDarkMode(page);
  await a11yCheckpoint(page, 'a type with clauses in Properties, dark mode', audit);
});

test('a type with a monitoring rule passes the accessibility checkpoint in light and dark mode', async ({ page }) => {
  const studio = await openStudio(page);
  await loadExample(studio, 'watched-worker', 'Watched worker · ping/echo and restart');
  const region = await selectType(studio, 'Worker');
  await region.getByText('Ports (4)', { exact: true }).click();
  await a11yCheckpoint(page, 'a type with a monitoring rule in Properties', audit);
  await useDarkMode(page);
  await a11yCheckpoint(page, 'a type with a monitoring rule in Properties, dark mode', audit);
});

// Review round 1: New input… on When, fields left by a click elsewhere, a rename before a rule action, refusals and
// focus, keyboard-only selects, Escape, one undo step per action, monitoring kept read-only, and the tactics' target.

const undo = studio => button(studio, 'Undo');

test('New input… on When gives the rule a new port, and one Undo takes both back', async ({ page }) => {
  const studio = await openStudio(page);
  const region = await selectType(studio, 'Decoder');
  const decode = rule(region, 'decode');
  await field(decode, 'When').selectOption({ label: 'New input…' });
  const added = group(decode, 'New input');
  await expect(field(added, 'Port ID')).toBeFocused();
  await expect(field(added, 'Event type')).toHaveValue('Frame');
  await field(added, 'Port ID').fill('frame2');
  await button(added, 'Add input').click();

  const moved = rule(region, 'frame2');
  await expect(field(moved, 'When')).toHaveValue('frame2');
  await expect(field(moved, 'When')).toBeFocused();
  await expect(field(moved, 'it works for'), 'the rule keeps what it does').toHaveValue('820');
  await region.getByText('Ports (3)', { exact: true }).click();
  await expect(group(region, 'Input port decode'), 'the port it waited for stays').toBeVisible();

  await undo(studio).click();
  await expect(field(rule(region, 'decode'), 'When')).toHaveValue('decode');
  await expect(region.getByText('Ports (2)', { exact: true })).toBeVisible();
});

test('a time typed and left by clicking another element is kept, as one undo step', async ({ page }) => {
  const studio = await openStudio(page);
  await button(canvas(studio), 'decoder1').click();
  const time = () => field(rule(group(properties(studio), 'Behavior of Decoder'), 'decode'), 'it works for');
  await time().fill('333');
  await button(canvas(studio), 'receiver').click();
  await expect(properties(studio).getByRole('heading', { name: 'receiver', exact: true })).toBeVisible();
  await button(canvas(studio), 'decoder1').click();
  await expect(time()).toHaveValue('333');
  await undo(studio).click();
  await expect(time()).toHaveValue('820');

  await chooseView(studio, 'Components');
  await button(canvas(studio), 'Decoder').click();
  await time().fill('444');
  await button(canvas(studio), 'AlertReceiver').click();
  await expect(group(properties(studio), 'Behavior of AlertReceiver')).toBeVisible();
  await expect(card(studio, 'Decoder').getByText('decode → 444 ms → decoded', { exact: true })).toBeVisible();
});

test('a rule action right after an unapplied type rename acts on the renamed type, in two undo steps', async ({ page }) => {
  const studio = await openStudio(page);
  const region = await selectType(studio, 'Decoder');
  await field(region, 'Component type ID').fill('Decoder2');
  await button(rule(region, 'decode'), 'Add another possible outcome').click();
  const behavior = group(region, 'Behavior of Decoder2');
  await expect(group(rule(behavior, 'decode'), 'Outcome 2')).toBeVisible();
  await expect(studio.getByRole('alert'), 'no refusal').toHaveText(/^\s*$/);
  await undo(studio).click();
  await expect(rule(behavior, 'decode').getByRole('group', { name: /^Outcome / })).toHaveCount(0);
  await expect(behavior).toBeVisible();
  await undo(studio).click();
  await expect(button(canvas(studio), 'Decoder'), 'the second step undoes the rename').toBeVisible();
  await expect(button(canvas(studio), 'Decoder2')).toHaveCount(0);
});

test('a refused time or share says why, keeps the saved value, and keeps focus on the field used', async ({ page }) => {
  const studio = await openStudio(page);
  const decode = rule(await selectType(studio, 'Decoder'), 'decode');
  const time = field(decode, 'it works for');
  await time.fill('-5');
  await time.press('Enter');
  await expect(studio.getByRole('alert')).toContainText('Enter a processing time of 0 ms or more.');
  await expect(time).toHaveValue('820');
  await expect(time).toBeFocused();

  await time.fill('-5');
  await page.keyboard.press('Tab');
  await expect(studio.getByRole('alert')).toContainText('Enter a processing time of 0 ms or more.');
  await expect(time).toHaveValue('820');
  await expect(time, 'a refused commit on leaving the field brings focus back to it').toBeFocused();

  await button(decode, 'Add another possible outcome').click();
  const share = field(group(decode, 'Outcome 1'), 'In');
  await share.fill('150');
  await share.press('Enter');
  await expect(studio.getByRole('alert')).toContainText('Enter a share from 0 to 100 %.');
  await expect(share).toHaveValue('50');
  await expect(share).toBeFocused();
});

test('shares shown add up to 100', async ({ page }) => {
  const studio = await openStudio(page);
  const decode = rule(await selectType(studio, 'Decoder'), 'decode');
  await button(decode, 'Add another possible outcome').click();
  await enter(field(group(decode, 'Outcome 1'), 'In'), '70.555');
  await expect(field(group(decode, 'Outcome 1'), 'In')).toHaveValue('70.56');
  await expect(field(group(decode, 'Outcome 2'), 'In')).toHaveValue('29.44');
});

test('a keyboard choice in a select of the rule commits only on Enter, and New output… opens only then', async ({ page }) => {
  const studio = await openStudio(page);
  const decode = rule(await selectType(studio, 'Decoder'), 'decode');
  const add = field(decode, 'Add output');
  await add.focus();
  await page.keyboard.press('n');
  await expect(add, 'type-ahead moves to New output…').toHaveValue('+new');
  await expect(group(decode, 'New output'), 'choosing New output… by keyboard opens nothing yet').toBeHidden();
  await expect(undo(studio)).toHaveAttribute('aria-disabled', 'true');
  await page.keyboard.press('Enter');
  await expect(field(group(decode, 'New output'), 'Port ID'), 'Enter on New output… opens its fields').toBeFocused();
  await page.keyboard.press('Escape');
  await expect(add).toBeFocused();
  await expect(undo(studio)).toHaveAttribute('aria-disabled', 'true');
});

/** Choose with the keyboard in When and Add output (`key` moves to the option), and commit with Enter. */
async function keyboardChoicesCommitOnEnter(page, key) {
  const studio = await openDesign(page, await rulesDesign());
  const region = await selectType(studio, 'Decoder');
  const add = field(rule(region, 'decode'), 'Add output');
  await add.focus();
  await page.keyboard.press(key.output);
  await expect(add).toHaveValue('trace');
  await expect(sends(rule(region, 'decode')).getByRole('listitem')).toHaveCount(1);
  await expect(card(studio, 'Decoder').getByText('decode → 820 ms → decoded', { exact: true })).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(sends(rule(region, 'decode')).getByRole('listitem')).toHaveCount(2);
  await expect(card(studio, 'Decoder').getByText('decode → 820 ms → decoded, trace', { exact: true })).toBeVisible();

  await button(canvas(studio), 'Breaker').press('Enter');
  const when = field(rule(properties(studio), 'retry'), 'When');
  await when.focus();
  await page.keyboard.press(key.input);
  await expect(when).toHaveValue('place');
  await expect(card(studio, 'Breaker').getByText('retry → 5 ms → route', { exact: true }), 'a keyboard choice does not re-point the rule').toBeVisible();
  await page.keyboard.press('Enter');
  await expect(card(studio, 'Breaker').getByText('place → 5 ms → route', { exact: true })).toBeVisible();
}

test('typing in When and Add output commits only on Enter', async ({ page }) => {
  await keyboardChoicesCommitOnEnter(page, { output: 't', input: 'p' });
});

test('arrowing through When and Add output commits only on Enter', async ({ page }) => {
  // On macOS an arrow key opens a closed select's own popup instead of stepping through it; the type-ahead test above
  // covers macOS, and this one the native arrow keys elsewhere.
  test.skip(process.platform === 'darwin', 'macOS opens the select popup on an arrow key');
  await keyboardChoicesCommitOnEnter(page, { output: 'ArrowDown', input: 'ArrowUp' });
});

test('leaving a select after a keyboard choice commits it and focus goes on to the next control', async ({ page }) => {
  const studio = await openDesign(page, await rulesDesign());
  const decode = rule(await selectType(studio, 'Decoder'), 'decode');
  await field(decode, 'Add output').focus();
  await page.keyboard.press('t');
  await page.keyboard.press('Tab');
  await expect(sends(decode).getByRole('listitem')).toHaveCount(2);
  await expect(button(decode, 'Add another possible outcome')).toBeFocused();
});

test('a keyboard choice left by clicking another element is committed, and focus stays out of the list', async ({ page }) => {
  const studio = await openDesign(page, await rulesDesign());
  await selectType(studio, 'Decoder');
  await field(rule(properties(studio), 'decode'), 'Add output').focus();
  await page.keyboard.press('t');
  await button(canvas(studio), 'Receiver').click();
  await expect(group(properties(studio), 'Behavior of Receiver')).toBeVisible();
  await expect(card(studio, 'Decoder').getByText('decode → 820 ms → decoded, trace', { exact: true })).toBeVisible();
  expect(await focusedIsInside(group(properties(studio), 'Behavior of Receiver')), 'focus is not pulled into the list').toBe(false);
});

test('Escape closes an inline form without a change and returns focus to its opener', async ({ page }) => {
  const studio = await openStudio(page);
  const region = await selectType(studio, 'Decoder');
  await button(region, 'Add what it receives').click();
  await expect(field(group(region, 'New input'), 'Port ID')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(group(region, 'New input')).toBeHidden();
  await expect(button(region, 'Add what it receives')).toBeFocused();
  await expect(region.getByText('Ports (2)', { exact: true })).toBeVisible();
  await expect(undo(studio)).toHaveAttribute('aria-disabled', 'true');
  await expect(properties(studio), 'Escape inside Properties keeps the card open').toBeVisible();
});

test('every rule action is one undo step', async ({ page }) => {
  const studio = await openDesign(page, await rulesDesign());
  const region = await selectType(studio, 'Decoder');
  const decode = rule(region, 'decode');
  const chips = sends(decode).getByRole('listitem');
  const outcomes = decode.getByRole('group', { name: /^Outcome / });

  await field(decode, 'Add output').selectOption({ label: 'trace : Frame' });
  await expect(chips).toHaveCount(2);
  await undo(studio).click();
  await expect(chips).toHaveCount(1);

  await button(decode, 'Remove decoded').click();
  await expect(chips).toHaveCount(0);
  await undo(studio).click();
  await expect(chips).toHaveCount(1);

  await field(decode, 'Add output').selectOption({ label: 'New output…' });
  await field(group(decode, 'New output'), 'Port ID').fill('logged');
  await button(group(decode, 'New output'), 'Add output').click();
  await expect(chips).toHaveCount(2);
  await undo(studio).click();
  await expect(chips).toHaveCount(1);
  await expect(region.getByText('Ports (3)', { exact: true }), 'the new port went too').toBeVisible();

  await button(decode, 'Add another possible outcome').click();
  await expect(outcomes).toHaveCount(2);
  await enter(field(group(decode, 'Outcome 1'), 'In'), 80);
  await expect(field(group(decode, 'Outcome 2'), 'In')).toHaveValue('20');
  await undo(studio).click();
  await expect(field(group(decode, 'Outcome 2'), 'In')).toHaveValue('50');
  await button(group(decode, 'Outcome 2'), 'Remove outcome').click();
  await expect(outcomes).toHaveCount(0);
  await undo(studio).click();
  await expect(outcomes).toHaveCount(2);
  await undo(studio).click();
  await expect(outcomes).toHaveCount(0);
});

test('monitoring ports and rules stay read-only, and editing another rule keeps them', async ({ page }) => {
  const studio = await openStudio(page);
  await loadExample(studio, 'watched-worker', 'Watched worker · ping/echo and restart');
  const region = await selectType(studio, 'Worker');
  await region.getByText('Ports (4)', { exact: true }).click();
  for (const name of ['Input port ping', 'Output port echo']) {
    const port = group(region, name);
    await expect(port.getByText('monitoring', { exact: true })).toBeVisible();
    await expect(port.getByRole('textbox')).toHaveCount(0);
    await expect(port.getByRole('button')).toHaveCount(0);
  }
  await enter(field(rule(region, 'receive'), 'it works for'), 40);
  await expect(card(studio, 'Worker').getByText('receive → 40 ms → done', { exact: true })).toBeVisible();
  await expect(card(studio, 'Worker').getByText('ping → 0 ms → echo (monitoring)', { exact: true })).toBeVisible();
  await expect(rule(region, 'ping').getByText('monitoring', { exact: true })).toBeVisible();
});

test('a Heartbeat routine is listed read-only', async ({ page }) => {
  const { studioExamples } = await import('../js/architecture-studio/examples.mjs');
  const { diagramWatchWith } = await import('../js/architecture-studio/diagram-model.mjs');
  const relay = structuredClone(studioExamples.find(item => item.id === 'relay').model);
  const { model } = diagramWatchWith(relay, { kind: 'topology', concern: 'availability' }, { componentId: 'archive', choice: 'new:heartbeat' });
  model.title = 'Relay with a heartbeat';
  const studio = await openDesign(page, model);
  const region = await selectType(studio, 'Archive');
  const routine = group(region, 'Heartbeat on heartbeat');
  await expect(routine.getByText('monitoring', { exact: true })).toBeVisible();
  await expect(routine.getByText('Managed by its watchdog. Edit it in Availability.', { exact: true })).toBeVisible();
  await expect(routine.getByRole('button')).toHaveCount(0);
  await region.getByText('Ports (3)', { exact: true }).click();
  await expect(group(region, 'Output port heartbeat').getByRole('textbox')).toHaveCount(0);
});

test('a tactic about processing time puts focus in the selected component’s rule time', async ({ page }) => {
  const studio = await openStudio(page);
  await button(canvas(studio), 'decoder2').click();
  await openMenu(studio);
  await button(studio, 'Styles and tactics').click();
  await studio.getByText('Tactic catalog', { exact: true }).click();
  const tactic = studio.getByRole('listitem', { name: 'Bound execution times', exact: true });
  if (!await tactic.isVisible()) await studio.getByText(/^Control resource demand · \d+ tactics$/).click();
  await button(tactic, 'Show where to change it: Bound execution times').click();
  await expect(field(properties(studio), 'Instance ID')).toHaveValue('decoder2');
  await expect(field(rule(properties(studio), 'decode'), 'it works for')).toBeFocused();
});

/** An Enter that an input method uses to pick a candidate while it composes text, as the browser dispatches it. */
const composingEnter = control => control.dispatchEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true });

test('Enter during an input method\'s composition commits nothing', async ({ page }) => {
  const studio = await openDesign(page, await rulesDesign());
  const decode = rule(await selectType(studio, 'Decoder'), 'decode');
  const time = field(decode, 'it works for');
  await time.fill('400');
  await composingEnter(time);
  await expect(card(studio, 'Decoder').getByText('decode → 820 ms → decoded', { exact: true }), 'a time field').toBeVisible();
  await expect(undo(studio)).toHaveAttribute('aria-disabled', 'true');
  // Typed back, so leaving the field (which saves what it holds) saves nothing either.
  await time.fill('820');

  const add = field(decode, 'Add output');
  await add.focus();
  await page.keyboard.press('n');
  await page.keyboard.press('Enter');
  const portId = field(group(decode, 'New output'), 'Port ID');
  await expect(portId).toBeFocused();
  await composingEnter(portId);
  await expect(group(decode, 'New output'), 'the new port\'s fields stay open').toBeVisible();
  await page.keyboard.press('Escape');
  await expect(add).toBeFocused();

  await page.keyboard.press('t');
  await expect(add).toHaveValue('trace');
  await composingEnter(add);
  await expect(sends(decode).getByRole('listitem'), 'a select').toHaveCount(1);
  await expect(undo(studio)).toHaveAttribute('aria-disabled', 'true');
});

test('Escape after a keyboard choice in When, Add output or Kind puts the saved choice back', async ({ page }) => {
  const model = await rulesDesign();
  model.types.find(type => type.id === 'Decoder').responsibilities = [{ kind: 'does', text: 'decodes each frame' }];
  const studio = await openDesign(page, model);
  const region = await selectType(studio, 'Decoder');
  const choices = [
    [field(rule(region, 'decode'), 'When'), 'n', 'decode'],
    [field(rule(region, 'decode'), 'Add output'), 't', ''],
    [field(group(region, 'Responsibility 1'), 'Kind'), 'k', 'does'],
  ];
  for (const [select, key, saved] of choices) {
    await select.focus();
    await page.keyboard.press(key);
    await expect(select).not.toHaveValue(saved);
    await page.keyboard.press('Escape');
    await expect(select).toHaveValue(saved);
    await expect(undo(studio)).toHaveAttribute('aria-disabled', 'true');
    await expect(group(region, 'Behavior of Decoder'), 'Properties stay open').toBeVisible();
  }
});

test('a press the system cancels ends as a release, so a pending edit is still saved', async ({ page }) => {
  const studio = await openDesign(page, await rulesDesign());
  const decode = rule(await selectType(studio, 'Decoder'), 'decode');
  const time = field(decode, 'it works for');
  await time.fill('400');
  // A press in the list that the system takes over (a scroll), then focus leaves the field.
  await sends(decode).dispatchEvent('pointerdown', { bubbles: true });
  await page.evaluate(() => document.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true })));
  await time.evaluate(control => control.blur());
  await expect(card(studio, 'Decoder').getByText('decode → 400 ms → decoded', { exact: true })).toBeVisible();
});

test('a watchdog type’s behavior says that its Watch is its behavior, edited in Availability', async ({ page }) => {
  const studio = await openStudio(page);
  await loadExample(studio, 'watched-worker', 'Watched worker · ping/echo and restart');
  const behavior = group(await selectType(studio, 'PingEchoWatchdog'), 'Behavior of PingEchoWatchdog');
  await expect(behavior.getByText('Its Watch is its behavior. Edit it in Availability.', { exact: true })).toBeVisible();
});
