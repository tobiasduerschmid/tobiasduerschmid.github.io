// Whether two typed ends can meet, and why not, in the terms of the typed port handles in the drawing. Every editor
// check that compares event types asks here: drawing and reconnecting a line, attaching to a connector role, the port
// and element choosers, and changing a component's type. The order itself is the engine's (`eventTypeOrder` of
// analysis.mjs): a message of an output's type may arrive at an input of that type or of a more general one.

/** The order when no design is at hand: every type is only itself, as in a design that declares no event types. */
const exactEvents = Object.freeze({ declared: false, conforms: (from, to) => from === to });

/**
 * Whether a port carrying `event`, on the `direction` side of a link, can meet the other end, which carries
 * `requiredEvent`: an input must accept the output's type (`requiredEvent ≤ event`), an output must send the input's type
 * or a subtype of it (`event ≤ requiredEvent`). The output end is always the one the message leaves, whichever end a
 * gesture starts at.
 */
export function eventsMeet(order, direction, requiredEvent, event) {
  return direction === 'input' ? order.conforms(requiredEvent, event) : order.conforms(event, requiredEvent);
}

/**
 * Explain why `port` cannot be the `requiredDirection` end of a link whose other end carries `requiredEvent` (no event
 * type: any port of that direction), or null when it can. Without declared event types the wording is that of equal
 * types; with them it names the more general or more specific types that would do.
 */
export function portMismatch(subject, requiredDirection, requiredEvent, address, port, order = exactEvents) {
  if (port.direction === requiredDirection && (!requiredEvent || eventsMeet(order, requiredDirection, requiredEvent, port.event))) return null;
  const related = !order.declared ? '' : requiredDirection === 'input' ? ' or one of its supertypes' : ' or one of its subtypes';
  const expected = requiredEvent ? ` for event type ${requiredEvent}${related}` : '';
  const actual = port.event ? ` carrying ${port.event}` : (requiredEvent ? ' without a declared event type' : '');
  return `${subject} requires an ${requiredDirection} port${expected}. ${address} is an ${port.direction} port${actual}.`;
}
