// A watchdog's Properties: the components it watches, and the keyboard and single-pointer way to change them (spec
// section 3), each button one edit through the host like a drag from the watchdog's port onto a component; and the
// fields of its type's Watch element with the sentence that states their consequence (spec section 6). A component's
// Properties in the Availability view offer the same edit from the other side: Watch with a watchdog.
import { diagramScope } from './diagram-projection.mjs';
import { actions, button, fieldGrid, node, numberField, readFields, selectField, subgroup } from './editor-forms.mjs';
import { watchdogChoices, watchedComponents, watchIssue } from './watch-edits.mjs';

/** Focus the watch field `which` ('component' or 'watchdog') of the re-rendered Properties, where the next choice is made. */
function refocus(pane, which) {
  pane.querySelector(`[data-studio-watch-choice="${which}"]`)?.focus({ preventScroll: true });
}

/** A field whose value is the input of the Watch button beside it: Properties does not save it as the element's own value. */
function actionField(label, choices, placeholder, which) {
  const choice = selectField(label, choices, '', placeholder);
  choice.control.required = false;
  choice.control.dataset.studioActionField = '';
  choice.control.dataset.studioWatchChoice = which;
  return choice;
}

/** The property key of the field Watch with a watchdog, which a finding's remedy and *Watch with a watchdog…* focus. */
export const watchWithField = 'watchWith';

/**
 * The field Watch with a watchdog of a component `record` and its button Watch, appended to `group`: the watchdogs of the
 * scope that can watch it, then a new watchdog of each kind. `host.watchWith(choice)` makes the edit.
 */
export function watchWithFields(group, record, { model, view, host }) {
  const choice = actionField('Watch with a watchdog', watchdogChoices(model, diagramScope(model, view), record.id), 'Choose a watchdog', 'watchdog');
  choice.control.dataset.studioField = watchWithField;
  const watch = button('Watch', () => {
    if (!choice.read()) {
      host.report('Choose a watchdog first.');
      return;
    }
    const pane = group.closest('form')?.parentElement;
    if (host.watchWith(choice.read()) && pane) refocus(pane, 'watchdog');
  });
  group.append(choice.wrapper, actions(watch));
}

function watchedRow(id, stop) {
  const row = node('li', null, 'studio-watch-row');
  row.append(node('span', id, 'studio-watch-member'), button(`Stop watching ${id}`, stop));
  return row;
}

/** The group Watched components of the selected watchdog `record`: one row per watched component, and a field to add one. */
export function watchedComponentsGroup(form, record, { model, view, host }) {
  const scope = diagramScope(model, view);
  const watched = watchedComponents(model, scope, record.id);
  const group = subgroup('Watched components');
  const pane = () => form.parentElement;
  const run = patch => {
    const owner = pane();
    if (host.update({ watched: patch }) && owner) refocus(owner, 'component');
  };
  if (watched.length) {
    const list = node('ul', null, 'studio-watch-list');
    list.append(...watched.map(id => watchedRow(id, () => run({ remove: id }))));
    group.append(list);
  } else {
    group.append(node('p', `${record.id} watches no component yet.`, 'studio-help'));
  }
  const candidates = scope.instances.filter(item => !watchIssue(model, scope, record.id, { kind: 'instance', record: item }))
    .map(item => ({ value: item.id }));
  const choice = actionField('Component to watch', candidates, 'Choose a component', 'component');
  const watch = button('Watch', () => {
    if (choice.read()) run({ add: choice.read() });
    else host.report('Choose a component to watch first.');
  });
  group.append(choice.wrapper, actions(watch));
  form.append(group);
}

const onFailureChoices = [{ value: 'restart', label: 'Restart the component' }, { value: 'report', label: 'Report only' }];

let sentenceIds = 0;

/** A help line under the fields that describes each control of `fields`, so it is read with them. */
function describedBy(fields, text) {
  const help = node('p', text, 'studio-help');
  help.id = `architecture-studio-watch-sentence-${++sentenceIds}`;
  for (const field of Object.values(fields)) field.control.setAttribute('aria-describedby', help.id);
  return help;
}

/**
 * The group Watch: a watchdog type's interval, timeout and reaction to a missed check, with `sentence` (from
 * `watchSentence`) under them when there is one. Returns the reader of `{ intervalMs, timeoutMs, onFailure }`.
 */
export function watchGroup(form, watch, sentence) {
  const group = subgroup('Watch');
  const fields = {
    intervalMs: numberField('Interval (ms)', watch.intervalMs),
    timeoutMs: numberField('Timeout (ms)', watch.timeoutMs),
    onFailure: selectField('On failure', onFailureChoices, watch.onFailure),
  };
  group.append(fieldGrid(fields));
  if (sentence) group.append(describedBy({ intervalMs: fields.intervalMs, timeoutMs: fields.timeoutMs }, sentence));
  form.append(group);
  return () => readFields(fields);
}
