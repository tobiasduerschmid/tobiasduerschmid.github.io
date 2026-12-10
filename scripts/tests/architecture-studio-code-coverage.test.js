// Coverage of the Code view (spec, "Verification"): every element a student can select in any diagram view of any
// example has a Code view whose own lines show in every language (an element with nothing placed on it or carried by it
// too: its view says so), or its kind is listed below as drawing only, with the reason; every kind of unit and member prints in every language; and every creation and binding has exactly one place
// in the design's code. A new item kind, unit kind or member kind fails here until it has code or a listed reason.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');

const codeModel = import('../../js/architecture-studio/code-model.mjs');
const engine = import('../../js/architecture-studio/analysis.mjs');
const examples = import('../../js/architecture-studio/examples.mjs');
const framework = import('../../js/architecture-studio/code-framework.mjs');
const printers = import('../../js/architecture-studio/code-printers/index.mjs');
const projection = import('../../js/architecture-studio/diagram-projection.mjs');
const targets = import('../../js/architecture-studio/code-targets.mjs');
const { designsToRun, watchedByHeartbeat } = require('./architecture-studio-code-runners/designs.js');

/** Item kinds that are only drawing: what each draws is stated on the lines of another element, named here. */
const drawnOnly = {
  trigger: 'the arrow from an input port to its handler: the handler’s signature names the port',
  alternative: 'the arrow from a handler to an outcome: the outcome is a line of the handler’s comment',
  emission: 'the arrow from an outcome to an output port: it is the outcome’s send in the handler',
  'state-change': 'the arrow from an outcome to its next state: the outcome’s comment and state change in the handler',
  initial: 'the initial pseudostate: the initial state’s declaration says that it is initial',
  'initial-transition': 'the arrow from the initial pseudostate: the initial state’s declaration says that it is initial',
  binding: 'the arrow from a public port of an assembly to the port inside it: it is the public port’s own line',
  allocation: 'the arrow from an occurrence to its host: it is the host argument of the occurrence’s creation line',
  'element-flow': 'the arrow between two elements of a connector type: it is the order of the composition lines',
  'workload-target': 'where a workload arrives: the workload’s comment at the arriving handler says so',
  'workload-completion': 'where a workload completes: the workload’s comment at the completing output says so',
  'workload-assertion': 'a further check of a workload: the workload’s comment states its response measure',
  generalization: 'the line from an event type to a parent: the child’s declaration names the parent',
  context: 'a read-only copy of the architecture’s wiring that Workloads draws for orientation, not an element',
  'network-settings': 'the network’s shared settings: a simulator assumption the code leaves out, as its header says;'
    + ' each network element that carries traffic states its own values',
};

const unitKinds = ['component-class', 'assembly-class', 'wiring', 'connector-class', 'policy-class', 'comment-block',
  'event-type'];
const memberKinds = ['input', 'handler', 'output', 'state', 'comment', 'creation', 'binding', 'compose', 'role', 'watch', 'periodic'];

/** Every diagram view the editor can open on a design: Availability too, which alone shows a design's monitoring. */
function viewsOf(model) {
  const assemblies = (model.assemblyLibrary ?? []).map(item => item.id);
  return [
    { kind: 'topology' }, { kind: 'topology', concern: 'availability' }, { kind: 'deployment' }, { kind: 'workload' },
    { kind: 'library' },
    ...assemblies.flatMap(assembly => [{ kind: 'topology', assembly }, { kind: 'topology', assembly, concern: 'availability' },
      { kind: 'deployment', assembly }]),
    ...model.types.flatMap(type => [{ kind: 'behavior', typeId: type.id },
      ...(type.states?.length ? [{ kind: 'behavior', typeId: type.id, notation: 'state' }] : [])]),
    ...(model.connectorTypes ?? []).map(type => ({ kind: 'connector', typeId: type.id })),
  ];
}

/**
 * Each example, and the design with a heartbeat watchdog no example has, with its code model and a printer that prints
 * each unit once per language with the design's names.
 */
async function exampleDesigns() {
  const { studioExamples } = await examples;
  const { buildCodeModel } = await codeModel;
  const { inspectArchitecture } = await engine;
  const { codeNames, printUnit } = await printers;
  const heartbeat = { id: 'watched workers with a heartbeat watchdog too', model: await watchedByHeartbeat() };
  return [...studioExamples, heartbeat].map(({ id, model: authored }) => {
    const model = structuredClone(authored);
    const code = buildCodeModel(model, inspectArchitecture(model));
    const naming = new Map();
    const print = (language, unit) => {
      if (!naming.has(language)) naming.set(language, { names: codeNames(language, code), units: new Map() });
      const { names, units } = naming.get(language);
      if (!units.has(unit)) units.set(unit, printUnit(language, unit, { naming: names }));
      return units.get(unit);
    };
    return { id, model, code, print };
  });
}

/** Every item of every view of a design, with the view and the graph it is drawn in. */
async function* itemsOf(model) {
  const { diagramSnapshot } = await projection;
  for (const view of viewsOf(model)) {
    const graph = diagramSnapshot(model, view);
    for (const item of [...graph.nodes, ...graph.edges]) yield { item, view, graph };
  }
}

const inFocus = ids => line => ids.includes(line.member) || ids.includes(line.part);

async function frameworksByLanguage() {
  const { codeLanguages } = await printers;
  const { loadFramework } = await framework;
  const read = url => fs.promises.readFile(url, 'utf8');
  return new Map(await Promise.all(codeLanguages.map(async ({ id }) => [id, await loadFramework(id, read)])));
}

/**
 * Asserts that a Code view of `focus` shows the element's own lines in `language`: the first block of the design's
 * code has a line in focus, and every framework class it names is in that language's framework, with any part in
 * focus among its lines.
 */
function assertShownIn(language, focus, design, frameworks, about) {
  if (focus.unit) {
    const { lines } = design.print(language, focus.unit);
    assert.ok(lines.some(inFocus(focus.members)), `${about}: no line in focus in ${language}`);
  } else {
    assert.ok(focus.framework?.length, `${about}: neither design code nor a framework class`);
  }
  for (const shown of focus.framework ?? []) {
    const region = frameworks.get(language).get(shown.concept);
    assert.ok(region, `${about}: no framework class ${shown.concept} in ${language}`);
    if (shown.focus?.length) {
      assert.ok(region.lines.some(line => shown.focus.includes(line.part)), `${about}: ${shown.concept} has no part in focus in ${language}`);
    }
  }
}

test('every item of every view of every example has code in every language, or its kind says why not', async () => {
  const { codeTargetOf } = await targets;
  const { codeFocus } = await codeModel;
  const { codeLanguages } = await printers;
  const frameworks = await frameworksByLanguage();
  const seen = { drawnOnly: new Set() };
  for (const design of await exampleDesigns()) {
    for await (const { item, view } of itemsOf(design.model)) {
      const about = `${design.id}: ${item.id} in ${JSON.stringify(view)}`;
      const target = codeTargetOf(item, view);
      if (!target) {
        assert.ok(Object.hasOwn(drawnOnly, item.kind), `${about} has no code target and its kind is not listed`);
        seen.drawnOnly.add(item.kind);
        continue;
      }
      assert.ok(!Object.hasOwn(drawnOnly, item.kind), `${about} has a code target, yet its kind is listed as drawing only`);
      const focus = codeFocus(design.code, target);
      assert.ok(focus, `${about} has a code target and no code`);
      for (const { id: language } of codeLanguages) assertShownIn(language, focus, design, frameworks, about);
    }
  }
  // A listed kind that no example draws any more is a stale entry.
  assert.deepEqual([...seen.drawnOnly].sort(), Object.keys(drawnOnly).sort());
});

test('every style claim of every example and every applied tactic has code in every language', async () => {
  const { buildCodeModel, codeFocus } = await codeModel;
  const { inspectArchitecture } = await engine;
  const { codeLanguages, codeNames, printUnit } = await printers;
  const frameworks = await frameworksByLanguage();
  let claims = 0;
  let tactics = 0;
  for (const { name, model } of await designsToRun()) {
    const code = buildCodeModel(model, inspectArchitecture(model));
    const design = { print: (language, unit) => printUnit(language, unit, { naming: codeNames(language, code) }) };
    const shown = [
      ...(model.styleClaims ?? []).map(claim => ({ kind: 'style-claim', id: claim.id })),
      ...(model.tacticApplications ?? []).map(application => ({ kind: 'tactic', id: application.id })),
    ];
    for (const target of shown) {
      const focus = codeFocus(code, target);
      assert.ok(focus, `${name}: ${target.kind} ${target.id} has no code`);
      for (const { id: language } of codeLanguages) assertShownIn(language, focus, design, frameworks, `${name}: ${target.id}`);
      if (target.kind === 'tactic') tactics += 1;
      else claims += 1;
    }
  }
  assert.ok(claims > 0 && tactics > 0, `${claims} claims and ${tactics} tactics checked`);
});

test('every kind of unit and member prints at least one line in every language', async () => {
  const { buildCodeModel } = await codeModel;
  const { inspectArchitecture } = await engine;
  const { codeLanguages, codeNames, printUnit } = await printers;
  const seenUnits = new Set();
  const seenMembers = new Set();
  for (const { name, model } of await designsToRun()) {
    const code = buildCodeModel(model, inspectArchitecture(model));
    const units = [...code.units, ...code.tactics.flatMap(view => view.blocks.map(block => block.unit))];
    for (const { id: language } of codeLanguages) {
      const naming = codeNames(language, code);
      for (const unit of units) {
        const { lines } = printUnit(language, unit, { naming });
        assert.ok(lines.length > 0, `${name}: ${unit.kind} ${unit.id} prints nothing in ${language}`);
        seenUnits.add(unit.kind);
        for (const member of unit.members) {
          assert.ok(lines.some(inFocus([member.id])), `${name}: ${member.kind} ${member.id} prints nothing in ${language}`);
          seenMembers.add(member.kind);
        }
      }
    }
  }
  assert.deepEqual([...seenUnits].sort(), [...unitKinds].sort());
  assert.deepEqual([...seenMembers].sort(), [...memberKinds].sort());
});

test('every model element has exactly one place: no creation or binding is in two units', async () => {
  const { buildCodeModel } = await codeModel;
  const { inspectArchitecture } = await engine;
  for (const { name, model } of await designsToRun()) {
    const { units } = buildCodeModel(model, inspectArchitecture(model));
    const placed = new Map();
    for (const unit of units) {
      for (const member of unit.members.filter(item => ['creation', 'binding'].includes(item.kind))) {
        assert.ok(!placed.has(member.id), `${name}: ${member.id} is in ${placed.get(member.id)} and in ${unit.id}`);
        placed.set(member.id, unit.id);
      }
    }
    assert.ok(placed.size > 0 || !(model.instances ?? []).length, `${name}: nothing created`);
  }
});
