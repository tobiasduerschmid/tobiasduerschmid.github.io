/**
 * What an exercise entry must supply to plug into the shared five-step loop, checked without a browser. Each
 * problem is one sentence naming the exercise and the missing or malformed part. The contract in words, item by
 * item, is "Contract as built" in docs/superpowers/plans/2026-12-21-stargazer-exercises-2-to-5.md; the item
 * numbers below are that section's.
 *
 * contractProblems(entry, entries) → string[]   (`entries`: every registered entry, in play order)
 */
import { analyzeArchitecture, validateArchitecture } from '../architecture-studio/analysis.mjs';
import { boardEntryProblems, boardProblems } from './board-model.mjs';
import { revealProblems } from './scaffold.mjs';
import { GUIDE_TARGETS, guideProblems } from './guide.mjs';
import { placeProblems } from './place-model.mjs';
import { BUILT_IN_CARD_MODES, BUILT_IN_PLAN_KINDS, CARD_MODES, EVIDENCE, PLAN_KINDS, STEP_IDS } from './exercise-kinds.mjs';
const RECORD_LINE_IDS = ['scenario', 'decision', 'mechanism', 'alternatives'];

const isText = value => typeof value === 'string' && value.trim().length > 0;
const isFunction = value => typeof value === 'function';
const isList = value => Array.isArray(value);

/** Checks one choice question: a prompt, unique choice ids, labels, feedback for every choice, one right choice. */
function questionProblems(question, name, say, { oneRight = true } = {}) {
  if (!question || !isText(question.prompt) || !isList(question.choices) || !question.choices.length) {
    return say(`${name} must be a question with a prompt and choices.`);
  }
  const ids = question.choices.map(choice => choice.id);
  if (new Set(ids).size !== ids.length) say(`${name} must have unique choice ids.`);
  for (const choice of question.choices) {
    if (!isText(choice.label)) say(`${name} choice ${choice.id} must have a label.`);
    if (!isText(choice.feedback)) say(`${name} choice ${choice.id} must have feedback.`);
  }
  if (oneRight && question.choices.filter(choice => choice.correct).length !== 1) say(`${name} must have exactly one correct choice.`);
}

function contentProblems(entry, say) {
  const c = entry.content;
  // An exercise with places shows them instead of the step views, so what only those views read is not asked for.
  const placed = c.places !== undefined;
  // 1. Header
  for (const field of ['id', 'title', 'objective']) if (!isText(c[field])) say(`content.${field} must be text.`);
  if (!Number.isInteger(c.number) || c.number < 1) say('content.number must be the exercise’s number, from 1.');
  if (!Number.isInteger(c.missionIndex) || c.missionIndex < 0) say('content.missionIndex must name the old mission it replaces, from 0.');
  if (!isText(c.style) && !(isList(c.style) && c.style.every(isText))) say('content.style must be a Studio style profile id or a list of them.');
  if (!c.sampleWords || typeof c.sampleWords !== 'object') say('content.sampleWords must hold the words that fill its text-building functions.');
  if (!placed) for (const field of ['listenIntro', 'diagnoseIntro', 'designIntro', 'decideIntro']) if (!isText(c.words?.[field])) say(`content.words.${field} must be text.`);

  // 3. Card, 24. card mode
  const card = c.card ?? {};
  if (!CARD_MODES.includes(card.mode)) say(`card.mode must be one of ${CARD_MODES.join(', ')}.`);
  else if (!BUILT_IN_CARD_MODES.includes(card.mode) && !isFunction(entry.views?.card)) say(`card mode ${card.mode} needs views.card, the card the exercise builds.`);
  if (!isText(card.statement)) say('card.statement must be text.');
  if (!isList(card.given) || !['source', 'environment'].every(id => card.given.some(part => part.id === id && isText(part.text)))) {
    say('card.given must give the source and the environment.');
  }
  if (BUILT_IN_CARD_MODES.includes(card.mode)) {
    if (!placed && !Number.isInteger(card.quotesNeeded) || card.quotesNeeded < 1) say('card.quotesNeeded must be at least 1.');
    const partIds = (card.parts ?? []).map(part => part.id);
    if (!placed && ['stimulus', 'artifact', 'response', 'measure'].some(id => !partIds.includes(id))) say('card.parts must have the stimulus, artifact, response and measure.');
    for (const part of placed ? [] : card.parts ?? []) {
      for (const field of ['label', 'smell', 'ask', 'quotes']) if (!isText(part[field])) say(`card part ${part.id} must have ${field}.`);
      if (!isText(part.text) && !part.chosenBy) say(`card part ${part.id} must have text or be chosen.`);
    }
    for (const name of ['stimulus', 'measure', 'quality']) questionProblems(card[name], 'card.' + name, say);
  }

  // 4. Diagnose
  const d = c.diagnose ?? {};
  questionProblems(d.prediction, 'diagnose.prediction', say);
  const run = d.run ?? {};
  if (!isText(run.id) || !isText(run.label) || !isText(run.regionLabel)) say('diagnose.run must have an id, a label and a regionLabel.');
  if (!(c.stimuli ?? []).some(stimulus => stimulus.id === run.stimulusId)) say('diagnose.run.stimulusId must be one of content.stimuli.');
  if (!(c.options ?? []).some(option => option.id === run.optionId)) say('diagnose.run.optionId must be one of content.options.');
  if (!isList(d.questions) || !d.questions.length) say('diagnose.questions must ask at least one question, the last naming the blocker.');
  for (const question of d.questions ?? []) questionProblems(question, 'diagnose question ' + question.id, say);

  // 5. Stimuli
  if (!isList(c.stimuli) || !c.stimuli.some(stimulus => !stimulus.further)) say('content.stimuli must list the card’s stimuli.');
  for (const stimulus of c.stimuli ?? []) if (!isText(stimulus.id) || !isText(stimulus.label)) say('every stimulus must have an id and a label.');

  // 6. Design, 25. plan, 29. no coach
  const design = c.design ?? {};
  for (const task of design.tasks ?? []) {
    if (!isText(task.id) || !isText(task.text) || !isText(task.now) || !isFunction(task.done)) say(`design task ${task.id} must have an id, text, now and done.`);
  }
  if (!isList(design.tasks) || !design.tasks.length) say('design.tasks must list the coach’s tasks.');
  for (const control of design.controls ?? []) questionProblems({ ...control, choices: control.choices.map(choice => ({ feedback: '-', ...choice })) }, 'design control ' + control.id, say, { oneRight: false });
  if (design.controls?.length && (!isFunction(entry.design?.controlValues) || !isFunction(entry.design?.applyControl))) {
    say('design.controls need design.controlValues and design.applyControl.');
  }
  if (!isList(design.simpleControls)) say('design.simpleControls must list the simple controls, one radio group each.');
  for (const control of design.simpleControls ?? []) if (!isText(control.legend) || !isList(control.choices)) say(`simple control ${control.id} must have a legend and choices.`);
  if (design.stuck !== null) {
    const { stuck } = design;
    if (!stuck || !isText(stuck.hint) || !isText(stuck.card) || !isText(stuck.showMeLabel) || typeof stuck.showMe !== 'object') {
      say('design.stuck must give a hint, a card, a Show me label and Show me actions, or be null for no coach.');
    }
  }
  questionProblems(design.why, 'design.why', say);
  const plan = design.plan ?? {};
  if (!PLAN_KINDS.includes(plan.kind)) say(`design.plan.kind must be one of ${PLAN_KINDS.join(', ')}.`);
  else if (!placed && !BUILT_IN_PLAN_KINDS.includes(plan.kind) && !isFunction(entry.views?.plan)) say(`plan kind ${plan.kind} needs views.plan, the plan form the exercise builds.`);
  if (!isText(plan.title) || !isFunction(plan.sentence) || !isText(plan.reviseLabel)) say('design.plan must have a title, a sentence(plan) and a reviseLabel.');
  if (plan.kind === 'blanks' && (!isList(plan.blanks) || !plan.blanks.length || !isText(plan.commitLabel) || !isText(plan.reviseLabel) || !isText(plan.missing) || !isText(plan.committed))) {
    say('a blanks plan must have blanks, commitLabel, reviseLabel, missing and committed.');
  }

  // 7. Options
  if (!isList(c.options) || c.options.length < 2) say('content.options must list the named options in table order.');

  // 8. Table, 27. further tables
  for (const column of c.table?.columns ?? []) {
    if (!isText(column.id) || !isText(column.quality) || !isText(column.scenario) || !isFunction(column.cell)) say(`table column ${column.id} must have an id, quality, scenario and cell.`);
    if (!EVIDENCE.includes(column.evidence)) say(`table column ${column.id} evidence must be one of ${EVIDENCE.join(', ')}.`);
    if (column.predict && (!isList(column.predict.choices) || !isFunction(column.predict.correct))) say(`table column ${column.id} predict must have choices and correct(optionId).`);
  }
  if (!c.table?.columns?.length) say('table.columns must list the quality columns.');
  for (const table of c.tables ?? []) if (!isText(table.caption) || !isFunction(table.build)) say('every further table must have a caption and build(entry, products).');
  if (c.table?.question) questionProblems(c.table.question, 'table.question', say);

  // 9. Record, 26. record fields
  const record = c.record ?? {};
  if (!isText(record.title) || !isText(record.mechanism)) say('record must have a title and a mechanism.');
  if (record.cost && (!isText(record.cost.label) || !isText(record.cost.placeholder) || (record.cost.askForNumber !== undefined && !isText(record.cost.askForNumber)))) {
    say('record.cost needs a label, a placeholder and text for any number prompt.');
  }
  if (record.evidence && (!isText(record.evidence.prompt) || !isText(record.evidence.right) || !isFunction(record.evidence.wrong))) say('record.evidence must have a prompt, right and wrong(label).');
  if (record.evidence && (c.stimuli ?? []).some(stimulus => stimulus.cannotFail) && !isText(record.evidence.cannotFail)) {
    say('record.evidence.cannotFail must say why a run every design passes could not have proved the decision wrong.');
  }
  for (const field of record.fields ?? []) {
    if (!isText(field.id) || !isText(field.label) || !isText(field.placeholder) || !isFunction(field.problems)) say(`record field ${field.id} must have an id, a label, a placeholder and problems(value, products).`);
  }
  if (!record.cost && !record.fields?.length) say('record must ask the student to write something: record.cost or record.fields.');
  if (record.revisitLegend && (!isList(c.revisit) || !c.revisit.length)) say('record.revisitLegend needs content.revisit.');
  for (const item of c.revisit ?? []) {
    if (!isText(item.id) || !isText(item.label) || !EVIDENCE.includes(item.evidence) || !isFunction(item.survives)) say(`revisit ${item.id} must have an id, a label, its evidence and survives(optionId).`);
  }

  // 10. Guard
  guardProblems(c, say);

  // 11. Steps
  if (!isList(c.steps) || c.steps.map(step => step.id).join() !== STEP_IDS.join()) {
    say('content.steps must have the ids listen, diagnose, design, decide and guard, in that order.');
  }
  for (const step of c.steps ?? []) if (!isText(step.label) || !isFunction(step.done) || !isFunction(step.next)) say(`step ${step.id} must have a label, done and next.`);
  if (!isText(c.finished?.text) || !isText(c.finished?.where)) say('content.finished must have text and where.');
  if (!isList(c.questions) || !c.questions.every(isList)) say('content.questions must list each question as a path into the products.');

  // 12. Handbook
  const handbook = c.handbook ?? {};
  if (!handbook.arrivals || !isList(handbook.arrivals.afterDiagnose) || !handbook.arrivals.afterDiagnose.length) say('handbook.arrivals.afterDiagnose must name the card that arrives after Diagnose.');
  if (!isList(handbook.needed) || handbook.needed.length > 4) say('handbook.needed must list at most four cards.');
  if (!isList(handbook.movedLessons)) say('handbook.movedLessons must list the library lessons its cards replace.');
  for (const item of handbook.cards ?? []) {
    for (const field of ['id', 'term', 'definition', 'example', 'costs', 'book']) if (!isText(item[field])) say(`handbook card ${item.id} must have ${field}.`);
    if (!isList(item.usedBy)) say(`handbook card ${item.id} must have usedBy.`);
  }
  if (handbook.variation && (!isText(handbook.variation.text) || !Number.isInteger(handbook.variation.drill))) say('handbook.variation must have text and a drill.');

  // 13. Check-ins, 28. own checks
  if (!isList(c.checkInsOnFinish) || !c.checkInsOnFinish.every(item => isText(item.lesson) && isText(item.due))) say('checkInsOnFinish must list { lesson, due }.');
  if (c.checkIns && (!isText(c.checkIns.askedBy) || typeof c.checkIns.framing !== 'object')) say('checkIns must have askedBy and framing.');
  for (const check of c.checks ?? []) {
    if (!isText(check.id)) say('every own check must have an id.');
    else questionProblems({ prompt: check.prompt, choices: (check.choices ?? []).map((choice, index) => ({ id: String(index), ...choice, label: choice.label ?? choice.text })) }, 'check ' + check.id, say);
  }

  // 14. Called in
  for (const item of c.calledIn ?? []) {
    if (!Number.isInteger(item.at) || !isText(item.stimulusId) || !isText(item.label) || !isFunction(item.sentence) || !isFunction(item.entry)) {
      say('every calledIn item must have at, stimulusId, label, sentence and entry.');
    }
  }

  // 16. Studio
  if (c.studio && c.studio.startView !== undefined && !isText(c.studio.startView)) say('studio.startView must name a Studio view.');

  // 31. Payoff
  if (c.payoff && (!isFunction(c.payoff.shownWhen) || !isText(c.payoff.speaker) || !isText(c.payoff.text) || c.payoff.unrecorded !== true)) {
    say('payoff must have shownWhen(products), a speaker, text and unrecorded: true.');
  }

  // 32. Kite's guide, optional (guide.mjs): stops with a condition, a target and the three layers; no Show me on a
  // decision; a picture always with its description.
  // With places, Kite's stops point at the things of the places, which the place view marks with data-thing.
  const targets = [...GUIDE_TARGETS, ...(c.places ?? []).flatMap(place => place.things.map(thing => thing.id))];
  for (const problem of guideProblems(c, targets)) say(problem.replace(/^\S+ guide: /, 'guide: '));

  // 33. Places, optional (place-model.mjs; item 32 of the adventure plan, numbered 33 here after the guide): five places, one per step, whose things each open something, with short
  // arrivals, objectives and Kite lines, and every crew line recorded or marked unrecorded.
  for (const problem of placeProblems(c, entry)) say(problem);

  // 34. A board, optional (board-model.mjs; design section 25): one screen instead of places or the built-in steps.
  // Its stops are counted with a run of every stimulus in the Studio's engine, the student having pointed at nothing.
  if (c.board) {
    const sample = { picked: null };
    if (typeof entry.board?.prepare === 'function' && typeof entry.board?.read === 'function' && typeof entry.board?.design === 'function') {
      for (const id of Object.keys(c.board.stimuli ?? {})) {
        const model = entry.board.prepare(entry.board.design(), id);
        sample[id] = entry.board.read(analyzeArchitecture(model), model, id);
      }
    }
    for (const problem of [...boardProblems(c, { sample, extraActs: Object.keys(entry.board?.acts ?? {}) }), ...boardEntryProblems(entry)]) {
      say(problem.replace(/^\S+ board: /, 'board: '));
    }
  }
}

function guardProblems(c, say) {
  const g = c.guard ?? {};
  if (!isText(isFunction(g.checkQuestion) ? g.checkQuestion() : g.checkQuestion)) say('guard.checkQuestion must supply a question.');
  for (const field of ['chooseAnother', 'repairLabel', 'diffUnavailable']) if (!isText(g[field])) say(`guard.${field} must be text.`);
  for (const field of ['patchText', 'checks', 'weakPassed', 'rightFailed', 'correction', 'missedStimulus', 'repairPassed']) {
    if (!isFunction(g[field])) say(`guard.${field} must be a function of the Guard words.`);
  }
  if (!isFunction(g.checks)) return;
  const checks = g.checks(c.sampleWords ?? {});
  if (checks.filter(check => check.right).length !== 1) say('guard.checks must have exactly one right check.');
  for (const check of checks) {
    if (!isText(check.id) || !isText(check.label)) say('every Guard check must have an id and a label.');
    if (!g.brokenLine && !isText(check.prediction)) say(`Guard check ${check.id} must predict a result.`);
    if (!isFunction(check.run) && !isText(check.stimulusId) && !isList(check.stimulusIds)) say(`Guard check ${check.id} must run a stimulus, stimuli, or run(design, entry, controls).`);
  }
  if (!g.brokenLine) return;
  const lines = [...RECORD_LINE_IDS, ...(c.record?.cost ? ['costs'] : []), ...(c.record?.evidence ? ['evidence'] : []),
    ...(c.record?.revisitLegend ? ['revisit'] : []), ...(c.record?.fields ?? []).map(field => field.id)];
  const feedback = g.brokenLine?.feedback ?? {};
  if (!isText(g.brokenLine?.prompt) || !lines.includes(g.brokenLine?.correct)) say('guard.brokenLine must have a prompt and name a record line as correct.');
  for (const line of lines) if (!isText(feedback[line])) say(`guard.brokenLine.feedback must answer the record line ${line}.`);
}

function entryProblems(entry, say) {
  const { content: c, design, measuring, instrument } = entry;
  // 2. Scenario
  if (!isFunction(entry.scenario)) say('scenario(crewScenario) must be a function.');
  // 17 to 20. The architecture
  for (const field of ['startingDesign', 'recognise', 'normalize', 'kitePatch', 'guardedDesigns', 'simpleValues', 'applySimple']) {
    if (!isFunction(design?.[field])) say(`design.${field} must be a function.`);
  }
  // 21. Measuring; 22. instrument; 23. ship log; 30. ledger
  for (const field of ['measure', 'measureAll', 'meetsCard', 'meetsMeasure']) if (!isFunction(measuring?.[field])) say(`measuring.${field} must be a function.`);
  if (!isText(instrument?.label) || !isFunction(instrument?.readout) || !isFunction(instrument?.mount)) say('instrument must have a label, readout(measurement, design) and mount(container).');
  for (const field of ['guardWords', 'logEntry', 'loadLedger']) if (!isFunction(entry[field])) say(`${field} must be a function.`);
  if (!isList(design?.options) || !isFunction(design?.startingDesign) || !isFunction(design?.recognise) || !isFunction(measuring?.measureAll)) return;

  const ids = (c.options ?? []).map(option => option.id);
  if (design.options.map(option => option.id).join() !== ids.join()) say('design.options must build the content’s options, with the same ids in the same order.');
  const start = design.startingDesign();
  const invalid = validateArchitecture(start, { forRun: true });
  if (invalid.length) say(`startingDesign() must validate for a run: ${invalid.map(item => item.message ?? item).join('; ')}`);
  for (const option of design.options) {
    const built = option.build(design.startingDesign());
    const recognised = design.recognise(built).optionId;
    if (recognised !== option.id) say(`option ${option.id} must be recognised as itself, not ${recognised}.`);
    const contentOption = c.options?.find(item => item.id === option.id);
    if (isFunction(measuring.meetsCard) && measuring.meetsCard(measuring.measureAll(built)) && !isText(contentOption?.decision)) {
      say(`option ${option.id} meets the card and needs a decision.`);
    }
  }
}

/** Every way `entry` breaks the contract, in words; empty when it meets it. */
export function contractProblems(entry, entries = [entry]) {
  const id = entry?.content?.id ?? 'an exercise';
  const problems = [];
  const say = text => problems.push(`${id}: ${text}`);
  if (!entry?.content) return [`${id}: content must be the exercise’s teaching data.`];
  contentProblems(entry, say);
  entryProblems(entry, say);
  // 15. Console reveals, over the game so far: a part is revealed once in the whole game.
  const upTo = entries.slice(0, entries.indexOf(entry) + 1);
  const contents = (upTo.length ? upTo : [entry]).map(item => item.content);
  const own = new Set((entry.content.console?.reveals ?? []).map(reveal => reveal.id));
  if (!isList(entry.content.console?.visibleAtStart) || !isList(entry.content.console?.reveals)) say('console must have visibleAtStart and reveals.');
  else for (const problem of revealProblems(contents)) if (own.has(problem.split(':')[0])) say(problem + '.');
  return problems;
}
