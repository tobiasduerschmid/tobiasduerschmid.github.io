// The exact checks of a design's handlers: one per alternative of every handler the engine can choose, and one for what
// happens to an item no guard admits. Each check is a row with its description, in the specification's words, such
// as `on_decode in READY with a Priority request: works 820 ms, sends on decoded, moves to BUSY`, and a Python command
// that runs the handler alone through the read-only harness `studio_checks.py` and raises `AssertionError` naming
// each difference from the specification. A handler no state and request class can reach gets no check; neither does
// an alternative of probability 0, which the engine never draws.
import { effectsPhrase, guardPhrase, handlerSpec, rejectedSpecification, sharePhrase } from './code-specification.mjs';
import { eventsModule, programModules } from './code-printers/python-program.mjs';
import { placeholderEvent } from './code-printers/naming.mjs';
import { membersOfKind } from './code-printers/printer-parts.mjs';
import { pythonLiteral } from './code-printers/python.mjs';

/** Where the tutorial keeps the program's files; a check imports from there. */
const folder = '/tutorial';

/**
 * Whether a handler's guard admits the item a check delivers: in a state (none: the type has no states), of a request
 * class, and of an event type, which the handler's event guard admits when it is that type or a subtype of it.
 */
const admits = (handler, { state, requestClass, event }, order) => (handler.state === undefined || handler.state === state)
  && (handler.event === undefined || order.isA(event, handler.event))
  && (handler.requestClass === undefined || handler.requestClass === requestClass);

/**
 * A state and request class under which `handler` takes an item of type `event` and none tried before it does; null
 * when there is none, so that the engine never chooses it. `handler` null: under which no handler takes the item.
 */
function situation(handler, earlier, states, event, order) {
  const requestClass = handler?.requestClass ?? null;
  const candidates = handler?.state !== undefined ? [handler.state] : states.length ? states : [undefined];
  for (const state of candidates) {
    const guard = { state, requestClass, event };
    if ((!handler || admits(handler, guard, order)) && !earlier.some(other => admits(other, guard, order))) return guard;
  }
  return null;
}

/**
 * `[attribute, port, event class]` of each send of an outcome, as the specification orders them, for an item of type
 * `delivered`: the item passes on as itself, or a new event is of the type the send states (code-model.mjs, `sendOf`).
 */
const sendsOf = (outcome, scope, delivered) => outcome.emit.map(port => {
  const { as, how } = outcome.sent[port];
  const passes = how === 'item' || how === 'cast';
  return [scope.naming.outputName(scope.typeId, port), port, scope.naming.eventName((passes ? delivered : as) ?? scope.event)];
});

/** `[method, port, ms]` of each timer an outcome starts on an input that has a handler. */
const timersOf = (outcome, { naming, typeId }) => outcome.timers
  .filter(timer => naming.handlerFor(typeId, timer.input))
  .map(timer => [naming.handlerFor(typeId, timer.input), timer.input, timer.delayMs]);

/** A Python literal of a list of tuples of literals. */
const tuples = rows => `[${rows.map(row => `(${row.map(pythonLiteral).join(', ')})`).join(', ')}]`;

/** The check's command: self-contained Python that imports the current code and calls `check_handler`. */
function command(scope, method, guard, alternative, expected) {
  const { module, className, enumName, constantOf, naming } = scope;
  // The item is of the type the check delivers: the handler's guard type, or else the input's.
  const eventClass = naming.eventName(guard.event ?? placeholderEvent);
  const state = guard.state === undefined ? 'None' : `${enumName}.${constantOf(guard.state)}`;
  const imports = [`${module}.${className}`, ...(enumName ? [`${module}.${enumName}`] : []), `${eventsModule}.${eventClass}`];
  const names = [className, ...(enumName ? [enumName] : []), eventClass];
  const entries = [
    `"works_ms": ${pythonLiteral(expected.worksMs)}`,
    `"draws": ${expected.draws ? `[${expected.draws.map(pythonLiteral).join(', ')}]` : 'None'}`,
    `"sends": ${tuples(expected.sends)}`,
    ...(enumName ? [`"moves_to": ${enumName}.${constantOf(expected.movesTo ?? guard.state)}`] : []),
    `"timers": ${tuples(expected.timers)}`,
    `"ports": {${scope.ports.map(([name, port]) => `${pythonLiteral(name)}: ${pythonLiteral(port)}`).join(', ')}}`,
  ];
  return `import sys
if ${pythonLiteral(folder)} not in sys.path:
    sys.path.insert(0, ${pythonLiteral(folder)})
from studio_checks import check_handler, fresh
${names.join(', ')}, = fresh(${imports.map(pythonLiteral).join(', ')})
check_handler(${className}, ${pythonLiteral(method)}, state=${state}, request_class=${pythonLiteral(guard.requestClass)},
              alternative=${alternative}, event=${eventClass}, expected={
    ${entries.join(',\n    ')},
})
`;
}

/** The check rows of one handler: one per alternative the engine can draw. */
function handlerRows(scope, method, handler, guard, position) {
  const { constantOf } = scope;
  const { outcomes } = handler;
  const guardText = guardPhrase(handler, constantOf);
  const lead = guardText ? ` ${guardText[0].toLowerCase()}${guardText.slice(1)}` : position ? ' otherwise' : '';
  const draws = outcomes.length > 1 ? outcomes.map(outcome => outcome.probability) : null;
  return outcomes.flatMap((outcome, alternative) => {
    if (draws && !(outcome.probability > 0)) return [];
    const share = draws ? ` (${sharePhrase(outcome.probability)})` : '';
    const expected = { worksMs: outcome.durationMs, draws, sends: sendsOf(outcome, scope, guard.event), movesTo: outcome.nextState,
      timers: timersOf(outcome, scope) };
    return [{ description: `${method}${lead}${share}: works ${outcome.durationMs} ms, ${effectsPhrase(outcome, constantOf)}`,
      command: command(scope, method, guard, alternative, expected) }];
  });
}

/** The check of what happens to an item no guard admits: the handler does nothing with it. */
function rejectionRow(scope, method, guard) {
  const expected = { worksMs: 0, draws: null, sends: [], timers: [] };
  const sentence = rejectedSpecification.replace(/^Otherwise: /, '').replace(/\.$/, '');
  return { description: `${method} otherwise: ${sentence}`, command: command(scope, method, guard, 0, expected) };
}

/**
 * The checks of every handler of the design's component types.
 * @param {import('./code-model.mjs').CodeModel} codeModel
 * @param {ReturnType<import('./code-printers/index.mjs').codeNames>} naming The design's Python naming table.
 * @returns {{ typeId: string, description: string, command: string }[]}
 */
export function handlerChecks(codeModel, naming) {
  const modules = programModules(codeModel, naming);
  const order = codeModel.eventOrder;
  const rows = [];
  for (const unit of codeModel.units.filter(item => item.kind === 'component-class')) {
    const typeId = unit.target.id;
    const states = membersOfKind(unit, 'state');
    const outputs = membersOfKind(unit, 'output');
    const inputs = membersOfKind(unit, 'input');
    const handlerById = new Map(membersOfKind(unit, 'handler').map(member => [member.id, member]));
    const initial = states.find(member => member.data.initial)?.data.state;
    const stateIds = [...(initial === undefined ? [] : [initial]),
      ...states.map(member => member.data.state).filter(state => state !== initial)];
    const ports = [...outputs.map(member => [naming.outputName(typeId, member.data.port), member.data.port]),
      ...inputs.map(member => [naming.handlerFor(typeId, member.data.input), member.data.input])];
    for (const input of inputs) {
      const method = naming.handlerFor(typeId, input.data.input);
      const scope = {
        naming, typeId, module: modules.get(unit), className: naming.typeName(typeId),
        enumName: states.length ? naming.stateEnumName(typeId) : null,
        constantOf: state => naming.constantName(typeId, state),
        event: input.data.event, ports,
      };
      const chosen = input.data.handlers.map(id => handlerById.get(id)).filter(member => !member.data.shadowedBy)
        .map(handlerSpec);
      const delivered = handler => handler?.event ?? input.data.event;
      const situationOf = (handler, earlier) => situation(handler, earlier, stateIds, delivered(handler), order);
      chosen.forEach((handler, position) => {
        const guard = situationOf(handler, chosen.slice(0, position));
        if (guard) rows.push(...handlerRows(scope, method, handler, guard, position).map(row => ({ typeId, ...row })));
      });
      const last = chosen.at(-1);
      const unadmitted = last && guardPhrase(last, scope.constantOf) ? situationOf(null, chosen) : null;
      if (unadmitted) rows.push({ typeId, ...rejectionRow(scope, method, unadmitted) });
    }
  }
  return rows;
}
