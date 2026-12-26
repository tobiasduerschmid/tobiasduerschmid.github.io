// The star in its shell as a finished picture, which cathedral-sheet.mjs draws. Every camera far away reads it. It shows the
// whole ball, from the front. The half behind the star, REAR, is in it already.

/** The name of the picture among the textures and in the shaders. */
export const shellPicture = 'shellPicture';
/** How far the picture reaches, in radii of the shell: the arches stand out. */
export const sheetReach = 1.07;
/** Reads the picture. PLACE is on the disc of the shell, 1 at its edge. The colour is multiplied by the cover. */
export const shellLook = `
uniform sampler2D ${shellPicture};
vec4 shellAt(vec2 place, bool rear) {
  vec4 seen = texture(${shellPicture},.5+place/${(2*sheetReach).toFixed(3)});
  return !rear && dot(place,place) < ${(sheetReach*sheetReach).toFixed(4)} ? seen : vec4(0.);
}
/** The same for a lens that is out of focus: LEVEL says how coarse, 0 as fine as it is. */
vec4 shellBlurred(vec2 place, float level) {
  vec2 st = .5+place/${(2*sheetReach).toFixed(3)};
  return min(st.x,st.y) > 0. && max(st.x,st.y) < 1. ? textureLod(${shellPicture},st,level) : vec4(0.);
}`;
