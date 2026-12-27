/**
 * The board (design section 25): one screen for an exercise that supplies `content.board`, instead of places or the
 * five built-in steps. Pure: it reads the board's data and the student's board state, and says where they are, what
 * the Studio shows, and what in the data breaks a rule. The screen is board-view.mjs.
 *
 * The data, one object per exercise:
 *
 *   board = {
 *     phases: [{ id, label, now?, holding? }],        // the strip; `now` is the bridge's Next line in it; a phase with
 *                                                     // no beats yet shows `holding` once reached
 *     studio: { mission: { given, show, steps } },     // the Studio as the board opens it: views are steps
 *     stimuli: { [id]: { label } },                    // what a run can cause, by id
 *     parts?: { name(id) → words },                   // what Kite calls a part of the design in a sentence
 *     selections?: { [kind:id]: words },               // the same for the rest a run can strike (a data cable)
 *     kite: { setting, concepts, followUps, problem },  // as guide.mjs has them; `problem` is "Where are we?"; a
 *                                                     // follow-up's `answer` may be several lines, and its
 *                                                     // `when(boardState)` offers it only once that holds
 *     beats: [{
 *       id, phase, view?,                              // the Studio view the beat opens; its first beat introduces it
 *       followUps: [followUpId], why?,                 // what "Ask a follow-up" and "Why?" offer during the beat
 *       stops: [{
 *         id, say: text | (facts) → text,              // Kite's words; `facts` are the runs so far, by stimulus
 *         todo?,                                       // what to do now, when the stop waits for an act
 *         point?: target,                              // the part of the Studio he rings while he says it
 *         act?: { kind: 'next' } | { kind: 'run', stimulus, label } | { kind: 'pick', label, skip, again? },   // `again`: its replay's key once done
 *         concept?,                                    // the background he offers once the stop is done
 *         followUps?: [followUpId],                    // added to the beat's from this stop on
 *       }],
 *     }],
 *   }
 *
 * The entry supplies what needs the Studio's engine or the page (entry.board, checked by boardEntryProblems):
 *   { design() → model,                              // the design the Studio opens, read-only in phase 1
 *     prepare(design, stimulusId) → model,           // the design with the stimulus in it, as the Studio runs it
 *     read(result, model, stimulusId) → facts,       // what the run measured, read from the Studio's result
 *     acts?: { [kind]: render },                     // acts of the exercise's own beyond the built-in ones
 *     onPhase?(phaseId, ctx),                        // a phase opening: mount gauges, start a talk (board-view.mjs ctx)
 *     phaseNote?(state) → text | null }              // what stands in for a phase the student passed over, in plain words
 *
 * The student's board state, saved in the exercise's products as `board`:
 *   { done: ['<beat>/<stop>'], runs: { [stimulusId]: facts }, picked: [id], expectation: null | 'committed' | 'skipped',
 *     place? }                                         // where a student who moves by themself is (board-navigation.mjs)
 */

export const BUILT_IN_ACTS = Object.freeze(['next', 'run', 'pick']);
export const MAX_WORDS = 40;

const isText = value => typeof value === 'string' && value.trim().length > 0;

/** The board state of a student who has not started. */
export function emptyBoardState() {
  return { done: [], runs: {}, picked: [], expectation: null };
}

/** The board state in `products`, created on first use. */
export function boardStateOf(products) {
  products.board ??= emptyBoardState();
  return products.board;
}

export const stopKey = (beat, stop) => beat.id + '/' + stop.id;

/** A copy of `state` with the stop `key` done; `state` itself when it already is. */
export function completeStop(state, key) {
  if (state.done.includes(key)) return state;
  return { ...state, done: [...state.done, key] };
}

/**
 * Where the student is: the first stop not done, with its beat and phase; once every beat is done, the first phase
 * after them that has no beats yet, with its holding text.
 */
export function boardPosition(board, state) {
  for (const beat of board.beats) {
    const stop = beat.stops.find(item => !state.done.includes(stopKey(beat, item)));
    if (stop) return { phase: beat.phase, beat: beat.id, stop: stop.id };
  }
  const reached = new Set(board.beats.map(beat => beat.phase));
  const next = board.phases.find(phase => !reached.has(phase.id)) ?? board.phases.at(-1);
  return { phase: next.id, beat: null, stop: null, holding: next.holding ?? '' };
}

/** The Studio views the beats up to `beatId` open, in order (every beat's, for null). */
export function viewsUpTo(board, beatId) {
  const end = beatId === null ? board.beats.length : board.beats.findIndex(beat => beat.id === beatId) + 1;
  return [...new Set(board.beats.slice(0, end).map(beat => beat.view).filter(Boolean))];
}

/** Kite's words at `stop` as sentences, with what the runs so far measured: a stop's `say` may give one or several. */
const sentencesOf = (stop, facts) => [typeof stop.say === 'function' ? stop.say(facts) : stop.say].flat();

/** Kite's words at `stop`, with what the runs so far measured, as one text. */
export const sayOf = (stop, facts) => {
  const sentences = sentencesOf(stop, facts);
  return sentences.every(item => typeof item === 'string') ? sentences.join(' ') : sentences[0];
};

/**
 * What Kite's voice says for `stop`: the whole wording if `voiced` has it, else its sentences one after another if
 * every one is voiced, else nothing (a wording is said whole or not at all).
 */
export function spokenOf(stop, facts, voiced) {
  // A stop made of recorded lines names them (`spoken`): they are said one after the other, as recorded.
  if (stop.spoken?.length) return stop.spoken.every(voiced) ? [...stop.spoken] : [];
  const whole = sayOf(stop, facts);
  if (voiced(whole)) return [whole];
  const sentences = sentencesOf(stop, facts);
  return sentences.length > 1 && sentences.every(voiced) ? sentences : [];
}

/** The parts the pointing task offers, in its order: the computers, then the parts, then the spares of tactics. */
export function pickableIds(design, parts) {
  return [...design.hosts.map(host => host.id), ...design.instances.map(item => item.id),
    ...(design.tacticApplications ?? []).flatMap(item => item.request.replicas.map(replica => replica.id))]
    .filter(id => parts?.[id]);
}

const wordCount = text => (isText(text) ? text.trim().split(/\s+/).length : 0);

/** How many words the stop puts on screen before the student acts: Kite's words and what to do. */
export function stopWords(stop, facts) {
  return wordCount(sayOf(stop, facts)) + wordCount(stop.todo);
}

/** The beat and stop of a position, or nulls. */
export function located(board, position) {
  const beat = board.beats.find(item => item.id === position.beat) ?? null;
  return { beat, stop: beat?.stops.find(item => item.id === position.stop) ?? null };
}

/**
 * What the student pointed at against what lost power: the parts both name (in the student's order), those that lost
 * power and were not named, and those named that kept it.
 */
export function compareExpectation(picked, lost) {
  const right = picked.filter(id => lost.includes(id));
  const missed = lost.filter(id => !picked.includes(id));
  const extra = picked.filter(id => !lost.includes(id));
  return { right, missed, extra, exact: !missed.length && !extra.length };
}

/**
 * Every rule the board of `content` breaks, in words; empty when sound. `sample` holds the facts of a run of every
 * stimulus, so a stop whose words depend on a run is counted; `views` the Studio's view ids, when known.
 */
export function boardProblems(content, { sample = {}, views = null, extraActs = [] } = {}) {
  const board = content.board;
  if (!board) return [];
  const problems = [];
  const say = text => problems.push(`${content.id} board: ${text}`);
  const phases = new Set((board.phases ?? []).map(phase => phase.id));
  if (!board.phases?.length || !board.phases.every(phase => isText(phase.id) && isText(phase.label))) say('phases must each have an id and a label.');
  const acts = [...BUILT_IN_ACTS, ...(extraActs ?? [])];
  const concepts = board.kite?.concepts ?? {};
  const followUps = board.kite?.followUps ?? {};
  if (!board.kite?.problem?.length || board.kite.problem.length > 4) say('“Where are we?” has one to four slots.');
  const keys = new Set();
  for (const beat of board.beats ?? []) {
    if (!phases.has(beat.phase)) say(`beat ${beat.id} is in no phase of the board.`);
    if (beat.view && views && !views.includes(beat.view)) say(`beat ${beat.id} opens the view ${beat.view}, which the Studio does not have.`);
    for (const id of beat.followUps ?? []) if (!followUps[id]) say(`beat ${beat.id} offers an unknown follow-up ${id}.`);
    for (const stop of beat.stops ?? []) {
      const key = stopKey(beat, stop);
      if (keys.has(key)) say(`stop ${key} appears twice.`);
      keys.add(key);
      let words = 0;
      try {
        words = stopWords(stop, sample);
        if (!isText(sayOf(stop, sample))) say(`stop ${key} says nothing.`);
      } catch {
        say(`stop ${key} cannot say its words from the sample runs.`);
      }
      if (words > MAX_WORDS) say(`stop ${key} shows ${words} words before the student acts; at most ${MAX_WORDS}.`);
      const kind = stop.act?.kind ?? 'next';
      if (!acts.includes(kind)) say(`stop ${key} asks for an act ${kind} the board cannot do.`);
      if (['run', 'pick'].includes(kind) && !board.stimuli?.[stop.act.stimulus]) say(`stop ${key} runs the unknown stimulus ${stop.act.stimulus}.`);
      if (stop.concept && !concepts[stop.concept]) say(`stop ${key} offers the unknown background ${stop.concept}.`);
      for (const id of stop.followUps ?? []) if (!followUps[id]) say(`stop ${key} offers an unknown follow-up ${id}.`);
    }
  }
  return problems;
}

/** What the entry of a board exercise must supply, in words. */
export function boardEntryProblems(entry) {
  if (!entry?.content?.board) return [];
  const say = text => `${entry.content.id} board: ${text}`;
  const board = entry.board ?? {};
  return [
    ...(typeof board.design === 'function' ? [] : [say('entry.board.design() must give the design the Studio opens.')]),
    ...(typeof board.prepare === 'function' && typeof board.read === 'function' ? [] : [say('entry.board must prepare a run’s model and read its result.')]),
  ];
}

/**
 * Every line the board shows, with where it is in the data, for the ledger walk and the recordings test. A stop
 * whose words depend on a run is read with `facts`.
 */
export function boardLines(board, facts = {}) {
  const lines = [];
  const add = (path, text) => { if (isText(text)) lines.push({ path, text }); };
  for (const phase of board.phases) { add(`phases.${phase.id}.label`, phase.label); add(`phases.${phase.id}.holding`, phase.holding); }
  for (const beat of board.beats) {
    add(`beats.${beat.id}.why`, beat.why);
    for (const stop of beat.stops) {
      add(`beats.${beat.id}.${stop.id}.say`, sayOf(stop, facts));
      add(`beats.${beat.id}.${stop.id}.todo`, stop.todo);
      add(`beats.${beat.id}.${stop.id}.label`, stop.act?.label);
    }
  }
  return lines;
}

const FAULT_PHRASES = {
  power: (said, fault) => `${said} loses power at tick ${fault.fromTick}`,
  stall: (said, fault) => `${said} stalls from tick ${fault.fromTick} to tick ${fault.toTick}`,
  stop: (said, fault) => `${said}’s program stops at tick ${fault.fromTick}`,
};
/**
 * The run's title with when its fault strikes; a drill of two faults (`facts.faults`) names each with its own tick, so
 * the stall before a rail fails is never read as the rail's failure.
 */
function faultLead(facts, title, names) {
  const faults = facts.faults ?? [];
  if (faults.length < 2) return title + (facts.faultTick !== null ? ` at tick ${facts.faultTick}.` : '.');
  const phrases = faults.map(fault => FAULT_PHRASES[fault.kind](names(fault.id), fault));
  const told = phrases.join(', then ');
  return `${title}. ${told.charAt(0).toUpperCase()}${told.slice(1)}.`;
}

/**
 * The sentence a run's strip says, about the air only, and with `parts` about what lost power too. When the air moved
 * again without a takeover, after a computer's power came back, it says so, and names the controller that served again
 * once its power was back: it had restarted. Every tick is the run's.
 */
export function airSentence(facts, { title, parts, names }) {
  const lead = faultLead(facts, title, names);
  const resume = facts.resumeTick;
  const why = () => {
    const back = facts.takeover ? null : (facts.outages ?? []).filter(item => item.toTick <= resume)
      .reduce((latest, item) => (!latest || item.toTick > latest.toTick ? item : latest), null);
    if (!back) return '';
    const restarted = (facts.duty ?? []).find(row => (facts.down ?? []).some(item => item.id === row.id && item.toTick <= resume
      && row.intervals.some(interval => interval.fromTick >= item.toTick && interval.fromTick <= resume)));
    return `, once ${names(back.id)} had power again (tick ${back.toTick})` + (restarted ? ` and ${names(restarted.id)} had restarted` : '');
  };
  const air = facts.airStopsAt === null
    ? (facts.longestSilenceTicks > facts.cycleTicks
      ? ` The fans waited ${facts.longestSilenceTicks} ticks for a command, and the air kept moving.`
      : ` A command reached the fans every ${facts.cycleTicks} ticks, and the air kept moving.`)
    : ` The last command reached the fans at tick ${facts.lastCommandTick}; the air stopped at tick ${facts.airStopsAt}` +
      (resume !== null ? ` and moved again after a command at tick ${resume}${why()}.` : '.');
  const lost = parts && facts.lost.length ? ` Lost power: ${facts.lost.map(names).join(', ')}.` : '';
  return lead + air + lost;
}


/**
 * Who was on duty in a run, one row per controller, the primary's and then the spare's, each tick of the run serving
 * (commanding the fans) or not. Both rows serve at once when both decide; a controller that never served has a row
 * that never does.
 */
export const DUTY_CONTROLLERS = Object.freeze(['primary', 'spare']);
export function dutyRows(facts) {
  return DUTY_CONTROLLERS.map(id => {
    const intervals = (facts.duty ?? []).find(row => row.id === id)?.intervals ?? [];
    return { id, serving: facts.cells.map(cell => intervals.some(item => cell.tick >= item.fromTick && cell.tick < item.toTick)) };
  });
}

/**
 * Who was on duty in one short line, for the strip while its duty rows are folded: each controller that served, with
 * the stretches of ticks it served ("On duty: primary 0–9, spare 15–59"); `names` may rename a controller.
 */
export function dutySummary(facts, names = {}) {
  const stretches = serving => {
    const found = [];
    serving.forEach((on, tick) => {
      if (!on) return;
      const open = found.at(-1);
      if (open && open.to === tick - 1) open.to = tick; else found.push({ from: tick, to: tick });
    });
    return found.map(({ from, to }) => (from === to ? String(from) : `${from}–${to}`));
  };
  const served = dutyRows(facts).map(row => ({ id: row.id, ticks: stretches(row.serving) })).filter(row => row.ticks.length);
  return `On duty: ${served.length ? served.map(row => `${names[row.id] ?? row.id} ${row.ticks.join(', ')}`).join('; ') : 'nobody'}`;
}

const EVENT_WORDS = {
  power: label => `${label} fails`,
  stall: () => 'Link stalls',
  stop: label => `${label} stops`,
};
/**
 * The events a strip labels over its rows, in the order they strike: each fault of the drill (`facts.faults`) at its
 * own tick, and the takeover, named with `labels` (a part's name on a button).
 */
export function stripEvents(facts, labels) {
  const faults = (facts.faults ?? []).map(fault => ({ kind: fault.kind, tick: Math.floor(fault.fromTick), words: EVENT_WORDS[fault.kind](labels(fault.id)) }));
  const takeover = facts.takeover
    ? [{ kind: 'takeover', tick: Math.floor(facts.takeover.tick), words: `${labels(facts.takeover.component)} takes over` }] : [];
  return [...faults, ...takeover].sort((left, right) => left.tick - right.tick);
}

/** `items` as a sentence lists them: "a", "a and b", "a, b and c". */
const listed = items => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);
/**
 * Where each part of `model` runs, as a sentence: the text alternative of the Deployment view, named as Kite names the
 * parts (`names`). A tactic's replica (a warm spare) runs on its own host, beside the parts.
 */
export function deploymentSentence(model, names) {
  const replicas = (model.tacticApplications ?? []).flatMap(item => item.request?.replicas ?? []);
  const parts = [...model.instances, ...replicas];
  const hosts = model.hosts.map(host => {
    const on = parts.filter(part => part.host === host.id).map(part => names(part.id));
    return `${names(host.id)} runs ${on.length ? listed(on) : 'nothing'}`;
  });
  return `Deployment: ${hosts.join('; ')}.`;
}

/** The follow-ups Kite offers at `stop` of `beat`: the beat's, then those of its stops so far. */
export function followUpsAt(beat, stop) {
  const upTo = beat.stops.slice(0, beat.stops.indexOf(stop) + 1);
  return [...new Set([...(beat.followUps ?? []), ...upTo.flatMap(item => item.followUps ?? [])])];
}
