// The wiring part of the architectural code model. Each scope is one wiring unit: the top-level system and each
// assembly definition's class. A scope's unit holds a creation per occurrence (component, assembly, connector
// instance) and a binding per connection and per attachment it declares, and nothing it does not declare.
// Crossings are stated where hosts are concrete, in the system's wiring: a binding whose ends run on different hosts
// crosses between them, and an assembly occurrence whose own traffic runs between the hosts its host roles are bound
// to crosses on its creation line. The sites and links that carry a crossing are comment members naming what they
// carry. Workloads become comment members in the component classes of the ports they name.
// Members hold model facts only; printers decide the syntax.
import { carrierComment, experimentComment, workloadComment } from './code-comments.mjs';
import { catalogConcept, creationSettings, joinsBranches, renamedRoles } from './code-connectors.mjs';
import { routeWeight } from './code-routing.mjs';
import { authored, codeMember as member } from './code-members.mjs';
import { codeTargetKey, portTarget, typeTarget } from './code-targets.mjs';
import { defaultProfile, implicitSiteId } from './network-profiles.mjs';

/** How deep assembly occurrences may nest when an endpoint is followed to the component behind it. */
const nestingLimit = 16;

const scoped = (target, scope) => (scope === undefined ? target : { ...target, scope });
const list = value => (Array.isArray(value) ? value : []);
const definitionOf = (model, id) => list(model.assemblyLibrary).find(item => item.id === id);
const splitEndpoint = endpoint => {
  const dot = typeof endpoint === 'string' ? endpoint.indexOf('.') : -1;
  return dot < 0 ? { member: String(endpoint ?? ''), port: '' } : { member: endpoint.slice(0, dot), port: endpoint.slice(dot + 1) };
};

/**
 * One end of a binding in its scope: a component occurrence's port, an assembly occurrence's boundary port, or a name
 * the scope does not declare.
 * @typedef {{ member: string, port: string, kind: 'instance'|'assembly'|'unknown', type?: string, definition?: string }} End
 * @returns {End}
 */
function endOf(record, endpoint) {
  const { member: name, port } = splitEndpoint(endpoint);
  const instance = list(record.instances).find(item => item.id === name);
  if (instance) return { member: name, port, kind: 'instance', type: instance.type };
  const assembly = list(record.assemblies).find(item => item.id === name);
  if (assembly) return { member: name, port, kind: 'assembly', definition: assembly.definition };
  return { member: name, port, kind: 'unknown' };
}

/** Targets an end refers to: its occurrence and, for a component, the port of its type. */
function endTargets(end, direction, scope) {
  if (end.kind === 'instance') return [scoped({ kind: 'instance', id: end.member }, scope), portTarget(direction, end.type, end.port)];
  if (end.kind === 'assembly') return [scoped({ kind: 'assembly', id: end.member }, scope)];
  return [];
}

/**
 * The component behind an endpoint of a scope, following assembly boundary ports inward: its type, its port, and the
 * top-level host it runs on (`hostOf` maps the scope's host names to top-level hosts).
 * @returns {{ type: string, port: string, host?: string }|null}
 */
function componentBehind(model, record, endpoint, hostOf, depth = 0) {
  const { member: name, port } = splitEndpoint(endpoint);
  const instance = list(record.instances).find(item => item.id === name);
  if (instance) return { type: instance.type, port, host: hostOf(instance.host) };
  const assembly = list(record.assemblies).find(item => item.id === name);
  const definition = assembly && definitionOf(model, assembly.definition);
  if (!definition || depth >= nestingLimit) return null;
  const boundary = [...list(definition.inputs), ...list(definition.outputs)].find(item => item.id === port);
  if (!boundary) return null;
  return componentBehind(model, definition, boundary.to ?? boundary.from, role => hostOf(assembly.hosts?.[role]), depth + 1);
}

const topHost = host => host;
const hostBehind = (model, record, endpoint, hostOf) => componentBehind(model, record, endpoint, hostOf)?.host;

/** Distinct `{ from, to }` pairs of different, known hosts, in order of first appearance. */
function distinctPairs(pairs) {
  const seen = new Set();
  return pairs.filter(({ from, to }) => {
    const key = `${from}>${to}`;
    return from && to && from !== to && !seen.has(key) && seen.add(key);
  });
}

/** The origin of code whose messages run between the given pairs of hosts: authored when there is none. */
function crossingOrigin(pairs) {
  const [first, ...rest] = distinctPairs(pairs);
  if (!first) return authored;
  return rest.length ? { kind: 'crossing', ...first, also: rest } : { kind: 'crossing', ...first };
}

/** The pairs of hosts one connection runs between, as `hostOf` places the scope's hosts. */
function connectionPairs(model, record, connection, hostOf) {
  return [{ from: hostBehind(model, record, connection.from, hostOf), to: hostBehind(model, record, connection.to, hostOf) }];
}

/**
 * For each attachment of a connector instance, the pairs of hosts its messages run between: an attachment on an input
 * role (a sender) reaches every receiver's host, one on an output role (a receiver) is reached from every sender's.
 */
function attachmentPairs(model, record, connector, hostOf) {
  const type = list(model.connectorTypes).find(item => item.id === connector.type);
  const attachments = list(connector.attachments).map(attachment => ({
    direction: list(type?.roles).find(role => role.id === attachment.role)?.direction ?? 'input',
    host: hostBehind(model, record, attachment.endpoint, hostOf),
  }));
  const hostsOn = direction => attachments.filter(item => item.direction === direction).map(item => item.host);
  return attachments.map(({ direction, host }) => (direction === 'input'
    ? hostsOn('output').map(to => ({ from: host, to }))
    : hostsOn('input').map(from => ({ from, to: host }))));
}

/** Every pair of hosts the bindings inside an assembly definition run between, nested occurrences included. */
function internalPairs(model, definition, hostOf, depth = 0) {
  if (!definition || depth >= nestingLimit) return [];
  return [
    ...list(definition.connections).flatMap(connection => connectionPairs(model, definition, connection, hostOf)),
    ...list(definition.connectorInstances).flatMap(connector => attachmentPairs(model, definition, connector, hostOf).flat()),
    ...list(definition.assemblies).flatMap(assembly => internalPairs(model, definitionOf(model, assembly.definition),
      role => hostOf(assembly.hosts?.[role]), depth + 1)),
  ];
}

/** The framework concept of a catalog or monitoring connector type, or null for a customized type or an unknown kind. */
const connectorConcept = type => (type && !type.elements ? catalogConcept(type) : null);

/**
 * The host each host role of an assembly occurrence is bound to, in the order its definition declares the roles, which
 * is the order its class takes them in; a role the definition does not declare (a draft's) follows in authored order.
 * @returns {{ role: string, host: string }[]}
 */
function hostBindings(model, assembly) {
  const bound = assembly.hosts ?? {};
  const declared = list(definitionOf(model, assembly.definition)?.hostRoles);
  const roles = [...declared.filter(role => Object.hasOwn(bound, role)), ...Object.keys(bound).filter(role => !declared.includes(role))];
  return roles.map(role => ({ role, host: bound[role] }));
}

function creations(model, record, scope, atTop) {
  const placement = name => (atTop ? { host: name } : { hostRole: name });
  const hostRefs = names => (atTop ? names.filter(Boolean).map(id => ({ kind: 'host', id })) : []);
  return [
    ...list(record.instances).map(instance => member('creation', scoped({ kind: 'instance', id: instance.id }, scope), {
      of: 'component', instance: instance.id, type: instance.type, ...placement(instance.host),
      ...(instance.queue !== undefined && { queue: instance.queue }),
      // Life-cycle times are assumptions of the simulator: a printer states them in a comment on this line, never as code.
      ...(instance.mttfMs != null && { mttfMs: instance.mttfMs }),
      ...(instance.startupMs !== undefined && { startupMs: instance.startupMs }),
    }, [typeTarget(instance.type), ...hostRefs([instance.host])])),
    ...list(record.assemblies).map(assembly => {
      const inner = role => assembly.hosts?.[role];
      const origin = atTop ? crossingOrigin(internalPairs(model, definitionOf(model, assembly.definition), inner)) : authored;
      return member('creation', scoped({ kind: 'assembly', id: assembly.id }, scope), {
        of: 'assembly', assembly: assembly.id, definition: assembly.definition, hosts: hostBindings(model, assembly),
      }, [{ kind: 'assembly-definition', id: assembly.definition }, ...hostRefs([...new Set(Object.values(assembly.hosts ?? {}))])],
      origin);
    }),
    ...list(record.connectorInstances).map(connector => {
      const type = list(model.connectorTypes).find(item => item.id === connector.type);
      return member('creation', scoped({ kind: 'connector', id: connector.id }, scope), {
        of: 'connector', connector: connector.id, type: connector.type, concept: connectorConcept(type),
        settings: creationSettings(type, connector.settings), roles: renamedRoles(type),
      }, [{ kind: 'connector-type', id: connector.type }]);
    }),
  ];
}

function connectionBindings(model, record, scope, atTop) {
  return list(record.connections).map(connection => {
    const from = endOf(record, connection.from);
    const to = endOf(record, connection.to);
    const pairs = atTop ? connectionPairs(model, record, connection, topHost) : [];
    const sender = from.kind === 'instance' ? list(model.types).find(type => type.id === from.type) : undefined;
    const weight = connection.weight ?? routeWeight(sender, from.port, connection.to);
    return member('binding', scoped({ kind: 'connection', id: connection.id }, scope), {
      via: 'line', connection: connection.id, mode: connection.mode, delayMs: connection.delayMs ?? 0, from, to,
      ...(weight !== undefined && { weight }),
      concept: `line:${connection.mode}`, ...(atTop && { hosts: [pairs[0].from, pairs[0].to] }),
    }, [...endTargets(from, 'output', scope), ...endTargets(to, 'input', scope)], crossingOrigin(pairs));
  });
}

function attachmentBindings(model, record, scope, atTop) {
  return list(record.connectorInstances).flatMap(connector => {
    const type = list(model.connectorTypes).find(item => item.id === connector.type);
    const pairs = atTop ? attachmentPairs(model, record, connector, topHost) : [];
    // In a design with an event type hierarchy, a receiver of a Join names its role's type, which the Join releases
    // where the branches' types have no one join.
    const typed = list(model.eventTypes).length > 0 && joinsBranches(type);
    return list(connector.attachments).map((attachment, index) => {
      const role = list(type?.roles).find(item => item.id === attachment.role);
      const direction = role?.direction ?? 'input';
      const endpoint = endOf(record, attachment.endpoint);
      const portDirection = direction === 'input' ? 'output' : 'input';
      return member('binding', scoped({ kind: 'attachment', id: `${connector.id}#${index}` }, scope), {
        via: 'attachment', connector: connector.id, index, role: attachment.role, direction, endpoint,
        ...(attachment.match !== undefined && { match: attachment.match }),
        ...(typed && direction === 'output' && role?.event && { event: role.event }),
        ...(atTop && { hosts: [hostBehind(model, record, attachment.endpoint, topHost)] }),
      }, [scoped({ kind: 'connector', id: connector.id }, scope), { kind: 'role', id: `${connector.type}.${attachment.role}` },
        ...endTargets(endpoint, portDirection, scope)], crossingOrigin(pairs[index] ?? []));
    });
  });
}

/** Breadth-first path of edges from `from` to `to`, or null. `edges` are `{ from, to, item }`. */
function pathOf(edges, from, to) {
  const reached = new Map([[from, []]]);
  const queue = [from];
  while (queue.length) {
    const node = queue.shift();
    if (node === to) return reached.get(node);
    for (const edge of edges.filter(item => item.from === node && !reached.has(item.to))) {
      reached.set(edge.to, [...reached.get(node), edge.item]);
      queue.push(edge.to);
    }
  }
  return null;
}

/**
 * The network elements of a design and, for two hosts, the ones a message between them crosses: explicit links on
 * the fewest hops, or the sites of both ends and the site links between them. The simulator picks the quickest route
 * for a payload; for reading, the fewest hops name the same links in every example.
 */
function networkOf(model) {
  const hosts = list(model.hosts);
  if (model.networkLinks !== undefined) {
    const links = list(model.networkLinks).map(link => ({ kind: 'network-link', record: link }));
    const edges = links.flatMap(item => [{ from: item.record.from, to: item.record.to, item },
      ...(item.record.bidirectional ? [{ from: item.record.to, to: item.record.from, item }] : [])]);
    return { carriers: links, between: (from, to) => pathOf(edges, from, to) ?? [] };
  }
  const declared = list(model.sites);
  const usesLocal = hosts.some(host => !host.site) && !declared.some(site => site.id === implicitSiteId);
  const local = { id: implicitSiteId, latencyMs: defaultProfile.latencyMs, bandwidthMbps: defaultProfile.bandwidthMbps };
  const sites = [...declared, ...(usesLocal ? [local] : [])].map(site => ({ kind: 'site', record: site }));
  const siteLinks = list(model.siteLinks).map(link => ({ kind: 'site-link', record: link }));
  const edges = siteLinks.flatMap(item => [{ from: item.record.from, to: item.record.to, item },
    { from: item.record.to, to: item.record.from, item }]);
  const siteOf = hostId => sites.find(item => item.record.id === (hosts.find(host => host.id === hostId)?.site ?? implicitSiteId));
  return {
    carriers: [...sites, ...siteLinks],
    between(from, to) {
      const [start, end] = [siteOf(from), siteOf(to)];
      if (start === end) return start ? [start] : [];
      return [start, ...(pathOf(edges, start?.record.id, end?.record.id) ?? []), end].filter(Boolean);
    },
  };
}

const pairsOf = origin => (origin.kind === 'crossing' ? [{ from: origin.from, to: origin.to }, ...(origin.also ?? [])] : []);

/** One comment member per network element that carries a crossing, naming the members that cross it. */
function carrierMembers(model, crossingMembers) {
  const network = networkOf(model);
  const carries = new Map(network.carriers.map(item => [item, []]));
  for (const crossing of crossingMembers) {
    for (const { from, to } of pairsOf(crossing.origin)) {
      for (const item of network.between(from, to)) {
        const carried = carries.get(item);
        if (carried && !carried.includes(crossing.id)) carried.push(crossing.id);
      }
    }
  }
  return network.carriers.filter(item => carries.get(item).length).map(item => {
    const { id, latencyMs, bandwidthMbps } = item.record;
    return member('comment', { kind: item.kind, id }, {
      carrier: item.kind, id, latencyMs, bandwidthMbps, carries: carries.get(item),
      text: carrierComment({ kind: item.kind, id, latencyMs, bandwidthMbps }),
    });
  });
}

/**
 * The top-level wiring unit of a design.
 * @param {object} model
 * @returns {import('./code-model.mjs').Unit}
 */
export function systemWiring(model) {
  const created = creations(model, model, undefined, true);
  const bindings = [...connectionBindings(model, model, undefined, true), ...attachmentBindings(model, model, undefined, true)];
  const experiment = model.experiment
    ? [member('comment', { kind: 'experiment', id: 'experiment' }, { text: experimentComment(model.experiment) })] : [];
  const target = { kind: 'wiring', id: '' };
  return {
    id: codeTargetKey(target), kind: 'wiring', name: 'System', base: null, target, origin: authored,
    // Every host, and every network element (with the implicit site a design without sites uses).
    data: { hosts: list(model.hosts).map(host => host.id),
      network: networkOf(model).carriers.map(item => ({ kind: item.kind, id: item.record.id })) },
    members: [...experiment, ...created, ...carrierMembers(model, [...created, ...bindings]), ...bindings],
  };
}

/** The line part of a public port of an assembly definition: the key of its target, so that its line can be in focus. */
const publicPortKey = (direction, port, scope) => codeTargetKey({ kind: `public-${direction}`, id: port.id, scope });

/**
 * The class of an assembly definition: it creates and binds its own members on its host roles and exposes its
 * boundary ports, each with the end inside the class it delegates to. Each boundary port's `id` is the `part` of
 * the lines that declare and assign it.
 * @param {object} model
 * @param {object} definition An entry of `model.assemblyLibrary`.
 * @returns {import('./code-model.mjs').Unit}
 */
export function assemblyClass(model, definition) {
  const target = { kind: 'assembly-definition', id: definition.id };
  const scope = definition.id;
  return {
    id: codeTargetKey(target), kind: 'assembly-class', name: definition.id, base: { concept: 'component' }, target,
    origin: authored,
    data: {
      hostRoles: [...list(definition.hostRoles)],
      inputs: list(definition.inputs).map(port => ({ id: publicPortKey('input', port, scope), port: port.id, event: port.event,
        to: endOf(definition, port.to) })),
      outputs: list(definition.outputs).map(port => ({ id: publicPortKey('output', port, scope), port: port.id, event: port.event,
        from: endOf(definition, port.from) })),
    },
    members: [...creations(model, definition, scope, false), ...connectionBindings(model, definition, scope, false),
      ...attachmentBindings(model, definition, scope, false)],
  };
}

/**
 * Workload comment members per component type: one member per workload and type, holding the arrival at an input
 * (with the output that completes the workload, wherever it is) and the completion at an output of that type,
 * followed inward through assembly boundaries.
 * @param {object} model
 * @param {(typeId: string) => object|undefined} typeOf
 * @returns {Map<string, import('./code-model.mjs').Member[]>}
 */
export function workloadMembers(model, typeOf) {
  const byType = new Map();
  for (const workload of list(model.workloads)) {
    const texts = workloadComment(workload);
    const reach = (endpoint, ports) => {
      const behind = endpoint ? componentBehind(model, model, endpoint, topHost) : null;
      return behind && list(typeOf(behind.type)?.[ports]).some(item => item.id === behind.port) ? behind : null;
    };
    const arrival = reach(workload.target, 'inputs');
    const completion = reach(workload.completion, 'outputs');
    const completesAt = completion && { type: completion.type, output: completion.port };
    const facts = new Map();
    const factsOf = typeId => facts.get(typeId) ?? facts.set(typeId, { workload: workload.id }).get(typeId);
    if (arrival) {
      factsOf(arrival.type).arrives = { input: arrival.port, text: texts.arrives, ...(completesAt && { completesAt }) };
    }
    if (completion) factsOf(completion.type).completes = { output: completion.port, text: texts.completes };
    const completionRef = completesAt ? [portTarget('output', completesAt.type, completesAt.output)] : [];
    for (const [typeId, data] of facts) {
      const refs = data.arrives ? completionRef : [];
      byType.set(typeId, [...(byType.get(typeId) ?? []), member('comment', { kind: 'workload', id: workload.id }, data, refs)]);
    }
  }
  return byType;
}
