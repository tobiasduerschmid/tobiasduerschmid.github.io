// The hall of glass under the clear floor, in metres, in the same places as glass-measures.mjs: the middle of the clear floor is 0, x is to the right, y up and z ahead.
// Its builders were swimmers. They needed no stairs and no floors: one dives. So it is a round well without a bottom. Twelve piers of bronze open like fans and meet in a ring around the clear floor. Between
// two piers hangs a curtain of glass plates on edge, and in the middle of each curtain a cleft goes into the rock, lined with plates on both sides.

const round = 2*Math.PI;
/** The well: how far its curtain is from the middle, how many bays go around it, where the first storey begins, how high a storey is, and how many there are before nobody sees anything any more. */
export const well = { radius:21, bays:12, top:-10, storey:4.32, storeys:30 };
/** The cleft in the middle of a bay: half its width, and how far it goes into the rock. */
export const cleft = { half:1.5, deep:14 };
/** Half the width of a pier. It stands between two bays. */
export const pier = { half:.52 };
/** The ring around the clear floor, and how high the fans rise to it from the first storey. */
export const eye = { ring:5, rise:8.3 };
/** The clear floor: half its width, half the width of a pane, half the width of the bars between them. */
export const window_ = { half:3, pane:1, bar:.035 };
/**
 * The plates stand on edge: one `every` so many metres, so `tall` and so `deep`. A `row` is as high as a plate, the space over it, and the `board` of glass on which it stands. A storey has so many `rows`, and a thin
 * post of bronze stands after so many plates.
 */
export const plates = { every:.105, tall:.30, deep:.30, row:.36, board:.012, rows:12, toPost:12 };
/** A hoop goes around the well at every second storey, so far before the curtain. */
export const hoop = { before:.60, storeys:2, first:1, rail:.085 };

/** The way from the middle of the well to the middle of a bay, and to the pier behind it, as an angle from x towards z. */
export const bayAt = k => k*round/well.bays, pierAt = k => (k+.5)*round/well.bays;
/** A place so far from the axis of the well, at an ANGLE and a HEIGHT. */
export const around = (far, angle, height) => [far*Math.cos(angle), height, far*Math.sin(angle)];
/** Where a storey begins. */
export const storeyAt = n => well.top-n*well.storey;
/** A fan from its foot at the pier, 0, to the ring around the clear floor, 1: how far from the axis it is there, and how high. */
export function fanAt(share) {
  const t = share*round/4;
  return [eye.ring+(well.radius-.55-eye.ring)*Math.cos(t)**.80, well.top+eye.rise*Math.sin(t)**.92];
}

const soft = x => { const t = Math.min(1, Math.max(0, x)); return t*t*(3-2*t); };
/** The outermost ribs of two fans meet over the cleft between them, at this share of their way up. So far aside from its pier, as an angle, such a rib is before that. */
export const meets = .72;
export const opened = share => soft(share/meets)*round/well.bays/2;
/**
 * Every curtain ends in a pointed arch. It is the curve of these two ribs, on the wall behind them: at each SHARE of the way how far aside from the middle of the bay it is, as an angle, and how high. The mouth of the cleft
 * ends in the same arch, only narrower.
 */
export const archAt = share => [round/well.bays/2-opened(share), fanAt(share)[1]];
export const mouthAt = share => { const [aside, high] = archAt(share); return [aside*cleft.half/well.radius/(round/well.bays/2), well.top+.42*(high-well.top)]; };
/** The share of a way at which something ends that is TRUE_ from its beginning on. */
function shareUntil(true_, to = 1) {
  let [low, high] = [0, to];
  for (let i = 0; i < 24; i++) { const share = (low+high)/2; if (true_(share)) low = share; else high = share; }
  return (low+high)/2;
}
/** How high an ARCH is, archAt or mouthAt, at an angle aside from the middle of the bay. */
export const highAt = (arch, aside) => arch(shareUntil(share => arch(share)[0] > aside, meets))[1];
/** So far behind the ribs of a fan lies the rock of the vault. */
export const behindFans = .45;
/** How high this rock is at a place [x, z] of the plan: a shell behind each fan, and between two of them level from their outermost ribs to the wall. */
export function rockOver([x, z]) {
  const every = round/well.bays, aside = Math.abs(((Math.atan2(z, x)/every+well.bays)%1-.5)*every), far = Math.hypot(x, z);
  const share = Math.max(shareUntil(one => fanAt(one)[0]+behindFans > far), shareUntil(one => opened(one) < aside, meets));
  return fanAt(share)[1]+behindFans*Math.min(1, share*8);
}

/** A number for GLSL. */
export const real = x => Number(x).toFixed(5);
