import { singlePointsOfFailure, inspectArchitecture } from '../architecture-studio/analysis.mjs';
import { buildCodeModel } from '../architecture-studio/code-model.mjs';
import { codeNames } from '../architecture-studio/code-printers/index.mjs';
import { printPythonProgram } from '../architecture-studio/code-printers/python-program.mjs';
import { missionDesign } from './studio-model.mjs';
import { crewTrial } from './mission-checks.mjs';
import { evaluateMission } from './simulation.mjs';

// Kite is a local simulation. A student signs off on a model. The proposed
// implementation makes one additional change that a weak regression test misses.
function component(model, id) {
  const instance = model.instances.find(item => item.id === id);
  return model.types.find(type => type.id === instance.type);
}

function releaseFirst(model, target) {
  const scheduler = component(model, 'scheduler');
  const handler = scheduler.handlers.find(item => item.input === 'start');
  const order = handler.outcomes[0].emit;
  const request = model.connections.find(link => link.to === target + '.start');
  const port = request.from.slice('scheduler.'.length);
  order.unshift(...order.splice(order.indexOf(port), 1));
}

const shortcuts = [
  model => {
    for (const service of model.instances) if (service.id !== 'monitor') service.host = 'RailA';
  },
  model => releaseFirst(model, 'archive'),
  model => {
    const filter = component(model, 'filter');
    const { states, handlers, initialState } = component(missionDesign(2, { location: 'receiver', key: 'number', history: 'last' }), 'filter');
    Object.assign(filter, { states, handlers, initialState });
  },
  model => {
    releaseFirst(model, 'air');
    releaseFirst(model, 'signal');
  },
];

function powered(rail) {
  return ({ design }) => {
    const [probe] = singlePointsOfFailure(design);
    const passed = probe.reachable && !probe.hosts.includes('Rail' + rail);
    return { passed, observation: 'Rail ' + rail + ' offline. ' + (passed ? 'A controller answered the reachability check.' : 'No reachable controller.') };
  };
}

function deadline(job) {
  return ({ run }) => {
    const status = run.simulated.workloads[0].observations.find(entry => entry.id === job);
    return {
      passed: status.onTime === 1 && !status.duplicates,
      observation: 'Finished at tick ' + (status.latency.meanMs ?? 'unknown') + '. Due by tick ' + status.deadlineMs + '.',
    };
  };
}

function launches(expected) {
  return ({ run }) => {
    const observed = run.simulated.workloads.slice(0, expected.length).map(job => job.assertions[0].observed);
    return {
      passed: expected.every((count, i) => count === observed[i]),
      observation: 'Launches per delivery were ' + observed.join(', ') + '. Expected ' + expected.join(', ') + '.',
    };
  };
}

// Compare an ordinary check with a check that distinguishes the proposed change
// from the signed design. Both run on the same fixed, reproducible crew workload.
const probes = [
  [
    ['Cut rail B. Can the monitor still reach a controller?', powered('B')],
    ['Cut rail A. Can the monitor still reach a controller?', powered('A')],
  ],
  [
    ['Does crew air finish by tick 3?', deadline('air')],
    ['Does the archive finish by tick 10?', deadline('archive')],
  ],
  [
    ['Send 41, then 42. Do two pods leave?', launches([1, 1])],
    ['Send 41, 42, then 41. Does the retry launch zero pods?', launches([1, 1, 0])],
  ],
  [
    ['Is pod air ready by tick 4?', deadline('guests')],
    ['Is guidance ready by tick 7?', deadline('signal')],
  ],
];

// A custom delay, extra rule or tactic can neutralize the deliberately bad
// implementation. In that case exercise the shortcut on the mission's reference
// platform. Correction and deployment always use the student's own design.
function proposalFor(index, approved, air) {
  const draft = structuredClone(approved.design);
  try {
    shortcuts[index](draft);
    const trial = crewTrial(index, draft, undefined, air);
    const results = probes[index].map(([, run]) => run(trial));
    if (results.filter(result => result.passed).length === 1) return { draft, trial };
  } catch {
    // A custom assembly may hide the start handler or own its deployment.
  }
  const reference = missionDesign(index, approved.plan, air);
  shortcuts[index](reference);
  return { draft: reference, trial: crewTrial(index, reference, undefined, air), reference: true };
}

export function proposePatch(index, design, airDesign) {
  const air = index === 3 ? crewTrial(0, airDesign).plan : undefined;
  const approved = crewTrial(index, design, undefined, air);
  const { draft, trial: proposal, reference } = proposalFor(index, approved, air);
  return {
    draft, reference,
    approved: structuredClone(design),
    measure: approved.design.review.scenarios[0].measure,
    tests: probes[index].map(([question, run]) => ({
      question, run: () => run(proposal), verify: () => run(approved),
    })),
    // Test the actual submitted model again and keep its evidence, decisions and layout intact.
    repair: () => evaluateMission(index, design, undefined, airDesign),
  };
}

function pythonFiles(model) {
  const inspection = inspectArchitecture(model);
  const code = buildCodeModel(model, inspection);
  const { files } = printPythonProgram(code, codeNames('python', code), model, { bodies: 'solution', inspection });
  return new Map(files.filter(file => file.typeId || file.path === 'system.py').map(file => [file.path, file.content]));
}

/** Diff the two Studio-generated programs. The tests exercise their models, never arbitrary student code. */
export async function pythonDiff(from, to) {
  const vendor = await import('../vendor/jsdiff/8.0.4/diff.min.js');
  const diff = globalThis.Diff ?? vendor.default;
  const before = pythonFiles(from);
  const after = pythonFiles(to);
  const parts = [];
  for (const path of new Set([...before.keys(), ...after.keys()])) {
    const oldText = before.get(path) ?? '';
    const newText = after.get(path) ?? '';
    if (oldText === newText) continue;
    const change = diff.createTwoFilesPatch('a/' + path, 'b/' + path, oldText, newText, undefined, undefined,
      { context: 2, timeout: 500, headerOptions: diff.FILE_HEADERS_ONLY });
    if (change === undefined) throw new Error('The change is too large to preview.');
    parts.push(change);
  }
  return parts.join('\n');
}
