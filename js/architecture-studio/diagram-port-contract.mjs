/** Explain an incompatible endpoint in the same terms as the typed port handles in the drawing. */
export function portMismatch(subject, requiredDirection, requiredEvent, address, port) {
  if (port.direction === requiredDirection && (!requiredEvent || port.event === requiredEvent)) return null;
  const expected = requiredEvent ? ` for event type ${requiredEvent}` : '';
  const actual = port.event ? ` carrying ${port.event}` : (requiredEvent ? ' without a declared event type' : '');
  return `${subject} requires an ${requiredDirection} port${expected}. ${address} is an ${port.direction} port${actual}.`;
}
