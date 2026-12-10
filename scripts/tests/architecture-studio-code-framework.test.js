// The framework a design's code builds on: hand-written source per language, cut into one class per concept by
// region markers. In every language, run with the language's own tool (scripts/tests/architecture-studio-code-runners/),
// its connector classes build the engine's presets with the catalog's parameters and set the element parameter each
// setting sets, and each style role class allows exactly its role's connectors. A customized connector type is a class of
// the design that composes exactly its own elements, and the Code view of a connector type, a connector element, a
// role or a framework class shows the framework class with the design's values.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { fileURLToPath } = require('node:url');

const frameworkModule = '../../js/architecture-studio/code-framework.mjs';
const framework = import(frameworkModule);
const codeModel = import('../../js/architecture-studio/code-model.mjs');
const engine = import('../../js/architecture-studio/analysis.mjs');
const catalog = import('../../js/architecture-studio/connector-catalog.mjs');
const examples = import('../../js/architecture-studio/examples.mjs');

const printers = import('../../js/architecture-studio/code-printers/index.mjs');
const runners = require('./architecture-studio-code-runners/index.js');

const frameworkFiles = {
  python: 'js/architecture-studio/code-frameworks/python/studio_framework.py',
  typescript: 'js/architecture-studio/code-frameworks/typescript/studio-framework.ts',
  java: 'js/architecture-studio/code-frameworks/java/StudioFramework.java',
  cpp: 'js/architecture-studio/code-frameworks/cpp/studio_framework.hpp',
};
const repository = path.resolve(__dirname, '../..');
const sourceOf = language => fs.readFileSync(path.join(repository, frameworkFiles[language]), 'utf8');

/** Runs `check(language, subtest)` for every language of the Code view, each as a subtest. */
async function inEveryLanguage(t, check) {
  const { codeLanguages } = await printers;
  for (const { id } of codeLanguages) await t.test(id, subtest => check(id, subtest));
}

/** As `inEveryLanguage`, marking a language whose tool is not installed as skipped, with why. */
async function runningEveryLanguage(t, check) {
  await inEveryLanguage(t, async (language, subtest) => {
    const missing = runners[language].missing();
    if (missing) {
      subtest.skip(`${language}: ${missing}, so its framework was not run`);
      return;
    }
    await check(runners[language], language);
  });
}

async function parsed(language) {
  const { parseFramework } = await framework;
  return parseFramework(sourceOf(language));
}

async function example(id) {
  const { studioExamples } = await examples;
  return structuredClone(studioExamples.find(entry => entry.id === id).model);
}

async function built(model) {
  const { buildCodeModel } = await codeModel;
  const { inspectArchitecture } = await engine;
  return buildCodeModel(model, inspectArchitecture(model));
}

/** The direct connectors as elements, per "The direct connectors" in docs/architecture-studio.md. */
const lineElements = {
  queue: ['distribute', 'transfer', 'deliver'],
  call: ['transfer', 'deliver', 'reply'],
  dispatch: ['distribute', 'transfer', 'deliver'],
};

/** Notification channel with its publish–subscribe type customized: a Buffer per subscriber, and Deliver waits. */
async function customizedNotifications() {
  const { presetElements } = await engine;
  const model = await example('notifications');
  const [distribute, transfer] = presetElements('publish-subscribe');
  model.connectorTypes[0].elements = [distribute, { element: 'buffer', scope: 'receiver', capacity: 4, whenFull: 'block' },
    transfer, { element: 'deliver', whenBusy: 'wait' }];
  return model;
}

test('every framework has a class for every concept, under the name every language gives it, and no other', async t => {
  const { frameworkClassNames, frameworkConcepts } = await framework;
  assert.deepEqual(Object.keys(frameworkClassNames).sort(), [...frameworkConcepts()].sort());
  await inEveryLanguage(t, async language => {
    const regions = await parsed(language);
    for (const concept of frameworkConcepts()) {
      assert.ok(regions.has(concept), `no region for ${concept}`);
      assert.equal(regions.get(concept).name, frameworkClassNames[concept], concept);
    }
    assert.deepEqual([...regions.keys()].sort(), [...frameworkConcepts()].sort());
  });
});

test('the concepts are the catalogs: elements, line modes, catalog and monitoring connectors, policies and watchdogs', async () => {
  const { frameworkConcepts, frameworkClassNames } = await framework;
  const { routingLibrary } = await engine;
  const { lineModes, monitoringConnectorKinds, typedConnectorKinds } = await catalog;
  const concepts = frameworkConcepts();
  for (const element of ['join', 'buffer', 'distribute', 'transfer', 'deliver', 'reply']) {
    assert.ok(concepts.includes(`element:${element}`), element);
  }
  for (const { mode } of lineModes) assert.ok(concepts.includes(`line:${mode}`), mode);
  for (const { id } of [...typedConnectorKinds, ...monitoringConnectorKinds]) assert.ok(concepts.includes(`connector:${id}`), id);
  for (const id of Object.keys(routingLibrary)) assert.ok(concepts.includes(`policy:${id}`), id);
  for (const concept of ['component', 'input-port', 'output-port', 'policy-interface', 'platform:remote', 'platform:restart',
    'platform:clock', 'watchdog:ping-echo', 'watchdog:heartbeat']) {
    assert.ok(concepts.includes(concept), concept);
  }
  // The spec's names (section 7): the two watchdogs in the tactics layer, and the two connectors they own.
  assert.deepEqual(['watchdog:ping-echo', 'watchdog:heartbeat', 'connector:ping-echo', 'connector:heartbeat']
    .map(concept => frameworkClassNames[concept]), ['PingEchoWatchdog', 'HeartbeatWatchdog', 'PingEcho', 'Heartbeat']);
});

test('marker lines and marks are not part of any class text', async t => {
  await inEveryLanguage(t, async language => {
    for (const [concept, region] of await parsed(language)) {
      assert.doesNotMatch(region.text, /studio:|^\s*(#|\/\/)\s*(end)?region\b/m, concept);
      assert.equal(region.text.split('\n').length, region.lines.length, concept);
      // A mark leaves no trailing space behind.
      assert.equal(region.text, region.text.replace(/[ \t]+$/gm, ''), concept);
    }
  });
});

test('every line mode, catalog and monitoring connector composes the engine\'s elements in pipeline order', async t => {
  const { presetElements } = await engine;
  const { monitoringConnectorKinds, typedConnectorKinds } = await catalog;
  await inEveryLanguage(t, async language => {
    const regions = await parsed(language);
    for (const [mode, elements] of Object.entries(lineElements)) {
      assert.deepEqual(regions.get(`line:${mode}`).compose, elements.map(name => `element:${name}`), mode);
    }
    for (const entry of [...typedConnectorKinds, ...monitoringConnectorKinds]) {
      assert.deepEqual(regions.get(`connector:${entry.id}`).compose,
        presetElements(entry.kind).map(element => `element:${element.element}`), entry.id);
    }
  });
});

test('a region resolves its markers into a line map: compose steps, role lines and links by concept', async () => {
  const { parseFramework } = await framework;
  const regions = parseFramework([
    'import { Connector } from "./base";',
    '// region studio:element:transfer Transfer',
    'export class Transfer {}',
    '// endregion',
    '',
    '// region studio:connector:pipe Pipe',
    'export class Pipe extends Connector {',
    '  carry = new Transfer();  // studio:uses element:transfer',
    '  writer = this.role("input"); // studio:role writer',
    '}',
    '// endregion',
  ].join('\n'));
  assert.deepEqual([...regions.keys()], ['element:transfer', 'connector:pipe']);
  const pipe = regions.get('connector:pipe');
  assert.equal(pipe.name, 'Pipe');
  assert.equal(pipe.text, [
    'export class Pipe extends Connector {', '  carry = new Transfer();', '  writer = this.role("input");', '}',
  ].join('\n'));
  assert.deepEqual(pipe.compose, ['element:transfer']);
  assert.deepEqual(pipe.lines.map(line => line.part ?? null), [null, 'element:transfer', 'connector-role:writer', null]);
  assert.deepEqual(pipe.lines[1].links, [{ start: 14, end: 22, concept: 'element:transfer' }]);
  // Its own name and names that are no concept stay plain text.
  assert.deepEqual(pipe.lines[0].links, []);
  assert.deepEqual(regions.get('element:transfer').compose, []);
});

test('a composition that uses an element twice lists it twice', async () => {
  const { parseFramework } = await framework;
  const regions = parseFramework([
    '# region studio:connector:pipe Pipe',
    'first = Transfer()  # studio:uses element:transfer',
    'second = Transfer()  # studio:uses element:transfer',
    '# endregion',
  ].join('\n'));
  assert.deepEqual(regions.get('connector:pipe').compose, ['element:transfer', 'element:transfer']);
});

/** The direct connectors with their parameters, per "The direct connectors" in docs/architecture-studio.md. */
const linePipelines = {
  Queued: [{ element: 'distribute', to: 'all' }, { element: 'transfer', delayMs: 0 }, { element: 'deliver', whenBusy: 'reject' }],
  BlockingCall: [{ element: 'transfer', delayMs: 0 }, { element: 'deliver', whenBusy: 'reject' },
    { element: 'reply', timeoutMs: null, replyDelayMs: 0, callerWaits: true }],
  Dispatch: [{ element: 'distribute', to: 'routing' }, { element: 'transfer', delayMs: 0 }, { element: 'deliver', whenBusy: 'reject' }],
};

test('every framework connector builds the engine\'s pipeline with the catalog\'s parameters', async t => {
  const { connectorElements } = await engine;
  const { monitoringConnectorKinds, typedConnectorKinds } = await catalog;
  const { frameworkClassNames } = await framework;
  const lines = Object.keys(linePipelines);
  // The monitoring connectors are composed as the engine's presets for the two kinds compose them.
  const kinds = [...typedConnectorKinds, ...monitoringConnectorKinds];
  await runningEveryLanguage(t, async runner => {
    const cases = [...kinds.map(entry => frameworkClassNames[`connector:${entry.id}`]), ...lines]
      .map(className => ({ className, settings: {} }));
    const built = await runner.pipelines(cases);
    kinds.forEach((entry, index) => assert.deepEqual(built[index],
      connectorElements({ kind: entry.kind, settings: entry.settings }), entry.id));
    lines.forEach((name, index) => assert.deepEqual(built[kinds.length + index], linePipelines[name], name));
  });
});

/** One value per setting an instance may give, two for those with two meanings. */
const settingSamples = [['delayMs', 5], ['capacity', 3], ['overflow', 'drop'], ['overflow', 'block'], ['retryMs', 7],
  ['timeoutMs', 50], ['replyDelayMs', 4], ['blocking', false], ['blocking', true]];

test('every setting an instance may give sets the element parameter the engine sets, on every catalog connector', async t => {
  const { connectorElements } = await engine;
  const { typedConnectorKinds } = await catalog;
  const { frameworkClassNames } = await framework;
  const cases = typedConnectorKinds.flatMap(entry => settingSamples.map(([key, value]) => ({ entry, settings: { [key]: value } })));
  await runningEveryLanguage(t, async runner => {
    const built = await runner.pipelines(cases.map(({ entry, settings }) =>
      ({ className: frameworkClassNames[`connector:${entry.id}`], settings })));
    cases.forEach(({ entry, settings }, index) => {
      assert.deepEqual(built[index], connectorElements({ kind: entry.kind, settings: { ...entry.settings, ...settings } }),
        `${entry.id} with ${JSON.stringify(settings)}`);
    });
  });
});

test('every framework is served from its file beside the module', async () => {
  const { codeLanguages } = await printers;
  const { frameworkUrl } = await framework;
  for (const { id } of codeLanguages) assert.ok(frameworkUrl(id).pathname.endsWith(`/${frameworkFiles[id]}`), id);
});

test('the framework of a language loads once from its file beside the module', async () => {
  const { frameworkUrl, loadFramework } = await framework;
  const url = frameworkUrl('python');
  assert.ok(url.pathname.endsWith('/js/architecture-studio/code-frameworks/python/studio_framework.py'), url.href);
  const read = [];
  const fromDisk = async address => {
    read.push(address.href);
    return fs.promises.readFile(fileURLToPath(address), 'utf8');
  };
  const first = await loadFramework('python', fromDisk);
  const second = await loadFramework('python', fromDisk);
  assert.equal(first, second);
  assert.deepEqual(read, [url.href]);
  assert.equal(first.get('element:buffer').name, 'Buffer');
  assert.throws(() => frameworkUrl('cobol'), /No framework/);
});

test('a framework that could not be read is not kept, so a later view can try again', async () => {
  const { loadFramework } = await import(`${frameworkModule}?failing`);
  await assert.rejects(loadFramework('python', async () => { throw new Error('offline'); }), /offline/);
  const regions = await loadFramework('python', async () => sourceOf('python'));
  assert.ok(regions.has('component'));
});

// The design's side: connector types, their elements and roles, as code-model units and focus.

test('a customized connector type is a class of the design that composes exactly its own elements', async () => {
  const { connectorElements } = await engine;
  const model = await customizedNotifications();
  const design = await built(model);
  const unit = design.units.find(item => item.kind === 'connector-class');
  assert.equal(unit.id, 'connector-type:NoticeChannel');
  assert.equal(unit.name, 'NoticeChannel');
  assert.deepEqual(unit.base, { concept: 'connector' });
  const compose = unit.members.filter(member => member.kind === 'compose');
  assert.deepEqual(compose.map(member => ({ element: member.data.element, ...member.data.parameters })),
    connectorElements(model.connectorTypes[0]));
  assert.deepEqual(compose.map(member => member.id), ['distribute', 'receiver', 'transfer', 'deliver']
    .map(slot => `connector-element:NoticeChannel.${slot}`));
  assert.deepEqual(compose.map(member => member.data.concept),
    ['element:distribute', 'element:buffer', 'element:transfer', 'element:deliver']);
  assert.deepEqual(unit.members.filter(member => member.kind === 'role').map(member => member.data),
    [{ role: 'publish', direction: 'input', phase: 'request' }, { role: 'deliver', direction: 'output', phase: 'request' }]);
});

test('a customized type\'s instance passes only its own settings, since the class composes the type\'s', async () => {
  const model = await customizedNotifications();
  model.connectorInstances[0].settings = { delayMs: 5 };
  const wiring = (await built(model)).units.find(unit => unit.kind === 'wiring');
  const creation = wiring.members.find(member => member.id === 'connector:notifications');
  assert.equal(creation.data.concept, null);
  assert.deepEqual(creation.data.settings, { delayMs: 5 });
  assert.deepEqual(creation.data.roles, {});
});

test('a catalog type names the roles it renames, and leaves out the settings its catalog entry fixes', async () => {
  const notifications = (await built(await example('notifications'))).units.find(unit => unit.kind === 'wiring');
  const channel = notifications.members.find(member => member.id === 'connector:notifications');
  assert.deepEqual(channel.data.roles, { publisher: 'publish', subscriber: 'deliver' });
  assert.deepEqual(channel.data.settings, { delayMs: 3 });

  const { buildCodeModel } = await codeModel;
  const model = await example('notifications');
  model.connectorTypes = [{ id: 'Ask', kind: 'call-return', settings: { blocking: false, timeoutMs: 500 }, roles: [
    { id: 'caller', direction: 'input', event: 'Notice', phase: 'request' },
    { id: 'callee', direction: 'output', event: 'Notice', phase: 'request' },
    { id: 'response', direction: 'input', event: 'Notice', phase: 'reply' },
    { id: 'return', direction: 'output', event: 'Notice', phase: 'reply' }] }];
  model.connectorInstances = [{ id: 'ask', type: 'Ask', attachments: [] }];
  const wiring = buildCodeModel(model, null).units.find(unit => unit.kind === 'wiring');
  const ask = wiring.members.find(member => member.id === 'connector:ask');
  assert.equal(ask.data.concept, 'connector:call-return-async');
  assert.deepEqual(ask.data.settings, { timeoutMs: 500 });
  assert.deepEqual(ask.data.roles, {});
});

test('a catalog connector type shows its framework class with the values the design gives it', async () => {
  const { codeFocus } = await codeModel;
  const design = await built(await example('notifications'));
  assert.deepEqual(codeFocus(design, { kind: 'connector-type', id: 'NoticeChannel' }), {
    unit: null, members: [], context: 'unit',
    framework: [{ concept: 'connector:publish-subscribe', parameters: { delayMs: 3 } }],
  });
  assert.equal(codeFocus(design, { kind: 'connector-type', id: 'Gone' }), null);
});

test('a customized connector type shows its own class', async () => {
  const { codeFocus } = await codeModel;
  const design = await built(await customizedNotifications());
  const focus = codeFocus(design, { kind: 'connector-type', id: 'NoticeChannel' });
  assert.equal(focus.unit.id, 'connector-type:NoticeChannel');
  assert.deepEqual(focus.members, [focus.unit.id, ...focus.unit.members.map(member => member.id)]);
});

test('a connector element shows its framework class with the design\'s parameter values listed', async () => {
  const { codeFocus } = await codeModel;
  const customized = await built(await customizedNotifications());
  assert.deepEqual(codeFocus(customized, { kind: 'connector-element', id: 'NoticeChannel.receiver' }), {
    unit: customized.units.find(unit => unit.kind === 'connector-class'),
    members: ['connector-element:NoticeChannel.receiver'], context: 'unit',
    framework: [{ concept: 'element:buffer', parameters: { scope: 'receiver', capacity: 4, whenFull: 'block' } }],
  });

  // A catalog type has no class of the design: the element is shown in the framework connector's composition.
  const catalogType = await built(await example('notifications'));
  assert.deepEqual(codeFocus(catalogType, { kind: 'connector-element', id: 'NoticeChannel.transfer' }), {
    unit: null, members: [], context: 'unit',
    framework: [{ concept: 'element:transfer', parameters: { delayMs: 3 } },
      { concept: 'connector:publish-subscribe', focus: ['element:transfer'] }],
  });
  assert.equal(codeFocus(catalogType, { kind: 'connector-element', id: 'NoticeChannel.shared' }), null);
});

test('a role shows the role object of its connector class and the attachments that use it', async () => {
  const { codeFocus } = await codeModel;
  const design = await built(await example('notifications'));
  const focus = codeFocus(design, { kind: 'role', id: 'NoticeChannel.deliver' });
  assert.equal(focus.unit, design.units.find(unit => unit.kind === 'wiring'));
  assert.deepEqual(focus.members, ['attachment:notifications#1', 'attachment:notifications#2', 'attachment:notifications#3']);
  assert.deepEqual(focus.framework, [{ concept: 'connector:publish-subscribe', focus: ['connector-role:subscriber'] }]);
  assert.equal(codeFocus(design, { kind: 'role', id: 'NoticeChannel.nobody' }), null);

  const customized = await built(await customizedNotifications());
  const own = codeFocus(customized, { kind: 'role', id: 'NoticeChannel.publish' });
  assert.equal(own.unit.kind, 'connector-class');
  assert.deepEqual(own.members, ['role:NoticeChannel.publish']);
  // The attachments that use a role of a customized type are shown too, in a further design block.
  assert.deepEqual(own.also, [{ unit: customized.units.find(unit => unit.kind === 'wiring'),
    members: ['attachment:notifications#0'] }]);
});

test('a framework class is a target of its own, shown without design code', async () => {
  const { codeFocus } = await codeModel;
  const { codeTargetLabel } = await import('../../js/architecture-studio/code-targets.mjs');
  const design = await built(await example('notifications'));
  assert.deepEqual(codeFocus(design, { kind: 'concept', id: 'element:distribute' }),
    { unit: null, members: [], context: 'unit', framework: [{ concept: 'element:distribute' }] });
  assert.equal(codeFocus(design, { kind: 'concept', id: 'element:teleport' }), null);
  assert.equal(codeTargetLabel({ kind: 'concept', id: 'element:distribute' }), 'framework class Distribute');
});

// Style roles: a base class exists exactly for each role whose allow-routes rules restrict what it sends over.

test('every framework has a base class for every role that restricts its connectors, and for no other role', async t => {
  const { enforcingRoles } = await codeModel;
  const concepts = new Set(enforcingRoles().map(role => role.concept));
  await inEveryLanguage(t, async language => {
    const regions = await parsed(language);
    for (const role of enforcingRoles()) assert.equal(regions.get(role.concept)?.name, role.className, role.concept);
    assert.deepEqual(new Set([...regions.keys()].filter(concept => concept.startsWith('role:'))), concepts);
  });
});

test('each role class derives directly from SendsOnlyOver and lets outputs bind over exactly its role\'s connectors', async t => {
  const { frameworkClassNames, frameworkConcepts } = await framework;
  const { permittedConcepts, roleClasses } = await import('../../js/architecture-studio/code-style-roles.mjs');
  // The shared base is the only class of the style layer that is not a role class.
  assert.deepEqual(frameworkConcepts().filter(concept => concept === 'restriction' || concept.startsWith('restriction:')), ['restriction']);
  await runningEveryLanguage(t, async runner => {
    const built = await runner.roleClasses(roleClasses().map(role => role.className));
    for (const role of roleClasses()) {
      assert.deepEqual(built[role.className], { over: permittedConcepts(role).map(concept => frameworkClassNames[concept]).sort(),
        waits: role.waits, base: 'SendsOnlyOver' }, role.concept);
    }
  });
});

// The contract suites of the four frameworks (scripts/tests/architecture-studio-code-framework*/) state the same cases,
// named alike; a case one language lacks fails here unless it is listed below with the reason.
const contractSuites = {
  python: { folder: 'architecture-studio-code-framework', files: /\.py$/, cases: /def test_(\w+)/g },
  typescript: { folder: 'architecture-studio-code-framework-typescript', files: /\.test\.mjs$/, cases: /^test\((['"])(.+?)\1/gm },
  java: { folder: 'architecture-studio-code-framework-java', files: /Contract\.java$/, cases: /cases\.put\("([^"]+)"/g },
  // Only the table the C++ program runs, `tests[]`, names its cases.
  cpp: { folder: 'architecture-studio-code-framework-cpp', files: /\.cpp$/, cases: /\{"([^"]+)",/g,
    within: source => source.slice(source.indexOf('const Test tests[] = {'), source.indexOf('int main()')) },
};

/** Cases only some languages state, each with the languages that do and why the others do not. */
const casesOfSomeLanguages = {
  'a line is only one of the three line modes': { in: ['python', 'typescript', 'java'],
    why: 'C++ refuses any other class at compile time (static_assert), checked in architecture-studio-code-cpp.test.js' },
  'an item without a request id is refused at a join': { in: ['python', 'typescript', 'java'],
    why: 'every C++ event has a request id, so no such item exists' },
  'an item displaced while its forwarder looks at it is neither distributed nor released': { in: ['java', 'cpp'],
    why: 'Python and TypeScript run on one event loop: nothing runs between looking at the head and taking it' },
  '20 000 timer ticks keep the framework s threads bounded': { in: ['cpp'], why: 'C++ alone runs a thread per lane' },
  '20 000 dispatched items keep the framework s threads bounded': { in: ['cpp'], why: 'C++ alone runs a thread per lane' },
  'a component its host destroyed leaves no clock action behind': { in: ['cpp'],
    why: 'only C++ frees a component while the platform clock still holds its actions; the others collect garbage' },
  'the overflow setting drop means drop newest and block means block': { in: ['cpp'],
    why: 'the looped settings table above checks it for every language' },
  'a handler that passes its item on sends it with its own event type': { in: ['cpp'],
    why: 'only C++ copies what a handler sends, which would keep only the part of the output\'s type' },
  'alsois gives an event type a further parent that instanceof sees': { in: ['typescript'],
    why: 'only a TypeScript class extends a single class: the other languages declare several parents themselves' },
  ...Object.fromEntries([
    'work advances simulated time', 'work holds the host slot while it waits', 'pick with one weight draws nothing',
    'pick follows weights', 'pick without positive weights raises', 'component takes failure parameters',
    'after runs on the platform clock', 'watchdogs take failure parameters',
    'a timer delivers the item handled as the type of its input',
  ].map(name => [name, { in: ['python'],
    why: 'only Python runs a design, so only its framework has the handler vocabulary and the failure parameters' }])),
};

const caseName = name => name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

function contractCases(language) {
  const { folder, files, cases, within = source => source } = contractSuites[language];
  const sources = fs.readdirSync(path.join(__dirname, folder)).filter(file => files.test(file))
    .map(file => within(fs.readFileSync(path.join(__dirname, folder, file), 'utf8')));
  return new Set(sources.flatMap(source => [...source.matchAll(cases)].map(match => caseName(match.at(-1)))));
}

test('the four contract suites state the same cases, but for those a language cannot or need not state', async () => {
  const { codeLanguages } = await printers;
  const suites = Object.fromEntries(codeLanguages.map(({ id }) => [id, contractCases(id)]));
  const every = new Set(Object.values(suites).flatMap(cases => [...cases]));
  assert.ok(every.size > 40, 'the suites were read');
  for (const name of every) {
    const stating = codeLanguages.map(({ id }) => id).filter(language => suites[language].has(name));
    assert.deepEqual(stating, casesOfSomeLanguages[name]?.in ?? codeLanguages.map(({ id }) => id), name);
  }
  for (const name of Object.keys(casesOfSomeLanguages)) assert.ok(every.has(name), `${name} is listed but no suite states it`);
});
