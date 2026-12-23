import {FRAGMENT_HEADER, HEADER} from '../../shaders.mjs';

const BOXES = `
const vec4 CRAFT = vec4(200., 100., 3440., 1380.);
const vec4 BEHIND_DISH = vec4(1880., 540., 2560., 1010.);
const vec4 REFLECTION = vec4(80., 60., 3440., 1288.);
`;

/** Mars and the sky. The planet turns under us; the atmosphere stays with the horizon. */
export const BACKGROUND = `${FRAGMENT_HEADER}${BOXES}
uniform sampler2D uSky, uHalo, uHaze, uLight;
uniform mat3 uGround;    // from where ground is now to where it was painted
uniform vec3 uNadir;
uniform vec2 uOrbit;     // distance from the planet's centre, lens
in vec2 vPoint;
out vec4 color;

vec3 withoutCraft(vec2 p) {
  vec3 seen = painting(p);
  float inside = within(p, CRAFT, 2.);
  return inside > 0. ? mix(seen, plate(uSky, p, CRAFT), inside * matte(uHalo, p, CRAFT).b) : seen;
}
/* How thick the air looks over ground this far below the horizon. */
vec3 haze(vec2 p, float below) { return texture(uHaze, vec2(p.x / PAINTING.x, ((below + 32.) / 4. + .5) / 96.)).rgb; }

/* The painting grows darker towards the bottom. That belongs to the picture, not to the ground passing through it. */
vec3 frameLight(vec2 p) { return texture(uLight, p / PAINTING).rgb; }

/* Follow each pixel to the ground, and the ground back to where it was painted. */
void main() {
  vec3 ray = normalize(vec3((vPoint - PAINTING * .5) / uOrbit.y, 1.));
  float along = uOrbit.x * dot(ray, uNadir);
  float reach = along * along - (uOrbit.x * uOrbit.x - 1.);
  if (along <= 0. || reach <= 0.) { color = vec4(withoutCraft(vPoint), 1.); return; }
  vec3 centre = uOrbit.x * uNadir;
  vec3 ground = uGround * ((along - sqrt(reach)) * ray - centre);
  // Ground from beyond the painted horizon borrows the horizon itself.
  float up = -dot(ground, uNadir), edge = 1. / uOrbit.x + 1e-5;
  if (up < edge) ground = -uNadir * edge + normalize(ground + uNadir * up) * sqrt(1. - edge * edge);
  vec3 painted = ground + centre;
  vec2 from = painted.xy / painted.z * uOrbit.y + PAINTING * .5;
  float horizon = asin(1. / uOrbit.x);
  float below = (horizon - acos(dot(ray, uNadir))) * uOrbit.y;
  float was = (horizon - acos(dot(normalize(painted), uNadir))) * uOrbit.y;
  // Ground that comes nearer sheds its haze and takes on the light of its new place.
  vec3 veil = haze(vPoint, below) / max(haze(from, was), vec3(.02));
  vec3 light = frameLight(vPoint) / max(frameLight(from), vec3(.02));
  color = vec4(withoutCraft(from) * clamp(mix(veil, light, smoothstep(50., 150., below)), .5, 2.), 1.);
}`;

export const STAR_VERTEX = `${HEADER}
layout(location = 0) in vec2 aSky;      // where the star stands at rest
layout(location = 1) in vec2 aPicture;  // the painted star it looks like
layout(location = 2) in vec3 aCorner;   // offset, and whether to paint the star or clear its old place
uniform mat3 uSpin; uniform float uLens; uniform vec3 uNadir; uniform float uHorizon;
out vec2 vPicture; out vec2 vCorner; out float vPaint; out float vClear;
void main() {
  vec2 centre = vec2(1920., 1080.);
  vec3 ray = uSpin * normalize(vec3((aSky - centre) / uLens, 1.));
  vec2 place = mix(aSky, ray.xy / ray.z * uLens + centre, aCorner.z);
  vPicture = aPicture + aCorner.xy; vCorner = aCorner.xy; vPaint = aCorner.z;
  vClear = smoothstep(.012, .05, acos(dot(ray, uNadir)) - uHorizon);   // stars fade into the thick air
  gl_Position = vec4((place + aCorner.xy) * uView.xy + uView.zw, 0., 1.);
}`;

export const STAR_FRAGMENT = `${FRAGMENT_HEADER}
in vec2 vPicture; in vec2 vCorner; in float vPaint; in float vClear;
out vec4 color;
void main() {
  float disc = 1. - smoothstep(9., 14., length(vCorner));
  vec3 sky = painting(vPicture + vec2(26., -7.));
  color = vPaint > .5 ? vec4(max(painting(vPicture) - sky, 0.) * disc * vClear, 0.) : vec4(sky * disc, disc);
}`;

/** Any part of the craft: turned by its joint, then with the whole craft, then seen through the painting's lens. */
export const PART_VERTEX = `${HEADER}
layout(location = 0) in vec3 aSpace;    // position in space at rest
layout(location = 1) in float aHold;    // how firmly the point follows its joint
layout(location = 2) in vec2 aRest;     // the painted pixel it carries
layout(location = 3) in vec2 aFace;     // its place on the part's own surface
layout(location = 4) in vec3 aNormal;
uniform vec3 uPivot, uAxis, uSecondAxis; uniform vec2 uAngles;
uniform mat3 uCraft; uniform vec3 uCraftPivot, uDrift, uLens;
out vec2 vRest; centroid out vec2 vFace; centroid out vec3 vLight;
vec3 turn(vec3 p, vec3 axis, float angle) {
  return p * cos(angle) + cross(axis, p) * sin(angle) + axis * dot(axis, p) * (1. - cos(angle));
}
/* How the painted light falls on white metal, fitted to the painting: a colour that varies with where it faces. */
vec3 paintedLight(vec3 n) { return vec3(.8002, .651, .4975) + mat3(.3026, .2016, .0927, -.3333, -.2555, -.1487, -.7225, -.5623, -.3333) * n; }
void main() {
  vRest = aRest; vFace = aFace; vLight = vec3(1.);
  vec3 place = uPivot + turn(turn(aSpace - uPivot, uAxis, uAngles.x * aHold), uSecondAxis, uAngles.y * aHold);
  place = uCraftPivot + uCraft * (place - uCraftPivot) + uDrift;
  if (dot(aNormal, aNormal) > 0.) {
    vec3 normal = uCraft * turn(turn(aNormal, uAxis, uAngles.x), uSecondAxis, uAngles.y);
    vLight = clamp(max(paintedLight(normal), .12) / max(paintedLight(aNormal), .12), .75, 1.3);
  }
  float near = 1. - place.z / uLens.z;
  vec2 seen = uLens.xy + (place.xy - uLens.xy) / near;
  gl_Position = vec4((seen * uView.xy + uView.zw) * near, 0., near);
}`;

/** Parts that keep their painted pixels, and the glow painted around the craft against the sky. */
export const PAINTED_FRAGMENT = `${FRAGMENT_HEADER}${BOXES}
uniform sampler2D uMatte, uSky, uHalo, uGlow, uBody;
uniform int uPart;             // the channel of the matte that cuts it out, or -1 for glow alone
uniform ivec2 uOwn;            // the patches of glow it carries: first and last owner
uniform float uGlowing;
in vec2 vRest; centroid in vec2 vFace; centroid in vec3 vLight;
out vec4 color;

/* Crinkled foil flashes here and there as the light finds other folds. */
vec3 foil(vec3 paint) {
  float gold = smoothstep(.55, .75, 1. - paint.b / max(paint.r, .05)) * smoothstep(.5, .95, paint.r);
  float light = fbm(vRest / 46. + vec2(uTime * .11, -uTime * .07)) - .47;
  return paint * (1. + gold * light * 1.1 * min(1., uTime / 3.));
}

void main() {
  vec3 painted = painting(vRest), paint = painted;
  float cover = uPart >= 0 ? matte(uMatte, vRest, CRAFT)[uPart] : 0.;
  // The body plate holds what the dish and its cable hide.
  if (uPart == 1) paint = foil(mix(paint, plate(uBody, vRest, BEHIND_DISH), within(vRest, BEHIND_DISH, 20.)));
  // Around the body and the cable the glow is the painting's own; around redrawn parts it is smooth, without their old outlines.
  vec4 halo = texelFetch(uHalo, ivec2(boxed(vRest, CRAFT) * vec2(textureSize(uHalo, 0))), 0);
  int owner = int(halo.g * 255. / 36. + .5);
  vec3 aura = vec3(0.);
  if (owner >= uOwn.x && owner <= uOwn.y && within(vRest, CRAFT, 1.) > 0.) {
    bool keepsPaint = owner == 1 || owner == 3;
    aura = keepsPaint ? max(painted - plate(uSky, vRest, CRAFT), 0.) * halo.r : matte(uGlow, vRest, CRAFT);
  }
  color = vec4(paint * cover + aura * uGlowing * (1. - cover), cover);
}`;

/** Turned metal, coloured from its unwrapped surface. */
export const TURNED_FRAGMENT = `${FRAGMENT_HEADER}
uniform sampler2D uSurfaces;
uniform vec4 uSurface; uniform vec2 uSurfaceSize;
in vec2 vRest; centroid in vec2 vFace; centroid in vec3 vLight;
out vec4 color;
void main() {
  // A margin keeps neighbouring surfaces out of the coarser mip levels.
  const vec2 MARGIN = vec2(8., 4.);
  vec2 at = uSurface.xy + MARGIN + clamp(vFace, 0., 1.) * (uSurface.zw - 2. * MARGIN);
  color = vec4(texture(uSurfaces, at / uSurfaceSize, -.6).rgb * vLight, 1.);
}`;

/** The inside of the dish, seen face on. */
export const BOWL_FRAGMENT = `${FRAGMENT_HEADER}
uniform sampler2D uBowl;
in vec2 vRest; centroid in vec2 vFace; centroid in vec3 vLight;
out vec4 color;
void main() {
  color = vec4(texture(uBowl, vFace * .5 + .5, -.6).rgb * vLight, 1.);
}`;

/**
 * A solar panel. The sun's reflection slides over its cells as it turns. Each cell is mounted by hand and faces a
 * hair differently, so the reflection breaks into facets.
 */
export const PANEL_FRAGMENT = `${FRAGMENT_HEADER}${BOXES}
uniform sampler2D uPanel, uGlint;
uniform vec2 uGlintShift; uniform vec3 uTint;
in vec2 vRest; centroid in vec2 vFace; centroid in vec3 vLight;
out vec4 color;
void main() {
  vec2 edge = min(vFace, 1. - vFace) / max(fwidth(vFace), 1e-5) + .5;
  float cover = clamp(min(edge.x, edge.y), 0., 1.);
  vec3 cells = texture(uPanel, vFace, -.6).rgb;
  vec2 cell = floor(vFace * 8.) + floor(vRest.x / 640.) * 9.;
  vec2 mounted = hash2(cell);
  vec2 from = vRest + uGlintShift + (mounted - .5) * vec2(30., 34.);
  vec3 sun = matte(uGlint, from, REFLECTION) * (.72 + .5 * hash(cell + 3.7));
  float line = dot(cells, vec3(.4, .4, .2));
  color = vec4(cells * uTint + sun * (.8 + line * 1.2), 1.) * cover;
}`;
