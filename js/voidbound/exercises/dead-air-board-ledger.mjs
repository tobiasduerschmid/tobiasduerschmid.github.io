// Dead Air's ledger on the board (design sections 23 and 25), phase 1 "Understand": every line on screen, in the
// order of the beats, and what each moment adds to what the student knows, was told, has seen and has done.
// scripts/tests/stargazer-ledger.test.js walks it; the walker is student-ledger.mjs.
//
// Phases 2 and 3 have their own ledger (dead-air-board-phases-ledger.mjs), which starts from `understandLedger`, what
// the student holds when phase 1 ends. Dead Air's content keeps the five places' texts (card, diagnose, design,
// decide, guard) for the phases still to come; they are not on screen on the board and are listed off screen.
//
// The path walked: the guide at full, every background opened, the student pointing at the primary alone.
import { deadAir } from './dead-air.mjs';
import { boardRuns } from './dead-air-board-runs.mjs';
import { cards } from '../handbook-cards.mjs';
import { missions } from '../voyage.mjs';
import { airSentence, followUpsAt, sayOf, stripEvents } from '../board-model.mjs';
import { expectationWords } from './dead-air-board.mjs';
import { STRUCTURE_GIVEN } from './dead-air-board-parts.mjs';
import { textRefs } from '../student-ledger.mjs';
import { vocabulary as placesVocabulary, facts as placesFacts } from './dead-air-ledger.mjs';
import { readFileSync } from 'node:fs';
import yaml from 'js-yaml';

const board = deadAir.board;
const { concepts, followUps, problem } = board.kite;
const conceptPictures = yaml.load(readFileSync(new URL('../../../_data/stargazer_concepts.yml', import.meta.url), 'utf8')).pictures;

/** Words a line may use only once moment `by` has introduced them. */
export const vocabulary = [
  { id: 'architecture-view', pattern: /\bArchitecture view\b/, by: 'loop-sensor' },
  { id: 'sensor', pattern: /\bsensor\b/i, by: 'loop-sensor' },
  { id: 'controller', pattern: /\bcontrollers?\b/i, by: 'loop-reading' },
  { id: 'command', pattern: /\bcommands?\b/i, by: 'loop-controller' },
  { id: 'loop', pattern: /\bloop\b/i, by: 'loop-fans' },
  { id: 'computer', pattern: /\bcomputers?\b/i, by: 'loop-fans' },
  { id: 'tick', pattern: /\bticks?\b/i, by: 'watch-run-normal' },
  { id: 'air-strip', pattern: /\bair strip\b/i, by: 'board-arrival' },
  { id: 'availability-view', pattern: /\bAvailability view\b/, by: 'survive-spares' },
  { id: 'primary', pattern: /\bprimary\b/i, by: 'survive-spares' },
  { id: 'spare', pattern: /\bspare\b/i, by: 'survive-spares' },
  { id: 'watchdog', pattern: /\bwatchdog\b/i, by: 'survive-watchdog' },
  { id: 'heartbeat', pattern: /\bheartbeats?\b/i, by: 'survive-watchdog' },
  { id: 'drill', pattern: /\bdrill/i, by: 'survive-drill' },
  { id: 'rail', pattern: /\brails?\b/i, by: 'jump-run' },
  { id: 'rail-a', pattern: /\brail A\b|\bRailA\b/i, by: 'jump-run' },
  { id: 'coast', pattern: /\bcoast/i, by: 'survive-drill-seen' },
  { id: 'deployment-view', pattern: /\bDeployment\b/, by: 'where-computers' },
  { id: 'reserve-computer', pattern: /\breserve (battery|computer)\b/i, by: 'where-others' },
  { id: 'rail-b', pattern: /\brail B\b|\bRailB\b/i, by: 'where-others' },
  { id: 'single-point', pattern: /\bsingle point of failure\b/i, by: 'where-named' },
];

/** What a question needs, with the moment it arrives. */
export const facts = [
  { id: 'loop-parts', kind: 'told', by: 'loop-fans', text: 'The sensor measures, the controller decides, the fans act: a loop.' },
  { id: 'normal-run', kind: 'seen', by: 'watch-normal-seen', text: 'In normal operation a command reaches the fans every 2 ticks and the air keeps moving.' },
  { id: 'watchdog-wakes', kind: 'told', by: 'survive-watchdog', text: 'A watchdog hears the primary’s heartbeat and wakes the warm spare when it stops.' },
  { id: 'drill-takeover', kind: 'seen', by: 'survive-drill-seen', text: 'When the primary’s program stopped, the warm spare took over and the air kept moving.' },
  { id: 'jump-air-stopped', kind: 'seen', by: 'jump-seen', text: 'When rail A failed, the fans coasted for 16 ticks after their last command and the air stopped.' },
  { id: 'computers-rails', kind: 'told', by: 'where-others', text: 'Three computers: one fed by rail A, one by the reserve battery, one by rail B.' },
  { id: 'expected-dark', kind: 'done', by: 'where-pick', text: 'The student pointed at what they expected to lose power when rail A fails.' },
  { id: 'both-dark', kind: 'seen', by: 'where-compared', text: 'Everything on the rail A computer, both oxygen controllers included, lost power.' },
];

/** What the student finds out at moment `by`; a line before it that says it gives it away. */
export const findings = [
  {
    id: 'both-lost-power', by: 'where-compared',
    pattern: /\b(both|two)\b[^.;]*\b(controllers?|copies)\b[^.;]*\b(lost|lose|dark|share\w*)\b|\bshar\w* (a |the )?rail\b|\bsame (rail|computer)\b/i,
  },
  { id: 'spare-dark', by: 'where-compared', pattern: /\bspare\b[^.]*\b(went dark|lost power|no power)\b/i },
];

// ------------------------------------------------ Reading the board

const stopOf = (beatId, stopId) => board.beats.find(beat => beat.id === beatId).stops.find(stop => stop.id === stopId);
const beatOf = beatId => board.beats.find(beat => beat.id === beatId);

/** What Kite shows at a stop: his words, what to do, the act's buttons. */
function stopLines(beatId, stopId, src) {
  const stop = stopOf(beatId, stopId);
  return [sayOf(stop, src.facts), stop.todo ?? '', stop.act?.label ?? '', stop.act?.skip ?? '', stop.act?.again ?? '', ...offers(beatId, stopId, src)];
}

/** What a stop offers: its beat's "Why?" and the follow-ups open there, with Kite's answers. */
function offers(beatId, stopId, src) {
  const beat = beatOf(beatId);
  return [beat.why, ...followUpsAt(beat, stopOf(beatId, stopId)).flatMap(id => {
    const item = followUps[id];
    const card = item.card && src.cards.find(entry => entry.id === item.card);
    return [item.question, ...(card ? [card.definition, card.example] : [item.answer].flat())];
  })];
}

/** A background as Kite offers it once its stop is done, with its picture's description and closing question. */
function background(id) {
  const concept = concepts[id];
  const picture = conceptPictures.find(item => item.id === concept.picture?.id);
  return [concept.name, concept.book.label, concept.text, picture?.description ?? '', concept.check.prompt,
    ...concept.check.choices.flatMap(item => [item.label, item.feedback])];
}

const variant = (slot, index) => problem.find(item => item.id === slot).variants[index].text;
// The strip after a run: its sentence, and its key, which names the states shown so far.
const KEY = { driven: 'Driven', coasting: 'Coasting', stopped: 'Stopped' };
const shownStates = (src, ids) => [...new Set(ids.flatMap(id => src.facts[id].cells.map(cell => cell.air)))].map(air => KEY[air]);
// From yesterday's drill on, a run whose stop asks for it (`act.duty`) adds who was on duty: a row per controller, the
// drill's events over them, every tenth tick numbered, and their key.
const dutyOf = id => board.beats.flatMap(beat => beat.stops).some(stop => stop.act?.stimulus === id && stop.act.duty);
const strip = (src, id, parts = false, before = []) => [airSentence(src.facts[id], { title: board.stimuli[id].label, parts, names: src.names }),
  ...shownStates(src, [...before, id]), 'Command reached the fans', ...(parts ? ['Power', 'No power', ...src.facts[id].lost.map(item => board.parts[item].label)] : []),
  ...(dutyOf(id) ? ['Primary on duty', 'Spare on duty', 'Events', 'Tick',
    ...stripEvents(src.facts[id], item => board.parts[item]?.label ?? item).map(event => event.words)] : [])];

/** Every moment in order, one per stop of phase 1, with the backgrounds and "Where are we?" where they first show. */
export const moments = [
  { id: 'bridge-line', where: 'Bridge, the mission line', speaker: 'engineer', recorded: true, text: src => [src.mission.dialogue] },
  {
    id: 'board-arrival', where: 'The board, first look', speaker: 'kite',
    text: () => [...board.phases.map(phase => phase.label), board.phases[0].now, 'Air strip', 'No run yet.',
      // The Studio's refusal of a drag names a given part: on screen only when the student tries one. The computers
      // and cables are drawn only from the Deployment view on, so their refusals are walked there.
      ...board.studio.mission.given.filter(item => !STRUCTURE_GIVEN.includes(item)).map(item => 'Given by the exercise: ' + item.name + ' cannot be changed here.'),
      variant('broke', 0), variant('job', 0), variant('known', 0), variant('phase', 0)],
  },
  { id: 'loop-hello', where: 'Kite, Architecture view', speaker: 'kite', text: src => [...stopLines('loop', 'hello', src)] },
  { id: 'loop-sensor', where: 'Kite, Architecture view, the sensor highlighted', speaker: 'kite', text: src => stopLines('loop', 'sensor', src) },
  { id: 'loop-edges', where: 'Kite, the sensor still highlighted, its edges', speaker: 'kite', text: src => stopLines('loop', 'edges', src) },
  { id: 'loop-reading', where: 'Kite, the reading’s line highlighted', speaker: 'kite', text: src => stopLines('loop', 'reading', src) },
  { id: 'loop-controller', where: 'Kite, the controller highlighted', speaker: 'kite', text: src => stopLines('loop', 'controller', src) },
  { id: 'loop-fans', where: 'Kite, the fans highlighted', speaker: 'kite', text: src => stopLines('loop', 'fans', src) },
  { id: 'watch-run-normal', where: 'Kite, Run normal operation', speaker: 'kite', text: src => [...stopLines('watch', 'run-normal', src)] },
  { id: 'watch-normal-seen', where: 'Air strip and Kite after the run', speaker: 'kite', text: src => [...strip(src, 'normal'), ...stopLines('watch', 'normal-seen', src)] },
  { id: 'survive-spares', where: 'Kite, Availability view, the spare highlighted', speaker: 'kite', text: src => [...stopLines('survive', 'spares', src)] },
  { id: 'survive-watchdog', where: 'Kite, the watchdog highlighted', speaker: 'kite', text: src => stopLines('survive', 'watchdog', src) },
  { id: 'survive-times', where: 'Kite, the watchdog’s box and its times', speaker: 'kite', text: src => stopLines('survive', 'times', src) },
  { id: 'survive-drill', where: 'Kite, Run yesterday’s drill', speaker: 'kite', text: src => stopLines('survive', 'drill', src) },
  {
    id: 'survive-drill-seen', where: 'Air strip and Kite after the drill', speaker: 'kite',
    text: src => [...strip(src, 'program-stop', false, ['normal']), ...stopLines('survive', 'drill-seen', src), variant('known', 1)],
  },
  { id: 'survive-drill-why', where: 'Kite, the watchdog’s box: why the wait was that long', speaker: 'kite', text: src => stopLines('survive', 'drill-why', src) },
  { id: 'survive-bg-warm-spare', where: 'Kite, background', speaker: 'kite', question: true, needs: ['drill-takeover'], text: () => background('warm-spare') },
  { id: 'jump-run', where: 'Kite, Run the jump', speaker: 'kite', text: src => [...stopLines('jump', 'run-jump', src)] },
  { id: 'jump-seen', where: 'Air strip and Kite after the jump', speaker: 'kite', text: src => [...strip(src, 'rail-a', false, ['normal', 'program-stop']), ...stopLines('jump', 'jump-seen', src)] },
  { id: 'jump-bg-process-control', where: 'Kite, background', speaker: 'kite', text: () => background('process-control') },
  { id: 'where-computers', where: 'Kite, Deployment view, rail A’s computer highlighted', speaker: 'kite', text: src => [...stopLines('where', 'computers', src),
    ...STRUCTURE_GIVEN.map(item => 'Given by the exercise: ' + item.name + ' cannot be changed here.')] },
  { id: 'where-others', where: 'Kite, the reserve computer highlighted', speaker: 'kite', text: src => stopLines('where', 'others', src) },
  {
    id: 'where-pick', where: 'Kite, pointing at what will lose power', speaker: 'kite', question: true, needs: ['computers-rails', 'jump-air-stopped'],
    text: src => [...stopLines('where', 'pick', src), ...Object.values(board.parts).map(part => part.label)],
  },
  {
    id: 'where-compared', where: 'Air strip with the parts, and Kite after the replay', speaker: 'kite',
    text: src => [...strip(src, 'rail-a', true, ['normal', 'program-stop']), ...stopLines('where', 'compared', src), variant('known', 2),
      // The other paths: pointing at parts that kept power (three or more are not named), and skipping.
      ...expectationWords(['fans', 'Reserve', 'RailB'], src.facts['rail-a'].lost), ...expectationWords(['Reserve', 'RailB'], src.facts['rail-a'].lost),
      ...expectationWords(null, src.facts['rail-a'].lost)],
  },
  { id: 'where-named', where: 'Kite, naming what was seen', speaker: 'kite', text: src => [...stopLines('where', 'named', src), variant('phase', 1)] },
  { id: 'where-bg-shared-cause', where: 'Kite, background', speaker: 'kite', question: true, needs: ['both-dark'], text: () => background('shared-cause') },
  // Phase 1 ends as the strip moves to Requirements; phase 2's lines are walked by dead-air-board-phases-ledger.mjs.
  { id: 'criteria-holding', where: 'The board, Requirements now', speaker: 'kite', text: () => [board.phases.find(phase => phase.id === 'criteria').now] },
  // Phases 2 and 3 on the board: Kite's stops, as the beats show them. Their crew lines and feedback are walked in
  // order, on five students' paths, by dead-air-board-phases-ledger.mjs.
  { id: 'criteria-crew', where: 'Kite, Requirements, the crew waiting', speaker: 'kite', text: src => stopLines('talk', 'crew', src) },
  // Its cards, keys and Kite's lines on them are walked in order by dead-air-board-phases-ledger.mjs.
  { id: 'criteria-sort', where: 'Kite, Requirements, sorting what the crew said', speaker: 'kite', text: src => stopLines('talk', 'sort', src) },
  ...['intro', 'failures', 'conditions', 'measure', 'limit', 'try'].map(stopId => ({
    id: 'criterion-' + stopId, where: 'Kite, building your scenarios', speaker: 'kite', text: src => stopLines('criterion', stopId, src),
  })),
  { id: 'criteria-known', where: 'Where are we?, your scenarios signed off', speaker: 'kite', text: () => [variant('known', 3), variant('phase', 2)] },
  { id: 'skipped-known', where: 'Where are we?, for a student who moved ahead', speaker: 'kite', text: () => [variant('known', 4), variant('known', 5), variant('phase', 3)] },
  { id: 'design-work', where: 'Kite, Design', speaker: 'kite', text: src => [board.phases.find(phase => phase.id === 'design').now, ...stopLines('design', 'work', src)] },
  { id: 'design-done', where: 'The board, the exercise done', speaker: 'kite', text: () => [board.phases.find(phase => phase.id === 'design').holding] },
];

export const recordedBreaks = [];

// The content's texts outside the board are the five places' and steps', kept for phases 2 and 3 and not on screen.
export const offScreen = [...textRefs(deadAir).filter(({ path }) => !path.startsWith('board.'))
  .map(({ text }) => ({ text, why: 'the five places’ and steps’ content, not shown on the board (design section 25)' })),
  // The guess comparison lists parts in the pointing task's order, the reserve computer first: it is read only with a
  // capital, at the start of a sentence (“The reserve computer kept its power.”), which where-compared walks.
  { text: board.parts.Reserve.said, why: 'read only at the start of a sentence of the guess comparison, walked capitalised in where-compared' },
  // A cable is named in a strip's sentence only by a drill that stalls it: the after-jump drills of phase 3.
  ...Object.values(board.selections).map(text => ({ text, why: 'named in the strip’s sentence of a drill that stalls a cable, phase 3 only' }))];

export const units = ['understand'];
export const worthFindingOut = {
  understand: 'The warm spare survives a stopped program, yet one rail failing takes it out with the primary: a single point of failure only the Deployment view shows.',
};

/** The words on screen, built from the game's own modules and from a Studio run of every stimulus. */
export async function sources() {
  const { analyzeArchitecture } = await import('../../architecture-studio/analysis.mjs');
  const runs = {};
  for (const id of Object.keys(board.stimuli)) {
    const model = boardRuns.prepare(boardRuns.design(), id);
    runs[id] = boardRuns.read(analyzeArchitecture(model), model, id);
  }
  return {
    mission: missions[deadAir.missionIndex], cards, facts: { ...runs, picked: ['primary'] },
    names: id => board.parts[id]?.said ?? board.selections?.[id] ?? id,
  };
}

// Exercises 2 to 5 were written after the five places and assume what they taught (the scenario card, the coach,
// breakers and the rest). Until phases 2 and 3 teach it on the board, Dead Air hands that on as before.
const carries = { vocabulary: placesVocabulary, facts: placesFacts };

export const ledger = { vocabulary, facts, findings, moments, recordedBreaks, offScreen, units, worthFindingOut, sources, carries };

/**
 * What the student holds when phase 1 ends, for the ledger of phases 2 and 3 to start from: its terms and facts
 * (student-ledger.mjs carriedLedger reads this shape), and the moment phase 1 ends on.
 */
export const understandLedger = Object.freeze({ vocabulary, facts, endsAt: 'criteria-holding' });
