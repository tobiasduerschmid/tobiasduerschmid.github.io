import { orbitAround } from './planet.mjs';
import { lonelySky } from './lonely-sky.mjs';
import { dishMount, instrumentDrive, hullFrame, keelPoint } from './wanderer-frame.mjs';
import { sunlight as shipSunlight } from './ship-light.mjs';
import { bridgeSun, lightLeft } from './scene-sun.mjs';

// The ship on her first orbit, seen from outside. The sky, the planet and the star
// are those of the bridge window, for a camera of orbit-camera.mjs.

// She holds her bow above the way the bridge looks ahead, in radians. So the star
// stands low over her deck, where the arches frame it.
export const raised = .175;
// A direction of something that is RAISED so far, in the space of the sky, which is
// that of the bridge window, and back.
export const inSky = ([x, y, z], raised) => [x, y*Math.cos(raised)+z*Math.sin(raised), z*Math.cos(raised)-y*Math.sin(raised)];
// The Sun, twelve light-years away: behind the ship, to port and a little above the edge
// of the planet. It is one star among many, only warmer and somewhat brighter.
const homeInSky = [-138, 10].map(v => v*Math.PI/180);
const homeWay = [Math.sin(homeInSky[0])*Math.cos(homeInSky[1]), Math.sin(homeInSky[1]), Math.cos(homeInSky[0])*Math.cos(homeInSky[1])];
/** The way home in the frame of orbit-camera.mjs, for something that is raised so far. */
export const wayHome = raised => inSky(homeWay, -raised);
/** The way to the star, seen from something that is raised so far. It moves a little, see planetSun. */
export function wayToStar(raised) {
  const way = inSky([bridgeSun[0]-800, bridgeSun[1]-450, 1260], -raised), length = Math.hypot(...way);
  return way.map(v => v/length);
}

const camera = `
uniform mat3 look;
uniform vec3 from;
uniform float focal;`;

const literal = way => `vec3(${way.map(v => v.toFixed(5)).join(',')})`;
// AROUND is the text of orbitAround, HOMESTANDS the way to the Sun in this sky and HOMESHINES how brightly it shines. BEHIND draws what else there is in the sky
// behind the ship.
const seenOutside = (around, homeStands, homeShines = '', behind = '') => `#version 300 es
precision highp float;
precision highp int;
in vec2 uv;
out vec4 color;
uniform float time;
uniform vec2 resolution;
uniform sampler2D basalt;
uniform sampler2D clouds;
uniform sampler2D nebula;
uniform sampler2D cyclone;
uniform sampler2D forms;
uniform sampler2D crust;
uniform sampler2D relief;
uniform bool compact;
uniform float count;
${camera}
${around}
${behind}
vec3 home(vec3 ray) {
  float pixel = frame.x/(resolution.x*focal), away = length(ray-${homeStands});
  if (away > .05) return vec3(0.);
  float wide = max(1.7*pixel,.0014);
  return vec3(1.,.80,.46)*(1.5*exp2(-away*away/(wide*wide))+.30*exp2(-away/.0036)+.07*exp2(-away/.014));
}
void main() {
  vec3 ray = look*normalize(vec3((uv-.5)*frame,focal)), rgb = outsideShip(ray,frame.x/(resolution.x*focal));
${behind && '  rgb += (1.-rgb)*farBehind(ray);\n'}  color = vec4(rgb+(1.-rgb)*${homeShines}home(ray),1.);
}`;
/** The sky, the planet below and the star behind its plates. */
export const outsideShader = seenOutside(orbitAround,literal(homeWay),'',lonelySky(homeWay));
/** The same for a camera that goes farther, with its own SKY. The Sun may stand elsewhere. See tellFarther. */
export const outsideFarther = sky => seenOutside(`
uniform vec3 homeStands;
uniform float homeShines;
${sky}`,'homeStands','homeShines*');

/** The hull before this camera. The livery stays projected from the dock, see wanderer.mjs. */
export const outsideVertex = `#version 300 es
precision highp float;
invariant gl_Position;
layout(location=0) in vec3 place;
layout(location=1) in float kind;
layout(location=2) in vec2 detail;
out vec3 eye;
out vec3 world;
out vec2 local;
out vec3 paintUV;
// The place on her: to starboard, up, and along the keel to the bow.
out vec3 aboard;
flat out float material;
flat out float shade;
uniform float time;
${camera}
${hullFrame}
${instrumentDrive}
${shipSunlight}
// The way to the star from her deck. It changes when she turns.
uniform vec3 starStands;
// The part of the picture to draw, as a scale and a shift. All of it is 1, 1, 0, 0.
uniform vec4 crop;
const float dockFocal = 1480.;
const vec2 dockCenter = vec2(836.,470.5);
vec3 seen(vec3 st) {
  vec3 keel = keelSpace(st);
  return (vec3(keel.z,-keel.y,keel.x)-from)*look;
}
void main() {
  float part = floor(kind/instrumentStep), finish = mod(kind,instrumentStep);
  // The rock tore the dish off when she arrived.
  vec3 station = part == 1. ? vec3(${dishMount.map(v => v+'.').join(',')}) : followSky(place,part,0.,-1.);
  vec3 keel = keelSpace(station);
  aboard = vec3(keel.z,-keel.y,keel.x);
  world = dockSpace(station);
  paintUV = vec3(.5*(world.xy*dockFocal/dockCenter+world.z),world.z);
  eye = seen(station);
  vec2 scale = focal/vec2(800.,450.);
  gl_Position = vec4(eye.xy*scale,eye.z-6.,eye.z);
  if (finish >= 10. && finish < 14.) {
    vec3 ahead = seen(station+vec3(45.,0.,0.));
    vec2 axis = normalize(ahead.xy/max(1.,ahead.z)-eye.xy/max(1.,eye.z));
    gl_Position.xy += mat2(axis,vec2(-axis.y,axis.x))*detail*scale;
  }
  gl_Position.xy = gl_Position.xy*crop.xy+gl_Position.w*crop.zw;
  illuminate(eye-seen(vec3(966.,370.,0.)),starStands*look);
  local = detail;
  material = floor(finish);
  shade = fract(finish);
}`;

// Two opposite corners of a box around her, in the hull drawing, without the dish.
const [least, largest] = [[452,250,-114], [1292,469,114]];
const corners = [0,1,2,3,4,5,6,7].map(i => {
  const [along, down, aside] = keelPoint([0,1,2].map(axis => (i>>axis&1 ? largest : least)[axis]));
  return [aside, -down, along];
});
/** The part of the picture that she fills, as left, bottom, right and top from -1 to 1. Nothing if she is all around the camera. */
export function shipInPicture({ from, look, focal }) {
  const seen = corners.map(corner => {
    const [x, y, z] = [0, 1, 2].map(axis => corner.reduce((sum, v, i) => sum+(v-from[i])*look[3*axis+i], 0));
    return z > 40 && [focal*x/(800*z), focal*y/(450*z)];
  });
  if (!seen.every(Boolean)) return;
  const [xs, ys] = [0, 1].map(axis => seen.map(point => Math.max(-1, Math.min(1, point[axis]))));
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

// The first sliver of the star behind the edge of a planet blinds an eye that is used to the dark.
const dazzle = free => free+2.2*Math.min(1, free/.07)*Math.exp(-(((free-.2)/.19)**2));
/** Where the star stands in the picture, from the upper left in a frame 1672 wide, how strongly it dazzles and how large it is. */
export function starInPicture({ look, focal, star, nearer = 1, free = 1, planet, afar = 1 }) {
  const scale = focal*1.045, wide = 80*nearer/afar*scale/1260;
  const seen = way => {
    const [x, y, z] = [0, 1, 2].map(axis => way.reduce((sum, v, i) => sum + v*look[3*axis+i], 0));
    return [836+scale*x/z, 470.5-scale*y/z, z];
  };
  const [x, y, z] = seen(star);
  // A long lens fills the picture with the star. Its glare would lie over everything.
  if (free === 1 || !planet) return [x, y, z > 0 ? Math.min(1, (1500/focal)**2) : 0, wide];
  // The part that has come out stands beside the edge, away from the planet.
  const [left, top] = seen(planet), way = Math.hypot(x-left, y-top) || 1, out = wide*.86*(1-free)/way;
  return [x+(x-left)*out, y+(y-top)*out, dazzle(free), wide*(.45+.55*free)];
}

const placeIn = (gl, { program, uniforms }) => name => uniforms[name] ??= gl.getUniformLocation(program, name);

/**
 * Hands the camera to the program of the sky, which has no place, only directions. ATTITUDE is how the ship has
 * turned since she lay on her orbit: from her own frame to the one she had then.
 */
export function aimAtSky(gl, { program, uniforms }, { look, focal, raised, attitude, ...way }) {
  const place = placeIn(gl, { program, uniforms });
  const turned = attitude ? ([x, y, z]) => [0, 1, 2].map(i => attitude[i]*x+attitude[3+i]*y+attitude[6+i]*z) : axis => axis;
  gl.uniformMatrix3fv(place('look'), false, [0, 3, 6].flatMap(axis => inSky(turned(look.slice(axis, axis+3)), raised)));
  gl.uniform1f(place('focal'), focal);
  tellWay(gl, { program, uniforms }, way);
}

const nowhere = [0, 0, 0];
/** Hands over how far a camera is on its way to the ringed planet, see buoy-chase.mjs. Without that it is with the ship. */
export function tellWay(gl, { program, uniforms }, { beside = nowhere, skyward = [1,0,0, 0,1,0, 0,0,1], light = nowhere, nearer = 1, left = nowhere }) {
  const place = placeIn(gl, { program, uniforms });
  gl.uniform3fv(place('beside'), beside);
  gl.uniformMatrix3fv(place('skyward'), false, skyward);
  gl.uniform3fv(place('light'), light);
  gl.uniform1f(place('nearer'), nearer);
  gl.uniform3fv(place('left'), left);
}

/**
 * What only the programs with moon-afar.mjs in them know. HOME is the way to the Sun and HOMESHINES its light. The
 * moon beside the ringed planet shows as far as MOONSHOWS. AFAR is how many times farther away we are than the ship.
 * SUNK is how far the star stands below its usual place over the edge of the world, HIGHER how much of that is the world, and WANDERED how far the clouds have gone, see star-rise.mjs. A view that is about the ship has a THRUST and gets the richer sky and sea.
 */
export function tellFarther(gl, pass, { home = homeWay, homeShines = 1, afar = 1, moonShows = 1, sunk = 0, higher = 0, wandered = [0, 0], thrust }) {
  const place = placeIn(gl, pass);
  gl.uniform3fv(place('homeStands'), home);
  gl.uniform1f(place('homeShines'), homeShines);
  gl.uniform1f(place('afar'), afar);
  gl.uniform1f(place('moonShows'), moonShows);
  gl.uniform1f(place('sunk'), sunk);
  gl.uniform1f(place('higher'), higher);
  gl.uniform2fv(place('wandered'), wandered);
  gl.uniform1f(place('rich'), thrust === undefined ? 0 : 1);
}

/** What the window of the bridge shows once she leaves her orbit, for planetLeaving of planet.mjs. */
export function tellOutlook(gl, pass, outlook) {
  gl.uniform1f(placeIn(gl, pass)('focal'), 1260);
  tellWay(gl, pass, outlook);
  tellFarther(gl, pass, outlook);
}

// The green world as the sky draws it, see outsideShip in planet.mjs: where its middle lies from the ship, in its radii.
export const worldRadius = Math.sqrt(1-.144**2);
const unit = v => v.map(x => x/Math.hypot(...v));
const ahead = unit([230, 177, 1260]), below = unit([.187*ahead[2], -ahead[2], ahead[1]-.187*ahead[0]]);
/** What to hand over as LEFT when the edge of the world in the window lies lower, by so much of its radius. */
export const lowerBy = share => below.map(v => -share*v);
export const worldLies = ahead.map((v, i) => .144*v+worldRadius*below[i]);
// The part of all directions that it fills for somebody so far away.
const fills = distance => 1-Math.sqrt(Math.max(0, 1-(worldRadius/distance)**2));
/** How much of its light still reaches the ship once she has LEFT it so far behind: 1 on her orbit, 0 far away. */
const seaShine = left => left ? Math.min(1, fills(Math.max(worldRadius, Math.hypot(...worldLies.map((v, i) => v-left[i]))))/fills(1)) : 1;

const starFromOrbit = wayToStar(raised).map(v => +v.toFixed(5));
// Under way her light comes a little more from starboard than the star stands, so that it reaches along her whole flank.
const alongHer = ([x, y, z]) => unit([x+.34, y, z]);
/**
 * Hands the camera and the light to a program that draws something beside the ship. A view of her under way says how
 * hard her engines burn, as THRUST, where the STAR stands, how far she has LEFT the green world behind, and up to
 * where on her keel the lamps have gone out again, as DARKTO. In the shadow of the world she is not
 * SUNLIT, and LAMPSLOOK is how bright her own lamps look then.
 */
export function aim(gl, { program, uniforms }, { from, look, focal, waking = 1e4, fallen = 0, thrust, star, left, darkTo = -1e4, sunlit = 1, lampsLook = 1 }) {
  const place = placeIn(gl, { program, uniforms }), underWay = thrust !== undefined;
  gl.uniform1f(place('starlight'), sunlit*lightLeft(fallen));
  gl.uniform1f(place('waking'), waking);
  gl.uniformMatrix3fv(place('look'), false, look);
  gl.uniform1f(place('focal'), focal);
  gl.uniform4f(place('crop'), 1, 1, 0, 0);
  gl.uniform3fv(place('from'), from);
  gl.uniform3fv(place('starStands'), underWay ? alongHer(star) : starFromOrbit);
  gl.uniform1f(place('thrust'), thrust ?? 0);
  // The star lights the sea below, the air over it shines a little by itself.
  gl.uniform1f(place('seaShine'), (underWay ? seaShine(left) : 1)*(.2+.8*lightLeft(fallen)));
  gl.uniform1f(place('darkTo'), darkTo);
  gl.uniform1f(place('lampsLook'), lampsLook);
}
