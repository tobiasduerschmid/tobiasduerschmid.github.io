// The kinds an exercise chooses from, shared by the step views that build them and the contract that checks them
// (exercise-contract.mjs). A kind outside the built-in list is built by the exercise's own view (`entry.views`).
export const STEP_IDS = Object.freeze(['listen', 'diagnose', 'design', 'decide', 'guard']);

/** How the student completes the scenario card, fading from exercise 1 to 5. */
export const CARD_MODES = Object.freeze(['choose-measure', 'choose-stimulus-and-measure', 'type-and-compare', 'rank-and-write', 'write']);
export const BUILT_IN_CARD_MODES = Object.freeze(['choose-measure']);

/** What the student commits in Design before the instrument reacts. */
export const PLAN_KINDS = Object.freeze(['blanks', 'predict-cells', 'mark-connections', 'predict-buffer', 'free']);
export const BUILT_IN_PLAN_KINDS = Object.freeze(['blanks']);

/** The kind of evidence behind a quality impact table cell. */
export const EVIDENCE = Object.freeze(['measured', 'counted', 'comes due', 'argued']);
