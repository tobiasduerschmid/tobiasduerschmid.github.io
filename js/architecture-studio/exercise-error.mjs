/** A fault of an exercise file, with the place it is at, such as `steps[2].tests[0].measure`. */
export class ExerciseError extends Error {
  where;

  constructor(where, message) {
    super(`${where}: ${message}`);
    this.name = 'ExerciseError';
    this.where = where;
  }
}

/** Throw an ExerciseError at `where` saying `message` unless `condition` holds. */
export function ensure(condition, where, message) {
  if (!condition) throw new ExerciseError(where, message);
}
