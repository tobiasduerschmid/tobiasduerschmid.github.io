import { pioneerCamera } from './first-flight.mjs';

// The rescue ship holds station alongside the unpowered Pioneer. A slow relative
// orbit bounds the apparent drift, including during a long bridge interview.
export function wreckPose(seconds) {
  const orbit = seconds * .086;
  const along = Math.sin(orbit);
  const radial = Math.cos(orbit);
  return {
    x: (977 + 41*along) / 1600,
    y: (212 - 8*along + 4*radial) / 900,
    range: .94 + .023*radial,
    yaw: .367 - .053*radial,
    elevation: .334 + .014*along,
    bank: -.068 + .086*along,
    collapse: 1,
    boost: 0,
  };
}

// Local hardpoints on the port radiator, the lower service gallery and the
// forward armor. These positions drive both the scorched material and gas.
export const ruptures = [
  [-22.7,-3.8,-6.1], [-26.8,-4.8,-5.6], [23.4,-2.56,-4.95],
];
export const distressMast = [1 + .16*7.1, 5.6 + 7.1, 0];

// The same right-handed rotations and off-axis perspective divide as the
// hull vertex program. Return coordinates on the 1600 × 900 instrument glass.
export function wreckProjector(pose) {
  const { x, y, range, bank, yaw, elevation } = pose;
  const roll = Math.cos(bank), tilt = Math.sin(bank);
  const turn = Math.cos(yaw), away = Math.sin(yaw);
  const east = Math.cos(elevation), climb = Math.sin(elevation);
  const sight = 100*pioneerCamera.depth/pioneerCamera.width;
  const bearingX = (x-.5)*sight;
  const bearingY = (.5-y)*sight*9/16;
  return ([length, up, side]) => {
    const raised = up*roll - side*tilt;
    const starboard = up*tilt + side*roll;
    const forward = length*turn - starboard*away;
    const depth = length*away + starboard*turn;
    const offsetX = forward*east - raised*climb - depth*bearingX;
    const offsetY = forward*climb + raised*east - depth*bearingY;
    const w = 1 + pioneerCamera.depth*depth/range;
    const scale = 16*pioneerCamera.width/(range*w);
    return { x: 1600*x + scale*offsetX, y: 900*y - scale*offsetY, z: depth/(126*w), scale };
  };
}

// The same shell after the failed crossing. Carbon settles in the seams,
// exposing scorched copper along the damaged radiators. All three burn
// masks are evaluated in hull coordinates, independent of camera position.
export const wreckMaterial = `
uniform bool damaged;
uniform vec3 ruptures[3];

vec3 scorched(vec3 hull, vec3 albedo, float seams, float grit, float rim, float shadow) {
  vec3 nearTear = (model-ruptures[0])*vec3(.51,1.,.91);
  vec3 lower = (model-ruptures[1])*vec3(.8,1.2,.92);
  vec3 upper = (model-ruptures[2])*vec3(.49,.87,1.);
  float dist = min(length(nearTear),min(length(lower),length(upper)));
  float rough = texture(alloy,model.xy*.089+model.z*.041).g;
  float grain = .7*rough + .71*grit + .52*seams;
  float charred = 1.-smoothstep(.13,4.65,dist+grain*1.59-2.13);
  float scorch = max(charred, .73*(1.-smoothstep(1.6,9.,dist+grain*2.34)));
  float ember = (1.-smoothstep(.1,2.31,dist+rough*.84-.46)) *
     (.13+.87*smoothstep(.43,.61,seams+grit*.36));
  float soot = .41*(1.-smoothstep(-48.,-28.,model.x)) + .16*rough;
  vec3 ash = vec3(.028,.026,.031) + .11*albedo;
  vec3 copper = vec3(.37,.13,.041)*max(0.,scorch-charred)*grain;
  vec3 armor = mix(hull * vec3(1.13,.86,.83), ash, min(.95,soot+.82*scorch));
  vec3 heat = vec3(1.,.192,.054)*ember*(.58+.19*sin(2.73*time+model.x*.5));
  // Atmosphere below and the grazing orange light beyond the prow.
  armor += vec3(.073,.145,.26)*max(0.,-eye.y*.106)*(.14+.51*rim);
  armor += vec3(1.,.29,.092)*rim*shadow*.45;
  if (surface.x == 4.) {
    float powered = step(-5.,model.x)*step(.43,grit);
    armor = vec3(.013,.016,.022) + vec3(.81,.35,.096)*powered*surface.y;
  }
  if (surface.x == 5.) armor *= vec3(.23,.29,.38);
  return armor + .24*copper + heat;
}
`;
