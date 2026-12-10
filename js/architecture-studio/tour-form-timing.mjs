/**
 * The pace at which the guided tour works through a Studio form (tour-form.mjs), slow enough for a viewer to follow
 * one action at a time, and how long that takes. Apart from the form code, so the script's pure rules (tour-spec.mjs)
 * can put a form on the tour's timeline without the DOM side. Every time is in ms of the tour at speed 1: the player
 * runs them at the student's speed, like the narration.
 */

/** Ringed and in view, a control is held this long before its first keystroke or press. */
export const lookBeforeMs = 800;
/** A field that is complete is held this long before it is saved or the tour moves on. */
export const afterFieldMs = 500;
/** After a press that opens something (a form, a disclosure, a menu), so the viewer sees what opened. */
export const afterOpenMs = 600;
/** A chosen option is shown this long. */
export const chooseShowMs = 600;
/** Typing speed, in characters per second, one character at a time. */
export const charactersPerSecond = 13;
/** The longest the typing of one field takes, so a long sentence does not stall the tour. */
export const longestTypingMs = 3500;

/**
 * The pieces `text` is typed in and the time between them (ms): one character at a time, at `charactersPerSecond`
 * and within `longestTypingMs` (a long sentence is typed faster to fit); at once (one piece, no time) under reduced
 * motion. Each piece is the text typed so far.
 */
export function typingPieces(text, { instant = false } = {}) {
  if (instant || text === '') return { pieces: [text], everyMs: 0 };
  const units = [...text];
  const pieces = units.map((_unit, index) => units.slice(0, index + 1).join(''));
  const typingMs = Math.min(longestTypingMs, text.length * 1000 / charactersPerSecond);
  return { pieces, everyMs: typingMs / pieces.length };
}

/** How long one entry of a `fill` takes after its look: a press (or a close) and what it opened, a choice shown, a look alone, or the typing and the hold after it. */
function entryMs(entry, instant) {
  if (entry.press !== undefined || entry.close !== undefined) return afterOpenMs;
  if (entry.choose !== undefined) return chooseShowMs;
  if (entry.look !== undefined) return 0;
  const { pieces, everyMs } = typingPieces(entry.text, { instant });
  return pieces.length * everyMs + afterFieldMs;
}

/**
 * When `fillTourForm` works through `by`, when every control is there at once, on a cue's time (ms at speed 1) from
 * `start`: the opener's look, press and what it opened; then each entry, which starts when the one before has ended or,
 * when it has its own words (`anchors[index]`, a time), when the narration reaches them if that is later, and takes
 * its look and then entryMs; for a form saved as a whole, the save control's look, ending no sooner than `submitAt`
 * (its `submit_at` words). Returns { entries: [start of each entry], ends: [end of each entry], end }.
 */
export function formSchedule(by, { start = 0, anchors = [], submitAt, instant = false } = {}) {
  let time = start + (by.open === undefined ? 0 : lookBeforeMs + afterOpenMs);
  const ends = [];
  const entries = (by.fill ?? []).map((entry, index) => {
    const begin = Math.max(time, anchors[index] ?? 0);
    time = begin + lookBeforeMs + entryMs(entry, instant);
    ends.push(time);
    return begin;
  });
  if (by.submit !== undefined) time = Math.max(time + lookBeforeMs, submitAt ?? 0);
  return { entries, ends, end: time };
}

/** How long `fillTourForm` takes to work through `by` without words to wait for (formSchedule from 0). */
export function formFillMs(by, { instant = false } = {}) {
  return formSchedule(by, { instant }).end;
}
