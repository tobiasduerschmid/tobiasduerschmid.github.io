import { dockSun, photographSun } from './light-places.mjs';

// Which part of Earth each picture of the film shows, and from where. The
// shaders, the photograph, the software picture and the stills all read this
// table. Adding or moving a view changes one entry.

const orbit = { cities: .45, clouds: { cover: .4, shift: [0, 0] } };
// Half the globe at once. The Moon never leaves the zenith of a place within
// 28.5 degrees of the equator, and Earth's axis leans by up to 24 degrees.
const moon = { distance: 60, at: [0, 0], size: 8.45, cities: .7 };

/**
 * place:    latitude and longitude in degrees, north and east positive
 * disc:     radius of Earth in the picture and where its middle stands on the 1672
 *           by 941 gate, for views from an orbit
 * at:       where the place stands, in radii of the disc right of and above its middle
 * bearing:  compass direction in which one looks across it, towards the top of the picture
 * distance: of the camera from the centre of Earth, in Earth radii
 * field:    how many times wider the picture reaches around the place than such a
 *           globe would allow. Without it the globe is a true one.
 * window:   the part of the disc that the gate shows. `turn` runs clockwise around
 *           the middle of the disc from the top, in radians, `depth` from the middle
 *           to the edge. `launch` is how far both reach while the planet still falls.
 * size:     how many times larger than in the Moon's real sky Earth is drawn
 * sun:      direction of the light: right, up and away from the camera. In orbit
 *           the Sun is in the picture.
 * exposure: how far the camera opens for land that the Sun does not reach, from the Moon
 * cities:   strength of the city lights
 * clouds:   share: how much of the ground in sight lies under clouds, as measured in
 *           the picture. It should stay between 20 and 25 %.
 *           cover and shift set the pattern of clouds: how much of the sky it fills,
 *           from 0 to 1, and where it stands, in widths of its texture. A view with
 *           sheets brings a real sky and needs the pattern only without them, see
 *           scripts/bake_voidbound_earth.py.
 * sheets:   name of the sharp pictures of this view, see earth-layers.mjs
 * gold:     where the low Sun lights the ground, in gate pixels from the Sun: the direction
 *           in which the light grows (right and down), where it begins and is complete in
 *           this direction, and how much earlier it ends far below the horizon
 */
export const earthViews = {
  // The United States at night from coast to coast, almost as on a map, with
  // Florida pointing towards Sophia. The first light comes over the Atlantic.
  lost: { ...orbit, disc: { radius: 1454, middle: [1021, 1905] }, place: [39, -98], bearing: 25.2, distance: 9.2, at: [-.1843, .8934],
    cities: 1, clouds: { share: .21, cover: .06, shift: [0, 0] }, sheets: 'america',
    gold: { towards: [.92, -.39], reach: [-420, -60], bend: 0 }, window: { turn: [-.88, .61], depth: .63 } },
  // Asia from India to Japan in daylight, tilted like a globe on a desk.
  photograph: { ...moon, place: [35, 101], bearing: -21, sun: photographSun, exposure: 1, clouds: { share: .23, cover: .82, shift: [.55, .35] } },
  // Africa and Arabia, down to the Cape.
  yard: { ...moon, place: [24, 18], bearing: 15, sun: [dockSun[0]-836, 470.5-dockSun[1], 1480], exposure: 1.5,
    clouds: { share: .21, cover: 1, shift: [.55, .35] } },
  // Europe between Iberia and the Black Sea, with North Africa in front. The
  // field is wider than any real view from an orbit, so that all of it fits.
  departure: { ...orbit, disc: { radius: 4515, middle: [1824, 4873] }, place: [41, 13.34], bearing: 2.88, distance: 1000, field: 1.85, at: [-.1462, .9356],
    cities: 1, clouds: { share: .23, cover: .4, shift: [0, 0] }, sheets: 'europe',
    gold: { towards: [.8, -.595], reach: [-390, 0], bend: 1.1 }, window: { turn: [-.47, -.03], depth: .86, launch: { turn: -.65, depth: .745 } } },
};

const radians = Math.PI / 180;
const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = v => v.map(x => x / Math.hypot(...v));
// Earth's own axes: x to 90 degrees east, y to the north pole, z to 0 degrees.
const direction = (lat, lon) => [
  Math.cos(lat * radians) * Math.sin(lon * radians), Math.sin(lat * radians), Math.cos(lat * radians) * Math.cos(lon * radians)];

/**
 * Where a ray from the camera meets a sphere of `radius` around Earth's
 * centre. The disc's middle is [0, 0], its edge 1 away. In the result x points
 * right, y up and z to the camera. A ray that misses touches the edge.
 */
export function surfacePoint([x, y], distance, radius = 1) {
  const slope = 1 / (distance * distance - 1), spread = (x * x + y * y) * slope;
  const depth = (distance * spread + Math.sqrt(Math.max(0, radius * radius * (1 + spread) - spread * distance * distance))) / (1 + spread);
  const reach = (distance - depth) * Math.sqrt(slope);
  return [x * reach / radius, y * reach / radius, depth / radius];
}

/** The spot of the disc at which the camera sees a point of the ground. */
export const discSpot = ([x, y, z], distance) => [x, y].map(v => v * Math.sqrt(distance * distance - 1) / (distance - z));

// Scale the globe around one of its points, like a stereographic map. Small
// shapes stay true. `factor` 1 leaves it as it is.
function widen(point, centre, factor) {
  const along = dot(centre, point), spread = (1 - along) * factor * factor;
  return point.map((v, i) => (2 * factor * (v - centre[i] * along) + centre[i] * (1 + along - spread)) / (1 + along + spread));
}

/** Point of the globe under a spot of the disc, in the camera's axes. */
export function globePoint(view, spot, radius = 1) {
  const point = surfacePoint(spot, view.distance, radius);
  return view.field ? widen(point, surfacePoint(view.at, view.distance), view.field) : point;
}

/** Rows of the rotation that takes camera directions to Earth's own axes. */
export function viewRotation({ place: [lat, lon], bearing, distance, at }) {
  const step = 1e-4;
  const spot = surfacePoint(at, distance);
  const above = surfacePoint([at[0], at[1] + step], distance);
  const rise = above.map((v, i) => v - spot[i]);
  const up = unit(rise.map((v, i) => v - dot(rise, spot) * spot[i]));
  const ground = direction(lat, lon);
  const north = direction(lat + 90, lon);
  const east = cross(north, ground);
  const ahead = north.map((v, i) => v * Math.cos(bearing * radians) + east[i] * Math.sin(bearing * radians));
  const camera = [spot, up, cross(up, spot)];
  const earth = [ground, ahead, cross(ahead, ground)];
  return [0, 1, 2].map(row => [0, 1, 2].map(column => dot(earth.map(axis => axis[row]), camera.map(axis => axis[column]))));
}

/** Direction in which the camera sees a spot of the disc's plane. */
export const viewRay = ([x, y], distance) => {
  const slope = 1 / Math.sqrt(distance * distance - 1);
  return unit([x * slope, y * slope, -1]);
};

/** Latitude and longitude of a point of the globe, counted on from the place in the table. */
export function groundAt(view, point, rotation = viewRotation(view)) {
  const [x, y, z] = rotation.map(row => dot(row, point));
  const lon = Math.atan2(x, z) / radians - view.place[1];
  return [Math.asin(Math.max(-1, Math.min(1, y))) / radians, view.place[1] + lon - 360 * Math.round(lon / 360)];
}

const trueRadius = .0166;
/** Angular radius of Earth in the Moon's sky, in radians. */
export const skyRadius = view => trueRadius * view.size;

/**
 * The layers of an orbit view lie on a sheet that is bent around the disc: its
 * columns point to the middle, its upper edge is the horizon. Every spot keeps
 * its place there while the planet falls and turns below the ship. What only the
 * first seconds show, in fast motion, gets half the space.
 */
export function sheetBends({ turn: [rest, end], depth, launch = { turn: rest, depth } }) {
  const across = (rest - launch.turn) / 2 + end - rest, down = (depth - launch.depth) / 2 + 1 - depth;
  return {
    turn: [launch.turn, rest, end, (rest - launch.turn) / 2 / across],
    depth: [launch.depth, depth, 1, (depth - launch.depth) / 2 / down],
    across, down,
  };
}
const unbend = ([start, bend, end, share], t) => t < share ? start + (bend - start) * t / share : bend + (end - bend) * (t - share) / (1 - share);
/** Spot of the disc at a place of the sheet, both from 0 to 1, counted from its lower left corner. */
export function sheetSpot({ turn, depth }, right, up) {
  const angle = unbend(turn, right), reach = unbend(depth, up);
  return [reach * Math.sin(angle), reach * Math.cos(angle)];
}

const world = { west: -180, south: -90, east: 180, north: 90 };
// Degrees of map around the window.
const margin = 2;
/** The part of the maps a view needs, in whole degrees. It may run past the date line. */
export function mapRegion(view) {
  if (!view.window) return world;
  const rotation = viewRotation(view), bends = sheetBends(view.window);
  const lats = [], lons = [];
  for (let i = 0; i <= 60; i++) for (let j = 0; j <= 60; j++) {
    const [lat, lon] = groundAt(view, globePoint(view, sheetSpot(bends, i / 60, j / 60)), rotation);
    lats.push(lat);
    lons.push(lon);
  }
  return {
    west: Math.floor(Math.min(...lons)) - margin, east: Math.ceil(Math.max(...lons)) + margin,
    south: Math.max(-90, Math.floor(Math.min(...lats)) - margin), north: Math.min(90, Math.ceil(Math.max(...lats)) + margin),
  };
}

const wholeMaps = { 'earth-day': 5400 / 360, 'earth-night': 8192 / 360 };
// All of Earth needs no finer map. The Moon's Earth is 860 pixels wide on the
// widest screen.
const worldWidth = 3072;
/** Names of the daytime and the nighttime map for a view. Views of a whole hemisphere share theirs. */
export function earthMaps(name) {
  const part = earthViews[name].window ? name : 'world';
  return Object.keys(wholeMaps).map(map => map + ' of ' + part);
}
const measured = new Map();
/** The file behind such a name, the part to cut out of it and the size to keep. */
export function earthMap(key) {
  if (!measured.has(key)) measured.set(key, measureMap(key));
  return measured.get(key);
}
function measureMap(key) {
  const [file, part] = key.split(' of ');
  const texelsPerDegree = wholeMaps[file];
  if (!texelsPerDegree || !part) return;
  const view = earthViews[part];
  const region = view ? mapRegion(view) : world;
  const across = region.east - region.west, down = region.north - region.south;
  const width = view ? Math.round(across * texelsPerDegree) : worldWidth;
  return { file, region, texelsPerDegree, width, height: Math.round(width * down / across) };
}

/** Rectangles of the map of the whole Earth that make up a region, from west to east. */
export function mapPieces({ west, south, east, north }, texelsPerDegree) {
  const pieces = [];
  for (let from = west; from < east;) {
    const edge = 360 * Math.floor((from + 180) / 360) - 180;
    const to = Math.min(east, edge + 360);
    const x = Math.round((from - edge) * texelsPerDegree);
    pieces.push({ x, width: Math.round((to - edge) * texelsPerDegree) - x });
    from = to;
  }
  const y = Math.round((90 - north) * texelsPerDegree);
  return { pieces, y, height: Math.round((90 - south) * texelsPerDegree) - y };
}

/**
 * Whether a colour of the daytime map is water, from 0 to 1. Next to the shore, in lakes and in shallow seas the map is almost
 * black instead of blue. No land is that dark, so it is water too, or a black
 * line would run round every coast.
 */
const blueness = [.007, .052], darkness = [.05, .1];
export function openWater(red, green, blue) {
  return Math.max(step(blueness, blue - red), 1 - step(darkness, Math.max(red, green)));
}

/**
 * City light in a colour of the nighttime map. The map also shows deserts and
 * ice under a blue moonlight, as bright as a village. Lamps are never blue.
 */
const unlit = .088, warmth = [-.05, 0];
export function cityLight(red, blue) {
  return Math.max(0, red / 255 - unlit) * step(warmth, red - blue);
}

function step([from, to], channel) {
  const t = Math.max(0, Math.min(1, (channel / 255 - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

/** How much a stretch of water shows of its bright, shallow ground: banks and reefs, but no sea ice. */
const banks = [.10, .34], ice = [.16, .34];
export function shallowWater(red, green, blue) {
  return step(banks, Math.max(green, blue)) * (1 - step(ice, red)) * openWater(red, green, blue);
}

/**
 * How far the day has come at a spot of the picture, from 0 to 1. The light
 * spreads from the sunrise along the horizon and down the globe. It is a
 * painter's light: under a true Sun this low, all of Europe would lie in the
 * dark. Both shots from an orbit measure on the picture, so that they share it.
 * along:  gate pixels from the Sun, in the direction of the horizon below it
 * depth:  gate pixels below the horizon
 * waits:  how far the Sun still is from rising, from -1 to 0
 */
const dawnLaw = { along: .82, below: .61, start: .20, wait: .4, opens: [-.167, .238] };
const dawnGlobe = earthViews.departure.disc.radius;
export function dawnLight(along, depth, waits = 0) {
  const down = depth / dawnGlobe;
  return between(dawnLaw.opens, dawnLaw.along * along / dawnGlobe - dawnLaw.below * Math.sqrt(Math.max(0, down * (2 - down)))
    + dawnLaw.start + dawnLaw.wait * waits);
}
const between = ([from, to], x) => { const t = Math.max(0, Math.min(1, (x - from) / (to - from))); return t * t * (3 - 2 * t); };

/**
 * How much of the low Sun's gold reaches a spot, from 0 to 1. The table says
 * where it lies. It floods the land while the Sun leaves the rim, and hardly
 * moves on from there, so that the far side keeps its dusk and its lamps.
 * right, down: gate pixels from the Sun
 * time:        seconds in the shot
 */
const flood = { behind: 420, starts: 2, fills: 14, ends: 33, creeps: 22, bendsBelow: 300 };
export function sunGold({ towards, reach, bend }, right, down, time) {
  const along = right * towards[0] + down * towards[1] - bend * Math.max(0, down - flood.bendsBelow);
  const ahead = flood.behind * (1 - between([flood.starts, flood.fills], time)) - flood.creeps * between([flood.fills, flood.ends], time);
  return between(reach, along - ahead);
}
// High snow looks over the horizon first.
const snow = [.55, .85];
// How yellow the sand of a desert is. At night it still glows a little under
// the Moon, and the camera sees that glow warm.
const sand = [.16, .34];

/** How much of the ground a bank of this thickness hides, both from 0 to 1. */
const veil = [5, 1.25];
export const cloudiness = bank => 1 - 2 ** (-veil[0] * bank ** veil[1]);

/** The same rules for shaders. */
export const mapColours = `
uniform vec2 goldTowards;
uniform vec3 goldReach;
// "early" is how many pixels sooner something high above the ground sees the Sun.
float sunGold(vec2 delta,float early,float time) {
  float along = dot(delta,goldTowards)-goldReach.z*max(0.,delta.y-${flood.bendsBelow}.)+early;
  float ahead = ${flood.behind}.*(1.-smoothstep(${flood.starts}.,${flood.fills}.,time))-${flood.creeps}.*smoothstep(${flood.fills}.,${flood.ends}.,time);
  return smoothstep(goldReach.x,goldReach.y,along-ahead);
}
const vec3 turquoise = vec3(.05,.50,.54);
float openWater(vec3 ground) {
  return max(smoothstep(${blueness},ground.b-ground.r),1.-smoothstep(${darkness},max(ground.r,ground.g)));
}
float shallowWater(vec3 ground) {
  return smoothstep(${banks},max(ground.g,ground.b))*(1.-smoothstep(${ice},ground.r))*openWater(ground);
}
float highSnow(vec3 ground) { return smoothstep(${snow},min(ground.r,min(ground.g,ground.b))); }
float sandyDesert(vec3 ground) { return smoothstep(${sand},ground.r-ground.b); }
float dawnLight(float along,float depth,float waits) {
  float down = depth/${dawnGlobe.toFixed(1)};
  return smoothstep(${dawnLaw.opens},${dawnLaw.along}*along/${dawnGlobe.toFixed(1)}-${dawnLaw.below}*sqrt(max(0.,down*(2.-down)))
    +${dawnLaw.start.toFixed(2)}+${dawnLaw.wait}*waits);
}
float cloudiness(float bank) { return 1.-exp2(-${veil[0].toFixed(1)}*pow(bank,${veil[1]})); }
float cityLight(vec3 night) {
  return max(0.,night.r-${unlit})*smoothstep(${warmth[0].toFixed(3)},${warmth[1].toFixed(3)},night.r-night.b);
}`;
