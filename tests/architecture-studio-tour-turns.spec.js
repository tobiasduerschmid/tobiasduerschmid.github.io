// A step's turn in the guided tour's panel (tour-turns.mjs, editor-tour-turn.mjs): a task with live checks, questions,
// and what Continue does with the student's work. Every test injects a small script of its own (routeTourScript), so
// nothing here depends on the first tour's wording. The tour keeps time with the page's clock, which the tests move.
const { expect, test } = require('@playwright/test');
const { auditInteractiveState } = require('./a11y-helpers');
const { openTour, routeTourScript } = require('./helpers/architecture-studio');

const button = (area, name) => area.getByRole('button', { name, exact: true });
const requirements = studio => studio.getByRole('region', { name: 'Requirements', exact: true });
const yourTurn = tour => tour.getByRole('group', { name: 'Your turn', exact: true });
const checklist = tour => yourTurn(tour).getByRole('list', { name: 'Checks' });
const check = (tour, say) => checklist(tour).getByRole('listitem').filter({ hasText: say });
const audit = { feature: 'architecture-studio', include: '[data-architecture-studio]' };

// A runnable design with one requirement: a worker that takes 10 jobs, one every 100 ms, each 10 ms of work.
const worker = `System "Worker" {
  Component worker : Worker { WaitingCapacity 8; }
  Library { ComponentType Worker { Port receive Input Job; Port done Output Job;
    On receive { Outcome { Probability 1; Duration 10 ms; Emit done; } } } }
  Deployment { Host Server { Lanes 1; MeanFailure never; MeanRepair never; IdlePower 0 W; ActivePower 0 W; DownPower 0 W; }
    Allocate worker To Server; }
  Workloads {
    Workload jobs { Target worker.receive; Completion worker.done; Schedule periodic; Start 0 ms; Interval 100 ms;
      Until 1000 ms; Deadline 1000 ms; }
    Experiment { Horizon 2000 ms; Replications 1; Seed 1; }
  }
  Review { Requirement FR-1 { Title "Jobs are done"; } }
}`;

const saved = { say: 'A second functional requirement is saved.', value: 'design.review.requirements.length', equals: 2 };
const writeRequirement = {
  task: 'Write the second functional requirement.',
  steps: ['Press + Functional requirement.', 'Under Title, write what else the system must do.', 'Press Save functional requirement.'],
  show: { control: '+ Functional requirement' },
  checks: [saved],
  records: ['Requirement FR-2'],
  complete: [{ add: 'Requirement FR-2 { Title "Jobs are reported"; }', to: 'Review' }],
};

/** A two-step tour of the worker in Requirements: the first step ends with `turn`. */
function turnTour(turn = writeRequirement) {
  return {
    version: 1, id: 'turns', title: 'Turns', summary: 'Practise one thing.', start: { design: worker, view: 'requirements' },
    steps: [
      { id: 'first', title: 'First', cues: [{ id: 'look', say: 'Here is the worker and its requirement.' }], turn },
      { id: 'second', title: 'Second', try: 'Look around.', cues: [{ id: 'on', say: 'Here we go on with the tour.' }] },
    ],
  };
}

/** Open the tour of `script` with the page's clock, start it and play to the first turn. */
async function toTurn(page, script) {
  await routeTourScript(page, script);
  await page.clock.install();
  const opened = await openTour(page);
  await button(opened.tour, 'Start tour').click();
  await expect.poll(async () => {
    await page.clock.runFor(2000);
    return yourTurn(opened.tour).isVisible();
  }, { intervals: [50], timeout: 60_000 }).toBe(true);
  return opened;
}

/** Write a functional requirement titled `title` through the Requirements view's form. */
async function writeOwnRequirement(studio, title) {
  const sheet = requirements(studio);
  await button(sheet, '+ Functional requirement').click();
  await sheet.getByLabel('Title', { exact: true }).fill(title);
  await button(sheet, 'Save functional requirement').click();
}

test('a task done by hand turns its check Done, says so once, and the student\'s record stands in the next step', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { studio, tour } = await toTurn(page, turnTour());
  await expect(yourTurn(tour).getByRole('heading', { name: 'Write the second functional requirement.' })).toBeVisible();
  await expect(yourTurn(tour).getByRole('listitem').filter({ hasText: 'Press Save functional requirement.' })).toBeVisible();
  await expect(check(tour, saved.say)).toHaveText(`Open ${saved.say}`);
  await expect(yourTurn(tour).getByText('Continue finishes what is still open.')).toBeVisible();
  // Every text the block's status region is given is one announcement.
  await page.evaluate(() => {
    window.turnAnnouncements = [];
    const status = document.querySelector('[data-studio-tour-turn-status]');
    new MutationObserver(() => { if (status.textContent) window.turnAnnouncements.push(status.textContent); })
      .observe(status, { childList: true, characterData: true, subtree: true });
  });

  await writeOwnRequirement(studio, 'Jobs are counted');
  await expect(check(tour, saved.say)).toHaveText(`Done ${saved.say}`);
  await studio.getByRole('button', { name: /^FR-1 / }).click();
  await expect.poll(() => page.evaluate(() => window.turnAnnouncements)).toEqual([`Done: ${saved.say}`]);
  await page.clock.runFor(1000);
  expect(await page.evaluate(() => window.turnAnnouncements), 'said once, not again at the next change').toEqual([`Done: ${saved.say}`]);

  await button(tour, 'Continue').click();
  await expect(tour.getByText(/^Tour step 2 of 2 · /).filter({ visible: true }).first()).toBeVisible();
  await expect(requirements(studio).getByText('Jobs are counted')).toBeVisible();
  await expect(requirements(studio).getByText('Jobs are reported'), 'the tour did not add its own as well').toHaveCount(0);
  await expect(tour.getByText(/The tour finished/)).toHaveCount(0);
});

test('a task left open is finished by Continue, which says what it finished', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { studio, tour } = await toTurn(page, turnTour());
  await expect(check(tour, saved.say)).toHaveText(`Open ${saved.say}`);
  const continueButton = button(tour, 'Continue');
  await expect(continueButton, 'Continue is always enabled').toBeEnabled();
  await continueButton.click();
  await expect(tour.getByText(`The tour finished what was still open: ${saved.say}`, { exact: true })).toBeVisible();
  await expect(requirements(studio).getByText('Jobs are reported')).toBeVisible();
});

test('the turn\'s show is ringed while the turn is open', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { studio, tour } = await toTurn(page, turnTour());
  const ring = studio.locator('.studio-tour-ring');
  await expect(ring).toBeVisible();
  const target = await button(requirements(studio), '+ Functional requirement').boundingBox();
  const ringed = await ring.boundingBox();
  expect(ringed.x).toBeLessThanOrEqual(target.x);
  expect(ringed.x + ringed.width).toBeGreaterThanOrEqual(target.x + target.width);
  await button(tour, 'Continue').click();
  await expect(ring).toBeHidden();
});

const question = {
  question: 'Where do you set how long a component works?',
  options: [
    { text: 'In its type\'s rule.', best: true, feedback: 'The rule says how long the work takes.' },
    { text: 'In the workload.', feedback: 'The workload says how often requests arrive.' },
  ],
};

test('a question shows the chosen answer\'s feedback, by keyboard too', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { tour } = await toTurn(page, turnTour({ ask: [question] }));
  const group = tour.getByRole('group', { name: question.question });
  await group.getByRole('radio', { name: 'In the workload.' }).check();
  await expect(group.getByRole('status')).toHaveText('Not the best answer. The workload says how often requests arrive.');
  await page.keyboard.press('ArrowUp');
  await expect(group.getByRole('radio', { name: 'In its type\'s rule.' })).toBeChecked();
  await expect(group.getByRole('status')).toHaveText('Best answer. The rule says how long the work takes.');
  await expect(group.getByRole('radio', { name: 'In its type\'s rule.' }), 'the answer keeps focus').toBeFocused();
  await expect(yourTurn(tour), 'the arrow keys answer, they do not leave the turn').toBeVisible();
});

const prediction = {
  question: 'Will every job be on time?',
  kind: 'prediction',
  options: [
    { text: 'Yes, each takes 10 ms.', best: true, feedback: 'You count one job\'s work. The run will test it.', resolved: 'The run agrees: every job was on time.' },
    { text: 'No, they wait for each other.', feedback: 'You expect jobs to overlap. The run will test it.', resolved: 'Jobs 100 ms apart never overlap here.' },
  ],
};

test('a prediction shows no mark until the design has run, then what the run says', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { studio, tour } = await toTurn(page, turnTour({
    task: 'Predict, then run.', steps: ['Choose your prediction.', 'Press Run simulation.'], ask: [prediction],
    checks: [{ say: 'The design has run.', run: 'current' }], complete: [{ run: 'simulation' }],
  }));
  const group = tour.getByRole('group', { name: prediction.question });
  await group.getByRole('radio', { name: 'No, they wait for each other.' }).check();
  await expect(group.getByRole('status')).toHaveText('You expect jobs to overlap. The run will test it.');
  await expect(check(tour, 'The design has run.')).toHaveText('Open The design has run.');
  await button(studio, 'Run simulation').click();
  await expect.poll(async () => {
    await page.clock.runFor(500);
    return group.getByRole('status').textContent();
  }, { timeout: 30_000 }).toBe('The run supports another answer: Yes, each takes 10 ms. Jobs 100 ms apart never overlap here.');
  await expect(check(tour, 'The design has run.')).toHaveText('Done The design has run.');
});

test('the turn at 375 px: in the panel, nothing wider than the window, the radio rows at least 24 px tall', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  const { tour } = await toTurn(page, turnTour({ ...writeRequirement, ask: [question] }));
  await expect(button(tour, 'More')).toBeVisible();
  await yourTurn(tour).scrollIntoViewIfNeeded();
  await expect(check(tour, saved.say)).toBeVisible();
  const overflow = await page.evaluate(() => {
    const block = document.querySelector('[data-studio-tour-turn]');
    return block.scrollWidth - block.clientWidth;
  });
  expect(overflow, 'the block does not scroll sideways').toBeLessThanOrEqual(0);
  for (const row of await yourTurn(tour).locator('.studio-tour-option').all()) {
    expect((await row.boundingBox()).height).toBeGreaterThanOrEqual(24);
  }
  const size = await yourTurn(tour).getByRole('radio').first().evaluate(radio => parseFloat(getComputedStyle(radio.labels[0]).fontSize));
  const body = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.studio-tour-subtitle')).fontSize));
  expect(size, 'answers are paragraph size').toBeGreaterThanOrEqual(body / 1.1 - 0.5);
});

test('the turn passes the WCAG audit in light and dark mode', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { tour } = await toTurn(page, turnTour({ ...writeRequirement, ask: [question] }));
  await tour.getByRole('radio', { name: 'In the workload.' }).check();
  await expect(tour.getByRole('group', { name: question.question }).getByRole('status')).not.toBeEmpty();
  await auditInteractiveState(page, 'Architecture Studio tour turn', audit);
});

test('a cue that opens the turn reads it aloud with the turn on screen; working meanwhile does not pause it', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const script = turnTour();
  script.steps[0].cues.push({
    id: 'your-turn', opens_turn: true,
    say: 'Your turn. Press + Functional requirement and write what else the worker must do, then save it. Take your time.',
  });
  await routeTourScript(page, script);
  await page.clock.install();
  const { studio, tour } = await openTour(page);
  await button(tour, 'Start tour').click();
  await expect.poll(async () => {
    await page.clock.runFor(500);
    return yourTurn(tour).isVisible();
  }, { intervals: [50], timeout: 30_000 }).toBe(true);
  await expect(tour.locator('[data-studio-tour-subtitle]')).toHaveText('Your turn.');
  await expect(check(tour, saved.say)).toHaveText(`Open ${saved.say}`);
  await expect(button(tour, 'Continue'), 'the main button goes on from the turn').toBeVisible();
  await expect(studio.locator('.studio-tour-ring'), 'the turn\'s control is ringed').toBeVisible();

  await writeOwnRequirement(studio, 'Jobs are counted');
  await expect(check(tour, saved.say)).toHaveText(`Done ${saved.say}`);
  await expect(tour.getByText('Paused, because you changed something.', { exact: false })).toHaveCount(0);
  await page.clock.runFor(2000);
  await expect(tour.locator('[data-studio-tour-subtitle]'), 'the instructions play on').not.toHaveText('Your turn.');

  await expect.poll(async () => {
    await page.clock.runFor(2000);
    return button(tour, 'Read the task again').isVisible();
  }, { intervals: [50], timeout: 30_000 }).toBe(true);
  await button(tour, 'Read the task again').click();
  await page.clock.runFor(100);
  await expect(tour.locator('[data-studio-tour-subtitle]')).toHaveText('Your turn.');
  await expect(check(tour, saved.say), 'the tour stays in the turn').toHaveText(`Done ${saved.say}`);
  await button(tour, 'Continue').click();
  await expect(requirements(studio).getByText('Jobs are counted')).toBeVisible();
});
