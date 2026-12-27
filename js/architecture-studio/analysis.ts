import type { FlowRequest } from './flow-recorder.ts';
import type { AnalysisOptions, AnalysisResult, ArchitectureModel, ModelIssue } from './contracts.ts';
import { AssemblyModelError } from './assembly.ts';
import type { AssemblyExpansion } from './assembly.ts';
import { missingHandlerIssue, validateModel } from './model.mjs';
import { EventTypeOrder, resolvedEventSizes, monitoringEventTypes } from './event-types.ts';
import { ambiguousRuleIssue, eventFlowIssues, eventSizeIssues, missingRuleIssue, validateFlatModel } from './event-validation.ts';
import { reachableEventTypes as reachableFlatEventTypes } from './event-flow.ts';
import { evaluateStyleClaim, TacticApplicationError } from './design-rules.ts';
import type { TacticRequest } from './design-rules.ts';
import { elaborateDesign, planAuthoredTactic } from './tactic-applications.ts';
import { buildDefinitionGraph } from './definitions.ts';
import { analyzeServiceLaws } from './reliability.ts';
import { compileReachability } from './reachability.ts';
import { elaborateArchitecture as elaborateRouting, validateRouting } from './router.ts';
import { analyzeExact, simulate } from './simulator.ts';
import { runSweep } from './sweep.ts';
import type { SweepSpecification } from './sweep.ts';
import { compileNamedConnectors } from './named-connectors.ts';
import type { ResolvedConnector } from './named-connectors.ts';
import { networkIssues, PhysicalNetwork } from './network.ts';
import { networkPathIssues } from './network-bindings.ts';
import { reviewIssues } from './architecture-review.ts';
import { monitoringExpectations } from './watch.ts';
import type { WatchExpectation } from './watch.ts';
export { detectionBounds, isMonitoringKind } from './watch.ts';
export { resolvedEventSizes, monitoringEventTypes };
export type { EventTypeOrder, EventSizeConflict } from './event-types.ts';

/** The event type order of a design: is-a, can occur together, join and subtypes (event-types.ts). */
export function eventTypeOrder(model: Partial<ArchitectureModel>): EventTypeOrder {
  return EventTypeOrder.of(model);
}
export type { WatchExpectation } from './watch.ts';
export { checkScenario, scenarioChecks } from './scenario-checks.mjs';
export { assessArchitectureReview } from './architecture-review.ts';
export type * from './architecture-review.ts';

export type * from './contracts.ts';
export { capacityBounds } from './capacity.ts';
export { randomStream } from './random-stream.ts';
export type { CapacityDemand } from './capacity.ts';
export type { SweepSpecification, SweepRow } from './sweep.ts';
export { evaluateStyleClaim, styleProfiles, tacticDefinitions, evaluateTacticConsequences, TacticApplicationError } from './design-rules.ts';
export type { AppliedTactic, ArchitectureTacticPlan, TacticApplication } from './tactic-applications.ts';
export { createLoadBalancerType, routingLibrary } from './router.ts';
export { connectorProtocols } from './simulator.ts';
export { connectorLabel, connectorLegs, namedConnectorProtocols } from './named-connectors.ts';
export type * from './named-connectors.ts';
export { admitsSeveralReceivers, applySettings, classifyElements, connectorElements, elementIssues, elementPipeline, elementRules, presetElements, settingTargets } from './connector-elements.ts';
export type * from './connector-elements.ts';
export type { NetworkDirectionResult, NetworkLink, SimulatedNetwork, Site, SiteLink } from './network.ts';
export { messageTransit, siteOf, siteTable, usesSites } from './network.ts';
export { AssemblyModelError, elaborateAssemblies } from './assembly.ts';
export type * from './assembly.ts';
export { traceDefinitionIds } from './definitions.ts';
export type { DefinitionNode } from './definitions.ts';
export type * from './router.ts';
export type * from './design-rules.ts';

import { applyViewSource, documentView, parseDocument, printArchitectureDsl } from './studio-dsl-codec.mjs';
export { ArchitectureDslError, architectureDslUsesFullDocument, printArchitectureDsl } from './studio-dsl-codec.mjs';

export function printDesignDsl(model: ArchitectureModel): string {
  return printArchitectureDsl(model, documentView);
}

export function parseDesignDsl(source: string): ArchitectureModel {
  return parseDocument(source, validateArchitecture) as ArchitectureModel;
}

export function applyArchitectureDsl(model: ArchitectureModel, view: Parameters<typeof printArchitectureDsl>[1], source: string): ArchitectureModel {
  return applyViewSource(model, view, source, validateArchitecture) as ArchitectureModel;
}

export class ArchitectureModelError extends Error {
  readonly issues: ModelIssue[];

  constructor(issues: ModelIssue[]) {
    const first = issues[0];
    super(`${first.path}: ${first.message}`);
    this.name = 'ArchitectureModelError';
    this.issues = issues;
  }
}

/** Validate an authored document before making the execution projection. */
export function validateArchitecture(model: unknown, { forRun = false } = {}): ModelIssue[] {
  try {
    requireModel(model, forRun);
    return [];
  } catch (error) {
    if (error instanceof ArchitectureModelError) return error.issues;
    throw error;
  }
}

function requireModel(model: unknown, forRun = false) {
  if (!model || typeof model !== 'object' || !('version' in model) || model.version !== 1) {
    throw new ArchitectureModelError(validateModel(model, { forRun }));
  }
  const authored = model as ArchitectureModel;
  let expansion;
  try {
    expansion = elaborateDesign(authored);
  } catch (error) {
    if (error instanceof AssemblyModelError || error instanceof TacticApplicationError) throw new ArchitectureModelError([...error.issues]);
    throw error;
  }
  const order = EventTypeOrder.of(authored);
  const issues = validateFlatModel(expansion.model, { forRun, order });
  if (issues.length) throw new ArchitectureModelError(issues.map(issue => authoredModelIssue(issue, expansion)));
  const rules = [...validateRouting(expansion.model), ...styleClaimIssues(authored), ...networkIssues(expansion.model), ...reviewIssues(authored.review),
    ...authoredSpareIssues(authored)];
  const { active: namedConnectors, issues: connectorIssues } = compileNamedConnectors(authored, expansion, forRun);
  rules.push(...connectorIssues);
  if (rules.length) throw new ArchitectureModelError(rules);
  const executable = expansion.model;
  const network = PhysicalNetwork.forModel(executable);
  if (forRun) {
    const rulesByType = order.declared ? authoredRuleIssues(eventFlowIssues(executable, namedConnectors, order), expansion, authored) : [];
    const paths = [...rulesByType, ...eventSizeIssues(executable, order),
      ...networkPathIssues(network, executable, namedConnectors, expansion.sourceMap.connections)];
    if (paths.length) throw new ArchitectureModelError(paths);
  }
  return { ...expansion, namedConnectors, network };
}

/** A warm spare is only ever a copy the replication tactic made; an authored instance cannot stand by. */
function authoredSpareIssues(authored: ArchitectureModel): ModelIssue[] {
  return authored.instances.flatMap((instance, index) => instance.standby === undefined ? []
    : [{ path: `instances[${index}].standby`, message: 'Only a replica that Replicate and distribute adds can be a warm spare.' }]);
}

/** A flat validation index can refer to a definition, an occurrence, or a tactic-generated record. */
function authoredModelIssue(issue: ModelIssue, { model, sourceMap }: AssemblyExpansion): ModelIssue {
  const match = /^(connections|instances)\[(\d+)\](.*)$/.exec(issue.path);
  let path = issue.path;
  if (match) {
    const collection = match[1] as 'connections' | 'instances';
    const record = model[collection][Number(match[2])];
    const origin = record && sourceMap[collection][record.id];
    if (origin) path = origin.generated ? origin.path : origin.path + match[3];
  }
  const missing = issue.missingHandler;
  if (!missing) return { ...issue, path };
  return missingHandlerIssue(path, authoredEndpoint(missing.endpoint, sourceMap), missing.typeId, missing.portId, missing.event);
}

/** The authored occurrence of a flat `instance.port` address, such as `vault/store.save`. */
function authoredEndpoint(address: string, sourceMap: AssemblyExpansion['sourceMap']): string {
  const [instance, port] = address.split('.');
  const origin = sourceMap.instances[instance];
  return origin ? `${origin.reference}.${port}` : address;
}

/**
 * Coverage and ambiguity issues of the flat design, at the authored occurrence and the authored type. Occurrences that
 * share one authored endpoint, such as the replicas of a tactic, report it once.
 */
function authoredRuleIssues(issues: readonly ModelIssue[], { sourceMap }: AssemblyExpansion, authored: ArchitectureModel): ModelIssue[] {
  const unique = new Map<string, ModelIssue>();
  for (const issue of issues) {
    const { endpoint, typeId, portId, event } = (issue.missingRule ?? issue.ambiguousRule)!;
    const index = authored.types.findIndex(type => type.id === typeId);
    const path = index < 0 ? issue.path : `types[${index}].handlers`;
    const at = authoredEndpoint(endpoint, sourceMap);
    const mapped = issue.ambiguousRule
      ? ambiguousRuleIssue(path, at, typeId, portId, event, issue.ambiguousRule.handlers, issue.ambiguousRule.guards)
      : missingRuleIssue(path, at, typeId, portId, event);
    unique.set(mapped.message, mapped);
  }
  return [...unique.values()];
}

function styleClaimIssues({ styleClaims }: ArchitectureModel): ModelIssue[] {
  if (styleClaims === undefined) return [];
  if (!Array.isArray(styleClaims) || styleClaims.length > 32) {
    return [{ path: 'styleClaims', message: 'Enter up to 32 style claims.' }];
  }
  const used = new Set<string>();
  const issues: ModelIssue[] = [];
  for (const [index, claim] of styleClaims.entries()) {
    const path = `styleClaims[${index}]`;
    if (!claim || typeof claim.id !== 'string' || !claim.id || used.has(claim.id)) {
      issues.push({ path: `${path}.id`, message: 'Enter a unique style claim identifier.' });
      continue;
    }
    used.add(claim.id);
    if (typeof claim.profile !== 'string' || !claim.roles || typeof claim.roles !== 'object' || Array.isArray(claim.roles)
      || Object.values(claim.roles).some(ids => !Array.isArray(ids) || ids.some(id => typeof id !== 'string'))) {
      issues.push({ path, message: 'Choose a style profile and list instance identifiers for each role.' });
    }
    if (claim.inAssembly !== undefined && (typeof claim.inAssembly !== 'string'
      || !/^[A-Za-z][A-Za-z0-9_-]{0,39}(\/[A-Za-z][A-Za-z0-9_-]{0,39})*$/.test(claim.inAssembly))) {
      issues.push({ path: `${path}.inAssembly`, message: 'Use an authored assembly occurrence path such as outer/inner.' });
    }
    const scope = claim.scope;
    if (scope !== undefined && !Array.isArray(scope)) {
      if (!scope || typeof scope !== 'object' || !('instances' in scope) || !Array.isArray(scope.instances)
        || (scope.boundary !== undefined && !['open', 'closed'].includes(scope.boundary))) {
        issues.push({ path: `${path}.scope`, message: 'Enter instance identifiers and an open or closed boundary.' });
      }
    }
  }
  return issues;
}

/** Decode the portable version 1 document, retaining its authoring references. */
export function parseArchitecture(text: string): ArchitectureModel {
  if (typeof text !== 'string' || !text.trimStart().startsWith('{')) return parseDesignDsl(text);
  if (text.length > 512 * 1024) throw new Error('Choose a design smaller than 512 KB.');
  let model: unknown;
  try {
    model = JSON.parse(text);
  } catch {
    throw new Error('This file is not valid JSON.');
  }
  const issues = validateArchitecture(model);
  if (issues.length) throw new ArchitectureModelError(issues);
  return model as ArchitectureModel;
}

/** Resolve the formal program data executed by every routing controller. */
export function elaborateArchitecture(model: ArchitectureModel) {
  const { model: executable, occurrences, sourceMap, applications, namedConnectors } = requireModel(model);
  return { ...elaborateRouting(executable), occurrences, assemblySourceMap: sourceMap, applications, namedConnectors };
}

/** The event types that can reach each input of a design, keyed by authored endpoint such as `vault/store.save` (event-flow.ts). */
export function reachableEventTypes(model: ArchitectureModel): Map<string, Set<string>> {
  const { model: executable, namedConnectors, sourceMap } = requireModel(model);
  const reached = new Map<string, Set<string>>();
  for (const [address, events] of reachableFlatEventTypes(executable, namedConnectors, EventTypeOrder.of(model))) {
    const endpoint = authoredEndpoint(address, sourceMap);
    reached.set(endpoint, new Set([...reached.get(endpoint) ?? [], ...events]));
  }
  return reached;
}

/** The detection bounds of every watchdog and watched component, on the elaborated design (`detectionBounds`). */
export function watchExpectations(model: ArchitectureModel): WatchExpectation[] {
  const { model: executable, namedConnectors } = requireModel(model);
  return monitoringExpectations(executable, namedConnectors);
}

export function inspectArchitecture(model: ArchitectureModel) {
  const elaborated = elaborateArchitecture(model);
  return { ...elaborated, ...buildDefinitionGraph(elaborated, model) };
}

/** Single outages under the same structural readiness test as the simulator.
 * A dependency can be critical even if its failure law has not been modeled. */
export function singlePointsOfFailure(design: ArchitectureModel) {
  const { model, namedConnectors, network } = requireModel(design, true);
  const reachable = compileReachability(model, namedConnectors, network);
  return model.workloads.map(({ id, target, completion, requestClass }) => {
    const ready = (host?: string, component?: string) =>
      reachable(target, completion, h => h !== host, requestClass, c => c !== component);
    if (!ready()) return { id, reachable: false, hosts: [], components: [] };
    return {
      id, reachable: true,
      hosts: model.hosts.filter(h => !ready(h.id)).map(h => h.id),
      components: model.instances.filter(c => !ready(undefined, c.id)).map(c => c.id),
    };
  });
}

/** Preview the actual edits and supply a canonical before/after pair ready for comparison or saving. */
export function planTactic(model: ArchitectureModel, request: TacticRequest) {
  try {
    return planAuthoredTactic(model, requireModel(model), request);
  } catch (error) {
    if (error instanceof ArchitectureModelError) throw new TacticApplicationError(error.issues);
    throw error;
  }
}

/** Run a fault, workload, and timing experiment on a version 1 architecture. */
export function analyzeArchitecture(model: ArchitectureModel, options: AnalysisOptions = {},
  measure: { queueDepth?: boolean; flow?: FlowRequest } = {}): AnalysisResult {
  const experiment = { ...model?.experiment, ...options };
  const snapshot = { ...model, experiment };
  const expansion = requireModel(snapshot, true);
  const result = runExecutable(expansion.model, expansion.namedConnectors, expansion.network, expansion.sourceMap.instances, measure);
  restoreObservationAddresses(result, snapshot);
  return {
    ...result,
    styles: snapshot.styleClaims?.flatMap(claim => evaluateStyleClaim(snapshot, claim, expansion)) ?? [],
  };
}

function restoreObservationAddresses(result: AnalysisResult, authored: ArchitectureModel): void {
  for (const workload of result.simulated.workloads) {
    if (!workload.observations) continue;
    const source = authored.workloads.find(item => item.id === workload.id);
    for (const observation of workload.observations) {
      const output = source?.observations?.find(item => item.id === observation.id)?.output;
      if (!output || output === observation.output) continue;
      observation.resolvedOutput = observation.output;
      observation.output = output;
    }
  }
}

function runExecutable(executable: ArchitectureModel, namedConnectors: readonly ResolvedConnector[], network: PhysicalNetwork,
  origins?: AssemblyExpansion['sourceMap']['instances'], measure: { queueDepth?: boolean; flow?: FlowRequest } = {}): AnalysisResult {
  const compiled = elaborateRouting(executable);
  const result = simulate(executable, compiled, namedConnectors, network, origins, measure);
  return { ...result, exact: { ...result.exact, services: analyzeServiceLaws(executable, namedConnectors, network) } };
}

/** Evaluate the declared distributions and host fault laws without generating arrivals. */
export function analyzeExactArchitecture(model: ArchitectureModel): AnalysisResult['exact'] {
  const { model: executable, namedConnectors, network } = requireModel(model);
  return { ...analyzeExact(executable), services: analyzeServiceLaws(executable, namedConnectors, network) };
}

export function analyzeSweep(model: ArchitectureModel, grid: SweepSpecification) {
  const { model: executable, namedConnectors, network } = requireModel(model, true);
  return runSweep(executable, grid, candidate => {
    const issues = [...validateFlatModel(candidate, { forRun: true }), ...validateRouting(candidate)];
    if (issues.length) throw new ArchitectureModelError(issues);
    const paths = networkPathIssues(network, candidate, namedConnectors);
    if (paths.length) throw new ArchitectureModelError(paths);
    return runExecutable(candidate, namedConnectors, network);
  });
}
