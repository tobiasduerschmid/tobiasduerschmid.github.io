// Fitted to the padded glove surfaces. Offsets in her hand's local
// metres, knuckle, middle, tip and spread angles in degrees.
export const catchHand = {
  off:[-.05346, -.10708, .18831], back:[-.07089, -.99717, .02494], ahead:[.30656, -.04558, -.95076],
  hers:[[-3.7, 3.1, 7.5, 10.3], [19.7, 12.7, 4.8, -.8], [22.5, 18.8, 5.1, 5], [11.7, 34.3, 14.6, .5], [8.2, 12.5, 9.9, -2.5]],
  his:[[-2.2, 4.8, 7.2, 5.5], [23.9, 18.4, 8.7, 3.4], [24.6, 26.7, 10.4, -1.5], [16.9, 25.8, 14.5, -.6], [10.9, 29, 20.9, -4.9]],
};

// How somebody holds the fingers of a glove. A glove under pressure has a form of its own, half open, and every other form costs strength. So fingers are never all alike, never quite straight, and
// never quite still.

const degrees = Math.PI/180;
/**
 * The forms of a hand, beyond the one in which the glove was made: for each finger from the thumb on, how far its three joints are bent towards the palm and how far it is spread towards the thumb, in
 * degrees. The number of a finger may be below 0.
 * `flat` is how it lies on the ground, `rim` how its fingertips hold a plate, `edge` how it rests over an edge, `closed` how it keeps something small, `bar` how it closes around a rail, `point` how it shows something, `loose` how
 * it hangs in gas, `open` how it reaches for another one, `spread` how it feels for something that it cannot touch, `paddle` how it pushes the gas away, and `clasp` how it holds the hand of somebody
 * else.
 */
export const forms = {
  flat:[[-2, 2, 2, 14], [-20, -5, -4, 7], [-19, -5, -3, 1], [-21, -5, -4, -5], [-24, -6, -4, -11]],
  // An open palm that holds something light: slightly hollow, the fingers side by side.
  bowl:[[8, 14, 8, 2], [-3, 7, 5, -3], [-1, 9, 6, 0], [2, 9, 6, 3], [5, 9, 5, 6]],
  rim:[[16, 10, 6, -10], [30, 14, 6, 0], [33, 16, 7, 0], [38, 20, 9, 0], [44, 26, 12, 2]],
  edge:[[10, 8, 6, 0], [14, 26, 14, 3], [17, 29, 15, 0], [20, 30, 16, -2], [22, 30, 16, -5]],
    closed:[[24, 20, 14, -7], [38, 44, 24, 0], [47, 53, 28, 0], [54, 57, 30, 1], [58, 57, 30, 3]],
  
  bar:[[20, 26, 18, -8], [47, 62, 32, 0], [50, 64, 33, 0], [53, 64, 33, 0], [55, 60, 31, 2]],
  
  point:[[14, 18, 14, -4], [3, 7, 4, 2], [44, 58, 30, 0], [52, 62, 31, 0], [54, 58, 30, 2]],
    loose:[[8, 9, 8, -5], [11, 17, 10, 1], [19, 25, 14, 0], [26, 31, 17, 0], [31, 35, 19, 3]],
    open:[[-5, -1, -2, 9], [-4, 6, 4, 5], [2, 11, 7, 1], [7, 16, 9, -2], [8, 20, 11, -6]],
  
    spread:[[-8, -1, -2, 30], [-9, 6, 4, 12], [-3, 11, 7, 1], [2, 15, 9, -10], [-1, 15, 8, -20]],
    paddle:[[12, 6, 5, -15], [3, 6, 4, -4], [6, 9, 5, 0], [8, 12, 7, 3], [8, 14, 8, 7]],
  clasp:[[6, 13, 8, 8], [17, -4, -2, -3], [26, 13, 8, -4], [21, 20, 12, -1], [11, 16, 10, 1]],
};
/**
 * In `clasp` one right hand becomes the other one by half a turn around this axis: its way, and a place on it, as a hand has them: to its right, out of its back and along its fingers, in metres from
 * the wrist of somebody 1.75 m tall. The thumbs are on the side from which the axis comes. tools/gloves/clasp.py has found this grip: the gloves touch, and nothing goes into the other one.
 */
export const claspAxis = { way:[.913, .138, .383], place:[0, -.0432, .0694] };
/** Fingers never go together: the little one begins, and the others follow, the thumb and the index last. How late each is, as a share of the whole movement, from the thumb on. */
const comes = [.24, .30, .20, .10, 0], late = Math.max(...comes);
/** What lies between two forms, or lists of the same kind, when a hand has gone so far from the one to the other. */
export function between(a, b, share) {
  return a.map((finger, n) => {
    const own = Math.min(1, Math.max(0, share*(1+late)-comes[n])), t = share > 0 && share < 1 ? own*own*(3-2*own) : share;
    return finger.map((v, i) => v+(b[n][i]-v)*t);
  });
}
/**
 * A form at a TIME, in radians, with a slow life of its own: a wave goes through the hand from the little finger to the index, about every nine seconds, and never quite the same. OWN is where it
 * begins, ALIVE how much of it there is.
 */
export function living(form, time, own, alive = 1) {
  return form.map((finger, n) => {
    const wave = alive*(.7*Math.sin(.71*time+own+.42*n)+.3*Math.sin(1.13*time+2.3*own+.6*n));
    return finger.map((angle, i) => degrees*(angle+wave*[4, 5.5, 3, .8][i]));
  });
}
