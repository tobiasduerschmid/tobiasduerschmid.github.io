/**
 * The Version panel: the versions of the project as a radio group, and the version operations.
 *
 * A project of one version costs no header space: the Version control is hidden, and the first
 * new version is made with *New version from this one* in the Menu's Project section, through the same form.
 * *Add example as version* sits in both places, each with its own choice of example.
 *
 * The panel owns its controls only. It computes each operation with the pure functions of
 * `project-versions.mjs` and hands the resulting project to the editor, which owns the
 * project, the open design, history, results and the draft.
 *
 * host = {
 *   getProject(),                     // the project, with pending Properties edits applied
 *   openVersion(name, trigger),       // → Promise<boolean>: false when the student kept the open version
 *   changeProject(next, notice, change), // → Promise<boolean>; change is { renamed: [old, new] }, { deleted: name } or {}
 *   confirm(request),                 // the site's shared confirmation dialog
 *   examples,                         // [{ id, label, model }]
 *   menu,                             // the Studio's Menu, { close({ focus }) }, which holds the Project section
 * }
 */
import { showStudioError } from './assistant-diagnostics.mjs';
import {
  addVersion, branchVersion, deleteVersion, noteIssue, openEntry, renameVersion, setNote, suggestName,
} from './project-versions.mjs';

const forms = {
  branch: { submit: 'Create version', fields: ['name', 'note'] },
  rename: { submit: 'Rename version', fields: ['name'] },
  note: { submit: 'Save note', fields: ['note'] },
};

export function mountVersionPanel(root, host) {
  const panel = root.querySelector('[data-studio-version]');
  const get = name => panel.querySelector(`[data-studio-version-${name}]`);
  const shownName = get('name');
  const list = get('list');
  const legend = list.querySelector('legend');
  const deleteButton = get('delete');
  const lastVersion = get('last');
  const form = get('form');
  const submitButton = get('submit');
  const firstVersion = root.querySelector('[data-studio-first-version]');
  const field = name => {
    const container = root.querySelector(`[data-studio-version-field="${name}"]`);
    return { container, control: container.querySelector('input, select'), error: container.querySelector('.studio-version-error') };
  };
  // The panel's example choice, and the Menu's Project section's, which also serves Load example.
  const fields = { name: field('name'), note: field('note'), example: field('example'), 'project-example': field('project-example') };
  let shownVersions;
  let formKind;
  let formOpener;

  fields.example.control.replaceChildren(...host.examples.map(({ id, label }) => new Option(label, id)));

  function showIssue(name, issue) {
    const { control, error } = fields[name];
    showStudioError(error, issue);
    error.hidden = false;
    control.setAttribute('aria-invalid', 'true');
    control.setAttribute('aria-describedby', error.id);
    control.focus();
  }

  function clearIssue(name) {
    const { control, error } = fields[name];
    error.textContent = '';
    error.hidden = true;
    control.removeAttribute('aria-invalid');
    control.removeAttribute('aria-describedby');
  }

  // The Version control and the Menu open below the same panel: one at a time. On a phone the Version control heads
  // the Menu (editor-phone-layout.mjs) and opens inside it, so the Menu stays open.
  panel.addEventListener('toggle', () => {
    if (panel.open && !panel.closest('[data-studio-menu]')) host.menu.close();
  });

  /** After an operation: the open version's radio in an open panel, else the control that shows the versions. */
  function focusOpenVersion() {
    if (panel.hidden) {
      host.menu.close({ focus: true });
      return;
    }
    // The Menu's Project section makes the first new version. The Menu closes then, so it does not stay open over
    // the workspace while focus moves on to the Version control.
    host.menu.close();
    if (panel.open) list.querySelector('input:checked')?.focus();
    else panel.querySelector('summary').focus();
  }

  /** One radio per version, described by the version it was made from and its note. */
  function versionChoice({ name, from, note }, index, open) {
    const id = `architecture-studio-version-${index}`;
    const choice = document.createElement('div');
    choice.className = 'studio-version-choice';
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'architecture-studio-version';
    radio.id = id;
    radio.value = name;
    radio.checked = name === open;
    const label = document.createElement('label');
    label.htmlFor = id;
    label.textContent = name;
    choice.append(radio, label);
    const described = [['from', from && `from ${from}`], ['note', note]].filter(([, text]) => text);
    for (const [kind, text] of described) {
      const line = document.createElement('span');
      line.className = `studio-version-${kind}`;
      line.id = `${id}-${kind}`;
      line.textContent = text;
      choice.append(line);
    }
    if (described.length) radio.setAttribute('aria-describedby', described.map(([kind]) => `${id}-${kind}`).join(' '));
    return choice;
  }

  function renderList(project) {
    const signature = JSON.stringify(project.versions.map(({ name, from, note }) => [name, from, note]));
    if (signature !== shownVersions) {
      const hadFocus = list.contains(document.activeElement);
      list.replaceChildren(legend, ...project.versions.map((version, index) => versionChoice(version, index, project.open)));
      shownVersions = signature;
      if (hadFocus) focusOpenVersion();
    }
    for (const radio of list.querySelectorAll('input')) radio.checked = radio.value === project.open;
  }

  function update(project) {
    // A form describes the open version, so it closes when another version opens.
    if (shownName.textContent !== project.open) closeForm();
    shownName.textContent = project.open;
    renderList(project);
    const last = project.versions.length === 1;
    deleteButton.setAttribute('aria-disabled', String(last));
    if (last) deleteButton.setAttribute('aria-describedby', lastVersion.id);
    else deleteButton.removeAttribute('aria-describedby');
    lastVersion.hidden = !last;
    const hadFocus = panel.contains(document.activeElement);
    panel.hidden = last;
    if (last) panel.open = false;
    firstVersion.hidden = !last;
    if (last && hadFocus) host.menu.close({ focus: true });
  }

  function openForm(kind, opener) {
    const project = host.getProject();
    const open = openEntry(project);
    formKind = kind;
    formOpener = opener;
    submitButton.textContent = forms[kind].submit;
    for (const name of ['name', 'note']) {
      clearIssue(name);
      fields[name].container.hidden = !forms[kind].fields.includes(name);
    }
    fields.name.control.value = kind === 'branch' ? suggestName(project, open.name) : open.name;
    fields.note.control.value = kind === 'note' ? open.note ?? '' : '';
    // The one form serves the Menu's Project section (the first new version) and the panel: it opens under its opener's row.
    opener.closest('.studio-actions').after(form);
    form.hidden = false;
    const first = fields[forms[kind].fields[0]].control;
    first.focus();
    first.select();
  }

  function closeForm() {
    form.hidden = true;
    formKind = undefined;
  }

  /** The project after the form's operation, or the issue to show and the field it belongs to. */
  function formOperation(project) {
    const name = fields.name.control.value;
    const note = fields.note.control.value;
    const open = project.open;
    if (formKind === 'branch') {
      const result = branchVersion(project, { name, note });
      const at = result.issue && result.issue === noteIssue(note) ? 'note' : 'name';
      return { ...result, at, notice: () => `Created version ${result.project.open} from ${open}.`, change: {} };
    }
    if (formKind === 'rename') {
      const result = renameVersion(project, open, name);
      return { ...result, at: 'name', notice: () => `Renamed version ${open} to ${result.project.open}.`, change: { renamed: [open, result.project?.open] } };
    }
    const result = setNote(project, open, note);
    return { ...result, at: 'note', notice: () => `Saved the note of ${open}.`, change: {} };
  }

  async function submitForm() {
    clearIssue('name');
    clearIssue('note');
    const operation = formOperation(host.getProject());
    if (operation.issue) {
      showIssue(operation.at, operation.issue);
      return;
    }
    // Opening the new version can ask about unapplied text; a cancelled question leaves the form as it was.
    if (!await host.changeProject(operation.project, operation.notice(), operation.change)) return;
    closeForm();
    focusOpenVersion();
  }

  async function deleteOpenVersion(trigger) {
    const project = host.getProject();
    if (project.versions.length === 1) return;
    const name = project.open;
    const confirmed = await host.confirm({
      trigger,
      title: `Delete version ${name}?`,
      message: `This removes ${name} and its design from the project and cannot be undone. To keep a copy, cancel and choose Download this version in the Menu first.`,
      confirmLabel: 'Delete version',
    });
    if (!confirmed) return;
    const current = host.getProject();
    if (current.open !== name) return;
    const result = deleteVersion(current, name);
    if (await host.changeProject(result.project, `Deleted version ${name}. Opened ${result.project.open}.`, { deleted: name })) {
      focusOpenVersion();
    }
  }

  /** Add the example chosen in the field `choice` as a new version, and open it. */
  async function addExample(choice) {
    clearIssue(choice);
    const example = host.examples.find(entry => entry.id === fields[choice].control.value);
    if (!example) return;
    const project = host.getProject();
    const result = addVersion(project, { name: suggestName(project, example.id), design: example.model });
    if (result.issue) {
      showIssue(choice, result.issue);
      return;
    }
    const { open } = result.project;
    if (await host.changeProject(result.project, `Added the example ${example.label} as version ${open}.`, {})) focusOpenVersion();
  }

  list.addEventListener('change', async event => {
    const radio = event.target;
    if (!await host.openVersion(radio.value, radio)) update(host.getProject());
  });
  for (const button of root.querySelectorAll('[data-studio-version-action]')) {
    button.addEventListener('click', () => openForm(button.dataset.studioVersionAction, button));
  }
  deleteButton.addEventListener('click', event => void deleteOpenVersion(event.currentTarget));
  for (const button of root.querySelectorAll('[data-studio-add-example]')) {
    const choice = button.dataset.studioAddExample;
    button.addEventListener('click', () => void addExample(choice));
    fields[choice].control.addEventListener('change', () => clearIssue(choice));
  }
  form.addEventListener('submit', event => {
    event.preventDefault();
    void submitForm();
  });
  get('cancel').addEventListener('click', () => {
    closeForm();
    formOpener?.focus();
  });

  return { update };
}
