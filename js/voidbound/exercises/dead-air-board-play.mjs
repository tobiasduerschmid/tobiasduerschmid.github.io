/**
 * Dead Air's phases 2 and 3 on the board (design section 25): the acts of their stops (entry.board.acts) and what
 * opens with each phase (entry.board.onPhase). The lines are the script's and the choices the phase logic's
 * (dead-air-board-phases.mjs); this module only shows them and passes back what the student did.
 *
 * Phase 2, Criteria: the captain and Mara at the crew's portrait, questions in any order, Mara's pins on the board;
 * the criterion built on the instruments (failures by pointing in the Deployment view or the list, the measure by
 * bracketing last night's gap on the air strip, the limit by marking a square there), tried on last night's ship with
 * one needle per drill, then read by the captain.
 * Phase 3, Design: the student changes the design (drag in Deployment where the Studio allows it, and always the board's
 * Move a part control), the timeout dial and the readiness switch as the steps open them, runs their criterion, and
 * the needles, Mara's pins and the air strip answer; hints in three strengths, the contrast run, the stretch, the
 * debrief with Kite's pictures, the decision record's one sentence, and the exercise is finished.
 *
 * The board state (products.board) gains `crit` (phase 2) and `design` (phase 3: the phase logic's `history`, the
 * hints taken, the debrief's place and the record's sentence).
 */
import { element, button } from '../board-dom.mjs';
import { CREW, mountBoardCrew, stillPortrait } from '../board-crew.mjs';
import { canDragPart } from '../board-studio-fallbacks.mjs';
import {
  ASSUMPTIONS, CAPTAIN_WISH_TICKS, CONDITIONS, FAILURES, HARD_LIMITS, POINTABLE, captainsReading, currentCriterion, debrief,
  hintFor, judgeOnShip, linesAfter, offersHint, phaseThree, pointedAt, recogniseDesign, revealsReadiness, runFirst, runRecord, contrastModel,
  script, selfCheck, talkClosing,
} from './dead-air-board-phases.mjs';
import { asFound, boardDesign, deploymentLayout, RAILS, RESERVE } from './dead-air-board-design.mjs';
import { CRITERION_DRILLS } from './dead-air-board-measure.mjs';
import { boardRuns } from './dead-air-board-runs.mjs';
import { PART_NAMES, selectionKey } from './dead-air-board-parts.mjs';
import { counted } from '../board-units.mjs';
import { criterionWords, pinsWords } from '../board-deck.mjs';
import { criterionGaps } from '../board-criteria.mjs';

const CREW_SPEAKERS = new Set(['Captain', 'Mara', 'Malik']);
const label = id => PART_NAMES[id]?.label ?? id;
const drillTitle = drill => `${CONDITIONS[drill.condition].label}: ${FAILURES[drill.failure].label.replace(/^The /, 'the ')}`;
const emptyCriterion = () => ({ conditions: ['calm'], failures: [], measure: null, limitTicks: null, assumptions: [] });
const emptyCrit = () => ({ talks: {}, criterion: emptyCriterion(), bracket: null, mark: null, verdict: null, captain: null });
const critOf = ctx => ctx.state().crit ?? emptyCrit();
const changeCrit = (ctx, mutate) => ctx.change(current => ({ ...current, crit: mutate(current.crit ?? emptyCrit()) }));
const designOf = ctx => ctx.state().design ?? null;
/** Kite's own lines of `lines`, as the voice takes them: the crew's have no recordings and stay text. */
const kiteTexts = lines => lines.filter(item => item.speaker === 'Kite').map(item => item.text);
const changeDesign = (ctx, mutate) => ctx.change(current => ({ ...current, design: mutate(current.design) }));

// ---------------------------------------------------------------- What stays on the board: the criterion and the crew

/** The parts of the board both phases share, made once per board and kept on `ctx`. */
function shared(ctx) {
  if (ctx.deadAir) return ctx.deadAir;
  const parts = { crew: null, timeline: false, replayModel: () => asFound() };
  ctx.deadAir = parts;
  // A conversation, where the student picks the replies, takes the bench's lower row while it lasts.
  parts.talk = {
    open() {
      if (parts.crew) return;
      ctx.crew.mount((container, { changed } = {}) => {
        parts.crew = mountBoardCrew(container, { services: ctx.services, content: ctx.content, onSpeaker: changed });
        return { dispose: () => { parts.crew?.dispose(); parts.crew = null; }, speaker: () => parts.crew?.speakerName() ?? '' };
      });
    },
    end() { ctx.crew.unmount(); },
  };
  parts.queue = createQueue(parts, ctx);
  // The criterion's card comes with Kite's words that introduce it ("let’s build a criterion"), not with its first task.
  ctx.kite?.onStop?.(stop => { if (stop.deck === 'criterion') useCard(ctx); });
  // A cell of the criterion replays its drill on the strip, on the design the cell was measured on.
  parts.replay = async (drill, limit) => {
    const facts = await boardRuns.runInPage(parts.replayModel(), CRITERION_DRILLS[drill.key]);
    await ctx.strip.play(facts, { title: drillTitle(drill), parts: 'computers', duty: parts.timeline, over: drill.ticks > limit });
  };
  return parts;
}

/**
 * Lines one at a time. In a conversation a crew line goes to the bench, and while more follow the student says
 * "Go on"; otherwise a crew line is a remark, quoted under Kite's words with the speaker's name and still portrait.
 * Kite's lines go to `kiteTarget`, the act area that asked for them, and a line that names an instrument shows its page
 * of the deck (ctx.deck). `then` runs once the last line is shown.
 * Once all are shown, Kite's voice says his lines of them (board-kite.mjs `speak`), after `after` settles; with
 * `silent` it says nothing, and with `always` a list without his lines still stops what he was saying.
 */
export function createQueue(parts, ctx) {
  return {
    play(lines, { kiteTarget = null, then = () => {}, replies = null, after = null, silent = false, always = false } = {}) {
      const list = [...lines];
      const spoken = kiteTexts(lines);
      const next = () => {
        const item = list.shift();
        if (!item) {
          if (!silent && (spoken.length || always)) ctx.kite?.say(spoken, { after });
          return then();
        }
        if (CREW_SPEAKERS.has(item.speaker) && parts.crew) {
          parts.crew.say(item);
          if (list.length && CREW_SPEAKERS.has(list[0].speaker)) parts.crew.offer([{ label: 'Go on', act: next }]);
          else { parts.crew.offer(replies ?? []); next(); }
          return;
        }
        if (kiteTarget) kiteTarget.append(CREW_SPEAKERS.has(item.speaker) ? remark(item) : element('p', item.text, 'board-play-line'));
        ctx.deck?.follow(item);
        next();
      };
      next();
    },
  };
}

/** A crew member's line said while the student works: quoted, with their name and a small still portrait. */
function remark(item) {
  const person = CREW[item.speaker];
  const figure = element('figure', '', 'board-remark');
  const face = element('img', '', 'board-remark-face');
  face.alt = '';
  face.src = stillPortrait(person.id);
  const words = element('blockquote', item.text, 'board-remark-text');
  figure.append(face, element('figcaption', person.name, 'board-remark-name'), words);
  return figure;
}

/** Each of Mara's pins as its chip names it, short enough for one line of the deck. */
const PIN_LABELS = { power: 'Rail computers: at most 5 W', 'reserve-only-loop': 'Reserve computer: the sensor and the fans only' };

/**
 * Mara's pins and her idea, beside the criterion: one chip per line, each with the limit, after a run what it measured
 * and "holds" or "over" in words; and a tag on each computer in the Deployment view.
 */
function mountLimits(ctx, pinned) {
  ctx.gauges.mount('mara-limits', box => {
    const list = element('ul', '', 'board-limits');
    list.setAttribute('aria-label', 'Mara’s limits');
    box.append(element('h3', 'Mara’s pins', 'board-panel-title'), list);
    const tags = element('div', '', 'board-pin-tags');
    tags.setAttribute('aria-hidden', 'true');
    ctx.stage?.append(tags);
    const update = () => {
      const limits = lastRun(ctx)?.limits ?? [];
      const chips = HARD_LIMITS.filter(limit => pinned().includes(limit.id)).map(limit => {
        const item = element('li', '', 'board-limit');
        item.dataset.pin = limit.id;
        const judged = limits.find(entry => entry.id === limit.id);
        item.append(element('span', PIN_LABELS[limit.id] ?? limit.label));
        if (judged) {
          item.dataset.holds = String(judged.holds);
          const measured = limit.kind === 'at-most' ? `${judged.measured} W, ` : '';
          item.append(' ', element('strong', measured + (judged.holds ? 'holds' : 'over'), 'board-limit-state'));
        }
        return item;
      });
      const idea = ctx.state().crit?.idea ? [ideaChip(ctx)] : [];
      list.replaceChildren(...chips, ...idea);
      placeTags();
    };
    function placeTags() {
      tags.replaceChildren();
      const doc = ctx.studio.frameDocument();
      const frame = ctx.stage?.querySelector('iframe');
      if (!doc || !frame || ctx.cover?.shown()) return;
      const origin = frame.getBoundingClientRect();
      const stage = ctx.stage.getBoundingClientRect();
      for (const limit of HARD_LIMITS.filter(item => pinned().includes(item.id))) {
        const hosts = limit.kind === 'at-most' ? RAILS : [limit.host];
        for (const host of hosts) {
          const label = doc.querySelector(`[data-diagram-select-node="host:${host}"]`);
          const box = label?.getBoundingClientRect();
          if (!box?.width) continue;
          const tag = element('span', limit.kind === 'at-most' ? 'Mara: 5 W' : 'Mara: sensor, fans', 'board-pin-tag');
          // Under the computer's box, where no part of the diagram is drawn.
          const drawn = label.closest('.studio-diagram-node')?.getBoundingClientRect() ?? box;
          tag.style.insetBlockStart = (origin.top - stage.top + drawn.bottom + 4) + 'px';
          tag.style.insetInlineStart = (origin.left - stage.left + drawn.left) + 'px';
          tags.append(tag);
        }
      }
    }
    const timer = setInterval(placeTags, 600);
    update();
    // The pins' key on a short window: "not measured", "hold" or how many are over, as the last run judged them.
    const keyWords = () => pinsWords((lastRun(ctx)?.limits ?? []).filter(limit => pinned().includes(limit.id)));
    return { update, keyWords, dispose: () => { clearInterval(timer); tags.remove(); } };
  }, { side: true, page: { kind: 'pins', name: 'Mara’s pins' } });
}

/** Mara's idea as a chip; once tried, with what it measured. */
function ideaChip(ctx) {
  const tried = designOf(ctx)?.ideaMeasured;
  const item = element('li', 'Mara’s idea: both controllers deciding', 'board-limit board-limit--idea');
  if (tried) item.append(' ', element('strong', `${counted(tried.ticks, 'tick')}, ${tried.watts} W`, 'board-limit-state'));
  return item;
}

const SCALE = 30;
/**
 * The table's column headings in two levels, so that none needs more than one line: what kind of failure (a group of
 * columns), then which. The columns follow this order, whatever order the student added the failures in.
 */
const FAIL_GROUPS = [
  { label: 'Power fails', kind: 'fails', failures: ['rail-a', 'rail-b'] },
  { label: 'Program stops', kind: 'stops', failures: ['program-stop', 'watchdog-stop'] },
];
const FAILS = { 'rail-a': 'Rail A', 'rail-b': 'Rail B', 'program-stop': 'Primary', 'watchdog-stop': 'Watchdog' };
/** What "just after a jump" means, from Malik's log, under its row header. */
const CONDITION_NOTES = { 'after-jump': 'the rail link stalls 4 ticks' };

/** The table's head: "When", then the groups of failures present, then their short names; one row before any. */
function criterionHead(failures) {
  const thead = element('thead');
  const corner = element('th', 'When', 'board-criterion-corner');
  corner.scope = 'col';
  if (!failures.length) {
    const row = element('tr');
    const none = element('th', 'What fails: nothing added yet');
    none.scope = 'col';
    row.append(corner, none);
    thead.append(row);
    return thead;
  }
  const groups = FAIL_GROUPS.map(group => ({ ...group, present: group.failures.filter(id => failures.includes(id)) })).filter(group => group.present.length);
  const top = element('tr');
  const names = element('tr');
  corner.rowSpan = 2;
  top.append(corner);
  for (const group of groups) {
    const cell = element('th', '', 'board-criterion-group');
    cell.append(element('span', group.label, 'board-criterion-group-name'));
    cell.scope = 'colgroup';
    cell.colSpan = group.present.length;
    top.append(cell);
    for (const id of group.present) {
      const name = element('th', FAILS[id]);
      name.scope = 'col';
      // On the deck's pages the group's row is read only: each heading then says what its failure does.
      name.dataset.kind = group.kind;
      names.append(name);
    }
  }
  thead.append(top, names);
  return thead;
}

/** The table's column groups: the conditions' column, then one group per kind of failure present. */
function criterionColumns(failures) {
  const first = element('colgroup', '', 'board-criterion-when');
  const groups = FAIL_GROUPS.map(group => group.failures.filter(id => failures.includes(id)).length).filter(Boolean).map(span => {
    const group = element('colgroup');
    group.span = span;
    return group;
  });
  return [first, ...(groups.length ? groups : [element('colgroup')])];
}

/** The failures in the table's column order. */
const inColumnOrder = failures => FAIL_GROUPS.flatMap(group => group.failures).filter(id => failures.includes(id));

/** The sentence above the table: the measure, the limit and the assumption, with what is not set yet. */
function criterionSentence(criterion, note) {
  const limit = Number.isFinite(criterion.limitTicks) ? counted(criterion.limitTicks, 'tick') : 'a limit not set yet';
  const measure = criterion.measure ? `The fans wait at most ${limit} for a command.` : 'What to measure is not set yet.';
  const assumes = (criterion.assumptions ?? []).map(id => ` ${ASSUMPTIONS[id].label}.`).join('');
  return `${measure}${assumes}${note ? ' ' + note : ''}`;
}

/**
 * The criterion as a table: a row per condition (the scenario's environment), a column per thing that fails (its
 * stimulus), and in each cell that drill's needle with its wait and "within" or "over" the limit in words (its
 * response measure). Each measured cell is a button that replays its drill on the strip.
 */
function mountCard(ctx, { criterion }) {
  const parts = shared(ctx);
  return ctx.gauges.mount('criterion', box => {
    const sentence = element('p', '', 'board-criterion-sentence');
    const table = element('table', '', 'board-criterion');
    box.append(element('h3', 'Your criterion', 'board-panel-title'), sentence, table);
    let result = null;
    const update = () => {
      const now = criterion();
      sentence.textContent = criterionSentence(now, result?.note);
      const caption = element('caption', 'Your criterion', 'sr-only');
      const failures = inColumnOrder(now.failures);
      const body = element('tbody');
      for (const condition of now.conditions) {
        const line = element('tr');
        const header = element('th', CONDITIONS[condition].label);
        header.scope = 'row';
        if (CONDITION_NOTES[condition]) header.append(' ', element('span', CONDITION_NOTES[condition], 'board-criterion-note'));
        line.append(header, ...(failures.length ? failures : [null]).map(failure => cellFor(condition, failure)));
        body.append(line);
      }
      table.replaceChildren(caption, ...criterionColumns(failures), criterionHead(failures), body);
    };
    function cellFor(condition, failure) {
      const cell = element('td', '', 'board-criterion-cell');
      const drill = failure && result?.judged.drills.find(item => item.condition === condition && item.failure === failure);
      if (!drill) {
        cell.append(element('span', failure ? 'not run yet' : '', 'board-criterion-empty'));
        return cell;
      }
      const limit = result.limit;
      const within = drill.ticks <= limit;
      cell.dataset.within = String(within);
      const press = button('', () => parts.replay(drill, limit), 'board-needle');
      press.setAttribute('aria-label', `${CONDITIONS[condition].label}, ${FAILURES[failure].said}: ${counted(drill.ticks, 'tick')}, ${within ? 'within' : 'over'} the limit of ${limit}. Replay it on the strip.`);
      const scale = element('span', '', 'board-needle-scale');
      scale.setAttribute('aria-hidden', 'true');
      const mark = element('span', '', 'board-needle-limit');
      mark.style.insetInlineStart = Math.min(limit / SCALE, 1) * 100 + '%';
      const hand = element('span', '', 'board-needle-hand');
      hand.style.insetInlineStart = Math.min(drill.ticks / SCALE, 1) * 100 + '%';
      scale.append(mark, hand);
      const value = element('span', '', 'board-needle-value');
      value.append(element('span', `${counted(drill.ticks, 'tick')},`), ' ', element('span', `${within ? 'within' : 'over'} ${limit}`));
      press.append(scale, value);
      cell.append(press);
      return cell;
    }
    update();
    return {
      update,
      needles(judged, limit) { result = { judged, limit }; update(); },
      wish(judged, limit) { result = { judged, limit, note: 'Measured against the captain’s four ticks.' }; update(); },
      // Its key on a short window: "not set", "not run", "all within" or how many drills are over the limit.
      keyWords() {
        const now = criterion();
        const set = !criterionGaps(now).length && Boolean(now.measure);
        return criterionWords({ set, run: Boolean(result), over: result ? overLimit(result.judged, result.limit) : 0 });
      },
    };
  }, { page: { kind: 'criterion', name: 'Criterion' } });
}

/** How many of a run's drills waited longer than `limit`. */
const overLimit = (judged, limit) => judged.drills.filter(drill => drill.ticks > limit).length;
/** A run's result on the deck: the page with the worst news (board-deck.mjs). */
const showResult = (ctx, judged, limit) => ctx.deck?.turn({ kind: 'result', over: overLimit(judged, limit), pinsOver: (judged.limits ?? []).filter(item => !item.holds).length });

function lastRun(ctx) {
  const design = designOf(ctx);
  if (!design) return null;
  return design.lastJudged ?? null;
}

// ---------------------------------------------------------------- Phase 2: talking to the crew

const TALKS = { captain: 'the captain', mara: 'Mara' };

function crewTalks(area, stop, beat, finish, ctx) {
  const parts = shared(ctx);
  const choices = element('div', '', 'board-play-choices');
  const note = element('p', '', 'board-act-note');
  note.setAttribute('role', 'status');
  area.append(choices, note);
  const talk = person => critOf(ctx).talks[person] ?? { asked: [], closed: false, opened: false };
  const setTalk = (person, mutate) => changeCrit(ctx, crit => ({ ...crit, talks: { ...crit.talks, [person]: mutate(talk(person)) } }));
  const pinned = () => critOf(ctx).pins ?? [];
  const pin = id => {
    if (!pinned().includes(id)) changeCrit(ctx, crit => ({ ...crit, pins: [...(crit.pins ?? []), id] }));
    mountLimits(ctx, pinned);
  };
  if (pinned().length || critOf(ctx).idea) mountLimits(ctx, pinned);
  const showIdea = () => { changeCrit(ctx, crit => ({ ...crit, idea: true })); mountLimits(ctx, pinned); };

  function render() {
    choices.replaceChildren(...Object.entries(TALKS).map(([person, name]) => {
      const done = talk(person).closed;
      const control = button((done ? 'Talked to ' : 'Talk to ') + name, () => open(person), 'board-play-talk');
      control.setAttribute('aria-pressed', String(done));
      return control;
    }));
    // Both talks done, and the last one's closing line read: the stop is done.
    if (Object.keys(TALKS).every(person => talk(person).closed) && !parts.crew) finish();
  }

  function questionsFor(person) {
    const own = script.phase2.talks[person];
    const asked = talk(person).asked;
    return [...own.questions.filter(question => !asked.includes(question.id)).map(question => ({
      label: question.ask.text,
      act: () => {
        setTalk(person, current => ({ ...current, asked: [...current.asked, question.id] }));
        if (question.id === 'mara-q-build') showIdea();
        parts.queue.play(question.answer, { then: () => offerQuestions(person) });
      },
    })), { label: 'That’s all for now', act: () => close(person) }];
  }
  const offerQuestions = person => parts.crew?.offer(questionsFor(person));

  function open(person) {
    const own = script.phase2.talks[person];
    note.textContent = '';
    parts.talk.open();
    if (talk(person).opened) return offerQuestionsAfter(person, own);
    setTalk(person, current => ({ ...current, opened: true }));
    if (person === 'mara') {
      // Her first pin, then the student's "And the second?", then her second pin.
      const [first, power, reserve] = own.opening;
      parts.queue.play([first, power], { then: () => {
        pin('power');
        parts.crew?.offer([{ label: 'And the second?', act: () => parts.queue.play([reserve], { then: () => { pin('reserve-only-loop'); offerQuestions(person); } }) }]);
      } });
      return;
    }
    parts.queue.play(own.opening, { then: () => offerQuestions(person) });
  }
  function offerQuestionsAfter(person, own) {
    parts.crew?.say(own.opening.at(-1));
    offerQuestions(person);
  }
  function close(person) {
    const lines = talkClosing(person, talk(person).asked);
    if (lines !== script.phase2.talks[person].closing) showIdea();
    parts.queue.play(lines, { then: () => {
      setTalk(person, current => ({ ...current, closed: true }));
      render();
      // The closing line stays until the student moves on; then nothing of the speaker stays on the bench.
      parts.crew?.offer([{ label: 'Go on', act: () => {
        parts.talk.end();
        render();
        choices.querySelector('button:not([aria-pressed="true"])')?.focus();
      } }]);
    } });
  }
  render();
}

/** Malik's log of last night, with his remark. */
function logOf() {
  const log = element('p', 'Last night’s log, just after the jump, ticks 10 to 14: the link between the rail computers stalled. Messages across it arrived 4 ticks late. Nothing failed.', 'board-log');
  return log;
}

// ---------------------------------------------------------------- Phase 2: the criterion on the instruments

function useCard(ctx) {
  const parts = shared(ctx);
  parts.card ??= mountCard(ctx, { criterion: () => critOf(ctx).criterion });
  return parts.card;
}
const setCriterion = (ctx, mutate) => changeCrit(ctx, crit => ({ ...crit, criterion: mutate(crit.criterion), verdict: null, captain: null }));

/** The list that stands in for pointing in the diagram: each thing the drill can break, as a toggle. */
function pointList(ctx, onLines) {
  const group = element('div', '', 'board-pick');
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', 'What can fail');
  const toggles = new Map(Object.entries(POINTABLE).map(([id, item]) => [id, button(item.label, () => point(id), 'board-pick-part')]));
  group.append(...toggles.values());
  const sync = () => {
    const now = critOf(ctx).criterion;
    for (const [id, toggle] of toggles) {
      const item = POINTABLE[id];
      toggle.setAttribute('aria-pressed', String(item.failure ? now.failures.includes(item.failure) : (now.assumptions ?? []).includes(item.assumption)));
    }
  };
  function point(id) {
    const { criterion, lines } = pointedAt(critOf(ctx).criterion, id);
    setCriterion(ctx, () => criterion);
    useCard(ctx).update();
    sync();
    onLines(lines);
  }
  const off = ctx.studio.on('select', event => {
    const id = selectionKey(event.target);
    if (id) point(id);
  });
  sync();
  return { group, sync, dispose: off };
}

function failuresAct(area, stop, beat, finish, ctx) {
  const parts = shared(ctx);
  useCard(ctx);
  const note = element('p', '', 'board-act-note');
  note.setAttribute('role', 'status');
  const said = element('div', '', 'board-play-lines');
  const list = pointList(ctx, lines => {
    said.replaceChildren();
    parts.queue.play(lines, { kiteTarget: said });
  });
  const done = button(stop.act.label, () => {
    if (!critOf(ctx).criterion.failures.length) {
      note.textContent = 'Nothing fails in the drill yet. Select something in the Deployment view, or in the list.';
      return;
    }
    finish();
  }, 'action');
  area.append(list.group, said, done, note);
  return list.dispose;
}

/** Last night's run on the strip: the jump as phase 1 ran it, at the deck's full width for measuring on it. */
async function lastNight(ctx) {
  ctx.strip.setLayout('measure');
  const facts = ctx.state().runs['rail-a'] ?? await ctx.studio.run('rail-a');
  // The air alone: the parts that lost power were phase 1's question. The strip takes presses while it replays:
  // the first one ends the replay (board-air.mjs).
  if (ctx.lastNightShown !== facts || ctx.strip.facts() !== facts) {
    ctx.lastNightShown = facts;
    ctx.strip.play(facts, { title: 'Last night: rail A fails' });
  }
  const crit = critOf(ctx);
  if (crit.bracket) ctx.strip.showBracket(crit.bracket.from, crit.bracket.to);
  if (crit.mark !== null && crit.mark !== undefined) ctx.strip.showMark(crit.mark);
  return facts;
}

function bracketAct(area, stop, beat, finish, ctx) {
  useCard(ctx);
  const note = element('p', '', 'board-act-note');
  note.setAttribute('role', 'status');
  area.append(element('p', 'By keyboard: the strip’s tick control, arrow keys to move, Enter to bracket.', 'board-act-hint'), note);
  let stopMeasuring = () => {};
  lastNight(ctx).then(facts => {
    stopMeasuring = ctx.strip.measure({
      mode: 'bracket', label: 'Last night’s strip: choose a tick', startTick: 0,
      onPick({ from, to }) {
        if (to - from < facts.longestSilenceTicks) {
          note.textContent = `That gap between commands is ${counted(to - from, 'tick')}. Last night had a longer one.`;
          return;
        }
        changeCrit(ctx, crit => ({ ...crit, bracket: { from, to }, criterion: { ...crit.criterion, measure: 'longest-silence' } }));
        useCard(ctx).update();
        finish();
      },
    });
  });
  return () => stopMeasuring();
}

function markAct(area, stop, beat, finish, ctx) {
  useCard(ctx);
  const note = element('p', '', 'board-act-note');
  note.setAttribute('role', 'status');
  area.append(note);
  let stopMeasuring = () => {};
  lastNight(ctx).then(() => {
    const from = critOf(ctx).bracket?.from ?? 9;
    stopMeasuring = startMark(ctx, from, note, () => finish());
  });
  return () => stopMeasuring();
}

/** The limit, marked on last night's strip: the ticks without a command from the last command up to the mark. */
function startMark(ctx, from, note, done) {
  return ctx.strip.measure({
    mode: 'mark', label: 'Last night’s strip: mark the limit', startTick: from + 1,
    onPick({ tick }) {
      if (tick <= from + 1) {
        note.textContent = 'Mark a square after the last command, inside the gap you bracketed.';
        return;
      }
      changeCrit(ctx, crit => ({ ...crit, mark: tick }));
      setCriterion(ctx, criterion => ({ ...criterion, limitTicks: tick - from - 1 }));
      useCard(ctx).update();
      note.textContent = `Limit: at most ${counted(tick - from - 1, 'tick')} without a command.`;
      done();
    },
  });
}

function tryAct(area, stop, beat, finish, ctx) {
  const parts = shared(ctx);
  const card = useCard(ctx);
  const said = element('div', '', 'board-play-lines');
  said.setAttribute('role', 'status');
  const controls = element('div', '', 'board-play-choices');
  const note = element('p', '', 'board-act-note');
  area.append(said, controls, note);
  let list = null;
  let stopMark = () => {};
  lastNight(ctx);

  function tryIt() {
    const check = selfCheck(critOf(ctx).criterion);
    parts.talk.end();
    changeCrit(ctx, crit => ({ ...crit, verdict: check.verdict }));
    said.replaceChildren(...check.lines.map(item => element('p', item.text, 'board-play-line')));
    ctx.kite?.say(kiteTexts(check.lines));
    if (check.judged) {
      card.needles(check.judged, critOf(ctx).criterion.limitTicks);
      // Last night's ship as Mara's pins do not judge it yet: the criterion's news only.
      showResult(ctx, { drills: check.judged.drills }, critOf(ctx).criterion.limitTicks);
    }
    for (const item of check.lines) ctx.deck?.follow(item);
    ctx.mood(!check.judged ? 'idle' : check.judged.drills.some(drill => !drill.within) ? 'concerned' : 'pleased');
    render();
    said.focus?.();
  }
  function showCaptain() {
    const reading = captainsReading(critOf(ctx).criterion);
    // What he misses has to be added and tried again before he reads it once more.
    changeCrit(ctx, crit => ({ ...crit, captain: reading.covers ? 'covers' : 'missing', verdict: reading.covers ? crit.verdict : null }));
    said.replaceChildren();
    // The captain reads it in a conversation on the bench, with the table in front of him.
    parts.talk.open();
    parts.queue.play(reading.lines, { kiteTarget: said, then: () => render() });
  }
  function render() {
    const crit = critOf(ctx);
    list?.dispose();
    list = null;
    stopMark();
    const items = [button(stop.act.label, tryIt, crit.verdict === 'catches' ? 'board-play-try' : 'action board-play-try')];
    if (crit.verdict === 'catches' && crit.captain !== 'covers') items.push(button('Show the captain', showCaptain, 'action'));
    if (crit.captain === 'covers') items.splice(0, items.length, button('On to the design', () => { parts.talk.end(); finish(); }, 'action'));
    else {
      // Changing the criterion: what fails, and the limit, on the same instruments.
      list = pointList(ctx, lines => { parts.talk.end(); parts.queue.play(lines, { kiteTarget: said }); });
      const remark = button('Mark the limit again', () => {
        parts.talk.end();
        stopMark = startMark(ctx, crit.bracket?.from ?? 9, note, () => render());
        ctx.strip.cursor.focus();
      });
      items.push(list.group, remark);
    }
    controls.replaceChildren(...items);
  }
  render();
  return () => { list?.dispose(); stopMark(); };
}

// ---------------------------------------------------------------- Phase 3: design

/** What a phase 3 Studio keeps as given: the loop's parts stay on the reserve computer. */
const PHASE3_GIVEN = [
  { path: 'instances.sensor.host', name: 'the air sensor' },
  { path: 'instances.cabin.host', name: 'the cabin air' },
  { path: 'instances.fans.host', name: 'the fan drive' },
];
const MOVABLE = ['primary', 'spare', 'monitor'];
const HOSTS = ['RailA', 'RailB', RESERVE];

/**
 * The design with `partId` on `host`, as one edit: a warm spare's computer is its tactic's replica host. The parts are
 * stacked again and the computers keep 48 px apart at their new widths (deploymentLayout).
 */
export function movePart(model, partId, host) {
  const copy = structuredClone(model);
  const instance = copy.instances.find(item => item.id === partId);
  if (instance) instance.host = host;
  for (const application of copy.tacticApplications ?? []) for (const replica of application.request.replicas ?? []) if (replica.id === partId) replica.host = host;
  return laidOut(copy);
}
/** The design with its computers laid out for where its parts run now. */
export function laidOut(model) {
  const { primary, spare, watchdog } = recogniseDesign(model).choices;
  const layout = model.diagramLayout ?? {};
  return { ...model, diagramLayout: { ...layout, deployment: { ...layout.deployment, ...deploymentLayout({ primary, spare, detector: watchdog }) } } };
}
/** The design with a heartbeat timeout of `ticks`. */
export function withTimeout(model, ticks) {
  const copy = structuredClone(model);
  const watchdog = copy.instances.find(item => item.type === 'HeartbeatWatchdog');
  const type = copy.types.find(item => item.id === watchdog?.type);
  if (type?.watch) type.watch.timeoutMs = ticks;
  return copy;
}
/** The design rebuilt with the spare kept warm or both deciding: the readiness switch as one edit. */
export function withReadiness(model, readiness) {
  const { choices } = recogniseDesign(model);
  return boardDesign({ primary: choices.primary ?? 'RailA', spare: choices.spare ?? 'RailB', detector: choices.watchdog ?? 'RailB',
    timeoutTicks: choices.timeoutTicks ?? 4, readiness });
}

function designAct(area, stop, beat, finish, ctx) {
  const parts = shared(ctx);
  // A board restored from a save, or the act drawn again, says nothing on opening; the first visit says its opening.
  const fresh = !designOf(ctx);
  if (!designOf(ctx)) changeDesign(ctx, () => ({ history: { criterion: critOf(ctx).criterion, events: [] }, hint: null, debrief: null, sentence: '', timeline: false, choices: null }));
  const pinned = () => critOf(ctx).pins ?? ['power', 'reserve-only-loop'];
  const history = () => designOf(ctx).history;
  parts.talk.end();
  parts.card = mountCard(ctx, { criterion: () => currentCriterion(history()) });
  const card = parts.card;
  mountLimits(ctx, pinned);
  // A cell replays its drill on the design of the last run; before any run, on the design as it stands.
  const lastModel = () => (designOf(ctx).choices ? boardDesign(designOf(ctx).choices) : model() ?? asFound());
  parts.replayModel = lastModel;
  parts.timeline = Boolean(designOf(ctx).timeline);
  if (!ctx.studioUnlocked) {
    // The editor opens: the student's design as they left it, or the ship as found.
    ctx.studioUnlocked = true;
    const choices = designOf(ctx).choices;
    ctx.studio.relock(PHASE3_GIVEN, { design: choices ? boardDesign(choices) : undefined });
  }

  const said = element('div', '', 'board-play-lines');
  said.setAttribute('role', 'status');
  // In Design, Kite's words come block by block in the act; the stop's own opening words would repeat over them.
  area.closest('.board-kite-stop')?.classList.add('is-acting');
  const acts = element('div', '', 'board-play-choices');
  const controls = element('div', '', 'board-design-controls');
  const hintBox = element('div', '', 'board-hint');
  const note = element('p', '', 'board-act-note');
  note.setAttribute('role', 'status');
  area.append(said, acts, controls, hintBox, note);
  let queued = [];
  // The act that ends the block on screen: while it is a plain way forward Kite just named, no hint is offered.
  let shownAct = null;
  // The replay of the last run: Kite's reply to it is said once it has played.
  let replayed = Promise.resolve();

  // ---------------------------------------------------------------- The lines after each event, a block at a time
  // The blocks not yet acknowledged are saved, so after a reload the student comes back to the first of them.
  function showBlocks(blocks, { silent = false } = {}) {
    queued = [...blocks];
    nextBlock({ silent });
  }
  function nextBlock({ silent = false } = {}) {
    const block = queued.shift();
    if (!block) return;
    shownAct = block.act;
    changeDesign(ctx, current => ({ ...current, blocks: [block, ...queued] }));
    // Kite introduces the readiness switch: from here on it is on the board (phaseThree's `readiness-revealed`).
    if (revealsReadiness(block) && !phaseThree(history()).flags.readinessRevealed) {
      changeDesign(ctx, current => ({ ...current, history: { ...current.history, events: [...current.history.events, { kind: 'readiness-revealed' }] } }));
    }
    said.replaceChildren();
    acts.replaceChildren();
    // Crew lines here are remarks under Kite's words; Malik's log goes with his. A new block stops what he was saying.
    parts.queue.play(block.lines, { kiteTarget: said, after: replayed, silent, always: true, then: () => {
      if (block.lines.some(item => item.id === 's2-malik-2')) said.append(logOf());
      renderAct(block.act);
      bringActIntoView();
    } });
  }
  /**
   * Kite's column scrolls on a short window once the dial and the switch are there: the key a block asks for (its own
   * act, or "Run my criterion" while the student edits) is scrolled into view with it. Focus does not move.
   */
  function bringActIntoView() {
    const key = acts.querySelector('button') ?? controls.querySelector('#board-run');
    const column = area.closest('.board-kite');
    // Only the column's own scroll moves (on a narrow window the page scrolls and is left alone).
    if (!key || !column || getComputedStyle(column).overflowY !== 'auto') return;
    const box = key.getBoundingClientRect();
    const view = column.getBoundingClientRect();
    if (box.bottom > view.bottom) column.scrollTop += box.bottom - view.bottom + 8;
  }
  function renderAct(act) {
    const go = (text, fn, kind = 'action') => button(text, fn, kind);
    const items = [];
    if (act.kind === 'next') items.push(go(act.label ?? 'Go on', () => nextBlock()));
    if (act.kind === 'contrast') items.push(go('Run it', () => runContrast()), go('No, go on', () => event({ kind: 'contrast-declined' }), ''));
    if (act.kind === 'add-condition' && phaseThree(history()).offers.addCondition) items.push(go('Add “just after a jump”', () => event({ kind: 'condition-added' })));
    if (act.kind === 'readiness') items.push(go('Flip the switch', () => setReadiness('active')), go('Keep the warm spare', () => standing(() => event({ kind: 'kept-warm-spare' })), ''));
    if (act.kind === 'finish') {
      if (act.labels.includes('Hear the captain’s wish') && !history().events.some(item => item.kind === 'stretch-opened')) {
        items.push(go('Hear the captain’s wish', () => event({ kind: 'stretch-opened' }), ''));
      }
      items.push(go('Finish', () => standing(() => startDebrief())));
    }
    if (act.kind === 'recommend') items.push(go('Recommend the warm spare', () => event({ kind: 'recommended', choice: 'passive' })),
      go('Recommend both deciding', () => event({ kind: 'recommended', choice: 'active' })));
    acts.replaceChildren(...items);
    renderControls();
    card.update();
  }

  /** "Keep the warm spare" and "Finish" stand for the design last run, if it passed; otherwise Kite asks for a run. */
  async function standing(then) {
    await editing;
    const blocks = runFirst(history(), model());
    if (!blocks) return then();
    hintBox.replaceChildren();
    showBlocks(blocks);
  }

  function event(item) {
    changeDesign(ctx, current => ({ ...current, history: { ...current.history, events: [...current.history.events, item] }, hint: null }));
    hintBox.replaceChildren();
    note.textContent = '';
    if (item.kind === 'condition-added') card.update();
    showBlocks(linesAfter(history()));
    if (item.kind === 'recommended') restoreFinal();
    if (item.kind === 'recommended' || item.kind === 'stretch-opened') renderControls();
  }

  // ---------------------------------------------------------------- Changing the design
  const model = () => ctx.studio.design();
  async function apply(next) {
    // Putting a design into the Studio can take focus into its frame; the student's control keeps it.
    const kept = controls.contains(document.activeElement) ? document.activeElement.id : null;
    await ctx.studio.ready();
    if (!ctx.studio.apply(next)) note.textContent = 'The Studio has an edit that is not applied yet. Apply or undo it, then try again.';
    else {
      note.textContent = '';
      // The Studio takes the design in on its next update: wait until it reads back as the design applied.
      const wanted = JSON.stringify(recogniseDesign(next).choices);
      for (let tries = 0; tries < 30 && JSON.stringify(recogniseDesign(model() ?? next).choices) !== wanted; tries++) await new Promise(resolve => setTimeout(resolve, 50));
      // A computer that grew can be cut off: fit the diagram again once the Studio has drawn it.
      await new Promise(resolve => setTimeout(resolve, 150));
      ctx.studio.fitIfCut();
    }
    renderControls();
    // Focus the Studio took, or lost with the controls drawn again, comes back; focus the student moved on stays.
    const now = document.activeElement;
    const taken = !now || now === document.body || now.tagName === 'IFRAME';
    if (kept && taken) controls.querySelector('#' + kept)?.focus();
  }
  const setReadiness = readiness => edit(now => withReadiness(now, readiness));
  // Edits go to the Studio one after another, each on the design the one before left.
  let editing = Promise.resolve();
  function edit(change) {
    editing = editing.then(async () => {
      await ctx.studio.ready();
      if (model()) await apply(change(model()));
    });
    return editing;
  }

  // What the student chose in Move a part stays chosen when the controls are drawn again.
  const moveChoice = { part: null, host: null };
  function renderControls() {
    // A control the student is using keeps their focus when the controls are drawn again.
    const focusedId = controls.contains(document.activeElement) ? document.activeElement.id : null;
    const state = phaseThree(history());
    const editable = state.editable;
    const now = model();
    const read = now ? recogniseDesign(now).choices : null;
    const items = [];
    if (editable.some(item => item.endsWith('-host'))) {
      // Move a part: every part has this control; the Studio drags only some of them.
      const form = element('form', '', 'board-move');
      const partLabel = element('label', 'Part');
      const part = element('select');
      part.id = 'board-move-part';
      partLabel.htmlFor = part.id;
      for (const id of MOVABLE) {
        if (id === 'spare' && read?.readiness === null) continue;
        const option = element('option', label(id) + (canDragPart(id) ? '' : ' (move it here)'));
        option.value = id;
        part.append(option);
      }
      const hostLabel = element('label', 'Runs on');
      const host = element('select');
      host.id = 'board-move-host';
      hostLabel.htmlFor = host.id;
      for (const id of HOSTS) { const option = element('option', label(id)); option.value = id; host.append(option); }
      const syncHost = () => { const current = read && { primary: read.primary, spare: read.spare, monitor: read.watchdog }[part.value]; if (current) host.value = current; };
      part.addEventListener('change', () => { moveChoice.part = part.value; moveChoice.host = null; syncHost(); });
      host.addEventListener('change', () => { moveChoice.host = host.value; });
      if (moveChoice.part) part.value = moveChoice.part;
      syncHost();
      if (moveChoice.host) host.value = moveChoice.host;
      const move = element('button', 'Move', 'action');
      move.type = 'submit';
      move.id = 'board-move-submit';
      form.append(element('span', 'Move a part', 'board-move-title'), partLabel, part, hostLabel, host, move);
      form.addEventListener('submit', submitted => {
        submitted.preventDefault();
        const [partId, hostId] = [part.value, host.value];
        moveChoice.host = null;
        edit(now => movePart(now, partId, hostId));
      });
      items.push(form);
    }
    if (editable.includes('timeout') && read) {
      const dial = element('div', '', 'board-dial');
      const dialLabel = element('label', 'Watchdog’s timeout');
      const input = element('input');
      input.type = 'range';
      input.min = '2';
      input.max = '8';
      input.step = '1';
      input.id = 'board-timeout';
      input.value = String(read.timeoutTicks ?? 4);
      dialLabel.htmlFor = input.id;
      const value = element('output', counted(input.value, 'tick'));
      value.htmlFor = input.id;
      input.setAttribute('aria-valuetext', counted(input.value, 'tick'));
      input.addEventListener('input', () => { value.textContent = counted(input.value, 'tick'); input.setAttribute('aria-valuetext', counted(input.value, 'tick')); });
      input.addEventListener('change', () => { const ticks = Number(input.value); edit(now => withTimeout(now, ticks)); });
      dial.append(dialLabel, input, value);
      items.push(dial);
    }
    if (editable.includes('readiness') && read) {
      const toggle = button('Both controllers deciding', () => setReadiness(read.readiness === 'active' ? 'passive' : 'active'), 'board-readiness');
      toggle.id = 'board-readiness';
      toggle.setAttribute('aria-pressed', String(read.readiness === 'active'));
      const wrap = element('div', '', 'board-readiness-wrap');
      wrap.append(element('span', 'Readiness: ' + (read.readiness === 'active' ? 'both deciding' : 'warm spare'), 'board-readiness-now'), toggle,
        element('span', 'Mara’s idea: both deciding', 'board-idea-chip'));
      items.push(wrap);
    }
    const stretch = state.flags.stretchOpened && !state.flags.recommended;
    const run = button(stretch ? 'Run against his four ticks' : 'Run my criterion', () => runCriterion(stretch ? 'stretch' : 'criterion'), 'action board-run-criterion');
    run.id = 'board-run';
    const hint = button(hintLabel(), () => giveHint(), 'board-hint-button');
    hint.id = 'board-hint-button';
    // Once done, Run comes back when the design on the board is not the one that was run.
    if (!state.done || stretch || (now && runFirst(history(), now))) items.push(run);
    // The Studio's own undo, which the board's frame does not show (board-studio-fallbacks.mjs).
    const undo = button('Undo', () => { ctx.studio.undo(); setTimeout(renderControls, 300); }, 'board-undo');
    undo.id = 'board-undo';
    if (!state.done) items.push(undo);
    if (!state.done && (!shownAct || offersHint(shownAct))) items.push(hint);
    controls.replaceChildren(...items);
    if (focusedId) controls.querySelector('#' + focusedId)?.focus();
  }

  /** After the stretch, the Studio and Mara's pins show the finished design again. */
  async function restoreFinal() {
    const choices = designOf(ctx).choices;
    if (!choices) return;
    const final = boardDesign(choices);
    const judged = judgeOnShip(currentCriterion(history()), final);
    changeDesign(ctx, current => ({ ...current, lastJudged: { limits: judged.limits } }));
    card.needles(judged, currentCriterion(history()).limitTicks);
    ctx.gauges.update();
    await apply(final);
  }

  // ---------------------------------------------------------------- Running
  async function runCriterion(purpose) {
    await editing;
    await ctx.studio.ready();
    // A part dragged in the Studio leaves the computers where they were: lay them out again before the run.
    if (model() && JSON.stringify(laidOut(model()).diagramLayout) !== JSON.stringify(model().diagramLayout)) await apply(laidOut(model()));
    const now = model();
    if (!now) return;
    const criterion = currentCriterion(history());
    const record = runRecord(criterion, now, purpose);
    // The stretch's runs do not change the finished design (dead-air-board-phases.mjs).
    if (purpose === 'criterion' && !record.outside.length && record.choices.primary) {
      const { primary, spare, watchdog, readiness, timeoutTicks } = record.choices;
      changeDesign(ctx, current => ({ ...current, choices: { primary, spare, detector: watchdog, readiness, timeoutTicks } }));
    }
    ctx.mood('working');
    const judged = judgeOnShip(criterion, now);
    ctx.mood(judged.refused ? 'idle' : judged.drills.some(drill => !drill.within) ? 'concerned' : 'pleased');
    const measuredModel = structuredClone(now);
    parts.replayModel = () => measuredModel;
    changeDesign(ctx, current => ({ ...current, lastJudged: judged.refused ? null : { limits: judged.limits },
      ...(record.choices.readiness === 'active' && !judged.refused ? { ideaMeasured: { ticks: judged.worst.ticks, watts: judged.powerW } } : {}) }));
    if (!judged.refused) {
      if (purpose === 'stretch') card.wish(judged, CAPTAIN_WISH_TICKS);
      else card.needles(judged, criterion.limitTicks);
      ctx.gauges.update();
      showResult(ctx, judged, purpose === 'stretch' ? CAPTAIN_WISH_TICKS : criterion.limitTicks);
      // Kite's line for both deciding over his four ticks names the timeline of who was on duty: the replay draws it.
      const kind = phaseThree({ ...history(), events: [...history().events, { kind: 'run', record }] }).last.kind;
      replayed = playWorst(now, judged, { duty: kind === 'stretch-active-over-wish' });
    }
    event({ kind: 'run', record });
  }
  async function playWorst(now, judged, { duty = false } = {}) {
    const failing = judged.drills.filter(drill => !drill.within);
    const drill = failing[0] ?? judged.drills.reduce((worst, item) => (item.ticks > worst.ticks ? item : worst), judged.drills[0]);
    const facts = await boardRuns.runInPage(now, CRITERION_DRILLS[drill.key]);
    const showDuty = duty || designOf(ctx).timeline || history().events.some(item => item.kind === 'run' && ['jump-untouched'].includes(phaseThreeKind(item)));
    if (showDuty) changeDesign(ctx, current => ({ ...current, timeline: true }));
    parts.timeline = showDuty;
    // The deck keeps the run's result in front; the strip's key says what this replay shows.
    await ctx.strip.play(facts, { title: drillTitle(drill), parts: 'computers', duty: showDuty, over: !drill.within, keepPage: true });
  }
  const phaseThreeKind = item => phaseThree({ ...history(), events: history().events.slice(0, history().events.indexOf(item) + 1) }).last?.kind;
  // The run the student skipped, on the design whose run offered it, even if the board has changed since.
  function runContrast() {
    const ran = designOf(ctx).choices ? boardDesign(designOf(ctx).choices) : model();
    if (!ran) return;
    event({ kind: 'run', record: runRecord(currentCriterion(history()), contrastModel(ran), 'contrast') });
  }

  // ---------------------------------------------------------------- Hints
  const STRENGTHS = ['nudge', 'where', 'show'];
  const HINT_LABELS = { nudge: 'Hint: a nudge', where: 'Hint: where to look', show: 'Hint: show me' };
  function hintLabel() {
    const taken = designOf(ctx)?.hint;
    const next = STRENGTHS[taken ? Math.min(STRENGTHS.indexOf(taken) + 1, 2) : 0];
    return HINT_LABELS[next];
  }
  function giveHint() {
    const taken = designOf(ctx).hint;
    const strength = STRENGTHS[taken ? Math.min(STRENGTHS.indexOf(taken) + 1, 2) : 0];
    const chosen = hintFor(history(), strength, model() ?? undefined);
    changeDesign(ctx, current => ({ ...current, hint: strength }));
    hintBox.replaceChildren(element('p', chosen.text, 'board-play-line'));
    ctx.kite?.say(chosen.text);
    ctx.deck?.follow(chosen);
    renderControls();
  }

  // ---------------------------------------------------------------- Ending: debrief, record, finished
  let registeredPicture = () => null;
  async function startDebrief({ silent = false } = {}) {
    // Kite's pictures are the guide's (guide-view.mjs, loaded with the page's sound), so they load only here.
    ({ registeredPicture } = await import('../guide-view.mjs'));
    const ending = debrief(history());
    changeDesign(ctx, current => ({ ...current, debrief: 0 }));
    controls.replaceChildren();
    hintBox.replaceChildren();
    showSegment(ending, 0, { silent });
  }
  const PICTURES = { 'single-point-of-failure': 'shared-cause', independence: 'redundancy', 'independence-watchdog': 'heartbeat',
    'passive-active': 'redundancy', 'passive-argued': 'redundancy', 'sensitivity-short': 'heartbeat', 'sensitivity-short-argued': 'heartbeat',
    'sensitivity-long': 'heartbeat', 'sensitivity-long-argued': 'heartbeat', 'trade-off': 'trade-off', 'trade-off-argued': 'trade-off',
    scenario: 'scenario', views: 'views', measured: 'as-built' };
  let picture = null;
  function showSegment(ending, index, { silent = false } = {}) {
    picture?.dispose?.();
    picture = null;
    const segment = ending.segments[index];
    if (!segment) return showRecord(ending);
    said.replaceChildren(...segment.lines.map(item => element('p', item.text, 'board-play-line')));
    if (!silent) ctx.kite?.say(kiteTexts(segment.lines));
    for (const item of segment.lines) ctx.deck?.follow(item);
    // Each concept's picture on the stage, at stage size; Kite's words stay in his column.
    const registered = registeredPicture(PICTURES[segment.concepts[0]]);
    if (registered) {
      ctx.cover.show({ title: 'What you did, in architecture’s words', render: body => {
        const figure = element('figure', '', 'kite-guide-picture board-stage-picture');
        const stage = element('div', '', 'kite-guide-picture-stage');
        figure.append(stage);
        if (registered.details.description) figure.setAttribute('aria-label', registered.details.description);
        body.append(figure);
        picture = registered.factory(stage, { reduced: document.documentElement.classList.contains('still') || matchMedia('(prefers-reduced-motion: reduce)').matches });
        return () => { picture?.dispose?.(); picture = null; };
      } });
    } else ctx.cover.hide({ focus: false });
    acts.replaceChildren(button(index + 1 < ending.segments.length ? 'Next' : 'On to the record', () => showSegment(ending, index + 1), 'action'),
      button('I know this', () => showSegment(ending, index + 1), ''));
  }
  function showRecord(ending) {
    said.replaceChildren();
    acts.replaceChildren();
    parts.queue.play(ending.ending, { kiteTarget: said, then: () => ctx.cover.show({ title: 'Decision record', back: 'Back to the diagram', render: body => {
      const record = element('div', '', 'board-record');
      const draft = element('ul', '', 'board-record-lines');
      draft.append(...ending.record.lines.map(item => element('li', item.text)));
      const form = element('form', '', 'board-record-form');
      const fieldLabel = element('label', ending.record.blank.label);
      const field = element('textarea');
      field.id = 'board-record-sentence';
      field.rows = 2;
      field.placeholder = ending.record.blank.prompt;
      field.value = designOf(ctx).sentence ?? '';
      fieldLabel.htmlFor = field.id;
      const problem = element('p', '', 'board-act-note');
      problem.setAttribute('role', 'status');
      const save = element('button', 'Save the record and finish', 'action');
      save.type = 'submit';
      form.append(fieldLabel, field, problem, save);
      form.addEventListener('submit', submitted => {
        submitted.preventDefault();
        if (field.value.trim().split(/\s+/).length < 3) { problem.textContent = 'Write the sentence first: what the design gives up, and why the crew can accept it.'; field.focus(); return; }
        changeDesign(ctx, current => ({ ...current, sentence: field.value.trim(), finished: true }));
        ctx.cover.hide({ focus: false });
        finish();
        ctx.finish();
      });
      record.append(draft, form);
      body.append(record);
      queueMicrotask(() => field.focus());
    } }) });
  }

  // ---------------------------------------------------------------- Opening, or coming back
  const saved = designOf(ctx);
  if (saved.debrief !== null && saved.debrief !== undefined) startDebrief({ silent: true });
  else showBlocks(saved.blocks?.length ? saved.blocks : linesAfter(history()), { silent: !fresh });
  const off = ctx.studio.on('select', () => renderControls());
  // The dial and the switch read the design from the Studio: after a reload they are drawn once it has loaded.
  let disposed = false;
  ctx.studio.ready().then(() => { if (!disposed) renderControls(); });
  return () => { disposed = true; off(); ctx.cover.hide({ focus: false }); area.closest('.board-kite-stop')?.classList.remove('is-acting'); };
}

// ---------------------------------------------------------------- The entry's board

export const acts = {
  'crew-talks': crewTalks,
  failures: failuresAct,
  bracket: bracketAct,
  mark: markAct,
  'try-criterion': tryAct,
  design: designAct,
};

/**
 * How much of the air strip each phase's deck has room for (board-air.mjs `setLayout`). Criteria opens with the slim
 * strip, so the diagram stays large while the student selects in it; its measuring task widens it (lastNight).
 */
const STRIP_LAYOUTS = { understand: 'full', criteria: 'compact', design: 'compact' };

/** A phase opening: the strip's layout; the crew's portrait, the card and the pins come back after a reload. */
export function onPhase(phaseId, ctx) {
  ctx.strip.setLayout(STRIP_LAYOUTS[phaseId] ?? 'full');
  if (phaseId === 'criteria' || phaseId === 'design') shared(ctx);
}
