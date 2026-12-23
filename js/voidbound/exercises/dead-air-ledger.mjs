// Dead Air's ledger (design section 23), as the five places show it: in the order a student meets them, every line
// on screen, from the bridge line through the bridge, engineering, the software bay, the bridge again and the drill,
// and what each moment adds to what the student knows (terms), has been told, has seen and has done.
// scripts/tests/stargazer-ledger.test.js walks it.
//
// - `vocabulary`: words the student must have met before a line may use them; `by` is the moment that introduces
//   each one ('opening' for what the opening film told).
// - `facts`: what a question needs to be answerable, each with the moment it arrives and its kind.
// - `findings`: what the student is meant to find out at moment `by`; no line before it may say it.
// - `moments`: in order, ids `<place>-<what>`. `text(src)` returns the lines shown there, read from the places
//   (dead-air-places.mjs), the panels' tables (dead-air-panels.mjs), Kite's guide and the crew's interview, so no
//   sentence is typed here; `recorded` marks lines that keep their recorded words; a question lists the facts it
//   `needs`.
// - `recordedBreaks`: the rule a recorded line breaks, listed for re-recording instead of rewording.
// - `offScreen`: content strings the student never reads as a line in the places, each with why.
// - `worthFindingOut`: the one thing each place carries (rule 7).
// - `sources()`: the words on screen, built from the game's own modules, which `moments` and the beats' `shows` read.
// The walker is student-ledger.mjs; `ledger` below is this exercise's ledger in its shape.
//
// The path is the guided one: Mara on the intercom first, then the captain; a plan with the right reason; the warm
// spare kept. Wrong-path texts (refusals, who-knows lines, wrong feedback) are walked where they first can appear.
import { deadAir, listenScenario } from './dead-air.mjs';
import { deadAirGuide } from './dead-air-guide.mjs';
import { startingDesign, options, withTimeout } from './dead-air-design.mjs';
import { entry } from './dead-air-entry.mjs';
import { alarmPanel, breakerPanel, rackPanel } from './dead-air-panels.mjs';
import { crewScenario } from '../crew-dialogue.mjs';
import { missions } from '../voyage.mjs';
import { cards } from '../handbook-cards.mjs';
import { airReadout, ASSUMPTIONS } from '../air-instrument.mjs';
import { measure, measureAll } from '../measure.mjs';
import { qualityTable } from '../quality-table.mjs';
import { draftRecord, recordLines, revisitChoices, runChoices } from '../decision-record.mjs';
import { kiteText } from '../place-model.mjs';
import { textRefs } from '../student-ledger.mjs';
import { readFileSync } from 'node:fs';
import yaml from 'js-yaml';

// Kite's pictures with their descriptions, from their one source (the stage page reads the same file). The ledger
// runs only in Node, in the tests and the walk script.
const conceptPictures = yaml.load(readFileSync(new URL('../../../_data/stargazer_concepts.yml', import.meta.url), 'utf8')).pictures;
const pictureOf = concept => conceptPictures.find(item => item.id === concept.picture?.id);

// Parked with the five places (design section 25): Dead Air now plays on the board, whose ledger is
// dead-air-board-ledger.mjs and carries this one's terms and facts on to exercises 2 to 5. Its guide is the places'.
const guide = deadAir.guide ?? deadAirGuide;

/** Words a line may use only once the moment `by` has introduced them. */
export const vocabulary = [
  { id: 'two-controllers', pattern: /\b(both|two) (oxygen )?controllers\b/i, by: 'bridge-line' },
  { id: 'alarm', pattern: /\balarm\b/i, by: 'bridge-arrival' },
  // The rail of places names the drill from the start.
  { id: 'drill', pattern: /\bdrill\b/i, by: 'bridge-arrival' },
  // Kite's panel is what exercises 2 to 5 call the coach.
  { id: 'coach', pattern: /\bcoach\b/i, by: 'guide-overview' },
  { id: 'spare', pattern: /\bspare\b/i, by: 'bridge-mara-intro' },
  { id: 'rail', pattern: /\brails?\b/i, by: 'bridge-a-outage' },
  { id: 'rail-a', pattern: /\brail A\b|\bRailA\b/i, by: 'bridge-a-outage' },
  { id: 'rail-b', pattern: /\brail B\b|\bRailB\b|\bon B\b/i, by: 'bridge-a-outage' },
  { id: 'coast', pattern: /\bcoast/i, by: 'bridge-who-knows' },
  { id: 'command', pattern: /\bcommand/i, by: 'bridge-q-coast' },
  { id: 'tick', pattern: /\bticks?\b/i, by: 'bridge-a-coast' },
  { id: 'ten', pattern: /\b(10|ten)\b/i, by: 'bridge-a-coast' },
  { id: 'breaker', pattern: /\bbreakers?\b/i, by: 'engineering-arrival' },
  { id: 'primary', pattern: /\bprimary\b/i, by: 'engineering-pull' },
  { id: 'instrument', pattern: /\binstrument\b/i, by: 'engineering-pulled' },
  { id: 'heartbeat', pattern: /\bheartbeat\b/i, by: 'engineering-pulled' },
  { id: 'watchdog', pattern: /\bwatchdog\b/i, by: 'engineering-pulled' },
  { id: 'warm-spare', pattern: /\bwarm spare\b/i, by: 'engineering-pulled' },
  { id: 'watts', pattern: /\b\d+(\.\d+)? W\b/, by: 'engineering-pulled' },
  { id: 'loop', pattern: /\bloop\b/i, by: 'engineering-loop-shown' },
  { id: 'process-control', pattern: /\bprocess.control\b/i, by: 'engineering-loop-shown' },
  { id: 'sensor', pattern: /\bsensor\b/i, by: 'engineering-pull' },
  { id: 'actuator', pattern: /\bactuator\b/i, by: 'engineering-loop-shown' },
  { id: 'plant', pattern: /\bplant\b/i, by: 'engineering-loop-shown' },
  { id: 'redundancy', pattern: /\bredundan/i, by: 'engineering-shared-fb' },
  { id: 'fault-isolation', pattern: /\bfault isolation\b/i, by: 'engineering-shared-fb' },
  { id: 'console', pattern: /\bconsole\b/i, by: 'bay-arrival' },
  { id: 'studio', pattern: /\bStudio\b/, by: 'bay-console' },
  { id: 'deployment-view', pattern: /\bDeployment\b/, by: 'bay-console' },
  { id: 'architecture-view', pattern: /\bArchitecture view\b/, by: 'bay-console' },
  { id: 'rack', pattern: /\brack\b/i, by: 'bay-plan-noted' },
  { id: 'result-card', pattern: /\bresult card\b/i, by: 'bay-plan-noted' },
  { id: 'timeout', pattern: /\btimeout\b/i, by: 'engineering-pulled' },
  { id: 'scenario-card', pattern: /\bscenario card\b|\bquality attribute scenario\b/i, by: 'bridge-alarm-armed' },
  { id: 'stimulus', pattern: /\bstimulus\b/i, by: 'bridge-kite-alarm' },
  { id: 'response-measure', pattern: /\bresponse measure\b/i, by: 'bridge-kite-alarm' },
  { id: 'availability', pattern: /\bavailability\b/i, by: 'bridge-quality' },
  { id: 'table', pattern: /\btable\b/i, by: 'again-another' },
  { id: 'decision-record', pattern: /\bdecision record\b/i, by: 'again-arrival' },
  { id: 'patch', pattern: /\bpatch\b/i, by: 'drill-arrival' },
  // Terms Kite's backgrounds introduce (dead-air-guide.mjs).
  { id: 'stakeholder', pattern: /\bstakeholders?\b/i, by: 'bridge-bg-stakeholder' },
  { id: 'architectural-style', pattern: /\barchitectural style\b/i, by: 'engineering-bg-process-control' },
  { id: 'single-point-of-failure', pattern: /\bsingle point of failure\b|\bshared cause\b/i, by: 'engineering-bg-shared-cause' },
  { id: 'sensitivity-point', pattern: /\bsensitivity point\b/i, by: 'again-bg-trade-off' },
];

/** What questions need, each with the moment that brings it and its kind: told, seen or done. */
export const facts = [
  { id: 'air-stopped', kind: 'told', by: 'bridge-a-outage', text: 'The air stopped moving during the jump; rail A had tripped and rail B stayed live.' },
  { id: 'coast-10', kind: 'told', by: 'bridge-a-coast', text: 'The fans coast for ten ticks after their last command, then the air stops.' },
  { id: 'either-rail', kind: 'told', by: 'bridge-a-air-need', text: 'A controller must stay on when either rail fails.' },
  { id: 'drill-program-stop', kind: 'told', by: 'bridge-alarm', text: 'Yesterday’s drill stopped a controller’s program.' },
  { id: 'no-controller-power', kind: 'seen', by: 'engineering-pulled', text: 'With rail A pulled, no controller had power and the air stopped.' },
  { id: 'loop-roles', kind: 'told', by: 'engineering-loop-shown', text: 'Sensor, controller, actuator and cabin air form a loop.' },
  { id: 'shared-rail', kind: 'done', by: 'engineering-shared-q', text: 'The student named the shared rail as what took both controllers out.' },
  { id: 'plan', kind: 'done', by: 'bay-plan-q', text: 'The student told Kite a plan.' },
  { id: 'readiness-options', kind: 'told', by: 'bay-bg-redundancy', text: 'A warm spare takes over on a heartbeat; both can decide every cycle.' },
  { id: 'design-passes', kind: 'seen', by: 'bay-plug', text: 'The student’s design kept the air moving on both cuts.' },
  { id: 'own-runs', kind: 'done', by: 'bay-plug', text: 'The student cut each rail on their own design.' },
  { id: 'own-row', kind: 'seen', by: 'again-another', text: 'The table shows the student’s row and the other design that holds.' },
  { id: 'record-decision', kind: 'seen', by: 'again-record-done', text: 'The record’s decision keeps the controllers on different rails.' },
  { id: 'patch-same-rail', kind: 'seen', by: 'drill-patch', text: 'Kite started the spare on the primary’s rail.' },
  { id: 'line-named', kind: 'done', by: 'drill-broken-q', text: 'The student named the decision as the broken line.' },
];

/** What the student finds out at moment `by`; a line before it that says it gives it away. */
export const findings = [
  // D2: that both controllers lose power, or share anything, is what engineering's breakers show.
  {
    id: 'both-lost-power', by: 'engineering-pulled',
    pattern: /\b(both|two)\b[^.;]*\bcontrollers?\b[^.;]*\b(lost|lose|loses|off|dark|stopped|share\w*|went out)\b|\bcontrollers?\b[^.;]*\bshar\w*\b/i,
  },
  { id: 'measure-answer', by: 'bridge-alarm', pattern: /within 10 ticks of the last one|10 ticks after the fans’ last command/i },
  { id: 'shared-rail', by: 'engineering-shared-q', pattern: /\bshar\w*\b[^.]*\b(rail A|power)\b|\bone fault stops both\b/i },
  {
    id: 'design-solution', by: 'bay-plan-q',
    pattern: /\b(different|separate|independent|other) (rails?|hosts?)\b|\bdeploy a copy\b|\b(spare|copy|second controller)\b[^.]*\bon (rail )?B\b/i,
  },
  { id: 'gap-8', by: 'bay-plug', pattern: /\b(8|eight)[- ]ticks?\b/i },
  { id: 'active-power', by: 'bay-readiness', pattern: /\b6 W\b/ },
  { id: 'kite-flaw', by: 'drill-broken-q', pattern: /\b(patch|Kite)\b[^.]*\b(one rail|same rail|share\w*|primary’s rail)\b/i },
];

// ------------------------------------------------ Reading the places, Kite's guide and the crew

const placeOf = id => deadAir.places.find(place => place.id === id);
const beatOf = (placeId, beatId) => placeOf(placeId).beats.find(beat => beat.id === beatId);
const talkOf = (placeId, talkId) => placeOf(placeId).talks[talkId];
const scriptLine = (placeId, talkId, lineId) => talkOf(placeId, talkId).script.find(line => line.id === lineId);
const turn = (scenario, id) => scenario.stakeholders.flatMap(person => person.turns).find(item => item.id === id);
const person = (scenario, id) => scenario.stakeholders.find(item => item.id === id);
const choiceLabels = choices => choices.map(choice => choice.label);
const feedbackTexts = choices => choices.map(choice => choice.feedback).filter(Boolean);

/** What a place shows on arrival: the rail of place names, the arrival, the objective, the things shown from the
 * start and its leave button. A thing shown later is walked where it appears (`thingLabel`). The way back from a talk
 * with a crew member (`talkBack`) names only the place, so it is walked here with it. */
const arrival = placeId => {
  const place = placeOf(placeId);
  return [...deadAir.places.map(item => item.name), place.arrival, place.objective,
    ...place.things.filter(thing => !thing.shownWhen).map(thing => thing.label), place.leave.label, ...(place.talkBack ? [place.talkBack] : [])];
};
const thingLabel = (placeId, thingId) => placeOf(placeId).things.find(thing => thing.id === thingId).label;

/** A follow-up as Kite answers it: the question, the answer (the handbook card's, for a basic), and the one after it. */
function followUpLines(id, src, depth = 0) {
  const item = guide.followUps[id];
  const card = item.card && src.cards.find(entry => entry.id === item.card);
  const answer = card ? [card.definition, card.example] : [item.answer];
  return [item.question, ...answer, item.picture?.description ?? '', ...(item.next && depth === 0 ? followUpLines(item.next, src, 1) : [])];
}

/** What Kite says while a beat is open: what you are seeing, what to do, what to weigh, why, Show me, after a wrong
 * try, and the follow-ups. */
function beatLines(placeId, beatId, src) {
  const beat = beatOf(placeId, beatId);
  const { kite } = beat;
  return [kite.see, kiteText(kite.todo), kite.yours ?? '', kite.why, beat.showMe?.say ?? '', beat.retry?.text ?? '',
    ...beat.followUps.flatMap(item => followUpLines(item, src))];
}
/** What a beat's panel shows on the right path, as text: a spoken line counts by its words. */
const shows = (placeId, beatId, src) => beatOf(placeId, beatId).shows(src).map(kiteText);
const showed = (placeId, beatId) => [kiteText(beatOf(placeId, beatId).kite.showed)];

/** A background as Kite offers it once its beat is done, with its picture's description and closing question. */
function background(id) {
  const concept = guide.concepts[id];
  return [concept.name, concept.book.label, concept.text, pictureOf(concept)?.description ?? '', concept.check.prompt,
    ...concept.check.choices.flatMap(item => [item.label, item.feedback])];
}

/** "Where are we?" variants by slot and index. */
const variant = (slot, index) => guide.problem.find(item => item.id === slot).variants[index].text;
const firstProblem = () => guide.problem.map(slot => slot.variants[0].text);
const screen = id => guide.screens[id].map(part => part.text);

function cardText(id, src) {
  const card = src.cards.find(item => item.id === id);
  return [card.term, card.definition, card.example, card.costs, card.promotes ?? '', ...(card.assumes ?? [])];
}
const reveal = id => deadAir.console.reveals.find(item => item.id === id).kite;
const instrument = (design, stimulusId) => airReadout(measure(design, { stimulusId }), design).sentence;

/**
 * Every moment in order. `src` (`sources()` below) holds the words built from the game's own modules: the crew's
 * interview, the mission, the handbook cards, the instrument's sentences, the table, the record and Guard's words.
 */
export const moments = [
  // ------------------------------------------------ Before the bridge
  { id: 'bridge-line', where: 'Bridge, the mission line', speaker: 'engineer', recorded: true, text: src => [src.mission.dialogue] },

  // ------------------------------------------------ The bridge (Listen)
  { id: 'bridge-arrival', where: 'Bridge', text: () => arrival('bridge') },
  { id: 'guide-overview', where: 'Kite, before the first press', speaker: 'kite', text: () => [guide.overview.lead, ...Object.values(guide.overview.steps), ...firstProblem(), guide.steps.listen.for] },
  { id: 'bridge-kite-ask', where: 'Kite, bridge', speaker: 'kite', text: src => beatLines('bridge', 'ask-mara', src) },
  { id: 'bridge-who-knows', where: 'Bridge, life-support panel before the crew answers', text: () => [alarmPanel.title, ...alarmPanel.rows.map(row => row.whoKnows)] },
  { id: 'bridge-mara-intro', where: 'Bridge, intercom', speaker: 'engineer', recorded: true, text: src => [person(src.scenario, 'engineer').intro] },
  { id: 'bridge-q-outage', where: 'Bridge, intercom', speaker: 'student', recorded: true, text: src => [turn(src.scenario, 'outage').label] },
  { id: 'bridge-a-outage', where: 'Bridge, intercom', speaker: 'engineer', text: src => [turn(src.scenario, 'outage').reply] },
  { id: 'bridge-where-outage', where: 'Kite, Where are we?', speaker: 'kite', text: () => [variant('broke', 1)] },
  { id: 'bridge-q-coast', where: 'Bridge, intercom', speaker: 'student', recorded: true, text: src => [turn(src.scenario, 'coast').label] },
  { id: 'bridge-a-coast', where: 'Bridge, intercom', speaker: 'engineer', recorded: true, text: src => [turn(src.scenario, 'coast').reply] },
  { id: 'bridge-kite-captain', where: 'Kite, bridge', speaker: 'kite', text: src => [...showed('bridge', 'ask-mara'), ...beatLines('bridge', 'ask-captain', src)] },
  { id: 'bridge-captain-intro', where: 'Bridge', speaker: 'captain', recorded: true, text: src => [person(src.scenario, 'captain').intro] },
  { id: 'bridge-q-air-need', where: 'Bridge', speaker: 'student', recorded: true, text: src => [turn(src.scenario, 'air-need').label] },
  { id: 'bridge-a-air-need', where: 'Bridge', speaker: 'captain', recorded: true, text: src => [turn(src.scenario, 'air-need').reply] },
  { id: 'bridge-crew-heard', where: 'Kite, bridge', speaker: 'kite', text: () => showed('bridge', 'ask-captain') },
  { id: 'bridge-bg-stakeholder', where: 'Kite, background', speaker: 'kite', text: () => background('stakeholder') },
  { id: 'bridge-kite-alarm', where: 'Kite, bridge', speaker: 'kite', text: src => beatLines('bridge', 'set-alarm', src) },
  {
    id: 'bridge-alarm', where: 'Bridge, life-support panel', question: true, needs: ['either-rail', 'coast-10'],
    text: src => shows('bridge', 'set-alarm', src),
  },
  {
    id: 'bridge-alarm-refused', where: 'Bridge, life-support panel, a setting refused',
    text: () => [...alarmPanel.rows.flatMap(row => row.options.map(option => option.refused ?? '')),
      alarmPanel.ticks.tooLate(11, alarmPanel.limitTicks), alarmPanel.ticks.tooEarly(9), alarmPanel.unset(alarmPanel.rows[0].legend)],
  },
  { id: 'bridge-alarm-armed', where: 'Kite, bridge', speaker: 'kite', text: () => showed('bridge', 'set-alarm') },
  { id: 'bridge-bg-scenario', where: 'Kite, background', speaker: 'kite', text: () => background('scenario') },
  { id: 'bridge-kite-quality', where: 'Kite, bridge', speaker: 'kite', text: src => beatLines('bridge', 'name-quality', src) },
  {
    id: 'bridge-quality', where: 'Bridge, life-support panel', question: true, needs: ['either-rail'],
    text: src => [...shows('bridge', 'name-quality', src), ...feedbackTexts(alarmPanel.quality.options)],
  },
  { id: 'bridge-quality-done', where: 'Kite, bridge', speaker: 'kite', text: () => [...showed('bridge', 'name-quality'), variant('known', 1), variant('step', 1)] },
  { id: 'bridge-bg-quality-attribute', where: 'Kite, background', speaker: 'kite', text: () => background('quality-attribute') },
  { id: 'bridge-leave', where: 'Kite, between places', speaker: 'kite', text: () => [guide.steps.listen.gave, guide.steps.diagnose.for] },

  // ------------------------------------------------ Engineering (Diagnose)
  { id: 'engineering-arrival', where: 'Engineering', text: () => arrival('engineering') },
  { id: 'engineering-kite-bet', where: 'Kite, engineering', speaker: 'kite', text: src => beatLines('engineering', 'bet', src) },
  {
    id: 'engineering-bet', where: 'Engineering, Mara’s bet', speaker: 'engineer', question: true, needs: ['air-stopped', 'coast-10'],
    text: () => {
      const line = scriptLine('engineering', 'mara-bet', 'bet');
      return [line.text, line.answer.prompt, ...choiceLabels(line.answer.choices)];
    },
  },
  { id: 'engineering-bet-taken', where: 'Kite, engineering', speaker: 'kite', text: () => showed('engineering', 'bet') },
  { id: 'engineering-kite-pull', where: 'Kite, engineering', speaker: 'kite', text: src => beatLines('engineering', 'pull-a', src) },
  {
    id: 'engineering-pull', where: 'Engineering, breaker panel before the pull',
    text: () => [breakerPanel.title, ...breakerPanel.rails.map(rail => rail.name), breakerPanel.closed, breakerPanel.lockedOut,
      breakerPanel.loadsLegend, ...breakerPanel.loads.map(load => load.label), breakerPanel.on, breakerPanel.diagnose.pull],
  },
  {
    id: 'engineering-pulled', where: 'Engineering, breaker panel and air instrument after the pull',
    text: src => [...shows('engineering', 'pull-a', src), ...feedbackTexts(deadAir.diagnose.prediction.choices),
      ...src.instrumentWords, ...showed('engineering', 'pull-a'), variant('broke', 2), ...screen('instrument')],
  },
  { id: 'engineering-loop-shown', where: 'Kite, engineering', speaker: 'kite', text: src => [thingLabel('engineering', 'loop'), ...beatLines('engineering', 'loop-part', src)] },
  {
    id: 'engineering-loop-q', where: 'Engineering, loop schematic', question: true, needs: ['no-controller-power', 'loop-roles'],
    text: src => [...shows('engineering', 'loop-part', src), ...feedbackTexts(src.loopQuestion.choices)],
  },
  { id: 'engineering-loop-done', where: 'Kite, engineering', speaker: 'kite', text: () => showed('engineering', 'loop-part') },
  { id: 'engineering-bg-process-control', where: 'Kite, background', speaker: 'kite', text: () => background('process-control') },
  { id: 'engineering-kite-shared', where: 'Kite, engineering', speaker: 'kite', text: src => beatLines('engineering', 'shared', src) },
  {
    id: 'engineering-shared-q', where: 'Engineering, Mara', speaker: 'engineer', question: true, needs: ['no-controller-power'],
    text: () => {
      const line = scriptLine('engineering', 'mara-bet', 'shared');
      return [line.text, line.answer.prompt, ...choiceLabels(line.answer.choices)];
    },
  },
  {
    id: 'engineering-shared-fb', where: 'Engineering, Mara',
    text: () => [...feedbackTexts(scriptLine('engineering', 'mara-bet', 'shared').answer.choices), ...showed('engineering', 'shared'),
      variant('known', 2), variant('step', 2)],
  },
  { id: 'engineering-bg-shared-cause', where: 'Kite, background', speaker: 'kite', text: () => background('shared-cause') },
  { id: 'engineering-leave', where: 'Kite, between places', speaker: 'kite', text: () => [guide.steps.diagnose.gave, guide.steps.design.for] },

  // ------------------------------------------------ The software bay (Design)
  { id: 'bay-arrival', where: 'Software bay', text: () => arrival('software-bay') },
  {
    id: 'bay-console', where: 'Software bay, the design console', speaker: 'kite',
    text: () => ['The Deployment view of the design as found.', ...screen('studio')],
  },
  { id: 'bay-kite-plan', where: 'Kite, software bay', speaker: 'kite', text: src => beatLines('software-bay', 'plan', src) },
  {
    id: 'bay-plan-q', where: 'Software bay, Kite', speaker: 'kite', question: true, needs: ['shared-rail', 'either-rail'],
    text: () => talkOf('software-bay', 'kite-plan').script.flatMap(line => [line.text, line.answer.prompt ?? '', line.answer.label ?? '',
      ...choiceLabels(line.answer.choices ?? [])]),
  },
  { id: 'bay-plan-noted', where: 'Kite, software bay', speaker: 'kite', text: () => [thingLabel('software-bay', 'rack'), ...showed('software-bay', 'plan'), reveal('dead-air-run'), ...screen('studio-open')] },
  { id: 'bay-bg-view', where: 'Kite, background', speaker: 'kite', text: () => background('view') },
  { id: 'bay-kite-plug', where: 'Kite, software bay', speaker: 'kite', text: src => beatLines('software-bay', 'plug', src) },
  {
    id: 'bay-plug', where: 'Software bay, controller rack and air instrument',
    text: src => [...shows('software-bay', 'plug', src), ...rackPanel.readiness.options.map(option => option.label),
      rackPanel.readiness.legend, ...src.designRuns, reveal('dead-air-warm-spare-row'), reveal('dead-air-architecture-view'), ...showed('software-bay', 'plug'),
      variant('known', 3), variant('step', 3)],
  },
  { id: 'bay-bg-redundancy', where: 'Kite, background', speaker: 'kite', text: () => background('redundancy') },
  { id: 'bay-kite-readiness', where: 'Kite, software bay', speaker: 'kite', text: src => beatLines('software-bay', 'readiness', src) },
  {
    id: 'bay-readiness', where: 'Software bay, controller rack', question: true, needs: ['design-passes'],
    text: src => [...shows('software-bay', 'readiness', src), ...src.keptBoth, ...showed('software-bay', 'readiness')],
  },
  { id: 'bay-bg-readiness', where: 'Kite, background', speaker: 'kite', text: () => background('readiness') },
  { id: 'bay-kite-timeout', where: 'Kite, software bay', speaker: 'kite', text: src => beatLines('software-bay', 'timeout', src) },
  {
    id: 'bay-timeout', where: 'Software bay, the heartbeat timeout dial', question: true, needs: ['design-passes'],
    text: src => [...shows('software-bay', 'timeout', src), ...src.dialStatuses, rackPanel.timeout.less, rackPanel.timeout.more,
      ...showed('software-bay', 'timeout')],
  },
  { id: 'bay-bg-heartbeat', where: 'Kite, background', speaker: 'kite', text: () => background('heartbeat') },
  {
    id: 'bay-why', where: 'Software bay, Kite, after a plan with another reason', question: true, needs: ['design-passes', 'shared-rail'],
    text: src => {
      const line = scriptLine('software-bay', 'kite-why', 'why');
      return [placeOf('software-bay').things.find(thing => thing.id === 'kite-why').label, ...beatLines('software-bay', 'why', src),
        line.text, line.answer.prompt, ...choiceLabels(line.answer.choices), ...feedbackTexts(line.answer.choices), ...showed('software-bay', 'why')];
    },
  },
  { id: 'bay-bg-architecture', where: 'Kite, background', speaker: 'kite', text: () => background('architecture') },
  { id: 'bay-leave', where: 'Kite, between places', speaker: 'kite', text: () => [guide.steps.design.gave, guide.steps.decide.for] },

  // ------------------------------------------------ The bridge again (Decide)
  { id: 'again-arrival', where: 'Bridge again', text: () => arrival('bridge-again') },
  { id: 'again-kite', where: 'Kite, bridge again', speaker: 'kite', text: src => beatLines('bridge-again', 'answer-captain', src) },
  {
    id: 'again-changed', where: 'Bridge again, the captain', speaker: 'captain',
    text: () => [scriptLine('bridge-again', 'captain-record', 'changed').text, scriptLine('bridge-again', 'captain-record', 'changed').answer.label],
  },
  {
    id: 'again-another', where: 'Bridge again, the captain and the table', speaker: 'captain',
    text: src => [scriptLine('bridge-again', 'captain-record', 'another').text, scriptLine('bridge-again', 'captain-record', 'another').answer.label,
      ...src.tableWords, ...deadAir.table.notes],
  },
  {
    id: 'again-cost', where: 'Bridge again, the captain', speaker: 'captain', question: true, needs: ['own-row'],
    text: src => {
      const line = scriptLine('bridge-again', 'captain-record', 'cost');
      return [line.text, line.answer.label, line.answer.placeholder, line.answer.submitLabel, ...src.costChips,
        ...line.answer.problems('', src.products), ...line.answer.problems('slow', src.products)];
    },
  },
  { id: 'again-cost-done', where: 'Kite, bridge again', speaker: 'kite', text: () => showed('bridge-again', 'answer-captain') },
  { id: 'again-bg-trade-off', where: 'Kite, background', speaker: 'kite', text: () => background('trade-off') },
  { id: 'again-kite-record', where: 'Kite, bridge again', speaker: 'kite', text: src => beatLines('bridge-again', 'record', src) },
  {
    id: 'again-evidence', where: 'Bridge again, the captain', speaker: 'captain', question: true, needs: ['own-runs'],
    text: src => [scriptLine('bridge-again', 'captain-record', 'evidence').text, deadAir.record.evidence.prompt, ...src.runLabels, ...src.runFeedback],
  },
  {
    id: 'again-revisit', where: 'Bridge again, the captain', speaker: 'captain', question: true, needs: ['own-row', 'either-rail'],
    text: src => [scriptLine('bridge-again', 'captain-record', 'revisit').text, deadAir.record.revisitLegend, ...src.revisitLabels,
      ...src.revisitProblems],
  },
  {
    id: 'again-record-done', where: 'Bridge again, the captain and the notebook',
    text: src => [scriptLine('bridge-again', 'captain-record', 'build').text, deadAir.record.title, ...src.recordWords,
      ...deadAir.options.filter(option => option.decision).map(option => option.decision), ...showed('bridge-again', 'record'),
      variant('known', 4), variant('step', 4), ...cardText('trade-off', src), deadAir.objective],
  },
  { id: 'again-bg-decision-record', where: 'Kite, background', speaker: 'kite', text: () => background('decision-record') },
  { id: 'again-leave', where: 'Kite, between places', speaker: 'kite', text: () => [guide.steps.decide.gave, guide.steps.guard.for] },

  // ------------------------------------------------ The drill (Guard)
  { id: 'drill-arrival', where: 'The drill', text: () => arrival('drill') },
  { id: 'drill-patch', where: 'The drill, Kite’s patch', speaker: 'kite', recorded: true, text: src => [src.patchWords] },
  { id: 'drill-kite', where: 'Kite, the drill', speaker: 'kite', text: src => beatLines('drill', 'broken-line', src) },
  {
    id: 'drill-broken-q', where: 'The drill, Kite’s patch', question: true, needs: ['record-decision', 'patch-same-rail'],
    text: src => [...shows('drill', 'broken-line', src).filter(line => line !== src.patchWords), ...Object.values(deadAir.guard.brokenLine.feedback), ...showed('drill', 'broken-line')],
  },
  { id: 'drill-kite-mara', where: 'Kite, the drill', speaker: 'kite', text: src => beatLines('drill', 'mara-drill', src) },
  { id: 'drill-mara', where: 'The drill, Mara', speaker: 'engineer', text: () => [scriptLine('drill', 'mara-drill', 'drill').text] },
  { id: 'drill-mara-ran', where: 'The drill, breaker panel', text: () => [breakerPanel.guard.drill, breakerPanel.guard.drillPassed, ...showed('drill', 'mara-drill')] },
  { id: 'drill-kite-pull', where: 'Kite, the drill', speaker: 'kite', text: src => beatLines('drill', 'pull', src).filter(line => line !== deadAir.guard.checkQuestion) },
  { id: 'drill-check-q', where: 'The drill, Kite', speaker: 'kite', recorded: true, text: () => [deadAir.guard.checkQuestion] },
  {
    id: 'drill-pull', where: 'The drill, breaker panel', question: true, needs: ['line-named', 'drill-program-stop', 'either-rail'],
    text: src => [...shows('drill', 'pull', src).filter(line => line !== src.correctionWords), ...src.checkResults],
  },
  { id: 'drill-correction', where: 'The drill, Kite', speaker: 'kite', recorded: true, text: src => [src.correctionWords] },
  { id: 'drill-caught', where: 'Kite, the drill', speaker: 'kite', text: src => [...showed('drill', 'pull'), ...beatLines('drill', 'repair', src)] },
  { id: 'drill-done', where: 'Kite, the drill', speaker: 'kite', text: () => [...showed('drill', 'repair'), guide.steps.guard.gave] },
  { id: 'drill-bg-as-built', where: 'Kite, background', speaker: 'kite', text: () => background('as-built') },
  { id: 'finished', where: 'The drill, leaving', text: () => [deadAir.finished.text] },
  // The handbook's page offers "Try a variation" once the exercise is finished: its words use terms met only in it.
  { id: 'handbook-page', where: 'Handbook, the exercise page', text: () => [deadAir.handbook.variation.text] },
];

// Each of Kite's pictures shows what its background's moment has just let the student see; shown earlier, its
// description gives that away. The moment of a background is `<place>-bg-<concept>`.
const backgroundMoment = conceptId => moments.find(moment => moment.id.endsWith('-bg-' + conceptId)).id;
const escaped = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
findings.push(...Object.entries(guide.concepts).filter(([, concept]) => concept.picture).map(([id, concept]) => ({
  id: 'picture-' + concept.picture.id, by: backgroundMoment(id), pattern: new RegExp(escaped(pictureOf(concept).description)),
})));

/** Recorded lines that break a section 23 rule, for re-recording; the walk fails if this list and the lines differ. */
export const recordedBreaks = [];

// The step views' texts, which the places replace (plan W3 deletes them once the places are wired): each content path
// prefix the places do not show, with why.
const replacedByPlaces = [
  ['words.', 'a step view’s intro; the places show arrivals and objectives instead'],
  ['card.', 'the scenario card as a form; the bridge’s life-support panel sets the alarm instead'],
  ['steps.', 'the step views’ Now line; a place shows its objective and Kite’s “Where are we?” instead'],
  ['diagnose.prediction.prompt', 'the prediction as a form; Mara’s bet asks it in engineering'],
  ['diagnose.prediction.choices.', 'the prediction’s choices as a form; Mara’s bet words them, and the breaker panel gives their feedback'],
  ['diagnose.run.', 'the run button of the Diagnose view; the breaker panel pulls rail A instead'],
  ['diagnose.questions.0.intro', 'the loop question’s lead-in; the loop schematic draws the loop instead'],
  ['diagnose.questions.0.prompt', 'the loop question as a form; Kite asks it beside the loop schematic'],
  ['diagnose.questions.1.prompt', 'the blocker question as a form; Mara asks it in her own words'],
  ['record.cost.label', 'the record form’s label; the captain’s question has its own'],
  ['design.plan.title', 'the plan form; the plan is told to Kite'],
  ['design.plan.intro', 'the plan form; the plan is told to Kite'],
  ['design.plan.blanks.0.legend', 'the plan form’s rail blank; Kite asks it naming the spare, as engineering’s lamps did'],
  ['design.plan.commitLabel', 'the plan form; the plan is told to Kite'],
  ['design.plan.reviseLabel', 'the plan form; the plan is told to Kite'],
  ['design.plan.missing', 'the plan form; the plan is told to Kite'],
  ['design.plan.committed', 'the plan form; the plan is told to Kite'],
  ['design.plan.sentence', 'the plan in the Decide view and the ship log, which the places do not show'],
  ['design.tasks.', 'the Design coach; the rack and Kite’s beats replace it'],
  ['design.controls.', 'the Design coach’s readiness control; the rack’s switch sets it'],
  ['design.stuck.', 'the Design coach’s help after a failing run'],
  ['design.simpleControls.', 'the Design coach’s simple controls; the rack’s plugs set the rails'],
  ['design.notes.', 'the Design coach’s notes'],
  ['record.cost.askForNumber', 'the record form’s question; the captain asks for the number instead'],
  ['record.evidence.wrong', 'the record form’s feedback; the runs’ own feedback is walked'],
  ['record.evidence.right', 'the record form’s feedback; the runs’ own feedback is walked'],
  ['stimuli.', 'the Design step’s cut buttons; the instrument’s own buttons in the software bay'],
  ['guard.checks', 'the Guard view’s check buttons; the breaker panel pulls instead, and the ship log names the checks'],
  ['guard.diffUnavailable', 'the Guard view’s comparison of the patch'],
  ['calledIn.', 'shown at the start of Last Light, which walks what Dead Air calls in'],
  ['console.moments', 'event names'],
  ['guide.followUps.', 'a follow-up no beat offers'],
];
const replaced = textRefs(deadAir).flatMap(({ path, text }) => {
  const match = replacedByPlaces.find(([prefix]) => path.startsWith(prefix));
  return match ? [{ text, why: match[1] }] : [];
});

/** Content strings the student never reads as a line in the places, each with why. */
export const offScreen = [
  ...replaced,
  // The places' data is read by the walk; their predicates and builders are no lines.
];

/** The one thing each place carries (section 23, rule 7). */
export const worthFindingOut = {
  listen: 'The alarm counts from the fans’ last command, not from the failure, because that is when the fans start to coast.',
  diagnose: 'Two controllers on rail A are not redundant: pulling one breaker darkened both, and the air stopped.',
  design: 'Moving one controller to rail B is enough to keep the air; how ready it is kept, and the heartbeat timeout, decide how long the fans wait.',
  decide: 'Neither design that holds is free: the warm spare waits and needs its own drill, both deciding draws 6 W instead of 4.',
  guard: 'Mara’s drill passes a patch that puts both controllers back on one rail; only a pull of that rail, or of each in turn, catches it.',
};

/** The words on screen for the guided path, built from the game's own modules, which the moments and beats read. */
export function sources() {
  const optionId = 'passive-redundancy';
  const scenario = listenScenario(crewScenario(deadAir.missionIndex));
  const design = options.find(option => option.id === optionId).build();
  // The products of a student on the guided path at the bridge again: the runs made, nothing written yet.
  const products = {
    diagnose: { ranBroken: true, prediction: null, questions: {} },
    design: { model: design, optionId, runs: [{ optionId: 'both-on-b', stimulusId: 'rail-b' }, { optionId, stimulusId: 'rail-a' }] },
    decide: { draft: null, record: null, predictions: {} },
  };
  const table = qualityTable(entry, optionId, products);
  const runs = runChoices(deadAir, products, optionId);
  const record = { ...draftRecord(deadAir, table, optionId), cost: 'An 8-tick wait.', evidenceRun: runs.find(run => run.correct), revisitIf: ['both-rails'] };
  const lines = recordLines(record, deadAir);
  const words = entry.guardWords(design, entry.design.controlValues(design));
  const { guard } = deadAir;
  const measured = model => {
    const all = Object.values(measureAll(model));
    return { wait: Math.max(...all.map(item => item.longestSilenceTicks)), watts: Math.round(all[0].controllerPowerW * 10) / 10 };
  };
  const startOff = breakerPanel.loads.filter(load => {
    const hosts = entry.design.simpleValues(startingDesign());
    return (hosts[load.id] ?? startingDesign().instances.find(item => item.id === load.id)?.host) === breakerPanel.diagnose.rail;
  }).map(load => load.label);
  const timeouts = [rackPanel.timeout.range.min, 3, 4, 5, 6, 7, rackPanel.timeout.range.max];
  const ownRow = table.rows.find(row => row.isYours);
  const cost = scriptLine('bridge-again', 'captain-record', 'cost').answer;
  return {
    scenario, mission: missions[0], cards, products,
    loopQuestion: deadAir.diagnose.questions.find(question => question.id === 'loop-part'),
    pulledOff: startOff,
    betFeedback: deadAir.diagnose.prediction.choices.find(choice => choice.correct).feedback,
    brokenRunSentence: instrument(startingDesign(), 'rail-a'),
    passiveRunSentence: instrument(design, 'rail-a'),
    instrumentWords: ['Air instrument', 'Longest wait for a fan command', 'Power for the controllers', 'Air moving over 120 ticks', ...ASSUMPTIONS],
    designRuns: ['rail-a', 'rail-b'].flatMap(cut => options.filter(option => option.id !== 'as-found').map(option => instrument(option.build(), cut))),
    keptActive: { readiness: 'active', ...measured(options.find(option => option.id === 'active-redundancy').build()) },
    keptBoth: rackPanel.readiness.options.map(option => rackPanel.readiness.kept(option,
      ...Object.values(measured(options.find(item => item.readiness === option.id && item.id !== 'as-found' && item.id !== 'both-on-b').build())))),
    timeoutTried: { ticks: 3, ...measured(withTimeout(design, 3)) },
    dialStatuses: timeouts.flatMap(ticks => {
      const { wait, watts } = measured(withTimeout(design, ticks));
      return [rackPanel.timeout.value(ticks), rackPanel.timeout.set(ticks, wait, watts),
        ...(wait > rackPanel.limitTicks ? [rackPanel.timeout.overLimit(wait, rackPanel.limitTicks)] : [])];
    }),
    tableWords: [...table.columns.flatMap(column => [column.quality, column.scenario]), ...table.rows.flatMap(row => [row.label, ...row.cells.map(c => c.value)])],
    costChips: ownRow.cells.map(cell => cell.value).filter(value => /\d/.test(String(value))),
    decideShows: [...table.columns.flatMap(column => [column.quality, column.scenario]), ...table.rows.flatMap(row => [row.label, ...row.cells.map(c => c.value)]),
      ...ownRow.cells.map(cell => cell.value).filter(value => /\d/.test(String(value)))],
    runLabels: runs.map(run => run.label), runFeedback: runs.map(run => run.feedback),
    revisitLabels: revisitChoices(deadAir, optionId).map(choice => choice.label),
    revisitProblems: scriptLine('bridge-again', 'captain-record', 'revisit').answer.problems([], { ...products, decide: { draft: { ...record, revisitIf: [] }, record: null } }),
    recordWords: lines.map(line => line.label + ': ' + line.text),
    recordLines: lines,
    drillWords: words,
    patchWords: guard.patchText(words),
    checkResults: [guard.weakPassed(words), guard.chooseAnother, guard.rightFailed(words), breakerPanel.guard.narrowFound,
      guard.repairLabel, guard.repairPassed(words)],
    correctionWords: guard.correction(words),
    costProblems: cost.problems('', products),
  };
}

export const ledger = { vocabulary, facts, findings, moments, recordedBreaks, offScreen, worthFindingOut, sources };
