const assert = require('node:assert/strict');
const test = require('node:test');

const hierarchy = import('../../js/architecture-studio/parts-hierarchy.mjs');

// Fixtures follow the palette shapes diagram-projection.mjs produces, with its real ids and labels.
const moreKinds = 'More component kinds';
const catalog = 'Connector catalog';
const kind = (id, label) => ({ id: `component-kind:${id}`, label, note: `${label} kind.` });
const connectorKind = (id, label, disabled) => ({ id: `connector-kind:${id}`, label, ...(disabled && { disabled }), note: `${label} connector.` });
const workKinds = [kind('sink', 'Sink'), kind('splitter', 'Splitter'), kind('router', 'Router'),
  kind('service', 'Request–reply service'), kind('balancer', 'Load balancer')];
const watchdogKinds = [kind('ping-echo-watchdog', 'Ping/echo watchdog'), kind('heartbeat-watchdog', 'Heartbeat watchdog')];
const catalogKinds = [connectorKind('pipe', 'Pipe'), connectorKind('message-queue', 'Message queue'),
  connectorKind('competing-queue', 'Competing consumers'), connectorKind('publish-subscribe', 'Publish–subscribe'),
  connectorKind('broadcast', 'Broadcast'), connectorKind('call-return', 'Synchronous call–return'),
  connectorKind('call-return-async', 'Asynchronous call–return'), connectorKind('correlated-join', 'Join'),
  connectorKind('ping-echo', 'Ping/echo', true), connectorKind('heartbeat', 'Heartbeat', true)];
const inGroup = (group, items) => items.map(item => ({ ...item, group }));
const withMenu = (menu, items) => items.map(item => ({ ...item, menu }));

const newType = 'New component type';
const newComponent = { id: 'component', label: 'New component', group: 'Components', menu: newType };
const kindTools = inGroup('Components', withMenu(newType, workKinds));
const decoder = { id: 'type:Decoder', label: 'Decoder', group: 'Components' };
const reuseTools = [decoder, ...inGroup('Components', [{ id: 'type:Encoder', label: 'Encoder' }, { id: 'assembly:Codec', label: 'Codec' }])];
// New connectors is the drag's choice, not a tool: the projection gives it both choices and the catalog's menu.
const newConnectors = { id: 'new-connectors', label: 'New connectors', group: 'Connectors', menu: catalog,
  choices: [{ value: 'direct:queue', label: 'Queued', group: 'Lines' }, { value: 'kind:pipe', label: 'Pipe', group: 'Catalog connectors' }] };
const catalogTools = inGroup('Connectors', withMenu(catalog, catalogKinds));
const architecturePalette = [...reuseTools, newComponent, ...kindTools, newConnectors, ...catalogTools];

const category = (result, id) => result.categories.find(item => item.id === id);

test('the Architecture palette gives Components and Connectors: the design\'s types first, then New component type', async () => {
  const { partsHierarchy } = await hierarchy;
  const result = partsHierarchy(architecturePalette);
  assert.deepEqual(result.categories.map(item => [item.id, item.label, item.heading, item.direct]), [
    ['components', 'Components', 'Components', false], ['connectors', 'Connectors', 'Connectors', false]]);
  assert.deepEqual(category(result, 'components').entries, [
    ...reuseTools.map(tool => ({ kind: 'tool', tool })), { kind: 'nested', label: newType, tools: [newComponent, ...kindTools] }]);
  assert.deepEqual(category(result, 'components').choices, []);
  assert.equal(category(result, 'components').note, undefined, 'a design with types needs no note');
  const connectors = category(result, 'connectors');
  assert.deepEqual(connectors.choices, [newConnectors]);
  assert.deepEqual(connectors.entries, [{ kind: 'nested', label: catalog, tools: catalogTools }]);
});

test('without a type to place, the Components box holds only New component type and says there are no types yet', async () => {
  const { partsHierarchy } = await hierarchy;
  const [components] = partsHierarchy([newComponent, ...kindTools]).categories;
  assert.deepEqual([components.id, components.label, components.direct], ['components', 'Components', false]);
  assert.deepEqual(components.entries, [{ kind: 'nested', label: newType, tools: [newComponent, ...kindTools] }]);
  assert.equal(components.note, 'No component types yet.');
});

test('a group with one or two tools and no menu sits on the bar, with its label as the box heading', async () => {
  const { partsHierarchy } = await hierarchy;
  const ports = inGroup('Public ports', [{ id: 'input', label: 'Public input' }, { id: 'output', label: 'Public output' }]);
  const [category] = partsHierarchy(ports).categories;
  assert.deepEqual([category.id, category.label, category.heading, category.direct], ['public-ports', 'Ports', 'Public ports', true]);
  assert.deepEqual(category.entries, ports.map(tool => ({ kind: 'tool', tool })));
});

test('a group of two tools sits on the bar and a group of three gets a box', async () => {
  const { partsHierarchy } = await hierarchy;
  assert.equal(partsHierarchy(reuseTools.slice(0, 2)).categories[0].direct, true);
  assert.equal(partsHierarchy(reuseTools).categories[0].direct, false);
});

test('a single plain tool sits on the bar', async () => {
  const { partsHierarchy } = await hierarchy;
  const [types] = partsHierarchy([decoder]).categories;
  assert.deepEqual([types.id, types.label, types.direct], ['components', 'Components', true]);
});

test('Deployment, Workloads and Availability put their one or two tools on the bar', async () => {
  const { partsHierarchy } = await hierarchy;
  const deployment = partsHierarchy([{ id: 'host', label: 'Host' }, { id: 'site', label: 'Site' }]);
  assert.deepEqual(deployment.categories.map(item => [item.id, item.label, item.heading, item.direct]),
    [['elements', 'Elements', 'Elements', true]]);
  assert.deepEqual(deployment.categories[0].entries.map(entry => entry.tool.id), ['host', 'site']);

  const workload = { id: 'workload', label: 'Workload', disabled: 'Add an input port first.' };
  const [workloads] = partsHierarchy([workload]).categories;
  assert.equal(workloads.direct, true);
  assert.deepEqual(workloads.entries, [{ kind: 'tool', tool: workload }]);

  const availability = partsHierarchy(inGroup('Watchdogs', watchdogKinds));
  assert.deepEqual(availability.categories.map(item => [item.id, item.label, item.direct]), [['watchdogs', 'Watchdogs', true]]);
});

test('the Library palette, ungrouped and with a menu, gets an Elements box', async () => {
  const { partsHierarchy } = await hierarchy;
  const libraryKinds = withMenu(moreKinds, [...workKinds, ...watchdogKinds]);
  const component = { id: 'component', label: 'Component type' };
  const assembly = { id: 'assembly', label: 'Assembly' };
  const connectorType = { id: 'connector-type', label: 'Connector type' };
  const connector = { id: 'connector', label: 'Connector assembly' };
  const result = partsHierarchy([component, ...libraryKinds, assembly, connectorType, connector]);
  assert.deepEqual(result.categories.map(item => [item.id, item.direct]), [['elements', false]]);
  assert.deepEqual(result.categories[0].entries, [
    { kind: 'tool', tool: component }, { kind: 'nested', label: moreKinds, tools: libraryKinds },
    { kind: 'tool', tool: assembly }, { kind: 'tool', tool: connectorType }, { kind: 'tool', tool: connector }]);
});

test('ungrouped tools keep their place among the groups, by first appearance', async () => {
  const { partsHierarchy } = await hierarchy;
  const result = partsHierarchy([decoder, { id: 'host', label: 'Host' }, newComponent, { id: 'site', label: 'Site' }]);
  assert.deepEqual(category(result, 'components').entries.map(entry => entry.kind), ['tool', 'nested']);
  assert.deepEqual(result.categories.map(item => item.id), ['components', 'elements']);
  assert.deepEqual(category(result, 'elements').entries.map(entry => entry.tool.id), ['host', 'site']);
});

test('an empty palette gives no categories', async () => {
  const { partsHierarchy } = await hierarchy;
  assert.deepEqual(partsHierarchy([]), { categories: [] });
});

test('locatePart finds a nested tool and a top-level tool', async () => {
  const { partsHierarchy, locatePart } = await hierarchy;
  const architecture = partsHierarchy(architecturePalette);
  assert.deepEqual(locatePart(architecture, 'connector-kind:pipe'), { categoryId: 'connectors', nested: catalog });
  assert.deepEqual(locatePart(architecture, 'component-kind:router'), { categoryId: 'components', nested: newType });
  assert.deepEqual(locatePart(architecture, 'component'), { categoryId: 'components', nested: newType });
  assert.deepEqual(locatePart(architecture, 'type:Decoder'), { categoryId: 'components', nested: null });
  assert.deepEqual(locatePart(architecture, 'new-connectors'), { categoryId: 'connectors', nested: null });
  assert.equal(locatePart(architecture, 'component-kind:unknown'), null);
});
