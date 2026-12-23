/**
 * Whether a Guard check passes on `design`: its own run (`check.run(design, entry, controls) → boolean`), or every
 * stimulus it runs (`stimulusId`, or each of `stimulusIds`) within the card's measure. Pure, so the Guard step and
 * the ship's breaker panel share it, and Node tests can load it.
 */
export function runCheck(entry, check, design, controls) {
  if (check.run) return check.run(design, entry, controls);
  const { measure, meetsMeasure } = entry.measuring;
  const stimulusIds = check.stimulusIds ?? [check.stimulusId];
  return stimulusIds.every(stimulusId => meetsMeasure(measure(design, { stimulusId, ...controls })));
}
