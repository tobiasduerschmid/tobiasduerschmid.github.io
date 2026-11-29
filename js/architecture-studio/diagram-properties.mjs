import { diagramScope, diagramType } from './diagram-projection.mjs';
import { memberConnections } from './diagram-references.mjs';
import { actions, button, node } from './editor-forms.mjs';
import { behaviorProperties, componentTypeProperties } from './diagram-properties-behavior.mjs';
import { disclosure } from './diagram-properties-controls.mjs';
import { structureProperties } from './diagram-properties-structure.mjs';
import { experimentProperties, workloadProperties } from './diagram-properties-workload.mjs';
import { connectorArmsForMember, connectorDefinitionFor } from './diagram-connectors.mjs';
import { namedConnectorProperties } from './diagram-properties-connectors.mjs';
import { networkProperties } from './diagram-properties-network.mjs';
import { mountLiveDiagramProperties } from './diagram-live-properties.mjs';

const requiredRelationships = new Set(['allocation', 'binding', 'workload-target', 'workload-completion', 'trigger', 'alternative', 'network-settings']);
const namedConnectorItems = new Set(['connector-type', 'connector-instance', 'connector-attachment']);

export function canRemoveDiagramItem(item) {
  return Boolean(item && !item.readOnly && item.kind !== 'experiment' && !requiredRelationships.has(item.kind));
}

function selectItem(graph, selection, model) {
  if (!selection) return null;
  if (selection.kind === 'edge') return graph.edges.find(edge => edge.id === selection.id);
  if (selection.id === 'experiment') return { id: selection.id, kind: 'experiment', label: 'Experiment', record: model.experiment };
  return graph.nodes.find(item => item.id === selection.id);
}

function editSelected(form, item, view, model, activate) {
  if (item.kind === 'experiment') return experimentProperties(form, item.record);
  if (namedConnectorItems.has(item.kind)) return namedConnectorProperties(form, item, view, model, activate);
  if (item.kind === 'network-link' || item.kind === 'network-settings') return networkProperties(form, item, model);
  if (view.kind === 'behavior') return behaviorProperties(form, item, diagramType(model, view), model);
  if (item.kind === 'type') return componentTypeProperties(form, item.record);
  return workloadProperties(form, item, model) ?? structureProperties(form, item, view, model);
}

function headingFor(item) {
  const { from, to } = item.record;
  if (item.kind === 'connection') return `${from} → ${to}`;
  if (item.kind === 'network-link') return `${from} ${item.record.bidirectional ? '↔' : '→'} ${to}`;
  if (item.kind === 'connector-attachment') return `${item.connectorId}.${item.record.role} with ${item.record.endpoint}`;
  return item.label;
}

function removeLabel(item, view, model) {
  if (item.kind === 'network-link') return 'Remove device link';
  if (item.kind === 'connector-attachment') return 'Remove attachment';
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

function openActions(item, host) {
  const nestedView = item.open;
  if (!nestedView) return [];
  const behavior = nestedView.kind === 'behavior';
  const open = button(behavior ? 'Open behavior' : 'Open assembly', () => host.open(nestedView));
  if (behavior) return [open];
  const deployment = button('Open deployment roles', () => host.open({ kind: 'deployment', assembly: nestedView.assembly }));
  return [open, deployment];
}

function appendLayout(form, item, host) {
  if (!host.nudge) return;
  const controls = disclosure('Layout');
  const directions = [
    ['Move left', -24, 0], ['Move up', 0, -24], ['Move down', 0, 24], ['Move right', 24, 0],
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
  if (view.kind === 'library' || view.kind === 'behavior' || view.assembly) {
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
    const openers = [...openActions(item, host), ...host.revealActions(item).map(({ label, run }) => button(label, run))];
    if (openers.length) form.append(actions(...openers));
    const read = editSelected(form, item, view, model, next => {
      host.select(next);
      root.querySelector('h4')?.focus();
    });
    const buttons = [];
    if (read) {
      const save = button('Save properties', null, 'submit');
      save.dataset.studioDiagramSave = '';
      buttons.push(save);
    }
    if (canRemoveDiagramItem(item)) {
      buttons.push(button(removeLabel(item, view, model), host.remove));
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
    root.replaceChildren(heading, form);
    live.bind(form, read, status);
  }

  return {
    flush: live.flush,
    focusMilestone({ index, field }) {
      const group = root.querySelectorAll('[data-studio-milestone]')[index];
      if (!group) return false;
      group.closest('details').open = true;
      const controls = [...group.querySelectorAll('[data-studio-milestone-field]:not(:disabled)')];
      (controls.find(control => control.dataset.studioMilestoneField === field) ?? controls[0]).focus();
      return true;
    },
    update(graph, selection, view, model) {
      const key = [graph.key, selection?.kind, selection?.id];
      if (rendered?.model === model && key.every((value, index) => rendered.key[index] === value)) return;
      rendered = { model, key };
      render(graph, selection, view, model);
    },
  };
}
