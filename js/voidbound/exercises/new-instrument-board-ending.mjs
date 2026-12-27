// Exercise 2 on one board, after the goals (script "After the goals"): Kite's patch to review, Mara's question about
// another system of the ship, and the decision record with the student's own last sentence. Whether Kite's patch stays
// is the student's decision, and a replay with Mara's new camera shows what it costs. Pure: built from what the Design phase left (designResult) and the student's acts.
//
// The acts (events), in order:
//   { kind: 'patch' }                     Kite's patch shown on the stage (Report highlighted)
//   { kind: 'answer', question, answer }  'patch', 'power' or 'alarm', with the key of the answer picked; each
//                                         question is answered until its right answer is found (pedagogy review, 2)
//   { kind: 'patch-decision', keep }      Kite's patch kept or taken out
//   { kind: 'call' }                      Answer Mara: her call opens
//   { kind: 'record', sentence }          the student's last sentence saved; saved again while they edit it
//   { kind: 'finish' }                    the record closed: the sentence can no longer change
import { FILTERS } from './new-instrument-board-filters.mjs';
import { KITE_MINUTES, minutesForNewCamera } from './new-instrument-board-design.mjs';
import { branchNodes, clockFor, judge } from './new-instrument-board-judge.mjs';
import { hasHeatOrderRisk } from './new-instrument-board-goals.mjs';
import { replay } from './new-instrument-board-replay.mjs';
import { tonight } from './new-instrument-board-recordings.mjs';
import { ALARM_PIPES, CREW_QUESTIONS, GIVEN, MODEL_SENTENCE, PATCH_ANSWERS, RECORD_FIELD, SCENARIO_MEASURES } from './new-instrument-board-script.mjs';
import { GO_ON, block, fill, pagedAll, said, saidAll } from './new-instrument-board-lines.mjs';

const POWER = CREW_QUESTIONS[0];
/** The review's three questions: each answer's key, its reply, and which is right; `prompt` is the question's line. */
const QUESTIONS = Object.freeze({
  patch: { prompt: 'p-ask', answers: PATCH_ANSWERS },
  power: { prompt: 'e2-2', answers: POWER.answers },
  alarm: { prompt: 'e2-where', answers: ALARM_PIPES },
});
/** The act of question `name`: its answers not yet tried. */
const askNow = (name, tried = new Set(), extra = {}) => ({ kind: 'answer', question: name, prompt: QUESTIONS[name].prompt,
  answers: QUESTIONS[name].answers.map(item => item.ask).filter(ask => !tried.has(ask)), ...extra });
const ACTS = Object.freeze({
  call: { kind: 'call', label: POWER.act },
  write: { kind: 'record', field: RECORD_FIELD },
  decide: { kind: 'patch-decision', labels: ['Keep the patch', 'Take it out'] },
  // The key says where it leads: the exercise ends on the bridge (play-through 3, item 16).
  finish: { kind: 'finish', label: 'Finish' },
});

/** The student judges their explanation against the comparison after saving. */
export const hasResponse = text => Boolean(text?.trim());
/** Kite's minutes to take his patch out tonight: Report changed, and the whole count checked again. */
export const REMOVE_PATCH_MINUTES = KITE_MINUTES.change + KITE_MINUTES.lastNightAgain;
/** Kite's minutes spent by the end: the design's, and the patch's removal if the student took it out. */
export const spentWith = (result, patchKept) => result.spent + (patchKept === false ? REMOVE_PATCH_MINUTES : 0);

/** Charge the patch removal once on the lamp, the scenario table and Kite's clock, even if it takes work past dawn. */
export function reviewClock(state, ni) {
  if (!ni.review || endingState(ni.ending).patchKept !== false) return state.clock;
  return clockFor(state.design, { built: state.built, spent: spentWith(state, false) });
}

/** The design as it would read Mara's new optical camera: each filter of format A for its A2 twin. */
export const forNewCamera = design => ({ nodes: design.nodes.map(node => ({ ...node, filter: node.filter.replace(/^(unpack|drop|calibrate|measure)A$/, '$1A2') })) });
/** The replay with Mara's new camera, with or without Kite's patch: the report's lines, each with its exposure if any. */
export function newCameraReplay(design, keep) {
  const chain = forNewCamera(keep ? withPatch(design) : design);
  return { lines: replay(chain, tonight({ camera: 'A2' })).report.map(line => ({ count: line.count, exposure: line.exposure ?? null })), cameraMinutes: minutesForNewCamera(keep ? withPatch(design) : design).minutes };
}

/** Trace the optical branch, even when heat or the laser uses a different family of filters. */
export function cameraPrediction(design, keep) {
  const { opticalGeneral } = usesOf(design);
  const optical = opticalGeneral ? 'Unpack followed by general filters' : 'the three original optical filters';
  const decision = `${optical}, Kite’s patch ${keep ? 'kept' : 'removed'}`;
  const prompt = `Mara’s replacement optical camera writes a new raw format. Your chain used ${decision}. Which parts read the old file directly? What work does Kite need to do?`;
  const branch = opticalGeneral
    ? 'Only Unpack reads the raw file on this branch. The other filters still get the same kind of frame.'
    : 'Drop damaged, Calibrate and Measure the plate each read the camera’s raw file. Each needs a version for the new format.';
  const report = keep
    ? 'The patch also reads the raw file for exposure time. Report needs a change and a check of the whole count.'
    : 'You took the patch out. Report gets its data from its pipe and never opens the file.';
  const choice = (general, patch) => {
    const correct = general === opticalGeneral && patch === keep;
    const label = (general ? 'Write one new Unpack' : 'Write three new optical filters') + (patch ? ' and change Report' : ' and leave Report alone');
    const feedback = correct ? `${branch} ${report}` : general !== opticalGeneral
      ? 'Trace the optical branch from the new camera. ' + branch
      : keep ? 'You counted the optical branch. Where does Kite’s patch get the exposure time for Report?'
        : 'You counted the optical branch. After you removed the patch, does Report still open the raw file?';
    return { label, correct, feedback };
  };
  return { decision, prediction: { prompt, choices: [choice(false, false), choice(true, true), choice(true, false), choice(false, true)] } };
}

/** The design with Kite's patch in: Report reads the optical camera's raw file around its pipe for the exposure. */
export const withPatch = design => ({ nodes: design.nodes.map(node => (node.filter === 'report' ? { ...node, params: { ...node.params, kitesPatch: true } } : node)) });

/** How the finished design joins heat, who carries the laser, and its style: the keys of what it gave up. */
export function shapeOf(design, late) {
  const has = filter => design.nodes.some(node => node.filter === filter);
  const join = has('store') ? 'store' : design.nodes.some(node => node.filter === 'match' && design.nodes.find(n => n.id === node.in[0])?.filter === 'count') ? 'match-after-count' : 'match';
  const laser = branchNodes(design).laser ?? [];
  const laserKey = late ? 'late' : laser.some(node => node.processor === 2) ? 'second-processor'
    : !laser.some(node => FILTERS[node.filter].stage === 'calibrate') ? 'uncalibrated' : 'one-processor';
  const style = has('store') ? 'store' : (branchNodes(design).heat ?? []).some(node => node.filter === 'unpackB') ? 'general' : 'copies';
  return { join, laser: laserKey, style };
}

/** Every value the review, the debrief and the record name, from the design the student had built. */
export function endingValues(result, { start, patchKept = true }) {
  const design = result.design;
  const shape = shapeOf(design, result.late);
  const final = judge(design, { sources: ['camera', 'heat', 'laser'], minutes: result.spent, limits: { ...SCENARIO_MEASURES, longestWaitMs: 500 } });
  const laser = branchNodes(design).laser ?? [];
  const heatMatch = design.nodes.find(node => node.filter === 'match' && node.params?.name === 'heat');
  const laserMatch = design.nodes.find(node => node.filter === 'match' && node.params?.name === 'laser');
  const values = {
    // Taking Kite's patch out costs his minutes too: the clock stays true.
    ...final.values, spentMinutes: spentWith(result, patchKept),
    heatMinutes: result.state.costs[0], laserMinutes: result.state.costs[1], cameraMinutes: minutesForNewCamera(patchKept === false ? design : withPatch(design)).minutes,
    msLaser: final.values.ms_laser, msGeneral: final.values.ms_optical, msLegacy: 5.75,
    window: heatMatch?.params.window ?? 0, laserWindow: laserMatch?.params.window ?? 0,
    laserJoin: !laserMatch ? '' : laserMatch.params.window ? `, and up to ${laserMatch.params.window} ms for the laser` : ', and with no wait for the laser',
    laserBranch: laser.map(node => FILTERS[node.filter].job).join(', '),
    laserProcessor: laser.some(node => node.processor === 2) ? 'two' : 'one',
    spare: laser.some(node => node.processor === 2) ? 'in use by the laser’s filters' : 'kept free',
    lateMinutes: Math.max(0, spentWith(result, patchKept) - SCENARIO_MEASURES.minutesToDawn),
  };
  // msGeneral is only said for a chain of general filters (b-format); copies keep the old filters' time.
  values.given = fill(`${GIVEN.join[shape.join]}; and ${GIVEN.laser[shape.laser]}`, values);
  return { values, shape, final };
}

/** What the finished design uses, for which debrief lines are true of it (review C3). */
export function usesOf(design) {
  const branches = branchNodes(design);
  const has = filter => design.nodes.some(node => node.filter === filter);
  const readsRaw = design.nodes.some(node => /^(drop|calibrate|measure)(A2?|B|C)$/.test(node.filter));
  const generalOn = Object.values(branches).filter(nodes => nodes.some(node => ['drop', 'calibrate', 'measure'].includes(node.filter))).length;
  return { opticalGeneral: has('unpackA'), unpack: design.nodes.some(node => node.filter.startsWith('unpack')), readsRaw, sharedGeneral: generalOn > 1,
    laserOnSpare: (branches.laser ?? []).some(node => node.processor === 2) };
}

/**
 * The decision record's draft: every line filled from the student's replays, and the model sentence. `waits` names the
 * lines that state the trade-off (what was given up, the risks): they wait until the student's own sentence is saved,
 * so the record never says it for them (pedagogy review, finding 1).
 */
export function draftRecord(result, { start, patchKept = true }) {
  const { values, shape } = endingValues(result, { start, patchKept });
  const heat = branchNodes(result.design).heat ?? [];
  const general = usesOf(result.design).opticalGeneral;
  const ids = ['rec-issue', 'rec-fix', !heat.some(node => /^unpack/.test(node.filter)) ? 'rec-heat-copies' : general ? 'rec-heat-general' : 'rec-heat-mixed',
    shape.join === 'store' ? 'rec-join-store' : shape.join === 'match-after-count' ? 'rec-join-after' : 'rec-join-match',
    'rec-laser', 'rec-sc-change', 'rec-sc-perf', 'rec-tc', values.lateMinutes > 0 ? 'rec-evidence-late' : 'rec-evidence', 'rec-costs', ...(result.late ? ['rec-laser-late'] : []), 'rec-given', 'rec-spare',
    patchKept === false ? 'rec-patch-out' : 'rec-risk-patch', ...(hasHeatOrderRisk(result.design) ? ['rec-risk-heat-order'] : []), ...(shape.join === 'store' ? ['rec-risk-store'] : []), ...(shape.laser === 'uncalibrated' ? ['rec-risk-uncal'] : []),
    ...(heat.some(node => FILTERS[node.filter].stage === 'drop') ? [] : ['rec-risk-nodrop']),
    'rec-not-covered', 'rec-again', 'rec-followups'];
  return { lines: saidAll(ids, values), waits: ids.filter(id => id === 'rec-given' || id.startsWith('rec-risk')), model: fill(MODEL_SENTENCE[shape.laser], values), checks: saidAll(RECORD_FIELD.checks), field: RECORD_FIELD };
}

/** The phase's state after `events`. */
export function endingState(events) {
  // A question's right answer once found; the wrong ones tried before it.
  const answered = {}, tried = Object.fromEntries(Object.keys(QUESTIONS).map(name => [name, new Set()]));
  let called = false, saved = null, patch = false, patchKept = null, finished = false;
  for (const event of events) {
    if (finished) break;
    if (event.kind === 'answer' && QUESTIONS[event.question] && !answered[event.question]) {
      const item = QUESTIONS[event.question].answers.find(answer => answer.ask === event.answer);
      if (item?.right) answered[event.question] = event.answer;
      else if (item) tried[event.question].add(event.answer);
    }
    else if (event.kind === 'call') called = true;
    else if (event.kind === 'patch') patch = true;
    else if (event.kind === 'patch-decision' && patchKept === null && answered.patch) patchKept = Boolean(event.keep);
    else if (event.kind === 'record' && hasResponse(event.sentence)) saved = event.sentence.trim();
    else if (event.kind === 'finish' && saved !== null) finished = true;
  }
  // `asked`: the question about the patch answered, so the patch can be decided.
  return { answered, tried, asked: Boolean(answered.patch), called, patch, patchKept, saved, finished, done: saved !== null };
}

/** What is said when the review opens. */
export const endingOpening = () => [block(saidAll(['p-1', 'p-2']), { kind: 'look-patch', label: 'Show me the patch', event: { kind: 'patch' } })];

/** The reply to the last of `events`; `result` is designResult of the Design phase, `start` the chain it began from. */
export function endingLinesAfter(events, result, { start }) {
  if (!events.length) return endingOpening();
  const event = events.at(-1);
  const before = endingState(events.slice(0, -1));
  // Unpack handles the new camera's frames only where the optical branch has its Unpack (review C3).
  const copies = !usesOf(result.design).opticalGeneral;
  switch (event.kind) {
    case 'answer': {
      const name = event.question;
      if (!QUESTIONS[name] || before.answered[name] || before.tried[name].has(event.answer)) return [];
      const item = QUESTIONS[name].answers.find(answer => answer.ask === event.answer);
      if (!item) return [];
      // The alarm is answered by pressing a pipe: no line of the student's is said, Mara answers it.
      const asked = name === 'alarm' ? [] : [said(item.ask)];
      const reply = said(copies && item.copies ? item.copies : item.reply);
      // A wrong answer: its reply, and the answers left stay to be tried under the question.
      if (!item.right) {
        const tried = new Set([...before.tried[name], event.answer]);
        return [block([...asked, reply], askNow(name, tried))];
      }
      // The patch named a hidden dependency: the student decides whether it stays.
      if (name === 'patch') return pagedAll([block([...asked, reply, said('p-name'), said('p-decide')], ACTS.decide)]);
      // Mara's alarm: where it should read, on a picture of her power log.
      if (name === 'power') return [block([...asked, reply], askNow('alarm'))];
      // No wrap-up screens: the decision record says what the student did (round 3, cut for length).
      return pagedAll([block([reply], GO_ON), block([said('rec-intro')], ACTS.write)]);
    }
    case 'patch-decision': {
      if (before.patchKept !== null || !before.asked) return [];
      // The replay with Mara's new camera shows what the decision costs: an unreadable exposure on every line, or none.
      const { cameraMinutes } = newCameraReplay(result.design, event.keep);
      const left = SCENARIO_MEASURES.minutesToDawn - result.spent;
      // Too few minutes left tonight: it comes out after the count, and what it costs and what is left are said apart from
      // the camera's cost (a spoken line names at most two values).
      const lines = event.keep ? [said('p-kept', { cameraMinutes })]
        : left < REMOVE_PATCH_MINUTES ? [said('p-removed-late', { removeMinutes: REMOVE_PATCH_MINUTES, minutesLeft: Math.max(0, left) }), said('p-removed-late-2', { cameraMinutes })]
          : [said('p-removed', { removeMinutes: REMOVE_PATCH_MINUTES, cameraMinutes })];
      return [{ ...block(lines, ACTS.call), deck: 'report' }];
    }
    case 'patch': return before.patch ? [] : [block([said('p-ask')], askNow('patch'))];
    case 'call': return before.called ? [] : [block(saidAll(POWER.ask), askNow('power'))];
    case 'record': {
      if (before.finished) return [];
      // Only an empty response needs a reminder. The student can revise until Finish.
      if (!hasResponse(event.sentence)) return [block([said('rec-short')], ACTS.write)];
      // Everything at dawn, or what came after it.
      // The Captain's words follow the run: everything at dawn; both cameras at dawn with the patch out after the count;
      // or the laser after it (play-through 4, item 19).
      const atDawn = !result.late && spentWith(result, before.patchKept ?? true) <= SCENARIO_MEASURES.minutesToDawn;
      const closing = atDawn ? 'rec-captain' : result.late ? 'rec-captain-late' : 'rec-captain-patch-late';
      // The Captain's thanks; then Kite names the style and what the student did with it, the sentence on his card
      // beside Finish (play-through 5, items 14 and 35).
      // Paged: the two together may pass the 40 words said before the student acts.
      return before.saved !== null ? [] : pagedAll([block([said(closing), said(`rec-style-${result.style}`)], ACTS.finish)]);
    }
    default: return [];
  }
}
