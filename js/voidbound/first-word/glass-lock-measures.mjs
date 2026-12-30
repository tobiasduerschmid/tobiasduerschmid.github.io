// The lock of the glass archive: a small round room of glass that hangs under the door in the clear floor. Its builders were swimmers, and they counted in twelves: twelve stems of bronze carry it, plates stand between them, and its
// own floor is a flower of twelve petals of glass, which opens downwards into the hall.
//
// Metres. Here the floor of the lock is 0 and y is up, and its axis is the middle of the clear floor. `inTheHall` takes a place of the lock to where it is in the hall.

const round = 2*Math.PI;
/** Half the width of the room between its plates, its height, and how many stems it has. */
export const lock = { wide:1.24, high:2.32, stems:12 };
/** The ring in which the petals hang, from its inner edge to the plates, and how high it stands over the floor. Under every arch it has a slot through which the gas comes in: so wide as an angle, and so high. */
export const ring = { inner:1.10, high:.070, slot:{ wide:.30, low:.018, high:.040 } };
/** The plates on the wall: rows, how high a row is, how tall, deep and thick a plate is, how many stand between two stems, and how high the first board is. */
export const wall = { rows:5, row:.405, tall:.30, deep:.24, thick:.016, between:6, first:.135 };
/** So far under the clear floor lies the floor of the lock. */
export const hangs = 2.41;

export const inTheHall = ([x, y, z]) => [x, y-hangs, z];
/** The angle of a stem, and of the middle between it and the next one, from x towards z. */
export const stemAt = n => n*round/lock.stems, betweenAt = n => (n+.5)*round/lock.stems;
/** A place so far from the axis, at an ANGLE and a HEIGHT. */
export const around = (far, angle, height) => [far*Math.cos(angle), height, far*Math.sin(angle)];

/** How far a petal hangs down when the flower is open, in radians. */
export const fullyOpen = 1.50;
/**
 * A petal turns around its foot at the ring. The place of a point that lies so FAR from the axis and so far ASIDE from the middle line of petal N while the flower is shut, when the petals hang down by TURN radians.
 */
export function onPetal(n, far, aside, turn) {
  const angle = betweenAt(n), [c, s] = [Math.cos(angle), Math.sin(angle)], from = ring.inner-far, out = ring.inner-from*Math.cos(turn), down = -from*Math.sin(turn);
  return [out*c-aside*s, down, out*s+aside*c];
}
