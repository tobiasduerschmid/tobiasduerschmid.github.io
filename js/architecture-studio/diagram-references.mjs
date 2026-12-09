import { elaborateAssemblies } from './analysis.mjs';
import { diagramMembers, memberDefinition } from './diagram-projection.mjs';
import { addHost, authoredScopes, unusedId } from './diagram-edit-utils.mjs';
import { connectorMemberEndpoints } from './diagram-connectors.mjs';
import { renameNetworkHost } from './diagram-network.mjs';

export function updateWorkloadReferences(model, before, after, milestoneRenames = []) {
  const renamed = new Map(milestoneRenames);
  for (const scenario of model.review?.scenarios ?? []) {
    if (scenario.workload !== before) continue;
    scenario.workload = after;
    if (renamed.has(scenario.milestone)) scenario.milestone = renamed.get(scenario.milestone);
  }
  for (const { request } of model.tacticApplications ?? []) if (request.workloadId === before) request.workloadId = after;
}

export { authoredScopes };

function allOccurrences(model) {
  const paths = [];
  function visit(scope, parent) {
    for (const occurrence of scope.assemblies ?? []) {
      const path = [...parent, occurrence.id];
      const definition = memberDefinition(model, occurrence);
      paths.push({ scope, path: path.join('/'), definition });
      visit(definition, path);
    }
  }
  visit(model, []);
  return paths;
}

function claimInScope(model, scope, claim) {
  if (scope === model) return claim.inAssembly === undefined;
  return allOccurrences(model).some(item => item.path === claim.inAssembly && item.definition === scope);
}

function claimsWithMember(model, scope, oldId, newId) {
  const rename = ids => ids.map(id => id === oldId ? newId : id);
  const references = [];
  for (const claim of model.styleClaims ?? []) {
    if (!claimInScope(model, scope, claim)) continue;
    const ids = Array.isArray(claim.scope) ? claim.scope : claim.scope?.instances ?? [];
    if (!ids.includes(oldId) && !Object.values(claim.roles).some(role => role.includes(oldId))) continue;
    references.push(claim.id);
    if (newId) {
      claim.roles = Object.fromEntries(Object.entries(claim.roles).map(([role, members]) => [role, rename(members)]));
      if (Array.isArray(claim.scope)) claim.scope = rename(claim.scope);
      else if (claim.scope) claim.scope.instances = rename(claim.scope.instances);
    }
  }
  return references;
}

function substitution(value, replacements, requireDescendant = false) {
  for (const [before, after] of replacements) {
    if ((!requireDescendant && (value === before || value.startsWith(`${before}.`))) || value.startsWith(`${before}/`)) {
      return after + value.slice(before.length);
    }
    // Generated connector references also include the authored connector they copy.
    if (value.startsWith('@')) {
      const [, , ...rest] = value.split('/');
      const source = rest.join('/');
      if ((!requireDescendant && source === before) || source.startsWith(`${before}/`)) {
        return `${value.slice(0, value.length - source.length)}${after}${source.slice(before.length)}`;
      }
    }
  }
  return value;
}

const memberFields = ['instanceId', 'branchCompletion'];
const connectionFields = ['ingressConnectionId', 'connectionId'];

function tacticReferences(model, replacements, { rename, fields, requireDescendant = false }) {
  const changed = [];
  for (const { id, request } of model.tacticApplications ?? []) {
    for (const field of fields) {
      if (request[field] === undefined) continue;
      const updated = substitution(request[field], replacements, requireDescendant);
      if (updated === request[field]) continue;
      changed.push(id);
      if (rename) request[field] = updated;
    }
  }
  return changed;
}

function affectedMemberTactics(model, scope, replacements, rename, id) {
  const found = tacticReferences(model, replacements, { rename, fields: memberFields });
  if (!scope.assemblies?.some(item => item.id === id)) return found;
  return [...found, ...tacticReferences(model, replacements, { rename, fields: connectionFields, requireDescendant: true })];
}

function atEachOccurrence(model, scope, oldId, nextId) {
  if (scope === model) return [[oldId, nextId]];
  return allOccurrences(model).filter(item => item.definition === scope)
    .map(item => [`${item.path}/${oldId}`, `${item.path}/${nextId}`]);
}

function definitionPort(model, scope, address, direction) {
  const [memberId, portId] = address.split('.');
  const member = diagramMembers(scope).find(item => item.id === memberId);
  const definition = member && memberDefinition(model, member);
  if (!definition) return null;
  if (!definition.hostRoles) return { definition, portId };
  const boundary = definition[direction].find(port => port.id === portId);
  if (!boundary) return null;
  return definitionPort(model, definition, direction === 'outputs' ? boundary.from : boundary.to, direction);
}

export function routingAttachmentForOutput(model, scope, address) {
  const source = definitionPort(model, scope, address, 'outputs');
  return source?.definition.routes?.find(route => route.output === source.portId);
}

function routingWeights(model, scope, link) {
  if (link.mode !== 'dispatch') return undefined;
  return routingAttachmentForOutput(model, scope, link.from)?.weights;
}

export function routeDestinationWeight(model, scope, link) {
  return routingWeights(model, scope, link)?.[link.to];
}

function routingDestinations(model) {
  const known = new Map();
  for (const scope of authoredScopes(model)) {
    for (const link of scope.connections) {
      const weights = routingWeights(model, scope, link);
      if (weights) known.set(link, { weights, address: link.to, value: weights[link.to] });
    }
  }
  return known;
}

function readdress(model, scope, substitute, routing) {
  for (const link of scope.connections) {
    link.from = substitute(link.from, 'outputs');
    link.to = substitute(link.to, 'inputs');
    const binding = routing.get(link);
    if (binding?.value !== undefined && !Object.hasOwn(binding.weights, link.to)) binding.weights[link.to] = binding.value;
  }
  for (const port of scope.inputs ?? []) port.to = substitute(port.to, 'inputs');
  for (const port of scope.outputs ?? []) port.from = substitute(port.from, 'outputs');
  for (const { arm, side } of connectorMemberEndpoints(model, scope)) arm.endpoint = substitute(arm.endpoint, side);
  if (scope !== model) return;
  for (const workload of model.workloads) {
    workload.target = substitute(workload.target, 'inputs');
    workload.completion = substitute(workload.completion, 'outputs');
    for (const assertion of workload.assertions ?? []) assertion.output = substitute(assertion.output, 'outputs');
    for (const milestone of workload.observations ?? []) milestone.output = substitute(milestone.output, 'outputs');
  }
}

function trimOldWeights(routing) {
  for (const [link, binding] of routing) {
    if (binding.address === link.to || binding.value === undefined) continue;
    const stillUsed = [...routing].some(([other, candidate]) => candidate.weights === binding.weights && other.to === binding.address);
    if (!stillUsed) delete binding.weights[binding.address];
  }
}

export function renameMember(model, scope, before, after) {
  if (before === after) return;
  if ([...diagramMembers(scope), ...(scope.connectorInstances ?? [])].some(item => item.id === after)) {
    throw new Error('This scope already has a member with that identifier.');
  }
  const routing = routingDestinations(model);
  readdress(model, scope, address => address.startsWith(`${before}.`) ? `${after}${address.slice(before.length)}` : address, routing);
  trimOldWeights(routing);
  claimsWithMember(model, scope, before, after);
  const replacements = atEachOccurrence(model, scope, before, after);
  affectedMemberTactics(model, scope, replacements, true, before);
  for (const claim of model.styleClaims ?? []) {
    if (claim.inAssembly) claim.inAssembly = substitution(claim.inAssembly, replacements);
  }
}

export function renameDefinitionPort(model, type, direction, before, after, assembly = false) {
  if (before === after) return;
  const routing = routingDestinations(model);
  for (const scope of authoredScopes(model)) {
    const uses = assembly ? (scope.assemblies ?? []).filter(item => item.definition === type.id)
      : scope.instances.filter(item => item.type === type.id);
    if (!uses.length) continue;
    const ids = new Set(uses.map(item => item.id));
    function substitute(address, side) {
      const [id, port] = address.split('.');
      return side === direction && ids.has(id) && port === before ? `${id}.${after}` : address;
    }
    readdress(model, scope, substitute, routing);
    if (direction === 'outputs') {
      const replacements = uses.flatMap(item => atEachOccurrence(model, scope, `${item.id}.${before}`, `${item.id}.${after}`));
      tacticReferences(model, replacements, { rename: true, fields: ['branchCompletion'] });
    }
  }
  trimOldWeights(routing);
}

export function renameConnection(model, scope, before, after) {
  if (before !== after) tacticReferences(model, atEachOccurrence(model, scope, before, after), { rename: true, fields: connectionFields });
}

/** The ids of the scope's connections, connectors, boundary ports and workloads with an address the predicate matches. */
function referencingRecords(model, scope, predicate) {
  const ids = new Set();
  const uses = (record, ...ends) => { if (ends.some(([address, side]) => address !== undefined && predicate(address, side))) ids.add(record.id); };
  for (const link of scope.connections) uses(link, [link.from, 'outputs'], [link.to, 'inputs']);
  for (const { connector, arm, side } of connectorMemberEndpoints(model, scope)) uses(connector, [arm.endpoint, side]);
  for (const port of scope.inputs ?? []) uses(port, [port.to, 'inputs']);
  for (const port of scope.outputs ?? []) uses(port, [port.from, 'outputs']);
  for (const workload of scope.workloads ?? []) {
    uses(workload, [workload.target, 'inputs'], [workload.completion, 'outputs'],
      ...(workload.assertions ?? []).map(assertion => [assertion.output, 'outputs']),
      ...(workload.observations ?? []).map(milestone => [milestone.output, 'outputs']));
  }
  return [...ids];
}

function checkReferencedAddress(model, scope, predicate) {
  return referencingRecords(model, scope, predicate).length > 0;
}

/** Check an individual member endpoint without treating other occurrences of its type as uses. */
export function memberPortInUse(model, scope, address, direction) {
  if (checkReferencedAddress(model, scope, (candidate, side) => candidate === address && side === direction)) return true;
  return direction === 'outputs' && tacticReferences(model, atEachOccurrence(model, scope, address, '!removed'), { fields: ['branchCompletion'] }).length > 0;
}

export function memberConnections(scope, id) {
  const endpoint = `${id}.`;
  return scope.connections.filter(link => link.from.startsWith(endpoint) || link.to.startsWith(endpoint));
}

export function requireUnusedMember(model, scope, id) {
  const replacements = atEachOccurrence(model, scope, id, '!removed');
  const containsClaim = (model.styleClaims ?? []).some(claim => claim.inAssembly && substitution(claim.inAssembly, replacements) !== claim.inAssembly);
  if (checkReferencedAddress(model, scope, address => address.startsWith(`${id}.`)) || containsClaim
    || claimsWithMember(model, scope, id).length || affectedMemberTactics(model, scope, replacements, false, id).length) {
    throw new Error('This member is still referenced. Update the workloads, bindings, styles or tactics that use it first.');
  }
}

/** The ids of the applied tactics that refer to connection `id` of `scope`, at every occurrence of the scope. */
export function connectionTactics(model, scope, id) {
  return tacticReferences(model, atEachOccurrence(model, scope, id, '!removed'), { fields: connectionFields });
}

export function requireUnusedConnection(model, scope, id) {
  if (tacticReferences(model, atEachOccurrence(model, scope, id, '!removed'), { fields: connectionFields }).length) {
    throw new Error('This connection is referenced by a saved tactic application. Remove or revise that application first.');
  }
}

/**
 * The ids of what refers to port `id` of the type (or assembly definition) on any of its occurrences in any scope:
 * connections, connectors, boundary ports, workloads and applied tactics.
 */
export function portReferences(model, type, direction, id, assembly = false) {
  const users = new Set();
  for (const scope of authoredScopes(model)) {
    const uses = assembly ? (scope.assemblies ?? []).filter(item => item.definition === type.id)
      : scope.instances.filter(item => item.type === type.id);
    if (!uses.length) continue;
    const ids = new Set(uses.map(item => item.id));
    const matches = (address, side) => {
      const [member, port] = address.split('.');
      return side === direction && ids.has(member) && port === id;
    };
    for (const user of referencingRecords(model, scope, matches)) users.add(user);
    if (direction === 'outputs') {
      const outputRefs = uses.flatMap(item => atEachOccurrence(model, scope, `${item.id}.${id}`, '!removed'));
      for (const tactic of tacticReferences(model, outputRefs, { fields: ['branchCompletion'] })) users.add(tactic);
    }
  }
  return [...users];
}

export function requireUnusedPort(model, type, direction, id, assembly = false) {
  const users = portReferences(model, type, direction, id, assembly);
  if (users.length) {
    throw new Error(`This port is still referenced by a connection, workload, boundary, or tactic (${users.join(', ')}). Edit those references first.`);
  }
}

function roleBindings(model, definition, apply) {
  for (const scope of authoredScopes(model)) {
    for (const occurrence of scope.assemblies ?? []) {
      if (occurrence.definition === definition.id) apply(occurrence, scope);
    }
  }
}

export function amendHostRoles(model, definition, nextRoles) {
  const removed = definition.hostRoles.filter(role => !nextRoles.includes(role));
  const added = nextRoles.filter(role => !definition.hostRoles.includes(role));
  if (definition.instances.some(item => removed.includes(item.host))
    || (definition.assemblies ?? []).some(item => Object.values(item.hosts).some(role => removed.includes(role)))) {
    throw new Error('A member uses one of these host roles. Reassign its deployment before removing the role.');
  }
  definition.hostRoles = nextRoles;
  roleBindings(model, definition, (occurrence, scope) => {
    for (const role of removed) delete occurrence.hosts[role];
    if (!added.length) return;
    if (scope !== model && !scope.hostRoles.length) amendHostRoles(model, scope, ['processor']);
    const fallback = scope === model ? model.hosts[0]?.id ?? addHost(model) : scope.hostRoles[0];
    for (const role of added) occurrence.hosts[role] = fallback;
  });
}

export function addHostRole(model, scope) {
  const id = unusedId('host', scope.hostRoles);
  amendHostRoles(model, scope, [...scope.hostRoles, id]);
  return id;
}

export function defaultHost(model, scope) {
  return scope === model ? model.hosts[0]?.id ?? addHost(model) : scope.hostRoles[0] ?? addHostRole(model, scope);
}

function replaceHostInScope(scope, before, after) {
  for (const instance of scope.instances) if (instance.host === before) instance.host = after;
  for (const occurrence of scope.assemblies ?? []) {
    for (const [role, host] of Object.entries(occurrence.hosts)) if (host === before) occurrence.hosts[role] = after;
  }
}

export function changeHostId(model, scope, before, after) {
  if (before === after) return;
  replaceHostInScope(scope, before, after);
  if (scope === model) {
    renameNetworkHost(model, before, after);
    for (const { request } of model.tacticApplications ?? []) {
      for (const replica of request.replicas ?? []) if (replica.host === before) replica.host = after;
    }
    return;
  }
  if (scope.hostRoles.includes(after)) throw new Error('This scope already has that host role.');
  scope.hostRoles[scope.hostRoles.indexOf(before)] = after;
  roleBindings(model, scope, occurrence => {
    occurrence.hosts[after] = occurrence.hosts[before];
    delete occurrence.hosts[before];
  });
}

function authoredConnectorPaths(model) {
  const paths = new Map();
  for (const [index, scope] of authoredScopes(model).entries()) {
    const prefix = index === 0 ? '' : `assemblyLibrary[${index - 1}].`;
    for (const [position, link] of scope.connections.entries()) paths.set(`${prefix}connections[${position}]`, link);
  }
  return paths;
}

function expandedOutputGroups(model, changed) {
  const authored = authoredConnectorPaths(model);
  const expansion = elaborateAssemblies(model);
  const groups = new Map();
  const destinations = new Map();
  for (const link of expansion.model.connections) {
    const source = authored.get(expansion.sourceMap.connections[link.id].path);
    const group = groups.get(link.from) ?? new Set();
    if (source) group.add(source);
    groups.set(link.from, group);
    const address = `${link.from}/${link.to}`;
    const earlier = destinations.get(address);
    if (earlier && (earlier === changed || source === changed)) throw new Error('This output already connects to that input through an assembly binding.');
    destinations.set(address, source);
  }
  return [...groups.values()];
}

/** Collect authored connectors that share one operative output, including public aliases. */
export function connectorSiblings(model, scope, link) {
  const siblings = new Set(scope.connections.filter(item => item.from === link.from));
  if (model.assemblies?.length) {
    const groups = expandedOutputGroups(model, link);
    let count;
    do {
      count = siblings.size;
      for (const group of groups) {
        if ([...group].some(item => siblings.has(item))) for (const item of group) siblings.add(item);
      }
    } while (count !== siblings.size);
  }
  siblings.delete(link);
  return [...siblings];
}
