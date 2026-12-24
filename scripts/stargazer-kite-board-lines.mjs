/**
 * Every wording Kite can say on Dead Air's board (exercise 1 of Stargazer), found by walking the game's own logic:
 * phase 1's stops with the as-found runs, "Why?", the backgrounds and the follow-up answers (board-kite.mjs), and
 * phases 2 and 3 through the phase logic (dead-air-board-phases.mjs): every verdict of the self-check, every design
 * and heartbeat timeout of the design space at each step of phase 3, the contrast run, the captain’s wish, the hints and
 * every variant of the debrief. Every value in these lines comes from the simulator, so the set is finite.
 *
 *   node scripts/stargazer-kite-board-lines.mjs            # JSON: { spoken: [{ text, from, numbers }], text: [...] }
 *   node scripts/stargazer-kite-board-lines.mjs --missing  # only the spoken wordings that have no recording yet
 *
 * `spoken` is what is recorded; `text` lists wordings the board can show that stay text, each with its reason.
 * The design space is measured once per design, in worker threads, with all four failures under both conditions;
 * a criterion's record is cut from that full run in the criterion's own drill order (`recordFor`, which the test
 * holds equal to the game's runRecord).
 */
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';

const root = new URL('../js/voidbound/', import.meta.url);
const load = file => import(new URL(file, root));

const CREW_SPEAKERS = new Set(['Captain', 'Mara', 'Malik']);
const { COAST_TICKS } = await load('exercises/dead-air-board-measure.mjs');
// The limit phase 3 runs with: the self-check is ready only at the fans' coast, and the crew's criterion uses it.
const FULL = { conditions: ['calm', 'after-jump'], failures: ['rail-a', 'rail-b', 'program-stop', 'watchdog-stop'],
  measure: 'longest-silence', limitTicks: COAST_TICKS, assumptions: [] };
const RAILS = ['RailA', 'RailB'];
const HOSTS = ['RailA', 'RailB', 'Reserve'];
const TIMEOUTS = [2, 3, 4, 5, 6, 7, 8];

/** Every design of phase 3 the student can make by moving the three parts, the dial and the switch. */
function designSpecs() {
  const specs = [];
  for (const primary of HOSTS) for (const spare of HOSTS) for (const detector of HOSTS) {
    for (const readiness of ['passive', 'active']) for (const timeoutTicks of TIMEOUTS) {
      specs.push({ primary, spare, detector, readiness, timeoutTicks });
    }
  }
  return specs;
}
const specKey = spec => JSON.stringify(spec);

/** A design of the space as a Studio model, with the edits that take it outside the exercise. */
async function modelOf(spec) {
  const { boardDesign } = await load('exercises/dead-air-board-design.mjs');
  const { edit, ...choices } = spec;
  const model = boardDesign(choices);
  if (!edit) return model;
  if (edit.move) model.instances.find(item => item.id === edit.move).host = edit.to;
  if (edit.remove === 'spare') {
    if (choices.readiness === 'active') model.instances = model.instances.filter(item => item.id !== 'spare');
    else model.tacticApplications = [];
  } else if (edit.remove) model.instances = model.instances.filter(item => item.id !== edit.remove);
  return model;
}

// ---------------------------------------------------------------- Worker: one full run per design

if (!isMainThread) {
  const { judgeOnShip, selfCheck } = await load('exercises/dead-air-board-phases.mjs');
  const out = [];
  for (const task of workerData.tasks) {
    if (task.kind === 'self-check') {
      out.push({ task, result: selfCheck(task.criterion).lines.filter(line => line.speaker === 'Kite').map(line => line.text) });
      continue;
    }
    const judged = judgeOnShip(FULL, await modelOf(task.spec));
    out.push({ task, result: judged.refused ? { refused: judged.refused, read: judged.read }
      : { drills: judged.drills, powerW: judged.powerW, limits: judged.limits, read: judged.read } });
  }
  parentPort.postMessage(out);
}

async function inWorkers(tasks) {
  const count = Math.max(1, Math.min(6, availableParallelism() - 1, tasks.length));
  const shares = Array.from({ length: count }, (_, i) => tasks.filter((_, j) => j % count === i));
  const results = await Promise.all(shares.map(share => new Promise((resolve, reject) => {
    const worker = new Worker(fileURLToPath(import.meta.url), { workerData: { tasks: share } });
    worker.once('message', resolve);
    worker.once('error', reject);
  })));
  return results.flat();
}

/**
 * A criterion's run record (dead-air-board-phases.mjs runRecord) cut from a design's full run: the criterion's
 * drills in its own order, conditions first, judged against its limit.
 */
export function recordFor(full, criterion, purpose = 'criterion', moved = false) {
  const base = { purpose, conditions: criterion.conditions, limitTicks: criterion.limitTicks, choices: full.read.choices, outside: full.read.outside };
  if (full.refused) return { ...base, judged: null, refused: full.refused, powerW: null };
  const drills = criterion.conditions.flatMap(condition => criterion.failures.map(failure => full.drills.find(drill => drill.key === `${condition}/${failure}`)))
    .filter(Boolean).map(drill => ({ ...drill, within: drill.ticks <= criterion.limitTicks }));
  const worst = drills.reduce((longest, drill) => (!longest || drill.ticks > longest.ticks ? drill : longest), null);
  const passes = drills.every(drill => drill.within);
  return { ...base, judged: { drills, passes, worst: worst && { key: worst.key, ticks: worst.ticks },
    // Once both deciding is recommended, Mara's power pin reads at most 6 W (dead-air-board-phases.mjs limitsFor).
    meetsAll: passes && full.limits.every(item => item.holds || (moved && item.id === 'power' && full.powerW <= MOVED_POWER_W)) && full.read.outside.length === 0 },
    refused: null, powerW: full.powerW };
}

const MOVED_POWER_W = 6;
const OUTSIDE_SPECS = [
  ...['sensor', 'cabin', 'fans'].flatMap(part => RAILS.map(to => ({ edit: { move: part, to } }))),
  ...['sensor', 'cabin', 'fans', 'primary', 'monitor', 'spare'].map(part => ({ edit: { remove: part } })),
].flatMap(extra => ['passive', 'active'].map(readiness => ({ primary: 'RailA', spare: 'RailB', detector: 'RailB', readiness, timeoutTicks: 4, ...extra })));

let space = null;
/**
 * The design space measured once: every design of phase 3 (`specs`) and the designs outside the exercise
 * (`outsideSpecs`), each judged on every drill of the full criterion (`full`, by specKey). Shared by the walk below
 * and the tests that check the board's replies over the whole space.
 */
export function measuredSpace() {
  space ??= (async () => {
    const specs = designSpecs();
    const results = await inWorkers([...specs, ...OUTSIDE_SPECS].map(spec => ({ kind: 'design', spec })));
    return { specs, outsideSpecs: OUTSIDE_SPECS, full: new Map(results.map(item => [specKey(item.task.spec), item.result])), modelOf, specKey, FULL };
  })();
  return space;
}

/** Every ordering of `items`. */
function orderings(items) {
  if (items.length < 2) return [items];
  return items.flatMap((item, i) => orderings([...items.slice(0, i), ...items.slice(i + 1)]).map(rest => [item, ...rest]));
}
const subsets = items => items.reduce((all, item) => [...all, ...all.map(set => [...set, item])], [[]]);

// ---------------------------------------------------------------- Main: walk the board

export async function boardKiteWordings() {
  const { exercises, loadEntry } = await load('exercise-registry.mjs');
  const { sayOf } = await load('board-model.mjs');
  const { cards } = await load('handbook-cards.mjs');
  const phases = await load('exercises/dead-air-board-phases.mjs');
  const { expectationWords } = await load('exercises/dead-air-board.mjs');
  const { script, scriptLines, linesAfter, hintFor, debrief, pointedAt, captainsReading, POINTABLE, phaseThree } = phases;
  const { content } = exercises.find(item => item.content.id === 'dead-air');
  const board = content.board;
  const spoken = new Map();
  const text = new Map();
  const say = (words, from) => { if (words && !spoken.has(words)) spoken.set(words, from); };
  // The crew's lines met on the way (the captain, Mara and Malik), each wording once with its speaker.
  const crew = new Map();
  const kiteOf = lines => {
    for (const line of lines) if (CREW_SPEAKERS.has(line.speaker) && !crew.has(line.text)) crew.set(line.text, line.speaker);
    return lines.filter(line => line.speaker === 'Kite').map(line => line.text);
  };

  // Phase 1 and every stop: what board-kite.mjs says (the stop, its task, "Why?", the holding line).
  const src = await (await (await loadEntry(content.id)).loadLedger()).sources();
  for (const phase of board.phases) say(phase.holding, `phases.${phase.id}.holding`);
  for (const beat of board.beats) {
    say(beat.why, `beats.${beat.id}.why`);
    for (const stop of beat.stops) {
      if (stop.id !== 'compared') say(sayOf(stop, src.facts), `beats.${beat.id}.${stop.id}.say`);
      say(stop.todo, `beats.${beat.id}.${stop.id}.todo`);
    }
  }
  // The comparison with the student's guess, for every set of parts the student can pick (the order of pressing does
  // not change it) and for skipping: the whole wording where it is recorded, else each of its sentences, which the
  // voice says one after another (board-model.mjs spokenOf).
  const { kiteVoiced } = await load('kite-clips.mjs');
  const { POINTING_ORDER } = await load('exercises/dead-air-board.mjs');
  const lost = src.facts['rail-a'].lost;
  const compared = (sentences, from) => {
    const whole = sentences.join(' ');
    if (kiteVoiced(whole)) say(whole, from);
    else for (const sentence of sentences) say(sentence, `${from} (a sentence)`);
  };
  compared(expectationWords(null, lost), 'beats.where.compared.say (skipped)');
  for (const picked of subsets([...POINTING_ORDER]).filter(set => set.length)) compared(expectationWords(picked, lost), 'beats.where.compared.say');
  // Backgrounds and follow-ups.
  for (const [id, concept] of Object.entries(board.kite.concepts)) {
    say(concept.text, `concepts.${id}.text`);
    say(concept.check.prompt, `concepts.${id}.check`);
    concept.check.choices.forEach((choice, i) => say(choice.feedback, `concepts.${id}.check.${i}.feedback`));
  }
  for (const [id, item] of Object.entries(board.kite.followUps)) {
    const card = item.card && cards.find(entry => entry.id === item.card);
    if (card) { say(card.definition, `followUps.${id} (card ${card.id})`); say(card.example, `followUps.${id} (card ${card.id})`); }
    else for (const text of [item.answer].flat()) say(text, `followUps.${id}.answer`);
  }

  // Phases 2 and 3: every line of Kite's in the script without a value, then the filled ones as the logic reaches them.
  const templated = new Map();
  for (const line of scriptLines().filter(item => item.speaker === 'Kite')) {
    if (/\{\w+\}/.test(line.text)) templated.set(line.id, line.text);
    else say(line.text, `script ${line.id}`);
  }
  const crewTemplated = new Map();
  for (const line of scriptLines().filter(item => CREW_SPEAKERS.has(item.speaker))) {
    if (/\{\w+\}/.test(line.text)) crewTemplated.set(line.id, line.text);
    else kiteOf([line]);
  }
  // Phase 2: what the drill cannot break, the self-check on last night's ship, the captain's reading.
  const empty = { conditions: ['calm'], failures: [], measure: 'longest-silence', limitTicks: null, assumptions: [] };
  const { SELECTION_NAMES } = await load('exercises/dead-air-board-parts.mjs');
  for (const id of ['sensor', 'cabin', 'fans', 'spare', ...Object.keys(SELECTION_NAMES)]) for (const words of kiteOf(pointedAt(empty, id).lines)) say(words, 'script crit-not-breakable');
  const failureIds = Object.keys(phases.FAILURES);
  const checkTasks = [];
  // The student marks the limit on any square of the strip, 1 to 59 ticks. With rail A in the drill, last night's
  // wait is rail A's whatever else is in it, so every limit is walked with rail A alone and a few with the rest.
  const LIMITS = Array.from({ length: 59 }, (_, i) => i + 1);
  for (const failures of subsets(failureIds)) {
    const alone = failures.length === 1 && failures[0] === 'rail-a';
    // Without rail A, a limit under yesterday's longest wait fails last night at another drill.
    for (const limitTicks of alone ? [null, ...LIMITS] : failures.includes('rail-a') ? [null, 3, 10, COAST_TICKS, 20, 30] : [null, 5, 10, COAST_TICKS]) {
      checkTasks.push({ kind: 'self-check', criterion: { ...empty, failures, limitTicks } });
    }
  }
  for (const failures of subsets(failureIds)) for (const words of kiteOf(captainsReading({ ...empty, failures }).lines)) say(words, 'captain’s reading');

  // Phase 3: one full run per design, then every record a criterion of phase 3 can cut from it.
  const [checks, { specs, outsideSpecs, full }] = await Promise.all([inWorkers(checkTasks), measuredSpace()]);
  for (const { result } of checks) for (const words of result) say(words, 'self-check');

  // The criteria phase 3 starts with: the self-check caught last night (the coast's limit, rail A in it) and the captain's
  // reading covered rail A, rail B and a program; the watchdog's program may be in it too, in any order.
  const criteria = [...orderings(['rail-a', 'rail-b', 'program-stop']), ...orderings(['rail-a', 'rail-b', 'program-stop', 'watchdog-stop'])]
    .map(failures => ({ ...empty, failures, limitTicks: COAST_TICKS }));
  const withJump = criterion => ({ ...criterion, conditions: ['calm', 'after-jump'] });
  const run = (spec, criterion, purpose = 'criterion', moved = false) => ({ kind: 'run', record: recordFor(full.get(specKey(spec)), criterion, purpose, moved) });
  const kindAfter = (events, criterion) => phaseThree({ criterion, events }).last.kind;
  // A history the phase logic cannot answer is reported, not walked past in silence.
  const faults = new Map();
  const after = (events, criterion, from) => {
    try {
      return linesAfter({ criterion, events });
    } catch (error) {
      const record = events.at(-1).record;
      faults.set(`${from}: ${error.message}`, record ? `${record.purpose} run of ${JSON.stringify(record.choices)} with ${record.outside.length} part(s) outside` : events.at(-1).kind);
      return [];
    }
  };
  const sayBlocks = (blocks, from) => { for (const block of blocks) for (const words of kiteOf(block.lines)) say(words, from); };

  for (const criterion of criteria) {
    const jump = withJump(criterion);
    const history = events => ({ criterion, events });
    const all = specs.map(spec => ({ spec, calm: run(spec, criterion), jump: run(spec, jump) }));
    const findSpec = (test) => all.find(test)?.spec;
    // The first pass keeps the dial where the ship had it, so a later run decides whether the timeout was touched.
    const pass1 = findSpec(item => item.spec.timeoutTicks === 4 && kindAfter([item.calm], criterion) === 'passes');
    const prefix1 = [run(pass1, criterion), { kind: 'condition-added' }];
    const pass2 = findSpec(item => kindAfter([...prefix1, item.jump], criterion) === 'passes');
    const touched = findSpec(item => item.spec.timeoutTicks !== 4 && item.spec.readiness === 'passive');
    const short = findSpec(item => kindAfter([...prefix1, run(touched, jump), item.jump], criterion) === 'too-short');
    const long = findSpec(item => kindAfter([...prefix1, item.jump], criterion) === 'too-long');
    const active = findSpec(item => item.spec.readiness === 'active' && kindAfter([...prefix1, run(pass2, jump), item.jump], criterion) === 'active-over-power');
    // The pass that opens the third step, then the reveal of the wish and the switch, which the board records as it shows them.
    const howReady = [...prefix1, run(pass2, jump), { kind: 'readiness-revealed' }];
    const both = [...howReady, run(active, jump)];
    const recommended = choice => [...both, { kind: 'recommended', choice }];
    const contexts = [
      { from: 'either-rail', events: [], jump: false },
      { from: 'either-rail after spare-only', events: [all.find(item => kindAfter([item.calm], criterion) === 'spare-only').calm], jump: false },
      { from: 'after-jump, condition missing', events: [run(pass1, criterion)], jump: false },
      { from: 'after-jump', events: prefix1, jump: true },
      { from: 'after-jump, timeout touched', events: [...prefix1, run(touched, jump)], jump: true },
      { from: 'after-jump, both sides tried', events: [...prefix1, run(short, jump), run(long, jump)], jump: true },
      { from: 'how-ready', events: howReady, jump: true },
      { from: 'how-ready, a warm spare passed', events: [...howReady, run(pass2, jump)], jump: true },
      { from: 'how-ready, both numbers', events: both, jump: true },
      { from: 'how-ready, both numbers and a warm spare', events: [...both, run(pass2, jump)], jump: true },
      { from: 'done, the warm spare recommended', events: recommended('passive'), jump: true },
      { from: 'done, both deciding recommended', events: recommended('active'), jump: true, moved: true },
    ];
    for (const context of contexts) {
      for (const item of all) {
        const events = [...context.events, context.moved ? run(item.spec, jump, 'criterion', true) : context.jump ? item.jump : item.calm];
        sayBlocks(after(events, criterion, context.from), `phase 3, ${context.from}`);
      }
      for (const strength of ['nudge', 'where', 'show']) {
        say(hintFor(history(context.events), strength).text, `hint, ${context.from}`);
        for (const spec of outsideSpecs) say(hintFor(history(context.events), strength, await modelOf(spec)).text, `hint, ${context.from}, design outside`);
      }
    }
    // The contrast run, on whatever design is on the board when the student asks for it.
    for (const item of all) {
      const contrast = { ...item.spec, detector: item.spec.primary };
      if (!full.has(specKey(contrast))) continue;
      sayBlocks(after([run(pass1, criterion), run(contrast, criterion, 'contrast')], criterion, 'contrast'), 'phase 3, contrast');
    }
    // Outside the exercise, at each step.
    for (const spec of outsideSpecs) for (const context of contexts) {
      sayBlocks(after([...context.events, run(spec, context.jump ? jump : criterion)], criterion, 'outside'), 'phase 3, outside');
    }
    // The debrief: the final warm spare, the idea's run, the first too-short and too-long runs and the watchdog run,
    // each of every value it can have.
    const distinct = (items, key) => [...new Map(items.map(item => [JSON.stringify(key(item)), item])).values()];
    const finals = distinct(all.filter(item => ['passes', 'wish-warm', 'passes-untried'].includes(kindAfter([...howReady, run(active, jump), item.jump], criterion))
      && item.jump.record.judged.meetsAll && item.spec.readiness === 'passive'), item => [item.jump.record.judged.worst.ticks, item.jump.record.powerW, item.spec.timeoutTicks]);
    const actives = [null, ...distinct(all.filter(item => item.spec.readiness === 'active' && item.jump.record.judged?.passes), item => [item.jump.record.judged.worst.ticks, item.jump.record.powerW])];
    const withinWish = idea => idea && idea.jump.record.judged.worst.ticks <= phases.CAPTAIN_WISH_TICKS;
    const shorts = [null, ...distinct(all.filter(item => ['jump-untouched', 'too-short'].includes(kindAfter([...prefix1, run(touched, jump), item.jump], criterion))), item => [item.spec.timeoutTicks, JSON.stringify(item.jump.record.judged.drills.filter(drill => !drill.within).map(drill => [drill.key, drill.ticks]))])];
    const longs = [null, ...distinct(all.filter(item => kindAfter([...prefix1, item.jump], criterion) === 'too-long'), item => [item.spec.timeoutTicks, item.jump.record.judged.worst.ticks])];
    const watchdogs = [null, ...distinct(all.filter(item => kindAfter([item.calm], criterion) === 'spare-only').map(item => item.calm),
      item => item.record.judged.worst.ticks), ...distinct(all.map(item => ({ ...item.spec, detector: item.spec.primary })).filter(spec => full.has(specKey(spec)))
      .map(spec => run(spec, criterion, 'contrast')), item => item.record.judged?.worst?.ticks ?? null)];
    // Each recommendation the runs allow: both deciding only once it met the wish. Without one (a game finished before
    // the recommendation was on the main path), the debrief keeps the finished warm spare.
    for (const final of finals) for (const idea of actives) for (const shortRun of shorts) for (const longRun of longs) for (const dog of watchdogs) {
      for (const choice of withinWish(idea) ? ['passive', 'active'] : [null]) {
        const events = [
          ...(dog?.record.purpose === 'contrast' ? [run(pass1, criterion), dog] : dog ? [dog, run(pass1, criterion)] : [run(pass1, criterion)]),
          { kind: 'condition-added' },
          ...(shortRun ? [run(touched, jump), shortRun.jump] : []), ...(longRun ? [longRun.jump] : []),
          run(pass2, jump), { kind: 'readiness-revealed' }, ...(idea ? [idea.jump] : []), final.jump, ...(choice ? [{ kind: 'recommended', choice }] : []),
        ];
        const ending = debrief(history(events));
        for (const words of kiteOf(ending.lines)) say(words, 'debrief');
        for (const segment of ending.segments) for (const item of segment.question?.choices ?? []) say(item.feedback.text, 'debrief question');
        for (const words of kiteOf(ending.ending)) say(words, 'debrief ending');
      }
    }
    // The recommendation: the captain and Mara answer with the warm spare's and the idea's numbers.
    for (const final of finals) for (const idea of actives.filter(withinWish)) for (const choice of ['passive', 'active']) {
      const events = [run(pass1, criterion), { kind: 'condition-added' }, run(pass2, jump), { kind: 'readiness-revealed' }, idea.jump, final.jump,
        { kind: 'recommended', choice }];
      sayBlocks(after(events, criterion, 'recommendation'), 'recommendation');
    }
  }

  // Every templated line of Kite's must have been reached at least once, or the walk missed a path.
  const reached = [...templated.values()].filter(template => {
    const pattern = new RegExp('^' + template.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\\?\{(\w+)\\?\}/g, '.+') + '$', 'i');
    return ![...spoken.keys(), ...text.keys()].some(words => pattern.test(words));
  });
  const unreached = [...templated.entries()].filter(([, template]) => reached.includes(template)).map(([id]) => id);
  for (const id of unreached) {
    text.set(`{${id}}`, /^out-extra/.test(id) ? 'a part the student adds names it by the id they gave it: open-ended' : 'a templated line the walk never reached');
  }
  const numbers = words => /\d/.test(words);
  const crewUnreached = [...crewTemplated.entries()].filter(([, template]) => {
    const pattern = new RegExp('^' + template.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\\?\{(\w+)\\?\}/g, '.+') + '$', 'i');
    return ![...crew.keys()].some(words => pattern.test(words));
  }).map(([id]) => id);
  return {
    // The crew's wordings the board can show, with their speaker as the script names them.
    crew: [...crew].map(([words, speaker]) => ({ text: words, speaker, numbers: numbers(words) })),
    crewUnreached,
    spoken: [...spoken].map(([words, from]) => ({ text: words, from, numbers: numbers(words) })),
    text: [...text].filter(([words]) => !spoken.has(words)).map(([words, reason]) => ({ text: words, reason })),
    unreached,
    faults: [...faults].map(([where, what]) => ({ where, what })),
  };
}

if (isMainThread && process.argv[1] === fileURLToPath(import.meta.url)) {
  const { kiteVoiced } = await load('kite-clips.mjs');
  const found = await boardKiteWordings();
  const out = process.argv.includes('--missing') ? found.spoken.filter(item => !kiteVoiced(item.text)) : found;
  console.log(JSON.stringify(out, null, 1));
}
