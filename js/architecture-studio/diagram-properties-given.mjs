/**
 * On an exercise page, what Properties shows of the given parts of a selected element (exercise-given.mjs): a note that
 * names them, and the controls of given fields unavailable with that note as their description. The marks are a
 * convenience: an edit they do not prevent is refused when it is committed.
 */
import { node } from './editor-forms.mjs';

// The form's key of a field whose field in the design has another name.
const designField = { connectorType: 'mode' };
const lists = { type: 'types', instance: 'instances', host: 'hosts', connection: 'connections', workload: 'workloads' };
let notes = 0;

/** Where the record of a diagram item is in the design, as the segments of a given path; null when it has no such place. */
function recordPlace(item, view) {
  if (view.kind === 'behavior') return ['types', view.typeId];
  if (item.kind === 'experiment') return ['experiment'];
  // An allocation is the host field of its component; its id is `allocation:<component>:host`.
  if (item.kind === 'allocation') return ['instances', item.id.split(':')[1]];
  return lists[item.kind] && typeof item.record?.id === 'string' ? [lists[item.kind], item.record.id] : null;
}

/**
 * The given parts of the selected `item`, for `exercise` (`exerciseRulesFor` in exercise-host.mjs): null when nothing
 * of it is given, else `{ note, whole, kept, isGiven(key) }`: the sentence to show, whether the whole record is given,
 * whether the record must stay in the design, and whether the form's field `key` is given.
 */
export function givenParts(item, view, exercise) {
  const place = exercise ? recordPlace(item, view) : null;
  const names = place ? exercise.givenNames(place) : [];
  if (!names.length) return null;
  const whole = exercise.isGiven(place);
  const kept = exercise.keeps(place);
  return {
    note: `Given by the exercise: ${names.join(', ')}. This cannot be changed here.`,
    whole,
    kept,
    isGiven: key => whole || (key === 'id' && kept) || exercise.isGiven([...place, designField[key] ?? key]),
  };
}

/** Add `id` to what describes `control`, after what describes it already. */
export function describedBy(control, id) {
  control.setAttribute('aria-describedby', [control.getAttribute('aria-describedby'), id].filter(Boolean).join(' '));
}

/**
 * Put the note first in `form` and make the controls of given fields unavailable, described by the note. Returns the
 * note's id, for an action that the same parts make unavailable.
 */
export function markGivenParts(form, parts) {
  const note = node('p', parts.note, 'studio-help studio-given-note');
  notes += 1;
  note.id = `architecture-studio-given-note-${notes}`;
  form.prepend(note);
  const controls = form.querySelectorAll(parts.whole ? 'input, select, textarea' : '[data-studio-field]');
  for (const control of controls) {
    if (!parts.whole && !parts.isGiven(control.dataset.studioField)) continue;
    control.disabled = true;
    describedBy(control, note.id);
  }
  return note.id;
}
