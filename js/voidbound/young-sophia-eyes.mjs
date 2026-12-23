import { bindLid } from '../face-engine/lids.mjs';

// Both eyes of young Sophia, traced in wonder.webp (1672 x 941). Every line
// runs from the inner to the outer corner of its eye.
//   fold    lower border of the skin that hangs over the upper lid
//   roots   the brown line out of which the lashes grow
//   wet     inner edge of the upper lid's rim, where it glides on the eye
//   lower   edge of the lower lid
// Her fold comes down to the lashes, so an open eye shows no more of the
// lid than its rim. At the outer half of her right eye the roots of the
// lashes show as a brown fringe, which belongs to the lid.
const degrees = Math.PI/180;
const forward = [-.3171,-.387,.866];   // where her face looks

const traced = [{
  // Her right eye, far from the lens. The depths follow the fitted head.
  inner:[871.8,264,103], outer:[810.4,267,68],
  fold:[[872.2,263],[871.8,257.6],[870.4,250.8],[867.4,243.6],[863,236.6],[857.6,231.6],[851.6,228.6],
    [845.7,227.4],[840.4,227],[834.9,227.4],[830,229.6],[825.8,232.4],[822.6,235.6],[820,239],[817.9,242.4],
    [816,246.2],[814.4,250.2],[812.9,254.4],[811.5,258.8],[810.3,263],[809.6,267]],
  roots:[[871.7,263.2],[871.1,258],[869.6,251.5],[866.5,244.7],[862.2,238],[857,233.3],[851.4,230.4],
    [845.7,229.2],[840.7,229.1],[835.5,230.2],[831,232.2],[827,234.9],[823.2,238.6],[820,242.8],
    [817.4,247.4],[815.4,252.2],[813.6,257.4],[811.9,262.6],[810.4,267.2]],
  wet:[[869,263.5],[868.6,259],[866.3,252.5],[862.5,246.5],[858.5,241.8],[852,238.5],[846,237.4],
    [840,238.2],[835.5,240.3],[831.5,244],[828.5,249],[826.5,255],[825.6,259.6],[822,262],[815,265.4],[811,267.2]],
  lower:[[872.2,263.6],[869.3,264.3],[865,263.7],[860,262.9],[852.9,262.1],[845.7,261.6],[838.6,261.4],
    [830.7,261.8],[825,262],[820,262.8],[815.6,264.7],[809.6,267.6]],
},{
  // Her left eye, near the lens.
  inner:[959.6,271.8,139], outer:[1050.4,282,165],
  fold:[[959,271],[961.6,263],[966.8,254.4],[973.8,246.4],[980.6,241.4],[987.6,238.6],[993,237.9],
    [998.4,237.7],[1006.6,238.5],[1015,241.4],[1023.8,246.4],[1031.4,252.6],[1038.2,259.4],[1043.8,265.6],
    [1048,271.6],[1050.5,277],[1051,281.6]],
  roots:[[959.6,271.6],[962.6,264],[968,256],[975,248.2],[981.7,243.2],[988,240.4],[993,239.6],
    [998.2,239.4],[1006,240.2],[1014,243.1],[1022.5,248],[1030,254.1],[1036.7,260.9],[1042,267],
    [1046.4,273],[1049.2,278],[1050,281.8]],
  wet:[[963,272],[967,268.5],[971.7,263],[976.7,255.5],[982,250.6],[988,248.2],[993,247.5],[1001,247.8],
    [1005.5,249.7],[1010,252.7],[1018,258.3],[1025,265],[1030,271.2],[1034,276],[1042,280],[1049,282]],
  lower:[[959,272.6],[965,271.7],[970,271.4],[976.7,271.6],[985,271.8],[993,272.2],[1001.7,273],
    [1010,273.8],[1018,274.5],[1026.7,275.4],[1034,277],[1042,279.6],[1051,282.8]],
}];

// The angles at which the edges of the open lid stand above her line of
// sight, and the turn that lays the lash line on the lower lid. The traced
// lines agree with a stiff lid: turned this far, the painted lash line comes to
// lie on the painted lower lid within a pixel.
const pose = { open:31*degrees, foldAngle:35*degrees, wetAngle:30*degrees };
export const shutTurn = -46.5*degrees;
// What an open eye shows of a lid behind its lash line, as an angle, and how
// many pixels lie between the axis of a lid and its edge.
export const shownAngle = pose.foldAngle-pose.open;
export const lidRadius = 42;

// The plate of a lid is stiff, but its edge gives way as it comes to lie on the
// lower lid. The share of the common turn that each place of the edge makes,
// as a square function of the place, from the inner (0) to the outer corner (1).
// The fourth number adds to it in the corners, where the edge is close to its
// axis and has to turn further for the same way.
export const givesWay = [[1.152,-.362,.494,.065],[1.063,-.017,-.16,.448]];

export const eyes = traced;
export const lids = columns => traced.map(eye => bindLid({ ...eye,...pose,forward },columns));

// The height of a traced line at x. All lines are functions of x.
export function heightAt(line, x) {
  const step = line[0][0] < line.at(-1)[0] ? 1 : -1;
  let i = 1;
  while (i < line.length-1 && (line[i][0]-x)*step < 0) i++;
  const [x0,y0] = line[i-1], [x1,y1] = line[i];
  return y0+(y1-y0)*Math.max(0,Math.min(1,(x-x0)/(x1-x0)));
}
