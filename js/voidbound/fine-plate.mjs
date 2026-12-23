// The bridge is painted once and exists in two sizes. Every screen starts with
// the small edition. On a wide one the large edition follows and takes its
// place. scripts/refine_voidbound_bridge.py makes it from the small one.
export const finePlate = 'retina/bridge-plate';

const smallWidth = 1672;
const fade = 900;

/** Whether a film WIDTH pixels wide shows more than the small edition holds. */
export function needsFinePlate(budget, width) {
  return !budget.constrained && budget.texture >= 2 * smallWidth && width > 1.1 * smallWidth;
}

/** Hides the exchange of the editions within a shot. */
export function plateFade() {
  let arrival;
  return {
    /** The large edition has come while the small one was on screen. */
    begin(now) { arrival = now; },
    /** How much of the picture the large edition makes up, from 0 to 1. */
    share(now) {
      const share = arrival === undefined ? 1 : Math.min(1, (now - arrival) / fade);
      if (share === 1) arrival = undefined;
      return share;
    },
  };
}
