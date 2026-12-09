// What a component type is responsible for, as Responsibility-Driven Design writes it on a CRC card (type-first flow,
// Task 6). In Components, a type's Properties edit its purpose and its responsibilities, each an obligation to know,
// do or decide, and show the types it works with, which the connectors decide. A component's Properties in
// Architecture show the same read-only, with Edit in Components. Every control commits one edit of
// type-responsibility-edits.mjs by itself, as the rule list's controls do (diagram-properties-commit.mjs), so each
// action of the student is one undo step.
import { actions, button, node } from './editor-forms.mjs';
import { committer, freshId, group, keyed, labelFor, selectOf, stayOn } from './diagram-properties-commit.mjs';
import { responsibilityKinds, responsibilityLimits } from './responsibility-limits.mjs';
import { responsibilityKindWords, typeCollaborators } from './type-rules.mjs';
import {
  addTypeResponsibility, removeTypeResponsibility, setTypePurpose, setTypeResponsibility,
} from './type-responsibility-edits.mjs';

const definition = 'A responsibility is something this component must know, do or decide. It is not a port or a method.';
const kindOptions = responsibilityKinds.map(kind => ({ value: kind, label: responsibilityKindWords[kind] }));
/** The kind a new responsibility starts with: most obligations a student first names are things a part does. */
const firstKind = 'does';

/** A control under its visible label, as one cell of a responsibility's row. */
function labelled(text, control) {
  const cell = node('div', null, 'studio-duty-field');
  cell.append(labelFor(text, control), control);
  return cell;
}

/**
 * A sentence's field: a text area that wraps what the student wrote so all of it shows, and commits on Enter as the
 * rule list's fields do (a purpose or a responsibility is one line of text).
 */
function textField(value, maxLength) {
  const control = node('textarea', null, 'studio-duty-text');
  control.rows = 2;
  control.maxLength = maxLength;
  control.autocomplete = 'off';
  control.value = value;
  control.defaultValue = value;
  return control;
}

function purposePart(type, commit) {
  const purpose = keyed(textField(type.purpose ?? '', responsibilityLimits.purpose), 'purpose');
  commit.field(purpose, (current, typeId, value) => setTypePurpose(current, typeId, value), 'Purpose saved.');
  return labelled('Purpose', purpose);
}

/** One responsibility: its Kind, its text and Remove responsibility, each committed by itself. */
function responsibilityRow({ kind, text }, index, commit) {
  const key = `responsibility:${index}`;
  const row = group(`Responsibility ${index + 1}`, 'studio-duty');
  const kindSelect = keyed(selectOf(kindOptions, kind), `${key}:kind`);
  commit.choice(kindSelect, (value, how) => commit.act(
    (current, typeId) => setTypeResponsibility(current, typeId, index, { kind: value }), 'Kind of responsibility saved.',
    stayOn(`${key}:kind`, how),
  ));
  const textControl = keyed(textField(text, responsibilityLimits.text), `${key}:text`);
  commit.field(textControl, (current, typeId, value) => setTypeResponsibility(current, typeId, index, { text: value }),
    'Responsibility saved.');
  const remove = keyed(button('Remove responsibility', () => commit.act(
    (current, typeId) => removeTypeResponsibility(current, typeId, index), 'Responsibility removed.',
    { fallbacks: [`${key}:remove`, `responsibility:${index - 1}:remove`, 'add-responsibility'] },
  )), `${key}:remove`);
  row.append(labelled('Kind', kindSelect), labelled('Responsibility', textControl), actions(remove));
  return row;
}

/**
 * Add responsibility: a row of kind Does, hidden until opened, whose text commits the new responsibility on Enter or
 * when focus leaves the row; choosing its Kind first commits nothing. Its controls carry the keys the responsibility
 * will have, so focus stays in its text once it is saved. Empty, it closes when focus moves on to another control of
 * Properties.
 */
function addPart(type, commit) {
  const count = type.responsibilities?.length ?? 0;
  const key = `responsibility:${count}`;
  const draft = group('New responsibility', 'studio-duty studio-duty-new');
  draft.hidden = true;
  const kindSelect = keyed(selectOf(kindOptions, firstKind), `${key}:kind`);
  const textControl = keyed(textField('', responsibilityLimits.text), `${key}:text`);
  commit.field(textControl, (current, typeId, value) => addTypeResponsibility(current, typeId, { kind: kindSelect.value, text: value }),
    'Responsibility added.', {}, { within: draft });
  const close = () => {
    textControl.value = '';
    kindSelect.value = firstKind;
    draft.hidden = true;
  };
  const cancel = keyed(button('Cancel', () => {
    close();
    opener.focus();
  }), `${key}:cancel`);
  draft.append(labelled('Kind', kindSelect), labelled('Responsibility', textControl), actions(cancel));
  // Focus that leaves Properties altogether (to the guided tour's panel, which gives focus straight back after its own
  // press) keeps the row open; moving on to another control of Properties closes it.
  draft.addEventListener('focusout', event => {
    const elsewhere = event.relatedTarget && !draft.contains(event.relatedTarget) && draft.form?.contains(event.relatedTarget);
    if (elsewhere && !textControl.value.trim()) close();
  });
  const full = count >= responsibilityLimits.count;
  const opener = keyed(button('Add responsibility', () => {
    if (full) return;
    draft.hidden = false;
    textControl.focus();
  }), 'add-responsibility');
  const part = node('div', null, 'studio-duty-add');
  if (full) {
    // Disabled for adding, but still reached with Tab, so the note that says why is read with it.
    const note = node('p', `A component type lists at most ${responsibilityLimits.count} responsibilities.`, 'studio-help');
    note.id = freshId();
    opener.setAttribute('aria-disabled', 'true');
    opener.setAttribute('aria-describedby', note.id);
    part.append(note);
  }
  part.prepend(draft, actions(opener));
  return part;
}

/** Works with: the types the connectors join this type's components to, or the sentence that there are none. */
function partnersPart(model, type) {
  const names = typeCollaborators(model, type.id);
  if (!names.length) return [node('p', 'Not connected to another component type yet.', 'studio-duty-partners')];
  const paragraph = node('p', null, 'studio-duty-partners');
  paragraph.append(node('span', 'Works with', 'studio-duty-label'), ` ${names.join(', ')}`);
  return [paragraph, node('p', 'Derived from the connectors in Architecture.', 'studio-help')];
}

/**
 * Render *Responsibilities of <type>* into `container` for a type selected in Components and return its fieldset: the
 * purpose, the responsibilities, Add responsibility, and Works with. `host` is the rule list's host:
 * edit(change: (model, typeId) => model, notice) and hold(flush).
 */
export function responsibilityList(container, model, type, host) {
  const list = group(`Responsibilities of ${type.id}`, 'studio-subgroup studio-duties', null);
  const commit = committer(list, host);
  const help = node('p', definition, 'studio-help');
  list.append(help, purposePart(type, commit),
    ...(type.responsibilities ?? []).map((item, index) => responsibilityRow(item, index, commit)),
    addPart(type, commit), ...partnersPart(model, type));
  container.append(list);
  return list;
}

/**
 * Render a component's type's purpose and responsibilities read-only into `container`, with Edit in Components, which
 * opens the type there (`host.editInComponents`).
 */
export function responsibilitySummary(container, type, host) {
  const summary = group(`Responsibilities of ${type.id}`, 'studio-subgroup studio-duties-summary', null);
  const responsibilities = type.responsibilities ?? [];
  if (type.purpose) summary.append(node('p', type.purpose, 'studio-duty-purpose'));
  if (responsibilities.length) {
    const items = node('ul', null, 'studio-duty-items');
    for (const { kind, text } of responsibilities) {
      const item = node('li');
      item.append(node('span', responsibilityKindWords[kind], 'studio-duty-label'), ` ${text}`);
      items.append(item);
    }
    summary.append(items);
  }
  if (!type.purpose && !responsibilities.length) summary.append(node('p', 'No responsibilities yet.', 'studio-help'));
  summary.append(actions(button('Edit in Components', () => host.editInComponents())));
  container.append(summary);
  return summary;
}
