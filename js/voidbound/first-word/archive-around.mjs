import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { bitmap } from '../other-astronomers/assets.mjs';

// What visors, gold and paint mirror: all that is around the two, as panoramas that tools/archive_around.mjs has taken from the stage itself, each in the gold of a flash and by night. One pair comes from the shaft of light in the middle of the hall, and one from the mouth of the cleft between the shelves.

/** From where each pair was taken, in three.js, and about how far away the walls are there. */
export const takenFrom = { hall:{ place:[-5.08, -6.04, -2.29], walls:19 }, cleft:{ place:[-18.92, -18.02, -10.52], walls:3 } };
/** The inputs of `aroundLook` that are the same for everybody: `goTo` changes them for all at once. */
const shared = { aroundGold:{ value:null }, aroundNight:{ value:null } };
async function panorama(name) {
  const map = await bitmap(new URL(`../../../assets/voidbound/film/first-word-archive-around-${name}.webp`, import.meta.url).href);
  return Object.assign(map, { wrapS:T.RepeatWrapping, minFilter:T.LinearMipmapLinearFilter, magFilter:T.LinearFilter, generateMipmaps:true, anisotropy:8 });
}
let all;
/** The panoramas: { gold, night } are those of the hall, SHARED the inputs for a shader, and `goTo(place)` says where the two are, `hall` or `cleft`. Whoever asks gets the same ones. */
export function hallAround() {
  return all ??= Promise.all(['gold', 'night', 'cleft-gold', 'cleft-night'].map(panorama)).then(([gold, night, ...cleft]) => {
    const pairs = { hall:[gold, night], cleft };
    const goTo = place => { [shared.aroundGold.value, shared.aroundNight.value] = pairs[place]; };
    goTo('hall');
    return { gold, night, shared, goTo };
  });
}
/** For a shader: hallSeen(way, blur) is the light that comes from this WAY, while there is so much gold and night around, and craterSeen(way, blur) what somebody sees who still stands outside, on the dust of the crater, in the night. */
export const aroundLook = `
uniform sampler2D aroundGold, aroundNight; uniform float goldAround, nightAround;
vec3 kept(vec3 c) { return -log(1.-min(c*c,vec3(.988))); }
vec3 hallSeen(vec3 way,float blur) {
  vec2 at=vec2(atan(way.z,way.x)*.15915494+.5,asin(clamp(way.y,-1.,1.))*.31830989+.5);
  // Where the panorama closes, the graphics card would take the coarsest picture of all, so the blur is told.
  return kept(textureLod(aroundGold,at,blur).rgb)*goldAround+kept(textureLod(aroundNight,at,blur).rgb)*nightAround;
}
vec3 craterSeen(vec3 way,float blur) {
  // Black sky with a few stars, the wall of the crater as a dark line, and the dust, which gives a little of the night back.
  vec2 q=vec2(atan(way.z,way.x)*14.,way.y*46.), cell=floor(q), at=fract(q)-.5; float own=fract(sin(dot(cell,vec2(127.1,311.7)))*43758.5453), wide=.05*exp2(min(blur,5.)), high=way.y-.045-.018*sin(way.x*9.+2.*way.z)-.010*sin(way.z*23.);
  vec3 sky=vec3(.0010,.0016,.0034)+vec3(.55,.70,1.)*step(.86,own)*(own-.85)*.9*exp(-dot(at,at)/(wide*wide))/(1.+400.*wide*wide);
  return mix(vec3(.0016,.0019,.0026)*(1.+2.*way.y),sky,smoothstep(-.004,.004,high));
}`;
