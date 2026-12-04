import { validateArchitecture } from './analysis.mjs';
import { connectorScopeIds } from './diagram-connectors.mjs';
import { unusedId } from './diagram-edit-utils.mjs';
import { diagramScope } from './diagram-projection.mjs';
import { memberPortInUse } from './diagram-references.mjs';
import { isAvailabilityView } from './monitoring-filter.mjs';

/** Copy the selected occurrence, retaining its type and allocation with a fresh stream identity. */
export function duplicateDiagramComponent(model, view, member) {
  const next = structuredClone(model);
  const scope = diagramScope(next, view);
  const source = scope.instances.find(instance => instance.id === member.id);
  const streamIds = scope.instances.map(instance => instance.streamId ?? instance.id);
  const id = unusedId(`${source.id}-copy`, [...connectorScopeIds(scope), ...streamIds]);
  scope.instances.push({ ...source, id, ...(source.streamId !== undefined && { streamId: id }) });
  return { model: next, select: { kind: 'node', id: `instance:${id}` } };
}

function interfaceIssue(type, usedPorts, current) {
  for (const [direction, port] of usedPorts) {
    if (!type[direction].some(candidate => candidate.id === port.id && candidate.event === port.event)) {
      return `Needs ${direction === 'inputs' ? 'input' : 'output'} ${port.id} (${port.event}).`;
    }
    if (direction === 'inputs' && current.handlers.some(handler => handler.input === port.id) &&
      !type.handlers.some(handler => handler.input === port.id)) {
      return `Needs a handler for input ${port.id}.`;
    }
  }
  return '';
}

/** Offer type replacements that keep this occurrence's referenced interface and validate the draft. */
export function componentTypeChoices(model, view, member) {
  const current = model.types.find(type => type.id === member.type);
  const scope = diagramScope(model, view);
  const usedPorts = ['inputs', 'outputs'].flatMap(direction => current[direction]
    .filter(port => memberPortInUse(model, scope, `${member.id}.${port.id}`, direction)).map(port => [direction, port]));
  const draft = structuredClone(model);
  const placement = diagramScope(draft, view).instances.find(instance => instance.id === member.id);

  // The Architecture view does not show watchdogs, so a component there does not become one (spec section 6).
  const hidesWatchdogs = view.kind === 'topology' && !isAvailabilityView(view);
  return model.types.filter(type => type !== current).map(type => {
    let issue = hidesWatchdogs && type.watch ? 'Watchdogs are added in the Availability view.' : interfaceIssue(type, usedPorts, current);
    if (!issue) {
      placement.type = type.id;
      [issue] = validateArchitecture(draft).map(entry => entry.message);
    }
    return { id: type.id, issue };
  }).sort((first, second) => Number(Boolean(first.issue)) - Number(Boolean(second.issue)) || first.id.localeCompare(second.id));
}
