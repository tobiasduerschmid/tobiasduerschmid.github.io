import type { ArchitectureModel } from './contracts.ts';
import { monitoringEvents } from './model.mjs';

/** The monitoring event types. They take no part in the hierarchy: their ports connect by exact name. */
export const monitoringEventTypes: ReadonlySet<string> = new Set(Object.values(monitoringEvents));

type Row = Record<string, unknown>;
const row = (value: unknown): value is Row => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const list = (value: unknown): unknown[] => Array.isArray(value) ? value : [];
const text = (value: unknown): value is string => typeof value === 'string' && value !== '';

/**
 * Every event type the design names other than as a parent: declarations, the ports of component types and assembly
 * boundaries, connector type roles, and payload size keys. Read defensively, since validation reads it too.
 */
export function namedEventTypes(model: Partial<ArchitectureModel>): Set<string> {
  const names = new Set<string>();
  const add = (value: unknown) => { if (text(value)) names.add(value); };
  for (const declaration of list(model.eventTypes)) if (row(declaration)) add(declaration.id);
  for (const template of [...list(model.types), ...list(model.assemblyLibrary)]) {
    if (!row(template)) continue;
    for (const port of [...list(template.inputs), ...list(template.outputs)]) if (row(port)) add(port.event);
  }
  for (const type of list(model.connectorTypes)) {
    if (row(type)) for (const role of list(type.roles)) if (row(role)) add(role.event);
  }
  if (row(model.eventSizes)) Object.keys(model.eventSizes).forEach(add);
  return names;
}

/**
 * The generalization order of event types: `t ≤ u` ("t is a u") when t = u or a parent of t is a u. Several parents are
 * allowed. Without declarations every type is a root and the order is equality. A cyclic declaration, which validation
 * refuses, cannot make a query loop.
 */
export class EventTypeOrder {
  /** True when the design declares at least one event type. */
  readonly declared: boolean;
  /** Known types: declarations first, in declaration order, then the other names the design uses. */
  readonly types: readonly string[];
  readonly #known: ReadonlySet<string>;
  readonly #parents = new Map<string, readonly string[]>();
  readonly #ancestors = new Map<string, ReadonlySet<string>>();

  static of(model: Partial<ArchitectureModel>): EventTypeOrder {
    return new EventTypeOrder(model);
  }

  private constructor(model: Partial<ArchitectureModel>) {
    const declarations = list(model.eventTypes).filter(row);
    this.declared = declarations.length > 0;
    for (const { id, parents } of declarations) {
      if (text(id) && !this.#parents.has(id)) this.#parents.set(id, [...new Set(list(parents).filter(text))]);
    }
    const types = new Set(namedEventTypes(model));
    for (const parents of this.#parents.values()) parents.forEach(parent => types.add(parent));
    this.types = [...types];
    this.#known = types;
  }

  has(type: string): boolean {
    return this.#known.has(type);
  }

  /** Direct generalizations, in declared order. */
  parents(type: string): string[] {
    return [...this.#parents.get(type) ?? []];
  }

  /** Reflexive and transitive. */
  isA(type: string, general: string): boolean {
    return this.#ancestorsOf(type).has(general);
  }

  /** The type every compatibility test reads: a message of `from` may travel where `to` is expected. */
  conforms(from: string, to: string): boolean {
    return this.isA(from, to);
  }

  /** Some known type is both an `a` and a `b`. */
  canOccurTogether(a: string, b: string): boolean {
    return a === b || this.types.some(type => this.isA(type, a) && this.isA(type, b));
  }

  /** The unique minimal common ancestor of the types, or null when there is none or more than one. */
  join(types: Iterable<string>): string | null {
    let common: Set<string> | undefined;
    for (const type of types) {
      const ancestors = this.#ancestorsOf(type);
      common = common ? new Set([...common].filter(candidate => ancestors.has(candidate))) : new Set(ancestors);
    }
    const minimal = [...common ?? []].filter(candidate =>
      ![...common!].some(other => other !== candidate && this.isA(other, candidate)));
    return minimal.length === 1 ? minimal[0] : null;
  }

  /** Proper descendants, in declaration order. */
  subtypes(type: string): string[] {
    return this.types.filter(candidate => candidate !== type && this.isA(candidate, type));
  }

  #ancestorsOf(type: string): ReadonlySet<string> {
    let ancestors = this.#ancestors.get(type);
    if (!ancestors) {
      const found = new Set<string>();
      const pending = [type];
      while (pending.length) {
        const next = pending.pop()!;
        if (found.has(next)) continue;
        found.add(next);
        pending.push(...this.#parents.get(next) ?? []);
      }
      ancestors = found;
      this.#ancestors.set(type, ancestors);
    }
    return ancestors;
  }
}

/**
 * How a message gets its type where it is not simply passed on. The simulator applies these rules to every message, and
 * the reachable-types analysis (event-flow.ts) applies them to every type that can be handled, so the two agree.
 */

/** A message of type `event` taken where a port of type `expected` needs one: itself when it is one, else the port's type. */
export function carriedEventType(order: EventTypeOrder, event: string, expected: string): string {
  return order.conforms(event, expected) ? event : expected;
}

/** What an emission on an output of type `outputEvent` sends while handling `handled`: the stated type, else `handled` as carried. */
export function sentEventType(order: EventTypeOrder, handled: string, outputEvent: string, sentAs?: string): string {
  return sentAs ?? carriedEventType(order, handled, outputEvent);
}

/** A join's continuation: the unique join of its branches' types, else the type of the role that delivers it. */
export function joinedEventType(order: EventTypeOrder, branches: Iterable<string>, roleEvent: string): string {
  return order.join(branches) ?? roleEvent;
}

export interface EventSizeConflict {
  type: string;
  /** Each parent that resolves to a size, in parent order. */
  inherited: { from: string; bytes: number }[];
}

/**
 * Payload sizes by event type: a type's own size, otherwise the one size its parents resolve to, otherwise absent (the
 * network default). A parent that resolves to no size has no opinion. Parents with different sizes are a conflict, and
 * the type then has no resolved size.
 */
export function resolvedEventSizes(model: Partial<ArchitectureModel>, order: EventTypeOrder):
  { sizes: Record<string, number>; conflicts: EventSizeConflict[] } {
  const own = row(model.eventSizes) ? model.eventSizes as Record<string, number> : {};
  const resolved = new Map<string, number | undefined>();
  const conflicts: EventSizeConflict[] = [];
  const visiting = new Set<string>();
  const resolve = (type: string): number | undefined => {
    if (Object.hasOwn(own, type)) return own[type];
    if (resolved.has(type)) return resolved.get(type);
    if (visiting.has(type)) return undefined;
    visiting.add(type);
    const inherited = order.parents(type).flatMap(from => {
      const bytes = resolve(from);
      return bytes === undefined ? [] : [{ from, bytes }];
    });
    visiting.delete(type);
    const distinct = new Set(inherited.map(entry => entry.bytes));
    if (distinct.size > 1) conflicts.push({ type, inherited });
    const bytes = distinct.size === 1 ? inherited[0].bytes : undefined;
    resolved.set(type, bytes);
    return bytes;
  };
  const sizes: Record<string, number> = { ...own };
  for (const type of order.types) {
    const bytes = resolve(type);
    if (bytes !== undefined) sizes[type] = bytes;
  }
  return { sizes, conflicts };
}
