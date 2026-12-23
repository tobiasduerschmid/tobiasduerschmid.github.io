import { diagramScope, diagramType } from './diagram-projection.mjs';
import { memberConnections } from './diagram-references.mjs';
import { actions, button, node, subgroup } from './editor-forms.mjs';
import { behaviorProperties, componentTypeProperties } from './diagram-properties-behavior.mjs';
import { disclosure } from './diagram-properties-controls.mjs';
import { ruleList } from './diagram-properties-rules.mjs';
import { responsibilityList } from './diagram-properties-responsibilities.mjs';
import { structureProperties } from './diagram-properties-structure.mjs';
import { experimentProperties, workloadProperties } from './diagram-properties-workload.mjs';
import { connectorArmsForMember, connectorDefinitionFor, connectorType } from './diagram-connectors.mjs';
import { isMonitoringType } from './connector-catalog.mjs';
import { namedConnectorProperties } from './diagram-properties-connectors.mjs';
import { connectorElementProperties } from './diagram-properties-connector-elements.mjs';
import { networkProperties } from './diagram-properties-network.mjs';
import { mountLiveDiagramProperties } from './diagram-live-properties.mjs';
import { effectiveValues, tacticsFor, watchOfferFor } from './tactic-catalog.mjs';
import { watchWithFields } from './diagram-properties-watch.mjs';
import { isAvailabilityView } from './monitoring-filter.mjs';
import { codeTargetLabel } from './code-targets.mjs';
import { eventTypeProperties, generalizationProperties } from './diagram-properties-event-type.mjs';
import { withArticle } from './event-type-edits.mjs';
import { describedBy, givenParts, markGivenParts } from './diagram-properties-given.mjs';

const requiredRelationships = new Set(['allocation', 'binding', 'workload-target', 'workload-completion', 'trigger', 'alternative', 'network-settings']);
const networkItems = new Set(['network-link', 'network-settings', 'site', 'site-link']);
const namedConnectorItems = new Set(['connector-type', 'connector-instance', 'connector-attachment']);

export function canRemoveDiagramItem(item) {
  return Boolean(item && !item.readOnly && item.removable !== false && item.kind !== 'experiment' && !requiredRelationships.has(item.kind));
}

function selectItem(graph, selection, model) {
  if (!selection) return null;
  if (selection.kind === 'edge') return graph.edges.find(edge => edge.id === selection.id);
  if (selection.id === 'experiment') return { id: selection.id, kind: 'experiment', label: 'Experiment', record: model.experiment };
  return graph.nodes.find(item => item.id === selection.id);
}

function editSelected(form, item, view, model, activate, host) {
  if (item.kind === 'experiment') return experimentProperties(form, item.record);
  if (item.kind === 'connector-element') return connectorElementProperties(form, item);
  if (item.kind === 'event-type') return eventTypeProperties(form, model, item, host.rules);
  if (item.kind === 'generalization') return generalizationProperties(form, item);
  if (namedConnectorItems.has(item.kind)) return namedConnectorProperties(form, item, view, model, activate);
  if (namedConnectorItems.has(item.kind)) return namedConnectorProperties(form, item, view, model, activate, host.exercise?.offeredChoices);
  if (networkItems.has(item.kind)) return networkProperties(form, item, model);
  if (view.kind === 'behavior') return behaviorProperties(form, item, diagramType(model, view), model);
  if (item.kind === 'type') {
    const read = componentTypeProperties(form, item.record);
    // A type selected in Components is defined here, under its ID: what it is responsible for, then its behavior as
    // sentences (spec section 3).
    if (view.kind === 'library') {
      responsibilityList(form, model, item.record, host.rules);
      ruleList(form, model, item.record, host.rules, { actions: true, given: host.exercise?.isGiven(['types', item.record.id]) });
    }
    return read;
  }
  return workloadProperties(form, item, model, host) ?? structureProperties(form, item, view, model, host);
}

function headingFor(item) {
  const { from, to } = item.record;
  if (item.kind === 'connection') return `Connector ${item.record.id}`;
  if (item.kind === 'generalization') return `${item.record.type} is ${withArticle(item.record.parent)}`;
  if (item.kind === 'network-link') return `${from} ${item.record.bidirectional ? '↔' : '→'} ${to}`;
  if (item.kind === 'site-link') return `${from} ↔ ${to}`;
  if (item.kind === 'connector-attachment') return `${item.connectorId}.${item.record.role} with ${item.record.endpoint}`;
  return item.label;
}

function removeLabel(item, view, model) {
  if (item.kind === 'network-link') return 'Remove device link';
  if (item.kind === 'site-link') return 'Remove site link';
  if (item.kind === 'connector-attachment') return 'Remove attachment';
  if (item.kind === 'event-type') return 'Remove event type';
  if (item.kind === 'generalization') return 'Remove generalization';
  if (item.kind === 'connector-instance') {
    const count = item.record.attachments.length;
    return count ? `Remove with ${count} ${count === 1 ? 'attachment' : 'attachments'}` : 'Remove connector';
  }
  if (view.kind === 'library' || !['instance', 'assembly'].includes(item.kind)) return 'Remove';
  const scope = diagramScope(model, view);
  const count = memberConnections(scope, item.record.id).length + connectorArmsForMember(scope, item.record.id).length;
  if (!count) return 'Remove';
  return `Remove with ${count} ${count === 1 ? 'connection' : 'connections'}`;
}

function nestedActions(item, view, model, host) {
  if (item.kind === 'connector-instance') {
    // A monitoring connector's elements are fixed (spec section 3), so it has no copy to customize.
    return isMonitoringType(connectorType(model, item.record.type)) ? [] : [button('Customize a copy', host.customizeConnector)];
  }
  const nestedView = item.open;
  if (!nestedView) return [];
  if (nestedView.kind === 'connector') return [button('Open connector', () => host.open(nestedView))];
  const behavior = nestedView.kind === 'behavior';
  // A type in Components opens, is placed and is duplicated from the actions of its rule list.
  if (behavior && view.kind === 'library' && item.kind === 'type') return [];
  const open = button(behavior ? 'Open behavior' : 'Open assembly', () => host.open(nestedView));
  if (behavior) return [open];
  const deployment = button('Open deployment roles', () => host.open({ kind: 'deployment', assembly: nestedView.assembly }));
  return [open, deployment];
}

/** The Code button, offered for every item whose Code view would show code. */
function codeAction(item, model, host) {
  const target = host.codeTarget?.(item);
  if (!target) return [];
  const code = button('Code', () => host.showCode(target));
  code.setAttribute('aria-label', `Show ${codeTargetLabel(target, model)} as code`);
  code.dataset.studioShowCode = '';
  return [code];
}

function openActions(item, view, model, host) {
  return [...nestedActions(item, view, model, host), ...codeAction(item, model, host)];
}

function appendLayout(form, item, host) {
  if (!host.nudge) return;
  const controls = disclosure('Layout');
  const directions = [
    ['Move left', -1, 0], ['Move up', 0, -1], ['Move down', 0, 1], ['Move right', 1, 0],
  ];
  const move = directions.map(([label, x, y]) => button(label, () => host.nudge(item.id, x, y)));
  if (host.place) move.push(button('Place on diagram', () => host.place(item.id)));
  controls.append(actions(...move));
  form.append(controls);
}

function reconnectActions(item, host) {
  return (item.rewire ?? []).map(end => button(end === 'from' ? 'Move source' : 'Move destination',
    event => host.startReconnect(end, event.currentTarget, { focusCandidate: true })));
}

function appendOwnership(form, item, view) {
  if (view.kind === 'library' || view.kind === 'behavior' || view.assembly || (view.kind === 'connector' && !item.locked)) {
    form.append(node('p', 'Edits here affect every use of this definition.', 'studio-help'));
  } else if (['instance', 'assembly', 'connector-instance'].includes(item.kind)) {
    form.append(node('p', 'These properties apply to this instance.', 'studio-help'));
  }
}

function definitionFor(item, view) {
  if (namedConnectorItems.has(item.kind)) return connectorDefinitionFor(item, view);
  if (item.kind === 'network-link') return item.id;
  if (item.kind === 'route') {
    return typeof item.record.policy === 'string' ? `library:${item.record.policy}` : `component:${view.typeId}`;
  }
  if (item.kind === 'type') return `component:${item.record.id}`;
  if (view.kind === 'library' && item.kind === 'assembly') return `assembly-definition:${item.record.id}`;
  if (view.assembly && ['connection', 'instance', 'assembly', 'host-role'].includes(item.kind)) {
    return `assembly-definition:${view.assembly}:${item.kind}:${item.record.id}`;
  }
  if (view.assembly && ['binding', 'input', 'output'].includes(item.kind)) {
    return `assembly-definition:${view.assembly}:port:${item.record.id}`;
  }
  if (['instance', 'host', 'connection', 'assembly', 'workload'].includes(item.kind)) return item.id;
  return view.kind === 'behavior' ? `component:${view.typeId}` : null;
}

const fieldControl = (root, field) => root.querySelector(`[data-studio-field="${CSS.escape(field)}"]:not(:disabled)`);

/** Beside each authored field that an applied tactic replaces, say which value runs and which tactic sets it. */
function appendEffectiveValues(form, values) {
  for (const { field, text } of values) {
    const control = fieldControl(form, field);
    if (!control) continue;
    const note = node('p', text, 'studio-help studio-effective-value');
    note.id = `${control.id}-effective`;
    control.parentElement.append(note);
    control.setAttribute('aria-describedby', [control.getAttribute('aria-describedby'), note.id].filter(Boolean).join(' '));
  }
}

const decouplingNote = 'Changing the connector type edits the design. A tactic records the change as a named decision you can compare and remove.';

/**
 * The tactics that apply to the selected component or blocking call: each recorded tactic opens the tactic form
 * prefilled. A component can also be watched with a watchdog: the Availability view offers the field for it, and the
 * Architecture view a button that opens that field there (spec section 6).
 */
function appendTactics(form, item, view, model, host) {
  // On an exercise page, a tactic the exercise does not offer is not listed.
  const offers = (host.useTactic ? tacticsFor(item, view, model) : [])
    .filter(({ tactic }) => host.exercise?.offersTactic(tactic) ?? true);
  // A watchdog is a component kind: where an exercise offers none, a component cannot be watched with one.
  const watch = host.watchWith && (host.exercise?.offersWatchdogs ?? true) && watchOfferFor(item, view);
  if (!offers.length && !watch) return;
  const group = subgroup('Tactics');
  group.classList.add('studio-element-tactics');
  if (item.kind === 'connection') group.append(node('p', decouplingNote, 'studio-help'));
  const buttons = offers.map(({ tactic, label }) => button(label, () => host.useTactic(tactic, item)));
  if (watch && !isAvailabilityView(view)) buttons.push(button(watch.label, () => host.watchWithWatchdog(item)));
  if (buttons.length) group.append(actions(...buttons));
  form.append(group);
  if (watch && isAvailabilityView(view)) watchWithFields(group, item.record, { model, view, host });
}

function openInvalidDetails(form) {
  form.addEventListener('invalid', event => {
    for (let details = event.target.closest('details'); details; details = details.parentElement.closest('details')) {
      details.open = true;
    }
  }, true);
}

/** Mount the contextual editor. The host is the only owner of model commits and diagram navigation. */
export function mountDiagramProperties(root, host) {
  const live = mountLiveDiagramProperties(root, host);
  let rendered;
  // The fields of a type's forms that wait to commit (diagram-properties-commit.mjs), one flush per form, flushed with
  // the live fields.
  let heldForms = [];
  const rulesHost = { ...host.rules, hold: flush => { heldForms.push(flush); } };
  const formHost = { ...host, rules: rulesHost };
  function flush() {
    for (const held of heldForms) held();
    live.flush();
  }

  function render(graph, selection, view, model) {
    const item = selectItem(graph, selection, model);
    if (!item) {
      root.replaceChildren(node('p', 'Select a diagram element to see its properties.', 'studio-help'));
      live.bind();
      return;
    }
    const heading = node('h4', headingFor(item), 'studio-diagram-selection-title');
    heading.tabIndex = -1;
    const form = node('form', null, 'studio-form studio-diagram-properties-form');
    form.setAttribute('aria-label', `${heading.textContent} properties`);
    appendOwnership(form, item, view);
    const reconnect = reconnectActions(item, host);
    if (reconnect.length) form.append(actions(...reconnect));
    const openers = [...openActions(item, view, model, host), ...host.revealActions(item).map(({ label, run }) => button(label, run))];
    if (openers.length) form.append(actions(...openers));
    heldForms = [];
    const read = editSelected(form, item, view, model, next => {
      host.select(next);
      root.querySelector('h4')?.focus();
    }, formHost);
    if (host.inspection) appendEffectiveValues(form, effectiveValues(item, view, host.inspection()));
    appendTactics(form, item, view, model, host);
    // On an exercise page: the note that names what is given of this element, and its given fields unavailable.
    const given = givenParts(item, view, host.exercise);
    const givenNote = given && markGivenParts(form, given);
    const buttons = [];
    if (read && !given?.whole) {
      const save = button('Save properties', null, 'submit');
      save.dataset.studioDiagramSave = '';
      buttons.push(save);
    }
    if (canRemoveDiagramItem(item)) {
      // A record the exercise keeps cannot be removed: the action stays in its place, unavailable, with the reason.
      const remove = button(removeLabel(item, view, model), given?.kept ? null : host.remove);
      if (given?.kept) {
        remove.setAttribute('aria-disabled', 'true');
        describedBy(remove, givenNote);
      }
      buttons.push(remove);
    }
    if (buttons.length) form.append(actions(...buttons));
    if (selection.kind === 'node' && !['experiment', 'network-settings'].includes(item.kind)) appendLayout(form, item, host);
    const definition = definitionFor(item, view);
    if (definition && host.openDefinition) {
      form.append(button('Inspect executable definition', () => host.openDefinition(definition)));
    }
    const status = node('p', '', 'studio-notice');
    status.setAttribute('role', 'status');
    form.append(status);
    openInvalidDetails(form);
    // In a mission of an embedding page: only the fields it shows of this kind of element.
    host.exercise?.reduceProperties?.(form, item.kind);
    root.replaceChildren(heading, form);
    live.bind(form, read, status);
  }

  return {
    flush,
    /** The visible label of the selected element's property `field`, or null when the form has no such field. */
    fieldLabel(field) {
      const control = fieldControl(root, field);
      return control?.labels[0]?.textContent ?? null;
    },
    /** Focus the selected element's property `field`, opening any disclosure that holds it. */
    focusField(field) {
      const control = fieldControl(root, field);
      if (!control) return false;
      for (let details = control.closest('details'); details; details = details.parentElement.closest('details')) details.open = true;
      control.focus();
      return true;
    },
    focusMilestone({ index, field }) {
      const group = root.querySelectorAll('[data-studio-milestone]')[index];
      if (!group) return false;
      group.closest('details').open = true;
      const controls = [...group.querySelectorAll('[data-studio-milestone-field]:not(:disabled)')];
      (controls.find(control => control.dataset.studioMilestoneField === field) ?? controls[0]).focus();
      return true;
    },
    update(graph, selection, view, model) {
      // Architecture and Availability share a graph key; their Properties differ, so the view's concern is part of the key.
      const key = [graph.key, view.concern, selection?.kind, selection?.id];
      if (rendered?.model === model && key.every((value, index) => rendered.key[index] === value)) return;
      rendered = { model, key };
      render(graph, selection, view, model);
    },
  };
}
