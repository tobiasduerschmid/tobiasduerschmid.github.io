import {ROOM_LIGHT, TABLE_LIGHT} from './light.mjs';

/** Everything inside the window: the room as one surface, and in front of it the things on the table, each in one piece. */
export const ROOM = `${ROOM_LIGHT}${TABLE_LIGHT}
uniform sampler2D uWall;           // the wall behind the plant's leaves and stems
uniform sampler2D uBehind;         // what the things on the table hide, as far as the camera uncovers it
uniform sampler2D uThings;         // red: tablet, green: mug, blue: bowl
const vec4 PLANT = vec4(0., 0., 720., 1090.);
const vec4 THINGS = vec4(180., 900., 3460., 1980.);
const vec4 COFFEE = vec4(2780., 1110., 3150., 1200.);

/* Lay a plate over what is seen, as far as its own transparency lets it cover. */
vec3 covered(vec3 seen, sampler2D plateImage, vec2 p, vec4 box, float shown) {
  vec4 hidden = sharpWithAlpha(plateImage, boxed(p, box), box.zw - box.xy);
  return mix(seen, hidden.rgb, hidden.a * shown);
}

vec3 room(vec2 p) {
  vec3 seen = painting(p);
  if (inside(p, PLANT)) seen = covered(seen, uWall, p, PLANT, 1.);
  if (inside(p, THINGS)) seen = covered(seen, uBehind, p, THINGS, underWay());
  return seen * roomLight(p);
}

/* The things on the table, nearest first, and how much they cover. Each is as near as the place where it stands, so it
   keeps its shape and its shadow stays with it. */
vec4 thingsOnTable(vec2 seen) {
  vec2 p = paintedAt(seen, BOWL_NEAR);
  float bowl = matte(uThings, p, THINGS).b;
  vec4 things = vec4(0.);
  if (bowl > 0.) things = vec4(painting(p) * sunlitTint(roomSun(p)), 1.) * bowl;
  if (bowl >= 1.) return things;
  p = paintedAt(seen, MUG_NEAR);
  float mug = matte(uThings, p, THINGS).g * (1. - things.a);
  if (mug > 0.) things += vec4((inside(p, COFFEE) ? coffee(p) : painting(p)) * sunlitTint(roomSun(p)), 1.) * mug;
  p = tabletAt(seen);
  float tablet = matte(uThings, p, THINGS).r * (1. - things.a);
  if (tablet > 0.) things += vec4(painting(p), 1.) * tablet;    // it has its own light
  return things;
}
`;
