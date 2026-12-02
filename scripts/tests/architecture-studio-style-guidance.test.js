// A declared style on the canvas: the requirements its profile states, the qualities the course source gives it,
// roles suggested from the topology, the role stereotypes on cards, the toolbar status, and the connector choices
// the style allows listed first.
const assert = require('node:assert/strict');
const test = require('node:test');

const guidance = import('../../js/architecture-studio/style-guidance.mjs');
const engine = import('../../js/architecture-studio/analysis.mjs');
const diagram = import('../../js/architecture-studio/diagram-model.mjs');
const catalog = import('../../js/architecture-studio/connector-catalog.mjs');
const examples = import('../../js/architecture-studio/examples.mjs');

const topology = { kind: 'topology' };

async function example(id) {
  const { studioExamples } = await examples;
  return structuredClone(studioExamples.find(entry => entry.id === id).model);
}

/** The model with one top-level claim of `profile` whose roles are the suggestion for it. */
async function declared(model, profile) {
  const { suggestStyleRoles } = await guidance;
  return { ...model, styleClaims: [{ id: 'style-1', profile, roles: suggestStyleRoles(model, profile) }] };
}

test('the pipes-and-filters requirements are its roles, its allowed connectors and its acyclic rule', async () => {
  const { styleRequirements } = await guidance;
  const { styleProfiles } = await engine;
  assert.deepEqual(styleRequirements(styleProfiles['pipes-and-filters']), [
    'Roles: source (any number), filter (at least 1), sink (any number).',
    'Allowed connectors: source to filter by Queued or Pipe; filter to filter by Queued or Pipe; filter to sink by Queued or Pipe.',
    'No cycles: events never flow back to an earlier stage.',
  ]);
});

test('every rule kind of every profile has its sentence', async () => {
  const { styleRequirements } = await guidance;
  const { styleProfiles } = await engine;
  for (const [id, profile] of Object.entries(styleProfiles)) {
    const sentences = styleRequirements(profile);
    assert.equal(sentences.length, profile.rules.length + 1, `${id}: a roles sentence and one sentence per rule`);
    for (const sentence of sentences) assert.match(sentence, /^[A-Z][^]*\.$/u, `${id}: "${sentence}"`);
    for (const sentence of sentences) assert.doesNotMatch(sentence, /undefined|\[object/u, `${id}: "${sentence}"`);
  }
});

test('binding, path, placement and type rules read as the plan words them', async () => {
  const { styleRequirements } = await guidance;
  const { styleProfiles } = await engine;
  assert.ok(styleRequirements(styleProfiles['publish-subscribe'])
    .includes('Every publisher needs a connector from publisher to channel.'));
  assert.ok(styleRequirements(styleProfiles['publish-subscribe'])
    .includes('Every channel needs a connector from publisher to channel.'), 'the destination owns this binding');
  assert.ok(styleRequirements(styleProfiles.workflow).includes('A path must lead from source to step.'));
  assert.ok(styleRequirements(styleProfiles['physical-tiers'])
    .includes('Presentation, application and data run on separate hosts.'));
  assert.ok(styleRequirements(styleProfiles['shared-variables']).includes('Writer, reader and store run on the same host.'));
  assert.ok(styleRequirements(styleProfiles.microservice).includes('At least 2 different component types play service.'));
  const memory = styleProfiles.repository.rules.find(rule => rule.kind === 'handler-pair');
  assert.ok(styleRequirements(styleProfiles.repository).includes(memory.explanation));
});

test('a waiting caller is part of the allowed connectors of a blocking route', async () => {
  const { styleRequirements } = await guidance;
  const { styleProfiles } = await engine;
  assert.equal(styleRequirements(styleProfiles['main-subroutine'])[1],
    'Allowed connectors: main to subroutine by Blocking call or Call–return, the caller waiting; '
    + 'subroutine to subroutine by Blocking call or Call–return, the caller waiting.');
});

test('qualities come from the course source, with a promotes sentence, a costs sentence and the source', async () => {
  const { styleQualities } = await guidance;
  const { styleProfiles } = await engine;
  assert.ok(Object.keys(styleQualities).length > 0);
  for (const [id, quality] of Object.entries(styleQualities)) {
    assert.ok(Object.hasOwn(styleProfiles, id), `${id} is a profile`);
    assert.match(quality.promotes, /^[A-Z][^]*\.$/u, id);
    assert.match(quality.costs, /^[A-Z][^]*\.$/u, id);
    assert.match(quality.source, /Documenting Software Architectures, 2nd ed\./u, id);
  }
  assert.ok(styleQualities['pipes-and-filters'] && styleQualities['publish-subscribe']);
});

test('the suggestion for the inspection pipeline makes both stages filters, and the design conforms', async () => {
  const { suggestStyleRoles } = await guidance;
  const { evaluateStyleClaim } = await engine;
  const model = await example('pipeline');
  const roles = suggestStyleRoles(model, 'pipes-and-filters');
  assert.deepEqual(roles, { source: [], filter: ['inspect', 'pack'], sink: [] });
  assert.deepEqual(evaluateStyleClaim(model, { id: 'style-1', profile: 'pipes-and-filters', roles }), []);
});

test('the suggestion for the notification channel binds the channel, one publisher and three subscribers', async () => {
  const { suggestStyleRoles } = await guidance;
  const { evaluateStyleClaim } = await engine;
  const model = await example('notifications');
  const roles = suggestStyleRoles(model, 'publish-subscribe');
  assert.deepEqual(roles, { publisher: ['publisher'], channel: ['notifications'], subscriber: ['console', 'alerts', 'digest'] });
  assert.deepEqual(evaluateStyleClaim(model, { id: 'style-1', profile: 'publish-subscribe', roles }), []);
});

test('a blocking call between two components suggests a client and a server that conform', async () => {
  const { suggestStyleRoles } = await guidance;
  const { evaluateStyleClaim } = await engine;
  const model = await example('network');
  model.connections[0].mode = 'call';
  for (const [profile, caller, callee] of [['client-server', 'client', 'server'], ['call-return', 'caller', 'callee']]) {
    const roles = suggestStyleRoles(model, profile);
    assert.deepEqual(roles, { [caller]: ['sender'], [callee]: ['receiver'] }, profile);
    assert.deepEqual(evaluateStyleClaim(model, { id: 'style-1', profile, roles }), [], profile);
  }
});

test('a member that both calls and is called gets no client-server role, since one role cannot be read off', async () => {
  const { suggestStyleRoles } = await guidance;
  const model = await example('checkout');
  assert.deepEqual(suggestStyleRoles(model, 'client-server'), { client: ['checkout'], server: ['database'] });
});

test('a profile whose roles the topology does not determine has no suggestion', async () => {
  const { suggestStyleRoles } = await guidance;
  const model = await example('pipeline');
  for (const profile of ['blackboard', 'layered', 'microservice', 'repository']) {
    assert.equal(suggestStyleRoles(model, profile), null, profile);
  }
});

test('saved top-level roles become stereotypes; a claim inside an assembly adds none', async () => {
  const { styleRoleLabels } = await guidance;
  const model = await declared(await example('notifications'), 'publish-subscribe');
  assert.deepEqual(Object.fromEntries(styleRoleLabels(model)), {
    publisher: ['publisher'], notifications: ['channel'], console: ['subscriber'], alerts: ['subscriber'], digest: ['subscriber'],
  });
  assert.equal(styleRoleLabels(await example('nested')).size, 0);
});

test('the Architecture cards carry the role stereotypes, members and connector instances alike', async () => {
  const { diagramSnapshot } = await diagram;
  const graph = diagramSnapshot(await declared(await example('notifications'), 'publish-subscribe'), topology);
  const stereotypes = id => graph.nodes.find(node => node.id === id).stereotypes;
  assert.deepEqual(stereotypes('instance:console'), ['subscriber']);
  assert.deepEqual(stereotypes('connector-instance:notifications'), ['channel']);
  assert.equal(diagramSnapshot(await example('notifications'), topology).nodes.find(node => node.id === 'instance:console').stereotypes, undefined);
});

test('the style status names the first top-level claim and counts its violations', async () => {
  const { styleStatus } = await guidance;
  assert.equal(styleStatus(await example('pipeline')), null);
  assert.equal(styleStatus(await example('nested')), null, 'claims inside assemblies are not the design\'s style');
  const model = await declared(await example('pipeline'), 'pipes-and-filters');
  assert.deepEqual(styleStatus(model), { label: 'Pipes and filters', violations: 0 });
  const blocking = { ...model, connections: [{ ...model.connections[0], mode: 'call' }] };
  assert.deepEqual(styleStatus(blocking), { label: 'Pipes and filters', violations: 1 });
});

test('the style status reads as the toolbar shows it', async () => {
  const { styleStatusText } = await guidance;
  assert.equal(styleStatusText(null), 'Style: none declared');
  assert.equal(styleStatusText({ label: 'Pipes and filters', violations: 0 }), 'Style: Pipes and filters, conforms');
  assert.equal(styleStatusText({ label: 'Pipes and filters', violations: 1 }), 'Style: Pipes and filters, 1 violation');
  assert.equal(styleStatusText({ label: 'Pipes and filters', violations: 2 }), 'Style: Pipes and filters, 2 violations');
});

test('the connector choices a style allows are the lines, catalog entries and Library types its routes permit', async () => {
  const { styleConnectorChoices } = await guidance;
  assert.deepEqual(styleConnectorChoices(await example('pipeline')), new Set());
  const pipeline = await declared(await example('pipeline'), 'pipes-and-filters');
  assert.deepEqual(styleConnectorChoices(pipeline), new Set(['direct:queue', 'kind:pipe']));
  const channel = await declared(await example('notifications'), 'publish-subscribe');
  assert.deepEqual(styleConnectorChoices(channel), new Set(['direct:queue', 'kind:publish-subscribe', 'NoticeChannel']));
  const network = await example('network');
  network.connections[0].mode = 'call';
  const blocking = await declared(network, 'main-subroutine');
  assert.deepEqual(styleConnectorChoices({ ...blocking, styleClaims: [{ ...blocking.styleClaims[0], roles: { main: ['sender'], subroutine: ['receiver'] } }] }),
    new Set(['direct:call', 'kind:call-return']), 'a blocking route leaves out the caller that continues');
});

test('a declared style lists its choices first, in a group that names the style', async () => {
  const { styleVocabulary } = await guidance;
  const { connectorChoices, drawChoices } = await catalog;
  const model = await declared(await example('pipeline'), 'pipes-and-filters');
  const style = styleVocabulary(model);
  assert.deepEqual(drawChoices(style).slice(0, 2).map(({ value, group }) => [value, group]),
    [['direct:queue', 'Allowed by Pipes and filters'], ['kind:pipe', 'Allowed by Pipes and filters']]);
  assert.deepEqual(drawChoices(style).map(choice => choice.value).sort(), drawChoices().map(choice => choice.value).sort());
  const wire = { kind: 'connection', record: model.connections[0] };
  const field = connectorChoices(model, topology, wire, style);
  assert.deepEqual(field[0], { value: 'direct:queue', label: 'Queued', group: 'Allowed by Pipes and filters', inStyle: true, selected: true });
});

test('the palette puts the connectors a style allows first and marks them', async () => {
  const { diagramSnapshot } = await diagram;
  const graph = diagramSnapshot(await declared(await example('notifications'), 'publish-subscribe'), topology);
  const connectors = graph.palette.filter(tool => tool.group === 'Connectors');
  const catalogTools = connectors.filter(tool => tool.id.startsWith('connector-kind:'));
  assert.equal(catalogTools[0].id, 'connector-kind:publish-subscribe');
  assert.equal(catalogTools[0].inStyle, true);
  assert.match(catalogTools[0].note, /^Allowed by Publish–subscribe\. /u);
  assert.equal(catalogTools.filter(tool => tool.inStyle).length, 1);
  const library = connectors.find(tool => tool.id === 'connector-type:NoticeChannel');
  assert.deepEqual([library.inStyle, library.note], [true, 'Allowed by Publish–subscribe.']);
  assert.equal(connectors.find(tool => tool.id === 'new-connectors').choices[0].group, 'Allowed by Publish–subscribe');
});
