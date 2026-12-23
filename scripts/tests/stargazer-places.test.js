// The place engine of Stargazer (js/voidbound/place-model.mjs, notebook.mjs): an exercise whose content lists
// `places` is played as five places on the ship, and its notebook writes itself from what the student has heard,
// run and decided. The plan is docs/superpowers/plans/2026-12-21-stargazer-adventure-exercise-1.md, sections 1 to 4
// and decisions D1 and D9. The engine is checked here on a small fixture exercise of its own, since Dead Air's places
// arrive with Group B; the tests on Dead Air's places are todo until then.
const assert = require('node:assert/strict');
const { test } = require('node:test');
// Parked (design section 25): Dead Air plays on the board now, not as five places with Kite's stops. The tests marked
// test.skip below describe the places and their guide (dead-air-places.mjs, dead-air-guide.mjs), which stay in the
// repository unused; the board is tested in stargazer-board.test.js.

const load = file => import('../../js/voidbound/' + file);
const right = choice => ({ choice, correct: true, tries: 1 });

// ---------------------------------------------------------------- The fixture: a toy exercise of five places

/**
 * Five places, one per step, each with one or two beats. The gauge panel draws its words from `gaugeText`, the same
 * table its beat's `shows(src)` reads, which is the pattern D9 asks of every panel.
 */
async function fixtureExercise() {
  const { emptyProducts } = await load('voyage-save.mjs');
  const gaugeText = { legend: 'Set the gauge', set: 'Gauge set to 10 ticks.' };
  const heard = id => (products, view) => Boolean(view?.heard?.has(id));
  const place = (id, step, scene, extra) => ({
    id, step, name: id[0].toUpperCase() + id.slice(1), backdrop: { scene },
    arrival: 'You arrive at the ' + id + '.', objective: 'Finish the ' + step + ' step here.',
    leave: { label: 'Leave the ' + id }, ...extra,
  });
  const content = {
    id: 'fixture', places: [
      place('deck', 'listen', 'bridge', {
        things: [
          { id: 'ada', label: 'Ada Lane', opens: 'ada' },
          { id: 'gauge', label: 'Gauge panel', opens: 'gauge', shownWhen: heard('leak') },
          { id: 'notebook', label: 'Notebook', opens: 'notebook' },
        ],
        talks: { ada: { speaker: 'ada', turns: ['leak'] } },
        beats: [
          { id: 'ask-ada', thing: 'ada', kite: { todo: 'Ask Ada first.' }, done: heard('leak') },
          {
            id: 'set-gauge', thing: 'gauge', kite: { todo: 'Set the gauge.', showed: { text: 'That gauge is a measure.', unrecorded: true } },
            concept: 'measure', shows: src => [src.gaugeText.legend, src.gaugeText.set],
            done: products => products.card.measure?.correct === true,
          },
        ],
      }),
      place('hold', 'diagnose', 'blackout', {
        greeting: { speaker: 'kite', text: 'I checked the hold before you came.', recorded: true },
        things: [{ id: 'breaker', label: 'Breaker panel', opens: 'gauge' }, { id: 'notebook', label: 'Notebook', opens: 'notebook' }],
        beats: [{ id: 'pull', thing: 'breaker', kite: { todo: 'Pull the breaker.' }, done: products => products.diagnose.ranBroken }],
      }),
      place('bay', 'design', 'core', {
        things: [{ id: 'console', label: 'Design console', opens: 'console' }, { id: 'instrument', label: 'Instrument', opens: 'instrument' }],
        beats: [{ id: 'move', thing: 'console', kite: { todo: 'Move the spare.' }, done: products => products.design.meetsCard }],
      }),
      place('helm', 'decide', 'bridge', {
        things: [{ id: 'cap', label: 'Captain Bo', opens: 'cap' }],
        talks: {
          cap: {
            speaker: 'cap', script: [
              { id: 'why', speaker: 'cap', text: 'Why did you change it?', unrecorded: true, answer: {
                kind: 'choose', choices: [{ id: 'rails', label: 'Different rails', correct: true, feedback: 'Right: one fault reaches one copy.' },
                  { id: 'more', label: 'More copies', correct: false, feedback: 'Copies on one rail fail together.' }],
                done: products => products.decide.tableAnswer?.correct === true,
                save: (products, answer) => { products.decide.tableAnswer = answer; },
              } },
              { id: 'thanks', speaker: 'cap', text: 'Then build it.', unrecorded: true },
            ],
          },
        },
        beats: [{ id: 'answer', thing: 'cap', kite: { todo: 'Answer the captain.' }, done: products => products.decide.tableAnswer?.correct === true }],
      }),
      place('drill', 'guard', 'blackout', {
        things: [{ id: 'breaker', label: 'Breaker panel', opens: 'gauge' }],
        beats: [{ id: 'check', thing: 'breaker', kite: { todo: 'Pull each rail.' }, done: products => products.guard.done }],
      }),
    ],
  };
  const entry = { content, panels: { gauge: () => ({ dispose() {} }) } };
  const scenario = {
    stakeholders: [{ id: 'ada', name: 'Ada Lane', intro: 'The pumps are quiet.', turns: [
      { id: 'leak', label: 'Where is the leak?', evidence: 'The leak is in rail A.', reply: 'The leak is in rail A. Rail B is dry.' },
    ] }],
  };
  return { content, entry, src: { gaugeText, scenario }, products: emptyProducts(), view: { heard: new Set(), pins: new Set() } };
}

// ---------------------------------------------------------------- A1. The place model and contract item 32

test('an exercise without places mounts the step views', async () => {
  const { exercises } = await load('exercise-registry.mjs');
  const { placeProblems, placeOf } = await load('place-model.mjs');
  for (const { content } of exercises.slice(1)) {
    assert.equal(content.places, undefined, content.id + ' has no places yet');
    assert.deepEqual(placeProblems(content, { content }), [], content.id);
    assert.equal(placeOf(content, 'listen'), null);
  }
});

test('places follow the five steps and every thing opens something', async () => {
  const { placeProblems } = await load('place-model.mjs');
  const { content, entry } = await fixtureExercise();
  assert.deepEqual(placeProblems(content, entry), []);

  const broken = { ...content, places: content.places.map(place => ({ ...place, things: [...place.things] })) };
  broken.places[1].things[0] = { ...broken.places[1].things[0], opens: 'nowhere' };
  assert.match(placeProblems(broken, entry).join('\n'), /breaker opens nowhere/);

  const reordered = { ...content, places: [content.places[1], content.places[0], ...content.places.slice(2)] };
  assert.match(placeProblems(reordered, entry).join('\n'), /listen, diagnose, design, decide and guard/);
});

test('a place says its arrival and objective in one sentence and Kite in at most two', async () => {
  const { placeProblems } = await load('place-model.mjs');
  const { content, entry } = await fixtureExercise();
  const places = [...content.places];
  places[0] = { ...places[0], arrival: 'You arrive. Ada waits.' };
  places[2] = { ...places[2], beats: [{ ...places[2].beats[0], kite: { todo: 'One. Two. Three.' } }] };
  const problems = placeProblems({ ...content, places }, entry).join('\n');
  assert.match(problems, /deck arrival says 2 sentences/);
  assert.match(problems, /bay beat move Kite todo says 3 sentences/);
});

test('every crew line in a talk script is recorded or marked unrecorded', async () => {
  const { placeProblems } = await load('place-model.mjs');
  const { content, entry } = await fixtureExercise();
  const places = [...content.places];
  const helm = places[3];
  const [first, second] = helm.talks.cap.script;
  places[3] = { ...helm, talks: { cap: { ...helm.talks.cap, script: [first, { ...second, unrecorded: undefined }] } } };
  assert.match(placeProblems({ ...content, places }, entry).join('\n'), /helm talk cap line thanks/);
});

test('a beat names a thing of its own place', async () => {
  const { placeProblems } = await load('place-model.mjs');
  const { content, entry } = await fixtureExercise();
  const places = [...content.places];
  places[4] = { ...places[4], beats: [{ ...places[4].beats[0], thing: 'ada' }] };
  assert.match(placeProblems({ ...content, places }, entry).join('\n'), /drill beat check is about ada/);
});

test('the things shown follow the products, in the place’s own order', async () => {
  const { thingsAt, placeOf } = await load('place-model.mjs');
  const { content, products, view } = await fixtureExercise();
  const deck = placeOf(content, 'listen');
  assert.deepEqual(thingsAt(deck, products, view).map(thing => thing.id), ['ada', 'notebook']);
  assert.deepEqual(thingsAt(deck, products, { ...view, heard: new Set(['leak']) }).map(thing => thing.id), ['ada', 'gauge', 'notebook']);
});

test('the open beat is the first one not done, and none once all are', async () => {
  const { openBeat, placeOf } = await load('place-model.mjs');
  const { content, products, view } = await fixtureExercise();
  const deck = placeOf(content, 'listen');
  assert.equal(openBeat(deck, products, view).id, 'ask-ada');
  const heardView = { ...view, heard: new Set(['leak']) };
  assert.equal(openBeat(deck, products, heardView).id, 'set-gauge');
  products.card.measure = right('ten');
  assert.equal(openBeat(deck, products, heardView), null);
});

test('beats become guide stops with one source of words', async () => {
  const { stopsFromPlaces } = await load('place-model.mjs');
  const { content } = await fixtureExercise();
  const stops = stopsFromPlaces(content.places);
  assert.equal(stops.length, content.places.flatMap(place => place.beats).length);
  assert.deepEqual(
    { id: stops[1].id, step: stops[1].step, target: stops[1].target, todo: stops[1].todo, showed: stops[1].showed, concept: stops[1].concept },
    { id: 'set-gauge', step: 'listen', target: 'gauge', todo: 'Set the gauge.', showed: 'That gauge is a measure.', concept: 'measure' },
  );
  assert.equal(stops[1].done, content.places[0].beats[1].done);
});

test('a beat’s other guide layers reach its stop unchanged', async () => {
  const { stopsFromPlaces } = await load('place-model.mjs');
  const { content } = await fixtureExercise();
  const followUps = ['a', 'b', 'c'];
  const beat = { ...content.places[0].beats[0], kite: { ...content.places[0].beats[0].kite, see: 'Ada runs the pumps.', why: 'She saw the leak.' }, followUps };
  const [stop] = stopsFromPlaces([{ ...content.places[0], beats: [beat] }]);
  assert.deepEqual([stop.see, stop.why, stop.followUps], ['Ada runs the pumps.', 'She saw the leak.', followUps]);
  assert.equal('yours' in stop, false, 'a layer the beat lacks is not invented');
});

test('words before the first action count the arrival, the objective and Kite’s silent first line', async () => {
  const { beforeActionWords } = await load('place-model.mjs');
  const { content } = await fixtureExercise();
  const deck = content.places[0];
  // "You arrive at the deck." 5 + "Finish the listen step here." 5 + "Ask Ada first." 3
  assert.equal(beforeActionWords(deck, deck.beats[0].kite.todo), 13);
  // A spoken first line is dialogue, counted apart (D1).
  assert.equal(beforeActionWords(deck, { text: 'Ask Ada first.', unrecorded: true }), 10);
});

test('the right path counts silent text and spoken lines apart, panel texts from their one table', async () => {
  const { placeWords, rightPath } = await load('place-model.mjs');
  const { content, src } = await fixtureExercise();
  const path = rightPath(content, src);
  const deck = path.filter(line => line.place === 'deck');
  assert.ok(deck.some(line => line.text === src.gaugeText.set && !line.spoken), 'the panel’s status is read from its table');
  assert.ok(deck.some(line => line.text === 'The leak is in rail A. Rail B is dry.' && line.spoken), 'a reply is spoken');
  assert.ok(deck.some(line => line.text === 'Where is the leak?' && line.spoken), 'the student’s question is spoken');
  assert.ok(deck.some(line => line.text === 'That gauge is a measure.' && line.spoken && !line.recorded), 'Kite’s line to record is spoken');

  const words = placeWords(content, src);
  const silent = text => text.split(/\s+/).length;
  const deckSilent = ['You arrive at the deck.', 'Finish the listen step here.', 'Ada Lane', 'Gauge panel', 'Notebook',
    'Ask Ada first.', 'Set the gauge.', src.gaugeText.legend, src.gaugeText.set, 'Leave the deck'].reduce((sum, text) => sum + silent(text), 0);
  assert.equal(words.byPlace.deck, deckSilent);
  assert.equal(words.spoken.byPlace.deck, ['The pumps are quiet.', 'Where is the leak?', 'The leak is in rail A. Rail B is dry.', 'That gauge is a measure.']
    .reduce((sum, text) => sum + silent(text), 0));
  assert.equal(words.total, Object.values(words.byPlace).reduce((sum, n) => sum + n, 0));
  // 5 + 5 + "Pull the breaker." 3, and Kite's recorded greeting.
  assert.deepEqual(words.before.hold, { silent: 13, spokenLines: 1 });
});

test('a beat and a thing only a wrong path meets are left out of the right path', async () => {
  const { placeWords, rightPath, placeProblems } = await load('place-model.mjs');
  const { content, entry, src } = await fixtureExercise();
  const before = placeWords(content, src).byPlace.deck;
  const deck = content.places[0];
  deck.things.push({ id: 'ada-again', label: 'Ada, once more', opens: deck.things[0].opens, wrongPathOnly: true });
  deck.beats.push({ id: 'ask-again', thing: 'ada-again', wrongPathOnly: true, kite: { todo: 'Ask Ada why it failed.' }, done: () => false });
  const texts = rightPath(content, src).map(line => line.text);
  assert.ok(!texts.includes('Ask Ada why it failed.'), 'the wrong path’s beat is not walked');
  assert.ok(!texts.includes('Ada, once more'), 'the wrong path’s thing is not counted');
  assert.equal(placeWords(content, src).byPlace.deck, before);
  assert.deepEqual(placeProblems(content, entry), []);
  deck.beats.at(-1).wrongPathOnly = 'yes';
  assert.match(placeProblems(content, entry).join(), /wrongPathOnly must be true or false/);
});

test('a spoken line over 30 words is reported, a recorded one marked as recorded', async () => {
  const { placeWords } = await load('place-model.mjs');
  const { content, src } = await fixtureExercise();
  const long = Array.from({ length: 31 }, (_, index) => 'word' + index).join(' ') + '.';
  const places = [...content.places];
  places[1] = { ...places[1], greeting: { ...places[1].greeting, text: long } };
  assert.deepEqual(placeWords({ ...content, places }, src).longSpoken, [{ place: 'hold', text: long, words: 31, recorded: true }]);
});

test('placeViews covers the five steps with the place view', async () => {
  // place-view.mjs touches the document only when a place is mounted, so Node can read its map.
  const { placeViews, renderPlace } = await load('place-view.mjs');
  const { content } = await fixtureExercise();
  const views = placeViews(content);
  assert.deepEqual(Object.keys(views), ['listen', 'diagnose', 'design', 'decide', 'guard']);
  assert.ok(Object.values(views).every(view => view === renderPlace));
});

test('the contract asks for places only of an exercise that has them', async () => {
  const { contractProblems } = await load('exercise-contract.mjs');
  const { loadEntry } = await load('exercise-registry.mjs');
  const deadAirEntry = await loadEntry('dead-air');
  const { content, entry } = await fixtureExercise();
  const withPlaces = { ...deadAirEntry, panels: entry.panels, content: { ...deadAirEntry.content, places: content.places } };
  const broken = { ...withPlaces, content: { ...withPlaces.content, places: content.places.slice(0, 4) } };
  assert.match(contractProblems(broken).join('\n'), /places must be five/);
  // With places, the intros of the step views are no longer asked for.
  assert.doesNotMatch(contractProblems({ ...withPlaces, content: { ...withPlaces.content, words: {} } }).join('\n'), /words\.listenIntro/);
  // Without places, the step views' intros are asked for again.
  assert.match(contractProblems({ ...deadAirEntry, content: { ...deadAirEntry.content, places: undefined, words: {} } }).join('\n'), /words\.listenIntro/);
});

// Dead Air's own places are checked against these rules in stargazer-content.test.js: the reading order of the things
// and D1's word limits ("Dead Air keeps D1’s word limits on its right path").

// ---------------------------------------------------------------- A3. The notebook

async function deadAirNotebook() {
  const { loadEntry } = await load('exercise-registry.mjs');
  const { emptyVoyage } = await load('voyage-save.mjs');
  const { notebookPages } = await load('notebook.mjs');
  const entry = await loadEntry('dead-air');
  const voyage = emptyVoyage();
  return { entry, content: entry.content, voyage, products: voyage.products['dead-air'], notebookPages };
}

const viewHeard = ids => ({ heard: new Set(ids), pins: new Set() });
const pageOf = (pages, id) => pages.find(page => page.id === id);

test('the notebook writes itself in the order met', async () => {
  const { content, entry, products, voyage, notebookPages } = await deadAirNotebook();
  const pages = notebookPages(content, entry, products, viewHeard(['air-need', 'deck', 'outage', 'coast']), voyage);
  assert.deepEqual(pages.map(page => page.id), ['clues', 'alarm', 'designs', 'record', 'concepts']);
  // Only a reply with evidence is a clue; the captain's look at the deck is not one.
  assert.deepEqual(pageOf(pages, 'clues').items.map(item => item.from), ['air-need', 'outage', 'coast']);
  assert.equal(pageOf(pages, 'clues').items[0].speaker, 'Minho Ko');
});

test('a run adds its sentence to the clues after what was heard', async () => {
  const { content, entry, products, voyage, notebookPages } = await deadAirNotebook();
  products.diagnose.ranBroken = true;
  const pages = notebookPages(content, entry, products, viewHeard(['outage']), voyage);
  const { run } = content.diagnose;
  const design = entry.design.options.find(option => option.id === run.optionId).build(entry.design.startingDesign());
  const sentence = entry.instrument.readout(entry.measuring.measure(design, { stimulusId: run.stimulusId }), design).sentence;
  const clues = pageOf(pages, 'clues').items;
  assert.deepEqual(clues.map(item => item.from), ['outage', 'run:' + run.optionId + ':' + run.stimulusId]);
  assert.equal(clues[1].text, sentence);
});

test('the alarm page is the card with the student’s own choices', async () => {
  const { content, entry, products, voyage, notebookPages } = await deadAirNotebook();
  const wrong = content.card.measure.choices.find(choice => !choice.correct);
  products.card.measure = { choice: wrong.id, correct: false, tries: 1 };
  const items = pageOf(notebookPages(content, entry, products, viewHeard([]), voyage), 'alarm').items;
  assert.equal(items.find(item => item.id === 'measure').text, wrong.label);
  assert.equal(items.find(item => item.id === 'source').text, content.card.given.find(part => part.id === 'source').text);
  assert.equal(items.find(item => item.id === 'stimulus'), undefined, 'a part not yet chosen is not written');
});

test('the record page is the record', async () => {
  const { content, entry, products, voyage, notebookPages } = await deadAirNotebook();
  const { recordLines, draftRecord } = await load('decision-record.mjs');
  const { qualityTable } = await load('quality-table.mjs');
  const optionId = 'passive-redundancy';
  products.design.optionId = optionId;
  products.decide.record = { ...draftRecord(content, qualityTable(entry, optionId, products), optionId), cost: 'An 8-tick wait.', revisitIf: ['both-rails'] };
  const pages = notebookPages(content, entry, products, viewHeard([]), voyage);
  assert.deepEqual(pageOf(pages, 'record').items, recordLines(products.decide.record, content));
  assert.equal(pageOf(pages, 'designs').items[0].table.rows.find(row => row.isYours).optionId, optionId);
});

test('before a record, the record and design pages are empty', async () => {
  const { content, entry, products, voyage, notebookPages } = await deadAirNotebook();
  const pages = notebookPages(content, entry, products, viewHeard([]), voyage);
  assert.deepEqual(pageOf(pages, 'record').items, []);
  assert.deepEqual(pageOf(pages, 'designs').items, []);
});

test.skip('the concepts page holds each background the student opened, in the order opened', async () => {
  const { content, entry, products, voyage, notebookPages } = await deadAirNotebook();
  const [first, second] = Object.keys(content.guide.concepts);
  voyage.guide.opened = [second, first];
  const items = pageOf(notebookPages(content, entry, products, viewHeard([]), voyage), 'concepts').items;
  assert.deepEqual(items.map(item => item.id), [second, first]);
  assert.equal(items[0].text, content.guide.concepts[second].text);
});
