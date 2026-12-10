import {
  allocateMemberId, elaborateAssemblies,
} from './assembly.ts';
import type { AssemblyExpansion, AssemblyMemberOrigin } from './assembly.ts';
import type { ArchitectureModel, Connection } from './contracts.ts';
import { copyModel, planTactic as planPrimitiveTactic, snapshot, tacticDefinitions, TacticApplicationError } from './design-rules-tactics.ts';
import type { TacticEdit, TacticPlan, TacticRequest } from './design-rules-tactics.ts';
import { validateFlatModel } from './event-validation.ts';
import { compileNamedConnectors } from './named-connectors.ts';
import { isWatchedAttachment } from './watch.ts';

/** Saved requests use authored occurrence paths or references created by an earlier application. */
export interface TacticApplication {
  id: string;
  request: TacticRequest;
}

export interface AppliedTactic extends TacticApplication {
  edits: readonly TacticEdit[];
}

export interface ArchitectureTacticPlan extends TacticPlan {
  readonly execution: { before: ArchitectureModel; after: ArchitectureModel };
  readonly applicationId?: string;
}

export interface DesignExpansion extends AssemblyExpansion {
  applications: AppliedTactic[];
}

type ReferenceKind = 'instances' | 'connections';
type ReferenceMode = 'author' | 'replay';
type BoundMember = { id: string; origin: AssemblyMemberOrigin };
const identifier = /^[A-Za-z][A-Za-z0-9_-]{0,39}$/;

function fail(path: string, message: string): never {
  throw new TacticApplicationError([{ path, message }]);
}

function bindMember(expansion: AssemblyExpansion, kind: ReferenceKind, reference: string, path: string, mode: ReferenceMode): BoundMember {
  const label = kind === 'instances' ? 'instance' : 'connection';
  if (typeof reference !== 'string') fail(path, `Enter an ${label} identifier or occurrence reference.`);
  const origins = expansion.sourceMap[kind];
  const stable = Object.entries(origins).find(([, source]) => source.reference === reference);
  if (stable) return { id: stable[0], origin: stable[1] };
  if (mode === 'author' && Object.hasOwn(origins, reference)) {
    return { id: reference, origin: origins[reference] };
  }
  return fail(path, `The ${label} reference ${reference} is unavailable. Choose an existing occurrence member.`);
}

function bindOutput(expansion: AssemblyExpansion, reference: string, mode: ReferenceMode) {
  const [owner, port, extra] = typeof reference === 'string' ? reference.split('.') : [];
  if (!owner || !port || extra !== undefined) fail('branchCompletion', 'Choose an output as member.port or occurrence.port.');
  const occurrence = expansion.occurrences.find(candidate => candidate.id === owner);
  if (occurrence) {
    const output = occurrence.outputs.find(candidate => candidate.id === port);
    if (!output) fail('branchCompletion', `The output reference ${reference} is unavailable on this occurrence.`);
    return { reference, address: output.address };
  }
  const member = bindMember(expansion, 'instances', owner, 'branchCompletion', mode);
  return { reference: `${member.origin.reference}.${port}`, address: `${member.id}.${port}` };
}

function resolveReplicas(expansion: AssemblyExpansion, source: BoundMember, request: Extract<TacticRequest, { replicas: unknown }>, applicationId: string) {
  if (!Array.isArray(request.replicas) || !request.replicas.length) fail('replicas', 'Name at least one new replica and its existing host.');
  const { scope } = source.origin;
  const scopeKey = scope.join('/');
  const localNames = new Set([
    ...Object.values(expansion.sourceMap.instances).filter(origin => origin.scope.join('/') === scopeKey).map(origin => origin.localId),
    ...expansion.occurrences.filter(occurrence => occurrence.scope.slice(0, -1).join('/') === scopeKey).map(occurrence => occurrence.scope.at(-1)!),
  ]);
  const allocated = new Set(expansion.model.instances.map(instance => instance.id));
  return request.replicas.map((replica, index) => {
    if (!replica || typeof replica.id !== 'string' || !identifier.test(replica.id) || localNames.has(replica.id)) {
      fail(`replicas[${index}].id`, 'Choose an unused replica name in the template’s occurrence.');
    }
    localNames.add(replica.id);
    return { ...replica, id: allocateMemberId(scope, replica.id, allocated), streamId: `@${applicationId}/${replica.id}` };
  });
}

function bindRequest(expansion: AssemblyExpansion, request: TacticRequest, applicationId: string, mode: ReferenceMode) {
  if (!request || typeof request.id !== 'string' || !Object.hasOwn(tacticDefinitions, request.id)) {
    fail('id', 'Choose a known tactic.');
  }
  const member = (kind: ReferenceKind, path: string, reference: string) => bindMember(expansion, kind, reference, path, mode);
  switch (request.id) {
    case 'increase-waiting-capacity': {
      const source = member('instances', 'instanceId', request.instanceId);
      return { recorded: { ...request, instanceId: source.origin.reference }, resolved: { ...request, instanceId: source.id } };
    }
    case 'replicate-and-distribute': {
      const source = member('instances', 'instanceId', request.instanceId);
      const ingress = member('connections', 'ingressConnectionId', request.ingressConnectionId);
      const replicas = resolveReplicas(expansion, source, request, applicationId);
      return {
        recorded: { ...request, instanceId: source.origin.reference, ingressConnectionId: ingress.origin.reference },
        resolved: { ...request, instanceId: source.id, ingressConnectionId: ingress.id, replicas },
      };
    }
    case 'decouple-blocking': {
      const connection = member('connections', 'connectionId', request.connectionId);
      const output = bindOutput(expansion, request.branchCompletion, mode);
      return {
        recorded: { ...request, connectionId: connection.origin.reference, branchCompletion: output.reference },
        resolved: { ...request, connectionId: connection.id, branchCompletion: output.address },
      };
    }
  }
}

function recordGeneratedMembers(
  expansion: DesignExpansion, application: TacticApplication, resolved: TacticRequest,
  plan: TacticPlan, path: string,
): AssemblyExpansion['sourceMap'] {
  const { request } = application;
  if (request.id !== 'replicate-and-distribute' || resolved.id !== 'replicate-and-distribute') return expansion.sourceMap;
  const sourceMap = {
    ...expansion.sourceMap,
    instances: Object.assign(Object.create(null) as AssemblyExpansion['sourceMap']['instances'], expansion.sourceMap.instances),
    connections: Object.assign(Object.create(null) as AssemblyExpansion['sourceMap']['connections'], expansion.sourceMap.connections),
  };
  const names = new Map(resolved.replicas.map(({ id }, index) => [id, request.replicas[index].id]));
  const stem = `@${application.id}`;
  const sameScope = (source: AssemblyMemberOrigin, target: AssemblyMemberOrigin) => source.scope.join('/') === target.scope.join('/');
  const changedEndpoint = (endpoint: string, publicEndpoint: string, copy: AssemblyMemberOrigin, replica: AssemblyMemberOrigin, replicaId: string) => {
    const [owner, port] = endpoint.split('.');
    // At an enclosing boundary, the new actor still lies behind the same public port.
    return owner === replicaId && sameScope(copy, replica) ? `${replica.localId}.${port}` : publicEndpoint;
  };

  for (const edit of plan.edits) {
    if (!edit.copiedFrom) continue;
    const { sourceId, replicaId } = edit.copiedFrom;
    const localId = names.get(replicaId)!;
    const generated = { applicationId: application.id, sourceId };
    if (edit.collection === 'instances') {
      const source = sourceMap.instances[sourceId];
      sourceMap.instances[edit.id] = { scope: source.scope, path, localId, reference: `${stem}/${localId}`, generated };
    } else if (edit.collection === 'connections') {
      const source = sourceMap.connections[sourceId];
      const replica = sourceMap.instances[replicaId];
      const reference = `${stem}/${localId}/${source.reference}`;
      const link = edit.after as Connection;
      sourceMap.connections[edit.id] = {
        scope: source.scope, path, localId: reference, reference, generated,
        from: changedEndpoint(link.from, source.from, source, replica, replicaId),
        to: changedEndpoint(link.to, source.to, source, replica, replicaId),
      };
    }
  }
  return sourceMap;
}

function planWithBindings(authored: ArchitectureModel, expansion: DesignExpansion, request: TacticRequest) {
  const bindings = new Map<string, string>();
  if (request?.id === 'replicate-and-distribute' && authored.connectorTypes?.length) {
    for (const connector of compileNamedConnectors(authored, expansion, false).active) {
      // A watched component's attachments to its watchdogs are copied to every replica, so they allow replication.
      for (const attachment of connector.attachments) {
        if (!isWatchedAttachment(connector.kind, attachment)) bindings.set(attachment.endpoint.split('.')[0], connector.reference);
      }
    }
  }
  return planPrimitiveTactic(expansion.model, request, bindings);
}

function applyRequest(authored: ArchitectureModel, expansion: DesignExpansion, application: TacticApplication, path: string, mode: ReferenceMode) {
  const { recorded, resolved } = bindRequest(expansion, application.request, application.id, mode);
  const canonical = { id: application.id, request: recorded };
  const plan = planWithBindings(authored, expansion, resolved);
  const sourceMap = recordGeneratedMembers(expansion, canonical, resolved, plan, path);
  return { canonical, plan, sourceMap };
}

/** Expand libraries, then replay occurrence-scoped tactic requests in their saved order. */
export function elaborateDesign(model: ArchitectureModel): DesignExpansion {
  const { tacticApplications, ...base } = model;
  const expansion = elaborateAssemblies(tacticApplications === undefined ? model : base);
  let effective: DesignExpansion = { ...expansion, applications: [] };
  if (tacticApplications === undefined) return effective;
  if (!Array.isArray(tacticApplications)) fail('tacticApplications', 'Enter a list of tactic applications.');
  if (tacticApplications.length) {
    const issues = validateFlatModel(effective.model);
    if (issues.length) throw new TacticApplicationError(issues);
  }
  const ids = new Set<string>();
  for (const [index, application] of tacticApplications.entries()) {
    const path = `tacticApplications[${index}]`;
    if (!application || typeof application.id !== 'string' || !identifier.test(application.id) || ids.has(application.id)) {
      fail(`${path}.id`, 'Use a unique identifier for this tactic application.');
    }
    ids.add(application.id);
    try {
      const { canonical, plan, sourceMap } = applyRequest(model, effective, application, path, 'replay');
      effective = { ...effective, model: plan.after, sourceMap, applications: [...effective.applications, { ...canonical, edits: plan.edits }] };
    } catch (error) {
      if (!(error instanceof TacticApplicationError)) throw error;
      throw new TacticApplicationError(error.issues.map(issue => ({ path: `${path}.request.${issue.path}`, message: issue.message })));
    }
  }
  return effective;
}

/** Plan against the operative graph. A layered document keeps its authored definition and receives the new application. */
export function planAuthoredTactic(model: ArchitectureModel, expansion: DesignExpansion, request: TacticRequest): ArchitectureTacticPlan {
  if (model.assemblyLibrary === undefined && model.assemblies === undefined && model.tacticApplications === undefined) {
    const plan = planWithBindings(model, expansion, request);
    return snapshot({ ...plan, execution: { before: plan.before, after: plan.after } });
  }
  const used = new Set(expansion.applications.map(application => application.id));
  let number = 1;
  while (used.has(`tactic-${number}`)) number += 1;
  const id = `tactic-${number}`;
  const { canonical, plan } = applyRequest(model, expansion, { id, request }, `tacticApplications[${expansion.applications.length}]`, 'author');
  const before = copyModel(model);
  const after = copyModel({ ...model, tacticApplications: [...model.tacticApplications ?? [], canonical] });
  return snapshot({ ...plan, before, after, execution: { before: plan.before, after: plan.after }, applicationId: id });
}
