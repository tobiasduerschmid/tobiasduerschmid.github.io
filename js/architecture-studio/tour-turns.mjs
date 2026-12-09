/**
 * The student's turn at the end of a guided-tour step, `turn:` in the script: its rules (checkTurn), the scripted
 * changes that finish its task (completeActions), its live checks (turnProgress, read through expectContext), its
 * questions (questionFeedback), the records it is about (recordPaths) and the replay's rules for it (turnRuleFaults).
 *
 * Pure: no DOM, no editor. What a check reads comes in as a `source` (expectContext): the live Studio's (tour-host.mjs)
 * or a scene's (sceneSource, with the engine passed in).
 *
 * A turn is a task with checks, one or more questions, or both:
 *   task: Give Payment its rule.            # the heading
 *   steps: [Select the card Payment., …]    # numbered how-to lines
 *   show: { type: Payment }                 # ringed while the turn is open (a highlight's target)
 *   checks:                                 # each a sentence and an `expect` entry (tour-expect.mjs)
 *     - { say: Payment works for 250 milliseconds., value: design.types.Payment.handlers.0.outcomes.0.durationMs, equals: 250 }
 *   records: ["ComponentType Payment"]      # what the task is about: replaced by the tour's when a check stays open
 *   complete:                               # the task's result: edits as a change has them, run, version, compare
 *     - { replace: "Duration 10 ms;", with: "Duration 250 ms;" }
 *   ask:
 *     - question: …
 *       kind: prediction                    # optional: no mark until the design has run, then `resolved`
 *       options: [{ text, feedback, best: true, resolved }, …]
 */
import { ensure } from './tour-error.mjs';
import { expectFault, evaluateExpectation } from './tour-expect.mjs';
import { openEntry } from './project-versions.mjs';

const isText = value => typeof value === 'string' && value.trim() !== '';
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const turnKeys = ['task', 'steps', 'show', 'checks', 'records', 'complete', 'ask'];
const questionKeys = ['question', 'kind', 'options'];
const optionKeys = ['text', 'feedback', 'best', 'resolved'];

/**
 * The records a turn can be about, `<Kind> <id>`, and where each is in a design (a version, for `Version`): the path of
 * tour-delta.mjs operations below the version's `design`.
 */
const recordPlaces = {
  Requirement: id => ['review', 'requirements', { key: 'id', id }],
  Scenario: id => ['review', 'scenarios', { key: 'id', id }],
  ComponentType: id => ['types', { key: 'id', id }],
  Component: id => ['instances', { key: 'id', id }],
  Allocate: id => ['instances', { key: 'id', id }, 'host'],
  Connector: id => ['connections', { key: 'id', id }],
  Host: id => ['hosts', { key: 'id', id }],
  Workload: id => ['workloads', { key: 'id', id }],
};
const recordPattern = /^(\w+) (\S+)$/;

/**
 * Check a step's `turn` at `where` and fill its defaults (empty lists). `checkTarget(value, where)` checks `show` as a
 * highlight's target and `checkEdit(edit, where)` an edit of `complete` as a change's, so a turn takes the same forms.
 */
export function checkTurn(turn, where, { checkTarget, checkEdit }) {
  ensure(isRecord(turn), where, 'Write a turn as a map with a task, checks or questions.');
  const unknown = Object.keys(turn).find(key => !turnKeys.includes(key));
  ensure(unknown === undefined, where, `Unknown key "${unknown}" in turn; use ${turnKeys.join(', ')}.`);
  const tasked = ['steps', 'show', 'checks', 'records', 'complete'].filter(key => turn[key] !== undefined);
  ensure(isText(turn.task) || (turn.task === undefined && !tasked.length && turn.ask !== undefined), `${where}.task`,
    'Give the turn a task, or only questions under ask.');
  const listOf = (key, check) => {
    if (turn[key] === undefined) return [];
    ensure(Array.isArray(turn[key]) && turn[key].length > 0, `${where}.${key}`, `List the turn's ${key}.`);
    return turn[key].map((item, index) => check(item, `${where}.${key}[${index}]`));
  };
  const steps = listOf('steps', (step, place) => {
    ensure(isText(step), place, 'Write a step as one line of text.');
    return step;
  });
  if (turn.show !== undefined) checkTarget(turn.show, `${where}.show`);
  const checks = listOf('checks', checkOfTurn);
  const records = turn.records ?? [];
  ensure(Array.isArray(records), `${where}.records`, 'List the records the task is about, such as "ComponentType Payment".');
  records.forEach((record, index) => checkRecord(record, `${where}.records[${index}]`));
  const complete = listOf('complete', (entry, place) => checkCompleteEntry(entry, place, checkEdit));
  ensure(!checks.length || complete.length, `${where}.complete`,
    'A turn with checks says how the tour finishes its task, under complete.');
  const ask = listOf('ask', checkQuestion);
  return { ...turn, steps, checks, records, complete, ask };
}

function checkOfTurn(check, place) {
  ensure(isRecord(check) && isText(check.say), `${place}.say`, 'Give each check the sentence the checklist shows, as say.');
  const { say: _say, ...condition } = check;
  const fault = expectFault(condition);
  ensure(fault === undefined, place, fault);
  return check;
}

function checkRecord(record, place) {
  const [, kind] = recordPattern.exec(typeof record === 'string' ? record : '') ?? [];
  const kinds = ['Version', ...Object.keys(recordPlaces)];
  ensure(kinds.includes(kind), place, `Name a record as "<Kind> <id>", with a kind of ${kinds.join(', ')}.`);
}

/** One entry of `complete`: run, compare, version { new, from? } or { open }, or an edit as a change takes it. */
function checkCompleteEntry(entry, place, checkEdit) {
  ensure(isRecord(entry), place, 'Write each entry of complete as a map.');
  if ('run' in entry) ensure(entry.run === 'simulation' && Object.keys(entry).length === 1, place, 'Write a run as run: simulation.');
  else if ('compare' in entry) ensure(entry.compare === 'versions' && Object.keys(entry).length === 1, place, 'Write a comparison as compare: versions.');
  else if ('version' in entry) {
    const { version } = entry;
    const shaped = isRecord(version) && (isText(version.new) ? Object.keys(version).every(key => key === 'new' || (key === 'from' && isText(version.from)))
      : isText(version.open) && Object.keys(version).length === 1);
    ensure(shaped && Object.keys(entry).length === 1, place, 'Write a version as version: { new, from } (from optional) or version: { open }.');
  } else checkEdit(entry, place);
  return entry;
}

function checkQuestion(question, place) {
  ensure(isRecord(question) && isText(question.question), `${place}.question`, 'Write the question as text.');
  const unknown = Object.keys(question).find(key => !questionKeys.includes(key));
  ensure(unknown === undefined, place, `Unknown key "${unknown}" in a question; use ${questionKeys.join(', ')}.`);
  ensure(question.kind === undefined || question.kind === 'prediction', `${place}.kind`, 'The only kind of question is prediction.');
  const { options } = question;
  ensure(Array.isArray(options) && options.length >= 2 && options.length <= 4, `${place}.options`, 'Give a question two to four options.');
  options.forEach((option, index) => {
    const at = `${place}.options[${index}]`;
    ensure(isRecord(option) && isText(option.text), `${at}.text`, 'Write each option as text.');
    const extra = Object.keys(option).find(key => !optionKeys.includes(key));
    ensure(extra === undefined, at, `Unknown key "${extra}" in an option; use ${optionKeys.join(', ')}.`);
    ensure(isText(option.feedback), `${at}.feedback`, 'Give every option feedback that speaks to its reasoning.');
    ensure(option.best === undefined || option.best === true, `${at}.best`, 'Mark the best option with best: true, and no other.');
    if (question.kind === 'prediction') {
      ensure(isText(option.resolved), `${at}.resolved`, 'Give every option of a prediction what the run says to it, as resolved.');
    } else ensure(option.resolved === undefined, `${at}.resolved`, 'Only a prediction has resolved lines.');
  });
  ensure(options.filter(option => option.best).length === 1, `${place}.options`, 'Mark exactly one option best: true.');
  return question;
}

/**
 * `complete` as the actions of a cue (tour-spec.mjs): consecutive edits are one change, so the texts between them need
 * not be designs; `version: { new, from }` opens `from` first.
 */
export function completeActions(complete) {
  const actions = [];
  for (const entry of complete) {
    if (entry.run) actions.push({ run: entry.run });
    else if (entry.compare) actions.push({ compare: entry.compare });
    else if (entry.version?.open) actions.push({ version: { open: entry.version.open } });
    else if (entry.version) {
      if (entry.version.from) actions.push({ version: { open: entry.version.from } });
      actions.push({ version: { new: entry.version.new } });
    } else if (Array.isArray(actions.at(-1)?.change)) actions.at(-1).change.push(entry);
    else actions.push({ change: [entry] });
  }
  return actions;
}

/** The checks of `turn` read in `context` (expectContext): { checks: [{ say, done, message }], allDone }. */
export function turnProgress(turn, context) {
  const checks = turn.checks.map(({ say, ...condition }) => {
    const { ok, message } = evaluateExpectation(condition, context);
    return { say, done: ok, message };
  });
  return { checks, allDone: checks.every(check => check.done) };
}

/** What the status line says when the tour finished the open checks `open` ([{ say }]) itself. */
export const finishedMessage = open => `The tour finished what was still open: ${open.map(check => check.say).join(' ')}`;

/**
 * The answer to option `chosen` of `question`, as the panel shows it: { mark: 'best' | 'other' | null, text }. A
 * prediction has no mark and only the option's feedback until the design has run (`ran`); then it says whether the
 * run supports the answer, and the option's `resolved` line.
 */
export function questionFeedback(question, chosen, ran) {
  const option = question.options[chosen];
  const best = question.options.find(candidate => candidate.best);
  if (question.kind === 'prediction') {
    if (!ran) return { mark: null, text: option.feedback };
    const verdict = option.best ? 'The run supports your answer.' : `The run supports another answer: ${best.text}`;
    return { mark: option.best ? 'best' : 'other', text: `${verdict} ${option.resolved}` };
  }
  return { mark: option.best ? 'best' : 'other', text: `${option.best ? 'Best answer.' : 'Not the best answer.'} ${option.feedback}` };
}

/**
 * Where the records a task is about (`records`) are in a project, as tour-delta.mjs paths: a version as itself, any
 * other record in `open`, the version open at the turn.
 */
export function recordPaths(records, open) {
  return records.map(record => {
    const [, kind, id] = recordPattern.exec(record);
    const version = id => ['versions', { key: 'name', id }];
    return kind === 'Version' ? version(id) : [...version(open), 'design', ...recordPlaces[kind](id)];
  });
}

/**
 * The context an `expect` entry is read in (tour-expect.mjs), from `source`: { project(), runState(), result(),
 * comparison() → { names, settings } | null, cachedRun(design, settings) → result | null, scenarioChecks(design,
 * result) }. The open version's figures are its latest run while it is current; another version's are its run under
 * the comparison's settings when the comparison shows it, else under its own settings.
 */
export function expectContext(source) {
  const project = source.project();
  const versionNamed = name => project.versions.find(version => version.name === name);
  const comparison = source.comparison();
  const runState = source.runState();
  let openResult;
  const ownResult = () => {
    if (openResult === undefined) openResult = runState === 'current' ? source.result() ?? null : null;
    return openResult;
  };
  const resultOf = name => {
    const version = versionNamed(name);
    if (!version) return null;
    if (comparison?.names.includes(name)) return source.cachedRun(version.design, comparison.settings);
    if (name === project.open) return ownResult();
    return source.cachedRun(version.design, version.design.experiment);
  };
  return {
    design: openEntry(project).design,
    project,
    runState,
    compared: comparison?.names ?? null,
    get run() { return ownResult()?.simulated; },
    versionDesign: name => versionNamed(name)?.design,
    versionRun: name => resultOf(name)?.simulated,
    scenarioStatus(id, name) {
      const version = versionNamed(name ?? project.open);
      if (!version) return `in no version named ${name}`;
      const result = name === undefined ? ownResult() : resultOf(name);
      return source.scenarioChecks(version.design, result ?? undefined).find(check => check.id === id)?.status ?? 'not in the design';
    },
  };
}

/** A scene's run state (tour-expect.mjs `runStates`): current while its results are fresh, stale once the open version ran. */
export function sceneRunState(scene) {
  if (scene.fresh) return 'current';
  return scene.ranVersions.includes(scene.project.open) ? 'stale' : 'none';
}

/**
 * The source of a scene's context (expectContext), for the replay: its results are the engine's (`analyze(design)`,
 * `comparisonModel(design, settings)` and `scenarioChecks`), and only where the scene has them: the open version's
 * while they are fresh, and the compared versions' under the comparison's settings.
 */
export function sceneSource(scene, { analyze, comparisonModel, scenarioChecks }) {
  const comparison = scene.compared
    ? { names: scene.compared, settings: scene.project.versions.find(version => version.name === scene.compared[0]).design.experiment }
    : null;
  const analyses = new Map();
  const analysed = design => {
    if (!analyses.has(design)) analyses.set(design, analyze(design));
    return analyses.get(design);
  };
  return {
    project: () => scene.project,
    runState: () => sceneRunState(scene),
    result: () => (scene.fresh ? analysed(openEntry(scene.project).design) : null),
    comparison: () => comparison,
    cachedRun: (design, settings) => (comparison && settings === comparison.settings ? analysed(comparisonModel(design, settings)) : null),
    scenarioChecks,
  };
}

/**
 * The replay's rules for every turn of a checked tour and its scenes (tourScenes): every check holds on the scene
 * after the step (its `complete` applied), and, for a task with checks, at least one fails on the scene before it, so
 * the checks can tell the task undone from done. `contextOf(scene)` gives a scene's context. Returns the faults, as
 * `<step>: <what>`.
 */
export function turnRuleFaults(tour, scenes, contextOf) {
  const faults = [];
  tour.steps.forEach((step, index) => {
    const turn = step.turn;
    if (!turn?.checks.length) return;
    const after = turnProgress(turn, contextOf(scenes[index].after));
    for (const check of after.checks.filter(item => !item.done)) faults.push(`${step.id}: "${check.say}" fails after complete: ${check.message}`);
    if (turnProgress(turn, contextOf(scenes[index].end)).allDone) faults.push(`${step.id}: every check already holds before the task is done`);
  });
  return faults;
}
