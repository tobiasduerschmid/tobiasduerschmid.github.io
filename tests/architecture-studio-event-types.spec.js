// Event types as a hierarchy in the editor (spec: Editing → Rules and the activity diagram; Semantics → compatibility):
// a rule is for a type and its subtypes, a rule for a more specific type is one action, a send states the type it
// sends as, the activity diagram reads that type, and a line takes a more specific output into a more general input.
const { test, expect } = require('@playwright/test');
const studioFiles = require('./helpers/architecture-studio-files');
const {
  chooseView, openMenu, openStudio, paletteTool, studioAudit, typeCard, useDarkMode,
} = require('./helpers/architecture-studio');
const { a11yCheckpoint } = require('./a11y-helpers');
const { replyTypesDesign } = require('../scripts/tests/helpers/architecture-studio-reply-types.js');

const button = (area, name) => area.getByRole('button', { name, exact: typeof name === 'string' });
const canvas = studio => studio.getByRole('region', { name: 'Diagram canvas', exact: true });
const properties = studio => studio.getByRole('region', { name: 'Properties', exact: true });
const group = (area, name) => area.getByRole('group', { name, exact: true });
const field = (area, label) => area.getByLabel(label, { exact: true });
const undo = studio => button(studio, 'Undo');
const typeChoice = rule => field(rule, 'and is of type');
const port = (studio, member, name, direction) => button(canvas(studio), new RegExp(`^${name} .+ ${direction} on ${member}$`));

/** The reply types design, with a second alarm to connect to. */
function design() {
  const model = replyTypesDesign();
  model.instances.push({ id: 'pager', type: 'Alarm', host: 'machine', queue: 8 });
  return model;
}

async function openDesign(page, model = design()) {
  const studio = await openStudio(page);
  await openMenu(studio);
  await studio.getByLabel('Open DSL design', { exact: true }).setInputFiles(await studioFiles.file(model, 'reply-types.arch'));
  await expect(studio.getByRole('heading', { name: model.title, exact: true })).toBeVisible();
  return studio;
}

async function selectType(studio, type) {
  await chooseView(studio, 'Components');
  await button(canvas(studio), type).click();
  const region = properties(studio);
  await expect(group(region, `Behavior of ${type}`)).toBeVisible();
  return region;
}

test('a rule handles Failed separately: choose the type, add a rule for a type, see the general rule read any other', async ({ page }) => {
  const studio = await openDesign(page);
  const region = await selectType(studio, 'Gateway');
  const general = group(region, 'Rule for result');
  await expect(typeChoice(general)).toHaveValue('');
  await expect(typeChoice(general).getByRole('option')).toHaveText(['any', 'Stored', 'Failed', 'TimedOut']);

  await button(general, 'Add rule for Stored').click();
  const added = group(region, 'Rule for result, is Stored');
  await expect(typeChoice(added), 'focus goes to the new rule’s type').toBeFocused();
  await expect(typeChoice(general).getByRole('option', { selected: true })).toHaveText('any other');
  await expect(typeCard(studio, 'Gateway').getByText('[is Stored] result → 10 ms → done', { exact: true })).toBeVisible();

  await typeChoice(added).selectOption('Failed');
  const failed = group(region, 'Rule for result, is Failed');
  await expect(typeChoice(failed)).toHaveValue('Failed');
  await expect(typeCard(studio, 'Gateway').getByText('[is Failed] result → 10 ms → done', { exact: true })).toBeVisible();
  await a11yCheckpoint(page, 'a rule for an event type in Properties', studioAudit);

  await undo(studio).click();
  await expect(group(region, 'Rule for result, is Stored'), 'one Undo puts the type back').toBeVisible();
});

test('a send as TimedOut: choose the type and see the activity diagram label Emits as TimedOut', async ({ page }) => {
  const studio = await openDesign(page);
  const region = await selectType(studio, 'Gateway');
  const sentAs = field(group(region, 'Rule for result'), 'Event type sent on done');
  await expect(sentAs.getByRole('option', { selected: true }), 'a Reply passes on unchanged by default').toHaveText('as received');
  await sentAs.selectOption({ label: 'as TimedOut' });
  await expect(sentAs).toHaveValue('TimedOut');
  await expect(sentAs).toBeFocused();
  await a11yCheckpoint(page, 'a send with an event type in Properties', studioAudit);

  await button(region, 'Open as diagram').click();
  await expect(studio.getByRole('heading', { name: 'Gateway behavior', exact: true })).toBeVisible();
  await expect(button(canvas(studio), 'Emits as TimedOut: Outcome 1.emit to done.emit')).toHaveText('Emits as TimedOut');
  await a11yCheckpoint(page, 'an activity diagram with a send as an event type', studioAudit);
});

test('connect a TimedOut output to a Failed input, and be refused the other way with the rule’s wording', async ({ page }) => {
  const studio = await openDesign(page);
  await chooseView(studio, 'Architecture');
  await port(studio, 'alarm', 'timeout', 'output').press('Enter');
  await port(studio, 'pager', 'failed', 'input').press('Enter');
  await expect(button(canvas(studio), /alarm\.timeout to pager\.failed/)).toBeVisible();

  // Started at the TimedOut input, a Failed output is too general.
  await port(studio, 'pager', 'late', 'input').press('Enter');
  await port(studio, 'alarm', 'raised', 'output').press('Enter');
  await expect(studio.getByText(/requires an output port for event type TimedOut or one of its subtypes\. alarm\.raised is an output port carrying Failed\./))
    .toBeVisible();
  await expect(button(canvas(studio), /alarm\.raised to pager\.late/)).toHaveCount(0);
});

test('keyboard: the type choice applies on Enter and Escape restores it', async ({ page }) => {
  const studio = await openDesign(page);
  const region = await selectType(studio, 'Gateway');
  const general = group(region, 'Rule for result');
  const choice = typeChoice(general);
  await choice.focus();
  await page.keyboard.press('f');
  await expect(choice).toHaveValue('Failed');
  await page.keyboard.press('Escape');
  await expect(choice).toHaveValue('');
  await expect(undo(studio)).toHaveAttribute('aria-disabled', 'true');

  await page.keyboard.press('f');
  await page.keyboard.press('Enter');
  await expect(typeChoice(group(region, 'Rule for result, is Failed'))).toBeFocused();
  await expect(typeCard(studio, 'Gateway').getByText('[is Failed] result → 10 ms → done', { exact: true })).toBeVisible();
});

test('the type choices pass the accessibility checkpoint in dark mode', async ({ page }) => {
  const studio = await openDesign(page);
  const region = await selectType(studio, 'Gateway');
  await button(group(region, 'Rule for result'), 'Add rule for Stored').click();
  await useDarkMode(page);
  await a11yCheckpoint(page, 'rules for event types in Properties, dark mode', studioAudit);
  await button(region, 'Open as diagram').click();
  await expect(studio.getByRole('heading', { name: 'Gateway behavior', exact: true })).toBeVisible();
  await a11yCheckpoint(page, 'an activity diagram with a rule for an event type, dark mode', studioAudit);
});

test('a design without event types shows no type choice', async ({ page }) => {
  const studio = await openStudio(page);
  const region = await selectType(studio, 'Decoder');
  const decode = group(region, 'Rule for decode');
  await expect(decode).toBeVisible();
  await expect(typeChoice(decode)).toHaveCount(0);
  await expect(field(decode, 'Event type sent on decoded')).toHaveCount(0);
  await expect(decode.getByRole('button', { name: /^Add rule for / })).toHaveCount(0);
});

// Event types in the Components view (spec: Editing → Components view): a card per declared type and parent, a
// generalization with a hollow triangle at the parent, and Properties that rename, re-parent and size a type.

const eventCard = (studio, type) => canvas(studio).locator('[data-diagram-node]')
  .filter({ has: studio.page().getByRole('button', { name: type, exact: true }) });
const generalization = (studio, child, parent) => button(canvas(studio), `Generalization: ${child} is a ${parent}`);

/** The reply types design with Gateway's rule for Failed, and Failed sized; Stored and Failed are Replies. */
function guardedDesign() {
  const model = design();
  const gateway = model.types.find(type => type.id === 'Gateway');
  gateway.handlers.push({ ...structuredClone(gateway.handlers[0]), event: 'Failed' });
  model.eventSizes = { Reply: 2000 };
  return model;
}

async function selectEventType(studio, type) {
  await chooseView(studio, 'Components');
  await button(canvas(studio), type).click();
  const region = properties(studio);
  await expect(field(region, 'Event type ID')).toHaveValue(type);
  return region;
}

test('add an event type, give it a parent, see the generalization, rename it and see the rule guard follow', async ({ page }) => {
  const studio = await openDesign(page, guardedDesign());
  await chooseView(studio, 'Components');
  await (await paletteTool(studio, 'Event type')).press('Enter');
  const region = properties(studio);
  await expect(field(region, 'Event type ID'), 'a new type is named first').toBeFocused();
  await expect(field(region, 'Event type ID')).toHaveValue('Event1');
  await expect(eventCard(studio, 'Event1').getByText('«signal»', { exact: true })).toBeVisible();

  await field(region, 'Add parent').selectOption('Failed');
  await expect(generalization(studio, 'Event1', 'Failed')).toBeAttached();
  await expect(group(region, 'Is a').getByRole('listitem')).toHaveText(['Failed×']);
  await expect(eventCard(studio, 'Event1').getByText('inherits 2,000 B from Failed', { exact: true })).toBeVisible();
  await a11yCheckpoint(page, 'an event type with a parent in Components', studioAudit);

  await button(canvas(studio), 'Failed').click();
  await field(region, 'Event type ID').fill('Fault');
  await expect(button(canvas(studio), 'Fault')).toBeVisible();
  await expect(generalization(studio, 'Event1', 'Fault'), 'the generalization follows').toBeAttached();
  await expect(typeCard(studio, 'Gateway').getByText('[is Fault] result → 10 ms → done', { exact: true }), 'the rule guard follows')
    .toBeVisible();
  await expect(typeCard(studio, 'Alarm').getByText('failed : Fault', { exact: true }), 'the ports follow').toBeVisible();
});

test('removing a used event type is refused and names what uses it', async ({ page }) => {
  const studio = await openDesign(page, guardedDesign());
  const region = await selectEventType(studio, 'TimedOut');
  await expect(group(region, 'Used by').getByRole('listitem'))
    .toHaveText(['port Alarm.late', 'port Alarm.timeout', 'a send of Store on reply']);
  await button(region, 'Remove event type').click();
  await expect(studio.getByText('TimedOut is still used by port Alarm.late, port Alarm.timeout, and a send of Store on reply. '
    + 'Change or remove these first.', { exact: true })).toBeVisible();
  await expect(button(canvas(studio), 'TimedOut')).toBeVisible();
});

test('removing a parent and then an unused event type', async ({ page }) => {
  const model = guardedDesign();
  model.eventTypes.push({ id: 'Unread', parents: ['Stored'] });
  const studio = await openDesign(page, model);
  const region = await selectEventType(studio, 'Unread');
  await button(group(region, 'Is a'), 'Remove parent Stored').click();
  await expect(generalization(studio, 'Unread', 'Stored')).toHaveCount(0);
  await expect(group(region, 'Is a').getByText('Unread has no parent: it is a root of the hierarchy.', { exact: true })).toBeVisible();
  await button(region, 'Remove event type').click();
  await expect(button(canvas(studio), 'Unread')).toHaveCount(0);
});

test('Add parent offers only the types that would not make a cycle', async ({ page }) => {
  const studio = await openDesign(page, guardedDesign());
  const region = await selectEventType(studio, 'Failed');
  await expect(field(region, 'Add parent').getByRole('option')).toHaveText(['Choose a type', 'Stored', 'Upload']);
});

test('the card’s description names its parents, size and users', async ({ page }) => {
  const studio = await openDesign(page, guardedDesign());
  await chooseView(studio, 'Components');
  await expect(button(canvas(studio), 'TimedOut')).toHaveAccessibleDescription(
    'Event type. Is a Failed. Payload inherits 2,000 B from Failed. Used by port Alarm.late, port Alarm.timeout, and a send of Store on reply.');
  await expect(eventCard(studio, 'Reply').getByText('2,000 B', { exact: true })).toBeVisible();
});

test('an existing example’s Components view shows no event type', async ({ page }) => {
  const studio = await openStudio(page);
  await chooseView(studio, 'Components');
  await expect(button(canvas(studio), 'Decoder')).toBeVisible();
  await expect(canvas(studio).getByText('«signal»', { exact: true })).toHaveCount(0);
  await expect(canvas(studio).getByRole('button', { name: /^Generalization: / })).toHaveCount(0);
});

test('the event type hierarchy passes the accessibility checkpoint in dark mode and prints in the light palette', async ({ page, baseURL }) => {
  await page.context().addCookies([{ name: 'dark-mode', value: 'true', url: baseURL }]);
  const studio = await openDesign(page, guardedDesign());
  await useDarkMode(page);
  await selectEventType(studio, 'TimedOut');
  await a11yCheckpoint(page, 'an event type selected in Components, dark mode', studioAudit);

  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('html')).not.toHaveClass(/\bdark-mode\b/);
  const summary = studio.getByRole('term').filter({ hasText: /^Event types$/ });
  await expect(summary).toBeVisible();
  await expect(studio.getByRole('definition').filter({ has: page.getByText('TimedOut is a Failed', { exact: true }) })).toBeVisible();
});
