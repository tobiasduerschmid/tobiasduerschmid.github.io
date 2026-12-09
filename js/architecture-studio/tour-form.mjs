/**
 * Shows a guided tour's change being made through the Studio's own controls (a change's `by` in the script:
 * { open, fill, submit? }), as a student would: it presses the control that opens the form, works through `fill` in
 * order, typing a field's text a few characters at a time, choosing an option or pressing a control, and saves. It only
 * drives controls; the caller decides whether the design came out as the script's change says.
 *
 * Two kinds of form:
 * - with `submit`, a form that is saved as a whole (a requirement): its fields are looked for inside it, and the tour
 *   presses `submit` to save it;
 * - without, controls that save themselves one by one (a component type's Properties): the tour presses Enter in each
 *   field it has typed into, as a student saves a field there, and a choice or a press saves what it does by itself.
 *   Properties is drawn anew after every save, so each field is looked for afresh when it is due.
 *
 * Every press and keystroke runs through `act`, so the Studio takes it as the tour's own and not as the student's.
 */
import { isFoldedViews, namesMatch, pressableOf } from './tour-targets.mjs';

import { afterFieldMs, afterOpenMs, chooseShowMs, lookBeforeMs, typingPieces } from './tour-form-timing.mjs';

export {
  afterFieldMs, afterOpenMs, charactersPerSecond, chooseShowMs, formFillMs, formSchedule, longestTypingMs, lookBeforeMs,
  typingPieces,
} from './tour-form-timing.mjs';

/** Set `control`'s value as typing does; with `heard`, the form hears it too (an input event). */
function typeInto(control, value, heard = true) {
  control.value = value;
  if (heard) control.dispatchEvent(new Event('input', { bubbles: true }));
}

/** Choose the option of a select whose text names `wanted`; returns whether there was one. */
function chooseIn(select, wanted) {
  const option = [...select.options].find(item => namesMatch(item.textContent, wanted));
  if (!option) return false;
  select.value = option.value;
  select.dispatchEvent(new Event('input', { bubbles: true }));
  select.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
}

/**
 * Press Enter in `control` as a student does to save a field: its own key handler first and, in a one-line field of a
 * form when no handler took the key, the browser's implicit submission of that form.
 */
function pressEnter(control) {
  const key = new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true });
  if (control.dispatchEvent(key) && control.matches('input') && control.form) control.form.requestSubmit();
}

/** Whether `control` is a disclosure that is already open, which a press would close again. */
function alreadyOpen(control) {
  if (control.matches('summary')) return Boolean(control.parentElement?.open);
  return control.getAttribute('aria-expanded') === 'true';
}

/** A keyboard press of `control` (a click of detail 0); an SVG line, which has no click(), hears the event. */
function click(control) {
  if (typeof control.click === 'function') control.click();
  else control.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
}

/** Whether `form`, saved as a whole, is still there to be seen: a save it refused leaves it open. */
const stillOpen = form => Boolean(form?.isConnected && form.getClientRects().length > 0 && !form.closest('[hidden], [inert]'));

/**
 * Resolves once `form` has closed after its save, or after about two seconds of the page's frames: a form that saves
 * asynchronously (a new version, which may first ask about unapplied text) closes a few frames after its press.
 */
function closing(document, form) {
  const frame = document.defaultView?.requestAnimationFrame;
  if (!frame) return Promise.resolve();
  return new Promise(resolve => {
    let frames = 0;
    const look = () => {
      frames += 1;
      if (!stillOpen(form) || frames > 120) resolve();
      else frame(look);
    };
    frame(look);
  });
}

/** The target a fill entry names: a field by its label, a control (or any target) to press, or anything to look at. */
function entryTarget(entry) {
  const named = value => (typeof value === 'string' ? undefined : value);
  if (entry.press !== undefined) return named(entry.press) ?? { control: entry.press };
  if (entry.close !== undefined) return named(entry.close) ?? { control: entry.close };
  if (entry.look !== undefined) return named(entry.look) ?? { named: entry.look };
  return { field: entry.field };
}

/** How a fill entry is named in what went wrong. */
const entryName = entry => JSON.stringify(entry.press ?? entry.close ?? entry.look ?? entry.field);

/** What `fillTourForm` resolves to when the student closed the tour's form while it was being filled in. */
export const closedByStudent = Symbol('closed by the student');

/** The button of `form` whose name is `name`. */
const formButton = (form, name) => [...(form?.querySelectorAll('button') ?? [])].find(button => namesMatch(button.textContent, name));

/** `target` inside the region `entry.in` names, when it names one. */
const placed = (target, entry) => (entry.in === undefined ? target : { ...target, in: entry.in });

/** Whether a target names a diagram element or a list entry, whose press is the press of the control that selects it. */
const namesElement = target => !['control', 'field', 'named', 'view', 'region', 'panel', 'path', 'card'].some(key => key in target);

/**
 * Fill in and save the form `by` names. Options:
 * - `document`: the Studio's document, whose focus the tour keeps where it was;
 * - `find(target, within?)`: the element a target names on screen (inside `within` once the form is known), or null;
 * - `act(fn)`: runs `fn` as the tour's own;
 * - `wait(ms)`: resolves after `ms` of the tour's time; `untilEntry(index)`: resolves when the narration reaches the
 *   words of fill entry `index` (its `at`; at once without them); `untilSubmit()`: resolves when the narration reaches
 *   the words `submit_at` names (at once without them);
 * - `ring(target)`: rings a field or control (null gives the ring back to the step);
 * - `refocus(element)`: gives focus back to `element`, which had it before a press or the opening form took it;
 * - `instant`: sets each text at once (reduced motion); the holds stay;
 * - `resume`: a seek landed inside this form: the opener is pressed and the first `resume` entries are done at once,
 *   without looks or holds, and the form goes on from the next entry at its pace;
 * - `trigger(control, press)`: the last entry, a press, is ringed and held like any other, and then `trigger` starts
 *   what that control starts (a run, a comparison), pressing it with `press()` or through the Studio's own function,
 *   and the form waits for it;
 * - `onEntryDone(index)`: hears that fill entry `index` is done;
 * - `focusSignal()`: the AbortSignal of the moment; once it is aborted (the tour paused or moved on), the press in
 *   progress no longer takes focus back from what it opened, so focus the student moves there stays.
 * One action at a time, at the pace of tour-form-timing.mjs: each control is ringed and held (`lookBeforeMs`) before
 * it is acted on. `formSchedule(by)` says when, and `formFillMs(by)` how long this takes; keep them in step.
 * No field needs focus: a value is set and its input event dispatched.
 * Resolves to null when the form was saved; to `closedByStudent` when its form went away while it was filled in;
 * else to what went wrong, such as `the field "Title"` or a save the form refused. A form left open is cancelled with
 * its own Cancel button.
 */
export async function fillTourForm(by, {
  document, find, act, wait, untilEntry = async () => {}, untilSubmit = async () => {}, ring, refocus, instant = false,
  resume, trigger, onEntryDone = () => {}, focusSignal = () => null,
}) {
  const pause = ms => wait(ms);
  const savesItself = by.submit === undefined;
  const opener = by.open === undefined ? null : find(by.open);
  if (by.open !== undefined && !opener) return `the control that opens the form, ${JSON.stringify(by.open)}`;
  const resuming = resume !== undefined;

  /**
   * Run `action` as the tour's; focus it takes there goes straight back, and focus it leaves on a control it removed,
   * hid or made inert (a view closed, a sheet opened over the canvas) goes where `refocus` sends it.
   */
  const tourAct = action => {
    const before = document.activeElement;
    const result = act(action);
    const lost = before && before !== document.body && (!before.isConnected || Boolean(before.closest?.('[hidden], [inert]')));
    if (document.activeElement !== before || lost) refocus(before);
    return result;
  };

  /**
   * Press `control` as the tour (a disclosure that is already open stays so) and, unless `atOnce`, look at what it
   * opened. A form the press opens may put focus in its first field as it draws, after the press has settled: give it
   * back that moment, so a key meant for the tour never lands in the form. A focus that stays inside the form `home`
   * was already in is no taking.
   */
  async function press(control, atOnce = false) {
    if (alreadyOpen(control)) return;
    const home = document.activeElement;
    const signal = focusSignal();
    const takeBack = event => {
      const opened = event.target.form;
      if (!opened || opened.contains(home)) return;
      // Once only: a student who clicks into the form afterwards keeps that focus.
      document.removeEventListener('focusin', takeBack, true);
      refocus(home);
    };
    const stopTakingBack = () => document.removeEventListener('focusin', takeBack, true);
    if (!signal?.aborted) {
      document.addEventListener('focusin', takeBack, true);
      signal?.addEventListener('abort', stopTakingBack, { once: true });
    }
    const stop = () => {
      stopTakingBack();
      signal?.removeEventListener('abort', stopTakingBack);
    };
    if (atOnce) {
      // Done at once (a seek into the form), perhaps while the tour is paused: the form may draw and take focus a
      // moment later, with no look to wait through, so the take-back stays a second of the page's time.
      tourAct(() => click(control));
      const timer = document.defaultView?.setTimeout(stop, 1000);
      if (timer === undefined) stop();
      return;
    }
    try {
      tourAct(() => click(control));
      await pause(afterOpenMs);
    } finally {
      stop();
    }
  }

  const home = document.activeElement;
  if (opener && resuming) {
    await press(opener, true);
  } else if (opener) {
    ring(by.open);
    await pause(lookBeforeMs);
    await press(opener);
  }
  let missing = null;
  // The form the fields belong to, when it is saved as a whole, so a form left half filled can be cancelled by its own
  // Cancel. Fields that save themselves are drawn anew after each save, so no form is kept for them.
  let form = null;
  const gone = () => (form ? !form.isConnected : false);
  const giveUp = reason => {
    const cancel = formButton(form, 'Cancel');
    if (cancel?.isConnected) act(() => cancel.click());
    ring(null);
    return reason;
  };
  const entries = by.fill ?? [];
  for (const [index, entry] of entries.entries()) {
    const atOnce = resuming && index < resume;
    const isTrigger = trigger !== undefined && index === entries.length - 1 && entry.press !== undefined;
    const target = placed(entryTarget(entry), entry);
    if (!atOnce) await untilEntry(index);
    // The form may draw itself after its opener's press has settled, so each target is looked for when it is due.
    const look = () => find(target, form);
    const found = look() ?? (await pause(lookBeforeMs), look());
    if (gone()) return giveUp(closedByStudent);
    if (!found) {
      missing = `the ${entry.field !== undefined ? 'field' : 'control'} ${entryName(entry)}`;
      break;
    }
    const control = entry.press !== undefined && namesElement(target) ? pressableOf(found) : found;
    if (!form && !savesItself && entry.field !== undefined) {
      form = control.form;
      // A form drawn later than the look above took focus without being seen: give it back now.
      if (form?.contains(document.activeElement)) refocus(home);
    }
    if (!atOnce) {
      ring(target);
      await pause(lookBeforeMs);
    }
    if (!control.isConnected) return giveUp(gone() || !savesItself ? closedByStudent : `the field ${entryName(entry)}`);
    if (isTrigger) {
      await trigger(control, () => press(control, true));
    } else if (entry.look !== undefined) {
      // A look rings and holds, and changes nothing.
    } else if (entry.close !== undefined) {
      // A close presses a disclosure only while it is open, so what the tour opened does not stay over the Studio.
      if (alreadyOpen(control)) {
        const home = document.activeElement;
        tourAct(() => click(control));
        if (document.activeElement !== home) refocus(home);
        if (!atOnce) await pause(afterOpenMs);
      }
    } else if (entry.press !== undefined) {
      await press(control, atOnce);
      // The row of views folded into its "View: …" button: that press opened the row, so the view's own button is next.
      if (target.view !== undefined && isFoldedViews(found)) {
        const view = look();
        if (!view || isFoldedViews(view)) {
          missing = `the view ${JSON.stringify(target.view)}`;
          break;
        }
        await press(view, atOnce);
      }
    } else if (entry.choose !== undefined) {
      if (!tourAct(() => chooseIn(control, entry.choose))) {
        missing = `the option "${entry.choose}" of "${entry.field}"`;
        break;
      }
      if (!atOnce) await pause(chooseShowMs);
    } else {
      // A field that saves itself hears only the whole text, saved with Enter after the hold: a field that saves a
      // short while after the last keystroke (a name in Properties) would otherwise save a part of it while the tour is
      // paused, as a change that is not the tour's. A form saved as a whole hears every piece.
      const { pieces, everyMs } = typingPieces(entry.text, { instant: instant || atOnce });
      for (const piece of pieces) {
        if (everyMs) await wait(everyMs);
        if (!control.isConnected) return giveUp(savesItself ? `the field "${entry.field}"` : closedByStudent);
        tourAct(() => typeInto(control, piece, !savesItself));
      }
      if (!atOnce) await pause(afterFieldMs);
      if (!control.isConnected) return giveUp(savesItself ? `the field "${entry.field}"` : closedByStudent);
      if (savesItself) {
        tourAct(() => {
          typeInto(control, entry.text);
          pressEnter(control);
        });
      }
    }
    onEntryDone(index);
  }
  if (missing) return giveUp(missing);
  if (savesItself) {
    ring(null);
    return null;
  }
  const submit = find(by.submit, form);
  if (!submit) return giveUp(`the control that saves the form, ${JSON.stringify(by.submit)}`);
  ring({ ...by.submit });
  await pause(lookBeforeMs);
  await untilSubmit();
  if (!submit.isConnected) return giveUp(closedByStudent);
  // The save, and what it does until the form closes, is the tour's own: `act` holds while the promise runs.
  const beforeSave = document.activeElement;
  await tourAct(() => {
    submit.click();
    return closing(document, form);
  });
  // A form that closes later moves focus later too (to the new version's control): it goes back as well.
  if (document.activeElement !== beforeSave) refocus(beforeSave);
  // A save the form refuses (a field it finds invalid) leaves it open.
  if (stillOpen(form)) return giveUp('the form refused to save');
  ring(null);
  return null;
}
