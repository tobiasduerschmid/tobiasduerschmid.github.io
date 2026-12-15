import {indexScenario, evidenceAvailable, turnKinds} from './scenario.mjs';
import {findLast} from './reverse-search.mjs';

const stopWords = new Set(('a an and are at can could did do does for from had has have how i in is it me of on or please tell than that the their them then this to us was we were what when where which who why will with would you your about').split(' '));
function words(text) {
  return (text.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter(w => !stopWords.has(w));
}

// Matching suggests authored questions, never a stakeholder fact or an automatic turn.
export function matchTurns(turns, query) {
  const terms = new Set(words(query));
  if (!terms.size) return [];
  function score(turn) {
    const phrases = [turn.label, ...(turn.keywords ?? [])];
    let best = 0;
    for (const phrase of phrases) {
      const tokens = new Set(words(phrase));
      const hits = [...tokens].filter(t => terms.has(t)).length;
      if (hits) best = Math.max(best, hits + hits / tokens.size);
    }
    return best;
  }
  return turns.map(turn => ({turn, score: score(turn)})).filter(item => item.score > 0)
    .sort((a,b) => b.score - a.score).map(item => item.turn);
}

// A clarification is a question about the answer just given. Any other exchange ends that moment.
function askable(turn, heard, last) {
  return evidenceAvailable(turn.requires ?? [], heard) && !turn.unless?.some(id => heard.has(id)) &&
    (!turn.follows || turn.follows.includes(last));
}

export class Interview {
  constructor(scenario, saved = {}) {
    this.scenario = scenario;
    this.entries = indexScenario(scenario);
    this.history = [];
    this.heard = new Set();
    this.met = new Set();
    this.pins = new Set();
    this.previousFlowTurns = 0;
    this.speaker = scenario.stakeholders[0].id;
    this.notes = '';
    this.notesHtml = '';
    this.debriefAnswers = {};
    if (saved?.version !== 1) return;
    const people = new Set(scenario.stakeholders.map(person => person.id));
    // Older drafts saved the selected person and their questions. A draft made
    // in the briefing only has a prospective first speaker.
    if (Array.isArray(saved.met)) {
      this.met = new Set(saved.met.filter(id => people.has(id)));
    } else if (saved.enteredInterview !== false && people.has(saved.speaker)) {
      this.met.add(saved.speaker);
    }
    // Reconstruct learned evidence in order. A newly authored closing condition
    // can retire a choice today without erasing yesterday's quoted answer.
    const history = Array.isArray(saved.history) ? saved.history : [];
    const oldPrefix = saved.previousFlowTurns ?? history.length;
    for (const [index, id] of history.entries()) {
      const entry = this.entries.get(id);
      if (!entry) continue;
      const oldRequirements = index < oldPrefix ? scenario.previousRequirements?.[id] : undefined;
      const clarifies = entry.turn.follows;
      if (clarifies ? clarifies.some(answer => this.heard.has(answer))
          : evidenceAvailable(entry.turn.requires ?? [], this.heard) ||
            (Array.isArray(oldRequirements) && evidenceAvailable(oldRequirements, this.heard))) {
        this.record(id);
        if (index < oldPrefix) this.previousFlowTurns++;
      }
    }
    for (const id of Array.isArray(saved.pins) ? saved.pins : []) if (this.heard.has(id)) this.pins.add(id);
    if (people.has(saved.speaker)) this.speaker = saved.speaker;
    if (typeof saved.notes === 'string') this.notes = saved.notes;
    if (typeof saved.notesHtml === 'string') this.notesHtml = saved.notesHtml;
    for (const {id} of scenario.debrief ?? []) {
      if (typeof saved.debrief?.[id] === 'string') this.answerDebrief(id, saved.debrief[id]);
    }
  }
  reset() {
    this.history.length = 0;
    this.heard.clear();
    this.met.clear();
    this.pins.clear();
    this.previousFlowTurns = 0;
    this.speaker = this.scenario.stakeholders[0].id;
  }
  unlocked(turn) {
    return askable(turn, this.heard, this.history.at(-1));
  }
  /**
   * The exchanges a learner could reach soonest, nearest first. Asking a question is one step.
   * Turning to another person, whose greeting is the entry without a `turn`, counts as a step and a half. Each
   * round of questions assumes all nearer answers were heard, so none is planned too late.
   */
  upcoming(speaker, limit = 24) {
    const people = [...this.scenario.stakeholders].sort((a, b) => (b.id === speaker) - (a.id === speaker));
    const elsewhere = person => person.id === speaker ? 0 : 1.5;
    const found = people.filter(person => elsewhere(person) && !this.lastReply(person.id))
      .map(person => ({person, turn: null, steps: elsewhere(person)}));
    const reachable = new Set(this.heard);
    const last = this.history.at(-1);
    for (let round = 1; ; round++) {
      const opened = [];
      for (const person of people) {
        for (const turn of person.turns) {
          if (reachable.has(turn.id) || turn.unless?.some(id => this.heard.has(id)) ||
              !evidenceAvailable(turn.requires ?? [], reachable)) continue;
          // A clarification follows its answer directly: the last one given, or one still to come.
          const follows = !turn.follows || turn.follows.includes(last) ||
            turn.follows.some(id => reachable.has(id) && !this.heard.has(id));
          if (follows) opened.push({person, turn, steps: round + elsewhere(person)});
        }
      }
      if (!opened.length) break;
      for (const entry of opened) reachable.add(entry.turn.id);
      found.push(...opened);
    }
    // The current speaker's next questions come before a greeting at the same distance.
    const order = new Map(found.map((entry, index) => [entry, entry.turn ? index : found.length + index]));
    return found.sort((a, b) => a.steps - b.steps || order.get(a) - order.get(b)).slice(0, limit);
  }
  available(speaker) {
    return this.scenario.stakeholders.find(person => person.id === speaker).turns.filter(turn => this.unlocked(turn));
  }
  choices(speaker, {phrase = '', kind = ''} = {}) {
    const eligible = this.available(speaker).filter(turn => !kind || turn.kind === kind);
    const matches = phrase ? matchTurns(eligible, phrase) : eligible;
    const fresh = matches.filter(turn => !this.heard.has(turn.id));
    const asked = matches.filter(turn => this.heard.has(turn.id));
    if (phrase) return [...fresh, ...asked];

    // Put the immediate follow-ups within reach, then offer different moves.
    const last = this.history.at(-1);
    const local = this.lastReply(speaker)?.id;
    const follows = id => fresh.filter(turn => turn.follows?.includes(id) || turn.requires?.flat().includes(id));
    const first = new Set([...follows(last), ...follows(local)]);
    for (const move of turnKinds) {
      const choice = fresh.find(turn => turn.kind === move && !first.has(turn));
      if (choice) first.add(choice);
    }
    return [...new Set([...first, ...fresh]), ...asked];
  }
  /**
   * The question to suggest asking next: the first unasked one in the order `choices` gives, or
   * null. A search orders lines by how well they match, so a search suggests nothing.
   */
  suggestion(speaker, {phrase = '', kind = ''} = {}) {
    if (phrase) return null;
    return this.choices(speaker, {kind}).find(turn => !this.heard.has(turn.id)) ?? null;
  }
  lastReply(speaker) {
    const id = findLast(this.history, id => this.entries.get(id).person.id === speaker);
    return this.entries.get(id)?.turn ?? null;
  }
  meet(speaker) {
    if (this.met.has(speaker)) return false;
    this.met.add(speaker);
    return true;
  }
  record(id) {
    this.history.push(id);
    this.heard.add(id);
    this.met.add(this.entries.get(id).person.id);
  }
  ask(speaker, id) {
    const entry = this.entries.get(id);
    if (entry?.person.id !== speaker || !this.unlocked(entry.turn)) throw new Error('Unavailable question: ' + id);
    this.speaker = speaker;
    this.record(id);
    return entry.turn;
  }
  pin(id) {
    if (!this.heard.has(id)) throw new Error('Hear this reply before pinning it.');
    this.pins.add(id);
  }
  unpin(id) { this.pins.delete(id); }
  covered(goal) {
    return evidenceAvailable(goal.requires, this.pins);
  }
  // The debrief looks back on the whole case, so it waits for an answer from each person.
  uninterviewed() {
    const answered = new Set(this.history.map(id => this.entries.get(id).person.id));
    return this.scenario.stakeholders.filter(person => !answered.has(person.id));
  }
  answerDebrief(id, text) {
    if (!this.scenario.debrief?.some(item => item.id === id)) throw new Error('Unknown debrief question: ' + id);
    if (text.trim()) this.debriefAnswers[id] = text;
    else delete this.debriefAnswers[id];
  }
  leads() {
    return [...this.entries.values()].filter(({person, turn}) =>
      !this.heard.has(turn.id) && this.unlocked(turn) &&
      turn.requires?.flat().some(id => this.heard.has(id) && this.entries.get(id).person.id !== person.id));
  }
  snapshot() {
    const snapshot = {version:1, speaker:this.speaker, met:[...this.met], history:[...this.history], pins:[...this.pins], notes:this.notes};
    if (this.notesHtml) snapshot.notesHtml = this.notesHtml;
    if (this.scenario.previousRequirements) snapshot.previousFlowTurns = this.previousFlowTurns;
    if (Object.keys(this.debriefAnswers).length) snapshot.debrief = {...this.debriefAnswers};
    return snapshot;
  }
  notebookSections() {
    const quotes = [...this.pins].map(id => {
      const {person, turn} = this.entries.get(id);
      return person.name + ' (' + person.role + ')\n' + turn.label + '\n“' + (turn.evidence || turn.reply) + '”';
    });
    const debrief = (this.scenario.debrief ?? []).map(item => item.question + '\n' + (this.debriefAnswers[item.id] ?? ''));
    return {
      before: [this.scenario.title, 'Interview notebook', ...quotes, 'My requirements and open questions'],
      after: debrief.length ? ['Debrief', ...debrief] : [],
    };
  }
  notebookText() {
    const {before, after} = this.notebookSections();
    return [...before, this.notes, ...after].join('\n\n');
  }
}
