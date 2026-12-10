// What every printer decides alike, whatever the language: how a framework class is named and linked, how an input
// port's one method tries its handlers, and the comment lines of workloads, of a wiring scope's network and of a style
// claim. The printers own the syntax around these; the
// line writer owns each language's comment syntax; the naming table owns every name.
import {
  completesAtPhrase, handlerOrderComment, lifecycleComment, noGuardHoldsComment, noOutcomeComment, shadowedHandlerComment,
} from '../code-comments.mjs';
import { portTarget, stateTarget } from '../code-targets.mjs';
import { conceptLink, elementLink } from './line-writer.mjs';

/**
 * A framework class as pieces of a line: the qualifier the naming table gives it, if any, then its name as a link. The
 * link covers the class name only.
 */
export function frameworkLink(naming, concept) {
  const { qualifier, name } = naming.frameworkClass(concept);
  return [qualifier, conceptLink(name, concept)];
}

/** The life-cycle times of a component's creation, as the note its line ends with; null for any other member. */
export const lifecycleNote = member => (member.kind === 'creation' && member.data.of === 'component' ? lifecycleComment(member.data) : null);

/** The note on the line that holds a Watch's input, such as `the Watch takes in echo itself`. */
export const watchInputComment = input => `the Watch takes in ${input} itself`;

/** The members of a unit of one kind, in the unit's order. */
export const membersOfKind = (unit, kind) => unit.members.filter(member => member.kind === kind);

/**
 * Each input port that handlers handle, as the one method the wiring binds: its member and its handlers, in the order
 * the engine tries them.
 * @returns {{ port: object, handlers: object[] }[]}
 */
export function inputMethods(unit) {
  const handlers = new Map(membersOfKind(unit, 'handler').map(member => [member.id, member]));
  return membersOfKind(unit, 'input').map(port => ({ port, handlers: port.data.handlers.map(id => handlers.get(id)) }));
}

/** The origin of a port's method: that of its handler when it has one only (the method is that handler, such as one a
 * tactic added), else the port's. */
export const methodOrigin = ({ port, handlers }) => (handlers.length === 1 ? handlers[0].origin : port.origin);

/** The handlers of a method the engine can choose: all but those tried after one with the same guard. */
export const chosenHandlers = ({ handlers }) => handlers.filter(member => !member.data.shadowedBy);

const about = member => ({ member: member.id, origin: member.origin });

/** A handler's stub at `depth`: one comment per alternative, then what every alternative does, as code. */
function printStub(out, handler, depth, param, syntax) {
  for (const alternative of handler.data.alternatives) out.remark(depth, [alternative.comment], { ...about(handler), part: alternative.id });
  if (!handler.data.alternatives.length) out.remark(depth, [noOutcomeComment], about(handler));
  const statements = syntax.effects(handler, depth, param);
  if (!statements && syntax.emptyBody) out.line(depth, syntax.emptyBody, about(handler));
}

/**
 * Prints an input port's one method, which the wiring binds: its signature, the workloads arriving at the port, then
 * its handlers in the engine's order. One handler the engine can choose is the body itself, its guard a return. Several
 * are one branch each, the first whose guard holds taking the item; after guarded branches only, a comment says that
 * the engine rejects an item none admits. A handler the engine never chooses is a comment, its alternatives too.
 * The language's `syntax` writes the pieces: `signature(port, param)` (the line at depth 1), `guardReturns(handler,
 * param)` (lines of pieces), `condition(handler, param)` (pieces, or null with no guard), `branch(keyword, condition)`
 * for `if`, `elif` and `else`, `effects(handler, depth, param)` (writes the statements and returns how many),
 * `emptyBody` (pieces of a block with no statement, or null), and `endChain` and `close` (pieces, or null).
 */
export function printInputMethod(out, method, scope, param, syntax) {
  const { port } = method;
  out.line(1, syntax.signature(port, param), { member: port.id, origin: methodOrigin(method), marked: true });
  printWorkloads(out, 2, arrivingAt(scope.workloads, port.data.input), 'arrives', scope.naming);
  const chosen = chosenHandlers(method);
  if (chosen.length === 1) {
    const [only] = chosen;
    for (const pieces of syntax.guardReturns(only, param)) out.line(2, pieces, about(only));
    printStub(out, only, 2, param, syntax);
  } else {
    out.remark(2, [handlerOrderComment], about(port));
    chosen.forEach((handler, index) => {
      const condition = syntax.condition(handler, param);
      const keyword = index === 0 ? 'if' : condition ? 'elif' : 'else';
      out.line(2, syntax.branch(keyword, condition), { ...about(handler), marked: true });
      printStub(out, handler, 3, param, syntax);
    });
    if (syntax.endChain) out.line(2, syntax.endChain, about(port));
    if (syntax.condition(chosen.at(-1), param)) out.remark(2, [noGuardHoldsComment], about(port));
  }
  for (const handler of method.handlers.filter(member => member.data.shadowedBy)) {
    out.remark(2, [shadowedHandlerComment], about(handler));
    for (const alternative of handler.data.alternatives) out.remark(2, [alternative.comment], { ...about(handler), part: alternative.id });
  }
  if (syntax.close) out.line(1, syntax.close, about(port));
}

/** An event type of the design's hierarchy, named as the code names it, as a link to its declaration. */
export const eventTypeLink = (naming, event) => elementLink(naming.eventName(event), { kind: 'event-type', id: event });

/** The workload comments of a class that arrive at an input port. */
export const arrivingAt = (workloads, input) => workloads.filter(workload => workload.data.arrives?.input === input);

/** A state's constant, as a link to the state. */
export const stateLink = (naming, typeId, state) => elementLink(naming.constantName(typeId, state), stateTarget(typeId, state));

/** An arrival's comment names the output that completes the workload, as a link, wherever that output is. */
function completionPieces(naming, completesAt) {
  if (!completesAt) return [];
  const { type, output } = completesAt;
  return [`${completesAtPhrase}${naming.typeName(type)}.`, elementLink(naming.outputName(type, output), portTarget('output', type, output))];
}

/** The comments of workloads that arrive at (`key` `arrives`), or complete at (`completes`), the port just printed. */
export function printWorkloads(out, depth, workloads, key, naming) {
  for (const workload of workloads) {
    const fact = workload.data[key];
    out.remark(depth, [fact.text, ...completionPieces(naming, fact.completesAt)], { member: workload.id, origin: workload.origin });
  }
}

/**
 * A block of comments: the unit's heading, then each member's lines, the first at the comment's margin and the
 * following ones indented by two spaces; role members and rule members are separated by a blank line.
 */
export function printCommentBlock(out, unit, { naming }) {
  const pieces = segment => {
    if (typeof segment === 'string') return [segment];
    if (segment.concept) return frameworkLink(naming, segment.concept);
    return [elementLink(naming.targetName(segment.target) ?? segment.target.id, segment.target)];
  };
  out.remark(0, [unit.data.heading], { member: unit.id });
  let group;
  for (const member of unit.members) {
    if (member.target.kind !== group) out.blank();
    group = member.target.kind;
    member.data.lines.forEach((line, index) => out.remark(0, [index ? '  ' : '', ...line.flatMap(pieces)],
      { member: member.id, origin: member.origin }));
  }
}

/**
 * The comments of a wiring scope: `opening()` prints the ones that carry nothing (the experiment) where it is called,
 * and `carriersOf(member)`, called before each creation or binding, states each network element once, before the
 * first line whose messages it carries.
 */
export function wiringComments(out, unit, depth) {
  const comments = membersOfKind(unit, 'comment');
  const unstated = comments.filter(member => member.data.carries);
  const opening = () => comments.filter(member => !member.data.carries)
    .forEach(member => out.remark(depth, [member.data.text], { member: member.id, origin: member.origin }));
  const carriersOf = member => {
    for (const carrier of unstated.filter(item => item.data.carries.includes(member.id))) {
      out.remark(depth, [carrier.data.text], { member: carrier.id, origin: carrier.origin });
      unstated.splice(unstated.indexOf(carrier), 1);
    }
  };
  return { opening, carriersOf };
}

/** A framework class's name as plain text, qualified where the naming table qualifies it. */
export function frameworkText(naming, concept) {
  const { qualifier, name } = naming.frameworkClass(concept);
  return `${qualifier}${name}`;
}
