// The new moon of the ringed planet as it hangs in every window, and how far away we are ourselves. The moon is so far
// that it is a point of light, a little brighter than the stars around it. For orbitFarther and planetLeaving of
// planet.mjs; tellFarther of orbit-view.mjs hands over the uniforms.
/** Its place in the window of the bridge, 1600 x 900 with y up. */
const moonStands = [402, 747];
export const moonAfar = `
uniform float afar; // how many times farther away we are than the ship, 1 with her
uniform float moonShows;
// P is the place in the frame of the bridge, PIXEL the size of a pixel there.
vec3 withMoon(vec3 sky, vec2 p, float pixel) {
  float away = length(p-vec2(${moonStands.join('.,')}.)-vec2(23.*sin(time*.041),9.*sin(time*.064))), wide = max(1.05,.75*pixel);
  if (moonShows <= 0. || away > 20.*wide) return sky;
  vec3 light = vec3(1.,.90,.76)*(2.2*exp(-away*away/(wide*wide))+.05*exp(-away/(2.6*wide)));
  return 1.-(1.-sky)*exp(-moonShows*light);
}`;
