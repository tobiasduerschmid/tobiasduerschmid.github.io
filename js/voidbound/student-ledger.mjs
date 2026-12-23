/**
 * The student's ledger (design section 23): what a student knows at each moment of an exercise, and the walk that
 * checks every line on screen against it. Pure; an exercise's ledger is data (exercises/<id>-ledger.mjs):
 *
 *   ledger = {
 *     vocabulary: [{ id, pattern: RegExp, by }],     // a word a line may use only once moment `by` introduced it
 *     facts:      [{ id, kind: 'told'|'seen'|'done', by, text }],   // what a question can need
 *     findings:   [{ id, pattern: RegExp, by }],     // what the student finds out at `by`; no earlier line says it
 *     moments:    [{ id, where, speaker?, recorded?, question?, needs?: factId[], text(src) → string[] }],  // in order
 *     recordedBreaks: [{ moment, rule, why }],       // recorded lines that break a rule, listed for re-recording
 *     offScreen:  [{ text, why }],                   // content strings the student never reads as a line
 *     worthFindingOut: { listen, diagnose, design, decide, guard },   // one sentence per step (rule 7)
 *     sources() → Promise<src>,                      // the words on screen, built from the game's own modules
 *   }
 *
 * `by` is a moment id, 'opening' (the opening film) or 'carried' (an earlier exercise's ledger holds it).
 */

const STEPS = ['listen', 'diagnose', 'design', 'decide', 'guard'];

/** What the ledgers of every earlier exercise hold at their end, which the next exercise starts with. */
export function carriedLedger(earlier) {
  // A ledger may carry more than it walks (`carries`): an exercise rebuilt in parts hands on what its earlier version
  // taught until its new parts teach it.
  const all = earlier.flatMap(ledger => [ledger, ...(ledger.carries ? [ledger.carries] : [])]);
  return {
    terms: new Set(all.flatMap(ledger => ledger.vocabulary.map(item => item.id))),
    facts: new Map(all.flatMap(ledger => ledger.facts.map(fact => [fact.id, fact]))),
  };
}

const nothingCarried = () => ({ terms: new Set(), facts: new Map() });

function order(ledger) {
  return new Map([['opening', -1], ['carried', -1], ...ledger.moments.map((moment, index) => [moment.id, index])]);
}

/** Problems with the ledger itself, before any line is walked: in words, empty when sound. */
export function ledgerProblems(ledger, carried = nothingCarried()) {
  const problems = [];
  const ids = ledger.moments.map(moment => moment.id);
  const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
  for (const id of new Set(duplicates)) problems.push(`moment ${id} appears more than once`);
  for (const item of [...ledger.vocabulary, ...ledger.facts, ...ledger.findings]) {
    if (item.by === 'carried' && !(carried.terms.has(item.id) || carried.facts.has(item.id))) problems.push(`${item.id} is carried, but no earlier exercise holds it`);
    else if (item.by !== 'opening' && item.by !== 'carried' && !ids.includes(item.by)) problems.push(`${item.id} arrives at ${item.by}, which is no moment`);
  }
  for (const entry of ledger.recordedBreaks ?? []) {
    if (!ledger.moments.find(moment => moment.id === entry.moment)?.recorded) problems.push(`${entry.moment} is listed as a recorded break but is no recorded line`);
  }
  // A board's ledger names its phases (`units`) instead of the five steps.
  for (const step of ledger.units ?? STEPS) if (!ledger.worthFindingOut?.[step]?.trim()) problems.push(`the ${step} step names nothing worth finding out`);
  return problems;
}

/**
 * Every rule a line breaks, walking the ledger in order: `{ moment, rule, recorded }`. A line uses a word before the
 * moment that introduces it, gives away a finding before its moment, or asks a question before what it needs has
 * arrived (a fact that arrives at the question's own moment makes it a look-up); a question must name what it needs.
 */
export function walkProblems(ledger, src, carried = nothingCarried()) {
  const at = order(ledger);
  const problems = [];
  ledger.moments.forEach((moment, index) => {
    const text = moment.text(src).join('\n');
    const say = rule => problems.push({ moment: moment.id, rule, recorded: Boolean(moment.recorded) });
    for (const word of ledger.vocabulary) if (at.get(word.by) > index && word.pattern.test(text)) say('uses ' + word.id + ' before ' + word.by);
    for (const finding of ledger.findings) if (at.get(finding.by) > index && finding.pattern.test(text)) say('gives away ' + finding.id);
    for (const need of moment.needs ?? []) {
      const fact = ledger.facts.find(item => item.id === need) ?? carried.facts.get(need);
      if (!fact) say('needs unknown fact ' + need);
      else if (!carried.facts.has(need) && at.get(fact.by) >= index) say('asks before ' + need + ' (' + fact.by + ')');
    }
    if (moment.question && !moment.needs?.length) say('is a question that names nothing it needs');
  });
  return problems;
}

/** The four things the student holds at `momentId`: terms, what they were told, have seen and have done. */
export function ledgerAt(ledger, momentId, carried = nothingCarried()) {
  const at = order(ledger);
  const index = at.get(momentId);
  const held = item => at.get(item.by) <= index;
  const facts = [...carried.facts.values(), ...ledger.facts.filter(held)];
  const ofKind = kind => facts.filter(fact => fact.kind === kind).map(fact => fact.text);
  return {
    terms: [...carried.terms, ...ledger.vocabulary.filter(held).map(item => item.id)],
    told: ofKind('told'), seen: ofKind('seen'), done: ofKind('done'),
  };
}

const wordCount = text => text.trim().split(/\s+/).length;

/**
 * Every string of three words or more in an exercise's content, with its dotted path. A function is called with
 * the exercise's `sampleWords`, so the texts it builds are read too; a function that throws on them is skipped.
 */
export function textRefs(content) {
  const refs = [];
  const seen = new Set();
  const visit = (value, path) => {
    if (typeof value === 'string') {
      // A text a function could not build from the sample words is no line.
      if (wordCount(value) >= 3 && !/undefined|\[object Object\]/.test(value)) refs.push({ path, text: value });
      return;
    }
    if (typeof value === 'function') {
      let built;
      try {
        built = value(content.sampleWords ?? {});
      } catch {
        return;
      }
      return visit(built, path + '()');
    }
    if (!value || typeof value !== 'object' || seen.has(value) || value instanceof RegExp) return;
    seen.add(value);
    for (const [key, item] of Object.entries(value)) visit(item, path ? path + '.' + key : key);
  };
  visit(content, '');
  return refs;
}

/**
 * The content's texts that no moment of the walk shows and the ledger does not list as off screen: each a line the
 * student would read that no rule has checked. Empty when every text is walked.
 */
export function unwalkedTexts(content, ledger, src) {
  const walked = ledger.moments.flatMap(moment => moment.text(src)).join('\n');
  const offScreen = new Set((ledger.offScreen ?? []).map(item => item.text));
  return textRefs(content).filter(({ text }) => !walked.includes(text) && !offScreen.has(text)).map(ref => ref.path);
}
