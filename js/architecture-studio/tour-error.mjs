/** A fault of a guided-tour script, with the place it is at, such as `steps[2].cues[0].do[1]`. */
export class TourError extends Error {
  where;

  constructor(where, message) {
    super(`${where}: ${message}`);
    this.name = 'TourError';
    this.where = where;
  }
}

/** Throw a TourError at `where` saying `message` unless `condition` holds. */
export function ensure(condition, where, message) {
  if (!condition) throw new TourError(where, message);
}
