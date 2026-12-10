import { showStudioError } from './assistant-diagnostics.mjs';
import { unusedId } from './diagram-edit-utils.mjs';
import { number } from './editor-result-format.mjs';
import { actions, button, fieldGrid, node, textEntry } from './editor-forms.mjs';
import { fieldDefinitions } from './field-definitions.mjs';
import { functionalEditor, functionalText } from './functional-requirement.mjs';
import { scenarioDetails, scenarioEditor, scenarioSentence } from './scenario-editor.mjs';
import { checkScenario, scenarioChecks } from './scenario-checks.mjs';

const sections = { requirements: 'Functional requirements', scenarios: 'Quality attribute scenarios' };
const searchable = value => value && typeof value === 'object' ? Object.values(value).map(searchable).join(' ') : String(value ?? '');
const label = item => item.title || item.quality || item.stimulus || item.id;

function verdict(check) {
  const box = node('div', null, 'studio-scenario-verdict');
  const status = node('strong', check.status);
  if (check.status === 'Missed') status.className = 'studio-target-missed';
  box.append(status);
  if (check.actual != null) {
    const range = check.interval ? ' · 95% interval ' + check.interval.map(number).join('–') + ' ' + check.unit : '';
    box.append(node('span', 'Observed ' + number(check.actual) + ' ' + check.unit + range));
  }
  if (check.detail) box.append(node('span', check.detail));
  return box;
}

export function mountRequirements(root, host) {
  const get = name => root.querySelector('[data-studio-' + name + ']');
  const list = get('requirements-list');
  const content = get('requirements-content');
  const search = get('requirements-search');
  const status = get('requirements-status');
  const error = get('requirements-error');
  const results = get('scenario-results');
  let model;
  let result;
  let selected;
  let draft;
  let checkBox;
  const records = kind => model.review?.[kind] ?? [];
  const lookup = (kind, id) => records(kind).find(item => item.id === id);
  const current = () => selected && lookup(selected.kind, selected.id);
  const valueOf = (kind, item) => kind === 'scenarios' ? checkScenario(model, item, result).status : '';

  function renderList() {
    const query = search.value.trim().toLowerCase();
    list.replaceChildren();
    for (const [kind, title] of Object.entries(sections)) {
      const matches = records(kind).filter(item => searchable(item).toLowerCase().includes(query));
      list.append(node('h3', title + ' (' + matches.length + ')'));
      for (const item of matches) {
        const action = button('', () => choose(kind, item.id));
        action.className = 'studio-requirement-item';
        action.setAttribute('aria-pressed', String(selected?.kind === kind && selected.id === item.id));
        action.append(node('span', [item.id, valueOf(kind, item)].filter(Boolean).join(' · ')), node('strong', label(item)));
        list.append(action);
      }
    }
  }

  function refreshChecks() {
    if (!model) return;
    if (checkBox && current()) checkBox.replaceChildren(verdict(checkScenario(model, current(), result)));
    results.replaceChildren();
    if (!result || !records('scenarios').length) return;
    results.append(node('h3', 'Quality attribute scenarios'));
    for (const check of scenarioChecks(model, result)) {
      const row = node('div', null, 'studio-scenario-result');
      const scenario = lookup('scenarios', check.id);
      const open = button(check.id + ' · ' + label(scenario), () => {
        host.openView('requirements', { focus: true });
        choose('scenarios', check.id);
      });
      row.append(open, node('span', check.target), verdict(check));
      results.append(row);
    }
  }

  function display(focus = false) {
    content.replaceChildren();
    checkBox = undefined;
    error.textContent = '';
    status.textContent = '';
    if (!current()) {
      const kind = records('requirements').length ? 'requirements' : 'scenarios';
      selected = records(kind).length ? { kind, id: records(kind)[0].id } : null;
    }
    renderList();
    const item = current();
    const heading = node('h3', item ? label(item) : 'What should the system do?');
    heading.tabIndex = -1;
    if (!item) {
      content.append(heading,
        node('p', 'Start with a functional requirement. Add a quality attribute scenario to describe how well the system should respond. You can connect it to a model later.'));
      if (host.enabled()) content.append(button('Draft with assistant', () => host.ask(
        'Draft one user story and a linked six-part quality attribute scenario for review. Explain the proposed target and give me one assumption to check. My idea is ')));
    } else {
      const { kind, id } = selected;
      const functional = kind === 'requirements';
      const metadata = [id, functional ? (item.story ? 'User story' : 'Functional requirement') : item.quality || 'Quality attribute scenario'];
      const edit = button('Edit', () => start(kind, item));
      const remove = button('Delete', event => removeRecord(kind, item, event.currentTarget));
      content.append(node('p', metadata.join(' · '), 'studio-requirement-meta'), heading, actions(edit, remove));
      if (functional) {
        content.append(functionalText(item), node('h4', 'Linked quality attribute scenarios'));
        const links = actions();
        for (const row of records('scenarios').filter(entry => entry.requirement === id)) {
          links.append(button(row.id + ' · ' + label(row), () => choose('scenarios', row.id)));
        }
        links.append(button('Add linked scenario', () => start('scenarios', { requirement: id })));
        if (host.enabled()) links.append(button('Suggest scenarios', () => host.ask(
          'Suggest two risks for ' + id + '. Draft one measurable six-part quality attribute scenario for review. Show me how to choose a target for the other risk.')));
        content.append(links);
      } else {
        content.append(node('p', scenarioSentence(item), 'studio-scenario-sentence'), scenarioDetails(model, item));
        if (item.requirement) {
          const linked = lookup('requirements', item.requirement);
          content.append(linked ? button(linked.id + ' · ' + label(linked), () => choose('requirements', linked.id))
            : node('p', 'Missing functional requirement · ' + item.requirement));
        }
        if (item.metric && item.metric !== 'manual') {
          checkBox = node('div');
          checkBox.setAttribute('role', 'status');
          const check = button('Check scenario', () => {
            const measurement = checkScenario(model, item);
            if (measurement.field) {
              start(kind, item, measurement.field);
              showStudioError(error, measurement.detail);
              return;
            }
            if (host.simulate()) status.textContent = 'Checking the scenario…';
          });
          content.append(checkBox, actions(check, button('Open Results', () => host.openView('results', { focus: true })),
            button('Open Workloads', () => host.openView('workload-diagram', { focus: true }))));
        }
      }
    }
    refreshChecks();
    if (focus) heading.focus();
  }

  async function leaveDraft() {
    if (!draft?.dirty) return true;
    const editing = draft;
    const discard = await host.confirm({ title: 'Discard unsaved edits?', message: 'Your changes to this requirement will be lost.',
      trigger: document.activeElement, confirmLabel: 'Discard edits' });
    return discard && draft === editing;
  }

  async function choose(kind, id) {
    if (!await leaveDraft()) return;
    draft = undefined;
    selected = { kind, id };
    display(true);
  }

  async function removeRecord(kind, item, trigger) {
    if (!await host.confirm({ title: 'Delete ' + item.id + '?', confirmLabel: 'Delete', trigger,
      message: 'Other records will keep their references so you can reconnect them. You can undo this deletion.' })) return;
    if (current() !== item) return;
    if (save(kind, records(kind).filter(row => row.id !== item.id))) display(true);
  }

  function save(kind, rows) {
    return host.commitReview({ ...model.review, [kind]: rows });
  }

  function start(kind, item = {}, focusField) {
    status.textContent = '';
    error.textContent = '';
    checkBox = undefined;
    const functional = kind === 'requirements';
    const noun = functional ? 'functional requirement' : 'quality attribute scenario';
    const form = node('form', null, 'studio-form');
    const id = textEntry('ID', item.id ?? unusedId(functional ? 'FR-' : 'QS-', records(kind).map(record => record.id)), '', true);
    id.control.readOnly = Boolean(item.id);
    id.control.pattern = '[A-Za-z][A-Za-z0-9_\\-]{0,39}';
    id.control.maxLength = 40;
    id.control.title = 'Start with a letter. Use letters, digits, hyphens or underscores.';
    const title = textEntry('Title', item.title, functional ? fieldDefinitions.requirement.title : fieldDefinitions.scenario.title, functional);
    form.append(node('h3', (item.id ? 'Edit ' : 'New ') + noun), fieldGrid({ id, title }));
    const editor = functional ? functionalEditor(form, item, title.control) : scenarioEditor(form, model, item);
    const submit = button('Save ' + noun, null, 'submit');
    submit.className = 'studio-primary';
    form.append(actions(submit, button('Cancel', () => { draft = undefined; display(true); })));
    draft = { dirty: false, update: editor.update };
    form.addEventListener('input', () => { draft.dirty = true; error.textContent = ''; });
    form.addEventListener('invalid', event => {
      if (form.querySelector('input:invalid,select:invalid,textarea:invalid') !== event.target) return;
      const control = event.target;
      showStudioError(error, control.labels[0].textContent + ' · ' + control.validationMessage);
    }, true);
    form.addEventListener('submit', event => {
      event.preventDefault();
      if (item.id && JSON.stringify(lookup(kind, item.id)) !== JSON.stringify(item)) {
        showStudioError(error, 'This record changed in another editor. Copy your edits, cancel and reopen it to see the latest version.');
        return;
      }
      if (!item.id && lookup(kind, id.read())) {
        showStudioError(error, 'This ID is already in use. Choose a different ID.');
        id.control.focus();
        return;
      }
      const record = { ...item, id: id.read(), title: title.read() };
      const fields = editor.read();
      if (!fields) {
        showStudioError(error, 'Enter text for each acceptance criterion or remove the empty criterion.');
        return;
      }
      if (!functional) {
        delete record.threshold;
        delete record.deadlineMs;
      }
      Object.assign(record, fields);
      if (!record.title && record.story) record.title = record.story.iWant;
      for (const key of Object.keys(record)) if (record[key] == null || record[key] === '') delete record[key];
      const rows = item.id ? records(kind).map(row => row.id === item.id ? record : row) : [...records(kind), record];
      if (!save(kind, rows)) {
        showStudioError(error, 'Could not save this record. Check the reported issue and try again.');
        return;
      }
      draft = undefined;
      selected = { kind, id: record.id };
      search.value = '';
      display(true);
      status.textContent = 'Saved ' + record.id + '.';
    });
    content.replaceChildren(form);
    (editor.controls?.[focusField] ?? title).control.focus();
  }

  search.addEventListener('input', renderList);
  for (const [kind, name] of [['requirements', 'new-requirement'], ['scenarios', 'new-scenario']]) {
    get(name).addEventListener('click', async () => { if (await leaveDraft()) start(kind); });
  }
  return {
    hasDraft: () => Boolean(draft?.dirty),
    update(next, reset, run) {
      model = next;
      result = run;
      if (reset) {
        selected = draft = undefined;
        search.value = '';
      }
      if (draft) { draft.update?.(model); renderList(); refreshChecks(); }
      else display();
    },
    evidence(run) {
      result = run;
      if (!model) return;
      if (status.textContent === 'Checking the scenario…') status.textContent = '';
      renderList();
      refreshChecks();
    },
    selection: () => current() ? { ...selected } : null,
    refreshAssistant() { if (model && !draft) display(); },
  };
}
