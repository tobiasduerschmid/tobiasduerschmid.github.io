// The tactic part of the architectural code model. The engine replays each recorded tactic application on the
// executable design and records its edits (`inspection.applications[i].edits`) with the source map of the members
// it adds (`inspection.assemblySourceMap`). Here the edits are applied again in authored terms, to the scope their
// target is declared in, so that the code follows the authored structure: a replica is an ordinary creation line
// after the component it copies, behind the framework's Dispatch; a changed queue, mode or delay is the effective
// value on its line; each such line carries the tactic as its origin. A target inside an assembly occurrence leaves
// the assembly's class as authored and marks the occurrence's creation line; the tactic's own view shows the class
// with its changes.
import { codeTargetKey } from './code-targets.mjs';

const list = value => (Array.isArray(value) ? value : []);
const wiringId = codeTargetKey({ kind: 'wiring', id: '' });
const tacticOrigin = (id, change) => ({ kind: 'tactic', id, change });

/** The framework class each recorded tactic uses in the code it changes. */
export const tacticFramework = Object.freeze({
  'replicate-and-distribute': ['line:dispatch'],
  'increase-waiting-capacity': ['component'],
  'decouple-blocking': ['line:queue'],
});

/** The authored records of one scope (the design or an assembly definition) with edits applied to copies. */
function editableScope(record) {
  return { instances: [...list(record.instances)], connections: [...list(record.connections)] };
}

/** Insert `item` after the record `afterId` and after the copies of it inserted before; at the end without one. */
function insertAfter(records, afterId, item, copies) {
  let index = records.findIndex(record => record.id === afterId);
  if (index < 0) {
    records.push(item);
    return;
  }
  while (index + 1 < records.length && copies.get(records[index + 1].id) === afterId) index += 1;
  records.splice(index + 1, 0, item);
  copies.set(item.id, afterId);
}

/**
 * Applies one instance or connection edit to a scope, in its local ids. Returns the key of the member it adds or
 * changes and of the member it starts from, or null when the edit names nothing in the scope.
 */
function applyEdit(scope, edit, origin, sources, copies, hostOf) {
  const collection = edit.collection;
  const kind = collection === 'instances' ? 'instance' : 'connection';
  const localOf = (id, map) => map?.[id]?.localId ?? id;
  const sourceId = edit.copiedFrom && localOf(edit.copiedFrom.sourceId, sources?.[collection]);
  if (edit.kind === 'add') {
    const after = edit.after;
    const id = collection === 'instances' ? origin?.localId ?? edit.id : edit.id;
    const item = collection === 'instances'
      ? { id, type: after.type, host: hostOf(after, sourceId), queue: after.queue }
      : { id, from: origin?.from ?? after.from, to: origin?.to ?? after.to, mode: after.mode, delayMs: after.delayMs };
    insertAfter(scope[collection], sourceId, item, copies);
    return { member: `${kind}:${id}`, change: 'added', from: sourceId && `${kind}:${sourceId}` };
  }
  const id = origin?.localId ?? edit.id;
  const index = scope[collection].findIndex(record => record.id === id);
  if (index < 0 || !edit.field) return null;
  scope[collection][index] = { ...scope[collection][index], [edit.field]: edit.after };
  return { member: `${kind}:${id}`, change: 'changed', from: `${kind}:${id}` };
}

/** Applies a `routing weights` edit to the route whose weights it replaces; any other type edit changes nothing. */
function applyTypeEdit(types, edit) {
  const index = types.findIndex(type => type.id === edit.id);
  const type = types[index];
  if (!type || edit.field !== 'routing weights') return;
  const same = route => JSON.stringify(route.weights) === JSON.stringify(edit.before);
  const route = list(type.routes).find(same);
  if (route) types[index] = { ...type, routes: type.routes.map(item => (item === route ? { ...item, weights: edit.after } : item)) };
}

/**
 * Records an origin of a member of a unit (unit id to member id to origins, in the order they were given). The same
 * origin twice, as when one tactic changes two fields of one line, is kept once.
 */
function markOrigin(origins, unitId, memberId, origin) {
  const members = origins.get(unitId) ?? origins.set(unitId, new Map()).get(unitId);
  const given = members.get(memberId) ?? [];
  if (!given.some(each => JSON.stringify(each) === JSON.stringify(origin))) members.set(memberId, [...given, origin]);
}

/** The assembly definition an occurrence path leads to, from the authored design, or undefined. */
function definitionAt(model, path) {
  let scope = model;
  for (const name of path) {
    const occurrence = list(scope?.assemblies).find(item => item.id === name);
    scope = occurrence && list(model.assemblyLibrary).find(item => item.id === occurrence.definition);
  }
  return scope === model ? undefined : scope;
}

/**
 * The design as the given applications leave it, in authored terms, and what each application touched.
 * @param {object} model The authored design.
 * @param {{ id: string, request: { id: string }, edits: object[] }[]} applications In their saved order.
 * @param {object|undefined} sources `inspection.assemblySourceMap`.
 * @returns {{ model: object, origins: Map<string, Map<string, object[]>>, replicaOf: Map<string, string>,
 *   touched: { id: string, tactic: string,
 *   before: Set<string>, classes: Set<string>, variants: { definition: object, origins: Map<string, object> }[] }[] }}
 *   `origins` maps a unit id to its members' tactic origins; `replicaOf` maps a replica the tactics add at the top
 *   level to the component it copies; `touched` holds per application the members it starts
 *   from (`before`), the component types whose class it changes, and the assembly classes it changes inside.
 */
export function applyTactics(model, applications, sources) {
  const top = editableScope(model);
  const types = [...list(model.types)];
  const origins = new Map();
  const mark = (unitId, memberId, origin) => markOrigin(origins, unitId, memberId, origin);
  const copies = new Map();
  const touched = applications.map(application => {
    const record = { id: application.id, tactic: application.request?.id, before: new Set(), classes: new Set(), variants: [] };
    const inside = new Map();
    for (const edit of list(application.edits)) {
      if (edit.collection === 'types') {
        // Routing weights belong to the bindings they weigh, which carry the tactic's mark; the output is unchanged.
        applyTypeEdit(types, edit);
        continue;
      }
      // A replica of a watched component also gets the watchdog's attachments, an edit of a named connector. The code
      // of a tactic shows components and connections only, so that edit is left out of it.
      if (edit.collection !== 'instances' && edit.collection !== 'connections') continue;
      const origin = sources?.[edit.collection]?.[edit.id];
      const path = list(origin?.scope);
      if (path.length) {
        const occurrence = codeTargetKey({ kind: 'assembly', id: path[0] });
        mark(wiringId, occurrence, tacticOrigin(application.id, 'inside'));
        record.before.add(occurrence);
        const key = path.join('/');
        inside.set(key, [...(inside.get(key) ?? []), { edit, origin, path }]);
        continue;
      }
      const applied = applyEdit(top, edit, origin, sources, copies, after => after.host);
      if (!applied) continue;
      mark(wiringId, applied.member, tacticOrigin(application.id, applied.change));
      if (applied.from) record.before.add(applied.from);
    }
    for (const edits of inside.values()) {
      const definition = definitionAt(model, edits[0].path);
      if (!definition) continue;
      const scope = editableScope(definition);
      const variantOrigins = new Map();
      const hostOf = (after, sourceId) => definition.instances?.find(item => item.id === sourceId)?.host ?? after.host;
      for (const { edit, origin } of edits) {
        const applied = applyEdit(scope, edit, origin, sources, new Map(), hostOf);
        if (!applied) continue;
        const scoped = applied.member.replace(/^([^:]+):(.*)$/, (whole, kind, id) => codeTargetKey({ kind, id, scope: definition.id }));
        variantOrigins.set(scoped, [tacticOrigin(application.id, applied.change)]);
      }
      record.variants.push({ definition: { ...definition, ...scope }, origins: variantOrigins });
    }
    return record;
  });
  const replicaOf = new Map([...copies].filter(([id]) => top.instances.some(item => item.id === id)));
  return { model: { ...model, ...top, types }, origins, replicaOf, touched };
}
