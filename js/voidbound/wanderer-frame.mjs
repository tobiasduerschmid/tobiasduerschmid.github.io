// The construction drawings are measured at the dock's perspective.
// Convert once to a rigid frame for every camera, shadow, and attached light.
export const hullFrame = `
vec3 dockSpace(vec3 st) {
  float scale = 1842. / (2316.-st.x);
  float side = st.z * .70710678;
  return vec3(st.x-836.+side,470.5-st.y,1480.-side)*scale;
}

// Relative to the stern, in physical distances along the keel, down
// through the decks and out to starboard. This is a rigid change of basis.
vec3 keelSpace(vec3 st) {
  vec3 p = dockSpace(st)-dockSpace(vec3(470.,383.,0.));
  return vec3((p.x+p.z)*.70710678,-p.y,(p.x-p.z)*.70710678);
}
`;
