/**
 * The Stargazer voyage as one versioned localStorage entry. A version 1 save, written before the exercises shared
 * one product shape, is migrated; a save from any other version, or one that cannot be read, is discarded.
 */
export const SAVE_KEY = 'stargazer-voyage';
export const SAVE_VERSION = 2;

/**
 * The products of one exercise, each null or empty until the student makes it. Every exercise has the same five
 * steps, so the shape is shared; what differs between exercises lives in keyed maps:
 * - `diagnose.questions[questionId]` and `design.answers[taskId]` hold choice answers `{ choice, correct, tries }`;
 * - `design.controls[controlId]` is a coach control's value as the design has it, and `controlsChosen` the
 *   controls the student has used;
 * - `decide.predictions[columnId]` a predicted table cell `{ choice, correct }`; `decide.tableAnswer` the answer to
 *   the exercise's one question about its table, `{ choice, correct, tries }`.
 * `card.written` is a card part the student typed and `card.ranking` the order of ranked cards (exercises 3 to 5).
 * `design.plans` keeps every committed plan in order, the first included; `design.runs` every stimulus the
 * instrument showed for a recognised design, as `{ optionId, stimulusId }`. `decide.draft` holds the record form
 * while it is incomplete, `decide.record` only a record without problems.
 */
export function emptyProducts() {
  return {
    card: { stimulus: null, measure: null, quality: null, written: null, ranking: null },
    diagnose: { prediction: null, ranBroken: false, questions: {} },
    design: {
      model: null, controls: {}, controlsChosen: [], optionId: null, meetsCard: false, answers: {}, why: null,
      plans: [], runs: [],
    },
    decide: { draft: null, record: null, evidenceRun: null, sheetWritten: false, predictions: {}, tableAnswer: null },
    guard: { brokenLine: null, checks: [], done: false },
  };
}

/** The voyage-wide state beside each exercise's products. */
function emptyVoyageParts() {
  return {
    // The exercise the bridge continues.
    current: 'dead-air',
    // The exercises finished, in the order the student finished them.
    finished: [],
    sheet: [],
    handbook: { arrived: [], unread: [] },
    // Parts of the design console revealed, the whole-Studio toggle and the instructors' counts (design section 22).
    console: { revealed: [], wholeStudio: false, shownAgain: {}, showMe: {} },
    // `{ lesson, due, from, answers: [{ at, choice, correct }] }`, written when an exercise finishes.
    checkIns: [],
    // `{ [exerciseId]: { seen: string[] } }`: earlier decisions called in at that exercise and marked as seen.
    calledIn: {},
    // Kite's guide (guide.mjs emptyGuideRecord): the "Guide me" setting per exercise, the orientation parts seen, the
    // backgrounds opened and skipped, and the counts of Show me, Why?, Background, I know this and follow-ups.
    guide: { setting: {}, seen: [], skipped: [], opened: [], offered: false, streak: 0,
      counts: { showMe: {}, why: {}, background: {}, skip: {}, followUp: {} } },
  };
}

export function emptyVoyage() {
  return {
    version: SAVE_VERSION,
    products: { 'dead-air': emptyProducts() },
    ...emptyVoyageParts(),
    interviews: { 'dead-air': null },
  };
}

/** The products of `exerciseId`, created empty with its interview slot on first use. */
export function ensureProducts(voyage, exerciseId) {
  voyage.products[exerciseId] ??= emptyProducts();
  if (!(exerciseId in voyage.interviews)) voyage.interviews[exerciseId] = null;
  return voyage.products[exerciseId];
}

const isObject = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

// Version 1 kept Dead Air's own answers as named fields. Version 2 keys them by question, task and control.
function migrateProducts({ diagnose = {}, design = {}, ...rest }) {
  const { loopPart = null, blocker = null, ...diagnoseKept } = diagnose;
  const { readiness, readinessChosen, spareHostAnswer = null, ...designKept } = design;
  const questions = Object.fromEntries(Object.entries({ 'loop-part': loopPart, blocker }).filter(([, answer]) => answer));
  return {
    ...rest,
    diagnose: { ...diagnoseKept, questions },
    design: {
      ...designKept,
      controls: readiness ? { readiness } : {},
      controlsChosen: readinessChosen ? ['readiness'] : [],
      answers: spareHostAnswer ? { 'find-spare': spareHostAnswer } : {},
    },
  };
}

/** A version 1 voyage in the version 2 shape, keeping every answer, plan, run, record and sheet entry. */
export function migrateVoyage(v1) {
  const products = Object.fromEntries(Object.entries(v1.products)
    .map(([id, exercise]) => [id, isObject(exercise) ? migrateProducts(exercise) : exercise]));
  return {
    ...emptyVoyageParts(),
    ...v1,
    version: SAVE_VERSION,
    products,
    checkIns: (v1.checkIns ?? []).map(checkIn => ({ answers: [], ...checkIn })),
    // Version 1 knew a finished exercise by the check-ins it wrote.
    finished: [...new Set((v1.checkIns ?? []).map(checkIn => checkIn.from).filter(Boolean))],
  };
}

export function parseVoyage(text) {
  let voyage;
  try {
    voyage = JSON.parse(text);
  } catch {
    return emptyVoyage();
  }
  if (!isObject(voyage) || !isObject(voyage.products)) return emptyVoyage();
  if (voyage.version === 1) voyage = migrateVoyage(voyage);
  if (voyage.version !== SAVE_VERSION) return emptyVoyage();
  return withSlots(voyage);
}

// A save from before a slot existed gets that slot empty, so a step can read it.
function withSlots(voyage) {
  const parts = emptyVoyageParts();
  const hadFinished = Array.isArray(voyage.finished);
  for (const [key, value] of Object.entries(parts)) {
    voyage[key] = isObject(value) && isObject(voyage[key]) ? { ...value, ...voyage[key] } : voyage[key] ?? value;
  }
  voyage.interviews ??= {};
  // A save from before `finished` existed knew a finished exercise by the check-ins it wrote.
  if (!hadFinished) voyage.finished = [...new Set(voyage.checkIns.map(checkIn => checkIn.from).filter(Boolean))];
  const empty = emptyProducts();
  for (const products of Object.values(voyage.products)) {
    if (!isObject(products)) continue;
    for (const [section, slots] of Object.entries(empty)) products[section] = { ...slots, ...products[section] };
  }
  return voyage;
}

// Storage can be disabled or full. The voyage then lives only in memory for this visit. A browser that blocks it
// throws when `localStorage` is merely read, so that happens inside each `try`, not in a default argument.
export function loadVoyage(storage) {
  try {
    return parseVoyage((storage ?? localStorage).getItem(SAVE_KEY));
  } catch {
    return emptyVoyage();
  }
}

export function saveVoyage(voyage, storage) {
  try {
    (storage ?? localStorage).setItem(SAVE_KEY, JSON.stringify(voyage));
  } catch {
    // Keep playing from memory.
  }
}

export function clearVoyage(storage) {
  try {
    (storage ?? localStorage).removeItem(SAVE_KEY);
  } catch {
    // Nothing stored that could be cleared.
  }
}
