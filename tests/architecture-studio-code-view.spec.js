// The Code view: a selected element opens as a code skeleton in place of the diagram, its names link to the code of
// other elements, and Back, Show in diagram and Copy return the student to where they were.
const { expect, test } = require('@playwright/test');
const studioFiles = require('./helpers/architecture-studio-files');
const { a11yCheckpoint } = require('./a11y-helpers');
const { chooseView, loadExample, openMenu, openStudio, viewButton, viewControl } = require('./helpers/architecture-studio');

const audit = { feature: 'architecture-studio', include: '[data-architecture-studio]' };
const button = (area, name) => area.getByRole('button', { name, exact: true });
const canvas = studio => studio.getByRole('region', { name: 'Diagram canvas', exact: true });
const properties = studio => studio.getByRole('region', { name: 'Properties', exact: true });
const codeHeading = studio => studio.getByRole('heading', { name: /^Code for / });
// The Code view's own Back, not the views panel's Back to the previous view.
const codeBack = studio => button(studio.getByRole('region', { name: /^Code\b/ }), 'Back');
const design = studio => studio.getByRole('region', { name: 'Your design', exact: true });
const focusedLines = studio => design(studio).locator('.studio-code-line.is-focus');
const decoder1Creation = 'decoder1 = platform.host("Compute").run(Decoder(), queue=16)';
const sketchNote = 'This code is a sketch for reading. It leaves out what handlers compute and everything the simulator '
  + 'assumes (times, probabilities, failures, the network), and it is not a complete program.';

test('a component opens as the line that creates it, and Back returns to it with the Code button focused', async ({ page }) => {
  const studio = await openStudio(page);
  await button(canvas(studio), 'decoder1').click();
  const code = button(properties(studio), 'Show component decoder1 as code');
  await expect(code).toHaveText('Code');
  await code.click();

  await expect(codeHeading(studio)).toBeFocused();
  await expect(codeHeading(studio)).toHaveText('Code for component decoder1');
  await expect(studio.getByText(sketchNote, { exact: true })).toBeVisible();
  await expect(studio.getByLabel('Language', { exact: true })).toHaveValue('python');
  await expect(focusedLines(studio).first()).toContainText(decoder1Creation);
  await expect(design(studio)).toContainText('def build_system(platform: Platform) -> None:');
  await expect(canvas(studio)).toBeHidden();
  await a11yCheckpoint(page, 'Architecture Studio code view', audit);

  await codeBack(studio).click();
  await expect(codeHeading(studio)).toHaveCount(0);
  await expect(button(canvas(studio), 'decoder1')).toHaveAttribute('aria-pressed', 'true');
  await expect(button(properties(studio), 'Show component decoder1 as code')).toBeFocused();
});

test('a name in the code leads to that element, and Back steps back through the links', async ({ page }) => {
  const studio = await openStudio(page);
  await chooseView(studio, 'Components');
  await button(canvas(studio), 'Decoder').click();
  await button(properties(studio), 'Show component type Decoder as code').click();
  await expect(codeHeading(studio)).toHaveText('Code for component type Decoder');

  // The accessible name starts with the visible name, so a speech user can say what they see.
  // The method an input port is bound to is named after the port, and leads to it.
  const method = design(studio).getByRole('link', { name: 'on_decode: Code for port Decoder.decode', exact: true });
  await expect(method).toHaveText('on_decode');
  await method.click();
  await expect(codeHeading(studio)).toHaveText('Code for port Decoder.decode');
  await expect(codeHeading(studio)).toBeFocused();
  // The element's own lines are marked in text, not only by the bar beside them.
  await expect(design(studio)).toContainText(/selected element starts\s*async def on_decode/);
  await expect(design(studio)).toContainText(/send\(frame\)\s*selected element ends/);
  await expect(design(studio).getByRole('link', { name: /Code for port Decoder\.decode$/ })).toHaveCount(0);

  await codeBack(studio).click();
  await expect(codeHeading(studio)).toHaveText('Code for component type Decoder');
  await expect(codeHeading(studio)).toBeFocused();
});

test('Show in diagram selects the element the code was opened for and moves focus to it', async ({ page }) => {
  const studio = await openStudio(page);
  await button(canvas(studio), 'decoder1').click();
  await button(properties(studio), 'Show component decoder1 as code').click();
  await button(studio, 'Show in diagram').click();
  await expect(codeHeading(studio)).toHaveCount(0);
  await expect(button(canvas(studio), 'decoder1')).toHaveAttribute('aria-pressed', 'true');
  await expect(button(canvas(studio), 'decoder1')).toBeFocused();
});

test('Copy puts the shown code on the clipboard and says so', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const studio = await openStudio(page);
  await button(canvas(studio), 'decoder1').click();
  await button(properties(studio), 'Show component decoder1 as code').click();
  await button(studio, 'Copy').click();
  await expect(studio.getByRole('status').filter({ hasText: 'Code copied.' })).toHaveText('Code copied.');
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain(decoder1Creation);
  expect(copied).not.toContain('selected element');
});

test('code a later undo removed says so, on the open step and on the Back stack', async ({ page }) => {
  const studio = await openStudio(page);
  await chooseView(studio, 'Components');
  await button(canvas(studio), 'Decoder').click();
  await button(properties(studio), 'Duplicate type').click();
  await expect(button(canvas(studio), 'DecoderCopy')).toBeFocused();
  await button(properties(studio), 'Show component type DecoderCopy as code').click();
  await design(studio).getByRole('link', { name: /Code for port DecoderCopy\.decode$/ }).click();
  await expect(codeHeading(studio)).toHaveText('Code for port DecoderCopy.decode');

  await button(studio, 'Undo').click();
  const gone = studio.getByText('This element is no longer in the design.', { exact: true });
  await expect(gone).toBeVisible();
  await expect(design(studio)).toHaveCount(0);
  await codeBack(studio).click();
  await expect(codeHeading(studio)).toHaveText('Code for component type DecoderCopy');
  await expect(gone).toBeVisible();
  await codeBack(studio).click();
  await expect(codeHeading(studio)).toHaveCount(0);
  await expect(canvas(studio)).toBeVisible();
});

test('a component an undo removed says it is gone instead of showing its type, and a redo brings its code back', async ({ page }) => {
  const studio = await openStudio(page);
  await button(canvas(studio), 'decoder1').click();
  await button(studio, 'Actions for decoder1').click();
  await studio.getByRole('menuitem', { name: 'Duplicate', exact: true }).click();
  await expect(button(canvas(studio), 'decoder1-copy1')).toBeFocused();
  await button(properties(studio), 'Show component decoder1-copy1 as code').click();
  await expect(codeHeading(studio)).toHaveText('Code for component decoder1-copy1');

  await button(studio, 'Undo').click();
  await expect(studio.getByText('This element is no longer in the design.', { exact: true })).toBeVisible();
  await expect(design(studio)).toHaveCount(0);

  await button(studio, 'Redo').click();
  await expect(focusedLines(studio).first()).toContainText('decoder1_copy1 = platform.host("Compute").run(Decoder(), queue=16)');
  await expect(studio.getByText('This element is no longer in the design.', { exact: true })).toHaveCount(0);
});

test('a long class has a Skip code link that moves focus past the code', async ({ page }) => {
  const studio = await openStudio(page);
  await loadExample(studio, 'greenhouse-control', 'Greenhouse · sampled feedback and edge telemetry');
  await chooseView(studio, 'Components');
  await button(canvas(studio), 'GrowingBed').click();
  await button(properties(studio), 'Show component type GrowingBed as code').click();
  const skip = studio.getByRole('link', { name: 'Skip code', exact: true });
  await skip.focus();
  await skip.press('Enter');
  await expect(studio.getByText('End of Your design.', { exact: true })).toBeFocused();
});

test('a host shows only the lines of the system that place components on it or bind them', async ({ page }) => {
  const studio = await openStudio(page);
  await chooseView(studio, 'Deployment');
  await button(canvas(studio), 'Compute').click();
  await button(properties(studio), 'Show host Compute as code').click();
  await expect(codeHeading(studio)).toHaveText('Code for host Compute');
  await expect(design(studio)).toContainText(decoder1Creation);
  await expect(design(studio)).toContainText('receiver.dispatch.connect(Dispatch, decoder1.on_decode)  # crosses Antenna to Compute');
  await expect(design(studio)).not.toContainText('forwarder = ');
  await expect(design(studio)).not.toContainText('archive-frame');
  await expect(design(studio)).not.toContainText('forwarder.save.connect');
});

test('a host with nothing placed on it still has a Code view, which says so', async ({ page }) => {
  const studio = await openStudio(page);
  await loadExample(studio, 'checkout', 'Checkout microservices');
  await chooseView(studio, 'Deployment');
  await button(canvas(studio), 'CheckoutHost2').click();
  await button(properties(studio), 'Show host CheckoutHost2 as code').click();
  await expect(codeHeading(studio)).toHaveText('Code for host CheckoutHost2');
  await expect(studio.getByText(sketchNote)).toBeVisible();
  await expect(design(studio)).toHaveText(/^\s*(selected element starts)?\s*# Nothing is placed on host CheckoutHost2\.\s*(selected element ends)?\s*$/);
  await button(studio, 'Show in diagram').click();
  await expect(button(canvas(studio), 'CheckoutHost2')).toHaveAttribute('aria-pressed', 'true');
});

test('Show element on a refused connector element change keeps the connector view on screen', async ({ page }) => {
  const studio = await openStudio(page);
  await loadExample(studio, 'notifications', 'Notification channel');
  await chooseView(studio, 'Components');
  await button(canvas(studio), 'Open NoticeChannel connector').click();
  await button(studio, 'Customize').click();
  await button(canvas(studio), 'Deliver · reject').click();
  await properties(studio).getByLabel('When the receiver is busy', { exact: true })
    .selectOption({ label: 'Wait until it can take the item' });
  await button(studio.getByRole('alert'), 'Wait and poll need a buffer to hold the item.').click();
  await expect(canvas(studio)).toBeVisible();
  await expect(button(canvas(studio), 'Deliver · reject')).toBeFocused();
});

test('printed, the names that lead to other elements keep AA contrast on the code block', async ({ page }) => {
  const studio = await openStudio(page);
  await chooseView(studio, 'Components');
  await button(canvas(studio), 'Decoder').click();
  await button(properties(studio), 'Show component type Decoder as code').click();
  // A port's view: the class around its method is not in focus, so its names sit on the plain code block.
  await design(studio).getByRole('link', { name: 'on_decode: Code for port Decoder.decode', exact: true }).click();
  await expect(codeHeading(studio)).toHaveText('Code for port Decoder.decode');
  await page.evaluate(() => document.documentElement.classList.add('dark-mode'));
  await page.emulateMedia({ media: 'print', colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveClass(/print-light-mode/);
  // Colors may still be in transition from the screen theme; measure once they are at rest.
  await page.evaluate(() => Promise.all(document.getAnimations().map(animation => animation.finished)));
  const ratios = await design(studio).getByRole('link').evaluateAll(links => {
    const parse = value => value.match(/[\d.]+/g).map(Number);
    const opaqueBackground = element => {
      for (let node = element; node; node = node.parentElement) {
        const [r, g, b, a = 1] = parse(getComputedStyle(node).backgroundColor);
        if (a > 0.95) return [r, g, b];
      }
      return [255, 255, 255];
    };
    const luminance = rgb => rgb.slice(0, 3).map(channel => {
      const c = channel / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    }).reduce((sum, c, index) => sum + c * [0.2126, 0.7152, 0.0722][index], 0);
    return links.map(link => {
      const [fore, back] = [luminance(parse(getComputedStyle(link).color)), luminance(opaqueBackground(link))];
      return (Math.max(fore, back) + 0.05) / (Math.min(fore, back) + 0.05);
    });
  });
  expect(ratios.length).toBeGreaterThan(0);
  for (const ratio of ratios) expect(ratio).toBeGreaterThanOrEqual(4.5);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 320, height: 720 } });

  test('the Actions menu opens the code, which scrolls inside its block while the page does not', async ({ page }) => {
    const studio = await openStudio(page);
    // The sticky Studio bar covers part of a phone screen, so this path uses the keyboard.
    await button(canvas(studio), 'decoder1').press('Enter');
    await button(studio, 'Actions for decoder1').press('Enter');
    await studio.getByRole('menuitem', { name: 'Show component decoder1 as code', exact: true }).press('Enter');
    await expect(focusedLines(studio).first()).toContainText(decoder1Creation);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await a11yCheckpoint(page, 'Architecture Studio code view on a phone', audit);
  });
});

const framework = (studio, name) => studio.getByRole('region', { name: `Framework: ${name}`, exact: true });

test('an attachment leads to its connector, on to the framework connector class, and down to an element', async ({ page }) => {
  const studio = await openStudio(page);
  await loadExample(studio, 'notifications', 'Notification channel');
  await canvas(studio).getByRole('button', { name: /publisher\.sent to notifications\.publish/ }).click();
  await button(properties(studio), 'Show attachment notifications#0 as code').click();
  await expect(focusedLines(studio)).toHaveText(['selected element starts notifications.publish.attach(publisher.sent) selected element ends']);

  await focusedLines(studio).getByRole('link', { name: 'notifications: Code for connector notifications', exact: true }).click();
  await expect(codeHeading(studio)).toHaveText('Code for connector notifications');
  await expect(design(studio)).toContainText(
    'notifications = PublishSubscribe(delay_ms=3).renamed(publisher="publish", subscriber="deliver")');

  await design(studio).getByRole('link', { name: 'PublishSubscribe: Code for framework class PublishSubscribe', exact: true }).click();
  await expect(codeHeading(studio)).toHaveText('Code for framework class PublishSubscribe');
  await expect(design(studio)).toHaveCount(0);
  await expect(framework(studio, 'PublishSubscribe')).toContainText('class PublishSubscribe(Connector):');
  await expect(framework(studio, 'PublishSubscribe')).not.toContainText('studio:');
  await expect(button(studio, 'Show in diagram')).toBeHidden();

  await framework(studio, 'PublishSubscribe').getByRole('link', { name: 'Distribute: Code for framework class Distribute', exact: true }).click();
  await expect(codeHeading(studio)).toHaveText('Code for framework class Distribute');
  await expect(framework(studio, 'Distribute')).toContainText('class Distribute:');
  await a11yCheckpoint(page, 'Architecture Studio code view of a framework class', audit);

  await codeBack(studio).click();
  await expect(codeHeading(studio)).toHaveText('Code for framework class PublishSubscribe');
});

test('a connector element shows its framework class with the design\'s values, inside its connector\'s composition', async ({ page }) => {
  const studio = await openStudio(page);
  await loadExample(studio, 'notifications', 'Notification channel');
  await chooseView(studio, 'Components');
  await button(canvas(studio), 'Open NoticeChannel connector').click();
  await canvas(studio).getByRole('button', { name: /^Transfer/ }).first().click();
  await button(properties(studio), 'Show connector element NoticeChannel.transfer as code').click();
  await expect(codeHeading(studio)).toHaveText('Code for connector element NoticeChannel.transfer');
  await expect(framework(studio, 'Transfer')).toHaveAccessibleDescription('Values in this design: delay_ms = 3.');
  await expect(framework(studio, 'Transfer')).toContainText('class Transfer:');
  const composition = framework(studio, 'PublishSubscribe');
  await expect(composition.locator('.studio-code-line.is-focus')).toHaveText(['selected element starts Transfer(), selected element ends']);
});

test('a role shows the attachments that use it and its role object in the framework connector class', async ({ page }) => {
  const studio = await openStudio(page);
  await loadExample(studio, 'notifications', 'Notification channel');
  await canvas(studio).getByRole('button', { name: /notifications\.deliver to console\.receive/ }).click();
  await button(properties(studio), 'Show attachment notifications#1 as code').click();
  await focusedLines(studio).getByRole('link', { name: 'deliver: Code for role NoticeChannel.deliver', exact: true }).click();
  await expect(codeHeading(studio)).toHaveText('Code for role NoticeChannel.deliver');
  await expect(focusedLines(studio)).toHaveCount(3);
  await expect(focusedLines(studio).first()).toContainText('notifications.deliver.attach(console.on_receive)');
  await expect(framework(studio, 'PublishSubscribe').locator('.studio-code-line.is-focus'))
    .toHaveText(['selected element starts self.subscriber = Role(self, "output") selected element ends']);
});

test('a framework that cannot be loaded says so, and the design\'s code still shows', async ({ page }) => {
  await page.route('**/code-frameworks/python/studio_framework.py', route => route.abort());
  const studio = await openStudio(page);
  await loadExample(studio, 'notifications', 'Notification channel');
  await canvas(studio).getByRole('button', { name: /notifications\.deliver to console\.receive/ }).click();
  await button(properties(studio), 'Show attachment notifications#1 as code').click();
  await focusedLines(studio).getByRole('link', { name: 'deliver: Code for role NoticeChannel.deliver', exact: true }).click();
  await expect(codeHeading(studio)).toHaveText('Code for role NoticeChannel.deliver');
  await expect(focusedLines(studio)).toHaveCount(3);
  await expect(studio.getByRole('heading', { name: 'Framework: PublishSubscribe', exact: true })).toBeVisible();
  // The failure is the result of opening the view, so it is announced as a status message.
  await expect(studio.getByRole('status').filter({ hasText: 'The framework source could not be loaded.' })).toBeVisible();
});

test('a role of a customized connector type shows its line in the type\'s class and the attachments that use it', async ({ page }) => {
  const studio = await openStudio(page);
  const model = await page.evaluate(async () => {
    const { studioExamples } = await import('/js/architecture-studio/examples.mjs');
    return structuredClone(studioExamples.find(entry => entry.id === 'notifications').model);
  });
  model.connectorTypes[0].elements = [{ element: 'distribute', to: 'matching' }, { element: 'transfer', delayMs: 3 },
    { element: 'deliver', whenBusy: 'reject' }];
  await openMenu(studio);
  await studio.getByLabel('Open DSL design', { exact: true }).setInputFiles(await studioFiles.file(model, 'customized.arch'));
  await expect(studio.getByRole('heading', { name: model.title, exact: true })).toBeVisible();
  await canvas(studio).getByRole('button', { name: /notifications\.deliver to console\.receive/ }).click();
  await button(properties(studio), 'Show attachment notifications#1 as code').click();
  await focusedLines(studio).getByRole('link', { name: 'deliver: Code for role NoticeChannel.deliver', exact: true }).click();
  await expect(focusedLines(studio)).toHaveText(['selected element starts self.deliver = Role(self, "output") selected element ends']);
  const uses = studio.getByRole('region', { name: 'Your design: System', exact: true });
  await expect(uses.locator('.studio-code-line.is-focus')).toHaveCount(3);
  await expect(uses.locator('.studio-code-line.is-focus').first()).toContainText('notifications.deliver.attach(console.on_receive)');
});

test('an applied tactic shows the design\'s code before and after it, with its lines marked', async ({ page }) => {
  const studio = await openStudio(page);
  await button(canvas(studio), 'alerts').click();
  const tactics = properties(studio).getByRole('group', { name: 'Tactics', exact: true });
  await button(tactics, 'Replicate and distribute…').click();
  const form = studio.locator('[data-studio-tactic-form]');
  await button(form, 'Preview tactic').click();
  await expect(form.getByRole('status')).toHaveText('Tactic preview ready.');
  await button(form, 'Apply tactic').click();
  await expect(form.getByRole('status')).toHaveText('Tactic applied.');

  const code = button(studio, 'Show tactic tactic-1 as code');
  await expect(code).toHaveText('Code');
  await code.click();
  await expect(codeHeading(studio)).toHaveText('Code for tactic tactic-1');
  await expect(codeHeading(studio)).toBeFocused();
  const before = studio.getByRole('region', { name: 'Before tactic-1', exact: true });
  const after = studio.getByRole('region', { name: 'After tactic-1', exact: true });
  await expect(before).not.toContainText('alerts_replica');
  await expect(after.locator('.studio-code-line.is-focus').first())
    .toContainText('alerts_replica = platform.host("Antenna").run(AlertReceiver(), queue=16)  # added by tactic-1');
  await expect(studio.getByRole('heading', { name: 'Framework: Dispatch', exact: true })).toBeVisible();
  await a11yCheckpoint(page, 'Architecture Studio code view of a tactic', audit);

  // Back returns to Styles and tactics, to the button that opened the code.
  await codeBack(studio).click();
  await expect(codeHeading(studio)).toHaveCount(0);
  await expect(code).toBeFocused();
});

test('a saved style claim shows its roles with their base classes and whether each rule holds in the code', async ({ page }) => {
  const studio = await openStudio(page);
  await loadExample(studio, 'checkout', 'Checkout microservices');
  await (await viewControl(studio, /^Style: Microservices/)).click();
  await button(studio, 'Show style claim checkout-services as code').click();
  await expect(codeHeading(studio)).toHaveText('Code for style claim checkout-services');
  await expect(design(studio)).toContainText('# role store: base class MicroserviceStore, extended by Database');
  await expect(design(studio)).toContainText('#   MicroserviceStore binds no output to a connector — holds in the code');
  await expect(design(studio)).toContainText('#   which roles may receive, and what gateway and service send — checked by the Studio');
  await expect(studio.getByRole('region', { name: 'Your design: Database', exact: true }))
    .toContainText('class Database(MicroserviceStore):  # role store in Microservices');
  await design(studio).getByRole('link', { name: 'MicroserviceStore: Code for framework class MicroserviceStore' }).first().click();
  await expect(codeHeading(studio)).toHaveText('Code for framework class MicroserviceStore');
  // The role class derives from the one shared base and lists the connector classes it binds over: none.
  const role = studio.getByRole('region', { name: 'Framework: MicroserviceStore', exact: true });
  await expect(role).toContainText('class MicroserviceStore(SendsOnlyOver):');
  await expect(role).toContainText('sends_over = ()');
  await role.getByRole('link', { name: 'SendsOnlyOver: Code for framework class SendsOnlyOver' }).click();
  await expect(studio.getByRole('region', { name: 'Framework: SendsOnlyOver', exact: true })).toContainText('def may_send_over');
});

test('a routing attachment in Behavior shows its output with the policy it passes, and that policy\'s class', async ({ page }) => {
  const studio = await openStudio(page);
  await button(canvas(studio), 'receiver').click();
  await button(properties(studio), 'Open behavior').click();
  await button(canvas(studio), 'Route dispatch').click();
  await button(properties(studio), 'Show routing attachment Receiver.dispatch as code').click();
  await expect(codeHeading(studio)).toHaveText('Code for routing attachment Receiver.dispatch');
  await expect(focusedLines(studio)).toContainText(['# routing sees receiver state as it is',
    'self.dispatch: Output[Frame] = Output(self, routing=RoundRobin())']);
  await expect(studio.getByRole('region', { name: 'Framework: RoundRobin', exact: true })).toContainText('class RoundRobin(RoutingPolicy):');
  await codeBack(studio).click();
  await expect(button(properties(studio), 'Show routing attachment Receiver.dispatch as code')).toBeFocused();
});

test('a port opens as its handler, every language keeps it in focus, and Show in diagram selects the port', async ({ page }) => {
  const studio = await openStudio(page);
  await button(canvas(studio), 'decoder1').click();
  await button(properties(studio), 'Open behavior').click();
  await button(canvas(studio), 'decode').click();
  await button(properties(studio), 'Show port Decoder.decode as code').click();
  await expect(codeHeading(studio)).toHaveText('Code for port Decoder.decode');
  await expect(focusedLines(studio).first()).toContainText('async def on_decode(self, frame: Frame) -> None:');

  const language = studio.getByLabel('Language', { exact: true });
  for (const [label, handler] of [['TypeScript', 'async onDecode(frame: Frame): Promise<void> {'],
    ['Java', 'void onDecode(Frame frame) {'], ['C++', 'void on_decode(const Frame& frame) {'],
    ['Python', 'async def on_decode(self, frame: Frame) -> None:']]) {
    await language.selectOption({ label });
    await expect(codeHeading(studio)).toHaveText('Code for port Decoder.decode');
    await expect(focusedLines(studio).filter({ hasText: handler })).toHaveCount(1);
    await expect(focusedLines(studio).filter({ hasText: 'works 820 ms, then emits decoded' })).toHaveCount(1);
  }

  await button(studio, 'Show in diagram').click();
  await expect(codeHeading(studio)).toHaveCount(0);
  await expect(button(canvas(studio), 'decode')).toHaveAttribute('aria-pressed', 'true');
  await expect(button(canvas(studio), 'decode')).toBeFocused();
});

test('an attachment of a pipe leads to the connector and on to the Buffer element the pipe is made of', async ({ page }) => {
  const studio = await openStudio(page);
  await loadExample(studio, 'batch', 'Incremental pipe and complete batch');
  await canvas(studio).getByRole('button', { name: /sender\.send to pipe\.writer/ }).click();
  await button(properties(studio), 'Show attachment pipe#0 as code').click();
  await expect(focusedLines(studio)).toHaveText(['selected element starts pipe.writer.attach(sender.send) selected element ends']);

  await focusedLines(studio).getByRole('link', { name: 'pipe: Code for connector pipe', exact: true }).click();
  await expect(codeHeading(studio)).toHaveText('Code for connector pipe');
  await design(studio).getByRole('link', { name: 'Pipe: Code for framework class Pipe', exact: true }).click();
  await expect(framework(studio, 'Pipe')).toContainText('class Pipe(Connector):');
  await framework(studio, 'Pipe').getByRole('link', { name: 'Buffer: Code for framework class Buffer', exact: true }).click();
  await expect(codeHeading(studio)).toHaveText('Code for framework class Buffer');
  await expect(framework(studio, 'Buffer')).toContainText('class Buffer:');

  await codeBack(studio).click();
  await codeBack(studio).click();
  await expect(codeHeading(studio)).toHaveText('Code for connector pipe');
});

test('a public port of an assembly opens as its line in the assembly\'s class', async ({ page }) => {
  const studio = await openStudio(page);
  await loadExample(studio, 'nested', 'Nested processing links');
  await button(canvas(studio), 'left').click();
  await button(properties(studio), 'Open assembly').click();
  await button(canvas(studio), 'entry').click();
  await button(properties(studio), 'Show public input entry as code').click();
  await expect(codeHeading(studio)).toHaveText('Code for public input entry');
  await expect(focusedLines(studio)).toHaveText(['selected element starts self.entry = self.inner.start selected element ends']);
  await button(studio, 'Show in diagram').click();
  await expect(button(canvas(studio), 'entry')).toHaveAttribute('aria-pressed', 'true');
});

test('switching to TypeScript keeps the element in focus and shows it in TypeScript, down to its framework class', async ({ page }) => {
  const studio = await openStudio(page);
  await button(canvas(studio), 'decoder1').click();
  await button(properties(studio), 'Show component decoder1 as code').click();
  await studio.getByLabel('Language', { exact: true }).selectOption('typescript');
  await expect(codeHeading(studio)).toHaveText('Code for component decoder1');
  await expect(focusedLines(studio).first())
    .toContainText('const decoder1 = platform.host("Compute").run(new Decoder(), { queue: 16 });');

  await focusedLines(studio).getByRole('link', { name: 'Decoder: Code for component type Decoder', exact: true }).click();
  await expect(design(studio)).toContainText('class Decoder extends Component {');
  await expect(design(studio)).toContainText('async onDecode(frame: Frame): Promise<void> {');
  await design(studio).getByRole('link', { name: 'Component: Code for framework class Component', exact: true }).click();
  await expect(framework(studio, 'Component')).toContainText('export class Component {');
  await expect(framework(studio, 'Component')).not.toContainText('studio:');
});

test('switching to Java keeps the heading and shows the element as a Java class, down to its framework class', async ({ page }) => {
  const studio = await openStudio(page);
  await chooseView(studio, 'Components');
  await button(canvas(studio), 'Decoder').click();
  await button(properties(studio), 'Show component type Decoder as code').click();
  await studio.getByLabel('Language', { exact: true }).selectOption('java');
  await expect(codeHeading(studio)).toHaveText('Code for component type Decoder');
  await expect(focusedLines(studio).first()).toContainText('class Decoder extends Component {');
  await expect(design(studio)).toContainText('final Input<Frame> decode = new Input<>(this, this::onDecode);');
  await design(studio).getByRole('link', { name: 'Component: Code for framework class Component', exact: true }).click();
  await expect(framework(studio, 'Component')).toContainText('class Component {');
  await expect(framework(studio, 'Component')).not.toContainText('studio:');
});

test('switching to C++ keeps the heading and shows the element as a C++ class, down to its framework class', async ({ page }) => {
  const studio = await openStudio(page);
  await chooseView(studio, 'Components');
  await button(canvas(studio), 'Decoder').click();
  await button(properties(studio), 'Show component type Decoder as code').click();
  await studio.getByLabel('Language', { exact: true }).selectOption({ label: 'C++' });
  await expect(codeHeading(studio)).toHaveText('Code for component type Decoder');
  await expect(focusedLines(studio).first()).toContainText('class Decoder : public Component {');
  await expect(design(studio)).toContainText('void on_decode(const Frame& frame) {');
  await design(studio).getByRole('link', { name: 'Component: Code for framework class Component', exact: true }).click();
  await expect(framework(studio, 'Component')).toContainText('class Component {');
  await expect(framework(studio, 'Component')).not.toContainText('studio:');
});

test('a watchdog in Availability opens as its creation, leads to its PingEcho connector class, and returns to Availability', async ({ page }) => {
  const studio = await openStudio(page);
  await loadExample(studio, 'watched-worker', 'Watched worker · ping/echo and restart');
  const views = studio.getByRole('group', { name: 'Studio views', exact: true });
  await chooseView(studio, 'Availability');
  await expect(viewButton(studio, 'Availability')).toHaveAttribute('aria-pressed', 'true');
  await button(canvas(studio), 'monitor').click();
  await button(properties(studio), 'Show component monitor as code').click();
  await expect(codeHeading(studio)).toHaveText('Code for component monitor');
  await expect(focusedLines(studio).first()).toContainText('monitor = platform.host("Supervisor").run(PingEchoWatchdog(), queue=8)');
  // The worker's life-cycle times are a comment on its creation line, never code.
  await expect(design(studio)).toContainText(
    'worker = platform.host("Server").run(Worker(), queue=8)  # mean time to failure 20,000 ms, startup time 1,000 ms');

  await focusedLines(studio).getByRole('link', { name: 'watch: Code for connector watch', exact: true }).first().click();
  await expect(codeHeading(studio)).toHaveText('Code for connector watch');
  await expect(focusedLines(studio).first()).toContainText('watch = PingEcho()');
  await design(studio).getByRole('link', { name: 'PingEcho: Code for framework class PingEcho', exact: true }).click();
  await expect(codeHeading(studio)).toHaveText('Code for framework class PingEcho');
  await expect(framework(studio, 'PingEcho')).toContainText('class PingEcho(Connector):');
  await expect(framework(studio, 'PingEcho')).toContainText('Reply(timeout_ms=200, caller_waits=False),');
  await a11yCheckpoint(page, 'Architecture Studio code view of a monitoring connector class', audit);

  await codeBack(studio).click();
  await codeBack(studio).click();
  await expect(codeHeading(studio)).toHaveText('Code for component monitor');
  // The Architecture view leaves monitoring out, so Show in diagram returns to Availability with the watchdog selected.
  await button(studio, 'Show in diagram').click();
  await expect(codeHeading(studio)).toHaveCount(0);
  await expect(viewButton(studio, 'Availability')).toHaveAttribute('aria-pressed', 'true');
  await expect(button(canvas(studio), 'monitor')).toHaveAttribute('aria-pressed', 'true');
});

const files = studio => studio.getByRole('navigation', { name: 'Files', exact: true });

test('the files beside the code mark the shown element, open any class, and follow the language\'s file names', async ({ page }) => {
  const studio = await openStudio(page);
  await button(canvas(studio), 'decoder1').click();
  await button(properties(studio), 'Show component decoder1 as code').click();
  await expect(files(studio).locator('[aria-current="true"]')).toHaveText('decoder1 creation');
  await expect(button(files(studio), 'Members of system.py')).toHaveAttribute('aria-expanded', 'true');

  await button(files(studio), 'Members of decoder.py').click();
  await expect(button(files(studio), 'Members of decoder.py')).toHaveAttribute('aria-expanded', 'true');
  await button(files(studio), 'on_decode input').click();
  await expect(codeHeading(studio)).toHaveText('Code for port Decoder.decode');
  await expect(files(studio).locator('[aria-current="true"]')).toHaveText('on_decode input');

  await files(studio).getByText('Framework', { exact: true }).click();
  await files(studio).getByText('Connector elements', { exact: true }).click();
  await button(files(studio), 'buffer.py').click();
  await expect(codeHeading(studio)).toHaveText('Code for framework class Buffer');
  await expect(framework(studio, 'Buffer')).toContainText('class Buffer');
  await a11yCheckpoint(page, 'Architecture Studio code view with its files', audit);

  await studio.getByLabel('Language', { exact: true }).selectOption('java');
  await expect(button(files(studio), 'Buffer.java')).toHaveAttribute('aria-current', 'true');
  await expect(button(files(studio), 'Decoder.java')).toBeVisible();

  await codeBack(studio).click();
  await expect(codeHeading(studio)).toHaveText('Code for port Decoder.decode');
  await codeBack(studio).click();
  await expect(codeHeading(studio)).toHaveText('Code for component decoder1');
});

test('keywords are colored apart from the rest of the code, at AA contrast in light and dark mode', async ({ page }) => {
  const studio = await openStudio(page);
  await button(canvas(studio), 'decoder1').click();
  await button(properties(studio), 'Show component decoder1 as code').click();
  const keyword = design(studio).getByText('def', { exact: true }).first();
  const colors = () => keyword.evaluate(node => {
    const luminance = color => {
      const [r, g, b] = color.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number).map(value => value / 255)
        .map(value => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const own = getComputedStyle(node).color;
    const plain = getComputedStyle(node.closest('code')).color;
    const ground = getComputedStyle(node.closest('.studio-code-scroll')).backgroundColor;
    const [light, dark] = [luminance(own), luminance(ground)].sort((a, b) => b - a);
    return { differs: own !== plain, contrast: (light + 0.05) / (dark + 0.05) };
  });
  for (const theme of ['light', 'dark']) {
    await page.evaluate(dark => document.documentElement.classList.toggle('dark-mode', dark), theme === 'dark');
    const { differs, contrast } = await colors();
    expect(differs, `${theme}: a keyword has a color of its own`).toBe(true);
    expect(contrast, `${theme}: keyword contrast`).toBeGreaterThanOrEqual(4.5);
  }
});

test('the Code view is a sheet like Results: the same surface, the same side margins, between the panel rows', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const studio = await openStudio(page);
  const surface = locator => locator.evaluate(node => {
    const style = getComputedStyle(node);
    const box = node.getBoundingClientRect();
    return { radius: style.borderTopLeftRadius, shadow: style.boxShadow, background: style.backgroundColor,
      edge: style.borderTopColor, left: Math.round(box.left), right: Math.round(window.innerWidth - box.right) };
  });
  await chooseView(studio, 'Results');
  const results = await surface(studio.getByRole('region', { name: 'Results', exact: true }));
  await chooseView(studio, 'Architecture');

  await button(canvas(studio), 'decoder1').click();
  await button(properties(studio), 'Show component decoder1 as code').click();
  const codeRegion = studio.getByRole('region', { name: /^Code for / });
  const code = await surface(codeRegion);
  expect(code).toEqual(results);

  const top = await studio.getByRole('group', { name: 'Design and menu', exact: true }).boundingBox();
  const path = await studio.getByText(/^Step \d of 8:/).first().boundingBox();
  const box = await codeRegion.boundingBox();
  expect(box.y, 'the sheet starts below the top row').toBeGreaterThanOrEqual(top.y + top.height);
  expect(box.y + box.height, 'the sheet ends above the bottom row').toBeLessThanOrEqual(path.y);
});

test('an event type opens as its declaration, and a rule for it as the subtype test that leads there', async ({ page }) => {
  const studio = await openStudio(page);
  await loadExample(studio, 'uploads', 'Photo uploads · event types');
  await chooseView(studio, 'Components');
  await button(canvas(studio), 'LargeUpload').click();
  await button(properties(studio), 'Show event type LargeUpload as code').click();
  await expect(codeHeading(studio)).toHaveText('Code for event type LargeUpload');
  await expect(focusedLines(studio).first()).toContainText('class LargeUpload(Upload):');
  await a11yCheckpoint(page, 'Architecture Studio code view of an event type', audit);

  await codeBack(studio).click();
  // By keyboard: Back keeps the event type in view, and Store may sit under the floating controls.
  await button(canvas(studio), 'Store').press('Enter');
  await button(properties(studio), 'Show component type Store as code').click();
  await expect(design(studio)).toContainText('if isinstance(upload, LargeUpload):');
  await expect(design(studio)).toContainText('# 15%: works 1000 ms, then emits reply as TimedOut');
  await design(studio).getByRole('link', { name: 'LargeUpload: Code for event type LargeUpload', exact: true }).first().click();
  await expect(codeHeading(studio)).toHaveText('Code for event type LargeUpload');
});
