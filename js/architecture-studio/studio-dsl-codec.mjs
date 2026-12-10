import { keyword, fail } from './studio-dsl-schema.mjs';
import { ArchitectureDslError, byteLength, DslLocations, formatDsl, maximumDesignBytes, maximumFileLength, parseDslSyntax } from './studio-dsl-syntax.mjs';
import { systemSectionNames, viewGrammar } from './studio-dsl-views.mjs';

export { ArchitectureDslError };

const rootView = { kind: 'topology' };
const possibleExtraSection = new RegExp(`\\b(?:${systemSectionNames.join('|')})\\b`, 'i');

function ownerOf(model, view) {
  if (view.assembly === undefined) return { owner: model, path: '' };
  const position = (model.assemblyLibrary ?? []).findIndex(item => item.id === view.assembly);
  if (position < 0) throw new ArchitectureDslError(`The assembly definition ${view.assembly} is unavailable.`);
  return { owner: model.assemblyLibrary[position], path: `assemblyLibrary[${position}]` };
}

function typeIndex(model, view) {
  const position = model.types.findIndex(type => type.id === view.typeId);
  if (position < 0) throw new ArchitectureDslError(`The component type ${view.typeId} is unavailable.`);
  return position;
}

function connectorTypeIndex(model, view) {
  const position = (model.connectorTypes ?? []).findIndex(type => type.id === view.typeId);
  if (position < 0) throw new ArchitectureDslError(`The connector type ${view.typeId} is unavailable.`);
  return position;
}

/** The authored record a single-definition view edits, with its path: a component type's behavior or a connector type. */
function definitionOf(model, view) {
  if (view.kind === 'behavior') return { collection: 'types', position: typeIndex(model, view), declaration: 'Behavior', noun: 'component' };
  if (view.kind === 'connector') {
    return { collection: 'connectorTypes', position: connectorTypeIndex(model, view), declaration: 'ConnectorType', noun: 'connector type' };
  }
  return null;
}

function deploymentData(model, view) {
  const { owner } = ownerOf(model, view);
  const resources = owner === model ? {
    hosts: model.hosts, sites: model.sites, siteLinks: model.siteLinks, networkLinks: model.networkLinks, eventSizes: model.eventSizes,
  } : { id: owner.id, hostRoles: owner.hostRoles };
  return {
    ...resources,
    allocations: owner.instances.map(({ id, host }) => ({ instance: id, host })),
    bindings: (owner.assemblies ?? []).flatMap(({ id, hosts }) => Object.entries(hosts)
      .map(([role, host]) => ({ memberRole: `${id}.${role}`, host }))),
  };
}

function sourceData(model, view) {
  const definition = definitionOf(model, view);
  if (definition) return model[definition.collection][definition.position];
  if (view.kind === 'deployment') return deploymentData(model, view);
  if (view.kind === 'topology' && view.assembly) return ownerOf(model, view).owner;
  if (view.kind === 'topology' && view.notation === 'document') {
    return {
      ...model,
      instances: model.instances.map(instance => ({ ...instance, host: undefined })),
      assemblies: model.assemblies?.map(assembly => ({ ...assembly, hosts: {} })),
      librarySection: model, deploymentSection: deploymentData(model, {}), workloadsSection: model,
    };
  }
  if (view.kind === 'topology') return { ...model, diagramLayout: undefined };
  return model;
}

function grammarFor(view) {
  const grammar = viewGrammar(view);
  if (!grammar) throw new ArchitectureDslError('Choose Architecture, Deployment, Behavior, Workloads, or Library.');
  return grammar;
}

/**
 * Print a canonical authoring view. A document includes every executable section and saved diagram layout.
 * @param {object} model
 * @param {{ kind: string, assembly?: string, typeId?: string, notation?: string }} [view]
 */
export function printArchitectureDsl(model, view = rootView) {
  const [declaration, grammar] = grammarFor(view);
  return formatDsl(grammar.write(declaration, sourceData(model, view)));
}

/** Does this root topology text also declare a library, deployment or workload edit? */
export function architectureDslUsesFullDocument(view, source) {
  if (view?.kind !== 'topology' || view.assembly !== undefined || typeof source !== 'string' || !possibleExtraSection.test(source)) return false;
  try {
    const [system, extra] = parseDslSyntax(source);
    return !extra && keyword(system?.name, 'System') && Boolean(system.body?.some(declaration =>
      systemSectionNames.some(section => keyword(declaration.name, section))));
  } catch (error) {
    if (!(error instanceof ArchitectureDslError)) throw error;
    return false;
  }
}

function setOptional(owner, key, value) {
  if (value === undefined) delete owner[key];
  else owner[key] = value;
}

function initializeInstances(owner, previous, firstHost) {
  const oldInstances = new Map(previous.map(item => [item.id, item]));
  for (const item of owner.instances) {
    const old = oldInstances.get(item.id);
    item.host ??= old?.host ?? firstHost;
    item.queue ??= old?.queue ?? 8;
  }
}

function applyRepresentation(model, view, parsed, locations) {
  const { owner, path } = ownerOf(model, view);
  if (parsed.id !== view.assembly) {
    fail(`This view edits Representation ${view.assembly}. Rename definitions in the Library or the diagram.`, locations.get(`${path}.id`), `${path}.id`);
  }
  const oldInstances = owner.instances;
  for (const key of ['id', 'kind', 'label', 'hostRoles', 'inputs', 'outputs', 'instances', 'connections', 'assemblies', 'connectorInstances']) {
    setOptional(owner, key, parsed[key]);
  }
  initializeInstances(owner, oldInstances, owner.hostRoles[0]);
}

function applyLibrary(model, { eventTypes, types, assemblyLibrary, connectorTypes }) {
  const oldDefinitions = new Map((model.assemblyLibrary ?? []).map(item => [item.id, item]));
  setOptional(model, 'eventTypes', eventTypes);
  model.types = types;
  setOptional(model, 'connectorTypes', connectorTypes);
  setOptional(model, 'assemblyLibrary', assemblyLibrary);
  for (const definition of model.assemblyLibrary ?? []) {
    const old = oldDefinitions.get(definition.id);
    initializeInstances(definition, old?.instances ?? [], definition.hostRoles[0]);
  }
}

function applyWorkloads(model, parsed) {
  model.workloads = parsed.workloads.map(workload => ({ intervalMs: null, untilMs: null, ...workload }));
  model.experiment = parsed.experiment;
}

function applyAllocations(owner, rows, locations, parsePath, ownerPath) {
  const indexOf = new Map(owner.instances.map((item, index) => [item.id, index]));
  const seen = new Set();
  for (const [position, { instance, host }] of rows.entries()) {
    const authored = `${parsePath}allocations[${position}]`;
    const index = indexOf.get(instance);
    if (index === undefined) fail(`No component ${instance} is declared in this scope.`, locations.get(`${authored}.instance`), authored);
    if (seen.has(instance)) fail(`Allocate ${instance} only once.`, locations.get(authored), authored);
    seen.add(instance);
    owner.instances[index].host = host;
    locations.copyPrefix(`${authored}.host`, `${ownerPath}instances[${index}].host`);
  }
}

function applyBindings(model, owner, rows, locations, parsePath, ownerPath) {
  const indexOf = new Map((owner.assemblies ?? []).map((item, index) => [item.id, index]));
  const seen = new Set();
  for (const [position, { memberRole, host }] of rows.entries()) {
    const authored = `${parsePath}bindings[${position}]`;
    const [member, role, extra] = memberRole.split('.');
    const index = indexOf.get(member);
    const occurrence = owner.assemblies?.[index];
    const definition = model.assemblyLibrary?.find(item => item.id === occurrence?.definition);
    if (!role || extra !== undefined || !definition?.hostRoles.includes(role)) {
      fail(`No assembly host role ${memberRole} is declared in this scope.`, locations.get(`${authored}.memberRole`), authored);
    }
    if (seen.has(memberRole)) fail(`Bind ${memberRole} only once.`, locations.get(authored), authored);
    seen.add(memberRole);
    occurrence.hosts[role] = host;
    locations.copyPrefix(`${authored}.host`, `${ownerPath}assemblies[${index}].hosts.${role}`);
  }
}

function applyDeployment(model, view, parsed, locations, embeddedPath) {
  const { owner, path } = ownerOf(model, view);
  if (view.assembly && parsed.id !== view.assembly) {
    fail(`This view edits Deployment ${view.assembly}.`, locations.get(`${path}.id`), `${path}.id`);
  }
  const authoredPath = embeddedPath ?? path;
  const parsePath = authoredPath ? `${authoredPath}.` : '';
  const ownerPath = path ? `${path}.` : '';
  if (view.assembly) owner.hostRoles = parsed.hostRoles;
  else {
    owner.hosts = parsed.hosts;
    for (const key of ['sites', 'siteLinks', 'networkLinks', 'eventSizes']) setOptional(owner, key, parsed[key]);
  }
  applyAllocations(owner, parsed.allocations, locations, parsePath, ownerPath);
  applyBindings(model, owner, parsed.bindings, locations, parsePath, ownerPath);
}

function rejectConflictingPlacements(structure, deployment, locations) {
  const inlineHosts = new Map();
  for (const [index, { id, host }] of structure.instances.entries()) {
    if (host !== undefined) inlineHosts.set(id, { host, path: `instances[${index}].host` });
  }
  for (const [index, occurrence] of (structure.assemblies ?? []).entries()) {
    for (const [role, host] of Object.entries(occurrence.hosts)) {
      inlineHosts.set(`${occurrence.id}.${role}`, { host, path: `assemblies[${index}].hosts.${role}` });
    }
  }
  const placed = [
    ...deployment.allocations.map(({ instance, host }, index) => ({ key: instance, host, path: `deploymentSection.allocations[${index}].host` })),
    ...deployment.bindings.map(({ memberRole, host }, index) => ({ key: memberRole, host, path: `deploymentSection.bindings[${index}].host` })),
  ];
  for (const { key, host, path } of placed) {
    const earlier = inlineHosts.get(key);
    if (earlier && earlier.host !== host) {
      const { line } = locations.get(earlier.path);
      fail(`${key} is assigned to ${earlier.host} on line ${line} and to ${host} here. Use one declaration or make the hosts agree.`, locations.get(path), path);
    }
  }
}

function applySystem(model, parsed, locations, completeDocument) {
  const { librarySection, deploymentSection, workloadsSection } = parsed;
  if (completeDocument || parsed.diagramLayout !== undefined) setOptional(model, 'diagramLayout', parsed.diagramLayout);
  if (deploymentSection) rejectConflictingPlacements(parsed, deploymentSection, locations);
  if (librarySection) {
    locations.copyPrefix('librarySection.eventTypes', 'eventTypes');
    locations.copyPrefix('librarySection.types', 'types');
    locations.copyPrefix('librarySection.connectorTypes', 'connectorTypes');
    locations.copyPrefix('librarySection.assemblyLibrary', 'assemblyLibrary');
    applyLibrary(model, librarySection);
  }
  const oldInstances = model.instances;
  for (const key of ['title', 'instances', 'connections', 'assemblies', 'styleClaims', 'tacticApplications', 'connectorInstances', 'review']) {
    setOptional(model, key, parsed[key]);
  }
  initializeInstances(model, oldInstances, (deploymentSection?.hosts ?? model.hosts)[0]?.id);
  if (deploymentSection) {
    locations.copyPrefix('deploymentSection.hosts', 'hosts');
    for (const key of ['sites', 'siteLinks', 'networkLinks']) locations.copyPrefix(`deploymentSection.${key}`, key);
    locations.copyPrefix('deploymentSection.eventSizes', 'eventSizes');
    applyDeployment(model, rootView, deploymentSection, locations, 'deploymentSection');
  }
  if (workloadsSection) {
    locations.copyPrefix('workloadsSection.workloads', 'workloads');
    locations.copyPrefix('workloadsSection.experiment', 'experiment');
    applyWorkloads(model, workloadsSection);
  }
}

function applyView(model, view, parsed, locations) {
  if (view.kind === 'deployment') applyDeployment(model, view, parsed, locations);
  else if (view.kind === 'workload') applyWorkloads(model, parsed);
  else if (view.kind === 'library') applyLibrary(model, parsed);
  else if (definitionOf(model, view)) {
    const { collection, position, declaration, noun } = definitionOf(model, view);
    if (parsed.id !== view.typeId) {
      const path = `${collection}[${position}].id`;
      fail(`This view edits ${declaration} ${view.typeId}. Rename the ${noun} in the Library or the diagram.`, locations.get(path), path);
    }
    model[collection][position] = parsed;
  } else if (view.assembly) applyRepresentation(model, view, parsed, locations);
  else applySystem(model, parsed, locations, view.notation === 'document');
}

function sameDesign(left, right) {
  if (Object.is(left, right)) return true;
  if (!left || !right || typeof left !== 'object' || typeof right !== 'object' || Array.isArray(left) !== Array.isArray(right)) return false;
  if (Array.isArray(left)) return left.length === right.length && left.every((value, index) => sameDesign(value, right[index]));
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  return [...keys].every(key => sameDesign(left[key], right[key]));
}

/** Parse and validate one view against the current authored document. Rejected edits leave it untouched. */
export function applyViewSource(model, view = rootView, source, validate) {
  return readView(model, view, parseDslSyntax(source), validate);
}

/** A standalone file supplies all three sections; it never inherits values from an editor selection. */
export function readDesignStatement(root, validate) {
  for (const name of systemSectionNames) {
    if (!root?.body?.some(child => keyword(child.name, name))) {
      throw new ArchitectureDslError(`A complete System needs a ${name} block.`, root?.at);
    }
  }
  // The required sections supply every collection and experiment setting; a file inherits no defaults from an open design.
  const model = readView({ version: 1, instances: [] }, documentView, [root], validate);
  if (byteLength(JSON.stringify(model)) > maximumDesignBytes) throw new ArchitectureDslError('Choose a design smaller than 512 KB.', root.at);
  return model;
}

export const documentView = { kind: 'topology', notation: 'document' };

export function parseDocument(source, validate) {
  const [root, extra] = parseDslSyntax(source, maximumFileLength);
  if (extra) throw new ArchitectureDslError('Keep one System block in a design file.', extra.at);
  return readDesignStatement(root, validate);
}

export function designStatement(model) {
  const [name, grammar] = grammarFor(documentView);
  return grammar.write(name, sourceData(model, documentView));
}

function readView(model, view, statements, validate) {
  const [declaration, grammar] = grammarFor(view);
  const root = statements[0];
  if (!root || !keyword(root.name, declaration)) throw new ArchitectureDslError(`Start this view with ${declaration}.`, root?.at);
  if (statements.length > 1) throw new ArchitectureDslError(`Keep one ${declaration} block in this view.`, statements[1].at);
  const definition = definitionOf(model, view);
  const path = definition ? `${definition.collection}[${definition.position}]` : ownerOf(model, view).path;
  const locations = new DslLocations();
  locations.set('', root.at);
  const parsed = grammar.read(root, { locations }, path);
  const next = structuredClone(model);
  applyView(next, view, parsed, locations);
  const [issue] = validate(next);
  if (issue) fail(issue.message, locations.get(issue.path), issue.path);
  return sameDesign(model, next) ? model : next;
}
