/**
 * A criterion on the board (design section 25, phase 2): the student's own test of a fix, as data, and how a run
 * judges it. Pure, and it knows no ship: an exercise supplies the ids of its conditions and failures and a drill
 * runner that asks its simulator (exercises/dead-air-board-phases.mjs does for Dead Air).
 *
 *   criterion = {
 *     conditions: [conditionId],     // the environment each drill runs in: a calm ship, just after a jump, …
 *     failures:   [failureId],       // what each drill makes fail: a program stopping, a rail losing power, …
 *     measure:    'longest-silence', // the longest time the fans go without a command
 *     limitTicks: number | null,     // at most this many ticks
 *     assumptions?: [assumptionId],  // what the test takes as given, such as a power no design can do without
 *   }
 *
 * A drill is one condition combined with one failure. A hard limit is not the student's: its owner pins it.
 *
 *   hardLimit = { id, owner, kind: 'at-most', quantity, limit }            // a measured quantity stays at or below
 *             | { id, owner, kind: 'only-these-on', host, allowed: [role] } // nothing else runs on that host
 */

export const MEASURES = Object.freeze(['longest-silence']);

/**
 * The criterion's drills: every condition with every failure, conditions first, in the order given; with `has`, only
 * the pairs it accepts (a pair the simulator measures as another drill is left out).
 */
export function criterionDrills(criterion, { has = () => true } = {}) {
  return criterion.conditions.flatMap(condition => criterion.failures.map(failure => ({ key: `${condition}/${failure}`, condition, failure })))
    .filter(drill => has(drill.key));
}

/** The parts the student has not set yet, in the order the board asks for them. */
export function criterionGaps(criterion) {
  const gaps = [];
  if (!criterion.conditions?.length) gaps.push('conditions');
  if (!criterion.failures?.length) gaps.push('failures');
  if (!(Number.isFinite(criterion.limitTicks) && criterion.limitTicks > 0)) gaps.push('limit');
  return gaps;
}

/** A copy of `criterion` that also runs its drills under `conditionId`. */
export function withCondition(criterion, conditionId) {
  if (criterion.conditions.includes(conditionId)) return criterion;
  return { ...criterion, conditions: [...criterion.conditions, conditionId] };
}

/**
 * Each drill of `criterion` as `runDrill(drill)` measures it, and whether the wait stays within the limit.
 * `runDrill` returns the simulator's measurement: `longestSilenceTicks`, `wrongSuspicions`, `takeovers`,
 * `missedTakeovers`, and, when the drill was tried at several moments, `moment`, the one with the longest wait, which
 * a replay of the drill shows. `worst` is the drill with the longest wait (the first of equals).
 */
export function judgeCriterion(criterion, runDrill, options = {}) {
  const drills = criterionDrills(criterion, options).map(drill => {
    const measured = runDrill(drill);
    return {
      ...drill,
      ticks: measured.longestSilenceTicks,
      within: measured.longestSilenceTicks <= criterion.limitTicks,
      wrongSuspicions: measured.wrongSuspicions,
      takeovers: measured.takeovers,
      missedTakeovers: measured.missedTakeovers,
      ...(measured.moment && { moment: measured.moment }),
    };
  });
  const worst = drills.reduce((longest, drill) => (!longest || drill.ticks > longest.ticks ? drill : longest), null);
  return { drills, passes: drills.every(drill => drill.within), worst: worst && { key: worst.key, ticks: worst.ticks } };
}

/**
 * Each hard limit against what a design does: `facts` = `{ [quantity]: number, onHost: { [host]: [role] } }`.
 * A host limit also names the parts that do not belong there (`extra`).
 */
export function judgeHardLimits(limits, facts) {
  return limits.map(limit => {
    if (limit.kind === 'at-most') {
      const measured = facts[limit.quantity];
      return { id: limit.id, owner: limit.owner, holds: measured <= limit.limit, measured, limit: limit.limit };
    }
    const extra = (facts.onHost?.[limit.host] ?? []).filter(role => !limit.allowed.includes(role));
    return { id: limit.id, owner: limit.owner, holds: extra.length === 0, extra };
  });
}
