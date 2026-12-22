// The console's scaffolding rules (design section 22), checked over the exercises' `console` data. Pure: it reads
// exercise content and the part catalogue, and says in words what breaks a rule.
import { consoleParts } from './console-parts.mjs';

const MAX_PARTS = 2;
// A reveal of these parts brings back every part not revealed yet; only an exercise with `console.revealAllAtOnce`
// (The Builders' Machine) may hold one.
export const ALL_REMAINING = 'all-remaining';
const MAX_SENTENCES = 2;
const partsById = new Map(consoleParts.map(part => [part.id, part]));

const sentences = text => (text.match(/[.?!](\s|$)/g) ?? []).length;

// A Kite line names a part when it says a word of the part's label, other than an article.
const namesPart = (text, partId) => (partsById.get(partId)?.label ?? '').split(/[\s:’,]+/)
  .filter(word => word.length > 2 && !/^(the|and|with|its)$/i.test(word))
  .some(word => new RegExp(`\\b${word}\\b`, 'i').test(text));

/** The ids a reveal may name as the task that uses its part at once: questions, the run, design tasks, checks. */
function taskIds(content) {
  const ids = new Set();
  const collect = value => {
    if (!value || typeof value !== 'object') return;
    if (typeof value.id === 'string' && (value.prompt || value.label)) ids.add(value.id);
    // A question's choices are answers, not tasks.
    for (const [key, item] of Object.entries(value)) if (key !== 'choices') collect(item);
  };
  for (const section of [content.card, content.diagnose, content.record]) collect(section);
  for (const task of content.design.tasks) ids.add(task.id);
  for (const check of content.guard.checks(content.sampleWords)) ids.add(check.id);
  return ids;
}

function momentIds(content, tasks) {
  return new Set([
    ...content.steps.map(step => 'step-open:' + step.id),
    ...[...tasks].map(id => 'task-done:' + id),
    ...(content.console.moments ?? []),
  ]);
}

/** Every reveal of `exercises`, in game order, that breaks a rule, in words. Empty when all keep them. */
export function revealProblems(exercises) {
  const problems = [];
  const revealed = new Set(exercises.flatMap(content => content.console.visibleAtStart));
  for (const content of exercises) {
    const tasks = taskIds(content);
    const moments = momentIds(content, tasks);
    for (const reveal of content.console.reveals) {
      const say = text => problems.push(reveal.id + ': ' + text);
      const all = reveal.parts.includes(ALL_REMAINING);
      if (!all && reveal.parts.length > MAX_PARTS) say(`reveals ${reveal.parts.length} parts; at most two`);
      if (sentences(reveal.kite) > MAX_SENTENCES) say(`Kite says ${sentences(reveal.kite)} sentences; at most two`);
      if (!moments.has(reveal.moment)) say(`moment ${reveal.moment} is no moment of ${content.id}`);
      if (!all) for (const part of reveal.parts) if (!partsById.has(part)) say(`${part} is not a part of the console`);
      if (!tasks.has(reveal.task)) say(`task ${reveal.task} is no task of ${content.id}`);
      if (all) {
        if (!content.console.revealAllAtOnce) say('reveals every remaining part, which only an exercise with console.revealAllAtOnce may');
        else if (reveal.parts.length > 1) say(`${ALL_REMAINING} stands alone in its reveal`);
        continue;
      }
      if (!reveal.parts.some(part => namesPart(reveal.kite, part))) say('Kite names no part he reveals');
      for (const part of reveal.parts) {
        if (revealed.has(part)) say(`${part} is revealed twice in the game`);
        revealed.add(part);
      }
    }
  }
  return problems;
}

/** The parts a reveal brings back, given those already `revealed`: its own, or every catalogue part not yet back. */
export function revealedParts(reveal, revealed) {
  if (!reveal.parts.includes(ALL_REMAINING)) return reveal.parts;
  return consoleParts.map(part => part.id).filter(id => !revealed.includes(id));
}

// ---------------------------------------------------------------- The console as the student has it

/**
 * The parts the Studio shows during the exercise `content`: every part visible at the start of it or of an exercise
 * before it in `contents` (play order), then every part revealed in the voyage. 'all' when the whole Studio is shown.
 */
export function visibleParts(contents, content, consoleState) {
  if (consoleState.wholeStudio) return 'all';
  const upTo = contents.slice(0, contents.findIndex(item => item.id === content.id) + 1);
  const atStart = (upTo.length ? upTo : [content]).flatMap(item => item.console?.visibleAtStart ?? []);
  return [...new Set([...atStart, ...consoleState.revealed])];
}

/** The reveals of `content` at `moment` that still bring back a part the student has not got. */
export function revealsAt(content, moment, consoleState) {
  return (content.console?.reveals ?? []).filter(reveal => reveal.moment === moment &&
    revealedParts(reveal, consoleState.revealed).some(part => !consoleState.revealed.includes(part)));
}

/**
 * The reveals of `content` whose moment has already passed in `products` but whose parts were never recorded, as a
 * voyage saved before mission mode has them: a plan committed, a task done, a step opened before the one shown. A
 * Studio run leaves no trace in the products, so a reveal at 'studio-run' is never passed this way.
 */
export function passedReveals(content, products, view, consoleState, shownStep) {
  const done = doneTasks(content, products, view);
  const steps = content.steps.map(step => step.id);
  const passed = moment => moment === 'plan-committed' ? Boolean(products.design.plans?.length)
    : moment.startsWith('task-done:') ? done.has(moment.slice('task-done:'.length))
      : moment.startsWith('step-open:') ? steps.indexOf(moment.slice('step-open:'.length)) <= steps.indexOf(shownStep) : false;
  return (content.console?.reveals ?? []).filter(reveal => passed(reveal.moment) &&
    revealedParts(reveal, consoleState.revealed).some(part => !consoleState.revealed.includes(part)));
}

/** A copy of the console state with the parts of `reveal` revealed, each once, in reveal order. */
export function recordReveal(consoleState, reveal) {
  const added = revealedParts(reveal, consoleState.revealed).filter(part => !consoleState.revealed.includes(part));
  return { ...consoleState, revealed: [...consoleState.revealed, ...added] };
}

/** How a reveal is shown: its own style, or a line in the coach panel while the whole Studio is shown. */
export function revealStyle(reveal, consoleState) {
  return consoleState.wholeStudio ? 'line' : reveal.style;
}

const counted = (counts, key) => ({ ...counts, [key]: (counts[key] ?? 0) + 1 });

/** A copy with one more "Show me again" for `partId`, for the instructors' counts (design section 22). */
export function countShowAgain(consoleState, partId) {
  return { ...consoleState, shownAgain: counted(consoleState.shownAgain, partId) };
}

/** A copy with one more "Show me" for `taskId`. */
export function countShowMe(consoleState, taskId) {
  return { ...consoleState, showMe: counted(consoleState.showMe, taskId) };
}

const answeredRight = answer => answer?.correct === true;

/**
 * The ids whose `task-done:<id>` moment has happened in `products`: card questions and diagnose questions answered
 * right, the diagnose run once run, design tasks done, design answers right, record fields written, and Guard checks
 * run. A reveal's moment and task name these ids.
 */
export function doneTasks(content, products, view) {
  const done = new Set();
  for (const key of ['stimulus', 'measure', 'quality']) if (answeredRight(products.card?.[key])) done.add(key);
  if (products.diagnose.ranBroken && content.diagnose?.run?.id) done.add(content.diagnose.run.id);
  for (const [id, answer] of Object.entries(products.diagnose.questions ?? {})) if (answeredRight(answer)) done.add(id);
  for (const task of content.design?.tasks ?? []) if (task.done(products, view)) done.add(task.id);
  for (const [id, answer] of Object.entries(products.design.answers ?? {})) if (answeredRight(answer)) done.add(id);
  for (const [id, text] of Object.entries(products.decide.record?.fields ?? {})) if (String(text).trim()) done.add(id);
  for (const check of products.guard.checks ?? []) done.add(check.checkId);
  return done;
}

/**
 * The Design task that is open now, as the moment `task-open:<id>` names it: the first task not done, once a plan is
 * committed (until then Design shows no task), or null.
 */
export function openTask(content, products, view) {
  if (!products.design.plans?.length) return null;
  return content.design?.tasks?.find(task => !task.done(products, view))?.id ?? null;
}

/**
 * What the handbook's page "The console" lists for the exercise `content`: the parts visible from the start of the
 * exercises played so far, then each revealed part in reveal order, as `{ partId, label, kite }`. `kite` is the line
 * Kite said when the part came back, or null for a part that was there from the start.
 */
export function consoleItems(contents, content, consoleState) {
  const upTo = contents.slice(0, contents.findIndex(item => item.id === content.id) + 1);
  const played = upTo.length ? upTo : [content];
  const lineFor = partId => played.flatMap(item => item.console?.reveals ?? [])
    .find(reveal => reveal.parts.includes(partId) || reveal.parts.includes(ALL_REMAINING))?.kite ?? null;
  const atStart = played.flatMap(item => item.console?.visibleAtStart ?? []);
  const ids = [...new Set([...atStart, ...consoleState.revealed])];
  return ids.filter(id => partsById.has(id)).map(partId => ({
    partId, label: partsById.get(partId).label, kite: atStart.includes(partId) ? null : lineFor(partId),
  }));
}
