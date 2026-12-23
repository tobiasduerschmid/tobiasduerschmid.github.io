/**
 * Where each thing Kite's guide points at is in the exercise room, found by what the step views already render
 * (ids, roles, the `data-question` of a choice question, a button's words), never by markup the views add for the
 * guide, so Kite's panel stays independent of the step views. One finder per id of guide.mjs GUIDE_TARGETS; a
 * finder takes the room and returns the element, or null while it is not on screen.
 */
const shown = element => (element && !element.closest('[hidden]') && element.getClientRects().length ? element : null);
const question = (room, suffix) => shown([...room.querySelectorAll('[data-question]')].find(set => set.dataset.question.endsWith(suffix)) ?? null);
const buttonNamed = (room, pattern) => shown([...room.querySelectorAll('[data-step-body] button, #exercise-coach button')]
  .find(control => pattern.test(control.textContent.trim())) ?? null);
const groupNamed = (room, legend) => shown([...room.querySelectorAll('fieldset')]
  .find(set => set.querySelector('legend')?.textContent.trim() === legend) ?? null);

export const targetFinders = Object.freeze({
  now: room => shown(room.querySelector('#exercise-now')),
  rail: room => shown(room.querySelector('#exercise-steps')),
  continue: room => shown(room.querySelector('#exercise-continue')),
  handbook: room => shown(room.querySelector('[data-handbook]')),
  sheet: room => shown(room.querySelector('[data-sheet]')),
  bridge: room => shown(room.querySelector('[data-bridge]')),
  'crew-interviews': room => buttonNamed(room, /^Crew interviews$/),
  stimulus: room => question(room, 'card-stimulus'),
  measure: room => question(room, 'card-measure'),
  quality: room => question(room, 'card-quality'),
  prediction: room => question(room, 'diagnose-prediction'),
  'run-broken': room => buttonNamed(room, /^Run (the|it)/),
  instrument: room => shown(room.querySelector('[data-step-body] .exercise-run')) ?? shown(room.querySelector('#exercise-instrument'))
    ?? shown(room.querySelector('[data-step-body] :is(.breaker-instrument, .place-instrument)')),
  'loop-part': room => question(room, 'diagnose-loop-part'),
  blocker: room => question(room, 'diagnose-blocker'),
  studio: room => shown(room.querySelector('.exercise-frame:not([hidden])')),
  plan: room => shown(room.querySelector('.design-plan')),
  // The spare's rail: the simple control while it is shown, else the Studio frame where the tactic's row is.
  'spare-rail': room => groupNamed(room, 'The spare runs on') ?? shown(room.querySelector('.exercise-frame:not([hidden])')),
  readiness: room => shown(room.querySelector('#exercise-coach input[name$="-readiness"]')?.closest('fieldset') ?? null),
  'rail-cuts': room => shown(room.querySelector('.instrument-cuts')),
  why: room => question(room, '-why'),
  cost: room => shown(room.querySelector('.decision-record textarea')),
  evidence: room => question(room, '-evidence'),
  revisit: room => shown(room.querySelector('.decision-record input[name$="-revisit"]')?.closest('fieldset') ?? null),
  'broken-line': room => question(room, '-line'),
  checks: room => shown(room.querySelector('.test-options')),
  repair: room => buttonNamed(room, /^Ask Kite to repair/),
});

// In a place (place-view.mjs), Kite points at a thing by its id: the panel it is open in, else its button. The
// place's leave button is what Continue is elsewhere.
const thing = (room, id) => shown(room.querySelector(`[data-thing-panel="${CSS.escape(id)}"]:not([hidden])`))
  ?? shown(room.querySelector(`[data-thing="${CSS.escape(id)}"]`));
const placeTargets = { continue: room => shown(room.querySelector('.place-leave')) };

/** The element of target `id` in `room`, or null: a target of the step views, else a thing of the place on screen. */
export const findTarget = (room, id) => targetFinders[id]?.(room) ?? placeTargets[id]?.(room) ?? thing(room, id);
