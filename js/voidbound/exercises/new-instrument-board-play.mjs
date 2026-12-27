/**
 * A New Instrument Before Dawn on the board: each phase's act (entry.board.acts), the stage (entry.board.stage) and
 * the deck's instruments (entry.board.onPhase). The lines and every choice among them are the phase logic's
 * (new-instrument-board-understand.mjs, -requirements.mjs, -goals.mjs, -ending.mjs); this module shows them, offers
 * what the block in front of the student asks for, and passes back what they did as an event.
 *
 * The board state (products.board) gains `ni`: { understand: [], requirements: [], design: [], ending: [], review,
 * open, pipe, picks }. The four event lists are the logic's acts; `review` says the review after the goals has opened;
 * `open` is the branch the stage shows whole, `pipe` the pipe the stream instrument shows, `picks` the report lines a
 * prediction names. A reload rebuilds everything from them: the last reply comes back, without being said again.
 */
import { element, button } from '../board-dom.mjs';
import { CREW, mountBoardCrew } from '../board-crew.mjs';
import { mountCrewFace } from '../board-crew-face.mjs';
import { FILTERS, KINDS } from './new-instrument-board-filters.mjs';
import { asFound } from './new-instrument-board-design.mjs';
import { PRIMES, lastNight, tonight } from './new-instrument-board-recordings.mjs';
import { changingReading, storeTwice } from './new-instrument-board-judge.mjs';
import { comparisonsFor } from './new-instrument-board-comparisons.mjs';
import { AS_FOUND_PIPES, burstReadout, damagedBursts, fixedChain, openPipes, pipeReadout, predictionBefore, understandLinesAfter, understandState, walkSamples, wholeCountReport } from './new-instrument-board-understand.mjs';
import { designWords, requirementsLinesAfter, requirementsState, scenarioSentences } from './new-instrument-board-requirements.mjs';
import { designLinesAfter, designResult, designState, hintFor } from './new-instrument-board-goals.mjs';
import { reviewClock, endingLinesAfter, endingOpening, endingState, draftRecord, hasResponse, newCameraReplay } from './new-instrument-board-ending.mjs';
import { REFUSAL_PHRASES, SOURCE_WORDS, branchSources, isSource, kindsOf } from './new-instrument-board-edits.mjs';
import { ALARM_BOXES, ALARM_PIPES, CONCEPTS, FACTS, LINES, OPENING_REPORT, WALK, PALETTE, PREDICTIONS, RECORD_FIELD, SCENARIOS, TALKS, TASKS, WINDOWS, lineOf } from './new-instrument-board-script.mjs';
import { mountStudioStage } from './new-instrument-board-studio-stage.mjs';
import { guardFor, nameOf as cardName, pipeKey, studioId } from './new-instrument-board-studio.mjs';
import { GO_ON, said } from './new-instrument-board-lines.mjs';

const CREW_SPEAKERS = new Set(Object.keys(CREW));
const READ = new Set(['Student', 'Card', 'Screen', 'Record']);
const emptyNi = () => ({ understand: [], requirements: [], design: [], ending: [], review: false, open: null, pipe: null, picks: [] });
export const niOf = state => ({ ...emptyNi(), ...(state?.ni ?? {}) });
const changeNi = (ctx, mutate) => ctx.change(current => ({ ...current, ni: mutate(niOf(current)) }));
const push = (ctx, phase, event) => changeNi(ctx, ni => ({ ...ni, [phase]: [...ni[phase], event] }));

/** The chain the Design phase starts from: as the student left it in Understand. */
export const designStart = state => (understandState(niOf(state).understand).fixed ? fixedChain() : asFound());
const designOf = state => designState(niOf(state).design, { start: designStart(state) });
/** What the stage shows: the design on the stage of the phase in front of the student. */
function stageDesign(ctx) {
  const ni = niOf(ctx.state());
  if (ctx.phase() === 'design') return { design: designOf(ctx.state()).design, sources: designOf(ctx.state()).sources };
  return { design: understandState(ni.understand).design, sources: ['camera'] };
}

// ---------------------------------------------------------------- Names

/** How a box or a camera is named in a sentence and on a key. */
export function nameOf(design, ref) {
  if (isSource(ref)) return capital(SOURCE_WORDS[ref]);
  if (ref.startsWith('fold:')) return { 'fold:optical': 'Optical branch', 'fold:heat': 'Heat branch', 'fold:laser': 'Laser branch' }[ref] ?? ref;
  const node = design.nodes.find(item => item.id === ref);
  if (!node) return ref;
  // A Match is named by the stream it pairs the dims with, once it has one.
  if (node.filter === 'match') {
    const partner = node.params?.name;
    const matches = design.nodes.filter(item => item.filter === 'match');
    return ['heat', 'laser'].includes(partner) ? `Match (${partner})` : matches.length > 1 ? `Match ${matches.indexOf(node) + 1}` : 'Match';
  }
  const same = design.nodes.filter(item => item.filter === node.filter);
  const branch = branchSources(design)[ref];
  const job = FILTERS[node.filter].job;
  return same.length > 1 && branch ? `${job} (${branch})` : same.length > 1 ? `${job} ${same.indexOf(node) + 1}` : job;
}
const capital = text => text.charAt(0).toUpperCase() + text.slice(1);

// ---------------------------------------------------------------- The stage

/**
 * The stage of the board: Architecture Studio drawing the pipeline (new-instrument-board-studio-stage.mjs), shown the
 * board's state each time it changes. What the student does on the stage comes back as the phase's own acts: a move in
 * Understand, an edit in Design, a refusal (Kite says it, once), Undo and Redo.
 */
export function stage(container, { emit, ctx }) {
  const drawing = mountStudioStage(container, { emit, hear: detail => hearStage(ctx(), detail) });
  const show = () => {
    const c = ctx();
    if (!c) return;
    c.niStage = drawing;
    drawing.show(stageModel(c));
  };
  return { ...drawing, refresh: show };
}

/** What the stage shows for the board's state now. */
function stageModel(c) {
  const { design, sources } = stageDesign(c);
  const ni = niOf(c.state());
  const phase = c.phase() === 'design' ? (ni.review ? 'review' : 'design') : c.phase();
  const state = phase === 'design' || phase === 'review' ? designOf(c.state()) : null;
  const understood = understandState(ni.understand);
  const editing = phase === 'design' && !['done'].includes(state.goal);
  return {
    // What Kite has built: the palette prices a filter as the clock does, from there (play-through 5, item 25).
    phase, design, sources, goal: state?.goal ?? 1, built: state?.built ?? design,
    open: state ? (ni.open && ni.openGoal === state.goal ? ni.open : workingBranch(state)) : 'optical',
    // One view: the deployment view cannot hold the whole design at a readable size, so "Runs on" is a control in
    // Kite's column for the card or branch selected on the stage (runsOnControls).
    views: ['pipeline'],
    guard: stageGuard(phase, editing, understood, () => stageDesign(c).design),
    recording: phase === 'understand' || phase === 'requirements' ? lastNight() : tonight(),
    // In Understand the stage marks damaged frames only once the student has looked into the pipes: before, the marks
    // would answer the predictions Kite asks there.
    flow: phase !== 'understand' || understood.foundSaid || understood.fixShown,
    doubled: Boolean(state && state.storeOffer === 'shown' && !state.changedSince),
    notes: Object.fromEntries(design.nodes.filter(node => node.filter === 'match').map(node => [studioId(node.id), `waits up to ${node.params?.window ?? 0} ms`])),
    // Sophia's opening: the report large in the diagram's place, until she hands over to Kite.
    opening: phase === 'understand' && !understood.handedOver ? openingReport(c, understood) : null,
    ...walkStage(c, phase, understood, design),
    // The deck's reading of heat, for the count under the heat Match, while the design is the one replayed.
    heat: state?.last?.deck.table && !state.changedSince ? { got: state.last.deck.table.share.measured, of: state.last.deck.table.share.of } : null,
    // Kite's patch, once shown in the review and while it stays.
    patch: Boolean(ni.review && endingState(ni.ending).patch && endingState(ni.ending).patchKept !== false),
  };
}

/**
 * The stage as Kite's walk has got (Understand): the boxes named and captioned for every step reached, or skipped with
 * "I know this"; the samples under the pipes; no «source» or «sink» until Design; the ports from the first move; and
 * no "A" in the optical filters' names until Mara has said the heat camera writes its own format (Requirements).
 * Elsewhere every name, mark and port shows.
 */
function walkStage(c, phase, understood, design) {
  const req = requirementsState(niOf(c.state()).requirements);
  const plain = phase === 'understand' || (phase === 'requirements' && !(req.lettered || (req.renamed && c.niLettered)));
  const names = plain ? Object.fromEntries(design.nodes.filter(node => /^optical\d-/.test(node.id)).map(node => [node.id, FILTERS[node.filter].job.replace(/ A$/, '')])) : {};
  const kinds = plain ? Object.fromEntries(Object.entries(kindsOf(design)).flatMap(([from, kind]) => design.nodes.filter(node => node.in.includes(from))
    .map(node => [pipeKey(from, node.id), PLAIN_KINDS[kind] ?? KINDS[kind]]))) : {};
  // «source» and «sink» come on in Design as Kite names them, once the student has pressed the heat camera.
  const skipped = !requirementsState(niOf(c.state()).requirements).read;
  const marks = phase === 'review' || (phase === 'design' && (skipped || designOf(c.state()).opened.has('heat')));
  // Fold is offered from the moment Kite explains folding (d-fold, with the marks), never before (Studio round 11).
  if (phase !== 'understand') return { names, kinds, unnamed: [], marks, foldable: marks, ports: true, samples: {} };
  const done = new Set(c.state().done ?? []);
  const reached = WALK.findIndex(step => !done.has(`chain/${step.id}`));
  const steps = WALK.slice(0, reached < 0 ? WALK.length : reached + 1);
  const named = new Set(steps.flatMap(step => step.names ?? []));
  const unnamed = understood.handedOver ? ['camera', ...design.nodes.map(node => node.id)].filter(id => !named.has(id)) : [];
  const captions = Object.assign({}, ...steps.map(step => step.caption ?? {}));
  const samples = Object.fromEntries(Object.entries(walkSamples(done)).map(([pipe, sample]) => [pipeKey(...pipe.split('->')), sample]));
  return { names, kinds, unnamed, captions, marks: false, ports: understood.controls.ports, samples };
}

/** The report of the opening: the whole count as found, its lines pressed for Sophia (understand.mjs `lineReply`). */
function openingReport(c, understood) {
  return {
    heading: OPENING_REPORT.heading, under: OPENING_REPORT.under,
    rows: wholeCountReport(asFound()).map((count, index) => ({ line: index + 1, count })),
    lit: c.niLit ?? [],
    // The lines the student found, each marked in words and gold (play-through 4, item 29: a thin outline only).
    found: [...understood.lines].filter(line => OPENING_REPORT.found[line]).sort((a, b) => a - b),
    onPress: line => c.niAct?.act({ kind: 'line', line }),
  };
}

/** The guard of each phase: Understand moves once the pipes are read; Design edits; the review and Requirements none. */
function stageGuard(phase, editing, understood, design) {
  const refuse = reason => said('x-refused-fixed', { reason }).text;
  if (phase === 'understand') {
    const guard = guardFor({ phase: 'understand', design });
    return edit => (['undo', 'redo'].includes(edit.op) || understood.controls.move ? guard(edit) : refuse(REFUSAL_PHRASES.notYet));
  }
  if (!editing) return edit => (['undo', 'redo'].includes(edit.op) ? true : refuse(REFUSAL_PHRASES.notNow));
  return guardFor({ phase: 'design', design });
}

/** What the student did on the stage, as the phase's act. */
function hearStage(c, detail) {
  const act = c?.niAct?.act;
  if (!act) return;
  const phase = c.phase();
  if (detail.kind === 'undo' || detail.kind === 'redo') return act({ kind: detail.kind });
  if (detail.kind === 'edit') {
    if (phase === 'understand') { for (const edit of detail.edits) act({ kind: 'move', edit }); return; }
    return act(detail.edits.length === 1 ? { kind: 'edit', edit: detail.edits[0] } : { kind: 'edit', edits: detail.edits });
  }
  if (detail.kind === 'refused') {
    // The game's own refusal (its guard said no): the edit is made in the logic too, which refuses it and says why.
    if (detail.code === 'guard' && detail.edit && !detail.edit.many) return act(phase === 'understand' ? { kind: 'move', edit: detail.edit } : { kind: 'edit', edit: detail.edit });
    // A pipe into a box with no free input port, refused by the stage before the guard is asked: the game judges the same
    // pipe, so Kite says what a second stream needs and the hints follow from it (play-through 4, item 1). Refused
    // before a box was chosen (no box on the stage can take it), it names only where it would come from.
    if (detail.code === 'no-port' && detail.edit?.op === 'connect' && phase === 'design') {
      return act(detail.edit.to ? { kind: 'edit', edit: detail.edit } : { kind: 'connect-none', from: detail.edit.from });
    }
    return act({ kind: 'studio-refused', code: detail.code });
  }
}

/** The branch the student is working on (the last camera added that has filters, else the optical one); none once built. */
function workingBranch(state) {
  const branch = branchSources(state.design);
  for (const sensor of ['laser', 'heat']) if (state.sources.includes(sensor) && !['laser-built', 'done'].includes(state.goal) && (sensor === 'laser' || state.goal !== 3)) {
    if (sensor === 'heat' && state.design.nodes.every(node => branch[node.id] !== 'heat') && state.goal !== 1) continue;
    return sensor;
  }
  // Built (the laser in, the review): every branch folded, so the whole design stands at its largest.
  if (['laser-built', 'done'].includes(state.goal)) return null;
  return state.goal === 3 ? 'laser' : 'heat';
}

// ---------------------------------------------------------------- Lines on the board

/**
 * Shows one block's lines: Kite's in his column, a crew member's as a remark with their face, or in the conversation
 * when one is open; the student's own as "You:". Kite's are said by his voice, the crew's by theirs.
 */
function showLines(target, all, ctx, { conversation = null, silent = false, faces = [] } = {}) {
  target.replaceChildren();
  // A line that says "that lamp" marks the lamp on the rail while it stands (`points`, a signal's id).
  // The rail stands in the room's top bar, outside the board.
  const room = target.closest('#exercise-room') ?? document;
  for (const signal of room.querySelectorAll('.ship-signal[data-pointed]')) delete signal.dataset.pointed;
  for (const line of all) if (line.points) room.querySelector(`.ship-signal[data-signal="${line.points}"]`)?.setAttribute('data-pointed', '');
  // A line marked `explain` is said only while Kite explains fully ("Explain and guide").
  const lines = all.filter(line => !line.explain || ctx.explaining?.() !== false);
  // Lines one after another by the same crew member share one portrait: a second face would push what comes next out
  // of the column. The face acts each of its lines.
  let remark = null;
  for (const line of lines) {
    if (line.speaker === 'Student') { remark = null; target.append(element('p', 'You: ' + line.text, 'board-play-line board-student-said')); }
    else if (CREW_SPEAKERS.has(line.speaker) && !conversation) {
      if (remark?.speaker === line.speaker) {
        remark.ids.add(line.id);
        remark.figure.append(element('blockquote', line.text, 'board-remark-text'));
        ctx.deck?.follow?.(line);
        continue;
      }
      const person = CREW[line.speaker];
      const figure = element('figure', '', 'board-remark');
      const face = element('div', '', 'board-remark-face');
      face.setAttribute('aria-hidden', 'true');
      const ids = new Set([line.id]);
      faces.push(mountCrewFace(face, { person, services: silent ? null : ctx.services, content: ctx.content, voice: ctx.crewVoice, acts: said => ids.has(said.id) }));
      figure.append(face, element('figcaption', person.name, 'board-remark-name'), element('blockquote', line.text, 'board-remark-text'));
      target.append(figure);
      remark = { speaker: line.speaker, figure, ids };
    } else if (!CREW_SPEAKERS.has(line.speaker)) {
      remark = null;
      target.append(element('p', line.text, READ.has(line.speaker) ? 'board-play-line ni-screen-line' : 'board-play-line'));
      // A line about a lamp says where that lamp is, under his words (play-through 5, item 18: the ring alone, at the
      // top middle, went unseen beside his column).
      const lamp = line.points && room.querySelector(`.ship-signal[data-signal="${line.points}"] .ship-signal-label`)?.textContent.trim();
      if (lamp) {
        const where = element('p', '', 'ni-pointer');
        const arrow = element('span', '↑ ');
        arrow.setAttribute('aria-hidden', 'true');
        where.append(arrow, `Ringed in gold at the top of the screen: the ${lamp} lamp.`);
        target.append(where);
      }
      // A long note keeps one line in view, the rest behind a disclosure.
      if (line.more) {
        const details = document.createElement('details');
        details.className = 'ni-line-more';
        details.append(element('summary', 'What was filled in'), element('p', line.more));
        target.append(details);
      }
    }
    ctx.deck?.follow?.(line);
  }
  if (silent) return;
  const kite = lines.filter(line => line.speaker === 'Kite').map(line => line.text);
  const crew = lines.filter(line => CREW_SPEAKERS.has(line.speaker) && !conversation);
  ctx.kite?.say(kite);
  (async () => { await ctx.kite?.silent(); for (const line of crew) await ctx.crewVoice.say(line); })();
}

// ---------------------------------------------------------------- The phases' acts

/**
 * The act of a phase's one stop: the phase's replies block by block, and under each what it asks the student to do.
 * `phase` is 'understand', 'requirements' or 'design' (the review after the goals is Design's too).
 */
function phaseAct(phase) {
  return (area, stop, beat, finish, ctx) => {
    area.closest('.board-kite-stop')?.classList.add('is-acting');
    const lines = element('div', '', 'board-play-lines');
    lines.setAttribute('aria-live', 'polite');
    const controls = element('div', '', 'ni-act');
    const status = element('p', '', 'board-act-note');
    status.setAttribute('role', 'status');
    area.append(lines, controls, status);
    const faces = [];
    let blocks = [], at = 0, talk = null;
    const disposeFaces = () => { for (const face of faces.splice(0)) face.dispose(); };

    const logicPhase = () => (phase === 'design' && niOf(ctx.state()).review ? 'ending' : phase);
    /**
     * The reply to the student's last act; an act nobody answers (an undo, a second press) keeps the act the reply
     * before it asked for, without its lines, so a reload never leaves the student without a way on.
     */
    function replyFor() {
      const blocks = replyTo(ctx.state());
      if (blocks.length) return blocks;
      const state = ctx.state();
      const ni = niOf(state);
      const key = phase === 'design' ? (ni.review ? 'ending' : 'design') : phase;
      for (let back = 1; back <= ni[key].length; back++) {
        const earlier = replyTo({ ...state, ni: { ...ni, [key]: ni[key].slice(0, -back) } });
        if (earlier.length) return [{ lines: [], act: earlier.at(-1).act }];
      }
      return [];
    }
    function replyTo(state) {
      const ni = niOf(state);
      if (phase === 'understand') return understandLinesAfter(ni.understand);
      if (phase === 'requirements') return requirementsLinesAfter(ni.requirements);
      if (!ni.review) return designLinesAfter(ni.design, { start: designStart(state), ...designWords(ni.requirements) });
      const result = designResult(ni.design, { start: designStart(state) });
      return ni.ending.length ? endingLinesAfter(ni.ending, result, { start: designStart(state) }) : endingOpening();
    }

    // The lines of the block last shown, so a quiet redraw that brings new lines says them (round 9: the review's
    // opening and the lines after a box pressed in Design were shown and never said).
    let shownKey = null;
    /**
     * Draws the block the student is at. `silent`: nothing is said and focus stays (a reload, a phase come back to);
     * `sayNew` with it: lines not shown before are said all the same, focus still stays (a redraw after a box press).
     */
    function render({ silent = false, sayNew = false } = {}) {
      disposeFaces();
      const block = blocks[at];
      if (!block) return;
      const key = JSON.stringify(block.lines.map(line => line.id ?? line.text));
      const hush = silent && !(sayNew && key !== shownKey);
      shownKey = key;
      // The review's stage shows three rows with Kite's patch: the deck, which needs little there, gives it room.
      area.closest('.board')?.toggleAttribute('data-review', logicPhase() === 'ending');
      syncTalk(block);
      if (block.deck) ctx.deck?.turn?.({ kind: 'choose', page: block.deck });
      if (talk) {
        lines.replaceChildren();
        const crewLines = block.lines.filter(line => CREW_SPEAKERS.has(line.speaker));
        const kiteLines = block.lines.filter(line => !CREW_SPEAKERS.has(line.speaker) && line.speaker !== 'Student');
        const lastCrew = block.lines.findLastIndex(line => CREW_SPEAKERS.has(line.speaker));
        const kiteAfter = kiteLines.length && block.lines.findIndex(line => kiteLines.includes(line)) > lastCrew;
        // Kite's lines that come before the crew's are said first, beside the conversation (as before).
        if (!kiteAfter) showLines(lines, kiteLines, ctx, { conversation: talk, silent: hush, faces });
        talkLines(crewLines, () => {
          // The crew's last word stays on screen until the student goes on: then the conversation closes, if the
          // block goes on with Kite's lines or with keys of his column, and those follow, said in his column.
          const keys = keysFor(block, phase, ctx, { act, goOn, status, finish });
          if (!kiteAfter && keys.replies) return offer(block, silent);
          const close = () => {
            ctx.crew.unmount();
            if (kiteAfter) showLines(lines, kiteLines, ctx, { silent: hush, faces });
            // Kite names the formats: the filters take their letter now, as he says it (play-through 5, item 16).
            if (kiteLines.some(line => line.id === 'k-rename')) { ctx.niLettered = true; ctx.studioRefresh?.(); }
            offer(block, silent);
          };
          // One key and no line of Kite's after the crew's: the key stands where the last line is, in the conversation,
          // not alone on an empty card in his column (play-through 4, item 17).
          const only = !kiteAfter && !keys.replies && keys.elements?.length === 1 && keys.elements[0].tagName === 'BUTTON' ? keys.elements[0] : null;
          if (crewLines.length && only) talk.offer([{ label: only.textContent, act: () => { ctx.crew.unmount(); only.click(); } }]);
          else if (crewLines.length) talk.offer([{ label: 'Go on', act: close }]);
          else close();
        });
      } else {
        showLines(lines, block.lines, ctx, { silent: hush, faces });
        offer(block, silent);
      }
      syncGauges(ctx);
      ctx.handbook?.arrive(cardsMet(ctx.state()));
      ctx.studioRefresh?.();
      ctx.gauges.update();
    }

    /** In a talk, the crew's lines one at a time in the conversation, "Go on" between them; then the act's choices. */
    function talkLines(crewLines, then) {
      const list = [...crewLines];
      const nextLine = () => {
        const line = list.shift();
        if (!line) return then();
        talk.say(line);
        // A line that counts report lines lights them on the stage while it is said (Sophia's "two, three, five").
        if (ctx.niLit !== (line.lights ?? null)) { ctx.niLit = line.lights ?? null; ctx.studioRefresh?.(); }
        if (list.length) talk.offer([{ label: 'Go on', act: nextLine }]);
        else nextLine();
      };
      nextLine();
    }

    /** A conversation is open while a talk is (Requirements) or a crew member calls (Mara's question, Malik's). */
    function syncTalk(block) {
      const req = requirementsState(niOf(ctx.state()).requirements);
      // Every crew line is said in the conversation, as in exercise 1; so is Sophia's opening, and its task.
      const wanted = phase === 'requirements' && (req.open || (req.malik && !req.malikDone))
        || block.act.kind === 'answer' && ['power', 'alarm'].includes(block.act.question)
        || ['press-line', 'sophia-close', 'handover'].includes(block.act.kind)
        || block.lines.some(line => CREW_SPEAKERS.has(line.speaker));
      if (wanted && !talk) {
        ctx.crew.mount(container => {
          talk = mountBoardCrew(container, { services: ctx.services, content: ctx.content, voice: ctx.crewVoice });
          return () => { talk?.dispose(); talk = null; };
        });
      } else if (!wanted && talk) ctx.crew.unmount();
    }

    /** The keys the block asks for, in Kite's column or, in a conversation, as the replies under the crew's words. */
    function offer(block, silent) {
      controls.replaceChildren();
      status.textContent = '';
      const keys = keysFor(block, phase, ctx, { act, goOn, status, finish });
      talk?.task(keys.task ? TASKS[keys.task] : keys.taskText ?? '');
      if (talk && keys.replies) talk.offer(keys.replies);
      // An act a conversation cannot offer ends it, so its keys show in Kite's column: never a talk without a way on.
      else if (talk && keys.elements.length) ctx.crew.unmount();
      else if (talk) talk.offer([]);
      // In a conversation the replies are the controls; outside one, the keys in Kite's column.
      controls.append(...(talk && keys.replies ? [] : keys.elements));
      if (!silent) focusNext();
      keepNextInView(controls);
    }

    /**
     * The first control of the act that can be seen; with none (a task done on the stage, the record open), Kite's
     * words, unless the student's focus is still somewhere on the board: it never falls to the page (usability, 8).
     */
    function focusNext() {
      const next = [...controls.querySelectorAll('button, select, textarea, input')].find(item => !item.closest('[hidden]') && item.getClientRects().length);
      if (next) return next.focus({ preventScroll: true });
      const at = document.activeElement;
      if (talk || (at && at !== document.body && at.isConnected)) return;
      if (!lines.textContent.trim()) return;
      lines.tabIndex = -1;
      lines.focus({ preventScroll: true });
    }

    function goOn() {
      if (at < blocks.length - 1) { at += 1; render(); }
    }
    /** An event of the student's: saved, then the logic's reply from its first block. */
    function act(event, { to = logicPhase() } = {}) {
      const waiting = blocks[at]?.act;
      // A new edit or a build retires any comparison that still shows the previous replay.
      if (to === 'design') ctx.cover.hide({ focus: false });
      held += 1;
      push(ctx, to, event);
      // A replay plays on the stage too, from the start of its window, and the report fills as it plays.
      if (event.kind === 'replay') ctx.niStage?.play?.();
      if (replyTo(ctx.state()).length) {
        blocks = replyFor();
        at = 0;
        // Kite reads the replay once it has played: his result is not on screen while the report still fills
        // (play-through 4, item 10).
        if (event.kind === 'replay') afterReplay(() => render()); else render();
      } else {
        // An act nobody answers (a second press of a pipe or a box, an edit Kite has nothing to say about) leaves what
        // is on screen and in his voice as it is: drawing it again would cut his line off and take his question away
        // (round 8: u-see-2 and d-lamps were cut off this way). Only what the student is asked to do is drawn again,
        // from the state as it is now, unless they are reading a reply page by page.
        const block = blocks[at];
        if (block && block.act.kind !== 'next' && !talk) {
          blocks = [{ ...block, act: replyFor().at(-1)?.act ?? waiting ?? block.act }];
          at = 0;
          offer(blocks[0], !controls.contains(document.activeElement));
        }
        syncGauges(ctx);
        ctx.studioRefresh?.();
        ctx.gauges.update();
      }
      if (event.kind === 'replay') ctx.gauges.update();
    }
    // The reply to a replay waits while the stage plays it, at most REPLAY_WAIT_MS; a later act drops it.
    let held = 0;
    function afterReplay(then) {
      const mine = held, from = Date.now();
      // While Kite's reply waits, the Report page fills as the run goes; once he gives the result, it shows it whole.
      ctx.niReplayPending = true;
      const check = () => {
        if (mine !== held) return;
        if (ctx.niStage?.progress?.().playing && Date.now() - from < REPLAY_WAIT_MS) { setTimeout(check, 250); return; }
        ctx.niReplayPending = false;
        then();
        ctx.gauges.update();
      };
      requestAnimationFrame(check);
    }
    const opened = blocks => blocks;
    blocks = opened(replyFor());
    // A phase opened for the first time starts at its first block, said; back after a reload or from another phase,
    // the last block of the last reply, not said again.
    const fresh = !niOf(ctx.state())[logicPhase()].length && !(logicPhase() === 'design' && niOf(ctx.state()).review);
    at = fresh ? 0 : Math.max(0, blocks.length - 1);
    render({ silent: !fresh });
    ctx.niAct = { act, refresh: (how = { silent: true, sayNew: true }) => { blocks = replyFor(); at = Math.min(at, blocks.length - 1); render(how); }, phase, stop: stop.id };
    return () => { disposeFaces(); if (talk) ctx.crew.unmount(); if (ctx.niAct?.phase === phase) ctx.niAct = null; };
  };
}

// ---------------------------------------------------------------- The keys each act asks for

/** The longest Kite's reply to a replay waits for the stage to finish playing it. */
const REPLAY_WAIT_MS = 12000;
const key = (label, onClick, className = 'board-play-key') => button(label, onClick, className);
const primary = (label, onClick) => button(label, onClick, 'action board-play-key');
const group = (label, children) => {
  const box = element('div', '', 'ni-keys');
  box.setAttribute('role', 'group');
  box.setAttribute('aria-label', label);
  box.append(...children);
  return box;
};
const studentKey = (id, onClick) => key(LINES[id].text, onClick, 'board-play-key ni-student-key');

function keysFor(block, phase, ctx, { act, goOn, status, finish }) {
  const a = block.act;
  const one = elements => ({ elements });
  switch (a.kind) {
    // A page break: in a conversation it is a reply under the crew's words, since Kite's column is hidden there.
    case 'next': return { elements: [primary(a.label ?? 'Go on', goOn)], replies: [{ label: a.label ?? 'Go on', act: goOn }] };
    // Sophia's opening: the report on the stage is pressed; her task stands under her words.
    case 'press-line': return { elements: [element('p', TASKS[a.task], 'board-kite-todo')], replies: [], task: a.task };
    case 'sophia-close': return { elements: [], replies: [...(a.ask ?? []).map(id => ({ label: LINES[id].text, act: () => act({ kind: 'ask', id }) })),
      { label: 'Go on', act: () => act({ kind: 'close' }) }] };
    case 'handover': return { elements: [], replies: [{ label: a.label, act: () => { act({ kind: 'handover' }); finish(); } }] };
    case 'press-box': return one([element('p', 'Press a box between the camera and Report, in the diagram.', 'board-kite-todo')]);
    case 'press-pipe': return one([element('p', 'Press a pipe in the diagram, a line between two boxes. They open one after another, from the camera on.', 'board-kite-todo')]);
    case 'ask': {
      const asks = (a.ask ?? []).map(id => studentKey(id, () => act({ kind: 'ask', id })));
      const thanks = a.thanks ? [key('Thank you', () => act({ kind: 'thanks' }))] : [];
      const press = a.orPress === 'box' ? [element('p', 'Or press another box in the diagram.', 'board-kite-todo')] : [];
      const inTalk = ['k-malik-a', 'k-malik-b', 'd-g3-q'].some(id => a.ask?.includes(id));
      const replies = phase === 'requirements' || inTalk ? [...(a.ask ?? []).map(id => ({ label: LINES[id].text, act: () => act({ kind: 'ask', id }) })),
        ...(a.thanks ? [{ label: 'Thank you', act: () => act({ kind: 'thanks' }) }] : [])] : null;
      return { elements: replies ? [] : [...asks, ...thanks, ...press], replies };
    }
    case 'move': return one([moveControl(ctx, act, status)]);
    case 'predict-fix': return one([fixPrediction(ctx, act)]);
    case 'replay': return one([primary(a.label, () => act({ kind: 'replay' }))]);
    case 'show-sophia': return one([primary(a.label, () => act({ kind: 'show-sophia' }))]);
    case 'next-phase': {
      if (phase === 'design' && a.label === 'On to the review') return one([primary(a.label, () => { changeNi(ctx, ni => ({ ...ni, review: true })); ctx.niAct?.refresh({}); })]);
      return one([primary(a.label, () => finish())]);
    }
    case 'press-heat': return one([element('p', 'Press the heat camera in the diagram.', 'board-kite-todo')]);
    case 'look-table': return one([primary(a.label, () => { ctx.deck?.turn?.({ kind: 'choose', page: 'table' }); act(a.event); })]);
    // The patch is drawn on the pipeline: that view opens, whichever was open.
    case 'look-patch': return one([primary(a.label, () => { ctx.niStage?.openView('pipeline'); act(a.event); })]);
    case 'call-mara': return one([primary(a.label, () => act(a.event))]);
    case 'call-malik': return one([primary(a.label, () => act({ kind: 'malik' }))]);
    case 'malik-done': return { elements: [], replies: [{ label: a.label, act: () => act({ kind: 'malik-done' }) }] };
    case 'talk': return { elements: a.choices.map(who => primary(`Talk to ${who === 'sophia' ? 'Sophia' : 'Mara'}`, () => act({ kind: 'talk', who }))) };
    case 'cards': return one(cardsControl(ctx, act));
    case 'show': return one([primary(a.label, () => act({ kind: 'show' }))]);
    case 'edit': return one(designControls(ctx, act, status));
    case 'build': return one([...comparisonKeys(ctx, designOf(ctx.state())), ...buildKeys(a, act)]);
    case 'store-offer': return one([key('Replay it', () => act({ kind: 'store-offer', accept: true })), key('No, go on', () => act({ kind: 'store-offer', accept: false }))]);
    case 'store-predicted': return one([group('What do you expect?', a.keys.map(item => key(item.label, () => act({ kind: 'store-predicted', answer: item.id }))))]);
    // The search's task under Kite's line, with "Where would you start?" while it is not asked.
    // The goal stands in the status note above; the card keeps the instruction (round 7 play-through, finding 3).
    case 'search': return one([element('p', LINES['u-task-2'].text, 'board-kite-todo'), ...(a.ask ?? []).map(id => studentKey(id, () => act({ kind: 'ask', id })))]);
    case 'change': return one([group('What would you change?', a.answers.map(id => key(LINES[id].text, () => act({ kind: 'change', choice: id.replace('a-change-', '') }), 'board-play-key ni-student-key')))]);
    case 'answer': {
      // In a conversation the question was the crew member's last line but one: after a wrong answer it stands as the
      // task under their reply, with the answers left.
      const prompt = a.prompt && !block.lines.some(line => line.id === a.prompt) ? LINES[a.prompt].text : '';
      // The alarm is answered by pressing a pipe of Mara's power log, not by a line of the student's.
      // Mara's own line asks it the first time; after a wrong pipe her reply stands above, and the task says it again.
      if (a.question === 'alarm') return { elements: [], replies: [{ node: powerLogPicture(a.answers, answer => act({ kind: 'answer', question: 'alarm', answer })) }],
        taskText: block.lines.some(line => line.id === 'e2-r-right') ? '' : prompt };
      const choices = a.answers.map(id => ({ label: LINES[id].text, act: () => act({ kind: 'answer', question: a.question, answer: id }) }));
      if (a.question === 'power') return { elements: [], replies: choices, taskText: prompt };
      // The question stands with its answers whenever the lines above no longer hold it (another pipe pressed, a wrong
      // answer tried): never answers without their question (usability review, blocking 2).
      const asked = prompt ? [element('p', prompt, 'board-kite-todo')] : [];
      return one([...asked, group('Your answer', choices.map(choice => key(choice.label, choice.act, 'board-play-key ni-student-key')))]);
    }
    case 'call': return one([primary(a.label, () => act({ kind: 'call' }))]);
    // The record stands over the stage, as large as the stage is (board-view.mjs `cover`); Kite's column keeps the key
    // that brings it back.
    // The key that brings it back shows only while it is closed. The sentence stays editable until Finish.
    case 'record':
    case 'finish': {
      const reopen = key('Open the decision record', () => show());
      const show = () => {
        reopen.hidden = true;
        ctx.cover.show({ title: 'Decision record', back: 'Back to the diagram', onBack: () => { reopen.hidden = false; reopen.focus(); },
          render: body => { body.append(recordControl(ctx, act)); } });
        // The record drawn again (opened, a save refused or made) takes the student's focus with it: their sentence is
        // the one thing to do here, unless they are elsewhere on the board already (usability review, 8).
        const at = document.activeElement;
        if (!at || at === document.body || !at.isConnected) document.querySelector('#ni-record-sentence')?.focus({ preventScroll: true });
      };
      show();
      const finishKey = a.kind === 'finish' ? [primary(a.label ?? 'Finish', async () => { act({ kind: 'finish' }); ctx.cover.hide({ focus: false }); finish(); await ctx.finish(); })] : [];
      return one([reopen, ...finishKey]);
    }
    case 'general-offer': return one([primary(a.labels[0], () => act({ kind: 'edit', edit: { op: 'general' } })), key(a.labels[1], () => act({ kind: 'general-declined' }))]);
    case 'patch-decision': return one([group('Kite’s patch', [key(a.labels[0], () => act({ kind: 'patch-decision', keep: true })), key(a.labels[1], () => act({ kind: 'patch-decision', keep: false }))])]);
    case 'predict': return one([]);
    default: return one([primary('Go on', goOn)]);
  }
}

/**
 * Mara's power log drawn as three boxes, for "Which pipe should the alarm read from?": the battery and the panels'
 * link feed the pairing, and the pairing's output, where the alarm reads now, leaves the picture. The pipes still
 * open (`open`, the answers not yet tried) are buttons; a pipe tried stays drawn.
 */
function powerLogPicture(open, choose) {
  const picture = element('div', '', 'ni-power-log');
  picture.setAttribute('role', 'group');
  picture.setAttribute('aria-label', 'Mara’s power log');
  for (const [index, name] of ALARM_BOXES.entries()) {
    const box = element('span', name, 'ni-power-box');
    box.dataset.box = String(index + 1);
    picture.append(box);
  }
  for (const pipe of ALARM_PIPES) {
    const name = `Pipe from ${pipe.from} to ${pipe.to}`;
    const line = open.includes(pipe.ask) ? button('', () => choose(pipe.ask), 'ni-power-pipe') : element('span', '', 'ni-power-pipe is-tried');
    line.dataset.pipe = pipe.ask;
    if (line.tagName === 'BUTTON') line.setAttribute('aria-label', name);
    else line.setAttribute('aria-hidden', 'true');
    picture.append(line);
  }
  picture.append(element('span', 'alarm reads here now', 'ni-power-out'));
  return picture;
}

/** Understand's one edit: a filter of the chain, before or after another box. */
function moveControl(ctx, act, status) {
  const { design } = understandState(niOf(ctx.state()).understand);
  const filters = design.nodes.filter(node => !FILTERS[node.filter].sink);
  const form = element('form', '', 'ni-edit');
  // No "A" in Understand: the formats come with Mara, and the filters take their letter then (walkStage).
  const plain = node => FILTERS[node.filter].job.replace(/ A$/, '');
  const which = select('Filter to move', filters.map(node => [node.id, plain(node)]));
  const side = select('Where', [['before', 'before'], ['after', 'after']]);
  const target = select('Next to', [['camera', 'the camera'], ...design.nodes.map(node => [node.id, plain(node)])]);
  const go = primary('Move', () => {});
  go.type = 'submit';
  form.append(which.label, side.label, target.label, go);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const edit = { op: 'move', node: which.value(), [side.value()]: target.value() };
    if (edit.before === 'camera') { status.textContent = 'Nothing comes before the camera: it is the source.'; return; }
    act({ kind: 'move', edit });
  });
  // The stage is where filters move; on a phone, where the stage takes no input, the form does it.
  form.classList.add('ni-narrow-only');
  const box = element('div', '', 'ni-design');
  // The question stands with the control, so a student who pressed the next pipe before Kite's "What would you change?"
  // still meets it (u-found may be on a page they skipped).
  const task = element('p', LINES['u-change-move'].text, 'board-kite-todo ni-wide-only');
  box.append(task, form, replayKey(act));
  // Where Kite has just said it above, once is enough (play-through 4, item 21: the sentence stood twice).
  requestAnimationFrame(() => {
    if ([...(status.parentElement?.querySelectorAll('.board-play-line') ?? [])].some(line => line.textContent === task.textContent)) task.remove();
  });
  return box;
}
const replayKey = act => key('Replay the whole count', () => act({ kind: 'replay' }));

/** A labelled select: `options` as [value, words]. */
let selectCount = 0;
/**
 * What the student last chose in each field of Kite's column, by the field's words: a reply redraws the column (a
 * line of Kite's about Match comes as Match is picked), and the choices stay. A box pressed on the stage is chosen
 * in the fields that name a box (onSelect).
 */
const draft = new Map();
function select(labelText, options, chosen = null) {
  const control = element('select');
  const kept = draft.get(labelText);
  const value = options.some(([id]) => id === kept) ? kept : chosen;
  for (const [id, text] of options) control.add(new Option(text, id, false, id === value));
  control.addEventListener('change', () => draft.set(labelText, control.value));
  return { label: field(labelText, control), control, value: () => control.value };
}
/** A form control with its label beside it, tied by `for`, so the control's name is the label's words alone. */
function field(labelText, control) {
  control.id ||= `ni-field-${++selectCount}`;
  const box = element('div', '', 'ni-field');
  const label = element('label', labelText, 'ni-field-name');
  label.htmlFor = control.id;
  box.append(label, control);
  return box;
}

/** The lines Kite asks about before the replay: the report's lines as toggles on the deck, then Done, None or Skip. */
function fixPrediction(ctx, act) {
  const box = element('div', '', 'ni-keys');
  box.append(element('p', 'Press the lines you expect to change on the Report page below the diagram, then Done.', 'board-kite-todo'),
    primary('Done', () => act({ kind: 'fix-predicted', answer: [...niOf(ctx.state()).picks] })),
    ...PREDICTIONS['q-fix'].map(item => key(item.label, () => act({ kind: 'fix-predicted', answer: item.id }))));
  return box;
}

/** Requirements: the scenarios' empty parts, each a group of cards. */
function cardsControl(ctx, act) {
  const state = requirementsState(niOf(ctx.state()).requirements);
  const groups = [];
  const parts = [
    ...Object.entries(SCENARIOS.changing.parts).filter(([, part]) => part.cards).map(([id, part]) => ['changing', id, `${SCENARIOS.changing.name}: ${part.name}`, part]),
    // Each row names its case, so the two measures of Keeping up read apart (play-through 4, item 9).
    ...SCENARIOS.keeping.rows.flatMap(row => Object.entries(row.parts).map(([id, part]) => [row.id, id, `${SCENARIOS.keeping.name} when ${row.when}: ${part.name}`, part])),
  ];
  for (const [scenario, id, name, part] of parts) {
    if (state.filled[`${scenario}/${id}`]) continue;
    groups.push(group(name, [element('p', name, 'ni-keys-name'), ...part.cards.map(card => key(card.text, () => act({ kind: 'card', scenario, part: id, card: card.id }), 'board-play-key ni-card'))]));
  }
  // One empty part at a time, so its cards fit Kite's column beside the deck's sentences (the play-through: the third
  // list was below the fold).
  // Showing the crew is no card: it stands apart from the part's cards, as the act it is (play-through 3, item 6).
  const show = element('div', '', 'ni-cards-show');
  // The way on is lit only once every part is picked (play-through 4, item 7: it shone gold before any pick).
  show.append((groups.length ? key : primary)('Show Sophia and Mara', () => act({ kind: 'show' })));
  return [...groups.slice(0, 1), show];
}

function buildKeys(a, act) {
  const [first, second] = a.labels;
  const keys = [primary(first, () => act({ kind: 'build', how: a.how ?? 'build' }))];
  if (second) keys.push(key(second, () => act(second === 'Not yet' ? { kind: 'not-yet' } : { kind: 'not-yet' })));
  return keys;
}

/** The reference examples never edit the stage, spend minutes, or replace the student's replay. */
function comparisonKeys(ctx, state) {
  const options = comparisonsFor(state);
  if (!options.length) return [];
  const keys = options.map(option => {
    const open = key(option.label, () => {
      const example = option.open();
      const { heading } = ctx.cover.show({
        title: example.title, onBack: () => open.focus(),
        render(body) {
          const panel = element('div', '', 'ni-design');
          panel.append(element('strong', option.current), element('p', example.setup));
          for (const [index, question] of example.questions.entries()) {
            const step = comparisonQuestion(question);
            step.hidden = index > 0;
            panel.append(step);
          }
          body.append(panel);
        },
      });
      heading.focus();
    });
    return open;
  });
  return [group('Compare before building', keys)];
}

function comparisonQuestion(question) {
  const step = element('div', '', 'ni-design');
  const feedback = element('p');
  feedback.setAttribute('role', 'status');
  const keys = question.choices.map(choice => {
    const answer = key(choice.label, () => {
      for (const control of keys) control.setAttribute('aria-pressed', String(control === answer));
      feedback.textContent = choice.feedback;
      if (step.nextElementSibling) step.nextElementSibling.hidden = false;
    });
    answer.setAttribute('aria-pressed', 'false');
    return answer;
  });
  step.append(element('h3', question.prompt, 'board-panel-title'), group(question.prompt, keys), feedback);
  return step;
}

// ---------------------------------------------------------------- Design's controls: Kite's column

const EDITS = Object.freeze([
  ['add', 'Add'], ['remove', 'Remove'], ['move', 'Move'], ['connect', 'Connect to'], ['window', 'Match’s window'], ['runs-on', 'Runs on'],
]);

/** Kite's column in Design: one edit at a time, Undo, Replay and the hint key. Switching every branch to general filters is Kite's offer, once the student has generalised one by hand. */
function designControls(ctx, act, status) {
  const state = designOf(ctx.state());
  const design = state.design;
  const names = ref => nameOf(design, ref);
  const boxes = design.nodes.filter(node => !FILTERS[node.filter].sink);
  const refs = [...state.sources, ...design.nodes.map(node => node.id)];
  const panel = element('div', '', 'ni-design');
  const form = element('form', '', 'ni-edit');
  const offered = EDITS.filter(([id]) => (id === 'runs-on' ? state.offers.runsOn : id === 'window' ? design.nodes.some(node => node.filter === 'match') : true));
  const kind = select('Edit', offered.map(([id, words]) => [id, words]), ctx.niEdit ?? 'add');
  // A box pressed on the stage is what the edit names first; else the camera of the goal.
  const chosenRef = () => ctx.niSelected ?? (state.goal === 3 ? 'laser' : 'heat');
  const fields = element('div', '', 'ni-edit-fields');
  const make = primary('Make this edit', () => {});
  make.type = 'submit';
  form.append(kind.label, fields, make);
  const palette = PALETTE.filter(entry => entry.from <= (typeof state.goal === 'number' ? state.goal : 3));
  let read = () => null;
  function fill() {
    ctx.niEdit = kind.value();
    fields.replaceChildren();
    const chosen = chosenRef();
    if (kind.value() === 'add') {
      const control = element('select');
      for (const entry of palette) {
        const optgroup = document.createElement('optgroup');
        optgroup.label = entry.words.split(' · ')[0];
        for (const id of entry.filters) optgroup.append(new Option(`${FILTERS[id].job} · takes ${FILTERS[id].ports.map(port => port.map(k => KINDS[k]).join(' or ')).join('; ')}`, id));
        control.append(optgroup);
      }
      if (draft.has('Filter')) control.value = draft.get('Filter');
      control.addEventListener('change', () => {
        draft.set('Filter', control.value);
        if (['match', 'store'].includes(control.value)) ctx.niAct?.act({ kind: 'opened', what: control.value });
      });
      const filter = field('Filter', control);
      const after = select('After', refs.map(ref => [ref, names(ref)]), chosen);
      fields.append(filter, after.label);
      read = () => ({ op: 'add', filter: control.value, after: after.value() });
    } else if (kind.value() === 'remove') {
      const which = select('Box', boxes.map(node => [node.id, names(node.id)]), chosen);
      fields.append(which.label);
      read = () => ({ op: 'remove', node: which.value() });
    } else if (kind.value() === 'move') {
      const which = select('Box', boxes.map(node => [node.id, names(node.id)]), chosen);
      const side = select('Where', [['after', 'after'], ['before', 'before']]);
      const target = select('Next to', refs.map(ref => [ref, names(ref)]));
      fields.append(which.label, side.label, target.label);
      read = () => ({ op: 'move', node: which.value(), [side.value()]: target.value() });
    } else if (kind.value() === 'connect') {
      const from = select('From', refs.map(ref => [ref, names(ref)]), chosen);
      const to = select('To', design.nodes.map(node => [node.id, names(node.id)]));
      fields.append(from.label, to.label);
      read = () => ({ op: 'connect', from: from.value(), to: to.value() });
    } else if (kind.value() === 'window') {
      const matches = design.nodes.filter(node => node.filter === 'match');
      const which = select('Match', matches.map(node => [node.id, `${names(node.id)}, now ${node.params.window} ms`]));
      const ms = select('Waits up to', WINDOWS.map(value => [String(value), `${value} ms`]), '600');
      fields.append(which.label, ms.label);
      read = () => ({ op: 'window', node: which.value(), ms: Number(ms.value()) });
    } else if (kind.value() === 'runs-on') {
      const which = select('Box', boxes.map(node => [node.id, names(node.id)]), chosen);
      const processor = select('Processor', [['1', 'Processor 1'], ['2', 'Processor 2, the spare']]);
      fields.append(which.label, processor.label);
      read = () => ({ op: 'runs-on', node: which.value(), processor: Number(processor.value()) });
    }
  }
  kind.control.addEventListener('change', () => fill());
  kind.control.addEventListener('change', () => draft.set('Edit', kind.value()));
  fill();
  form.addEventListener('submit', event => {
    event.preventDefault();
    const edit = read();
    if (edit) act({ kind: 'edit', edit });
  });
  const undo = key('Undo', () => act({ kind: 'undo' }));
  undo.disabled = !state.canUndo;
  const replay = primary('Replay both recordings', () => { status.textContent = 'Replaying…'; requestAnimationFrame(() => act({ kind: 'replay' })); });
  // Each step keeps one name, whatever its line (play-through 5, item 2): the third is a change Kite makes, or, where the
  // choice is the student's, each way's price in minutes.
  const hints = group('Hint', [['look', 'Where to look'], ['measure', 'Which measure'], ['change', state.offers.changeHint ? 'What to change (offered)' : 'What to change']]
    .map(([strength, words]) => key(words, () => act({ kind: 'hint', strength }))));
  // The stage is where the design is edited: the palette, drops onto pipes and boxes, moves, Delete. The form
  // stays for a phone, where the stage takes no input. Match's window has no control on its card: it is set here.
  form.classList.add('ni-narrow-only');
  const how = element('p', 'Edit in the diagram: drop a filter from Filters onto a pipe or a box; choose a box or a pipe, then Move, Connect or Delete beside it. Keys in the diagram: A for Filters, M, C, F to fold or open, Delete. Then replay.', 'board-kite-todo ni-wide-only');
  // Replay and Undo first: after an edit on the stage they are what comes next; the settings in the column follow.
  const keys = element('div', '', 'ni-edit-keys');
  keys.append(replay, undo);
  // Turned down once, building stays one press away while the replay still holds.
  if (state.buildDeclined && state.buildOffered && !state.changedSince) {
    const how = state.buildOffered.green ? 'build' : 'as-is';
    keys.prepend(primary(how === 'build' ? 'Build it' : 'Build it as it is', () => act({ kind: 'build', how })));
  }
  // How to edit on the stage stands until the first edit has been made, then gives its room to the design's controls
  // (pedagogy review, finding 6).
  panel.append(...(state.firstEdit ? [] : [how]), ...comparisonKeys(ctx, state), keys, form, ...windowControls(state, act), ...runsOnControls(ctx, state, act), hints);
  return [panel];
}

/**
 * Runs on: which processor does the work of the filter or branch selected on the stage. A branch is all its filters,
 * moved as one edit. The Studio's deployment view would hold the whole design only at a third of its size.
 */
function runsOnControls(ctx, state, act) {
  if (!state.offers.runsOn) return [];
  const design = state.design;
  const rows = branchSources(design);
  const filters = design.nodes.filter(node => !FILTERS[node.filter].sink && !isSource(node.id));
  const branches = [...new Set(filters.map(node => rows[node.id]).filter(Boolean))];
  // Two filters of one name (general Drop damaged on heat and on the laser) say whose branch they are on, as Match (heat)
  // does (play-through 5, item 24).
  const named = filters.map(node => cardName(design, node));
  const options = [...branches.map(row => [`branch:${row}`, `The whole ${row} branch`]),
    ...filters.map((node, i) => [node.id, named.indexOf(named[i]) !== named.lastIndexOf(named[i]) && rows[node.id] ? `${named[i]} (${rows[node.id]})` : named[i]])];
  // The card selected on the stage, else the branch being built.
  const offered = id => options.some(([value]) => value === id);
  const selected = [ctx.niSelected, 'branch:laser', options[0]?.[0]].find(offered);
  const which = select('Runs on, for', options, selected);
  const on = processor => {
    const chosen = which.value();
    const nodes = chosen.startsWith('branch:') ? filters.filter(node => rows[node.id] === chosen.slice(7)).map(node => node.id) : [chosen];
    const edits = nodes.map(node => ({ op: 'runs-on', node, processor }));
    act(edits.length === 1 ? { kind: 'edit', edit: edits[0] } : { kind: 'edit', edits });
  };
  // The two keys share one row (a long name wraps inside its key), so Kite's own keys stay in the window at 1280 by 720
  // once the laser has brought the processors' lamps (play-through 4, item 6).
  const processors = group('Its processor', [key('Processor 1', () => on(1)), key('Processor 2, the spare', () => on(2))]);
  processors.classList.add('ni-keys--one-row');
  return [which.label, processors];
}

/** Match's window, one select per Match: the one setting the stage's cards do not offer. */
function windowControls(state, act) {
  return state.design.nodes.filter(node => node.filter === 'match').map(node => {
    const control = element('select');
    for (const ms of WINDOWS) control.add(new Option(`${ms} ms`, String(ms), false, ms === (node.params?.window ?? 0)));
    control.addEventListener('change', () => act({ kind: 'edit', edit: { op: 'window', node: node.id, ms: Number(control.value) } }));
    return field(`${cardName(state.design, node)} waits up to`, control);
  });
}

/**
 * The decision record: its lines drafted from the student's replays, and the student's own last sentence, which stays
 * editable until Finish. Kite reminds the student what to write if they try to save an empty field.
 * Once they save, the model sentence and the three questions stand beside it.
 */
function recordControl(ctx, act) {
  const state = ctx.state();
  const ni = niOf(state);
  const ending = endingState(ni.ending);
  const result = designResult(ni.design, { start: designStart(state) });
  const record = draftRecord(result, { start: designStart(state), patchKept: ending.patchKept ?? true });
  const box = element('section', '', 'ni-record');
  box.setAttribute('aria-label', 'Decision record');
  const list = element('ul', '', 'ni-record-lines');
  // What the design gave up and its risks wait for the student's own sentence (draftRecord `waits`).
  list.append(...record.lines.filter(line => ending.saved || !record.waits.includes(line.id)).map(line => element('li', line.text)));
  const area = element('textarea');
  area.id = 'ni-record-sentence';
  area.rows = 3;
  area.placeholder = RECORD_FIELD.hint;
  // What the student is writing survives a redraw (a refused save, Kite's reply) until it is saved.
  area.value = ctx.niRecordDraft ?? ending.saved ?? '';
  area.addEventListener('input', () => { ctx.niRecordDraft = area.value; });
  const label = field(RECORD_FIELD.label, area);
  // The note survives the redraw that a save brings (the record is drawn again from the saved state).
  const note = element('p', ctx.niRecordNote ?? '', 'board-act-note');
  note.setAttribute('role', 'status');
  const save = primary(ending.saved ? 'Save your change' : 'Save the record', () => {
    ctx.niRecordNote = hasResponse(area.value) ? 'Saved. You can change it until you finish.' : LINES['rec-short'].text;
    note.textContent = ctx.niRecordNote;
    act({ kind: 'record', sentence: area.value.trim() });
  });
  // The student's sentence first, where the record opens: it is the one thing to do here; what Kite drafted follows.
  // Once it is saved, Kite's own sentence and the three checks stand right under it, to read against it: nothing is
  // graded (pedagogy review, finding 1).
  box.append(label, save, note);
  if (ending.saved) {
    const checks = element('ul', '', 'ni-record-checks');
    checks.append(...record.checks.map(line => element('li', line.text)));
    box.append(element('h3', 'Beside yours, Kite’s', 'board-panel-title'), element('p', record.model, 'ni-record-model'), checks);
  }
  box.append(element('h3', 'Drafted from your replays', 'board-panel-title'), list);
  return box;
}

// ---------------------------------------------------------------- Selections on the stage

/** Whether Understand's search is on: Sophia has handed over and the board is at the search's stop (the walk done). */
const searching = ctx => understandState(niOf(ctx.state()).understand).handedOver && ctx.niAct?.phase === 'understand' && ctx.niAct?.stop === 'twelve';

/** A box or a pipe pressed on the stage: in Understand an act of its own, in Design what the edit and the stream name. */
function onSelect(ctx, target) {
  const phase = ctx.phase();
  const ni = niOf(ctx.state());
  // The branch the student opens stays open for this goal; the next goal opens its own working branch.
  if (target.fold) {
    const goal = phase === 'design' ? designOf(ctx.state()).goal : null;
    changeNi(ctx, current => ({ ...current, open: target.fold, openGoal: goal }));
    ctx.studioRefresh?.();
    return;
  }
  if (target.pipe) {
    changeNi(ctx, current => ({ ...current, pipe: target.pipe }));
    ctx.deck?.turn?.({ kind: 'choose', page: 'stream' });
    if (phase === 'understand') {
      const number = AS_FOUND_PIPES.indexOf(target.pipe) + 1;
      if (number < 1) { ctx.gauges.update(); ctx.studioRefresh?.(); return; }
      // The search: any pipe, in any order, once Sophia has handed over and Kite's walk is done.
      if (searching(ctx)) ctx.niAct?.act({ kind: 'pipe', pipe: number });
    }
    ctx.gauges.update();
    ctx.studioRefresh?.();
    return;
  }
  if (target.box) {
    // Design's first act: the student finds the heat camera on the stage.
    if (phase === 'design' && target.box === 'heat' && !designOf(ctx.state()).opened.has('heat')) ctx.niAct?.act({ kind: 'opened', what: 'heat' });
    ctx.niSelected = target.box;
    for (const name of ['Box', 'After', 'From']) draft.set(name, target.box);
    if (phase === 'understand') {
      const node = understandState(ni.understand).design.nodes.find(item => item.id === target.box);
      if (node && searching(ctx)) ctx.niAct?.act({ kind: 'box', filter: node.filter });
    } else ctx.niAct?.refresh();
  }
}

/**
 * The next thing to press stays in view: when Kite's column holds more than it shows, it scrolls (by itself, not the
 * page) so the act's first control stands in it, with the lines above it as far as they fit. Run after the column's
 * layout settles.
 */
function keepNextInView(controls) {
  requestAnimationFrame(() => {
    const first = controls.querySelector('button, select, textarea, input');
    const column = controls.closest('.board-kite');
    if (!first || !column || column.scrollHeight <= column.clientHeight) return;
    const box = column.getBoundingClientRect(), at = first.getBoundingClientRect();
    if (at.top >= box.top && at.bottom <= box.bottom) return;
    // The control near the column's lower edge, so the lines that led to it stay above it.
    column.scrollTop += at.bottom - box.bottom + Math.min(box.height / 3, 160);
  });
}

/** The prediction before a pipe's first look: its question and keys in Kite's column; the answer opens the pipe. */
function askPrediction(ctx, asked, number) {
  const area = document.querySelector('.board-kite-act .ni-act');
  const lines = document.querySelector('.board-kite-act .board-play-lines');
  if (!area || !lines) return;
  showLines(lines, [lineOf(asked.id)], ctx);
  area.replaceChildren(group('Your prediction', asked.keys.map(item => key(item.label, () => ctx.niAct?.act({ kind: 'pipe', pipe: number, answer: item.id })))));
  area.querySelector('button')?.focus({ preventScroll: true });
}

// ---------------------------------------------------------------- The deck's instruments

/** A gauge's heading; the gauge is a named region that takes focus, so its words scroll by keyboard on a short window. */
const gaugeHeading = (box, text) => {
  box.append(element('h3', text, 'board-panel-title'));
  box.setAttribute('role', 'region');
  box.setAttribute('aria-label', text);
  box.tabIndex = 0;
  showMoreBelow(box);
};

/**
 * Words that run past a lower edge say so there: "More below" (css/voidbound-board-pipeline.css), until the student has
 * scrolled to the end. A gauge that scrolls by itself (a deck page on a short window) carries its own; where the bench
 * of instruments scrolls as a whole, one stands at the bench's lower edge, over the board. Where the page scrolls as one
 * column (a phone), nothing on the board scrolls, and nothing is shown.
 */
function showMoreBelow(box) {
  const cue = element('p', 'More below: scroll', 'ni-more');
  cue.setAttribute('aria-hidden', 'true');
  const check = () => {
    if (!box.isConnected) return;
    if (box.lastElementChild !== cue) box.append(cue);
    box.toggleAttribute('data-more-below', scrolls(box) && contentBottom(box, cue) > box.getBoundingClientRect().bottom + 4);
    const bench = box.closest('.board-bench');
    if (bench) benchCue(bench, check);
  };
  box.addEventListener('scroll', check, { passive: true });
  new ResizeObserver(check).observe(box);
  new MutationObserver(() => requestAnimationFrame(check)).observe(box, { childList: true, subtree: true, characterData: true });
  requestAnimationFrame(check);
}

const scrolls = node => /auto|scroll/.test(getComputedStyle(node).overflowY) && node.scrollHeight > node.clientHeight + 1;

/** Where the words of a gauge end on screen, the cue left out. */
const contentBottom = (box, cue) => Math.max(...[...box.children].filter(child => child !== cue && child.getClientRects().length)
  .map(child => child.getBoundingClientRect().bottom));

/** The bench's own cue, beside it in the board's grid and laid over its lower edge; shown while the bench has more below. */
function benchCue(bench, check) {
  let cue = bench.nextElementSibling?.classList.contains('ni-more-bench') ? bench.nextElementSibling : null;
  if (!cue) {
    cue = element('p', 'More below: scroll', 'ni-more ni-more-bench');
    cue.setAttribute('aria-hidden', 'true');
    bench.after(cue);
  }
  if (!bench.dataset.niMoreWatched) {
    bench.dataset.niMoreWatched = '';
    bench.addEventListener('scroll', check, { passive: true });
  }
  cue.hidden = !(scrolls(bench) && bench.scrollHeight - bench.clientHeight - bench.scrollTop > 4);
}

/** The report: the whole count line by line, a count that is not a prime marked in words; in Design the probe's lines too. */
function mountReport(ctx) {
  ctx.gauges.mount('ni-report', box => {
    const body = element('div', '', 'ni-report');
    gaugeHeading(box, 'Report');
    box.append(body);
    const update = () => {
      const state = ctx.state();
      const ni = niOf(state);
      body.replaceChildren();
      if (ctx.phase() === 'design') {
        const design = designOf(state);
        const last = design.last;
        // After Kite's patch is decided: the report as Mara's new camera will give it, with or without the exposure.
        const patchKept = ni.review ? endingState(ni.ending).patchKept : null;
        if (patchKept !== null && patchKept !== undefined) {
          const { lines } = newCameraReplay(designResult(ni.design, { start: designStart(state) }).design, patchKept);
          body.append(reportList('Mara’s new camera, replayed', lines.map((line, index) => ({ count: line.count, prime: true, exposure: line.exposure ?? 'none' })), { buttons: false, exposure: true }));
          return;
        }
        // Before the first replay: the count as fixed, with the heat column Sophia asked for, still empty.
        if (!last?.deck.report) {
          const rows = wholeCountReport(fixedChain()).map((count, index) => ({ count, prime: count === PRIMES[index], heatEmpty: true }));
          const list = reportList('The last whole count', rows, { buttons: false });
          list.querySelector('.ni-report-title').after(element('p', 'New column, heat: a level, and warmer, cooler or no change. Empty until a design gives it; replay to fill it.', 'ni-quiet'));
          body.append(list);
          return;
        }
        // After the store's second replay: the whole count replayed twice without emptying it, every count doubled.
        if (design.storeOffer === 'shown' && !design.changedSince && design.design.nodes.some(node => node.filter === 'store')) {
          const twice = storeTwice(design.design).second;
          body.append(reportList('The whole count, replayed again without emptying the store', twice.map((count, index) => ({ count, prime: count === PRIMES[index] })), { buttons: false }));
          return;
        }
        // While the replay plays on the stage, its lines arrive as the run reaches them; then the whole report.
        // Once Kite has given the replay's result, the whole report stands, though the stage may still be playing it
        // (play-through 5, item 27: "Replaying: 13 of 37" under his result).
        const stageRun = ctx.niStage?.progress?.() ?? { playing: false, progress: 1 };
        const run = ctx.niReplayPending ? stageRun : { playing: false, progress: 1 };
        const upTo = rows => (run.playing ? rows.slice(0, Math.ceil(run.progress * rows.length)) : rows);
        // While it plays, the page says that it is still writing, and how far it has got (usability review, 11).
        if (run.playing) body.append(element('p', `Replaying: ${upTo(last.deck.report.night).length} of ${last.deck.report.night.length} lines of the whole count so far.`, 'ni-quiet'));
        body.append(reportList('The whole count', upTo(last.deck.report.night), { buttons: false }), reportList('The probe’s recording', upTo(last.deck.report.tail), { buttons: false, tail: true, first: PRIMES.length - last.deck.report.tail.length + 1 }));
        if (run.playing) { clearTimeout(ctx.niReportTick); ctx.niReportTick = setTimeout(update, 250); }
        return;
      }
      const understood = understandState(ni.understand);
      const counts = wholeCountReport(understood.replayed);
      // A line the student found in the opening carries what Sophia said of it, until the replay sets it right.
      const rows = counts.map((count, index) => ({ count, prime: PRIMES.includes(count), expected: PRIMES[index],
        ...(understood.lines.has(index + 1) && OPENING_REPORT.found[index + 1] && !understood.fixShown && { note: OPENING_REPORT.found[index + 1] }) }));
      const pressLine = line => {
        const u = understandState(ni.understand);
        if (!u.lineFive && line === 5) return ctx.niAct?.act({ kind: 'line', line });
        if (u.fixed && u.fixPredicted === null) changeNi(ctx, current => ({ ...current, picks: current.picks.includes(line) ? current.picks.filter(item => item !== line) : [...current.picks, line] }));
      };
      body.append(reportList('The last whole count', rows, { buttons: true, onPress: pressLine, picks: ni.picks }));
    };
    update();
    return { update, keyWords: () => 'line by line' };
  }, { page: { kind: 'report', name: 'Report' } });
}

function reportList(title, rows, { buttons, onPress, picks = [], tail = false, first = 1 } = {}) {
  const section = element('section', '', 'ni-report-list');
  section.append(element('h4', title, 'ni-report-title'));
  const list = element('ol', '', 'ni-report-lines');
  rows.forEach((row, index) => {
    const words = `${row.count}${row.note ? ` · ${row.note}` : row.prime ? '' : ', not prime'}${row.exposure ? ` · exposure ${row.exposure}` : ''}${tail && row.heatLevel !== null && row.heatLevel !== undefined ? ` · heat ${row.heatLevel}, ${row.heat}` : ''}${tail && row.laserMm ? ` · moves ${row.laserMm} mm` : ''}${row.heatEmpty ? ' · heat: none yet' : ''}`;
    const item = element('li', '', 'ni-report-line');
    if (!row.prime) item.dataset.wrong = 'true';
    // A line with Sophia's note takes a row of its own, so it stays one line tall and the rows stay even (item 22).
    if (row.note) item.dataset.note = 'true';
    // The probe's recording holds the count's last four bursts: its lines keep their numbers in the whole count
    // (play-through 5, item 27: the burst of 139 read "Line 1" there and "Line 34" above).
    const label = `Line ${index + first}: ${words}`;
    if (buttons) {
      const press = button(label, () => onPress(index + 1), 'ni-report-key');
      press.setAttribute('aria-pressed', String(picks.includes(index + 1)));
      item.append(press);
    } else item.append(element('span', label));
    list.append(item);
  });
  section.append(list);
  return section;
}

/**
 * One burst through one pipe, as the Stream page shows it: frames as a strip of small pictures with the black ones
 * marked, numbers as a chart, dims with how long each lasted, the count. Each picture has a text alternative that says
 * the same as its words.
 */
function burstView(readout) {
  const box = element('div', '', 'ni-burst');
  if (readout.empty) { box.append(element('p', 'Nothing went through this pipe during burst five.', 'ni-quiet')); return box; }
  if (readout.frames !== undefined) {
    const words = `${readout.frames} frames. ${readout.failing ? `${readout.failing} doesn’t fit its checksum` : 'All fit their checksum'}. ${readout.black.length} ${readout.black.length === 1 ? 'is' : 'are'} black.`;
    const strip = element('div', '', 'ni-burst-strip');
    strip.setAttribute('role', 'img');
    strip.setAttribute('aria-label', words);
    for (let index = 0; index < readout.frames; index++) {
      const tile = element('span', '', 'ni-burst-tile');
      if (readout.black.includes(index)) tile.dataset.black = '';
      strip.append(tile);
    }
    box.append(element('p', words), strip);
  } else if (readout.numbers) {
    const values = readout.numbers;
    const dips = values.filter((value, index) => value < 200 && (values[index - 1] ?? 999) >= 200);
    const zero = values.some(value => value < 1);
    const words = `${values.length} numbers, one for each frame. ${dips.length} dips${zero ? ', one of them a single number: 0' : ''}.`;
    box.append(element('p', words), chartOf(values, words));
  } else if (readout.dims) {
    const lengths = readout.dims.map(seconds => (seconds < 0.1 ? seconds.toFixed(2) : seconds.toFixed(1)).replace(/^0/, '0'));
    box.append(element('p', `${readout.dims.length} dims, each with how long it lasted: ${lengths.map(length => `${length} s`).join(', ')}.`));
  } else box.append(element('p', `The count: ${readout.count}.`, 'ni-burst-count'));
  return box;
}

/** Numbers as a small line chart, its text alternative the words beside it. */
function chartOf(values, words) {
  const SVG = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'ni-burst-chart');
  svg.setAttribute('viewBox', `0 0 ${values.length} 100`);
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', words);
  const top = Math.max(...values, 1);
  const line = document.createElementNS(SVG, 'polyline');
  line.setAttribute('points', values.map((value, index) => `${index},${100 - (value / top) * 96}`).join(' '));
  line.setAttribute('vector-effect', 'non-scaling-stroke');
  svg.append(line);
  return svg;
}

/** The whole count through one pipe, in a sentence. */
const wholeWords = readout => `${readout.items.toLocaleString('en')} items${readout.marked !== undefined ? `; ${readout.marked} don’t fit their checksum` : ''}.`;

/** The stream in the pipe pressed last: what kind of item it carries, how many, how many marked damaged and dark. */
/**
 * A box's name in the deck's words, as its card on the stage names it (usability review, 23); in Understand the optical
 * filters without their "A".
 */
const stageName = (phase, design, ref) => (phase === 'understand' ? nameOf(design, ref).replace(/ A$/, '') : nameOf(design, ref));
/** What a pipe carries, in Understand's plain words (the formats come with Mara in Requirements). */
const PLAIN_KINDS = Object.freeze({ A: 'frames', sample: 'one number per frame', dim: 'dims', burst: 'bursts' });

function mountStream(ctx) {
  ctx.gauges.mount('ni-stream', box => {
    gaugeHeading(box, ctx.phase() === 'understand' ? 'Stream: what went through the pipe you pressed, during burst five' : 'Stream in the pipe');
    const body = element('div', '', 'ni-stream');
    box.append(body);
    const update = () => {
      const state = ctx.state();
      const ni = niOf(state);
      body.replaceChildren();
      if (!ni.pipe) { body.append(element('p', 'Press a pipe in the diagram to look inside it.', 'ni-quiet')); return; }
      const { design } = stageDesign(ctx);
      const [from, to] = ni.pipe.split('->');
      // The pipe pressed may be gone (a filter moved or deleted since): the deck names only a pipe on the stage.
      const onStage = design.nodes.some(node => node.id === to && (node.in ?? []).includes(from));
      if (!onStage) { body.append(element('p', 'Press a pipe in the diagram to look inside it.', 'ni-quiet')); return; }
      body.append(element('p', `${stageName(ctx.phase(), design, from)} → ${stageName(ctx.phase(), design, to)}`, 'ni-stream-pipe'));
      if (ctx.phase() === 'design') {
        const last = designOf(state).last;
        if (!last?.deck.pipes) { body.append(element('p', 'Replay both recordings to see what flows here.', 'ni-quiet')); return; }
        for (const [title, pipes] of [['The whole count', last.deck.pipes.night], ['The probe’s recording', last.deck.pipes.tail]]) {
          const pipe = pipes[ni.pipe];
          body.append(element('p', pipe ? `${title}: ${streamWords(pipe)}` : `${title}: nothing flowed here in the last replay.`));
        }
        return;
      }
      // Understand: what went through the pipe during burst five, from the recording; under it, smaller, the whole count.
      const shown = understandState(ni.understand).replayed;
      body.append(burstView(burstReadout(shown, ni.pipe, 5)));
      const whole = pipeReadout(shown, ni.pipe);
      if (whole) body.append(element('p', `The whole count: ${wholeWords(whole)}`, 'ni-stream-whole'));
    };
    update();
    return { update, keyWords: () => (niOf(ctx.state()).pipe ? 'a pipe' : 'none yet') };
  }, { page: { kind: 'stream', name: 'Stream' } });
}
function streamWords(pipe) {
  const words = KINDS[pipe.kind];
  const raw = /^[A-C]/.test(pipe.kind);
  return `${pipe.items.toLocaleString('en')} items, each ${words}${raw || pipe.marked ? ` · ${pipe.marked} marked damaged` : ''}${raw ? ` · ${pipe.dark} dark (no star light in them)` : ''}.`;
}

/** Each processor: how busy, and each filter's time per item against the time between items of its camera. */
function renderBars(ctx, body) {
  body.replaceChildren(element('h4', 'Processors', 'ni-load-title'));
  const last = designOf(ctx.state()).last;
  if (!last?.deck.bars) { body.append(element('p', 'Replay both recordings to measure the processors.', 'ni-quiet')); return; }
  const design = designOf(ctx.state()).design;
  const list = element('ul', '', 'ni-bar-list');
  for (const processor of last.deck.bars) {
    const item = element('li', '', 'ni-bar');
    item.style.setProperty('--ni-share', Math.min(1, processor.busy / 100));
    item.dataset.over = String(processor.busy > 100);
    item.append(element('span', `Processor ${processor.processor}: ${processor.busy} % busy${processor.busy > 100 ? ', items queue' : ''}`, 'ni-bar-words'), element('span', '', 'ni-bar-fill'));
    list.append(item);
  }
  const details = document.createElement('details');
  details.append(element('summary', 'Each filter’s time'));
  for (const processor of last.deck.bars) {
    const filters = element('ul', '', 'ni-clock-lines');
    for (const filter of processor.filters.filter(item => item.betweenMs)) filters.append(element('li', `${nameOf(design, filter.id)} (processor ${processor.processor}): ${filter.msPerItem} ms per item, one every ${filter.betweenMs} ms`));
    details.append(filters);
  }
  body.append(list, details);
}

/** The scenarios: in Requirements the sentences as the student builds them; in Design each measure with its reading. */
function mountTable(ctx) {
  ctx.gauges.mount('ni-table', box => {
    gaugeHeading(box, 'Your scenarios');
    const body = element('div', '', 'ni-table');
    box.append(body);
    const update = () => {
      body.replaceChildren();
      const ni = niOf(ctx.state());
      if (ctx.phase() === 'requirements') {
        const sentences = scenarioSentences(requirementsState(ni.requirements));
        body.append(element('p', `${SCENARIOS.changing.name} (${SCENARIOS.changing.quality}): ${sentences.changing}`),
          ...sentences.keeping.map(sentence => element('p', `${SCENARIOS.keeping.name} (${SCENARIOS.keeping.quality}): ${sentence}`)));
        return;
      }
      const state = designOf(ctx.state());
      const last = state.last;
      const table = element('table', '', 'ni-scenario-table');
      // The table's name is its caption; while the design has changed since the last replay, it says so.
      // The caption names the table for a screen reader; on screen the reading's header says the same in fewer lines.
      table.append(element('caption', state.changedSince ? 'From the last replay; the design has changed since.' : 'From the last replay.', 'sr-only'));
      const head = element('tr');
      const reading = state.changedSince ? 'Reading (last replay; changed since)' : 'Reading (last replay)';
      head.append(...['Measure', reading, 'Holds?'].map(text => { const th = element('th', text); th.scope = 'col'; return th; }));
      table.append(head);
      const clock = reviewClock(state, ni);
      // Spent, this design and, while the laser is still to come, the estimate for it: each named (judge.mjs).
      const changingNow = changingReading(clock);
      const changing = [changingNow.text, changingNow.holds === null ? '—' : changingNow.holds ? 'holds' : 'over'];
      const rows = [
        ['Changing it', changing[0], changing[1]],
        ['Heat on nine in ten dims', last?.deck.table ? `${last.deck.table.share.measured} of ${last.deck.table.share.of}` : 'not replayed', last?.deck.table ? (last.deck.table.share.holds ? 'holds' : 'under') : '—'],
        ['Every line on time', !last?.deck.table ? 'not replayed' : last.deck.table.onTime.busy > 100 ? `processor ${last.deck.table.onTime.busy} % busy` : `${last.deck.table.onTime.lateLines} ${last.deck.table.onTime.lateLines === 1 ? 'line' : 'lines'} late`, last?.deck.table ? (last.deck.table.onTime.holds ? 'holds' : 'late') : '—'],
        ['The primes in order (a check)', last?.deck.table ? `${last.deck.table.primes.linesRight} of 37 right` : 'not replayed', last?.deck.table ? (last.deck.table.primes.holds ? 'holds' : 'wrong') : '—'],
        ['Damaged frames in the report', last?.deck.table ? String(last.deck.table.damaged.measured) : 'not replayed', last?.deck.table ? (last.deck.table.damaged.holds ? 'holds' : 'got in') : '—'],
      ];
      for (const [measure, reading, holds] of rows) {
        const tr = element('tr');
        const th = element('th', measure);
        th.scope = 'row';
        const cell = element('td', holds);
        cell.dataset.holds = String(holds === 'holds');
        tr.append(th, element('td', reading), cell);
        table.append(tr);
      }
      body.append(table);
    };
    update();
    return { update, keyWords: () => 'measures' };
  }, { page: { kind: 'table', name: 'Scenarios' } });
}

/** Kite's clock: what the design on the stage costs him from what is built, against the minutes left until dawn. */
function renderClock(ctx, body) {
  const clock = reviewClock(designOf(ctx.state()), niOf(ctx.state()));
  const list = element('ul', '', 'ni-clock-lines');
  const written = clock.written.map(id => FILTERS[id].job), changed = clock.changed.map(id => (id === 'report' ? 'Report' : FILTERS[id].job));
  list.append(
    element('li', `My minutes left: ${Math.max(0, clock.minutesLeft)} of 70.`),
    element('li', `This design: ${clock.designMinutes}, ${clock.leftAfter < 0 ? `${-clock.leftAfter} past dawn` : `then ${clock.leftAfter} left`}.`),
    // The number the modifiability scenario is judged by, said as what it is.
    ...(clock.nextEstimate === undefined ? [] : [element('li', `One more instrument on this design: about ${clock.nextEstimate} more (your modifiability scenario).`)]),
  );
  const details = document.createElement('details');
  details.append(element('summary', 'What I’d do'),
    element('p', `${written.length ? `Write ${written.join(', ')}. ` : ''}${changed.length ? `Change ${changed.join(', ')}, and check the whole count again. ` : ''}Rewire ${clock.wiring} ${clock.wiring === 1 ? 'pipe' : 'pipes'}.`));
  body.replaceChildren(element('h4', 'Kite’s clock', 'ni-load-title'), list, details);
}

/**
 * The processors' load and Kite's minutes, in detail, as one page of the deck: the rail's signals (Processor 1 and 2,
 * Dawn) carry their numbers in view at all times; this page says what is behind them.
 */
function mountLoad(ctx) {
  ctx.gauges.mount('ni-load', box => {
    gaugeHeading(box, 'Load and minutes');
    const bars = element('div', '', 'ni-bars'), clock = element('div', '', 'ni-clock');
    const parts = element('div', '', 'ni-load');
    parts.append(bars, clock);
    box.append(parts);
    const update = () => { renderBars(ctx, bars); renderClock(ctx, clock); };
    update();
    // No words on its key: the minutes left stand on the rail (Dawn), and the deck's keys keep to one row at 1280 px.
    return { update, keyWords: () => '' };
  }, { page: { kind: 'load', name: 'Load and minutes' } });
}

/**
 * The crew's facts the student has heard, each with who said it: all of them after a skipped Requirements, none in
 * Requirements before the first question (`phase`, the board's phase now; play-through 4, item 2: an untouched
 * Requirements counted as skipped, so its first screen held every fact).
 */
export function factsHeard(state, { phase, started = null, since = 0 } = {}) {
  const ni = niOf(state);
  // A fact the last act brought in is pinned as the line that says it starts (`started`: the crew's lines begun since
  // the gauge was mounted, `since` the acts made before it; play-through 5, item 17: pinned on the press).
  const last = ni.requirements.length > since ? ni.requirements.at(-1) : null;
  const brought = fact => last && ((last.kind === 'ask' && last.id === fact.by) || (last.kind === 'talk' && last.who === 'mara' && fact.by === 'mara-open'));
  const pending = fact => started && brought(fact) && !started.has(fact.line ?? TALKS[whoOf(fact.by)]?.questions.find(q => q.ask === fact.by)?.answer[0]);
  const r = requirementsState(ni.requirements);
  const skipped = !ni.requirements.length && phase !== 'requirements';
  // Mara tells of the laser when goal three opens.
  const laser = ni.design.length > 0 && [3, 'laser-built', 'done'].includes(designOf(state).goal);
  const maraOpened = ni.requirements.some(event => event.kind === 'talk' && event.who === 'mara');
  const heard = by => skipped && by !== 'laser' ? true : by === 'malik' ? r.malikDone || skipped : by === 'laser' ? laser : by === 'mara-open' ? maraOpened : r.asked.has(by);
  return FACTS.filter(fact => heard(fact.by) && !pending(fact));
}
const whoOf = ask => Object.keys(TALKS).find(who => TALKS[who].questions.some(q => q.ask === ask));

/** The crew's facts, pinned where the student designs. */
function mountFacts(ctx) {
  ctx.gauges.mount('ni-facts', box => {
    gaugeHeading(box, 'The crew’s facts');
    const list = element('ul', '', 'ni-facts');
    box.append(list);
    // The crew's lines begun from now on (board-crew.mjs 'crew-line-start'): each fact waits for the line that says it.
    const started = new Set();
    const since = niOf(ctx.state()).requirements.length;
    const heard = () => factsHeard(ctx.state(), { phase: ctx.phase(), started, since });
    const update = () => list.replaceChildren(...heard().map(fact => {
      const item = element('li');
      item.append(element('strong', `${fact.who}: `), fact.text);
      return item;
    }));
    const onLine = event => { if (!event.detail?.id) return; started.add(event.detail.id); ctx.gauges.update(); };
    document.addEventListener('crew-line-start', onLine);
    update();
    return { update, keyWords: () => `${heard().length} pinned`, dispose: () => document.removeEventListener('crew-line-start', onLine) };
  }, { page: { kind: 'facts', name: 'Facts' } });
}

// ---------------------------------------------------------------- The entry's board

export const acts = {
  // Sophia's opening, ended by her hand-over (understand.mjs `handover`), then the search; one logic for both.
  'ni-opening': phaseAct('understand'),
  'ni-understand': phaseAct('understand'),
  'ni-requirements': phaseAct('requirements'),
  'ni-design': phaseAct('design'),
};

/**
 * The handbook's cards the student has met by now (new-instrument.mjs `handbook.cards`): pipes and filters once Kite has
 * named the filters, modifiability with the scenarios, the intermediary with Unpack, the shared repository with the
 * store. The handbook keeps each once; Kite sends the student there, so it is never empty when he does.
 */
export function cardsMet(state) {
  const ni = niOf(state);
  const u = understandState(ni.understand);
  const r = requirementsState(ni.requirements);
  // An edit event holds one edit, or several made as one (`edits`: a drop on the stage, a branch's Runs on).
  const filters = (ni.design ?? []).filter(event => event.kind === 'edit').flatMap(event => event.edits ?? [event.edit]).map(edit => edit.filter ?? edit.op);
  return [
    ...(u.boxes.size || ni.design?.length ? ['pipes-and-filters'] : []),
    ...(r.scenarios || ni.design?.length ? ['modifiability'] : []),
    ...(filters.some(filter => /^unpack/.test(filter) || filter === 'general') ? ['intermediary'] : []),
    ...(filters.includes('store') ? ['repository'] : []),
  ];
}

/**
 * The deck's pages the phase shows now: Understand the report and the stream; Requirements the scenarios, once Kite
 * has introduced them; Design the scenarios first (they judge the design), the report, the stream, and the load and
 * minutes behind the rail's signals. Each is mounted once per phase.
 */
function syncGauges(ctx) {
  const phase = ctx.phase();
  // The deck stays empty while Sophia's report is on the stage; at her hand-over the report moves into it.
  const understood = understandState(niOf(ctx.state()).understand);
  // The Stream page comes with the first pipe pressed in the search.
  const wanted = phase === 'understand' ? (understood.handedOver ? ['ni-report', ...(understood.looked.size || understood.movedOnce ? ['ni-stream'] : [])] : [])
    // Requirements: the Facts page from the first fact pinned (pedagogy review, finding 4), the scenarios after Malik.
    : phase === 'requirements' ? [...(requirementsState(niOf(ctx.state()).requirements).malikDone ? ['ni-table'] : []), ...(factsHeard(ctx.state(), { phase }).length ? ['ni-facts'] : [])]
      : ['ni-table', 'ni-report', 'ni-stream', 'ni-load', 'ni-facts'];
  ctx.niGauges ??= new Set();
  for (const id of [...ctx.niGauges]) if (!wanted.includes(id)) { ctx.gauges.remove(id); ctx.niGauges.delete(id); }
  const mount = { 'ni-report': mountReport, 'ni-stream': mountStream, 'ni-table': mountTable, 'ni-load': mountLoad, 'ni-facts': mountFacts };
  for (const id of wanted) if (!ctx.niGauges.has(id)) { mount[id](ctx); ctx.niGauges.add(id); }
}

/** A phase opening: the deck's instruments for it, and the stage redrawn for its design. */
export function onPhase(phaseId, ctx) {
  syncGauges(ctx);
  // Design opens on the scenarios: they judge the design.
  if (ctx.phase() === 'design') ctx.deck?.turn?.({ kind: 'choose', page: 'table' });
  ctx.niSelectOff?.();
  ctx.niSelectOff = ctx.studio.on?.('select', event => onSelect(ctx, event.target));
  ctx.studioRefresh?.();
}

export { GO_ON, hintFor, endingState, CONCEPTS, damagedBursts, kindsOf };
