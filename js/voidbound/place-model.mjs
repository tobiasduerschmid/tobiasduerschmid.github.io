/**
 * The places of an exercise (contract item 32): each step shown as a location on the ship, with a backdrop, an
 * arrival line, one objective, the things the student can examine or operate, the beats in order with Kite's lines,
 * and a leave button. Pure: it reads the exercise's `content.places`, the products and the view the steps read
 * (exercise-loop.mjs). The view is place-view.mjs; the shape is section 1 of
 * docs/superpowers/plans/2026-12-21-stargazer-adventure-exercise-1.md with decision D9:
 *
 *   content.places = [{
 *     id, step, name,                         // `name` labels the rail
 *     backdrop: { scene },                    // one of PLACE_SCENES, the opening film's stills
 *     arrival, objective,                     // one sentence each, on-screen text
 *     greeting?: spokenLine,                  // a line a character says on arrival, after the objective
 *     things: [{ id, label, opens, shownWhen?(products, view) }],   // reading order; `opens` names a talk, a panel
 *                                             // of entry.panels, or 'console', 'instrument' or 'notebook'
 *     talks?: { [talkId]: { speaker, turns: [turnId] } | { speaker, script: [scriptLine] } },
 *     beats: [{ id, thing, kite: { todo?, showed? }, concept?, shows?(src) → [line], wrongPathOnly?, done(products, view) }],
 *     leave: { label },
 *   }]
 *   entry.panels = { [panelId]: (container, ctx) → { update?(), focus?(), dispose() } }
 *
 * - A Kite line (`kite.todo`, `kite.showed`) is a string, silent guide text, or a spokenLine Kite says.
 * - A spokenLine is `{ speaker?, text, recorded: true }` or `{ speaker?, text, unrecorded: true }`.
 * - `shows(src)` returns the texts the beat's panel or instrument draws on the right path, read from the same table
 *   the panel renders from, so the count and the screen cannot drift apart. A line is a string (silent) or a
 *   spokenLine.
 * - A scriptLine is `{ id, speaker, text, recorded | unrecorded, answer? }` (place-talk.mjs names the answers).
 * - `wrongPathOnly: true` marks a beat, or a thing, that only a student who went a wrong way meets (Kite's why
 *   question after a plan that gave another reason): the right path's word count leaves it out. Its
 *   `skipWhen(products, view)` says when this student does not meet it, so Kite neither opens it nor says what it
 *   showed.
 */
import { STEP_IDS } from './exercise-kinds.mjs';

export const PLACE_SCENES = Object.freeze(['bridge', 'blackout', 'core']);
/** What a thing can open besides a talk of its place and a panel of the entry. */
export const BUILT_IN_THINGS = Object.freeze(['console', 'instrument', 'notebook']);
/** The answer kinds of a crew line in a talk script (place-talk.mjs). */
export const ANSWER_KINDS = Object.freeze(['say', 'choose', 'write', 'pick-runs', 'pick-conditions']);
/** Reading order of the things of a place: people, then panels, then instruments, then the notebook. */
export const THING_KINDS = Object.freeze(['person', 'panel', 'instrument', 'notebook']);

const isText = value => typeof value === 'string' && value.trim().length > 0;
const isFunction = value => typeof value === 'function';
const sentenceCount = text => (String(text).match(/[.?!…](\s|$)/g) ?? []).length;
const wordCount = text => String(text).trim().split(/\s+/).filter(Boolean).length;

/** The place shown for step `stepId`, or null for an exercise without places. */
export function placeOf(content, stepId) {
  return content?.places?.find(place => place.step === stepId) ?? null;
}

/** What kind of thing `thing` is in `place`, one of THING_KINDS. */
export function thingKind(place, thing) {
  if (place.talks?.[thing.opens]) return 'person';
  if (thing.opens === 'instrument') return 'instrument';
  if (thing.opens === 'notebook') return 'notebook';
  return 'panel';
}

/** The things on screen now, in the place's order: those without `shownWhen`, and those whose `shownWhen` holds. */
export function thingsAt(place, products, view) {
  return place.things.filter(thing => !thing.shownWhen || thing.shownWhen(products, view))
    .map(({ id, label, opens }) => ({ id, label, opens }));
}

/** The first beat of `place` not yet done, or null once every beat is; a beat this student skips is never open. */
export function openBeat(place, products, view) {
  return place.beats.find(beat => !beat.skipWhen?.(products, view) && !beat.done(products, view)) ?? null;
}

/** The words of a Kite line, whether silent text or a spoken line. */
export const kiteText = line => (typeof line === 'string' ? line : line?.text);

/** Whether a Kite line is one Kite speaks, recorded or to record, rather than silent guide text. */
export const isSpoken = line => typeof line === 'object' && line !== null;

// The guide's layers a beat may carry besides Kite's todo and showed, passed to its stop unchanged (guide.mjs).
const KITE_LAYERS = ['see', 'why', 'yours'];
const STOP_FIELDS = ['followUps', 'retry', 'showMe', 'studio', 'skipWhen'];

/**
 * The beats of every place as the guide's stops (guide.mjs), so Kite's words have one source. A beat's `kite.see`,
 * `kite.why` and `kite.yours`, and its `followUps`, `retry`, `showMe` and `studio`, go to its stop as they are.
 */
export function stopsFromPlaces(places) {
  return places.flatMap(place => place.beats.map(beat => {
    const stop = { id: beat.id, step: place.step, target: beat.thing, todo: kiteText(beat.kite?.todo), showed: kiteText(beat.kite?.showed) };
    for (const layer of KITE_LAYERS) if (beat.kite?.[layer] !== undefined) stop[layer] = kiteText(beat.kite[layer]);
    for (const field of STOP_FIELDS) if (beat[field] !== undefined) stop[field] = beat[field];
    if (beat.concept) stop.concept = beat.concept;
    stop.done = beat.done;
    return stop;
  }));
}

/** The silent words a student reads before the first press: the arrival, the objective and Kite's first line if silent. */
export function beforeActionWords(place, firstKite) {
  const kite = isSpoken(firstKite) ? '' : firstKite ?? '';
  return [place.arrival, place.objective, kite].reduce((sum, text) => sum + wordCount(text), 0);
}

// ---------------------------------------------------------------- The right path, for the word limits (D1)

const silentLine = text => ({ text, spoken: false, recorded: false });
const spokenLine = ({ text, recorded }) => ({ text, spoken: true, recorded: recorded === true });
const pathLine = line => (typeof line === 'string' ? silentLine(line) : spokenLine(line));

function answerLines(answer) {
  if (!answer) return [];
  const choices = Array.isArray(answer.choices) ? answer.choices : [];
  const rightFeedback = choices.find(choice => choice.correct)?.feedback;
  return [answer.prompt, answer.label, ...choices.map(choice => choice.label), rightFeedback, answer.submitLabel]
    .filter(isText).map(silentLine);
}

function talkLines(talk, scenario) {
  if (talk.script) return talk.script.flatMap(line => [spokenLine(line), ...answerLines(line.answer)]);
  const person = scenario?.stakeholders.find(item => item.id === talk.speaker);
  if (!person) return [];
  const turns = talk.turns.map(id => person.turns.find(turn => turn.id === id)).filter(Boolean);
  return [
    ...(isText(person.intro) ? [spokenLine({ text: person.intro, recorded: true })] : []),
    ...turns.flatMap(turn => [turn.label, turn.reply].map(text => spokenLine({ text, recorded: turn.unrecorded !== true }))),
  ];
}

/**
 * Every text on screen on the right path, in order, as `{ place, beat, text, spoken, recorded }`: the arrival, the
 * objective, the greeting and the things' labels, then each beat's Kite instruction, its talk (the first time a beat
 * opens it), what its panel shows and what Kite says it showed, then the leave label. `src` holds the words the
 * game builds elsewhere: `src.scenario` the crew's turns, and whatever a beat's `shows` reads.
 */
export function rightPath(content, src = {}) {
  return (content.places ?? []).flatMap(place => {
    const at = beat => line => ({ place: place.id, beat, ...line });
    const talked = new Set();
    const talkOf = thing => {
      const talk = place.talks?.[thing?.opens];
      if (!talk || talked.has(thing.opens)) return [];
      talked.add(thing.opens);
      return talkLines(talk, src.scenario);
    };
    const things = place.things.filter(thing => !thing.wrongPathOnly);
    const arrival = [silentLine(place.arrival), silentLine(place.objective), ...(place.greeting ? [spokenLine(place.greeting)] : []),
      ...things.map(thing => silentLine(thing.label))].map(at(null));
    const beats = place.beats.filter(beat => !beat.wrongPathOnly).flatMap(beat => [
      ...(beat.kite?.todo ? [pathLine(beat.kite.todo)] : []),
      ...talkOf(place.things.find(thing => thing.id === beat.thing)),
      ...(beat.shows?.(src) ?? []).map(pathLine),
      ...(beat.kite?.showed ? [pathLine(beat.kite.showed)] : []),
    ].map(at(beat.id)));
    const unnamedTalks = things.flatMap(talkOf).map(at(null));
    return [...arrival, ...beats, ...unnamedTalks, at(null)(silentLine(place.leave.label))];
  });
}

/**
 * The words of the right path by place (D1): silent text (`byPlace`, `total`) apart from spoken lines (`spoken`),
 * every spoken line over 30 words (`longSpoken`), and what each place says before its first press (`before`).
 */
export function placeWords(content, src = {}) {
  const sum = (lines, place) => lines.filter(line => line.place === place).reduce((total, line) => total + wordCount(line.text), 0);
  const path = rightPath(content, src);
  const silent = path.filter(line => !line.spoken);
  const spoken = path.filter(line => line.spoken);
  const ids = content.places.map(place => place.id);
  const byPlace = Object.fromEntries(ids.map(id => [id, sum(silent, id)]));
  const spokenByPlace = Object.fromEntries(ids.map(id => [id, sum(spoken, id)]));
  const total = values => Object.values(values).reduce((all, n) => all + n, 0);
  return {
    byPlace, total: total(byPlace),
    spoken: { byPlace: spokenByPlace, total: total(spokenByPlace) },
    longSpoken: spoken.filter(line => wordCount(line.text) > 30)
      .map(({ place, text, recorded }) => ({ place, text, words: wordCount(text), recorded })),
    before: Object.fromEntries(content.places.map(place => {
      const first = place.beats[0]?.kite?.todo;
      return [place.id, { silent: beforeActionWords(place, first), spokenLines: (place.greeting ? 1 : 0) + (isSpoken(first) ? 1 : 0) }];
    })),
  };
}

// ---------------------------------------------------------------- Contract item 32

const voiced = line => line?.recorded === true || line?.unrecorded === true;

function placeShapeProblems(place, entry, say) {
  const where = place.id;
  if (!isText(place.id) || !isText(place.name)) say(`every place must have an id and a name.`);
  if (!PLACE_SCENES.includes(place.backdrop?.scene)) say(`${where} backdrop.scene must be one of ${PLACE_SCENES.join(', ')}.`);
  for (const field of ['arrival', 'objective']) {
    if (!isText(place[field])) say(`${where} ${field} must be text.`);
    else if (sentenceCount(place[field]) !== 1) say(`${where} ${field} says ${sentenceCount(place[field])} sentences; one.`);
  }
  if (!isText(place.leave?.label)) say(`${where} leave must have a label.`);
  if (place.greeting && (!isText(place.greeting.speaker) || !isText(place.greeting.text) || !voiced(place.greeting))) {
    say(`${where} greeting must have a speaker and text, and be recorded or marked unrecorded: true.`);
  }
}

function thingProblems(place, entry, say) {
  const where = place.id;
  if (!Array.isArray(place.things) || !place.things.length) return say(`${where} must list its things.`);
  const ids = place.things.map(thing => thing.id);
  for (const id of new Set(ids.filter((id, index) => ids.indexOf(id) !== index))) say(`${where} lists the thing ${id} twice.`);
  for (const thing of place.things) {
    if (!isText(thing.id) || !isText(thing.label)) say(`${where} thing ${thing.id} must have an id and a label.`);
    const opens = place.talks?.[thing.opens] || entry?.panels?.[thing.opens] || BUILT_IN_THINGS.includes(thing.opens);
    if (!opens) say(`${where} thing ${thing.id} opens ${thing.opens}, which is no talk, panel, console, instrument or notebook.`);
    if (thing.shownWhen !== undefined && !isFunction(thing.shownWhen)) say(`${where} thing ${thing.id} shownWhen must be a function.`);
    if (thing.wrongPathOnly !== undefined && typeof thing.wrongPathOnly !== 'boolean') say(`${where} thing ${thing.id} wrongPathOnly must be true or false.`);
  }
}

function talkProblems(place, say) {
  for (const [id, talk] of Object.entries(place.talks ?? {})) {
    const where = `${place.id} talk ${id}`;
    if (!isText(talk.speaker)) say(`${where} must name its speaker.`);
    if (Array.isArray(talk.turns) === Array.isArray(talk.script)) { say(`${where} must have either turns or a script.`); continue; }
    if (talk.turns && !talk.turns.every(isText)) say(`${where} turns must be turn ids.`);
    for (const line of talk.script ?? []) {
      if (!isText(line.id) || !isText(line.speaker) || !isText(line.text)) say(`${where} line ${line.id} must have an id, a speaker and text.`);
      if (!voiced(line)) say(`${where} line ${line.id} must be recorded or marked unrecorded: true.`);
      if (line.answer && !ANSWER_KINDS.includes(line.answer.kind)) say(`${where} line ${line.id} answer kind must be one of ${ANSWER_KINDS.join(', ')}.`);
    }
  }
}

function beatProblems(place, beatIds, say) {
  if (!Array.isArray(place.beats) || !place.beats.length) return say(`${place.id} must have its beats.`);
  const things = new Set((place.things ?? []).map(thing => thing.id));
  for (const beat of place.beats) {
    const where = `${place.id} beat ${beat.id}`;
    if (beatIds.has(beat.id)) say(`${where} appears twice in the exercise.`);
    beatIds.add(beat.id);
    if (!things.has(beat.thing)) say(`${where} is about ${beat.thing}, which is no thing here.`);
    if (!isFunction(beat.done)) say(`${where} needs done(products, view).`);
    if (beat.shows !== undefined && !isFunction(beat.shows)) say(`${where} shows must be a function of the sources.`);
    if (beat.concept !== undefined && !isText(beat.concept)) say(`${where} concept must name a guide concept.`);
    if (beat.wrongPathOnly !== undefined && typeof beat.wrongPathOnly !== 'boolean') say(`${where} wrongPathOnly must be true or false.`);
    if (beat.skipWhen !== undefined && !isFunction(beat.skipWhen)) say(`${where} skipWhen must be a function.`);
    for (const layer of ['todo', 'showed', ...KITE_LAYERS]) {
      const line = beat.kite?.[layer];
      if (line === undefined) continue;
      const text = kiteText(line);
      if (!isText(text)) say(`${where} Kite ${layer} must be text.`);
      else if (sentenceCount(text) > 2) say(`${where} Kite ${layer} says ${sentenceCount(text)} sentences; at most two.`);
      if (isSpoken(line) && !voiced(line)) say(`${where} Kite ${layer} is spoken, so it must be recorded or marked unrecorded: true.`);
    }
  }
}

/**
 * Every way the places of `content` break contract item 32, in words; empty for an exercise without places, whose
 * step views are mounted as before. `entry.panels` are the panels a thing may open.
 */
export function placeProblems(content, entry) {
  if (content.places === undefined) return [];
  const problems = [];
  const say = text => problems.push(text);
  const { places } = content;
  if (!Array.isArray(places) || places.map(place => place.step).join() !== STEP_IDS.join()) {
    say('places must be five, one per step: listen, diagnose, design, decide and guard, in that order.');
  }
  if (!Array.isArray(places)) return problems;
  const ids = places.map(place => place.id);
  for (const id of new Set(ids.filter((id, index) => ids.indexOf(id) !== index))) say(`the place id ${id} is used twice.`);
  for (const id of Object.keys(entry?.panels ?? {})) if (!isFunction(entry.panels[id])) say(`panel ${id} must be a mount function.`);
  const beatIds = new Set();
  for (const place of places) {
    placeShapeProblems(place, entry, say);
    thingProblems(place, entry, say);
    talkProblems(place, say);
    beatProblems(place, beatIds, say);
  }
  return problems;
}
