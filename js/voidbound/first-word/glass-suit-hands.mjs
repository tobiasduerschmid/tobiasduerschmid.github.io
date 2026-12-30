// What a suit has at its hands, for glass-suit-shape.mjs: the locks of the gloves, and the lamp that one of them holds. A hand has its wrist at 0, z along the fingers, y out of its back and x to its right.
import { bones, kinds } from './glass-suit-kinds.mjs';
import { between, bevelled, straight, turn } from './glass-suit-surface.mjs';

/** The lamp is a torch. The middle of its handle is its origin, it points along z, and its front glass lies so far ahead. */
export const lampFront = .146;
// The detailed archive lamp is mounted at three quarters of model size.
// Its glass, light and the first visible gas in the beam must agree.
export const lampSize = .75, glassAhead = lampFront*lampSize, lampGlass = .022;
/** Where the handle lies in the closed hand. It comes out of the hand beside the little finger, so the lamp points down from it. */
export const gripAt = [0, -.037, .096];
const { metal, strap, lamp, ring, lens } = kinds;
const onSide = (side, stations) => stations.map(([x, ...rest]) => [side*x, ...rest]);

/** The lock at the wrist, on the left with SIDE 1: two rings and a small lever. */
export function wristLock({ sweep }, bone, side) {
  sweep(bevelled([[-.060, .034], [-.059, .049], [-.048, .049], [-.047, .0455], [-.043, .0455], [-.042, .049], [-.030, .048], [-.029, .036]].map(([z, r]) => [0, 0, z, r, r])), metal, bone, { columns:40, curve:straight });
  sweep(onSide(side, bevelled([[.030, .036, -.0445, .003, .003], [.031, .0375, -.0445, .0065, .0035], [.020, .0465, -.0445, .0065, .0035], [.019, .047, -.0445, .003, .002]], .001)), metal, bone, { side:[0, 0, 1], square:4, columns:12, curve:straight });
}
/** A torch that has been used every day: a knurled handle, ribs that cool the head, a rim with notches, and a cord to the wrist, because here nobody may drop anything. */
export function torch({ sweep, grid }) {
  const part = (stations, kind, columns = 48) => sweep(bevelled(stations.map(([z, r]) => [0, 0, z, r, r]), .0006), kind, bones.lamp, { columns, curve:straight });
  part([[-.094, .003], [-.0935, .0165], [-.088, .0205], [-.076, .0205], [-.074, .0165], [-.0705, .0165], [-.069, .0182], [.045, .0182], [.0465, .0165], [.0495, .0165], [.052, .0215], [.058, .034], [.062, .0375], [.0665, .0375], [.0675, .0325], [.0705, .0325], [.0715, .0385], [.076, .0385], [.077, .0335], [.080, .0335], [.081, .0395], [.0855, .0395], [.0865, .0345], [.0895, .0345], [.0905, .0405], [.0945, .0415], [.096, .0435]], lamp);
  part([[.0955, .0435], [.0965, .0452], [.1165, .0452], [.1175, .0435]], ring);
  // The rim stands before the glass, with six notches in it, so that one sees whether it is on when it lies on its face.
  const rim = [[.1165, .0435], [.1185, .0478], [.1225, .0490], [.1430, .0490], [.1460, .0474], [.1460, .0432], [.1420, .0416], [.1375, .0412]];
  grid(rim.length*3, 96, (u, v) => {
    const [z, r] = straight(rim, u), notch = between(.60, .72, Math.cos(turn*v*6))*between(.1385, .1415, z); return [r*Math.cos(turn*v), r*Math.sin(turn*v), z-.0042*notch];
  }, () => [lamp, bones.lamp, 0, 1]);
  part([[.1375, .0415], [.1378, .028], [.1380, .001]], lens);
  // The switch, under the thumb.
  sweep(bevelled([[0, .0165, .030, .0065, .0085], [0, .0212, .030, .0062, .0082], [0, .0216, .030, .0045, .0062], [0, .0217, .030, .0004, .0004]], .0006), strap, bones.lamp, { columns:20, curve:straight });
  sweep([[0, .006, -.0925, .0011, .0011], [-.004, .014, -.108, .0011, .0011], [-.022, .030, -.118, .0011, .0011], [-.052, .052, -.108, .0011, .0011], [-.088, .070, -.074, .0011, .0011], [-.118, .078, -.034, .0011, .0011], [-.136, .072, -.010, .0011, .0011]], strap, bones.lamp, { side:[0, 1, 0], columns:8, fine:9 });
}
