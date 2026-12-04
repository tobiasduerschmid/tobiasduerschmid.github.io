// Where a measurement belongs in the authored design: executable instances resolve to the member they were
// authored as (replicas made by a tactic to the member they copy), and each element to its diagram location.
import { connectorInstanceNode } from './diagram-connectors.mjs';
import { networkLinkId } from './diagram-network.mjs';

export const topology = { kind: 'topology' };
export const deployment = { kind: 'deployment' };
export const workloadView = { kind: 'workload' };
export const node = (view, id) => ({ view, kind: 'node', id });

/** The authored origin of an executable instance: replicas made by a tactic resolve to the member they copy. */
export function authoredOrigin(inspection, executableId) {
  const origins = inspection.assemblySourceMap?.instances ?? {};
  let origin = origins[executableId];
  const seen = new Set();
  while (origin?.generated && !seen.has(origin.generated.sourceId)) {
    seen.add(origin.generated.sourceId);
    origin = origins[origin.generated.sourceId] ?? origin;
  }
  return origin ?? { reference: executableId, scope: [] };
}

/** The authored reference of an executable instance. */
export const authoredReference = (inspection, executableId) => authoredOrigin(inspection, executableId).reference;

/** Group executable instances under their authored reference, keeping each member's measurements. */
export function componentGroups(result, inspection) {
  const hosts = new Map((inspection.model?.instances ?? []).map(instance => [instance.id, instance.host]));
  const groups = new Map();
  for (const instance of result.simulated.instances) {
    const reference = authoredReference(inspection, instance.id);
    if (!groups.has(reference)) groups.set(reference, { reference, members: [] });
    groups.get(reference).members.push({ ...instance, host: hosts.get(instance.id) });
  }
  return [...groups.values()];
}

/** Nested members are shown on the diagram through the top-level occurrence that contains them. */
export function memberTarget(reference) {
  const [top, ...rest] = reference.split('/');
  return node(topology, rest.length ? `assembly:${top}` : `instance:${reference}`);
}

export function connectorTarget(reference) {
  const [top, ...rest] = reference.split('/');
  return node(topology, rest.length ? `assembly:${top}` : connectorInstanceNode(reference));
}

export const hostTarget = id => node(deployment, `host:${id}`);
export const linkTarget = id => ({ view: deployment, kind: 'edge', id: networkLinkId(id) });
