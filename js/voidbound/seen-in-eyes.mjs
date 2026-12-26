// What the eyes of the crew mirror: the thing that they look at. The cornea is a small round mirror, so all of it is small, and
// both eyes show it in the same place.
//   at:     [x, y, half width, half height] from the middle of the iris, in its radii, y down
//   look:   [how soft its edge is, how much brighter its middle, how much of the star's plates one sees (below 0: of the gaps between stones), how much it slants]
//   colour: how bright it is, and in what colour
//   world:  the colour of the world outside the window, and at what height its edge lies
const nothingBelow = [0, 0, 0, .20], jade = [.052, .108, .098, .20];
/** The place on the cornea for a light from DIRECTION, as a light on a face has it. */
const place = ([x, y], out = .43) => { const far = out/Math.hypot(x, y); return [x*far, y*far]; };
const scaled = (colour, by) => colour.map(v => v*by);

// The mirrors around the star are far too small to be seen in an eye, so its third number stays 0.
/** The star, with STARLIGHT of its light left, 0 to 1. LARGE for those who are close to it. BELOW: the world lies under it. */
export const star = (direction, starlight = 1, { large = 1, below = false } = {}) =>
  ({ at:[...place(direction), .150*large, .150*large], look:[.34, 1, 0, 0], colour:scaled([1.0, .67, .29], .16+.84*starlight), world:below ? [...scaled(jade.slice(0, 3), .35+.65*starlight), jade[3]] : nothingBelow });
/** The lit stones of the library, as a broad field of soft gold. */
export const slabs = direction => ({ at:[...place(direction, .36), .42, .22], look:[.95, .4, -.5, -.14], colour:[.46, .33, .165], world:nothingBelow });
/** The star low over the golden floor of its shell. */
export const goldenNet = (direction, share = 1) => ({ at:[...place(direction, .30), .13, .13], look:[.45, 1, 0, 0], colour:scaled([.80, .53, .23], share), world:[...scaled([.19, .115, .045], share), .16] });
/** The system of light over the floor of the bridge. */
export const hologram = (direction, share = 1) => ({ at:[...place(direction), .20, .20], look:[.5, .8, 0, 0], colour:scaled([.72, .47, .20], share), world:nothingBelow });
/** The lit ring of the great planet, a slanting bow of red gold. */
export const planetsRing = (direction, share = 1) => ({ at:[...place(direction, .38), .36, .085], look:[.8, .35, 0, -.42], colour:scaled([.92, .50, .22], share), world:nothingBelow });
/** The first line of the dawn, which turns into the star with the DAY, 0 to 1. */
export const firstLight = (direction, day) => {
  const line = { at:[...place(direction, .30), .50, .040], look:[.8, .5, 0, -.12], colour:[.55, .22, .07] }, risen = star(direction, 1, { below:true });
  return { ...Object.fromEntries(['at','look','colour'].map(key => [key, line[key].map((v, i) => v+(risen[key][i]-v)*day)])), world:risen.world.map((v, i) => i < 3 ? v*day : v) };
};
