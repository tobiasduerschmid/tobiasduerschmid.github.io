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
vec3 keelTurn(vec3 p) { return vec3((p.x+p.z)*.70710678,-p.y,(p.x-p.z)*.70710678); }
vec3 keelOf(vec3 dock) { return keelTurn(dock-dockSpace(vec3(470.,383.,0.))); }
vec3 keelSpace(vec3 st) { return keelOf(dockSpace(st)); }
`;

// Parts that move. The number of the part is stored in front of the finish of
// its vertices, in steps of this size: 1 the dish, 2 the dome, then the arms of
// the rings, see ring-arms.mjs.
export const instrumentStep = 64;
export const instrumentPivots = [622,706], firstArm = 3;
/** Where the dish breaks off its mount, in the hull drawing. */
export const dishMount = [instrumentPivots[0],290,0];
/** Seconds between contact and the antenna coming loose. */
export const dishTorn = .32;

// The dish keeps Earth and the dome keeps its star while the ship turns below
// them. AGE counts the seconds since the strike. Its debris tears the dish off.
export const instrumentDrive = `
const float instrumentStep = ${instrumentStep}., dishTorn = ${dishTorn};
vec3 followSky(vec3 st, float instrument, float clock, float age) {
  if (instrument == 0.) return st;
  float pivot = instrument == 1. ? ${instrumentPivots[0]}. : ${instrumentPivots[1]}.;
  float angle = (instrument == 1. ? -.005 : .004)*clamp(clock,-30.,40.);
  vec2 arm = vec2(st.x-pivot,st.z);
  st = vec3(pivot+cos(angle)*arm.x-sin(angle)*arm.y,st.y,sin(angle)*arm.x+cos(angle)*arm.y);
  float adrift = age-dishTorn;
  if (instrument == 1. && adrift > 0.) {
    const vec3 mount = vec3(${dishMount.map(v => v+'.').join(',')});
    if (adrift > 20.) return mount;
    vec3 d = st-mount;
    float roll = 1.7*adrift, pitch = 1.1*adrift;
    d.xy = mat2(cos(roll),sin(roll),-sin(roll),cos(roll))*d.xy;
    d.yz = mat2(cos(pitch),sin(pitch),-sin(pitch),cos(pitch))*d.yz;
    st = mount+d+vec3(-62.,-66.,-30.)*adrift;
  }
  return st;
}
`;

// The same two steps for what is laid out before anything is drawn.
export function dockPoint([x,y,z]) {
  const scale = 1842/(2316-x), side = z*.70710678;
  return [(x-836+side)*scale, (470.5-y)*scale, (1480-side)*scale];
}
const stern = dockPoint([470,383,0]);
export function keelPoint(st) {
  const [x,y,z] = dockPoint(st).map((v,i) => v-stern[i]);
  return [(x+z)*.70710678, -y, (x-z)*.70710678];
}

// The ship in the fourth film is measured in metres from the stern:
// forward, UP, starboard. Invert the dock's perspective to put a point
// in that frame onto the original construction drawing. The distance
// along the keel determines the perspective scale at every station.
const sternScale = 1842/(2316-470);
export function drawingPoint([forward,up,starboard]) {
  const scale = sternScale + forward*Math.SQRT2/2960;
  return [2316-1842/scale,470.5-(up+87.5*sternScale)/scale,starboard/scale];
}

/** A normal at a point on the drawing, in the orbit camera's ship axes
 * (starboard, up, ahead). The drawing is foreshortened. Transforming a
 * radius as an ordinary direction would put the highlights off centre.
 * This is the inverse transpose of dockPoint, up to a common scale. */
export function deckNormal([x,y,z], [dx,dy,dz]) {
  const forward = ((2316-x)*dx+(470.5-y)*dy-z*dz)/(2960*.70710678);
  const length = Math.hypot(dz,dy,forward);
  return [dz/length,-dy/length,forward/length];
}
