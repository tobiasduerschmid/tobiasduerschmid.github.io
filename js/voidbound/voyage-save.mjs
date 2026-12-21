/**
 * The Stargazer voyage as one versioned localStorage entry. A save from
 * another version, or one that cannot be read, is discarded: the game was
 * never published with a save, so there is nothing older to migrate.
 */
export const SAVE_KEY = 'stargazer-voyage';
export const SAVE_VERSION = 1;

/** The products of one exercise, each null or empty until the student makes it. */
export function emptyProducts() {
  return {
    card: { stimulus: null, quality: null },
    diagnose: { prediction: null, ranBroken: false, loopPart: null, blocker: null },
    design: { model: null, readiness: 'passive', readinessChosen: false, optionId: null, meetsCard: false, spareHostAnswer: null, why: null },
    // `draft` holds the record form while it is incomplete; `record` only a record without problems.
    decide: { tableAnswer: null, draft: null, record: null, sheetWritten: false },
    guard: { brokenLine: null, checks: [], done: false },
  };
}

export function emptyVoyage() {
  return {
    version: SAVE_VERSION,
    products: { 'dead-air': emptyProducts() },
    sheet: [],
    handbook: { arrived: [], unread: [] },
    checkIns: [],
    interviews: { 'dead-air': null },
  };
}

export function parseVoyage(text) {
  let voyage;
  try {
    voyage = JSON.parse(text);
  } catch {
    return emptyVoyage();
  }
  if (voyage?.version !== SAVE_VERSION || typeof voyage.products !== 'object' || !voyage.products) return emptyVoyage();
  return voyage;
}

// Storage can be disabled or full. The voyage then lives only in memory for this visit.
export function loadVoyage(storage = globalThis.localStorage) {
  try {
    return parseVoyage(storage.getItem(SAVE_KEY));
  } catch {
    return emptyVoyage();
  }
}

export function saveVoyage(voyage, storage = globalThis.localStorage) {
  try {
    storage.setItem(SAVE_KEY, JSON.stringify(voyage));
  } catch {
    // Keep playing from memory.
  }
}

export function clearVoyage(storage = globalThis.localStorage) {
  try {
    storage.removeItem(SAVE_KEY);
  } catch {
    // Nothing stored that could be cleared.
  }
}
