// The place engine of Stargazer (js/voidbound/place-view.mjs, place-talk.mjs, notebook-view.mjs) in a browser, on a
// scratch page that mounts the exercise room with a small fixture exercise of five places, since Dead Air's places
// arrive with Group B (tests/stargazer-adventure-1.spec.js plays the real one). The page is served on the site's own
// origin, so it loads the game's modules and stylesheets as the game does. The model is tested in Node
// (scripts/tests/stargazer-places.test.js).
const { test, expect } = require('@playwright/test');
const { a11yCheckpoint } = require('./a11y-helpers');
const { contrastOnPaper, paletteOf, luminance } = require('./print-helpers');

const FIXTURE_URL = '/games/stargazer/places-fixture.html';
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const room = page => page.getByRole('dialog', { name: /Fixture/ });
const things = page => room(page).getByRole('navigation', { name: 'Things here' });
/** A talk with a crew member: the crew interview's frame, docked on the place's picture (place-crew-talk.mjs). */
const crewTalk = page => room(page).locator('.place-talk-dock iframe').contentFrame();

// The scratch page is the game's own page with the game's script left out: the room's markup, the stylesheets and
// the modules are the game's, and a fixture exercise whose places use what the engine offers is mounted in the room:
// a talk of crew turns, a panel drawn from the table its beat's `shows` reads, and the notebook.
const PLACE_STYLES = ['voidbound-place', 'voidbound-notebook'].map(name => `<link rel="stylesheet" href="/css/${name}.css">`).join('');
const SCRIPT = `<script type="module">
import { mountExerciseRoom } from '/js/voidbound/exercise-room.mjs';
import { placeViews, } from '/js/voidbound/place-view.mjs';
import { stopsFromPlaces } from '/js/voidbound/place-model.mjs';
import { mountGuide } from '/js/voidbound/guide-view.mjs';
import { emptyGuideRecord } from '/js/voidbound/guide.mjs';
import { emptyProducts } from '/js/voidbound/voyage-save.mjs';
import { crewScenario } from '/js/voidbound/crew-dialogue.mjs';
import { Interview } from '/js/stakeholder-interview/conversation.mjs';
import { mountNotebook } from '/js/voidbound/notebook-view.mjs';

const withGuide = !location.hash.includes('no-guide');
const scenario = crewScenario(0);
const session = new Interview(scenario);
const products = emptyProducts();
const voyage = { handbook: { unread: [] }, sheet: [] };
const heard = id => () => session.heard.has(id);
const gaugeText = { legend: 'Ring after', press: 'Set 10 ticks', set: 'Gauge set to 10 ticks.' };
const place = (id, step, scene, extra) => ({ id, step, name: id, backdrop: { scene },
  arrival: 'You arrive at the ' + id + '.', objective: 'Finish the ' + step + ' step here.', leave: { label: 'Leave the ' + id }, ...extra });
const later = { see: 'This is where the step happens.', why: 'Each step needs this.', followUps: ['f1', 'f2', 'f3'] };
const places = [
  place('deck', 'listen', 'bridge', {
    things: [
      { id: 'mara', label: 'Mara Chawla', opens: 'mara' },
      { id: 'gauge', label: 'Gauge panel', opens: 'gauge', shownWhen: heard('outage') },
      { id: 'notebook', label: 'Notebook', opens: 'notebook' },
    ],
    talks: { mara: { speaker: 'engineer', turns: ['outage'] } },
    beats: [
      { id: 'ask-mara', thing: 'mara', kite: { todo: 'Ask Mara what went dark.', ...later }, followUps: later.followUps, done: heard('outage') },
      { id: 'set-gauge', thing: 'gauge', kite: { todo: 'Set the gauge.', showed: 'That gauge is a measure.', ...later }, followUps: later.followUps,
        shows: src => [src.gaugeText.legend, src.gaugeText.press, src.gaugeText.set], done: p => p.card.measure?.correct === true },
    ],
  }),
  place('hold', 'diagnose', 'blackout', { things: [{ id: 'notebook', label: 'Notebook', opens: 'notebook' }],
    beats: [{ id: 'read', thing: 'notebook', kite: { todo: 'Read your notebook.', ...later }, followUps: later.followUps, done: () => false }] }),
  place('bay', 'design', 'core', { things: [{ id: 'notebook', label: 'Notebook', opens: 'notebook' }],
    beats: [{ id: 'read-2', thing: 'notebook', kite: { todo: 'Read your notebook.', ...later }, followUps: later.followUps, done: () => false }] }),
  place('helm', 'decide', 'bridge', { things: [{ id: 'notebook', label: 'Notebook', opens: 'notebook' }],
    beats: [{ id: 'read-3', thing: 'notebook', kite: { todo: 'Read your notebook.', ...later }, followUps: later.followUps, done: () => false }] }),
  place('drill', 'guard', 'blackout', { things: [{ id: 'notebook', label: 'Notebook', opens: 'notebook' }],
    beats: [{ id: 'read-4', thing: 'notebook', kite: { todo: 'Read your notebook.', ...later }, followUps: later.followUps, done: () => false }] }),
];
const steps = places.map(item => ({ id: item.step, label: item.name,
  done: () => item.beats.every(beat => beat.done(products, view())), next: () => ({ text: 'finish the ' + item.name, where: item.name }) }));
const followUp = question => ({ question, answer: 'It is part of the fixture. It has no more to it.' });
const guide = {
  setting: 'full', overview: { lead: 'Five places.', steps: Object.fromEntries(steps.map(step => [step.id, 'What happens here?'])) },
  problem: [{ id: 'where', variants: [{ text: 'We are on the deck. Mara knows what went dark.' }] }],
  steps: Object.fromEntries(steps.map(step => [step.id, { for: 'This step finds something out.', gave: 'That step gave us something.' }])),
  screens: {}, stops: stopsFromPlaces(places),
  concepts: { measure: { name: 'Measure', text: 'A measure says when a test fails. It has a number.', book: { href: '/SEBook/', label: 'SE Book' },
    check: { prompt: 'What does a measure need?', choices: [{ label: 'A number', correct: true, feedback: 'Right.' }, { label: 'A wish', correct: false, feedback: 'A wish cannot fail.' }] } } },
  followUps: { f1: followUp('What is this?'), f2: followUp('Why here?'), f3: followUp('What next?') },
};
const exercise = { id: 'fixture', number: 9, title: 'Fixture', places, steps, finished: { text: 'Done.', where: '' },
  ...(withGuide ? { guide } : {}) };
const view = () => ({ heard: session.heard, pins: session.pins, preface: { pending: [] } });
const getState = () => ({ voyage, products, view: view() });

let record = { ...emptyGuideRecord(), seen: ['overview'] };
const panels = {
  gauge(container, ctx) {
    const set = document.createElement('fieldset');
    const legend = document.createElement('legend');
    legend.textContent = gaugeText.legend;
    const press = document.createElement('button');
    press.type = 'button';
    press.textContent = gaugeText.press;
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    press.addEventListener('click', () => {
      ctx.change(p => { p.card.measure = { choice: 'ten', correct: true, tries: 1 }; });
      status.textContent = gaugeText.set;
    });
    set.append(legend, press, status);
    container.append(set);
    return { focus: () => press.focus(), dispose: () => set.remove() };
  },
};
const notebook = mountNotebook({ getPages: () => [{ id: 'clues', title: 'Clues', items: [...session.pins].map(id => ({
  from: id, speaker: 'Mara Chawla', text: session.entries.get(id).turn.evidence })) }] });
let kite = null;
const change = mutate => { mutate(products, voyage); roomView.refresh(); kite?.update(); };
const roomView = mountExerciseRoom({
  exercise, getState, views: placeViews(exercise),
  services: { entry: { content: exercise, panels }, scenario, session, change, notebook },
  onBridge() {}, onHandbook() {}, onSheet() {},
  onShown(stepId) { kite?.stepShown(stepId); },
});
if (withGuide) {
  kite = mountGuide(document.querySelector('#exercise-room'), {
    content: exercise, getState, record: () => record, change: mutate => { record = mutate(record); kite.update(); },
    handbook: { termButton: (id, label) => Object.assign(document.createElement('span'), { textContent: label }), introduce() {} },
    studioConsole: () => null, shownStep: () => roomView.shownStep(), topicOf: () => null,
  });
}
roomView.open('listen');
kite?.stepShown('listen');
document.documentElement.dataset.ready = 'true';
</script>`;

async function openFixture(page, { guide = true } = {}) {
  await page.route('**' + FIXTURE_URL, async route => {
    const game = await (await route.fetch({ url: new URL('/games/stargazer/', route.request().url()).href })).text();
    const body = game.replace(/<script type="module" src="[^"]*game\.mjs"><\/script>/, '')
      .replace(/(<link rel="stylesheet" href="[^"]*print-light\.css">)/, PLACE_STYLES + '$1')
      .replace('</body>', SCRIPT + '</body>');
    await route.fulfill({ contentType: 'text/html; charset=utf-8', body });
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(FIXTURE_URL + (guide ? '' : '#no-guide'));
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
  await expect(room(page)).toBeVisible();
}

test.describe('a place on the ship', () => {
  test.use({ viewport: { width: 1366, height: 860 } });

  test('things are buttons in reading order, and the backdrop holds no control', async ({ page }) => {
    await openFixture(page);
    await expect(things(page).getByRole('button')).toHaveText(['Mara Chawla', 'Notebook']);
    await expect(room(page).getByText('You arrive at the deck.')).toBeVisible();
    await expect(room(page).getByText('Finish the listen step here.')).toBeVisible();
    const backdrop = room(page).locator('.place');
    expect(await backdrop.locator('a, button, input, select, textarea, summary, [tabindex]').count()).toBe(0);
    const box = await backdrop.boundingBox();
    const hit = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('a, button, input, select, textarea, summary') ? 'control' : 'none',
      [box.x + box.width / 2, box.y + box.height / 3]);
    expect(hit).toBe('none');
    await a11yCheckpoint(page, 'stargazer place: arrival', { feature: 'stargazer' });
  });

  test('the leave button says what is missing while the step is open', async ({ page }) => {
    await openFixture(page);
    const leave = button(room(page), 'Leave the deck');
    await expect(leave).toHaveAttribute('aria-disabled', 'true');
    await leave.press('Enter');
    await expect(room(page).getByRole('status').filter({ hasText: 'Not yet.' })).toHaveText('Not yet. Ask Mara what went dark.');
    await expect(button(things(page), 'Mara Chawla')).toBeFocused();
  });

  test('the talk pins evidence on hearing it, and a new thing appears in its place', async ({ page }) => {
    await openFixture(page);
    await button(things(page), 'Mara Chawla').press('Enter');
    const talk = crewTalk(page);
    await talk.getByRole('group', { name: 'Ask Mara Chawla' }).getByRole('button', { name: 'What went dark during the jump?' }).press('Enter');
    // Her reply is on the stage at once, and the new pin is announced once.
    await expect(talk.locator('[data-stage-caption]')).toContainText('Both instances stopped when rail A tripped.');
    await expect(talk.getByRole('status').filter({ hasText: 'Added to your notebook.' })).toHaveCount(1);
    await expect(things(page).getByRole('button')).toHaveText(['Mara Chawla', 'Gauge panel', 'Notebook']);
    await button(things(page), 'Notebook').press('Enter');
    const notebook = page.getByRole('dialog', { name: 'Notebook' });
    await expect(notebook.getByRole('blockquote')).toContainText('Both instances stopped when rail A tripped. Rail B stayed live.');
    await a11yCheckpoint(page, 'stargazer place: notebook open', { feature: 'stargazer' });
    await page.keyboard.press('Escape');
    await expect(button(things(page), 'Notebook')).toBeFocused();
    await a11yCheckpoint(page, 'stargazer place: talk', { feature: 'stargazer' });
  });

  test('a panel sets a value and the step can be left', async ({ page }) => {
    await openFixture(page);
    await button(things(page), 'Mara Chawla').click();
    await crewTalk(page).getByRole('button', { name: 'What went dark during the jump?' }).click();
    await button(things(page), 'Gauge panel').press('Enter');
    await expect(button(room(page), 'Set 10 ticks')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(room(page).getByRole('status').filter({ hasText: 'Gauge set to 10 ticks.' })).toBeVisible();
    await expect(button(room(page), 'Leave the deck')).toHaveAttribute('aria-disabled', 'false');
  });

  for (const viewport of [{ width: 1360, height: 860 }, { width: 1024, height: 768 }]) {
    test(`Kite's panel shows a whole stop beside the place at ${viewport.width} by ${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await openFixture(page);
      const kite = room(page).getByRole('region', { name: 'Kite · Your guide' });
      await expect(kite.locator('.kite-guide-todo')).toHaveText('Ask Mara what went dark.');
      const controls = kite.locator('button:visible, summary:visible');
      expect(await controls.count()).toBeGreaterThanOrEqual(4);
      for (const control of await controls.all()) {
        const box = await control.boundingBox();
        expect(box.y + box.height, (await control.innerText()) + ' is within the viewport').toBeLessThanOrEqual(viewport.height);
        expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
      }
      // Beside the place, never over the thing it points at.
      const panel = await kite.boundingBox();
      const target = await button(things(page), 'Mara Chawla').boundingBox();
      expect(target.x + target.width <= panel.x || target.y >= panel.y + panel.height, 'Kite covers nothing he points at').toBe(true);
    });
  }

  test('without a guide, Kite says the open beat in the place', async ({ page }) => {
    await openFixture(page, { guide: false });
    const kite = room(page).getByRole('complementary', { name: 'Kite' });
    await expect(kite).toContainText('Ask Mara what went dark.');
    await button(things(page), 'Mara Chawla').click();
    await crewTalk(page).getByRole('button', { name: 'What went dark during the jump?' }).click();
    await expect(kite).toContainText('Set the gauge.');
    await a11yCheckpoint(page, 'stargazer place: no guide', { feature: 'stargazer' });
  });
});

test.describe('a place at 375 px wide', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test('stacks in reading order without horizontal scrolling', async ({ page }) => {
    await openFixture(page);
    await expect(things(page).getByRole('button')).toHaveText(['Mara Chawla', 'Notebook']);
    const overflow = await room(page).evaluate(node => [...node.querySelectorAll('.place-view, .place-view *')]
      .filter(item => item.getBoundingClientRect().right > document.documentElement.clientWidth + 1).length);
    expect(overflow).toBe(0);
    await a11yCheckpoint(page, 'stargazer place: 375 px', { feature: 'stargazer' });
  });
});

test.describe('the notebook in print', () => {
  test('prints on white paper with every text at AA contrast', async ({ page }) => {
    await openFixture(page);
    await button(things(page), 'Mara Chawla').click();
    await crewTalk(page).getByRole('button', { name: 'What went dark during the jump?' }).click();
    await page.evaluate(() => document.documentElement.classList.add('dark-mode'));
    await button(things(page), 'Notebook').click();
    const notebook = page.getByRole('dialog', { name: 'Notebook' });
    await expect(notebook).toBeVisible();
    await page.emulateMedia({ media: 'print' });
    await expect(room(page)).toBeHidden();
    const { background } = await paletteOf(notebook);
    expect(luminance(background), 'the notebook prints light').toBeGreaterThan(0.85);
    await expect(button(notebook, 'Print the notebook')).toBeHidden();
    const texts = notebook.locator('h2, h3, p, cite, dt, dd');
    expect(await texts.count()).toBeGreaterThan(2);
    for (const text of await texts.all()) {
      if (!(await text.isVisible())) continue;
      expect(await contrastOnPaper(text), (await text.innerText()) + ' on paper').toBeGreaterThanOrEqual(4.5);
    }
  });
});
