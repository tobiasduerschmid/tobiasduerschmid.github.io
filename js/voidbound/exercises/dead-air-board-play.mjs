/**
 * Dead Air's phases 2 and 3 on the board (design section 25): the acts of their stops (entry.board.acts) and what
 * opens with each phase (entry.board.onPhase). The lines are the script's and the choices the phase logic's
 * (dead-air-board-phases.mjs); this module only shows them and passes back what the student did.
 *
 * Phase 2, Criteria: the captain and Mara at the crew's portrait, questions in any order, Mara's pins on the board;
 * the criterion built on the instruments (failures by pointing in the Deployment view or the list, the measure by
 * bracketing the jump's gap on the air strip, the limit by marking a square there), tried on the ship as it was with
 * one needle per drill, then read by the captain.
 * Phase 3, Design: the student changes the design (drag in Deployment where the Studio allows it, and always the board's
 * Move a part control), the timeout dial and the readiness switch as the steps open them, runs their criterion, and
 * the needles, Mara's pins and the air strip answer; hints in three strengths, the contrast run, the captain's wish, the
 * debrief with Kite's pictures, the decision record's one sentence, and the exercise is finished.
 *
 * The board state (products.board) gains `crit` (phase 2; `signed` is the criterion the captain signed off, while
 * `criterion` may be a change of it under way, `revising`) and `design` (phase 3: the phase logic's `history`, the
 * hints taken, the debrief's place, the record's sentence, and `standing`, the design as it stands on the board, run or not).
 *
 * A student may come back to a stop already done (`revisited`, board-navigation.mjs): its act then shows what they did
 * and offers only what undoes nothing. The signed-off criterion can be changed at Criteria's last stop.
 */
import { element, button } from '../board-dom.mjs';
import { mountStageTags } from '../board-stage-tags.mjs';
import { CREW, mountBoardCrew } from '../board-crew.mjs';
import { mountCrewFace } from '../board-crew-face.mjs';
import { crewVoiced } from '../crew-clips.mjs';
import {
  ASSUMPTIONS, CAPTAIN_WISH_TICKS, CONDITIONS, FAILURES, HARD_LIMITS, POINTABLE, captainsReading, currentCriterion, debrief, finishedChoices,
  hintFor, judgeOnShip, limitsFor, linesAfter, migratedHistory, offersHint, phaseThree, pointedAt, predictionChoices, recogniseDesign,
  revealsReadiness, runFirst, runRecord, contrastModel, script, scriptLines, selfCheck, talkClosing, ideaRun, inPages,
  crewHistory, criterionChangeCost, criterionOwner, criterionSigned, measuredSinceChange, recommendation, SCENARIO_STOPS,
} from './dead-air-board-phases.mjs';
import { showRecommendation } from './dead-air-board-recommendation.mjs';
import { asFound, boardDesign, deploymentLayout, RAILS, RESERVE } from './dead-air-board-design.mjs';
import { COAST_TICKS, CRITERION_DRILLS } from './dead-air-board-measure.mjs';
import { boardRuns } from './dead-air-board-runs.mjs';
import { DESIGN_GIVEN, PART_NAMES, selectionKey } from './dead-air-board-parts.mjs';
import { CONTROLS, SCENARIO_NAMES, NOTES, changeCost } from './dead-air-board-words.mjs';
import { counted } from '../board-units.mjs';
import { bringIntoView } from '../board-in-view.mjs';
import { criterionWords, pinsWords } from '../board-deck.mjs';
import { criterionGaps } from '../board-criteria.mjs';
import { phaseFinished } from '../board-navigation.mjs';

const CREW_SPEAKERS = new Set(['Captain', 'Mara', 'Malik']);
const label = id => PART_NAMES[id]?.label ?? id;
/** With both deciding nothing is spare: the second controller is named so in Move a part and on the strip (section 12). */
const SECOND_CONTROLLER = 'Second controller';
const bothDecide = model => Boolean(model) && recogniseDesign(model).choices?.readiness === 'active';
const spareNameOf = model => (bothDecide(model) ? SECOND_CONTROLLER : 'Spare');
/**
 * A cell's title on the strip: its condition and its failure, short enough to stand on the strip's heading line in
 * the deck's narrow panel (a run's replay is the cell with the longest wait, often one just after a jump). A program
 * stopping is named by its part, as the strip's event labels name it.
 */
// The strip's title for a scenario's replay: its condition and its fault, short enough for one line beside the strip's
// heading at 1360 by 860 ("After jump: Primary stops: played.").
const STRIP_CONDITIONS = Object.freeze({ calm: 'Calm ship', 'after-jump': 'After jump' });
const STRIP_FAILURES = Object.freeze({ 'rail-a': 'Rail A fails', 'rail-b': 'Rail B fails', 'program-stop': 'Primary stops', 'watchdog-stop': 'Watchdog stops' });
const drillTitle = drill => `${STRIP_CONDITIONS[drill.condition]}: ${STRIP_FAILURES[drill.failure]}`;
const emptyCriterion = () => ({ conditions: ['calm'], failures: [], measure: null, limitTicks: null, assumptions: [] });
const emptyCrit = () => ({ talks: {}, criterion: emptyCriterion(), bracket: null, mark: null, verdict: null, captain: null });
const critOf = ctx => ctx.state().crit ?? emptyCrit();
const changeCrit = (ctx, mutate) => ctx.change(current => ({ ...current, crit: mutate(current.crit ?? emptyCrit()) }));
const designOf = ctx => ctx.state().design ?? null;
/** Design's saved state while Design is on screen: phases 1 and 2, opened again, never show what came later. */
const designShown = ctx => (ctx.phase() === 'design' ? designOf(ctx) : null);
/** Kite's own lines of `lines`, as the voice takes them: the crew's have no recordings and stay text. */
const kiteTexts = lines => lines.filter(item => item.speaker === 'Kite').map(item => item.text);
const changeDesign = (ctx, mutate) => ctx.change(current => ({ ...current, design: mutate(current.design) }));

// ---------------------------------------------------------------- What stays on the board: the criterion and the crew

/** From here on Kite's words are the act's: his stop's own words, answered or repeated by them, step aside (board-kite.mjs brings them back with the next stop). */
const actsFor = area => area.closest('.board-kite-stop')?.classList.add('is-acting');
/** His stop's own words again: what they ask for is to be done once more. */
const stopSpeaks = area => area.closest('.board-kite-stop')?.classList.remove('is-acting');
/** Kite's column shows `news` and what it asks for, from an act drawn in it (`area`). */
const showInColumn = (area, what) => bringIntoView(area.closest('.board-kite'), what);

/** The parts of the board both phases share, made once per board and kept on `ctx`. */
function shared(ctx) {
  if (ctx.deadAir) return ctx.deadAir;
  // Who was on duty is on the strip from phase 1's first drill on; phase 2's jump shows the air alone.
  const parts = { crew: null, faces: [], turn: null, timeline: false, replayModel: () => asFound() };
  ctx.deadAir = parts;
  // A conversation, where the student picks the replies, takes the bench's lower row while it lasts.
  parts.talk = {
    open() {
      if (parts.crew) return;
      ctx.crew.mount(container => {
        parts.crew = mountBoardCrew(container, { services: ctx.services, content: ctx.content, voice: ctx.crewVoice });
        return () => { parts.crew?.dispose(); parts.crew = null; };
      });
    },
    end() { ctx.crew.unmount(); },
  };
  parts.queue = createQueue(parts, ctx);
  // The criterion's card comes with Kite's words that introduce it ("let’s build a criterion"), not with its first task.
  // Its row of conditions comes with the line that explains it (the stop `conditions`).
  ctx.kite?.onStop?.(stop => {
    if (stop.deck === 'criterion') useCard(ctx);
    if (stop.id !== CONDITIONS_STOP) return;
    parts.conditionsMet = true;
    useCard(ctx).update();
  });
  // A cell of the table replays its drill on the strip, on the design the cell was measured on, at the moment of its
  // longest wait.
  parts.replay = async (drill, limit) => {
    const facts = await boardRuns.runInPage(parts.replayModel(), CRITERION_DRILLS[drill.key], drill.moment);
    await ctx.strip.play(facts, { title: drillTitle(drill), parts: 'computers', duty: parts.timeline, over: drill.ticks > limit, spareName: spareNameOf(parts.replayModel()) });
  };
  return parts;
}

/**
 * Lines one at a time. In a conversation a crew line goes to the bench, and while more follow the student says
 * "Go on"; otherwise a crew line is a remark, quoted under Kite's words with the speaker's name and live face.
 * Kite's lines go to `kiteTarget`, the act area that asked for them, and a line that names an instrument shows its page
 * of the deck (ctx.deck). `then` runs once the last line is shown.
 * Once all are shown, they are said in the order they stand in, after `after` settles: Kite's by his voice (board-kite.mjs
 * `speak`), a remark by its speaker's own. With `silent` nobody says anything, and with `always` a list without lines of
 * Kite's still stops what he was saying.
 */
export function createQueue(parts, ctx) {
  return {
    play(lines, { kiteTarget = null, then = () => {}, replies = null, after = null, silent = false, always = false } = {}) {
      const list = [...lines];
      const spoken = kiteTexts(lines);
      parts.turn = null;
      if (!parts.crew) {
        ctx.crewVoice.stop();
        for (const face of parts.faces.splice(0)) face.dispose();
      }
      ctx.deck?.name?.(lines);
      const next = () => {
        const item = list.shift();
        if (!item) {
          if (!silent && !parts.crew && lines.some(line => CREW_SPEAKERS.has(line.speaker) && crewVoiced(line.text))) sayInTurn(parts, ctx, lines, after);
          else if (!silent && (spoken.length || always)) ctx.kite?.say(spoken, { after });
          return then();
        }
        if (CREW_SPEAKERS.has(item.speaker) && parts.crew) {
          parts.crew.say(item);
          if (list.length && CREW_SPEAKERS.has(list[0].speaker)) parts.crew.offer([{ label: 'Go on', act: next }]);
          else { parts.crew.offer(replies ?? []); next(); }
          return;
        }
        if (kiteTarget) kiteTarget.append(CREW_SPEAKERS.has(item.speaker) ? remark(item, parts, ctx, { live: !silent }) : element('p', item.text, 'board-play-line'));
        ctx.deck?.follow(item);
        next();
      };
      next();
    },
  };
}

/** Says the lines in the order they stand in, each speaker after the one before, until other lines take their place. */
async function sayInTurn(parts, ctx, lines, after) {
  const mine = parts.turn = {};
  // What Kite was saying stops now, as with any new block.
  ctx.kite?.say([]);
  await Promise.resolve(after).catch(() => {});
  for (let at = 0; at < lines.length;) {
    if (parts.turn !== mine) return;
    const line = lines[at];
    if (CREW_SPEAKERS.has(line.speaker)) {
      at += 1;
      // Cut short by the student ("Hear again", another press): the rest is not said over it.
      const { ready } = parts.faces.find(face => face.line === line.id) ?? {};
      if (!await ctx.crewVoice.say(line, { ready }) && crewVoiced(line.text)) return;
      continue;
    }
    const upTo = lines.findIndex((item, index) => index > at && CREW_SPEAKERS.has(item.speaker));
    const own = lines.slice(at, upTo < 0 ? lines.length : upTo);
    at += own.length;
    await ctx.kite?.say(kiteTexts(own));
    await ctx.kite?.silent();
  }
}

/**
 * A crew member's line said while the student works: quoted, with their name and their face, which acts this line
 * alone. The faces are live (`parts.faces`) until other lines take their place; those of a page that comes back are
 * still.
 */
function remark(item, parts, ctx, { live }) {
  const person = CREW[item.speaker];
  const figure = element('figure', '', 'board-remark');
  figure.append(liveFace(person, parts, ctx, { live, line: item.id }), element('figcaption', person.name, 'board-remark-name'), element('blockquote', item.text, 'board-remark-text'));
  return figure;
}
function liveFace(person, parts, ctx, { live = true, line = null } = {}) {
  const face = element('div', '', 'board-remark-face');
  face.setAttribute('aria-hidden', 'true');
  // Without an interview to draw from (`services`) the portrait stays still.
  parts.faces.push({ line, ...mountCrewFace(face, { person, services: live ? ctx.services : null, content: ctx.content, voice: ctx.crewVoice, acts: said => said.id === line }) });
  return face;
}

/** What a run of the criterion means to the crew (board-crew-acting.mjs REACTIONS), and to whom first. */
const RUN_EVENTS = [
  ['over-power', 'Mara', judged => judged.limits?.some(limit => limit.kind === 'at-most' && !limit.holds)],
  ['air-stopped', 'Captain', judged => judged.drills.some(drill => drill.ticks > COAST_TICKS)],
  ['nothing-failed', 'Malik', judged => judged.drills.some(drill => drill.wrongSuspicions > 0)],
  ['all-pass', 'Captain', judged => judged.drills.every(drill => drill.within)],
];
export const runEvent = judged => {
  const found = RUN_EVENTS.find(([, , applies]) => applies(judged));
  return found ? { event: found[0], speaker: found[1] } : null;
};

/** Each of Mara's pins as its chip names it, short enough for one line of the deck; a moved pin says where it was. */
const pinLabel = limit => (limit.id === 'power'
  ? `Rail computers: at most ${limit.limit} W${limit.movedFrom ? `, moved from ${limit.movedFrom} W` : ''}` : 'Reserve computer: the sensor and the fans only');
/** Mara's limits in force: in phase 3 they follow the recommendation (her pin moves to 6 W for both deciding). */
const limitsNow = ctx => (designShown(ctx)?.history ? limitsFor(designShown(ctx).history) : HARD_LIMITS);

/**
 * Mara's pins and her idea, beside the criterion: one chip per line, each with the limit, after a run what it measured
 * and "holds" or "over" in words; and a tag on each computer in the Deployment view.
 */
function mountLimits(ctx, pinned) {
  ctx.gauges.mount('mara-limits', box => {
    const list = element('ul', '', 'board-limits');
    list.setAttribute('aria-label', 'Mara’s technical constraints');
    box.append(element('h3', 'Mara’s pins', 'board-panel-title'), list);
    // Under each computer a pin limits (the two rails share one 5 W budget, so each says so).
    const tags = mountStageTags(ctx, { className: 'board-mara-tags', tags: () => limitsNow(ctx).filter(limit => pinned().includes(limit.id))
      .flatMap(limit => (limit.kind === 'at-most' ? RAILS : [limit.host])
        .map(host => ({ node: 'host:' + host, text: limit.kind === 'at-most' ? `Mara: ${limit.limit} W together` : 'Mara: sensor, fans', below: true }))) });
    const update = () => {
      const limits = lastRun(ctx)?.limits ?? [];
      const chips = limitsNow(ctx).filter(limit => pinned().includes(limit.id)).map(limit => {
        const item = element('li', '', 'board-limit');
        item.dataset.pin = limit.id;
        const judged = limits.find(entry => entry.id === limit.id);
        item.append(element('span', pinLabel(limit)));
        if (judged) {
          item.dataset.holds = String(judged.holds);
          const measured = limit.kind === 'at-most' ? `${judged.measured} W, ` : '';
          item.append(' ', element('strong', measured + (judged.holds ? 'holds' : 'over'), 'board-limit-state'));
        }
        return item;
      });
      // Design counts on her idea; a student who skipped the talks finds it there too.
      const idea = ctx.state().crit?.idea || ctx.phase() === 'design' ? [ideaChip(ctx)] : [];
      list.replaceChildren(...chips, ...idea);
      tags.update();
    };
    update();
    // The pins' key on a short window: "not measured", "hold" or how many are over, as the last run judged them.
    const keyWords = () => pinsWords((lastRun(ctx)?.limits ?? []).filter(limit => pinned().includes(limit.id)));
    return { update, keyWords, dispose: () => tags.dispose() };
  }, { side: true, page: { kind: 'pins', name: 'Mara’s pins' } });
}

/** Mara's idea as a chip; once tried, with what it measured. */
function ideaChip(ctx) {
  // The quickest run of both deciding that met the criterion; before one did, the last one tried.
  const passed = designShown(ctx)?.history ? ideaRun(designShown(ctx).history) : null;
  const tried = passed ? { ticks: passed.judged.worst.ticks, watts: passed.powerW } : designShown(ctx)?.ideaMeasured;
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
  const corner = element('th', 'Conditions', 'board-scenarios-corner');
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
    const cell = element('th', '', 'board-scenarios-group');
    cell.append(element('span', group.label, 'board-scenarios-group-name'));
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
  const first = element('colgroup', '', 'board-scenarios-when');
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
  const measure = criterion.measure ? `The fans shall never wait more than ${limit} for a command.` : 'What to measure is not set yet.';
  const assumes = (criterion.assumptions ?? []).map(id => ` ${ASSUMPTIONS[id].label}.`).join('');
  return `${measure}${assumes}${note ? ' ' + note : ''}`;
}

/**
 * The criterion as a table: a row per condition (the scenario's environment), a column per thing that fails (its
 * stimulus), and in each cell that drill's needle with its wait and "within" or "over" the limit in words (its
 * response measure). Each measured cell is a button that replays its drill on the strip.
 */
function mountCard(ctx, { criterion, owner = () => 'student' }) {
  const parts = shared(ctx);
  const name = () => SCENARIO_NAMES[owner()];
  return ctx.gauges.mount('criterion', box => {
    const title = element('h3', name(), 'board-panel-title');
    const sentence = element('p', '', 'board-scenarios-sentence');
    const table = element('table', '', 'board-scenarios');
    box.append(title, sentence, table);
    let result = null;
    const update = () => {
      const now = criterion();
      // Needles judged by another limit are no result of these scenarios: back to "not run yet".
      if (result && result.limit !== now.limitTicks) result = null;
      title.textContent = name();
      sentence.textContent = criterionSentence(now, result?.note);
      const caption = element('caption', name(), 'sr-only');
      const failures = inColumnOrder(now.failures);
      const body = element('tbody');
      for (const condition of now.conditions) {
        const line = element('tr');
        const header = element('th', CONDITIONS[condition].label);
        header.scope = 'row';
        if (condition === 'after-jump') header.append(' ', logDisclosure());
        else if (CONDITION_NOTES[condition]) header.append(' ', element('span', CONDITION_NOTES[condition], 'board-scenarios-note'));
        line.append(header, ...(failures.length ? failures : [null]).map(failure => cellFor(condition, failure)));
        body.append(line);
      }
      table.replaceChildren(caption, ...criterionColumns(failures), criterionHead(failures), body);
    };
    function cellFor(condition, failure) {
      const cell = element('td', '', 'board-scenarios-cell');
      const drill = failure && result?.judged.drills.find(item => item.condition === condition && item.failure === failure);
      if (!drill) {
        cell.append(element('span', failure ? 'not run yet' : '', 'board-scenarios-empty'));
        return cell;
      }
      const limit = result.limit;
      const within = drill.ticks <= limit;
      cell.dataset.within = String(within);
      const press = button('', () => parts.replay(drill, limit), 'board-needle');
      const wish = result.wish ? `, ${drill.ticks <= result.wish ? 'within' : 'over'} the captain’s ${result.wish}` : '';
      // The needle is the longest wait over the moments the fault was tried at, so it says "up to".
      press.setAttribute('aria-label', `${CONDITIONS[condition].label}, ${FAILURES[failure].said}: up to ${counted(drill.ticks, 'tick')}, ${within ? 'within' : 'over'} the limit of ${limit}${wish}. Replay it on the strip.`);
      const scale = element('span', '', 'board-needle-scale');
      scale.setAttribute('aria-hidden', 'true');
      const mark = element('span', '', 'board-needle-limit');
      mark.style.insetInlineStart = Math.min(limit / SCALE, 1) * 100 + '%';
      if (result.wish) {
        const wishMark = element('span', '', 'board-needle-wish');
        wishMark.style.insetInlineStart = Math.min(result.wish / SCALE, 1) * 100 + '%';
        scale.append(wishMark);
      }
      const hand = element('span', '', 'board-needle-hand');
      hand.style.insetInlineStart = Math.min(drill.ticks / SCALE, 1) * 100 + '%';
      scale.append(mark, hand);
      const value = element('span', '', 'board-needle-value');
      // The visible value stays as short as the cell allows; its name above says the wait is the longest, "up to".
      value.append(element('span', `${counted(drill.ticks, 'tick')},`), ' ', element('span', `${within ? 'within' : 'over'} ${limit}`));
      press.append(scale, value);
      cell.append(press);
      return cell;
    }
    update();
    return {
      update,
      /**
       * A run's needles against the limit; with `wish` (the captain's four ticks, in the third step) his ticks are a
       * white mark of their own on each needle, which the sentence names, and the needles keep "within 16".
       */
      needles(judged, limit, wish = null) {
        result = { judged, limit, ...(wish && { wish, note: `White marks: the captain’s new need, ${counted(wish, 'tick')}.` }) };
        update();
      },
      /**
       * A copy of the table to show elsewhere (the debrief's stage): its needles as text, nothing to press. With `names`
       * (the book's names of its parts said so far), its caption shows them.
       */
      copy(names = '') {
        const copy = table.cloneNode(true);
        const caption = copy.querySelector('caption');
        caption.textContent = name() + ', as last run' + (names ? '. ' + names : '');
        if (names) caption.classList.remove('sr-only');
        for (const needle of copy.querySelectorAll('.board-needle')) {
          const words = element('span', '', 'board-needle board-needle--copy');
          words.append(...needle.childNodes);
          needle.replaceWith(words);
        }
        return copy;
      },
      /** Back to "not run yet": the design changed in a way no run can measure. */
      clear() { result = null; update(); },
      // Its key on a short window: "not set", "not run", "all within" or how many drills are over the limit.
      keyWords() {
        const now = criterion();
        const set = !criterionGaps(now).length && Boolean(now.measure);
        return criterionWords({ set, run: Boolean(result), over: result ? overLimit(result.judged, result.limit) : 0 });
      },
    };
  }, { page: { kind: 'criterion', name: 'Scenarios' } });
}

/**
 * The Studio engine's sentence for a design it refuses to run (a part on a computer no cable reaches, a rule it has no
 * handler for), without the path into the design it starts with; null for any other error, a fault of this program.
 */
export function engineRefusal(error) {
  if (!['ArchitectureModelError', 'ArchitectureDslError'].includes(error?.name)) return null;
  return error.message.replace(/^[\w.[\]]+: /, '');
}

/** How many of a run's drills waited longer than `limit`. */
const overLimit = (judged, limit) => judged.drills.filter(drill => drill.ticks > limit).length;
/** A run's result on the deck: the page with the worst news (board-deck.mjs). */
const showResult = (ctx, judged, limit) => ctx.deck?.turn({ kind: 'result', over: overLimit(judged, limit), pinsOver: (judged.limits ?? []).filter(item => !item.holds).length });

function lastRun(ctx) {
  return designShown(ctx)?.lastJudged ?? null;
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

/** Malik's log of the jump, with his remark. */
const LOG = 'The log: right after the jump, ticks 10 to 14, the link between the rail computers stalled. Messages across it arrived 4 ticks late. Nothing failed.';
function logOf() {
  return element('p', LOG, 'board-log');
}
/**
 * Malik's log beside the condition it brought: the row's note opens it, for as long as the row is in the criterion,
 * since hints from then on refer to it. Its open state survives the table being drawn again.
 */
let logOpen = false;
function logDisclosure() {
  const box = element('details', '', 'board-scenarios-note board-log-disclosure');
  const summary = element('summary');
  summary.append(element('span', 'Malik’s log: ', 'sr-only'), CONDITION_NOTES['after-jump']);
  box.append(summary, logOf());
  box.open = logOpen;
  box.addEventListener('toggle', () => { logOpen = box.open; });
  return box;
}

// ---------------------------------------------------------------- Phase 2: sorting what the crew said

/**
 * Four cards of what the crew said, each sorted into Need, Technical constraint or Idea by its keys (sections 10 and
 * 14). A card under the wrong group gets Kite's line for the group it belongs to and stays to be placed again; when all
 * four are placed, Kite's summary and "Go on", then what a requirement is, one line a page, each with "Go on" (section
 * 16). The places are saved with the board (`crit.sorted`).
 */
function sortAct(area, stop, beat, finish, ctx, { revisited = false } = {}) {
  const sort = script.phase2.sort;
  const placed = () => critOf(ctx).sorted ?? {};
  const said = element('div', '', 'board-play-lines');
  said.setAttribute('role', 'status');
  const board = element('div', '', 'board-sort');
  area.append(board, said);
  function render(focusId = null) {
    const cards = sort.cards.map(card => {
      const item = element('div', '', 'board-sort-card');
      item.dataset.card = card.id;
      const words = element('p', card.text, 'board-sort-text');
      words.id = 'board-sort-' + card.id;
      item.append(words);
      if (placed()[card.id]) {
        item.dataset.placed = placed()[card.id];
        item.append(element('p', sort.groups[placed()[card.id]], 'board-sort-group'));
        return item;
      }
      const keys = element('div', '', 'board-sort-keys');
      keys.setAttribute('role', 'group');
      keys.setAttribute('aria-labelledby', words.id);
      for (const [group, name] of Object.entries(sort.groups)) {
        const key = button(name, () => place(card, group), 'board-sort-key');
        key.id = `board-sort-${card.id}-${group}`;
        keys.append(key);
      }
      // Kite's reply to a wrong group stands under the card's own keys, there from the start so that it is announced.
      const reply = element('div', '', 'board-play-lines board-sort-reply');
      reply.setAttribute('role', 'status');
      item.append(keys, reply);
      return item;
    });
    board.replaceChildren(...cards);
    if (focusId) board.querySelector('#' + focusId)?.focus();
    if (sort.cards.every(card => placed()[card.id])) {
      if (revisited) {
        said.replaceChildren(...[sort.done, ...sort.requirement].map(item => element('p', item.text, 'board-play-line')));
        return null;
      }
      return page([sort.done, ...sort.requirement], 0);
    }
    return null;
  }
  /** One of Kite's closing lines and "Go on", which shows the next, or after the last goes on to the scenarios. */
  function page(lines, index) {
    said.replaceChildren(element('p', lines[index].text, 'board-play-line'));
    const last = index === lines.length - 1;
    const onward = button('Go on', () => {
      if (last) return finish();
      const next = page(lines, index + 1);
      ctx.kite?.say([lines[index + 1].text]);
      next.focus();
    }, 'action');
    said.append(onward);
    return onward;
  }
  function place(card, group) {
    if (group !== card.group) {
      // The line for the group it belongs to; the card stays, its keys keep focus.
      const line = sort.feedback[card.group];
      for (const old of board.querySelectorAll('.board-sort-reply')) old.replaceChildren();
      const place = board.querySelector(`[data-card="${card.id}"]`);
      place.querySelector('.board-sort-reply').append(element('p', line.text, 'board-play-line'));
      ctx.kite?.say([line.text]);
      board.querySelector(`#board-sort-${card.id}-${group}`)?.focus({ preventScroll: true });
      showInColumn(area, { news: place });
      return;
    }
    changeCrit(ctx, crit => ({ ...crit, sorted: { ...(crit.sorted ?? {}), [card.id]: group } }));
    said.replaceChildren();
    const next = sort.cards.find(item => !placed()[item.id]);
    const onward = render(next ? `board-sort-${next.id}-need` : null);
    if (onward) { ctx.kite?.say([sort.done.text]); onward.focus({ preventScroll: true }); }
    showInColumn(area, { news: next ? board.querySelector(`[data-card="${next.id}"]`) : said });
  }
  render();
}

// ---------------------------------------------------------------- Phase 2: the criterion on the instruments

/** Phase 2's stop where Kite says what a condition is, and whether the student has met it, in this visit or before. */
const CONDITIONS_STOP = 'conditions';
const conditionsMet = ctx => Boolean(shared(ctx).conditionsMet) || ctx.state().done.some(key => key.endsWith('/' + CONDITIONS_STOP));

function useCard(ctx) {
  const parts = shared(ctx);
  parts.card ??= mountCard(ctx, { criterion: () => {
    const { criterion } = critOf(ctx);
    return conditionsMet(ctx) ? criterion : { ...criterion, conditions: [] };
  } });
  return parts.card;
}
const setCriterion = (ctx, mutate) => changeCrit(ctx, crit => ({ ...crit, criterion: mutate(crit.criterion), verdict: null, captain: null }));

/**
 * The list that stands in for pointing in the diagram: each thing the drill can break, as a toggle. With `readOnly` it
 * shows what was chosen and changes nothing, from the list or the diagram.
 */
function pointList(ctx, onLines, { readOnly = false } = {}) {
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
  const note = element('p', '', 'board-act-note');
  note.setAttribute('role', 'status');
  group.append(note);
  const chosen = id => {
    const item = POINTABLE[id];
    const now = critOf(ctx).criterion;
    return Boolean(item && (item.failure ? now.failures.includes(item.failure) : (now.assumptions ?? []).includes(item.assumption)));
  };
  // Each thing in the criterion carries a tag on the stage, so the diagram shows the whole criterion.
  const tags = mountStageTags(ctx, { className: 'board-pick-tags', tags: () => Object.keys(POINTABLE).filter(chosen)
    .map(id => ({ node: (/^(Reserve|Rail[AB])$/.test(id) ? 'host:' : 'instance:') + id, text: POINTABLE[id].failure ? 'Can fail' : 'Assumed', kind: 'picked' })) });
  function point(id) {
    const { criterion, lines } = pointedAt(critOf(ctx).criterion, id);
    note.textContent = '';
    setCriterion(ctx, () => criterion);
    useCard(ctx).update();
    sync();
    tags.update();
    onLines(lines);
  }
  for (const [id, toggle] of toggles) toggle.addEventListener('click', () => { if (chosen(id)) ctx.studio.point(/^(Reserve|Rail[AB])$/.test(id) ? { host: id } : { component: id }); });
  // A click in the diagram only adds: taking a part out is done in the list.
  for (const toggle of toggles.values()) toggle.disabled = readOnly;
  const off = ctx.studio.on('select', event => {
    const id = selectionKey(event.target);
    if (!id || readOnly) return;
    if (chosen(id)) note.textContent = `${POINTABLE[id].label} is in your scenarios. To take it out, press it in the list.`;
    else point(id);
  });
  sync();
  return { group, sync, dispose: () => { off(); tags.dispose(); } };
}

function failuresAct(area, stop, beat, finish, ctx, { revisited = false } = {}) {
  const parts = shared(ctx);
  useCard(ctx);
  if (revisited) {
    ctx.strip.setLayout('compact');
    const shown = pointList(ctx, () => {}, { readOnly: true });
    area.append(shown.group, element('p', NOTES.changeAtLastStop, 'board-act-note'));
    return shown.dispose;
  }
  const note = element('p', '', 'board-act-note');
  note.setAttribute('role', 'status');
  // Kite's reply to a part pressed in the list ("This drill can’t break …") is announced.
  const said = element('div', '', 'board-play-lines');
  said.setAttribute('role', 'status');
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

/** The jump's run on the strip: the jump as phase 1 ran it, at the deck's full width for measuring on it. */
async function lastNight(ctx, signal) {
  ctx.strip.setLayout('measure');
  const facts = ctx.state().runs['rail-a'] ?? await ctx.studio.run('rail-a', signal);
  if (signal?.aborted) return;
  // The air alone: the parts that lost power were phase 1's question. The strip takes presses while it replays:
  // the first one ends the replay (board-air.mjs).
  if (ctx.lastNightShown !== facts || ctx.strip.facts() !== facts) {
    ctx.lastNightShown = facts;
    ctx.strip.play(facts, { title: 'The jump: rail A fails' });
  }
  const crit = critOf(ctx);
  if (crit.bracket) ctx.strip.showBracket(crit.bracket.from, crit.bracket.to);
  if (crit.mark !== null && crit.mark !== undefined) ctx.strip.showMark(crit.mark, crit.criterion.limitTicks ? String(crit.criterion.limitTicks) : '');
  return facts;
}

/** The jump's strip with the student's bracket and limit on it, once they are set: to read again, not to set. */
function measuredAgain(area, ctx, signal) {
  useCard(ctx);
  area.append(element('p', NOTES.changeAtLastStop, 'board-act-note'));
  void lastNight(ctx, signal);
}

function bracketAct(area, stop, beat, finish, ctx, { revisited = false, signal } = {}) {
  if (revisited) return measuredAgain(area, ctx, signal);
  useCard(ctx);
  const note = element('p', '', 'board-act-note');
  note.setAttribute('role', 'status');
  area.append(element('p', 'By keyboard: the strip’s tick control, arrow keys to move, Enter to bracket.', 'board-act-hint'), note);
  let stopMeasuring = () => {};
  lastNight(ctx, signal).then(facts => {
    if (signal?.aborted) return;
    stopMeasuring = ctx.strip.measure({
      mode: 'bracket', label: 'The jump’s strip: choose a tick', startTick: 0,
      onPick({ from, to }) {
        if (to - from < facts.longestSilenceTicks) {
          note.textContent = `That gap between commands is ${counted(to - from, 'tick')}. The jump’s strip has a longer one.`;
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

function markAct(area, stop, beat, finish, ctx, { revisited = false, signal } = {}) {
  if (revisited) return measuredAgain(area, ctx, signal);
  useCard(ctx);
  const note = element('p', '', 'board-act-note');
  note.setAttribute('role', 'status');
  area.append(note);
  let stopMeasuring = () => {};
  lastNight(ctx, signal).then(() => {
    if (signal?.aborted) return;
    const from = critOf(ctx).bracket?.from ?? 9;
    stopMeasuring = startMark(ctx, from, note, () => finish());
  });
  return () => stopMeasuring();
}

/** The marking task's instruction, as its stop (`limit`) says it. */
const markTodo = ctx => ctx.content.board.beats.flatMap(beat => beat.stops).find(stop => stop.id === 'limit')?.todo ?? '';

/**
 * The limit, marked on the jump's strip: a wait counted as the strip draws it (design section 27), from the last
 * command's square to the marked one, the latest square the next command may reach the fans. The squares after the
 * last command are numbered while the student marks, and the limit a press would set shows before it is set.
 */
function startMark(ctx, from, note, done) {
  const limitAt = tick => tick - from;
  return ctx.strip.measure({
    mode: 'mark', label: 'The jump’s strip: mark the limit', startTick: from + 1, countFrom: from,
    preview: tick => (tick > from ? `Limit: ${counted(limitAt(tick), 'tick')}` : 'After the last command'),
    onPick({ tick }) {
      if (tick <= from) {
        note.textContent = 'Mark a square after the last command, inside the gap you bracketed.';
        return;
      }
      changeCrit(ctx, crit => ({ ...crit, mark: tick }));
      setCriterion(ctx, criterion => ({ ...criterion, limitTicks: limitAt(tick) }));
      useCard(ctx).update();
      note.textContent = `Limit: at most ${counted(limitAt(tick), 'tick')} without a command.`;
      done();
    },
  });
}

/** The needles of the criterion on the ship as it was, once it was tried. */
function showTried(ctx, card) {
  const crit = critOf(ctx);
  const tried = crit.verdict ? selfCheck(crit.criterion) : null;
  if (tried?.judged) card.needles(tried.judged, crit.criterion.limitTicks);
  else card.clear();
}

function tryAct(area, stop, beat, finish, ctx, { revisited = false, signal } = {}) {
  const parts = shared(ctx);
  const card = useCard(ctx);
  const said = element('div', '', 'board-play-lines');
  said.setAttribute('role', 'status');
  // Focus goes to Kite's reply after "Try it".
  said.tabIndex = -1;
  const controls = element('div', '', 'board-play-choices');
  const note = element('p', '', 'board-act-note');
  area.append(said, controls, note);
  let list = null;
  let stopMark = () => {};
  void lastNight(ctx, signal);
  // A criterion tried before a reload shows its needles again, as Kite's words about them stay.
  showTried(ctx, card);

  // Kite's reply, a page at a time when it passes 40 words; "Go on" stands where the next page comes.
  let pending = [];
  function showPage() {
    const page = pending.shift() ?? [];
    said.replaceChildren(...page.map(item => element('p', item.text, 'board-play-line')));
    ctx.kite?.say(kiteTexts(page));
    for (const item of page) ctx.deck?.follow(item);
    answered();
  }
  /** Kite has answered: his reply takes the place of the instruction it answers, and shows with the way on. */
  function answered() {
    render();
    actsFor(area);
    said.focus({ preventScroll: true });
    showInColumn(area, { news: said, asked: controls.querySelector('.action') });
  }
  /** The scenarios changed since he answered: his reply is over, and trying them is what comes next again. */
  function changed() {
    said.replaceChildren();
    stopSpeaks(area);
  }
  function tryIt() {
    const check = selfCheck(critOf(ctx).criterion);
    parts.talk.end();
    changeCrit(ctx, crit => ({ ...crit, verdict: check.verdict }));
    if (check.judged) {
      card.needles(check.judged, critOf(ctx).criterion.limitTicks);
      // The ship as it was, which Mara's pins do not judge yet: the criterion's news only.
      showResult(ctx, { drills: check.judged.drills }, critOf(ctx).criterion.limitTicks);
    }
    ctx.mood(!check.judged ? 'idle' : check.judged.drills.some(drill => !drill.within) ? 'concerned' : 'pleased');
    pending = inPages(check.lines);
    showPage();
  }
  function showCaptain() {
    const reading = captainsReading(critOf(ctx).criterion);
    // What he misses has to be added and tried again before he reads it once more.
    changeCrit(ctx, crit => ({ ...crit, captain: reading.covers ? 'covers' : 'missing', verdict: reading.covers ? crit.verdict : null }));
    said.replaceChildren();
    // The captain reads it in a conversation, with the table in view; Kite says what follows once it is over.
    const kiteAfter = reading.lines.filter(item => item.speaker === 'Kite');
    parts.talk.open();
    parts.queue.play(reading.lines.filter(item => item.speaker !== 'Kite'), { then: () => parts.crew?.offer([{ label: 'Go on', act: () => {
      parts.talk.end();
      parts.queue.play(kiteAfter, { kiteTarget: said, then: answered });
    } }]) });
  }
  // ---- Signing off, and changing a criterion already signed off
  const inHand = () => critOf(ctx).criterion;
  /** The criterion goes to Design as the captain signed it off, and the student with it. */
  function signOff() {
    parts.talk.end();
    changeCrit(ctx, crit => ({ ...crit, signed: crit.criterion, revising: false }));
    if (designOf(ctx)) changeDesign(ctx, design => withCriterion(design, inHand()));
    if (revisited) ctx.goTo('design');
    else finish();
  }
  /** Before a change is applied to a design that has runs: what it costs, and a yes. */
  function askBeforeSigning() {
    const history = designOf(ctx)?.history;
    const cost = history ? criterionChangeCost(history, inHand()) : null;
    if (!cost) return signOff();
    const words = element('p', changeCost(cost, criterionOwner(history)), 'board-change-cost');
    words.id = 'board-change-cost';
    const yes = button(CONTROLS.useScenarios, signOff, 'action');
    const no = button(CONTROLS.notYet, () => { render(); controls.querySelector('button')?.focus(); });
    for (const key of [yes, no]) key.setAttribute('aria-describedby', words.id);
    controls.replaceChildren(words, yes, no);
    yes.focus();
    return undefined;
  }
  function startChange() {
    changeCrit(ctx, crit => ({ ...crit, signed: crit.signed ?? crit.criterion, revising: true, verdict: null, captain: null }));
    showTried(ctx, card);
    said.replaceChildren();
    render();
    controls.querySelector('.board-pick button')?.focus();
  }
  function dropChange() {
    parts.talk.end();
    pending = [];
    changeCrit(ctx, crit => ({ ...crit, criterion: crit.signed, mark: (crit.bracket?.from ?? 9) + crit.signed.limitTicks, revising: false, verdict: 'catches', captain: 'covers' }));
    said.replaceChildren();
    note.textContent = '';
    void lastNight(ctx, signal);
    showTried(ctx, card);
    render();
    controls.querySelector('button')?.focus();
  }

  function render() {
    const crit = critOf(ctx);
    list?.dispose();
    list = null;
    stopMark();
    if (revisited && !crit.revising) {
      // Once the decision record is saved, the criterion it names stands.
      controls.replaceChildren(...(designOf(ctx)?.finished ? [] : [button(CONTROLS.changeScenarios, startChange)]));
      return;
    }
    if (pending.length) {
      controls.replaceChildren(button('Go on', showPage, 'action'));
      return;
    }
    const items = [button(stop.act.label, tryIt, crit.verdict === 'catches' ? 'board-play-try' : 'action board-play-try')];
    if (crit.verdict === 'catches' && crit.captain !== 'covers') items.push(button('Show the captain', showCaptain, 'action'));
    if (crit.captain === 'covers') items.splice(0, items.length, button('On to the design', askBeforeSigning, 'action'));
    else {
      // Changing the criterion: what fails, and the limit, on the same instruments.
      list = pointList(ctx, lines => { parts.talk.end(); changed(); parts.queue.play(lines, { kiteTarget: said }); });
      // The jump's run comes back on the strip, with the marking task's own instruction.
      const remark = button('Mark the limit again', async () => {
        parts.talk.end();
        note.textContent = markTodo(ctx);
        await lastNight(ctx, signal);
        if (signal?.aborted) return;
        stopMark = startMark(ctx, crit.bracket?.from ?? 9, note, () => { changed(); render(); });
        ctx.strip.cursor.focus();
        showInColumn(area, { news: note });
      });
      items.push(list.group, remark);
    }
    if (crit.revising) items.push(button(CONTROLS.keepScenarios, dropChange));
    controls.replaceChildren(...items);
  }
  render();
  return () => { list?.dispose(); stopMark(); };
}

// ---------------------------------------------------------------- Phase 3: design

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

/** The ids of every line in the script and the acts a block may end with: a saved block with any other is stale. */
const KNOWN_LINES = new Set(scriptLines().map(item => item.id));
const KNOWN_ACTS = new Set(['next', 'contrast', 'add-condition', 'run', 'edit', 'recommend', 'finish']);
const staleBlocks = blocks => (blocks ?? []).some(item => !KNOWN_ACTS.has(item.act?.kind) || item.lines.some(line => !KNOWN_LINES.has(line.id)));
/**
 * Phase 3's saved state in the new flow (dead-air-board-phases.mjs migratedHistory): blocks saved with lines or acts
 * that are gone are dropped, so the board says the reply to the history again; a debrief opened without a
 * recommendation goes back to the step, unless the game was finished.
 */
export function migratedDesign(design) {
  const history = migratedHistory(design.history);
  const stale = history !== design.history || staleBlocks(design.blocks);
  if (!stale) return design;
  const recommended = history.events.some(item => item.kind === 'recommended');
  return { ...design, history, blocks: null, ...(!recommended && !design.finished && { debrief: null }) };
}

/**
 * Phase 3's saved state once the student signed off `criterion`: the design, the step and the record's sentence stay.
 * When the change costs what the runs measured (criterionChangeCost), Kite's words about them go too; only the story
 * still to come stays (Malik's news, the run the student was offered), as nothing else brings it back.
 */
export function withCriterion(design, criterion) {
  const history = criterionSigned(design.history, criterion);
  if (!criterionChangeCost(design.history, criterion)) return { ...design, history };
  const waiting = design.blocks ?? [];
  const storyGoesOn = waiting.some(({ act }) => ['contrast', 'add-condition'].includes(act.kind));
  return { ...design, history, blocks: storyGoesOn ? waiting : null, hint: null, debrief: null, lastJudged: null, ideaMeasured: null };
}
/** The criterion Design starts with: the student's once it is signed off, else the crew's. */
function openingHistory(ctx) {
  const crit = critOf(ctx);
  const signed = crit.signed ?? (phaseFinished(ctx.content.board, ctx.state(), 'criteria') ? crit.criterion : null);
  return signed ? { criterion: signed, events: [] } : crewHistory();
}
/** Mara's pins in Design: both, unless the student finished Criteria without one (an old game). */
const pinsInDesign = ctx => (phaseFinished(ctx.content.board, ctx.state(), 'criteria') ? critOf(ctx).pins : null) ?? HARD_LIMITS.map(limit => limit.id);

function designAct(area, stop, beat, finish, ctx) {
  const parts = shared(ctx);
  // A board restored from a save, or the act drawn again, says nothing on opening; the first visit says its opening.
  const fresh = !designOf(ctx);
  if (!designOf(ctx)) changeDesign(ctx, () => ({ history: openingHistory(ctx), hint: null, debrief: null, sentence: '', choices: null }));
  // A game saved before the captain's wish was on the main path opens at the nearest point of the new step.
  else changeDesign(ctx, migratedDesign);
  const pinned = () => pinsInDesign(ctx);
  const history = () => designOf(ctx).history;
  parts.talk.end();
  parts.card = mountCard(ctx, { criterion: () => currentCriterion(history()), owner: () => criterionOwner(history()) });
  const card = parts.card;
  mountLimits(ctx, pinned);
  // A cell replays its drill on the design of the last run; before any run, on the design as it stands.
  const lastModel = () => (designOf(ctx).choices ? boardDesign(designOf(ctx).choices) : model() ?? asFound());
  parts.replayModel = lastModel;
  // Phase 3's replays show who was on duty: the student has read those rows since phase 1's drill.
  parts.timeline = true;
  if (!ctx.studioUnlocked) {
    // The editor opens: the student's design as they left it, or the ship as found.
    ctx.studioUnlocked = true;
    const choices = designOf(ctx).standing ?? designOf(ctx).choices;
    ctx.studio.relock(DESIGN_GIVEN, { design: choices ? boardDesign(choices) : undefined });
  }

  const said = element('div', '', 'board-play-lines');
  said.setAttribute('role', 'status');
  // In Design, Kite's words come block by block in the act; the stop's own opening words would repeat over them.
  actsFor(area);
  const acts = element('div', '', 'board-play-choices');
  const controls = element('div', '', 'board-design-controls');
  const hintBox = element('div', '', 'board-hint');
  const note = element('p', '', 'board-act-note');
  note.setAttribute('role', 'status');
  area.append(said, acts, controls, hintBox, note);
  let queued = [];
  let disposed = false;
  // The act that ends the block on screen: while it is a plain way forward Kite just named, no hint is offered.
  let shownAct = null;
  // The design control the last line or hint asked for ('move', 'timeout' or 'readiness', the line's `control`):
  // marked under Kite's words until the student uses it.
  let asked = null;
  const used = control => {
    if (asked === control) asked = null;
  };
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
    asked = block.lines.findLast(item => item.control)?.control ?? null;
    changeDesign(ctx, current => ({ ...current, blocks: [block, ...queued] }));
    // Kite introduces the captain's gauge and the readiness switch: from here on they are on the board (phaseThree's
    // `readiness-revealed`), and the last run's needles carry his four ticks.
    if (revealsReadiness(block) && !phaseThree(history()).flags.readinessRevealed) {
      changeDesign(ctx, current => ({ ...current, history: { ...current.history, events: [...current.history.events, { kind: 'readiness-revealed' }] } }));
      const ran = measuredSinceChange(history()) && history().events.findLast(item => item.kind === 'run' && item.record?.judged?.drills);
      if (ran) card.needles(ran.record.judged, ran.record.limitTicks, CAPTAIN_WISH_TICKS);
    }
    said.replaceChildren();
    acts.replaceChildren();
    controls.hidden = false;
    // Crew lines here are remarks under Kite's words; Malik's log goes with his. A new block stops what he was saying.
    parts.queue.play(block.lines, { kiteTarget: said, after: replayed, silent, always: true, then: () => {
      // Malik's log with his remark; a student who ran before asking for it gets it with Kite's line that asks for
      // the condition, as the run cannot include the stall yet.
      if (block.lines.some(item => ['s2-malik-2', 'f2-condition-first'].includes(item.id))) said.append(logOf());
      renderAct(block.act);
      showNews();
    } });
  }
  /** Kite's newest words with what they ask for: the block's own keys, else the control they name, else the run key. */
  function showNews(news = said) {
    const foot = controls.querySelector('.board-run-row');
    showInColumn(area, { news, asked: acts.childElementCount ? acts : controls.querySelector('.is-next') ?? foot, foot });
  }
  function renderAct(act) {
    const go = (text, fn, kind = 'action') => button(text, fn, kind);
    const items = [];
    if (act.kind === 'next') items.push(go(act.label ?? 'Go on', () => nextBlock()));
    if (act.kind === 'contrast') items.push(go('Run it', () => runContrast()), go('No, go on', () => event({ kind: 'contrast-declined' }), ''));
    if (act.kind === 'add-condition' && phaseThree(history()).offers.addCondition) items.push(go('Add “just after a jump”', () => event({ kind: 'condition-added' })));
    // The recommendation, once both numbers exist; it stays offered under every edit until it is made.
    if (act.kind === 'recommend' || act.recommend) {
      items.push(go('Recommend the warm spare', () => explain('passive'), act.kind === 'recommend' ? 'action' : ''),
        go('Recommend both deciding', () => explain('active'), act.kind === 'recommend' ? 'action' : ''));
    }
    // Finish, only after the recommendation: the finished design is the one recommended, whatever is on the board.
    if (act.kind === 'finish' || act.finish) items.push(go('Finish', async () => { await restoreFinal(); startDebrief(); }, act.kind === 'finish' ? 'action' : ''));
    acts.replaceChildren(...items);
    renderControls();
    // Adding the condition is one press and comes first: like a prediction, it stands alone.
    controls.hidden = act.kind === 'add-condition' && items.length > 0;
    card.update();
  }

  // Both runs remain visible while the student weighs the benefit and the cost. No typing or repeated entry.
  function explain(choice) {
    const prompt = recommendation(history(), choice);
    const from = document.activeElement;
    controls.hidden = acts.hidden = true;
    const restore = () => { controls.hidden = acts.hidden = false; };
    const { heading } = ctx.cover.show({
      title: `Recommend ${prompt.design}`, back: 'Change my choice',
      onBack() { restore(); from?.focus(); },
      render(body) {
        showRecommendation(body, prompt, sentence => {
          ctx.cover.hide({ focus: false });
          restore();
          changeDesign(ctx, current => ({ ...current, sentence, saved: false }));
          event({ kind: 'recommended', choice });
        });
      },
    });
    heading.focus();
  }

  function event(item) {
    changeDesign(ctx, current => ({ ...current, history: { ...current.history, events: [...current.history.events, item] }, hint: null }));
    hintBox.replaceChildren();
    note.textContent = '';
    if (item.kind === 'condition-added') card.update();
    showBlocks(linesAfter(history()));
    // The recommended design is the finished one: the board puts it back, and Mara's pin follows the choice.
    if (item.kind === 'recommended') restoreFinal().then(() => { ctx.gauges.update(); renderControls(); });
  }

  // ---------------------------------------------------------------- Changing the design
  const model = () => ctx.studio.design();
  /** The design as it stands is saved at every change, so leaving Design or a reload brings it back, run or not. */
  function keepStanding() {
    const { choices: read, outside } = recogniseDesign(model());
    if (outside.some(item => !item.measurable) || !read.primary) return;
    const { watchdog, ...rest } = read;
    const standing = { ...rest, detector: watchdog };
    if (JSON.stringify(standing) !== JSON.stringify(designOf(ctx).standing)) changeDesign(ctx, current => ({ ...current, standing }));
  }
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
      // After any change of the design the whole diagram shows again, once the Studio has drawn it.
      await new Promise(resolve => setTimeout(resolve, 150));
      if (disposed) return;
      ctx.studio.fit();
      if (model()) keepStanding();
    }
    renderControls();
    // Focus the Studio took, or lost with the controls drawn again, comes back; focus the student moved on stays.
    const now = document.activeElement;
    const taken = !now || now === document.body || now.tagName === 'IFRAME';
    if (kept && taken) controls.querySelector('#' + kept)?.focus();
  }
  const setReadiness = readiness => {
    used('readiness');
    return edit(now => withReadiness(now, readiness));
  };
  // Edits go to the Studio one after another, each on the design the one before left.
  let editing = Promise.resolve();
  // Whether the Studio's last undo step is the board tidying a drag: the board's Undo takes it back with the drag.
  let tidiedDrag = false;
  // Where the parts ran in the design the Studio last reported: an undo that changes only the drawing is not a move.
  let placedAs = null;
  const placement = design => JSON.stringify(recogniseDesign(design).choices);
  /** A part dragged in the Studio: the computers are laid out again for where the parts run now, at once. */
  function dragged(now) {
    moveChoice.host = null;
    const moved = placement(now) !== placedAs;
    placedAs = placement(now);
    keepStanding();
    const tidy = laidOut(now);
    // A change of the drawing alone (an undo of the tidying) leaves the camera where the student put it.
    if (!moved) return renderControls();
    if (JSON.stringify(tidy.diagramLayout) === JSON.stringify(now.diagramLayout)) {
      tidiedDrag = false;
      renderControls();
      ctx.studio.fit();
      return;
    }
    edit(() => tidy).then(() => { tidiedDrag = true; });
  }
  /** Whether the Studio has an edit to take back (its own Undo, which the frame does not show, says so). */
  const canUndo = () => ctx.studio.frameDocument?.()?.querySelector('[data-studio-undo]')?.getAttribute('aria-disabled') !== 'true';
  /** The board's Undo shows as unavailable while there is nothing to undo; it stays in the tab order and says so. */
  function syncUndo() {
    const key = controls.querySelector('#board-undo');
    if (key) key.setAttribute('aria-disabled', String(!canUndo()));
  }
  async function undo() {
    // An edit still on its way to the Studio (the tidying after a drag) lands first, so Undo takes it back with it.
    await editing;
    if (!canUndo()) { note.textContent = 'Nothing to undo yet.'; return; }
    ctx.studio.undo();
    if (tidiedDrag) ctx.studio.undo();
    tidiedDrag = false;
    setTimeout(renderControls, 300);
  }
  function edit(change) {
    editing = editing.then(async () => {
      await ctx.studio.ready();
      if (model()) await apply(change(model()));
    });
    return editing;
  }

  /** A control group's visible title, which names the group; the control Kite asks for is marked "next" in words. */
  function groupTitle(group, text, control, className) {
    const title = element('span', text, className);
    title.id = className;
    group.setAttribute('role', 'group');
    group.setAttribute('aria-labelledby', title.id);
    group.classList.toggle('is-next', asked === control);
    if (asked === control) title.append(nextWord());
    return title;
  }
  const nextWord = () => element('span', ', next', 'sr-only');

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
      // Move a part: every part has this control, as well as the Studio's drag.
      const form = element('form', '', 'board-move');
      const partLabel = element('label', 'Part');
      const part = element('select');
      part.id = 'board-move-part';
      partLabel.htmlFor = part.id;
      for (const id of MOVABLE) {
        if (id === 'spare' && read?.readiness === null) continue;
        const option = element('option', id === 'spare' && read?.readiness === 'active' ? SECOND_CONTROLLER : label(id));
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
      const move = element('button', 'Move');
      move.type = 'submit';
      move.id = 'board-move-submit';
      form.append(groupTitle(form, 'Move a part', 'move', 'board-move-title'), partLabel, part, hostLabel, host, move);
      form.addEventListener('submit', submitted => {
        submitted.preventDefault();
        const [partId, hostId] = [part.value, host.value];
        moveChoice.host = null;
        used('move');
        edit(now => movePart(now, partId, hostId));
      });
      items.push(form);
    }
    if (editable.includes('timeout') && read) {
      const dial = element('div', '', 'board-dial');
      const dialTitle = groupTitle(dial, 'Timeout dial', 'timeout', 'board-dial-title');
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
      input.addEventListener('change', () => { const ticks = Number(input.value); used('timeout'); edit(now => withTimeout(now, ticks)); });
      dial.append(dialTitle, dialLabel, input, value);
      items.push(dial);
    }
    if (editable.includes('readiness') && read) {
      // The switch Kite names: both sides in view, the one set marked "now" in words as well as by its checked circle.
      const wrap = element('fieldset', '', 'board-readiness-wrap');
      const legend = element('legend', 'Readiness switch', 'board-readiness-title');
      if (asked === 'readiness') legend.append(nextWord());
      wrap.classList.toggle('is-next', asked === 'readiness');
      const sides = element('div', '', 'board-readiness-sides');
      for (const [side, name] of [['passive', 'Warm spare'], ['active', 'Both deciding']]) {
        const choice = element('label', '', 'board-readiness-side');
        const radio = element('input');
        radio.type = 'radio';
        radio.name = 'board-readiness';
        radio.id = 'board-readiness-' + side;
        radio.value = side;
        radio.checked = read.readiness === side;
        radio.addEventListener('change', () => { if (radio.checked) setReadiness(side); });
        choice.append(radio, ' ' + name);
        if (radio.checked) choice.append(element('span', 'now', 'board-readiness-now'));
        sides.append(choice);
      }
      wrap.append(legend, sides, element('span', 'Mara’s idea: both deciding', 'board-idea-chip'));
      items.push(wrap);
    }
    const run = button('Run my scenarios', async () => {
      // Before the first run of a step, the student may first say which needle they expect over the limit.
      const step = phaseThree(history()).offers.predict;
      if (step) return askPrediction(step);
      await runCriterion();
      // Focus goes to Kite's reply, unless the student has moved it elsewhere meanwhile.
      const at = document.activeElement;
      if (!at || at === document.body || at.id === 'board-run') ctx.focusKite?.();
    }, 'action board-run-scenarios');
    run.id = 'board-run';
    const hint = button(hintLabel(), () => giveHint(), 'board-hint-button');
    hint.id = 'board-hint-button';
    // The hint key stays through the third step; once the recommendation is made, Finish is the way on.
    if (!state.done && (!shownAct || offersHint(shownAct))) items.push(hint);
    // Change, then run: Undo and Run my scenarios close the controls, Run last, with a word when the design on the
    // board is not the one last run.
    const runRow = element('div', '', 'board-run-row');
    const last = state.runs.findLast(item => item.record.purpose === 'criterion');
    if (read && last && !Object.keys(read).every(key => read[key] === last.record.choices[key])) {
      runRow.append(element('p', 'You changed the design since the last run.', 'board-run-changed'));
    }
    // The Studio's own undo, which the board's frame does not show (board-studio-fallbacks.mjs).
    const undoKey = button('Undo', undo, 'board-undo');
    undoKey.id = 'board-undo';
    runRow.append(undoKey);
    undoKey.setAttribute('aria-disabled', String(!canUndo()));
    // Once the recommendation is made, Run comes back when the design on the board is not the finished one.
    if (!state.done || (now && runFirst(history(), now))) runRow.append(run);
    if (runRow.children.length) items.push(runRow);
    controls.replaceChildren(...items);
    if (focusedId) controls.querySelector('#' + focusedId)?.focus();
  }

  /** The captain's four ticks on the needles, once the third step has shown them. */
  const wishNow = () => (phaseThree(history()).gauges.includes('captain-wish') ? CAPTAIN_WISH_TICKS : null);
  /**
   * After the recommendation, the Studio, the switch, the dial, the needles and Mara's pins show the finished design:
   * the one recommended (dead-air-board-phases.mjs finishedChoices), judged by the pins in force.
   */
  async function restoreFinal() {
    const read = finishedChoices(history());
    if (!read?.primary) return;
    const choices = { primary: read.primary, spare: read.spare, detector: read.watchdog, readiness: read.readiness, timeoutTicks: read.timeoutTicks };
    const final = boardDesign(choices);
    const judged = judgeOnShip(currentCriterion(history()), final, limitsFor(history()));
    changeDesign(ctx, current => ({ ...current, choices, lastJudged: { limits: judged.limits } }));
    card.needles(judged, currentCriterion(history()).limitTicks, wishNow());
    ctx.gauges.update();
    await apply(final);
  }

  // ---------------------------------------------------------------- Predicting, before a step's first run
  /** Kite asks which needle the student expects over the limit; their answer (or skipping) is saved, then the run goes. */
  function askPrediction(step) {
    const ask = script.phase3.predict.ask;
    said.replaceChildren(element('p', ask.text, 'board-play-line'));
    ctx.kite?.say([ask.text]);
    ctx.deck?.follow(ask);
    hintBox.replaceChildren();
    // The question stands alone: the controls come back with the answer.
    controls.hidden = true;
    const group = element('div', '', 'board-play-choices board-predict');
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', 'Which needle do you expect over the limit?');
    const answer = value => async () => {
      changeDesign(ctx, current => ({ ...current, history: { ...current.history, events: [...current.history.events, { kind: 'predicted', step, answer: value }] } }));
      acts.replaceChildren();
      controls.hidden = false;
      await runCriterion();
      ctx.focusKite?.();
    };
    group.append(...predictionChoices(history()).map(choice => button(choice.label, answer(choice.key), 'board-predict-cell')),
      button('None', answer('none'), 'board-predict-cell'), button('Skip', answer('skip'), ''));
    acts.replaceChildren(group);
    group.querySelector('button')?.focus({ preventScroll: true });
    showNews();
  }

  // ---------------------------------------------------------------- Running
  async function runCriterion() {
    await editing;
    await ctx.studio.ready();
    // A part dragged in the Studio leaves the computers where they were: lay them out again before the run.
    if (model() && JSON.stringify(laidOut(model()).diagramLayout) !== JSON.stringify(model().diagramLayout)) await apply(laidOut(model()));
    const now = model();
    if (!now) return;
    const criterion = currentCriterion(history());
    let record;
    let judged;
    try {
      // Mara's pins as they stand: her power pin moved to 6 W once both deciding was recommended.
      record = runRecord(criterion, now, 'criterion', limitsFor(history()));
      judged = judgeOnShip(criterion, now, limitsFor(history()));
    } catch (error) {
      const sentence = engineRefusal(error);
      if (sentence === null) throw error;
      // No old result stands as current under a design that cannot be run.
      card.clear();
      changeDesign(ctx, current => ({ ...current, lastJudged: null }));
      ctx.gauges.update();
      ctx.mood('idle');
      note.textContent = `This design can’t be run: ${sentence} Press Undo to take your last change back.`;
      return;
    }
    if (!record.outside.length && record.choices.primary) {
      const { primary, spare, watchdog, readiness, timeoutTicks } = record.choices;
      changeDesign(ctx, current => ({ ...current, choices: { primary, spare, detector: watchdog, readiness, timeoutTicks } }));
    }
    ctx.mood('working');
    ctx.mood(judged.refused ? 'idle' : judged.drills.some(drill => !drill.within) ? 'concerned' : 'pleased');
    const measuredModel = structuredClone(now);
    parts.replayModel = () => measuredModel;
    changeDesign(ctx, current => ({ ...current, lastJudged: judged.refused ? null : { limits: judged.limits },
      ...(record.choices.readiness === 'active' && !judged.refused ? { ideaMeasured: { ticks: judged.worst.ticks, watts: judged.powerW } } : {}) }));
    if (!judged.refused) {
      // In the third step each run is read against the captain's four ticks too: a white mark on each needle.
      card.needles(judged, criterion.limitTicks, wishNow());
      ctx.gauges.update();
      showResult(ctx, judged, criterion.limitTicks);
      // Whoever the result matters to watches the replay and reacts to its end, before anyone speaks of it.
      const news = runEvent(judged);
      const each = act => Promise.all(parts.faces.map(act));
      replayed = playWorst(now, judged).then(() => { each(face => face.watch(0)); return news && each(face => face.react(news.event)); });
      event({ kind: 'run', record });
      if (news && !parts.faces.length) watchRun(CREW[news.speaker]);
      each(face => face.watch(60000));
    } else event({ kind: 'run', record });
    // Mara's idea chip reads the runs, this one included.
    ctx.gauges.update();
  }
  /** A crew member who has no line about this run shows beside Kite's words, on a window with room for them. */
  function watchRun(person) {
    if (!matchMedia('(height >= 1000px) and (width > 40em)').matches) return;
    const figure = element('figure', '', 'board-remark board-remark--watching');
    figure.setAttribute('aria-hidden', 'true');
    figure.append(liveFace(person, parts, ctx), element('figcaption', person.name, 'board-remark-name'));
    said.append(figure);
  }
  /** The replay after a run: the scenario with the longest wait (the first of equals), at the moment of that wait. */
  async function playWorst(now, judged, { instant = false } = {}) {
    const drill = judged.drills.find(item => item.key === judged.worst.key);
    const facts = await boardRuns.runInPage(now, CRITERION_DRILLS[drill.key], drill.moment);
    // The deck keeps the run's result in front; the strip's key says what this replay shows.
    await ctx.strip.play(facts, { title: drillTitle(drill), parts: 'computers', duty: true, over: !drill.within, keepPage: true, instant, spareName: spareNameOf(now) });
  }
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
    asked = chosen.control ?? asked;
    ctx.kite?.say(chosen.text);
    ctx.deck?.follow(chosen);
    renderControls();
    showInColumn(area, { news: hintBox });
  }

  // ---------------------------------------------------------------- Ending: debrief, record, finished
  let registeredPicture = () => null;
  /** The debrief from its stop `at` (saved: the stop the student was at, or the record after the last stop). */
  async function startDebrief({ silent = false, at } = {}) {
    // Kite's pictures are the guide's (guide-view.mjs, loaded with the page's sound), so they load only here.
    ({ registeredPicture } = await import('../guide-view.mjs'));
    const ending = debrief(history());
    controls.replaceChildren();
    hintBox.replaceChildren();
    showSegment(ending, Math.min(at ?? ending.firstQuestion, ending.segments.length), { silent });
  }
  /**
   * The scenario's picture: the table the student built and ran, as it stands on the deck; at the scenario's later
   * stops, with the book's names of its parts said so far (SCENARIO_BOOK_NAMES).
   */
  const scenarioPicture = concept => ({
    details: { description: SCENARIO_NAMES[criterionOwner(history())] + ': their conditions, what fails in each, and what the last run measured.' },
    factory(stage) {
      stage.append(card.copy(SCENARIO_BOOK_NAMES[concept] ?? ''));
      return {};
    },
  });
  let picture = null;
  function showSegment(ending, index, { silent = false } = {}) {
    picture?.dispose?.();
    picture = null;
    changeDesign(ctx, current => ({ ...current, debrief: index }));
    const segment = ending.segments[index];
    if (!segment) {
      ctx.cover.hide({ focus: false });
      return showRecord(ending, { silent });
    }
    said.replaceChildren(...segment.lines.map(item => element('p', item.text, 'board-play-line')));
    // Each stop links to the SE Book's section on what it named (section 12).
    const book = debriefBook(segment.concepts[0]);
    if (book) {
      const link = element('a', book.label);
      link.href = new URL('../../..' + book.href, import.meta.url).href;
      const paragraph = element('p', '', 'board-play-line board-debrief-book');
      paragraph.append(link);
      said.append(paragraph);
    }
    if (!silent) ctx.kite?.say(kiteTexts(segment.lines));
    for (const item of segment.lines) ctx.deck?.follow(item);
    // Each concept's picture on the stage, at stage size; Kite's words stay in his column.
    const shown = debriefPicture(segment.concepts[0]);
    const registered = shown === CRITERION_PICTURE ? scenarioPicture(segment.concepts[0]) : shown ? registeredPicture(shown) : null;
    // The two questions are the short route. A student can revisit the concepts and pictures at their own pace.
    const to = (label, at, kind = '') => button(label, () => showSegment(ending, at), kind);
    const next = index + 1;
    const end = ending.segments.length;
    const hasNext = next < end && next !== ending.firstQuestion;
    const onward = [hasNext ? to('Next', next, 'action') : to('On to the record', end, 'action')];
    if (segment.question) onward.push(to('Review all explanations', 0));
    else {
      onward.push(to('Back to the questions', ending.firstQuestion));
      if (hasNext) onward.push(to('On to the record', end));
    }
    const showPicture = () => ctx.cover.show({ title: 'What you did, in architecture’s words', onBack: pictureClosed, render: body => {
        const figure = element('figure', '', 'kite-guide-picture board-stage-picture');
        const stage = element('div', '', 'kite-guide-picture-stage');
        figure.append(stage);
        if (registered.details.description) figure.setAttribute('aria-label', registered.details.description);
        body.append(figure);
        picture = registered.factory(stage, { reduced: document.documentElement.classList.contains('still') || matchMedia('(prefers-reduced-motion: reduce)').matches });
        return () => { picture?.dispose?.(); picture = null; };
      } });
    // A picture closed with "Back to the diagram" is one key from coming back.
    function pictureClosed() {
      const again = button('Show the picture', () => { showPicture(); acts.replaceChildren(...onward); onward[0].focus(); }, '');
      acts.replaceChildren(again, ...onward);
      again.focus();
    }
    if (registered) showPicture();
    else ctx.cover.hide({ focus: false });
    acts.replaceChildren(...(segment.question ? [questionOf(segment.question)] : []), ...onward);
    if (!silent) {
      const first = said.firstElementChild;
      first.tabIndex = -1;
      first.focus();
    }
  }
  /**
   * A question away from the ship: its three answers in a random order, each with Kite's feedback, announced. Nothing
   * is graded and Next is always there; the answers given are saved with the board.
   */
  function questionOf(question) {
    const box = element('div', '', 'board-question');
    const group = element('div', '', 'board-play-choices board-question-choices');
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', 'Your answer');
    const feedback = element('p', '', 'board-play-line board-question-feedback');
    feedback.setAttribute('role', 'status');
    const order = question.choices.map((choice, index) => ({ choice, index })).sort(() => Math.random() - 0.5);
    for (const { choice, index } of order) {
      const key = button(choice.ask.text, () => {
        changeDesign(ctx, current => ({ ...current, answers: { ...current.answers, [question.id]: [...(current.answers?.[question.id] ?? []), index] } }));
        for (const other of group.querySelectorAll('button')) other.setAttribute('aria-pressed', String(other === key));
        feedback.textContent = choice.correct ? choice.feedback.text : `${choice.feedback.text} ${question.retry.text}`;
        ctx.kite?.say([choice.feedback.text]);
      }, 'board-question-choice');
      key.setAttribute('aria-pressed', 'false');
      group.append(key);
    }
    box.append(group, feedback);
    return box;
  }
  function showRecord(ending, { silent = false } = {}) {
    said.replaceChildren();
    acts.replaceChildren();
    parts.queue.play(ending.ending, { kiteTarget: said, silent, then: () => openRecord(ending) });
  }
  /** The record on the stage; closed with "Back to the diagram", a key under Kite's words opens it again. */
  function recordClosed(ending) {
    const again = button('Open the decision record', () => { acts.replaceChildren(); openRecord(ending); }, 'action');
    acts.replaceChildren(again);
    again.focus();
  }
  function openRecord(ending) {
    ctx.cover.show({ title: 'Architecture decision record', back: 'Back to the diagram', onBack: () => recordClosed(ending), render: body => {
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
      const reminder = element('p', 'Your recommendation is filled in. Keep it or edit it before saving.', 'board-play-line');
      fieldLabel.htmlFor = field.id;
      // What the student typed is kept as a draft in the board's saved state.
      field.addEventListener('input', () => changeDesign(ctx, current => ({ ...current, sentence: field.value })));
      const problem = element('p', '', 'board-act-note');
      problem.setAttribute('role', 'status');
      problem.id = 'board-record-problem';
      reminder.id = 'board-record-reminder';
      field.setAttribute('aria-describedby', field.value ? `${reminder.id} ${problem.id}` : problem.id);
      field.addEventListener('input', () => field.removeAttribute('aria-invalid'));
      const save = element('button', 'Save the record', 'action');
      save.type = 'submit';
      if (field.value) form.append(reminder);
      form.append(fieldLabel, field, problem, save);
      // Once saved: the student's sentence beside a model one and three questions to check it against. Not graded.
      const compare = () => {
        const box = element('section', '', 'board-record-compare');
        box.setAttribute('aria-labelledby', 'board-record-compare-title');
        const title = element('h3', 'Your sentence and a model one', 'board-record-compare-title');
        title.id = 'board-record-compare-title';
        const saved = element('p', 'Saved.', 'board-act-note');
        saved.setAttribute('role', 'status');
        const pair = element('dl', '', 'board-record-pair');
        pair.append(element('dt', 'Yours'), element('dd', designOf(ctx).sentence), ...(ending.record.model ? [element('dt', 'A model sentence'), element('dd', ending.record.model)] : []));
        const check = element('ul', '', 'board-record-check');
        check.setAttribute('aria-label', ending.record.check.title);
        check.append(...ending.record.check.questions.map(text => element('li', text)));
        const done = button('Finish', () => {
          changeDesign(ctx, current => ({ ...current, finished: true }));
          ctx.cover.hide({ focus: false });
          finish();
          ctx.finish();
        }, 'action');
        const revise = button('Revise my sentence', () => {
          changeDesign(ctx, current => ({ ...current, saved: false }));
          box.replaceWith(form);
          field.focus();
        });
        box.append(title, saved, pair, element('p', ending.record.check.title, 'board-record-check-title'), check, revise, done);
        form.replaceWith(box);
        title.tabIndex = -1;
        title.focus();
      };
      form.addEventListener('submit', submitted => {
        submitted.preventDefault();
        if (field.value.trim().split(/\s+/).length < 3) {
          problem.textContent = 'Write the sentence first: what the design gives up, and why the crew can accept it.';
          field.setAttribute('aria-invalid', 'true');
          field.focus();
          return;
        }
        changeDesign(ctx, current => ({ ...current, sentence: field.value.trim(), saved: true }));
        problem.textContent = '';
        compare();
      });
      record.append(draft, form);
      body.append(record);
      if (designOf(ctx).saved) compare();
      else queueMicrotask(() => field.focus());
    } });
  }

  // ---------------------------------------------------------------- Opening, or coming back
  const inEnding = () => designOf(ctx).debrief !== null && designOf(ctx).debrief !== undefined;
  const saved = designOf(ctx);
  // After a reload or a return from the bridge, the last run's evidence comes back with Kite's words about it: its
  // needles, and its worst drill on the strip (drawn at once).
  const lastRunEvent = measuredSinceChange(history()) ? history().events.findLast(item => item.kind === 'run' && item.record?.judged?.drills) : null;
  if (!fresh && lastRunEvent) {
    const { record } = lastRunEvent;
    card.needles(record.judged, record.limitTicks, wishNow());
    ctx.gauges.update();
    if (!ctx.strip.facts()) playWorst(lastModel(), record.judged, { instant: true });
  }
  if (inEnding()) startDebrief({ silent: true, at: saved.debrief });
  else showBlocks(saved.blocks?.length ? saved.blocks : linesAfter(history()), { silent: !fresh });
  const off = ctx.studio.on('select', () => { if (!inEnding()) renderControls(); });
  const offApplied = ctx.studio.on('applied', ({ model: now }) => { if (!inEnding()) dragged(now); });
  const offRefused = ctx.studio.on('refused', ({ sentence }) => { note.textContent = sentence; });
  // The dial and the switch read the design from the Studio: after a reload they are drawn once it has loaded.
  let undoWatch = null;
  ctx.studio.ready().then(() => {
    if (disposed) return;
    if (!inEnding()) renderControls();
    // The Studio's undo history changes with every edit and undo: the board's key follows it.
    const studioUndo = ctx.studio.frameDocument?.()?.querySelector('[data-studio-undo]');
    if (studioUndo) {
      undoWatch = new MutationObserver(syncUndo);
      undoWatch.observe(studioUndo, { attributes: true, attributeFilter: ['aria-disabled'] });
    }
  });
  return () => { disposed = true; undoWatch?.disconnect(); off(); offApplied(); offRefused(); ctx.cover.hide({ focus: false }); };
}

// ---------------------------------------------------------------- The debrief's pictures

/** The scenario's picture: the student's own criterion table, not a drawing. */
export const CRITERION_PICTURE = 'criterion-table';
/**
 * The picture on the stage at a debrief stop, by the stop's concept, only where it shows what Kite says: the redundancy
 * picture at the passive and active stop only; none for independence, the three views and what was measured until one
 * is drawn; at the scenario, the student's criterion table (CRITERION_PICTURE).
 */
const DEBRIEF_PICTURES = Object.freeze({ 'single-point-of-failure': 'shared-cause', 'independence-watchdog': 'heartbeat',
  'passive-active': 'redundancy', 'active-passive': 'redundancy', 'sensitivity-short': 'heartbeat', 'sensitivity-short-argued': 'heartbeat',
  'sensitivity-long': 'heartbeat', 'sensitivity-long-argued': 'heartbeat', 'trade-off': 'trade-off',
  ...Object.fromEntries(SCENARIO_STOPS.map(id => [id, CRITERION_PICTURE])) });
/** The book's names on the copy of the student's table, by the scenario's stop: each named once Kite has said it. */
const stimulus = 'Each column is a stimulus, each row an environment.';
const measure = 'Your limit is the response measure.';
export const SCENARIO_BOOK_NAMES = Object.freeze({
  'scenario-parts': stimulus,
  'scenario-measure': `${stimulus} ${measure}`,
  'scenario-unsaid': `${stimulus} ${measure} The source is the ship itself; the artifact, the air loop.`,
});
export const debriefPicture = concept => DEBRIEF_PICTURES[concept] ?? null;

/** The SE Book's section for each debrief stop, by its concept; the questions away from the ship have none. */
const tacticsBook = anchor => `/SEBook/architectural_tactics.html#${anchor}`;
const sixParts = { href: '/SEBook/requirements.html#the-six-parts-of-a-scenario', label: 'SE Book: The six parts of a scenario' };
const sensitivity = { href: tacticsBook('timeout'), label: 'SE Book: Timeout' };
const DEBRIEF_BOOKS = Object.freeze({
  'single-point-of-failure': { href: tacticsBook('availability-tactics'), label: 'SE Book: Availability tactics' },
  scenario: { href: '/SEBook/requirements.html#quality-attribute-scenarios', label: 'SE Book: Quality attribute scenarios' },
  'scenario-parts': sixParts, 'scenario-measure': sixParts, 'scenario-unsaid': sixParts,
  tactics: { href: tacticsBook('architectural-tactics'), label: 'SE Book: Architectural tactics' },
  independence: { href: tacticsBook('redundancy'), label: 'SE Book: Redundancy' },
  'passive-active': { href: tacticsBook('passive-redundancy'), label: 'SE Book: Passive redundancy' },
  'active-passive': { href: tacticsBook('active-redundancy'), label: 'SE Book: Active redundancy' },
  'sensitivity-short': sensitivity, 'sensitivity-short-argued': sensitivity, 'sensitivity-long': sensitivity, 'sensitivity-long-argued': sensitivity,
  'trade-off': { href: '/SEBook/quality_attributes.html#trade-offs-and-synergies', label: 'SE Book: Trade-offs and synergies' },
  views: { href: '/SEBook/software_architecture.html#architectural-views', label: 'SE Book: Architectural views' },
  measured: { href: '/SEBook/requirements.html#what-makes-a-scenario-testable', label: 'SE Book: What makes a scenario testable' },
});
export const debriefBook = concept => DEBRIEF_BOOKS[concept] ?? null;

// ---------------------------------------------------------------- The entry's board

export const acts = {
  'crew-talks': crewTalks,
  sort: sortAct,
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
  // Phase 1's last replay drew who was on duty; Criteria shows the jump's air alone, so the diagram stays large.
  const jump = ctx.state().runs?.['rail-a'];
  if (phaseId === 'criteria' && jump && ctx.strip.facts()) ctx.strip.play(jump, { title: 'The jump: rail A fails', instant: true });
  // Mara's pins stay on the deck (and her tags on the stage) from the moment she pins them, after a reload too.
  const crit = ctx.state().crit;
  if (phaseId === 'criteria' && (crit?.pins?.length || crit?.idea)) mountLimits(ctx, () => critOf(ctx).pins ?? []);
}
