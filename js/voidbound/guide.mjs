/**
 * Kite's guide through an exercise: which stop is current, what Kite says at it, and what the student has done with
 * him. Pure: it reads the exercise's guide data (`content.guide`, below), the products and view the steps read
 * (exercise-loop.mjs), and the guide's own record in the voyage (`voyage.guide`). The panel is guide-view.mjs.
 *
 * An exercise without `content.guide` has no guide, and its steps work as they did. The data, one object per exercise:
 *
 *   guide = {
 *     setting: 'full' | 'instructions' | 'off',      // the switch's start position in this exercise
 *     overview: { lead, steps: { [stepId]: question } },   // before the first click: one question per step
 *     problem: [{ id, variants: [{ text, when?(products, view) }] }],  // "Where are we?": per slot, the last variant that holds
 *     steps: { [stepId]: { for, gave } },              // what the step is for, and what finishing it gave us
 *     screens: { [screenId]: [{ id, target, text, advanceOn? }] },     // a screen's orientation, one part at a time
 *     stops: [{
 *       id, step, target, see, todo, showed, why,     // the three layers: what you are seeing, what to do, what it showed
 *       done(products, view, events) → boolean,       // detected from the game's state; `events` are the Studio's
 *       yours?,                                       // a decision: what to weigh. No Show me is offered
 *       showMe?: { press | focus: targetId, setPlan?: true, say },   // an instruction Kite can do once
 *       retry?: { when(products, view), text },       // after a wrong answer or a failed run: where to look next
 *       studio?: { target },                          // a part inside the Studio frame, as a tour target
 *       concept?: conceptId, followUps: [followUpId], // the background it unlocks once done; questions a student may have
 *       skipWhen?(products, view),                    // a stop this student never meets (a question only a wrong path asks)
 *     }],
 *     concepts: { [id]: { name, text, book: { href, label }, card?, picture?: { id }, check: { prompt, choices } } },
 *     followUps: { [id]: { question, answer?, card?, next?, picture? } },   // `card`: the answer is the handbook card's
 *   }
 *
 * The guide's record in the voyage: `{ setting: { [exerciseId]: setting }, seen: [partId], skipped: [conceptId],
 *   opened: [conceptId], offered, streak, counts: { showMe, why, background, skip, followUp } }`.
 */

export const SETTINGS = Object.freeze(['full', 'instructions', 'off']);

/** The ids a stop or a screen part may point at; guide-view.mjs finds each in the page (or in the Studio frame). */
export const GUIDE_TARGETS = Object.freeze([
  'now', 'rail', 'continue', 'handbook', 'sheet', 'bridge', 'crew-interviews', 'stimulus', 'measure', 'quality', 'prediction',
  'run-broken', 'instrument', 'loop-part', 'blocker', 'studio', 'plan', 'spare-rail', 'readiness', 'rail-cuts', 'why', 'cost',
  'evidence', 'revisit', 'broken-line', 'checks', 'repair',
]);
export const SKIPS_BEFORE_OFFER = 3;

const sentenceCount = text => (String(text).match(/[.?!…](\s|$)/g) ?? []).length;

/** The guide's empty record in a voyage. */
export function emptyGuideRecord() {
  return { setting: {}, seen: [], skipped: [], opened: [], offered: false, streak: 0,
    counts: { showMe: {}, why: {}, background: {}, skip: {}, followUp: {} } };
}

/**
 * The guide of `content`, or null when the exercise has none. A board's Kite (board-model.mjs `board.kite`) has the
 * setting, concepts and follow-ups of a guide, and no stops: what reads only those may read it here.
 */
export const guideOf = content => content?.guide ?? content?.board?.kite ?? null;

/** The switch's position for `content`: the student's own choice, else the exercise's start, else off. */
export function settingOf(record, content) {
  const guide = guideOf(content);
  if (!guide) return 'off';
  return record?.setting?.[content.id] ?? guide.setting ?? 'full';
}

/** A copy of `record` with the switch set to `setting` for `content`. */
export function withSetting(record, content, setting) {
  if (!SETTINGS.includes(setting)) throw new Error('Unknown guide setting ' + setting);
  return { ...record, setting: { ...record.setting, [content.id]: setting } };
}

// The stops of a step this student meets: one whose `skipWhen` holds is neither open nor what Kite last said.
const stopsOf = (guide, stepId, products, view) => guide.stops
  .filter(stop => stop.step === stepId && !stop.skipWhen?.(products, view));

/**
 * Where the guide stands in step `stepId`: the open stop (`current`, null once every stop is done), the stop finished
 * just before it (`last`, whose `showed` Kite says), and whether the step's own work is finished (`finished`).
 */
export function position(guide, stepId, products, view, events = new Set()) {
  const stops = stopsOf(guide, stepId, products, view);
  const index = stops.findIndex(stop => !stop.done(products, view, events));
  const current = index === -1 ? null : stops[index];
  const last = (index === -1 ? stops.at(-1) : stops[index - 1]) ?? null;
  return { current, last, finished: index === -1 };
}

/** The first part of `screenId`'s orientation the student has not seen, or null. */
export function pendingPart(guide, screenId, seen) {
  return (guide.screens?.[screenId] ?? []).find(part => !seen.includes(part.id)) ?? null;
}

/** "Where are we?": for each slot, the text of the last variant that holds now. */
export function problemNow(guide, products, view) {
  return guide.problem.map(slot => [...slot.variants].reverse().find(variant => !variant.when || variant.when(products, view))?.text)
    .filter(Boolean);
}

/** What Kite says when the student moves from step `from` to step `to`: what the one gave us, what the next is for. */
export function stepChange(guide, from, to) {
  return [guide.steps[from]?.gave, guide.steps[to]?.for].filter(Boolean);
}

/** The concepts whose stop is done, in stop order: what "Where are we?" offers as backgrounds any time. */
export function unlockedConcepts(guide, products, view, events = new Set()) {
  return guide.stops.filter(stop => stop.concept && !stop.skipWhen?.(products, view) && stop.done(products, view, events)).map(stop => stop.concept);
}

/**
 * Whether Kite offers the background of `stop` unprompted now: its stop is done, the student has not opened or
 * skipped it, and the guide is at full.
 */
export function offersBackground(record, setting, stop) {
  return setting === 'full' && Boolean(stop?.concept) && !record.skipped.includes(stop.concept) && !record.opened.includes(stop.concept);
}

const counted = (counts, kind, id) => ({ ...counts, [kind]: { ...counts[kind], [id]: (counts[kind]?.[id] ?? 0) + 1 } });

/** A copy of `record` with one more use of `kind` ('showMe', 'why', 'background', 'skip', 'followUp') for `id`. */
export function countUse(record, kind, id) {
  return { ...record, counts: counted(record.counts, kind, id), streak: kind === 'skip' ? record.streak : 0 };
}

/**
 * A copy of `record` after the student said "I know this" to an explanation `{ kind: 'part' | 'see' | 'background', id }`:
 * a part counts as seen, a background's concept is remembered as skipped. `offer` is true once, at the third skip in a
 * row, when Kite offers to keep to instructions only.
 */
export function skip(record, { kind, id }) {
  let next = { ...record, counts: counted(record.counts, 'skip', id), streak: record.streak + 1 };
  if (kind === 'part') next.seen = [...new Set([...record.seen, id])];
  if (kind === 'background') next.skipped = [...new Set([...record.skipped, id])];
  const offer = !record.offered && next.streak >= SKIPS_BEFORE_OFFER;
  if (offer) next = { ...next, offered: true };
  return { record: next, offer };
}

/** A copy of `record` with orientation part `id` seen (by Next, or by acting on its target). */
export function seePart(record, id) {
  return { ...record, seen: [...new Set([...record.seen, id])], streak: 0 };
}

/** A copy of `record` with the background of `conceptId` opened. */
export function openBackground(record, conceptId) {
  return { ...countUse(record, 'background', conceptId), opened: [...new Set([...record.opened, conceptId])] };
}

/** The guide's counts for the debrief, as sentences: Background openings and skips by concept, Show me and Why?. */
export function guideDebrief(record, guide) {
  if (!guide) return [];
  const { counts } = record;
  const total = kind => Object.values(counts[kind] ?? {}).reduce((sum, n) => sum + n, 0);
  const named = kind => Object.entries(counts[kind] ?? {}).filter(([id]) => guide.concepts[id])
    .map(([id, n]) => guide.concepts[id].name + ' ' + n).join(', ');
  const lines = [];
  if (total('background')) lines.push('Backgrounds you opened: ' + named('background') + '.');
  const skippedConcepts = named('skip');
  if (skippedConcepts) lines.push('Backgrounds you already knew: ' + skippedConcepts + '.');
  lines.push(`You asked Kite to show you ${total('showMe')} times, why ${total('why')} times, and ${total('followUp')} follow-up questions.`);
  return lines;
}

// ---------------------------------------------------------------- The guide's own rules, checked in Node

/** Every rule the guide of `content` breaks, in words; empty when sound. `targets` are the ids the panel can find. */
export function guideProblems(content, targets) {
  const guide = content?.guide ?? null;
  if (!guide) return [];
  const problems = [];
  const say = text => problems.push(content.id + ' guide: ' + text);
  const steps = content.steps.map(step => step.id);
  if (!SETTINGS.includes(guide.setting)) say('setting must be one of ' + SETTINGS.join(', ') + '.');
  for (const step of steps) {
    if (!guide.overview?.steps?.[step]) say(`the overview has no question for ${step}.`);
    if (!guide.steps?.[step]?.for || !guide.steps?.[step]?.gave) say(`step ${step} needs what it is for and what it gave.`);
  }
  if (!guide.problem?.length || guide.problem.length > 4) say('“Where are we?” has one to four slots.');
  const brief = (where, text, most = 2) => {
    if (typeof text !== 'string' || !text.trim()) say(where + ' must be text.');
    else if (sentenceCount(text) > most) say(`${where} says ${sentenceCount(text)} sentences; at most ${most}.`);
  };
  const ids = new Set();
  for (const [screen, parts] of Object.entries(guide.screens ?? {})) {
    for (const part of parts) {
      if (ids.has(part.id)) say(`part ${part.id} appears twice.`);
      ids.add(part.id);
      if (!targets.includes(part.target)) say(`part ${part.id} of ${screen} points at ${part.target}, which the panel cannot find.`);
      brief('part ' + part.id, part.text);
    }
  }
  for (const stop of guide.stops) {
    if (ids.has(stop.id)) say(`stop ${stop.id} appears twice.`);
    ids.add(stop.id);
    if (!steps.includes(stop.step)) say(`stop ${stop.id} is in no step of the exercise.`);
    if (!targets.includes(stop.target)) say(`stop ${stop.id} points at ${stop.target}, which the panel cannot find.`);
    if (typeof stop.done !== 'function') say(`stop ${stop.id} needs done(products, view, events).`);
    for (const layer of ['see', 'todo', 'showed', 'why']) brief(`stop ${stop.id} ${layer}`, stop[layer]);
    if (stop.yours !== undefined) {
      brief(`stop ${stop.id} yours`, stop.yours);
      if (stop.showMe) say(`stop ${stop.id} is the student’s decision, so Kite offers no Show me.`);
    }
    if (stop.showMe && !targets.includes(stop.showMe.press ?? stop.showMe.focus)) say(`stop ${stop.id}’s Show me names no target the panel can find.`);
    if (stop.showMe) brief(`stop ${stop.id} Show me`, stop.showMe.say);
    if (stop.retry) brief(`stop ${stop.id} retry`, stop.retry.text);
    if (stop.concept && !guide.concepts[stop.concept]) say(`stop ${stop.id} unlocks no known concept ${stop.concept}.`);
    const followUps = stop.followUps ?? [];
    if (followUps.length < 3 || followUps.length > 5) say(`stop ${stop.id} offers ${followUps.length} follow-ups; three to five.`);
    for (const id of followUps) if (!guide.followUps[id]) say(`stop ${stop.id} offers an unknown follow-up ${id}.`);
  }
  for (const [id, concept] of Object.entries(guide.concepts)) {
    const n = sentenceCount(concept.text);
    if (n < 2 || n > 4) say(`the background of ${id} says ${n} sentences; two to four.`);
    if (!/^\/SEBook\//.test(concept.book?.href ?? '')) say(`the background of ${id} needs its SE Book section.`);
    const right = concept.check?.choices?.filter(choice => choice.correct).length;
    if (!concept.check?.prompt || right !== 1) say(`the background of ${id} ends with a question with one right choice.`);
    pictureProblems(`the background of ${id}`, concept.picture, say);
  }
  for (const [id, followUp] of Object.entries(guide.followUps)) {
    if (!followUp.question?.trim()) say(`follow-up ${id} needs its question.`);
    if (!followUp.card && (sentenceCount(followUp.answer) < 2 || sentenceCount(followUp.answer) > 4)) say(`follow-up ${id} answers in two to four sentences.`);
    if (followUp.next && !guide.followUps[followUp.next]) say(`follow-up ${id} leads to an unknown follow-up.`);
    if (followUp.next && guide.followUps[followUp.next]?.next) say(`follow-up ${id} leads further than one more follow-up.`);
    pictureProblems(`follow-up ${id}`, followUp.picture, say);
  }
  return problems;
}

// A picture names its id; its description is the pictures' own (_data/stargazer_concepts.yml, which the stage page and
// the panel read), so it is written once. A description given here is checked as text.
function pictureProblems(where, picture, say) {
  if (picture === undefined) return;
  if (!picture?.id?.trim()) say(where + ' has a picture without an id.');
  if (picture && 'description' in picture && !picture.description?.trim()) say(where + ' has a picture with an empty description.');
}

/** Every line the guide shows, with where it is in the data, for the ledger walk and the recordings test. */
export function guideLines(guide) {
  if (!guide) return [];
  const lines = [];
  const add = (path, text) => { if (typeof text === 'string' && text.trim()) lines.push({ path, text }); };
  add('overview.lead', guide.overview.lead);
  for (const [step, question] of Object.entries(guide.overview.steps)) add('overview.steps.' + step, question);
  guide.problem.forEach(slot => slot.variants.forEach((variant, index) => add(`problem.${slot.id}.${index}`, variant.text)));
  for (const [step, words] of Object.entries(guide.steps)) { add(`steps.${step}.for`, words.for); add(`steps.${step}.gave`, words.gave); }
  for (const parts of Object.values(guide.screens ?? {})) for (const part of parts) add('screens.' + part.id, part.text);
  for (const stop of guide.stops) {
    for (const layer of ['see', 'todo', 'showed', 'why', 'yours']) add(`stops.${stop.id}.${layer}`, stop[layer]);
    add(`stops.${stop.id}.showMe`, stop.showMe?.say);
    add(`stops.${stop.id}.retry`, stop.retry?.text);
  }
  for (const [id, concept] of Object.entries(guide.concepts)) {
    add(`concepts.${id}.name`, concept.name);
    add(`concepts.${id}.book`, concept.book?.label);
    add(`concepts.${id}.text`, concept.text);
    add(`concepts.${id}.picture`, concept.picture?.description);
    add(`concepts.${id}.check`, concept.check.prompt);
    concept.check.choices.forEach((choice, index) => { add(`concepts.${id}.check.${index}`, choice.label); add(`concepts.${id}.check.${index}.feedback`, choice.feedback); });
  }
  for (const [id, followUp] of Object.entries(guide.followUps)) {
    add(`followUps.${id}.question`, followUp.question);
    add(`followUps.${id}.answer`, followUp.answer);
    add(`followUps.${id}.picture`, followUp.picture?.description);
  }
  return lines;
}

/** The follow-ups of every stop up to `stopId` in play order: what a typed question may be answered with there. */
export function reachableFollowUps(guide, stopId) {
  const index = guide.stops.findIndex(stop => stop.id === stopId);
  const upTo = index === -1 ? guide.stops : guide.stops.slice(0, index + 1);
  return [...new Set(upTo.flatMap(stop => stop.followUps ?? []))];
}

const words = text => ' ' + String(text).toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim() + ' ';

/**
 * Kite's answer to a typed question: `{ followUp }`, the id of a follow-up reachable here whose keys the question
 * names (the longest key wins); else `{ none, topic }` with the library's topic (library-dialogue.mjs topicOf), if any,
 * so Kite can point to the handbook and the SE Book without answering for the open question.
 */
export function answerTyped(guide, question, reachable, topic = null) {
  const phrase = words(question);
  const matches = reachable.flatMap(id => (guide.followUps[id]?.keys ?? []).map(key => ({ id, key: words(key) })))
    .filter(({ key }) => key.trim() && phrase.includes(key)).sort((a, b) => b.key.length - a.key.length);
  if (matches.length) return { followUp: matches[0].id };
  return { none: true, topic };
}
