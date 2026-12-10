// The guided tour does every action through the Studio's real controls, in sight (rule W4 of the tour's teaching
// design, docs/superpowers/specs/2026-12-08-architecture-studio-tour-teaching-design.md): each test plays a small
// script of its own (routeTourScript) that walks one control path, and checks that the real control was pressed while
// it was ringed, that the design then equals the script's change, and that focus stayed on the tour's own button.
const { expect, test } = require('@playwright/test');
const { openTour, routeTourScript } = require('./helpers/architecture-studio');

test.describe.configure({ timeout: 180_000 });

const button = (area, name) => area.getByRole('button', { name, exact: true });
const yourTurn = tour => tour.getByRole('group', { name: 'Your turn', exact: true });
const unshown = 'This step of the tour could not be shown.';
const unshownMessage = tour => tour.getByRole('paragraph').filter({ hasText: unshown });

// A small design to start from, in the Studio's text form: the bookshop's three types, and what each test adds.
const types = `Library {
    ComponentType Checkout { Port place Input Event; Port charge Output Event; Port mail Output Event; Port confirmed Output Event;
      On place { Outcome { Probability 1; Duration 50 ms; Emit charge; Emit mail; Emit confirmed; } } }
    ComponentType Payment { Port charge Input Event; Port charged Output Event;
      On charge { Outcome { Probability 1; Duration 250 ms; Emit charged; } } }
    ComponentType Mailer { Port mail Input Event; Port sent Output Event; On mail { Outcome { Probability 1; Duration 600 ms; Emit sent; } } }
  }`;
const host1 = 'Host Host1 { Lanes 1; MeanFailure never; MeanRepair never; IdlePower 0 W; ActivePower 0 W; DownPower 0 W; }';
const components = `Component checkout : Checkout { WaitingCapacity 8; }
  Component payment : Payment { WaitingCapacity 8; }
  Component mailer : Mailer { WaitingCapacity 8; }`;
const allocations = 'Allocate checkout To Host1; Allocate payment To Host1; Allocate mailer To Host1;';
const connector = (id, from, to, mode = 'call') => `Connector ${id} { Role source; Role destination; Mode ${mode}; Delay 0 ms;
    Attachment ${from} To ${id}.source; Attachment ${to} To ${id}.destination; }`;
const workload = 'Workload customers { Target checkout.place; Completion checkout.confirmed; Schedule poisson; Interval 1000 ms; Start 0 ms; Until 15000 ms; Deadline 1000 ms; }';
const review = `Review {
    Requirement FR-1 { Title "A customer can place an order and pay for it"; }
    Scenario QS-1 { Requirement FR-1; Quality Performance; Source "a customer"; Stimulus "place an order";
      Environment "At one order per second"; Artifact "Checkout"; Response "confirm the order"; Metric on-time;
      Threshold 95; DeadlineMs 1000; Measure "95% within 1000 ms"; }
  }`;
const experiment = 'Experiment { Horizon 20000 ms; Replications 2; Seed 115; }';

/** A whole design: the types, and the parts `parts` names. */
function design({ placed = true, connectors = [], deployment = placed ? `${host1} ${allocations}` : '', load = '', withReview = false } = {}) {
  return `System "Bookshop checkout" {
  ${placed ? components : ''}
  ${connectors.join('\n  ')}
  ${types}
  Deployment { ${deployment} }
  Workloads { ${experiment} ${load} }
  ${withReview ? review : ''}
}`;
}

/** A one-step tour from `start` (design and view) whose one cue says `say` and does `actions`. */
function oneCue(start, say, actions) {
  return {
    version: 1, id: 'controls', title: 'Controls', summary: 'Press the Studio\'s controls.', start,
    steps: [{ id: 'controls', title: 'Controls', try: 'Try it yourself.', cues: [{ id: 'cue', say, do: actions }] }],
  };
}

/** Collect the tour's warnings (dev and test builds), each as its text and the first thing it names. */
function tourWarnings(page) {
  const warnings = [];
  page.on('console', message => {
    if (message.type() !== 'warning' || !message.text().startsWith('The guided tour\'s ')) return;
    const [text, what] = message.args();
    warnings.push(Promise.all([text.jsonValue(), what?.jsonValue()]).then(([said, named]) => `${said} ${JSON.stringify(named)}`));
  });
  return warnings;
}

/**
 * Note every press the page hears from now on (a click of detail 0, as the tour's are), with the pressed control's
 * name and whether the tour's ring surrounded it at that moment; read with `pressesOf`.
 */
async function watchPresses(page) {
  await page.evaluate(() => {
    window.tourPresses = [];
    const nameOf = element => (element.getAttribute('aria-label') ?? (element.labels?.[0]?.textContent || element.textContent) ?? '')
      .replace(/\s+/g, ' ').trim();
    document.addEventListener('click', event => {
      // The tour's own panel, and the Studio's Full screen button, which Start tour presses to give the tour the whole
      // window (editor-tour-full-screen.mjs), are not presses of a cue.
      if (event.detail !== 0 || event.target.closest('[data-studio-tour-panel], [data-studio-full-screen]')) return;
      const ring = document.querySelector('[data-studio-tour-ring]');
      const shown = ring && !ring.closest('[hidden]') ? ring.getBoundingClientRect() : null;
      const box = event.target.getBoundingClientRect();
      const ringed = Boolean(shown) && shown.left <= box.left + 1 && shown.top <= box.top + 1
        && shown.right >= box.right - 1 && shown.bottom >= box.bottom - 1;
      window.tourPresses.push({ name: nameOf(event.target), ringed });
    }, true);
  });
}
const pressesOf = page => page.evaluate(() => window.tourPresses);

/** Note, every frame from now on, where the ring is drawn while its caption reads each label; read with `ringsOf`. */
async function watchRings(page) {
  await page.evaluate(() => {
    window.tourRings = {};
    const ring = document.querySelector('[data-studio-tour-ring]');
    const caption = document.querySelector('[data-studio-tour-label]');
    const note = () => {
      if (!ring.closest('[hidden]') && caption.textContent) {
        const { x, y, width, height } = ring.getBoundingClientRect();
        window.tourRings[caption.textContent] = { x, y, width, height };
      }
      requestAnimationFrame(note);
    };
    note();
  });
}
const ringsOf = page => page.evaluate(() => window.tourRings);

/**
 * Play `script` to its turn with the page's clock moved two seconds at a time, at 1440 × 900 unless `size` says.
 * Returns { studio, tour, warnings }; the presses are watched from the start.
 */
async function play(page, script, { size = { width: 1440, height: 900 } } = {}) {
  await page.setViewportSize(size);
  await routeTourScript(page, script);
  const warnings = tourWarnings(page);
  await page.clock.install();
  const { studio, tour } = await openTour(page);
  await watchPresses(page);
  await watchRings(page);
  await button(tour, 'Start tour').click();
  await expect.poll(async () => {
    await page.clock.runFor(2000);
    return yourTurn(tour).or(unshownMessage(tour)).isVisible();
  }, { intervals: [50], timeout: 120_000 }).toBe(true);
  await expect(unshownMessage(tour), 'the step plays to its end').toBeHidden();
  await expect(button(tour, 'Start again'), 'every press gave focus back to the tour\'s button').toBeFocused();
  return { studio, tour, warnings };
}

/** Each press the tour made, by name, all of them while ringed. */
async function expectPressed(page, names) {
  const presses = await pressesOf(page);
  expect(presses.map(press => press.name)).toEqual(names);
  expect(presses.filter(press => !press.ringed), 'each control was ringed when pressed').toEqual([]);
}

const canvas = studio => studio.getByRole('region', { name: 'Diagram canvas', exact: true });

test('a component is placed from the build bar and renamed in Properties', async ({ page }) => {
  // The Studio names a placed component checkout1: the script places it so, then renames it.
  const script = oneCue({ design: design({ placed: false }), view: 'architecture' },
    'In the build bar we press Components, then Add Checkout. We press Close Components. Under Instance ID we type checkout.', [{
      change: [
        { add: 'Component checkout1 : Checkout { WaitingCapacity 8; }', to: 'System' },
        { add: `${host1} Allocate checkout1 To Host1;`, to: 'Deployment' },
      ],
      // "Components" is also a view's name: the build bar's button is the one in the group "Add to …".
      by: { open: { control: 'Components', in: 'Add to' }, fill: [{ press: 'Add Checkout', at: 'then Add Checkout' }] },
      at: 'we press Components',
    }, {
      change: [{ replace: 'Component checkout1 :', with: 'Component checkout :' }, { replace: 'Allocate checkout1 To', with: 'Allocate checkout To' }],
      by: { fill: [{ press: 'Close Components', at: 'We press Close' }, { field: 'Instance ID', text: 'checkout', at: 'Under Instance ID' }] },
      at: 'We press Close',
    }]);
  const { studio, warnings } = await play(page, script);
  await expectPressed(page, ['Components', 'Add Checkout', 'Close Components']);
  await expect(button(canvas(studio), 'checkout')).toBeVisible();
  expect(await Promise.all(warnings), 'the controls made each scripted change').toEqual([]);
});

test('two ports pressed on the canvas connect them', async ({ page }) => {
  const script = oneCue({ design: design(), view: 'architecture' },
    'We press the output port charge on checkout, and then the input port charge on payment.', [{
      change: { add: connector('connection1', 'checkout.charge', 'payment.charge', 'queue'), to: 'System' },
      by: { fill: [{ press: { port: 'checkout.charge' }, at: 'We press the output port' }, { press: { port: 'payment.charge' }, at: 'the input port' }] },
      at: 'We press the output port',
    }]);
  const { warnings } = await play(page, script);
  await expectPressed(page, ['charge Out · Event, output on checkout', 'charge In · Event, input on payment']);
  expect(await Promise.all(warnings)).toEqual([]);
});

test('a connector is named and its Connector type chosen in Properties', async ({ page }) => {
  const script = oneCue({ design: design({ connectors: [connector('connection1', 'checkout.charge', 'payment.charge', 'queue')] }), view: 'architecture' },
    'We select the connector. Under Connector ID we type charge-card. Under Connector type we choose Blocking call.', [
      { select: { connector: 'connection1' }, unspoken: 'it has no name yet' },
      { change: [{ replace: 'Connector connection1 {', with: 'Connector charge-card {' },
        { replace: 'To connection1.source;', with: 'To charge-card.source;' }, { replace: 'To connection1.destination;', with: 'To charge-card.destination;' }],
      by: { fill: [{ field: 'Connector ID', text: 'charge-card' }] }, at: 'Under Connector ID' },
      { change: { set: 'Mode call;', in: 'Connector charge-card' },
        by: { fill: [{ field: 'Connector type', choose: 'Blocking call' }] }, at: 'Under Connector type' },
    ]);
  const { studio, warnings } = await play(page, script);
  expect((await pressesOf(page)).length, 'the connector was pressed on the canvas').toBe(1);
  await expect(canvas(studio).getByRole('button', { name: /^Blocking call: checkout\.charge to payment\.charge/ })).toHaveCount(1);
  expect(await Promise.all(warnings)).toEqual([]);
});

test('Host1 is selected in Deployment and renamed', async ({ page }) => {
  const script = oneCue({ design: design(), view: 'deployment' },
    'We select Host1, and under Host ID we type ShopServer.', [
      { select: { host: 'Host1' }, at: 'We select Host1' },
      { change: [{ replace: 'Host Host1 {', with: 'Host ShopServer {' }, { replace: 'Allocate checkout To Host1;', with: 'Allocate checkout To ShopServer;' },
        { replace: 'Allocate payment To Host1;', with: 'Allocate payment To ShopServer;' }, { replace: 'Allocate mailer To Host1;', with: 'Allocate mailer To ShopServer;' }],
      by: { fill: [{ field: 'Host ID', text: 'ShopServer' }] }, at: 'under Host ID' },
    ]);
  const { studio, warnings } = await play(page, script);
  await expectPressed(page, ['Host1']);
  await expect(button(canvas(studio), 'ShopServer')).toBeVisible();
  expect(await Promise.all(warnings)).toEqual([]);
});

test('Add Host adds a host, named in Properties, and Assigned host moves a component onto it', async ({ page }) => {
  const server = 'Host PaymentServer { Lanes 1; MeanFailure never; MeanRepair never; IdlePower 0 W; ActivePower 0 W; DownPower 0 W; }';
  const script = oneCue({ design: design(), view: 'deployment' },
    'We press Add Host, and under Host ID we type PaymentServer. We select payment, and under Assigned host we choose PaymentServer.', [
      { change: { add: server.replace('PaymentServer', 'Host2'), to: 'Deployment' }, by: { open: { control: 'Add Host' } }, at: 'We press Add Host' },
      { change: [{ replace: 'Host Host2 {', with: 'Host PaymentServer {' }], by: { fill: [{ field: 'Host ID', text: 'PaymentServer' }] }, at: 'under Host ID' },
      { select: { component: 'payment' }, at: 'We select payment' },
      { change: { replace: 'Allocate payment To Host1;', with: 'Allocate payment To PaymentServer;' },
        by: { fill: [{ field: 'Assigned host', choose: 'PaymentServer' }] }, at: 'under Assigned host' },
    ]);
  const { warnings } = await play(page, script);
  await expectPressed(page, ['Add Host', 'payment']);
  expect(await Promise.all(warnings)).toEqual([]);
});

test('Add Workload, its fields, a disclosure and Stop before', async ({ page }) => {
  const script = oneCue({ design: design(), view: 'workloads' },
    'We press Add Workload. Under Workload ID we type customers. Under Completes at we choose checkout.confirmed. '
    + 'Under Arrival pattern we choose Stochastic. We open Arrival window and request class, and under Stop before we type 15000.', [
      { change: { add: 'Workload workload1 { Target checkout.place; Completion checkout.charge; Schedule once; Start 0 ms; Deadline 1000 ms; }', to: 'Workloads' },
        by: { open: { control: 'Add Workload' } }, at: 'We press Add Workload' },
      { change: { replace: 'Workload workload1 {', with: 'Workload customers {' }, by: { fill: [{ field: 'Workload ID', text: 'customers' }] }, at: 'Under Workload ID' },
      { change: { set: 'Completion checkout.confirmed;', in: 'Workload customers' },
        by: { fill: [{ field: 'Completes at', choose: 'checkout.confirmed' }] }, at: 'Under Completes at' },
      { change: [{ set: 'Schedule poisson;', in: 'Workload customers' }, { set: 'Interval 1000 ms;', in: 'Workload customers' }],
        by: { fill: [{ field: 'Arrival pattern', choose: 'Stochastic' }] }, at: 'Under Arrival pattern' },
      { change: { set: 'Until 15000 ms;', in: 'Workload customers' },
        by: { fill: [{ press: 'Arrival window and request class', at: 'We open Arrival window' }, { field: 'Stop before (ms)', text: '15000', at: 'under Stop before' }] },
        at: 'We open Arrival window' },
    ]);
  const { warnings } = await play(page, script);
  await expectPressed(page, ['Add Workload', 'Arrival window and request class']);
  expect(await Promise.all(warnings)).toEqual([]);
});

test('QS-1 is opened from the Requirements list, edited and saved with its Stimulus workload', async ({ page }) => {
  const script = oneCue({ design: design({ load: workload, withReview: true }), view: 'requirements' },
    'In the list we select QS-1, and we press Edit. Under Stimulus workload we choose customers. We press Save quality attribute scenario.', [{
      change: { set: 'Workload customers;', in: 'Review / Scenario QS-1' },
      by: { fill: [{ press: { scenario: 'QS-1' }, at: 'we select QS-1' }, { press: 'Edit', at: 'we press Edit' },
        { field: 'Stimulus workload', choose: 'customers', at: 'Under Stimulus workload' }],
      submit: { control: 'Save quality attribute scenario' }, submit_at: 'We press Save' },
      at: 'we select QS-1',
    }]);
  const { studio, warnings } = await play(page, script);
  const presses = (await pressesOf(page)).map(press => press.name);
  expect(presses[0]).toMatch(/^QS-1/);
  expect(presses.slice(1)).toEqual(['Edit', 'Save quality attribute scenario']);
  await expect(studio.getByRole('button', { name: /^QS-1 · Ready to run/ })).toBeVisible();
  expect(await Promise.all(warnings)).toEqual([]);
});

test('Run simulation is pressed in sight, and a row of the results table is ringed', async ({ page }) => {
  const script = oneCue({ design: design({ load: workload, connectors: [connector('charge-card', 'checkout.charge', 'payment.charge'),
    connector('send-mail', 'checkout.mail', 'mailer.mail')], withReview: true }), view: 'architecture' },
    'We press Run simulation. Under Where the time goes, the row checkout shows its waiting.', [
      { run: 'simulation', at: 'We press Run' },
      { highlight: { region: 'Where the time goes', row: 'checkout' }, label: 'checkout', at: 'the row checkout' },
    ]);
  const { studio, warnings } = await play(page, script);
  await expectPressed(page, ['Run simulation']);
  const row = studio.getByRole('region', { name: 'Where the time goes' }).getByRole('row').filter({ hasText: /^checkout/ });
  const [ringBox, rowBox] = [(await ringsOf(page)).checkout, await row.first().boundingBox()];
  expect(Math.abs(ringBox.y + ringBox.height / 2 - (rowBox.y + rowBox.height / 2)), 'the ring is around the row').toBeLessThan(8);
  expect(await Promise.all(warnings)).toEqual([]);
});

test('Overlays, then its Results checkbox, switch the overlay on', async ({ page }) => {
  const script = oneCue({ design: design({ load: workload, connectors: [connector('charge-card', 'checkout.charge', 'payment.charge'),
    connector('send-mail', 'checkout.mail', 'mailer.mail')] }), view: 'architecture' },
    'We press Run simulation, then Architecture. We open Overlays and check Results.', [
      { run: 'simulation', at: 'We press Run' },
      { view: 'architecture', at: 'then Architecture' },
      { overlay: { results: true }, at: 'We open Overlays' },
    ]);
  const { studio, warnings } = await play(page, script);
  // Overlays is closed again after its checkbox, so the popover does not stay over the Studio.
  await expectPressed(page, ['Run simulation', 'Architecture', 'Overlays', 'Results', 'Overlays']);
  await expect(studio.getByRole('checkbox', { name: 'Results', includeHidden: true })).toBeChecked();
  expect(await Promise.all(warnings)).toEqual([]);
});

test('Menu, New version from this one, a name and Create version make a version', async ({ page }) => {
  const script = oneCue({ design: design(), view: 'architecture' },
    'We open the Menu and press New version from this one. Under Version name we type queued, and press Create version.', [
      { version: { new: 'queued' }, at: 'We open the Menu' },
    ]);
  const { studio, warnings } = await play(page, script);
  const presses = await pressesOf(page);
  expect(presses.map(press => press.name)).toEqual([expect.stringMatching(/^Menu/), 'New version from this one', 'Create version']);
  expect(presses.filter(press => !press.ringed)).toEqual([]);
  await expect(studio.getByText('Version: queued')).toBeVisible();
  expect(await Promise.all(warnings)).toEqual([]);
});

test('the Version control, Compare versions and Run and compare show the comparison', async ({ page }) => {
  const parts = { load: workload, connectors: [connector('charge-card', 'checkout.charge', 'payment.charge'), connector('send-mail', 'checkout.mail', 'mailer.mail')] };
  const script = oneCue({ design: design(parts), view: 'architecture' },
    'We keep a version queued. We press the Version control, then Compare versions, and press Run and compare.', [
      { version: { new: 'queued' }, unspoken: 'set up', at: 'We keep' },
      { compare: 'versions', at: 'We press the Version' },
    ]);
  const { studio, warnings } = await play(page, script);
  const names = (await pressesOf(page)).map(press => press.name);
  expect(names.slice(-2)).toEqual([expect.stringMatching(/^Version: queued/), 'Compare versions']);
  await expect(studio.getByRole('region', { name: 'Quality attributes by version' })).toBeVisible();
  expect(await Promise.all(warnings)).toEqual([]);
});

test('Open styles and tactics, Tactic catalog, a card ringed, and Back to the diagram', async ({ page }) => {
  const script = oneCue({ design: design(), view: 'architecture' },
    'We open Styles and tactics, then Tactic catalog and Manage resources. The card Introduce concurrency is ringed. We press Back to the diagram.', [
      { view: 'tactics', by: { open: { control: 'Menu' }, fill: [{ press: 'Styles and tactics' }] }, at: 'We open Styles' },
      { press: { control: 'Tactic catalog' }, at: 'then Tactic catalog' },
      { press: { control: 'Manage resources' }, at: 'Manage resources' },
      { highlight: { card: 'Introduce concurrency' }, label: 'The change we made by hand', at: 'The card' },
      { view: 'architecture', by: { open: { control: 'Back to the diagram' } }, at: 'We press Back' },
    ]);
  const { warnings } = await play(page, script);
  const names = (await pressesOf(page)).map(press => press.name);
  expect(names).toEqual([expect.stringMatching(/^Menu/), 'Styles and tactics', 'Tactic catalog', expect.stringMatching(/^Manage resources/), 'Back to the diagram']);
  expect(await Promise.all(warnings)).toEqual([]);
});

test('at a narrow width a view is opened through the folded "View: …" button', async ({ page }) => {
  const script = oneCue({ design: design(), view: 'architecture' }, 'We press Deployment in the row of views.', [
    { view: 'deployment', at: 'We press Deployment' },
  ]);
  const { studio, warnings } = await play(page, script, { size: { width: 900, height: 800 } });
  const names = (await pressesOf(page)).map(press => press.name);
  expect(names).toEqual([expect.stringMatching(/^View: /), 'Deployment']);
  await expect(studio.getByRole('button', { name: /^View: Deployment/ })).toBeVisible();
  expect(await Promise.all(warnings)).toEqual([]);
});

test('a seek into the middle of a form sets the fields whose words have passed and goes on from there', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const say = 'We press + Functional requirement. Under ID we type FR-1, and we wait a while before the title, '
    + 'which takes its time to come. Under Title we write: A customer can place an order. We press Save functional requirement.';
  await routeTourScript(page, oneCue({ view: 'requirements' }, say, [{
    change: { add: 'Requirement FR-1 { Title "A customer can place an order"; }', to: 'Review' },
    by: { open: { control: '+ Functional requirement' }, fill: [{ field: 'ID', text: 'FR-1', at: 'Under ID' },
      { field: 'Title', text: 'A customer can place an order', at: 'Under Title' }],
    submit: { control: 'Save functional requirement' }, submit_at: 'We press Save' },
    at: 'We press',
  }]));
  const warnings = tourWarnings(page);
  await page.clock.install();
  const { studio, tour } = await openTour(page);
  await button(tour, 'Start tour').click();
  await page.clock.runFor(300);
  await button(tour, 'Pause').click();
  // Into the wait before the title: ID's words have passed, Title's have not.
  const line = tour.getByRole('slider').first();
  await line.focus();
  await page.keyboard.press('ArrowRight');
  const sheet = studio.getByRole('region', { name: 'Requirements', exact: true });
  await expect(sheet.getByLabel('ID', { exact: true }), 'the field whose words passed is set at once, while paused').toHaveValue('FR-1');
  await expect(sheet.getByLabel('Title', { exact: true }), 'the field still to come is empty').toHaveValue('');
  await button(tour, 'Play').click();
  await expect.poll(async () => {
    await page.clock.runFor(2000);
    return yourTurn(tour).isVisible();
  }, { intervals: [50], timeout: 60_000 }).toBe(true);
  await expect(sheet.getByRole('button', { name: /^FR-1 A / })).toHaveCount(1);
  expect(await Promise.all(warnings)).toEqual([]);
});

test('a seek into a field being typed goes on from the character it had reached, and focus stays on the position line', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const title = 'A customer can place an order and pay for it';
  await routeTourScript(page, oneCue({ view: 'requirements' },
    'We press + Functional requirement. Under Title we write the requirement, slowly and with care, and then we save it with its button.', [{
      change: { add: `Requirement FR-1 { Title "${title}"; }`, to: 'Review' },
      by: { open: { control: '+ Functional requirement' }, fill: [{ field: 'Title', text: title, at: 'Under Title' }],
        submit: { control: 'Save functional requirement' }, submit_at: 'then we save' },
      at: 'We press',
    }]));
  await page.clock.install();
  const { studio, tour } = await openTour(page);
  const field = studio.getByRole('region', { name: 'Requirements', exact: true }).getByLabel('Title', { exact: true });
  await button(tour, 'Start tour').click();
  await expect.poll(async () => {
    await page.clock.runFor(100);
    return (await field.count()) ? (await field.inputValue()).length : 0;
  }, { intervals: [20], timeout: 30_000 }).toBeGreaterThan(8);
  await button(tour, 'Pause').click();
  expect((await field.inputValue()).length, 'the title is half typed').toBeLessThan(title.length);
  // Back 5 s and forward 5 s: a seek to the same moment, out of the form and back into it.
  const line = tour.getByRole('slider').first();
  await line.focus();
  await page.keyboard.press('ArrowLeft');
  await page.clock.runFor(100);
  await page.keyboard.press('ArrowRight');
  await page.clock.runFor(100);
  // The seek places the typing by the tour's schedule (the page's held clock lets the played typing lag it a little).
  const resumed = await field.inputValue();
  expect(title.startsWith(resumed) && resumed.length > 0 && resumed.length < title.length,
    `the field holds the part of the title typed by then, not none and not all of it: "${resumed}"`).toBe(true);
  await expect(line, 'focus stayed on the position line, so the next key seeks again').toBeFocused();
  await button(tour, 'Play').click();
  await expect.poll(async () => {
    await page.clock.runFor(100);
    return field.inputValue();
  }, { intervals: [20], message: 'the typing goes on from there' }).toMatch(new RegExp(`^${resumed}.`));
});

test('a step opened by its address shows what the steps before it had selected and opened', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const server = 'Host Host2 { Lanes 1; MeanFailure never; MeanRepair never; IdlePower 0 W; ActivePower 0 W; DownPower 0 W; }';
  await routeTourScript(page, {
    version: 1, id: 'kept-open', title: 'Kept open', summary: 'What stays open.', start: { design: design(), view: 'deployment' },
    steps: [
      { id: 'first', title: 'First', try: 'Go on.', cues: [{ id: 'add', say: 'We press Add Host, and we open Search.', do: [
        { change: { add: server, to: 'Deployment' }, by: { open: { control: 'Add Host' } }, at: 'We press' },
        { press: { control: 'Search', in: 'Add to' }, at: 'we open' },
      ] }] },
      { id: 'second', title: 'Second', try: 'Go on.', cues: [{ id: 'look', say: 'The new host is still selected, and Search still open.' }] },
    ],
  });
  await page.clock.install();
  const { studio } = await openTour(page, { step: 'second' });
  await expect(studio.getByRole('form', { name: 'Host2 properties' }), 'the host Add Host made is selected').toBeVisible();
  await expect(studio.getByRole('group', { name: /^Add to/ }).getByRole('button', { name: 'Search', exact: true }),
    'the build bar\'s Search the first step opened').toHaveAttribute('aria-expanded', 'true');
});

test('a control that cannot be found is skipped: the action is done directly, with a warning', async ({ page }) => {
  const script = oneCue({ design: design(), view: 'architecture' }, 'We press Deployment through a button that is not there.', [
    { view: 'deployment', by: { fill: [{ press: 'No such button' }] }, at: 'We press Deployment' },
  ]);
  const { studio, warnings } = await play(page, script);
  await expect(studio.getByRole('button', { name: 'Deployment', exact: true })).toHaveAttribute('aria-pressed', 'true');
  expect(await Promise.all(warnings)).toEqual([
    'The guided tour\'s controls did not do the action, so it is done directly: "the control \\"No such button\\""',
  ]);
});
