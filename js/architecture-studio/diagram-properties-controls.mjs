import { actions, button, fieldGrid, node, readFields, selectField, subgroup, textField } from './editor-forms.mjs';

export const identifierPattern = '[A-Za-z][A-Za-z0-9_\\-]{0,39}';

export function identifierField(label, value, optional = false) {
  const field = textField(label, value, { optional });
  field.control.pattern = identifierPattern;
  return field;
}

export function optionalSelect(label, options, value, emptyLabel) {
  const field = selectField(label, options, value, emptyLabel);
  field.control.required = false;
  return { ...field, read: () => field.read() || undefined };
}

export function disclosure(label) {
  const details = node('details', null, 'studio-behavior');
  details.append(node('summary', label));
  return details;
}

export function choices(entries) {
  return Object.entries(entries).map(([value, label]) => ({ value, label }));
}

export function fieldValues(form, fields) {
  form.append(fieldGrid(fields));
  return () => readFields(fields);
}

/** Edit an ordered list without requiring drag, including when rows have unsaved changes. */
export function editableSequence(parent, { label, initial, initialValue, render }) {
  const list = node('div', null, 'studio-diagram-list');
  const rows = [];
  const add = button(`Add ${label}`, () => append(initialValue(), true));
  add.dataset.studioStructuralEdit = '';
  parent.append(list, add);

  function refresh() {
    rows.forEach(({ group, earlier, later, remove }, index) => {
      const item = `${label} ${index + 1}`;
      group.firstElementChild.textContent = item[0].toUpperCase() + item.slice(1);
      earlier.setAttribute('aria-label', `Move ${item} earlier`);
      later.setAttribute('aria-label', `Move ${item} later`);
      remove.textContent = `Remove ${item}`;
      earlier.disabled = index === 0;
      later.disabled = index === rows.length - 1;
    });
  }

  function move(row, offset) {
    const index = rows.indexOf(row);
    const other = rows[index + offset];
    if (!other) return;
    [rows[index], rows[index + offset]] = [other, row];
    if (offset < 0) list.insertBefore(row.group, other.group);
    else list.insertBefore(other.group, row.group);
    refresh();
    const same = offset < 0 ? row.earlier : row.later;
    const opposite = offset < 0 ? row.later : row.earlier;
    (same.disabled ? opposite : same).focus();
  }

  function append(record, focus = false) {
    const group = subgroup('');
    const editor = render(group, record);
    const earlier = button('Earlier', () => move(row, -1));
    const later = button('Later', () => move(row, 1));
    const remove = button('', () => {
      rows.splice(rows.indexOf(row), 1);
      group.remove();
      refresh();
      add.focus();
    });
    for (const control of [earlier, later, remove]) control.dataset.studioStructuralEdit = '';
    const row = { group, earlier, later, remove, read: editor.read };
    rows.push(row);
    group.append(actions(earlier, later, remove));
    list.append(group);
    refresh();
    if (focus) group.querySelector('input:not([disabled]), select:not([disabled])')?.focus();
  }

  for (const record of initial) append(record);
  return { add, read: () => rows.map(row => row.read()) };
}
