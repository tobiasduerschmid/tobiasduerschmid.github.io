import { uniformLocation } from './shader-program.mjs';
import { earthMap, earthMaps, earthViews, mapColours, sheetBends, skyRadius, surfacePoint, viewRotation } from './earth-views.mjs';

// Every shader that draws Earth uses this geometry: a ray from the camera
// meets a sphere, whichever view the table asks for.
export const earthGlobe = `
uniform mat3 earthRotation;
uniform float earthDistance;
// The table's numbers for the light and the weather of this view.
uniform float earthExposure;
uniform float cityStrength;
uniform float cloudCover;
uniform vec2 cloudShift;
vec3 viewRay(vec2 q) { return normalize(vec3(q/sqrt(earthDistance*earthDistance-1.),-1.)); }
// The view's own meridian. Longitudes run on from it in both directions, so
// the seam of the map and of the weather stays behind the globe.
uniform float earthMeridian;
// The part of the maps in memory: its south-west corner and size, in turns.
uniform vec4 earthRegion;
// Point on a sphere of this radius. The disc's edge is at length 1.
vec3 surfacePoint(vec2 q,float radius) {
  float slope = 1./(earthDistance*earthDistance-1.), spread = dot(q,q)*slope;
  float depth = (earthDistance*spread+sqrt(max(.00001,radius*radius*(1.+spread)-spread*earthDistance*earthDistance)))/(1.+spread);
  return vec3(q*(earthDistance-depth)*sqrt(slope),depth)/radius;
}
// A view may show more of the globe around its place than a true one could.
uniform vec3 earthCentre;
uniform float earthField;
vec3 widen(vec3 point,float factor) {
  if (factor==1.) return point;
  float along = dot(earthCentre,point), spread = (1.-along)*factor*factor;
  return (2.*factor*(point-earthCentre*along)+earthCentre*(1.+along-spread))/(1.+along+spread);
}
vec3 globePoint(vec2 q,float radius) { return widen(surfacePoint(q,radius),earthField); }
// And back: the spot of the disc at which a point of the ground is seen.
vec2 discSpot(vec3 point) {
  vec3 p = widen(point,1./earthField);
  return p.xy*sqrt(earthDistance*earthDistance-1.)/(earthDistance-p.z);
}
// Direction to the Sun for the ground, when it stands over this spot of the disc.
vec3 sunOver(vec2 q) {
  vec3 ray = viewRay(q);
  if (earthField==1.) return ray;
  vec3 edge = surfacePoint(.99999*normalize(q),1.);
  vec3 horizon = widen(edge,earthField);
  vec3 beyond = widen(normalize(edge+.01*ray),earthField);
  vec3 away = normalize(beyond-horizon*dot(beyond,horizon));
  return normalize(away+horizon*dot(edge,ray));
}
// Longitude and latitude from 0 to 1, as on a map of the whole Earth.
vec2 geography(vec3 point,float turns) {
  vec3 p = earthRotation*point;
  float east = atan(p.x,p.z)*.15915494-earthMeridian;
  return vec2(.5+earthMeridian+east-floor(east+.5)+turns,.5+.31830989*asin(clamp(p.y,-1.,1.)));
}
vec2 onMap(vec2 place) { return (place-earthRegion.xy)/earthRegion.zw; }
// A map blurred over this many of its texels, and never sharper than the
// picture can show.
vec3 spread(sampler2D map,vec2 at,float texels) {
  vec2 size = vec2(textureSize(map,0));
  vec2 across = dFdx(at)*size, down = dFdy(at)*size;
  return textureLod(map,at,log2(max(max(1.,texels),2.*sqrt(max(dot(across,across),dot(down,down)))))).rgb;
}
${mapColours}
`;

/** The sheet of an orbit view: where a spot of the disc lies on it, and back. */
export const earthSheet = `
uniform vec4 sheetTurn;
uniform vec4 sheetDepth;
float bent(vec4 side,float x) {
  return x < side.y ? side.w*(x-side.x)/max(1e-5,side.y-side.x) : side.w+(1.-side.w)*(x-side.y)/(side.z-side.y);
}
float unbent(vec4 side,float t) {
  return t < side.w ? mix(side.x,side.y,t/side.w) : mix(side.y,side.z,(t-side.w)/(1.-side.w));
}
vec2 onSheet(vec2 q) { return vec2(bent(sheetTurn,atan(q.x,q.y)),bent(sheetDepth,length(q))); }
vec2 sheetSpot(vec2 at) {
  float turn = unbent(sheetTurn,at.x);
  return unbent(sheetDepth,at.y)*vec2(sin(turn),cos(turn));
}
`;

/** Point the current program's camera at a view of the table. */
export function aimAtEarth(gl, pass, name) {
  const view = earthViews[name];
  const { region: { west, south, east, north } } = earthMap(earthMaps(name)[0]);
  const at = name => uniformLocation(gl, pass, name);
  gl.uniformMatrix3fv(at('earthRotation'), true, viewRotation(view).flat());
  gl.uniform1f(at('earthDistance'), view.distance);
  gl.uniform1f(at('earthMeridian'), view.place[1] / 360);
  gl.uniform4f(at('earthRegion'), (west + 180) / 360, (south + 90) / 180, (east - west) / 360, (north - south) / 180);
  gl.uniform3f(at('earthCentre'), ...surfacePoint(view.at, view.distance));
  gl.uniform1f(at('earthField'), view.field ?? 1);
  if (view.window) {
    const { turn, depth } = sheetBends(view.window);
    gl.uniform4f(at('sheetTurn'), ...turn);
    gl.uniform4f(at('sheetDepth'), ...depth);
  }
  if (view.exposure) gl.uniform1f(at('earthExposure'), view.exposure);
  if (view.gold) {
    gl.uniform2f(at('goldTowards'), ...view.gold.towards);
    gl.uniform3f(at('goldReach'), ...view.gold.reach, view.gold.bend);
  }
  gl.uniform1f(at('cityStrength'), view.cities);
  gl.uniform1f(at('cloudCover'), view.clouds.cover);
  gl.uniform2f(at('cloudShift'), ...view.clouds.shift);
  if (view.size) gl.uniform1f(at('earthRadius'), skyRadius(view));
  if (view.sun) gl.uniform3f(at('earthSun'), ...view.sun);
}
