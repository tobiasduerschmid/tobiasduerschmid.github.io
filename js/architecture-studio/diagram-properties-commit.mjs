// The commit machinery and the small controls that the forms of a component type's definition in Properties share: the
// sentence form of its behavior (diagram-properties-rules.mjs) and its responsibilities
// (diagram-properties-responsibilities.mjs). Each form is drawn anew after every commit, so a control carries a stable
// key by which focus finds it again. A field commits on Enter or when focus leaves it with a change; a select commits a
// choice made with the pointer at once and one made with the keyboard on Enter or when focus leaves it.
import { node } from './editor-forms.mjs';

const focusable = 'button, input, select, textarea, summary, [tabindex]';
/** The attribute that holds a control's key. */
export const keyAttribute = 'data-studio-form-control';

let nextId = 0;
/** A new element id, for a label's control or a control named by words. */
/** Whether a key press belongs to an input method's composition (its Enter picks a candidate, it commits nothing). */
export const composing = event => event.isComposing || event.keyCode === 229;

export const freshId = () => `architecture-studio-form-${++nextId}`;

/** Mark a control with the key that finds it again after the list is drawn anew. */
export function keyed(control, key) {
  control.setAttribute(keyAttribute, key);
  // The control acts by itself: the Properties form's read-on-apply values leave it out.
  if (control.matches('input, select, textarea')) control.dataset.studioActionField = '';
  return control;
}

/** A visible label for `control`, in the words of the sentence. */
export function labelFor(text, control) {
  control.id ||= freshId();
  const label = node('label', text, 'studio-form-words');
  label.htmlFor = control.id;
  return label;
}

/** A text field; `maxLength` is an identifier's 40 characters unless the field holds longer text. */
export function textInput(value = '', { maxLength = 40 } = {}) {
  const control = node('input', null, 'studio-form-text');
  control.type = 'text';
  control.maxLength = maxLength;
  control.autocomplete = 'off';
  control.spellcheck = false;
  control.value = value;
  control.defaultValue = value;
  return control;
}

/** A select of `options` ({ value, label }), `value` chosen, led by an empty `placeholder` option when given. */
export function selectOf(options, value, placeholder) {
  const control = node('select', null, 'studio-form-select');
  const items = options.map(({ value: optionValue, label }) => new Option(label, optionValue, false, optionValue === value));
  if (placeholder !== undefined) items.unshift(new Option(placeholder, '', false, value === undefined));
  control.append(...items);
  for (const option of control.options) option.defaultSelected = option.selected;
  return control;
}

/** A line of the sentence: words and controls that wrap together. */
export function line(...parts) {
  const paragraph = node('p', null, 'studio-form-line');
  paragraph.append(...parts);
  return paragraph;
}

/** A fieldset named `name`; its legend shows when `legendClass` styles it, and is read by screen readers only otherwise. */
export function group(name, className, legendClass = 'sr-only') {
  const fieldset = node('fieldset', null, className);
  fieldset.append(node('legend', name, legendClass));
  return fieldset;
}

/** Where focus is in the Properties root: the key of the control, or its position among the focusable elements. */
function focusMark(root) {
  const active = root.ownerDocument.activeElement;
  if (!root.contains(active)) return null;
  return { key: active.getAttribute(keyAttribute), index: [...root.querySelectorAll(focusable)].indexOf(active) };
}

/**
 * Focus the control `mark` names (under its new key, when `rekey` renames it), else the first of `fallbacks` there is,
 * else the one at its position, else the heading.
 */
function focusAgain(root, mark, { fallbacks = [], rekey = key => key } = {}) {
  if (!mark) return;
  const byKey = key => key && root.querySelector(`[${keyAttribute}="${CSS.escape(key)}"]`);
  const target = [mark.key && rekey(mark.key), ...fallbacks].map(byKey).find(Boolean)
    ?? root.querySelectorAll(focusable)[mark.index] ?? root.querySelector('h4');
  for (let details = target?.closest('details'); details; details = details.parentElement.closest('details')) details.open = true;
  target?.focus({ preventScroll: false });
}

/**
 * The commits of one drawn list. A field with a change waits as `pending` until Enter, until focus has left it, or until
 * anything else commits first: another control of the list, or Properties' own flush (`host.hold`), which the editor
 * calls before any edit and before the selection changes. While a pointer is down in the list a field that lost focus
 * waits, so the press still reaches its button, which commits the field before its own edit.
 */
export function committer(list, host) {
  let pending = null;
  let pointerDown = false;
  const rootOf = () => list.closest('form')?.parentElement ?? list.ownerDocument.body;

  /**
   * Commit `edit(model, typeId)`. Focus then goes to `focus` (a key) if given, else back to where it was; a refused
   * edit puts it on `control`, the control used, when given. `refocus: false` leaves focus alone.
   */
  function commit(edit, notice, { focus, control, refocus = true, ...find } = {}) {
    const root = rootOf();
    const mark = focusMark(root);
    const opened = [...root.querySelectorAll(`details[${keyAttribute}]`)].filter(item => item.open).map(item => item.getAttribute(keyAttribute));
    const done = host.edit(edit, notice);
    if (!refocus) return done;
    if (!done && control?.isConnected) {
      control.focus();
      return done;
    }
    if (!done || !list.isConnected) {
      for (const key of opened) root.querySelector(`details[${keyAttribute}="${CSS.escape(key)}"]`)?.setAttribute('open', '');
      focusAgain(root, focus && done ? { key: focus } : mark, find);
    }
    return done;
  }

  function flush(options) {
    const field = pending;
    pending = null;
    if (field?.isConnected) field.commitNow(options);
  }

  /** Run a control's edit, after any field left with a change. */
  function act(edit, notice, options) {
    flush();
    return commit(edit, notice, options);
  }

  function leave(control) {
    pending = control;
    if (!pointerDown) setTimeout(flush);
  }

  /**
   * A text or number field that commits on Enter, and on leaving it with a changed value. `options` may depend on the
   * value entered, as the focus after a port's new ID does. With `within`, an element around the field, focus that
   * moves to another control inside it has not left yet (a new responsibility's Kind, chosen after its text).
   */
  function field(control, edit, notice, options = {}, { within = control } = {}) {
    control.commitNow = (extra = {}) => {
      const { value } = control;
      if (value === control.defaultValue) return;
      const chosen = typeof options === 'function' ? options(value) : options;
      if (!commit((model, typeId) => edit(model, typeId, value), notice, { ...chosen, control, ...extra })) {
        control.value = control.defaultValue;
      }
    };
    control.addEventListener('input', () => { pending = control; });
    control.addEventListener('keydown', event => {
      if (event.key !== 'Enter' || composing(event)) return;
      event.preventDefault();
      pending = null;
      control.commitNow();
    });
    within.addEventListener('focusout', event => {
      if (!within.contains(event.relatedTarget) && control.value !== control.defaultValue) leave(control);
    });
    return control;
  }

  /**
   * A select that commits `choose(value, options)` (which returns whether it was done) on a choice made with the pointer
   * at once, and on one made with the keyboard (the platform's own arrow keys or type-ahead) only on Enter or when focus
   * leaves it; Escape puts the committed choice back. A choice committed on leaving gets `{ leaving: true }` and the
   * flush's options, so focus stays where the student went. `defer(value)` says whether a choice waits for Enter even
   * when focus leaves (New input… and New output…, which open fields).
   */
  function choice(select, choose, defer = () => false) {
    const committed = () => [...select.options].find(option => option.defaultSelected)?.value ?? '';
    let fromKeyboard = false;
    const revert = () => { select.value = committed(); };
    select.commitNow = (extra = {}) => {
      fromKeyboard = false;
      const { value } = select;
      if (value === committed()) return;
      if (defer(value)) revert();
      else if (!choose(value, { leaving: true, ...extra })) revert();
    };
    select.addEventListener('pointerdown', () => { fromKeyboard = false; });
    select.addEventListener('keydown', event => {
      if (event.altKey || event.metaKey || event.ctrlKey || event.key === 'Tab' || composing(event)) return;
      if (event.key === 'Enter') {
        event.preventDefault();
        pending = null;
        fromKeyboard = false;
        if (select.value !== committed() && !choose(select.value)) revert();
      } else if (event.key === 'Escape') {
        if (select.value === committed()) return;
        event.preventDefault();
        event.stopPropagation();
        pending = null;
        revert();
      } else {
        fromKeyboard = true;
      }
    });
    select.addEventListener('change', () => {
      if (fromKeyboard) {
        pending = select;
      } else if (!choose(select.value)) {
        revert();
      }
    });
    select.addEventListener('focusout', () => {
      if (select.value !== committed()) leave(select);
    });
    return select;
  }

  list.addEventListener('pointerdown', () => {
    pointerDown = true;
    const document = list.ownerDocument;
    // A cancelled press (a scroll or the system taking the pointer) ends the press as a release does.
    const released = () => {
      document.removeEventListener('pointerup', released, true);
      document.removeEventListener('pointercancel', released, true);
      pointerDown = false;
      // Only a field left during the press waits for its release. Text typed after the release (into a field the press
      // opened, such as a new responsibility) commits on its own terms, not when this release's turn comes.
      const left = pending;
      if (left) setTimeout(() => { if (pending === left) flush(); });
    };
    document.addEventListener('pointerup', released, true);
    document.addEventListener('pointercancel', released, true);
  }, true);
  // Properties flushes the list before any edit or change of selection; focus then goes where that change puts it.
  host.hold?.(() => flush({ refocus: false }));
  return { act, field, choice, flush };
}

/**
 * Where focus goes after a select's choice: back to the select `key` when the choice was made there, or, when it was
 * committed because focus left the select, wherever focus went (the flush's own options, such as `refocus: false`).
 */
export function stayOn(key, { leaving, ...flushed } = {}) {
  return leaving ? flushed : { focus: key };
}
