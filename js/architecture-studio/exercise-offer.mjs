/**
 * What the Studio offers in an exercise: the `studio` block of an exercise file. Pure.
 *
 * An exercise narrows the Studio to what its interactions are about. A kind of component or connector, or a tactic,
 * that is off is in no parts box, choice list or menu (`offeredTools`, `offeredChoices`, `offer.tactic`), and a design
 * cannot gain it by another way, such as applied text (`notOffered`). What the given design already contains stays.
 * The ids are the Studio's own: the line modes and catalog ids of connector-catalog.mjs, the kinds of
 * component-kinds.mjs, and the recorded tactics.
 */
import { tacticDefinitions } from './analysis.mjs';
import { componentKinds } from './component-kinds.mjs';
import { catalogEntryOf, lineLabel, lineModes, typedConnectorKinds } from './connector-catalog.mjs';
import { ensure } from './exercise-error.mjs';

const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const keys = ['assistant', 'component_kinds', 'connectors', 'tactics'];
const known = {
  component_kinds: componentKinds.map(kind => kind.id),
  connectors: [...lineModes.map(line => line.mode), ...typedConnectorKinds.map(entry => entry.id)],
  tactics: Object.keys(tacticDefinitions),
};
// The connector a watchdog brings is offered with its watchdog kind.
const monitoringConnector = { 'ping-echo': 'ping-echo-watchdog', heartbeat: 'heartbeat-watchdog' };

/** The ids a key offers: null for all of them, else the set that is listed. */
function listed(raw, key, where) {
  const value = raw[key];
  if (value === undefined || value === 'all') return null;
  if (value === 'none' && key !== 'connectors') return new Set();
  ensure(Array.isArray(value) && value.length > 0, where, key === 'connectors'
    ? 'Write all, or a list of connector types.' : 'Write all, none, or a list.');
  const unknown = value.find(id => !known[key].includes(id));
  ensure(unknown === undefined, where, `Unknown "${unknown}"; use ${known[key].join(', ')}.`);
  return new Set(value);
}

/**
 * The offer an exercise file's `studio` block describes. A key left out offers everything of its kind; the assistant
 * is off unless the block switches it on.
 */
export function studioOffer(raw = {}) {
  ensure(isRecord(raw), 'studio', 'Write studio as a map.');
  const unknown = Object.keys(raw).find(key => !keys.includes(key));
  ensure(unknown === undefined, 'studio', `Unknown key "${unknown}"; use ${keys.join(', ')}.`);
  ensure(raw.assistant === undefined || typeof raw.assistant === 'boolean', 'studio.assistant', 'Write true or false.');
  const [kinds, connectors, tactics] = ['component_kinds', 'connectors', 'tactics']
    .map(key => listed(raw, key, `studio.${key}`));
  const offers = set => id => set === null || set.has(id);
  return Object.freeze({
    assistant: raw.assistant === true,
    componentKind: offers(kinds),
    connector: offers(connectors),
    tactic: offers(tactics),
    /** Whether the exercise leaves component kinds, or connector types, as the Studio has them. */
    everyComponentKind: kinds === null,
    everyConnector: connectors === null,
  });
}

/** The catalog id of a connector of `design`: a line's mode, or the catalog entry of an instance's type. */
export function connectorKindId(design, connector) {
  if (connector.mode !== undefined) return connector.mode;
  const type = connectorTypeNamed(design, connector.type);
  return catalogEntryOf({ kind: type.kind, settings: { ...type.settings, ...connector.settings } })?.id ?? type.kind;
}

const scopes = design => [design, ...(design.assemblyLibrary ?? [])];
const connectorTypeNamed = (design, id) => design.connectorTypes.find(type => type.id === id);
const connectorLabel = kindId => (lineModes.some(line => line.mode === kindId) ? lineLabel(kindId)
  : typedConnectorKinds.find(entry => entry.id === kindId).label);

function offersConnectorKind(offer, kindId) {
  return kindId in monitoringConnector ? offer.componentKind(monitoringConnector[kindId]) : offer.connector(kindId);
}

/** How many connectors of each kind a design has, lines and connector instances, in every scope. */
function connectorCounts(design) {
  const counts = new Map();
  for (const scope of scopes(design)) {
    for (const connector of [...scope.connections ?? [], ...scope.connectorInstances ?? []]) {
      const kindId = connectorKindId(design, connector);
      counts.set(kindId, (counts.get(kindId) ?? 0) + 1);
    }
  }
  return counts;
}

/** How many times the design records each tactic, by the tactic's id. */
function tacticCounts(design) {
  const counts = new Map();
  for (const { request } of design.tacticApplications ?? []) counts.set(request.id, (counts.get(request.id) ?? 0) + 1);
  return counts;
}

/**
 * What `candidate` gained that the exercise does not offer, as `{ name }`, or null: more connectors of a kind that is
 * off than the given design `start` has, or more recorded applications of a tactic that is off. Counting, not the
 * application's own id, decides: an application the given design holds may not be turned into another tactic.
 */
export function notOffered(offer, start, candidate) {
  const given = connectorCounts(start);
  for (const [kindId, count] of connectorCounts(candidate)) {
    if (!offersConnectorKind(offer, kindId) && count > (given.get(kindId) ?? 0)) return { name: connectorLabel(kindId) };
  }
  const givenTactics = tacticCounts(start);
  for (const [tacticId, count] of tacticCounts(candidate)) {
    if (!offer.tactic(tacticId) && count > (givenTactics.get(tacticId) ?? 0)) return { name: tacticDefinitions[tacticId].label };
  }
  return null;
}

/** What a student reads when an edit would bring in something the exercise does not offer. */
export const offerSentence = name => `Not part of this exercise: ${name}.`;

const afterPrefix = (id, prefix) => (id.startsWith(prefix) ? id.slice(prefix.length) : undefined);

/** Whether a Connector type choice is offered: a line mode, a catalog entry, or a Library type of `design`. */
function offersChoice(offer, value, design) {
  const kindId = afterPrefix(value, 'direct:') ?? afterPrefix(value, 'kind:')
    ?? connectorKindId(design, { type: value });
  return offersConnectorKind(offer, kindId);
}

/** The choices of a Connector type field that the exercise offers, and always the one the connector has. */
export function offeredChoices(offer, choices, design) {
  if (offer.everyConnector) return choices;
  return choices.filter(choice => choice.selected || offersChoice(offer, choice.value, design));
}

/** Whether a build bar tool is offered. Tools the offer does not govern (a type to place, a port) always are. */
function offersTool(offer, tool, design) {
  const kind = afterPrefix(tool.id, 'component-kind:');
  if (kind !== undefined) return offer.componentKind(kind);
  // New component creates a processor; Assembly, like a kind, adds a building block the exercise did not give.
  if (tool.id === 'component') return offer.componentKind('processor');
  if (tool.id === 'assembly') return offer.everyComponentKind;
  const catalogId = afterPrefix(tool.id, 'connector-kind:');
  if (catalogId !== undefined) return offersConnectorKind(offer, catalogId);
  const typeId = afterPrefix(tool.id, 'connector-type:');
  if (typeId !== undefined) return offersChoice(offer, typeId, design);
  // Components' own tools for a new connector type or connector assembly belong to an unrestricted catalog.
  if (tool.id === 'connector-type' || tool.id === 'connector') return offer.everyConnector;
  return true;
}

/** The build bar's tools that the exercise offers; *New connectors* keeps only the offered choices. */
export function offeredTools(offer, palette, design) {
  if (offer.everyComponentKind && offer.everyConnector) return palette;
  return palette.filter(tool => offersTool(offer, tool, design)).map(tool => (tool.choices
    ? { ...tool, choices: tool.choices.filter(choice => offersChoice(offer, choice.value, design)) } : tool));
}

/**
 * The choices for a new connected element (the `choices` of `diagramCreationChoices`, each made by the build bar tool
 * `toolId`) that the exercise offers.
 */
export function offeredCreations(offer, choices, design) {
  if (offer.everyComponentKind && offer.everyConnector) return choices;
  return choices.filter(choice => offersTool(offer, { id: choice.toolId }, design));
}
