import { criterionParts, reviewSections, storyParts } from './review-schema.mjs';
import { scenarioChecks, scenarioMetrics } from './scenario-checks.mjs';
import { inspectArchitecture, validateArchitecture } from './analysis.mjs';
import { canonicalJson } from './comparison-runs.mjs';
import { estimate, finePercent } from './result-numbers.mjs';
import { parseDesignDsl, printDesignDsl } from './studio-dsl.mjs';
import { studioDslReference } from './studio-dsl-reference.mjs';
import { maximumSourceLength } from './studio-dsl-syntax.mjs';
import { comparisonTable, versionOutcomes } from './version-comparison.mjs';
import { simulateInWorker } from './assistant-simulation.mjs';
import { viewEvidence } from './assistant-view.mjs';
import { tokens } from './assistant-tokens.mjs';
import { createSkillReader, skillTool } from './assistant-skills.mjs';

const designId = { type: 'string', description: 'baseline or a candidate ID returned by edit_design or edit_requirements.' };
const object = (properties, required) => ({ type: 'object', properties, required, additionalProperties: false });
const sources = ['dsl', 'language', 'requirements', 'definitions', 'assumptions', 'result', 'comparison'];
const string = { type: 'string' };
const pageSize = 6000;

function requirementRecords(section) {
  const { fields, extensions = [] } = reviewSections[section];
  const properties = { id: string };
  for (const { key, type, label } of [...fields, ...extensions]) {
    properties[key] = { type: type === 'number' ? 'number' : 'string', description: label };
    if (type === 'metric') properties[key].enum = Object.keys(scenarioMetrics);
  }
  if (section === 'requirements') {
    const textFields = parts => Object.fromEntries(parts.map(({ key }) => [key, string]));
    properties.story = object(textFields(storyParts), storyParts.map(({ key }) => key));
    properties.criteria = { type: 'array', maxItems: 64,
      items: object({ id: string, ...textFields(criterionParts), markdown: string }, ['id']) };
  }
  return { type: 'array', maxItems: 64, items: object(properties, ['id']) };
}

export const assistantTools = [
  skillTool,
  {
    name: 'read_studio',
    description: 'Read project DSL, requirements (functional requirements, quality scenarios and checks), its language reference, executable definitions ({roots, nodes} keyed by node ID), failure assumptions, complete simulation result, or candidate comparison. An optional path selects object keys or array indexes, e.g. ["simulated","workloads","0"]. Read subsequent pages at nextOffset.',
    parameters: object({
      source: { type: 'string', enum: sources }, designId,
      path: { type: 'array', items: string }, offset: { type: 'integer', minimum: 0 },
    }, ['source']),
  },
  {
    name: 'edit_design',
    description: 'Create a separate draft by applying literal DSL replacements in order. Each find must occur exactly once in the current text at its step. The entire draft is validated atomically. Returns its new designId.',
    parameters: object({
      designId, edits: { type: 'array', minItems: 1, maxItems: 32, items: object({ find: string, replace: string }, ['find', 'replace']) },
    }, ['designId', 'edits']),
  },
  {
    name: 'edit_requirements',
    description: 'Add or update requirements and scenarios by ID in a separate DSL draft. Omitted fields are preserved. New requirements need title and can use markdown or story {asA,iWant,soThat}. Supply the full criteria array to replace it. Each criterion has its own stable id and either given, when, then or markdown. New scenarios need source, stimulus, environment, artifact, response, measure. Supply metric and threshold in %, ms, requests/s or J, and deadlineMs for on-time. Workload maps the stimulus and artifact input. Omit milestone for the completion output. Use propose_design for review.',
    parameters: object({ designId, requirements: requirementRecords('requirements'), scenarios: requirementRecords('scenarios') }, ['designId']),
  },
  {
    name: 'simulate_design',
    description: 'Run this design headlessly in a separate worker (or reuse its completed run). Returns workload outcomes and available output sections. Use read_studio for any full result field, including traces and execution samples.',
    parameters: object({ designId }, ['designId']),
  },
  {
    name: 'propose_design',
    description: 'Select one validated draft for the user to review and apply. Give the reason for the change, measured effect when available and relevant tradeoff.',
    parameters: object({ designId, reason: string }, ['designId', 'reason']),
  },
];

function page(value, path = [], offset = 0) {
  if (!Array.isArray(path) || path.some(key => typeof key !== 'string')) {
    throw new Error('Supply path as an array of object keys or string indexes.');
  }
  for (const key of path) {
    if (!value || typeof value !== 'object' || !Object.hasOwn(value, key)) throw new Error('No output exists at that path.');
    value = value[key];
  }
  const source = typeof value === 'string' ? value : JSON.stringify(value);
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > source.length) throw new Error('Choose an offset inside this output.');
  const end = Math.min(source.length, offset + pageSize);
  return { text: source.slice(offset, end), total: source.length, nextOffset: end < source.length ? end : null };
}

function editedSource(source, edits) {
  if (!Array.isArray(edits) || !edits.length || edits.length > 32) throw new Error('Supply between 1 and 32 DSL replacements.');
  for (const edit of edits) {
    if (!edit || typeof edit.find !== 'string' || !edit.find || typeof edit.replace !== 'string') {
      throw new Error('Each replacement needs a nonempty find string and a replace string.');
    }
    const start = source.indexOf(edit.find);
    if (start < 0 || start !== source.lastIndexOf(edit.find)) {
      throw new Error('The find text must match exactly once. Read the current DSL and include enough surrounding text.');
    }
    if (source.length - edit.find.length + edit.replace.length > maximumSourceLength) throw new Error('The edited DSL exceeds 2 MB.');
    source = source.slice(0, start) + edit.replace + source.slice(start + edit.find.length);
  }
  return source;
}

function editRequirements(design, edits) {
  if (!edits.requirements?.length && !edits.scenarios?.length) throw new Error('Supply at least one requirement or scenario.');
  const review = { ...design.review };
  for (const kind of ['requirements', 'scenarios']) {
    const changes = edits[kind];
    if (changes === undefined) continue;
    if (!Array.isArray(changes) || changes.length > 64 || new Set(changes.map(row => row?.id)).size !== changes.length) {
      throw new Error('Provide up to 64 distinct records per section.');
    }
    const rows = new Map((review[kind] ?? []).map(item => [item.id, item]));
    const schema = requirementRecords(kind).items.properties;
    for (const row of changes) {
      if (!row?.id || Object.keys(row).some(key => !Object.hasOwn(schema, key))) throw new Error('Check the ' + kind + ' fields and ID.');
      rows.set(row.id, { ...rows.get(row.id), ...row });
    }
    if (changes.length) review[kind] = [...rows.values()];
  }
  const next = { ...design, review };
  const issues = validateArchitecture(next);
  if (issues.length) throw new Error(issues.map(issue => issue.path + ' ' + issue.message).join(' '));
  return printDesignDsl(next);
}

function simulationSummary({ design, result }) {
  if (!result) return { available: false };
  return {
    available: true, experiment: result.experiment, stochastic: result.stochastic,
    checks: scenarioChecks(design, result), sections: Object.keys(result), outcomes: versionOutcomes(result, design),
    availability: result.simulated.workloads.map(workload => ({
      id: workload.id, simulatedReadiness: workload.availability, runsWithServiceLoss: workload.firstFailures,
      exactService: result.exact.services?.find(service => service.id === workload.id),
    })),
  };
}

function inspection(entry) {
  entry.inspection ??= inspectArchitecture(entry.design);
  return entry.inspection;
}

/** The executable model includes nested assemblies and tactic-generated replicas. */
function failureAssumptions(entry) {
  const { hosts, instances } = inspection(entry).model;
  return {
    hostCount: hosts.length, componentCount: instances.length,
    hostsWithFailureLaws: hosts.filter(host => host.mttfMs != null)
      .map(({ id, mttfMs, mttrMs }) => ({ id, mttfMs, mttrMs })),
    componentsWithFailureLaws: instances.filter(instance => instance.mttfMs != null)
      .map(({ id, host, mttfMs, startupMs }) => ({ id, host, mttfMs, startupMs })),
  };
}

function recordedFindings(name, entry) {
  if (!entry.result) return [name + ': no completed simulation.'];
  const { outcomes, availability, experiment } = simulationSummary(entry);
  const lines = [name + ': ' + experiment.replications + ' run(s), horizon ' + experiment.horizonMs + ' ms.'];
  for (const [index, workload] of availability.entries()) {
    const share = estimate(workload.simulatedReadiness);
    if (share !== null) lines.push(workload.id + ' was ready for ' + finePercent(share) + ' of the simulated time.');
    lines.push(outcomes[index].headline);
  }
  return lines;
}

function sourceFor(name, entry, baseline) {
  if (name === 'dsl') return entry.dsl;
  if (name === 'requirements') {
    const { requirements = [], scenarios = [] } = entry.design.review ?? {};
    return { requirements, scenarios, checks: scenarioChecks(entry.design, entry.result) };
  }
  if (name === 'language') return studioDslReference();
  if (name === 'assumptions') return failureAssumptions(entry);
  if (name === 'definitions') {
    const { roots, nodes } = inspection(entry);
    return { roots, nodes: Object.fromEntries(nodes.map(node => [node.id, node])) };
  }
  if (name === 'result') {
    if (!entry.result) throw new Error('No completed result exists for this design. Call simulate_design first.');
    return entry.result;
  }
  if (name === 'comparison') {
    if (entry === baseline || !entry.result || !baseline.result) throw new Error('Simulate the baseline and a candidate, then read comparison on the candidate.');
    if (canonicalJson(entry.result.experiment) !== canonicalJson(baseline.result.experiment)) {
      throw new Error('Experiment settings differ. Read each result individually or simulate a candidate with the baseline settings for a controlled comparison.');
    }
    return comparisonTable([baseline, entry].map(item => ({ ...item, inspection: inspection(item) })));
  }
  throw new Error('Choose a declared studio source.');
}

// A complete System already includes the backlog. When the source is paged,
// keep records together and preserve stable indexes for targeted follow-ups.
function openingRequirements({ review = {} }, complete) {
  const { requirements = [], scenarios = [] } = review;
  const counts = { functional: requirements.length, scenarios: scenarios.length };
  if (complete) return { ...counts, included: 'dsl' };
  const records = { requirements, scenarios };
  if (tokens(records) <= 12 * 1024) return { ...counts, records };
  const index = {};
  for (const [key, items] of Object.entries(records)) {
    index[key] = items.map(({ id, title, quality }) => ({ id, title: (title || quality || '').slice(0, 80) }));
  }
  return { ...counts, index, lookup: 'read_studio source requirements, path [collection, string index]' };
}

function contextSummary(baseline) {
  const failures = failureAssumptions(baseline);
  const run = simulationSummary(baseline);
  const limit = 12;
  return {
    failureAssumptions: {
      ...failures,
      hostsWithFailureLaws: failures.hostsWithFailureLaws.slice(0, limit),
      componentsWithFailureLaws: failures.componentsWithFailureLaws.slice(0, limit),
      additionalHostLaws: Math.max(0, failures.hostsWithFailureLaws.length - limit),
      additionalComponentLaws: Math.max(0, failures.componentsWithFailureLaws.length - limit),
    },
    run: !run.available ? run : {
      ...run, checks: run.checks.slice(0, limit), outcomes: run.outcomes.slice(0, limit), availability: run.availability.slice(0, limit),
      additionalWorkloads: Math.max(0, run.outcomes.length - limit),
    },
  };
}

/** One request owns these drafts and evidence. Only the editor can commit a returned proposal. */
export function createAssistantWorkspace({ design, result, simulate = simulateInWorker, readSkill, chats }) {
  const skills = createSkillReader(readSkill);
  const baseline = { design, dsl: printDesignDsl(design), result };
  // Bound tokenization work on large imports. The original is always pageable.
  const source = baseline.dsl;
  const openingDsl = source.length <= 96000 && tokens(source) <= 16 * 1024
    ? { text: source, total: source.length, nextOffset: null } : page(source);
  const requirements = openingRequirements(design, openingDsl.nextOffset === null);
  const entries = new Map([['baseline', baseline]]);
  let proposal = null;

  async function executeTool(name, args, { signal, onStatus = () => {} } = {}) {
    signal?.throwIfAborted();
    if (!args || typeof args !== 'object' || Array.isArray(args)) throw new Error('Supply an object of tool arguments.');
    if (chats && name === 'list_chats') {
      const result = page(chats.list(), [], args.offset);
      chats.report('Listed chat names');
      return result;
    }
    if (chats && name === 'read_recent_chats') {
      const { messages, ...range } = chats.recent(args);
      const result = page(messages, [], args.offset);
      const names = [...new Set(messages.map(message => message.name))];
      chats.report(names.length ? 'Read recent messages · ' + names.join(', ') : 'Checked recent messages');
      return { ...range, ...result };
    }
    if (chats && name === 'read_chat') {
      const { messages, ...range } = chats.read(args.name, args.endTurn);
      const result = page(messages, [], args.offset);
      chats.report('Read chat · ' + range.name);
      return { ...range, ...result };
    }
    if (name === skillTool.name) return skills.load(args.topics, signal);
    const id = name === 'read_studio' && args.designId === undefined ? 'baseline' : args.designId;
    const entry = entries.get(id);
    if (!entry) throw new Error('Choose baseline or an existing candidate ID.');
    if (name === 'read_studio') return page(sourceFor(args.source, entry, baseline), args.path, args.offset);
    if (name === 'edit_design' || name === 'edit_requirements') {
      const source = name === 'edit_requirements' ? editRequirements(entry.design, args) : editedSource(entry.dsl, args.edits);
      const next = parseDesignDsl(source);
      const dsl = printDesignDsl(next);
      if (dsl === entry.dsl) throw new Error('The edits leave the architecture unchanged.');
      for (const [existingId, existing] of entries) {
        if (existing.dsl === dsl) return { designId: existingId };
      }
      const nextId = 'candidate-' + entries.size;
      entries.set(nextId, { design: next, dsl });
      return { designId: nextId };
    }
    if (name === 'simulate_design') {
      if (!entry.result) {
        onStatus('Simulating ' + id + '…');
        try {
          const run = await simulate(entry.design, signal);
          signal?.throwIfAborted();
          entry.result = run;
        } finally {
          if (!signal?.aborted) onStatus('Waiting for the assistant…');
        }
      }
      return simulationSummary(entry);
    }
    if (name === 'propose_design') {
      if (entry === baseline || entry.dsl === baseline.dsl) throw new Error('Choose a changed candidate to propose.');
      if (typeof args.reason !== 'string' || !args.reason.trim()) throw new Error('Explain why the user should consider this change.');
      proposal = { designId: id, entry, reason: args.reason.trim() };
      return { readyForReview: true, designId: id };
    }
    throw new Error('Unknown assistant tool.');
  }

  return {
    executeTool,
    skillsForQuestion: (prompt, signal) => skills.forQuestion(prompt, signal, chats?.skills),
    getProposal() {
      if (!proposal) return null;
      const { entry, reason } = proposal;
      // Display the engine's own measurements alongside the assistant's explanation.
      return { design: entry.design, dsl: entry.dsl, reason,
        baseline: simulationSummary(baseline), candidate: simulationSummary(entry) };
    },
    viewContext: view => {
      if (!view && !chats) return;
      const currentView = viewEvidence(view, design, { complete: openingDsl.nextOffset === null,
        source, hasRequirements: Boolean(requirements.records) });
      if (view?.view === 'requirements') currentView.checks = scenarioChecks(design, result);
      return { currentChat: chats?.name, currentView };
    },
    context: () => ({
      dsl: openingDsl, requirements,
      ...contextSummary(baseline),
    }),
    resumeOverview() {
      const measured = [...entries].filter(([id, entry]) => id !== 'baseline' && entry.result).slice(-4);
      const reviewed = new Map([['baseline', baseline], ...measured]);
      if (proposal) reviewed.set(proposal.designId, proposal.entry);
      return {
        designIds: entries.size === 1 ? 'baseline' : 'baseline, candidate-1 through candidate-' + (entries.size - 1),
        proposedDesignId: proposal?.designId ?? null,
        simulations: [...reviewed].map(([id, entry]) => {
          if (!entry.result) return { id, measured: false };
          const summary = simulationSummary(entry);
          return { id, measured: true, experiment: summary.experiment, additionalWorkloads: Math.max(0, summary.outcomes.length - 8),
            workloads: summary.outcomes.slice(0, 8).map((outcome, index) => ({
            id: outcome.id, meanLatencyMs: outcome.latency.typicalMs, onTimeShare: outcome.onTimeShare,
            simulatedReadiness: estimate(summary.availability[index].simulatedReadiness),
          })) };
        }),
      };
    },
    localSummary(reason) {
      const lines = ['Architecture Studio results for ' + design.title + '.',
        'The provider could not finish its explanation. ' + reason, ...recordedFindings('Baseline', baseline)];
      const faults = failureAssumptions(baseline);
      if (!faults.hostsWithFailureLaws.length && !faults.componentsWithFailureLaws.length) {
        lines.push('The design models no host or component failures. To evaluate outage recovery, choose a critical dependency and model a failure and repair assumption for it before comparing alternatives.');
      } else {
        lines.push('Modeled failure sources: ' + [...faults.hostsWithFailureLaws, ...faults.componentsWithFailureLaws].map(item => item.id).join(', ') + '.');
      }
      const candidate = proposal?.entry ?? [...entries.values()].reverse().find(entry => entry !== baseline && entry.result);
      if (candidate) lines.push(...recordedFindings(proposal ? 'Proposed design' : 'Last simulated candidate', candidate));
      return lines.join('\n');
    },
  };
}
