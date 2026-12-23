const SLOW = 45;                   // milliseconds; a frame that takes longer looks jerky
const WATCHED = 40;                // the last frames looked at
const TOLERATED = 28;              // slow ones among them; a single long stall is no reason to worry
const REST = 10;                   // frames without drawing, to compare
const RELIEF = .6;                 // the drawing is to blame if frames get this much shorter without it
const PATIENCE = 400;              // frames before asking again on a busy computer

const median = values => [...values].sort((a, b) => a - b)[values.length >> 1];

/**
 * Decides whether a picture is too much for this machine. Slow frames alone do not say so: the computer may be busy
 * with something else. So the picture holds still for a moment, and only if frames come faster then is it to blame.
 */
export function createPace() {
  let drawn = [];
  let rested;                      // frame lengths while resting
  let patience = 0;

  return {
    /** Takes the milliseconds since the last frame. Answers 'draw', 'rest' (hold still) or 'lighten' (draw less). */
    next(milliseconds) {
      if (rested) {
        rested.push(milliseconds);
        if (rested.length < REST) return 'rest';
        const relief = median(rested) < median(drawn) * RELIEF;
        drawn = [];
        rested = undefined;
        if (relief) return 'lighten';
        patience = PATIENCE;
        return 'draw';
      }
      if (patience > 0) {
        patience--;
        return 'draw';
      }
      drawn.push(milliseconds);
      if (drawn.length > WATCHED) drawn.shift();
      if (drawn.filter(length => length > SLOW).length <= TOLERATED) return 'draw';
      rested = [];
      return 'rest';
    },
  };
}
