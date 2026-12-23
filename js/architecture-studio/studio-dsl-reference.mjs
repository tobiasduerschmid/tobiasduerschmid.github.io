import { inspectArchitecture, namedConnectorProtocols, routingLibrary, styleProfiles } from './analysis.mjs';
import { blankModel } from './model.mjs';
import { describeSyntax } from './studio-dsl-schema.mjs';
import { viewGrammar } from './studio-dsl-views.mjs';

function describeToken(token, key) {
  if (token.choices) return token.choices.join('|');
  if (token.kind === 'list') return `[${describeToken(token.item, key)}, ...]`;
  return `<${token.domain ?? (token.kind === 'reference' ? key : token.kind)}>`;
}

/** Compact production list derived from the exact codecs used to read and write the source. */
function languageProductions() {
  const productions = new Set();
  const visited = new Set();
  function visit(name, codec) {
    // A codec can be used under different declaration names.
    for (const { signature, slots } of codec.forms) {
      const header = [name, ...signature.map(part => {
        if (typeof part === 'string') return part;
        const [key, type] = part;
        return describeSyntax(type, token => describeToken(token, key));
      })].join(' ');
      const body = slots?.map(({ name, repeat, required }) => name + (repeat ? '*' : required ? '' : '?')).join(' ');
      const row = slots ? `${header} { ${body} }` : `${header};`;
      productions.add(row);
      for (const slot of slots ?? []) {
        if (slot.empty) productions.add(`${slot.empty} [];`);
        if (visited.has(slot)) continue;
        visited.add(slot);
        visit(slot.name, slot.codec);
      }
    }
  }
  visit(...viewGrammar({ kind: 'topology' }));
  return [...productions].join('\n');
}

export function studioDslOverview() {
  return [
    'Architecture Studio language, version 1. A complete design is a System with Library, Deployment and Workloads blocks. Edit System source. Project is a file envelope for named versions and the per-project Assistant setting.',
    'Define component types and their typed ports and input handlers in Library. A component type may also state its Purpose "…" and one Responsibility knows, does or decides "…" per obligation, as on a CRC card; the simulation does not read them. Instantiate them as Component id : type. Connect an output to an input of the same event type, or of a more general one, using Attachment endpoint To connector.role. Allocate occurrences to hosts in Deployment. A Host’s Scheduling arrival|priority|deadline (arrival when omitted) chooses which waiting job a free lane takes next: the oldest, the highest workload Priority, or the earliest request deadline, after replies resuming their callers and pings; a running job is never interrupted. A Workload’s Priority is a whole number from 0 to 9, higher served first, 0 when omitted. Each Outage At <ms> For <ms>; in a Host takes it down for that time in every run, on top of its MeanFailure and MeanRepair; outages of one host must not overlap. A Link or SiteLink may have Outage At <ms> For <ms>; too: messages that reach it meanwhile wait and cross once it is back. Each Crash At <ms> For <ms>; in a Component crashes it at that time in every run, losing its running and waiting work while its host stays up, and restarts it that long after; crashes of one component must not overlap. In a replicate-and-distribute Tactic, Replica <id> On <host> { Standby true; } adds a warm spare that stands by until a watchdog suspects a replica on duty; the template must be watched. Workloads inject at a target input and observe completion at an output. Experiment sets the observation horizon, replications and seed. Layout records diagram positions.',
    'Declaration keywords are case-insensitive. Identifiers are case-sensitive. Use a quoted string for descriptive text, braces for blocks and semicolons for leaves. Comments use // or /* ... */. In the grammar, * permits repetition, ? marks optional children and | separates alternatives. Required sections for a complete file override the projection grammar. Qualify endpoints with instance.port and occurrence paths with slashes. An omitted Links list selects the site network; Links [] explicitly selects a network without physical links. Time uses ms, power W, bandwidth Mbps and payloads B. Outcome Probability is a fraction. OnTime uses percent or an explicit fraction.',
    'Event types form a generalization hierarchy declared in Library: Event X; declares a root type and Event X Is A, B; gives X the parents A and B, in that order, so an X is an A and a B. A test reads Is and a send reads As. Is T; in an On block guards the rule: it handles only messages of type T or a subtype, and the most specific guard wins after the state guard. Emit o As T; sends a T on output o. In a Workload, each Mix T n %; line is one event type of arriving messages with its share; Completion e.o Is T; completes a request only on an emission of type T or a subtype, and Observe m At e.o Is T observes only those. A design without Event declarations compares event types by name.',
    `Connector protocol names: ${Object.keys(namedConnectorProtocols).join(', ')}.`,
    `Routing policy names: ${Object.keys(routingLibrary).join(', ')}. Style profiles: ${Object.keys(styleProfiles).join(', ')}.`,
    'Review contains Requirement (Title, optional Story { AsA; IWant; SoThat; }, Markdown and repeated Criterion id { Given; When; Then; } or Criterion id { Markdown; }) and six-part Scenario (Source, Stimulus, Environment, Artifact, Response, Measure) records. Scenario Requirement links a functional ID. Workload binds stimulus and artifact input, Milestone optionally selects a named observed output instead of completion. Metric on-time uses minimum Threshold percent within DeadlineMs. mean-latency, p95-latency and recovery use maximum ms, throughput minimum requests/s, readiness minimum percent, energy maximum J across all hosts in the observation window. Manual verification needs only descriptive Measure. Mappings can wait until checking. Rationale records assumptions.',
  ].join('\n');
}

let details;
export function studioDslDetails() {
  if (details) return details;
  const primitives = inspectArchitecture(blankModel()).nodes
    .filter(node => node.kind === 'axiom' || node.kind === 'connector-operation')
    .map(({ id, data }) => `${id}: ${data.definition ?? data.description ?? data.title}`);
  details = [
    'Grammar', languageProductions(), 'Executable semantics', ...primitives,
    'Use the design-specific definition graph for resolved connector protocols, role bindings, transformations, style criteria and routing policies. Every definition links to the rules it uses.',
  ].join('\n');
  return details;
}

export function studioDslReference() {
  return studioDslOverview() + '\n' + studioDslDetails();
}
