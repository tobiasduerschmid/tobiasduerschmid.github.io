// The specification of an input port's handlers, in the words a student writes them from: one sentence per handler
// the engine can choose, in the order it tries them, such as
// `In READY with a Priority request: works 820 ms, sends on decoded, moves to BUSY.`, and what happens to an item no
// guard admits. States are named by their constants in the code, ports by their ids in the design. The texts are the
// same whatever prints them: a stub's comment and, later, a check row.
import { emittedPorts } from './code-comments.mjs';
import { sameGuard, tryingOrder } from './code-model.mjs';
import { names } from './code-printers/naming.mjs';

/**
 * @typedef {{ input: string, delayMs: number }} TimerSpec
 * @typedef {{ probability: number, durationMs: number, emit: string[], emitAs?: Record<string, string>, nextState?: string,
 *   timers?: TimerSpec[] }} OutcomeSpec
 * @typedef {{ state?: string, event?: string, requestClass?: string, outcomes: OutcomeSpec[] }} HandlerSpec
 * `event` is the handler's event guard.
 */

const joined = items => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);
/** An outcome's share, such as `70 %`. */
export const sharePhrase = probability => `${Number((probability * 100).toFixed(1))} %`;
const article = word => (/^[aeiou]/i.test(word) ? 'an' : 'a');
const capitalized = text => `${text[0].toUpperCase()}${text.slice(1)}`;

/** A handler member of the code model as its specification reads it: its guards and its outcomes. */
export const handlerSpec = ({ data }) => ({ state: data.state, event: data.is, requestClass: data.requestClass,
  outcomes: data.alternatives });

/** What happens to an item none of an input's guards admits: the engine rejects it. */
export const rejectedSpecification = 'Otherwise: the item is rejected.';

/**
 * The guard of a handler, such as `In READY with a Priority request`, `Only for Failed` or `In READY, only for Failed,
 * with a Priority request`; null for a handler with none.
 */
export function guardPhrase({ state, event, requestClass }, constantOf) {
  const where = state === undefined ? null : `In ${constantOf(state)}`;
  const which = requestClass === undefined ? null : `${article(requestClass)} ${requestClass} request`;
  if (event !== undefined) {
    return capitalized([where, `only for ${event}`, which && `with ${which}`].filter(Boolean).join(', '));
  }
  if (where && which) return `${where} with ${which}`;
  return where ?? (which && `With ${which}`);
}

/** The sends of an outcome, such as `sends on decoded` or `sends reply as TimedOut`. */
function sendsPhrase({ emit, emitAs }) {
  if (!emitAs) return `sends on ${joined(emit)}`;
  return `sends ${joined(emittedPorts({ emit, emitAs }).map((port, index) => (emitAs[emit[index]] ? port : `on ${port}`)))}`;
}

/** What one outcome does after its processing time, such as `sends on retry and starts timer recheck in 500 ms`. */
export function effectsPhrase({ emit, emitAs, nextState, timers = [] }, constantOf) {
  const parts = [...(emit.length ? [sendsPhrase({ emit, emitAs })] : []),
    ...(nextState === undefined ? [] : [`moves to ${constantOf(nextState)}`])].join(', ');
  const started = timers.map(timer => `starts timer ${timer.input} in ${timer.delayMs} ms`);
  return [parts, ...started].filter(Boolean).join(' and ') || 'sends nothing';
}

/**
 * What a handler does, such as `works 820 ms; 70 %: sends on decoded; 30 %: sends on retry`: its processing time
 * (once, when every outcome shares it), then each outcome led by its share when it has several.
 */
export function outcomesPhrase({ outcomes }, constantOf) {
  if (!outcomes.length) return 'has no outcome yet';
  const work = ms => `works ${ms} ms`;
  if (outcomes.length === 1) return `${work(outcomes[0].durationMs)}, ${effectsPhrase(outcomes[0], constantOf)}`;
  const shared = outcomes.every(outcome => outcome.durationMs === outcomes[0].durationMs);
  const each = outcomes.map(outcome => `${sharePhrase(outcome.probability)}: ${shared ? '' : `${work(outcome.durationMs)}, `}`
    + effectsPhrase(outcome, constantOf));
  return [...(shared ? [work(outcomes[0].durationMs)] : []), ...each].join('; ');
}

/**
 * The specification lines of an input's handlers, given in the order the engine tries them and without the handlers
 * it never chooses. A handler without a guard after guarded ones is what happens `Otherwise`; after guarded handlers
 * only, a last line says that an item no guard admits is rejected.
 * @param {HandlerSpec[]} handlers
 * @param {(state: string) => string} constantOf A state's constant in the code, such as `READY`.
 * @returns {string[]}
 */
export function specificationLines(handlers, constantOf) {
  const lines = handlers.map((handler, index) => {
    const guard = guardPhrase(handler, constantOf) ?? (index ? 'Otherwise' : null);
    const phrase = outcomesPhrase(handler, constantOf);
    return guard ? `${guard}: ${phrase}.` : `${capitalized(phrase)}.`;
  });
  const last = handlers.at(-1);
  return last && guardPhrase(last, constantOf) ? [...lines, rejectedSpecification] : lines;
}

/**
 * The specification of the handlers of one input port of a component type, as a stub's comment states it.
 * @param {{ id: string, handlers: HandlerSpec[] & { input: string }[] }} type A component type of the design.
 * @param {string} input The input port's id.
 * @param {{ constantName: (typeId: string, state: string) => string }} [naming] The design's Python naming table,
 *   which names state constants; without it, a state is named by the language's convention alone.
 * @param {object} [eventOrder] The design's event type order, which ranks event guards; without it, the type's own.
 * @returns {string[]}
 */
export function specificationComment(type, input, naming, eventOrder) {
  const constantOf = naming ? state => naming.constantName(type.id, state) : names('python').constantName;
  const order = tryingOrder(type, input, eventOrder);
  const chosen = order.filter((index, position) => !order.slice(0, position)
    .some(earlier => sameGuard(type.handlers[earlier], type.handlers[index])));
  return specificationLines(chosen.map(index => type.handlers[index]), constantOf);
}
