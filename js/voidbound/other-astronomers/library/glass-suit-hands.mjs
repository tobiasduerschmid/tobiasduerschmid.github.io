// The gloves of a suit and the lamp that one of them holds, for glass-suit-shape.mjs. A hand has its wrist at 0, z along the fingers, y out of its back and x to its right.
import { bones, kinds } from './glass-suit-kinds.mjs';
import { between, bevelled, straight, through, turn } from './glass-suit-surface.mjs';

/** The lamp is a torch. The middle of its handle is its origin, it points along z, and its front glass lies so far ahead. */
export const lampFront = .146;
/** Where the handle lies in the closed hand. It comes out of the hand beside the little finger, so the lamp points down from it. */
export const gripAt = [0, -.037, .096];
const { metal, glove:cloth, strap, lamp, ring, lens, tip, pad } = kinds;
const onSide = (side, stations) => stations.map(([x, ...rest]) => [side*x, ...rest]);

/** The cloth of a finger is drawn in softly over its joints, and its round tip is covered with rubber. */
const crease = (u, at, wide) => Math.exp(-(((u-at)/wide)**2)), ofFinger = ([first, second], cap) => u => (1+.06*Math.sin(Math.PI*Math.min(1, u*1.05))-.060*crease(u, first, .055)-.055*crease(u, second, .050)-.022*crease(u, first-.10, .030)-.022*crease(u, first+.09, .030))*(1+.012*between(cap-.01, cap+.01, u))*Math.sqrt(Math.max(.002, 1-Math.max(0, (u-.87)/.13)**2));
function finger({ sweep }, bone, stations, joints, cap) {
  const rows = 44, smooth = Array.from({ length:rows+1 }, (_, i) => through(stations, i/rows));
  sweep(smooth, u => u > cap ? tip : cloth, bone, { columns:18, fine:1, curve:straight, swell:ofFinger(joints, cap), hollow:() => .8 });
}
/** A hand in a glove, on the left with SIDE 1. HOLDS says whether it is closed around the handle of the lamp. */
export function glove(surface, bone, side, holds) {
  const { sweep } = surface, level = list => list.map(([z, w, h, y = 0]) => [0, y, z, w, h]);
  // The lock at the wrist: two rings and a small lever.
  sweep(bevelled(level([[-.060, .034], [-.059, .049], [-.048, .049], [-.047, .0455], [-.043, .0455], [-.042, .049], [-.030, .048], [-.029, .036]].map(([z, r]) => [z, r, r]))), metal, bone, { columns:40, curve:straight });
  sweep(onSide(side, bevelled([[.030, .036, -.0445, .003, .003], [.031, .0375, -.0445, .0065, .0035], [.020, .0465, -.0445, .0065, .0035], [.019, .047, -.0445, .003, .002]]), .001), metal, bone, { side:[0, 0, 1], square:4, columns:12, curve:straight });
  // The gauntlet, the palm, and the pads on its back.
  sweep(level([[-.034, .0405, .0385], [-.022, .0415, .0385], [-.006, .0385, .0335], [.010, .0365, .0290], [.030, .0410, .0260, -.001], [.055, .0460, .0245, -.002], [.078, .0475, .0220, -.003], [.096, .0450, .0175, -.004], [.108, .0370, .0100, -.006], [.112, .0100, .0030, -.007]]),
    cloth, bone, { square:2.7, columns:40, fine:5, swell:u => 1-.045*crease(u, .16, .022)-.040*crease(u, .24, .022)-.030*crease(u, .31, .02), hollow:() => .85 });
  sweep([[-.040, .0175, .084, .004, .003], [-.038, .0195, .084, .0115, .0055], [0, .0215, .086, .0125, .0065], [.038, .0195, .084, .0115, .0055], [.040, .0175, .084, .004, .003]], pad, bone, { side:[0, 0, 1], square:3, columns:18, fine:7, swell:u => 1-.22*(crease(u, .28, .022)+crease(u, .5, .022)+crease(u, .72, .022)) });
  sweep(bevelled(level([[.0300, .0405, .0255], [.0305, .0435, .0285], [.0495, .0475, .0275, -.0015], [.0500, .0445, .0245, -.0015]]), .0008), strap, bone, { square:2.8, columns:40, curve:straight });
  sweep(bevelled([[side*.012, .0255, .0400, .011, .0085], [side*.012, .0300, .0400, .011, .0085], [side*.012, .0302, .0400, .001, .001]], .001), metal, bone, { square:4, columns:16, curve:straight });

  const bent = holds ? [[0, 0, .088], [0, -.004, .122], [0, -.030, .140], [0, -.057, .126], [0, -.066, .098], [0, -.057, .084]] : [[0, 0, .088], [0, -.001, .120], [0, -.006, .148], [0, -.014, .172], [0, -.021, .188], [0, -.025, .196]];
  for (const [i, length] of [.92, 1, .97, .86].entries()) {
    const x = side*(.0365-.0243*i), thick = .0136-.0006*Math.abs(i-1.4), stations = bent.map(([, y, z]) => [x*(1+(holds ? -.06 : .15)*Math.max(0, (z-.088)/.06)), -.003+y*length, .086+(z-.086)*length, thick, thick]);
    finger(surface, bone, stations, holds ? [.30, .62] : [.34, .64], .80);
  }
  const thumb = holds ? [[.028, -.006, .014, .017, .016], [.048, -.018, .044, .0160, .0155], [.049, -.041, .073, .0142, .0142], [.033, -.062, .096, .0136, .0136], [.016, -.068, .106, .0130, .0130]]
    : [[.028, -.006, .014, .017, .016], [.054, -.011, .044, .0160, .0155], [.066, -.017, .076, .0142, .0142], [.069, -.022, .102, .0134, .0134], [.070, -.024, .113, .0130, .0130]];
  finger(surface, bone, onSide(side, thumb), [.40, .68], .82);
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
