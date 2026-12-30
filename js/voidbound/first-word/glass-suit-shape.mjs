// Somebody in a spacesuit, as a surface of triangles in metres. x is to the right hand, y up and z ahead. The torso is a hard shell with rings at which the soft arms and legs are locked in, as
// in suits that are made for walking on a moon. Hard parts hang on one bone each, and arms and legs are cloth around a bent line. The poses come from glass-suit-pose.mjs.
import { bevelled, between, createSurface, numbersOfAVertex, straight, through, turn } from './glass-suit-surface.mjs';
import { torch, wristLock } from './glass-suit-hands.mjs';
import { clothGrid, fallenOn, inMetres } from './glass-suit-model.mjs';

export { numbersOfAVertex };
export { gripAt, lampFront } from './glass-suit-hands.mjs';
export { kinds } from './glass-suit-kinds.mjs';
import { bones, kinds, sleeves } from './glass-suit-kinds.mjs';
export { bones, sleeves };

/** The helmet is an ellipsoid with a visor let into its front. */
export const helmet = { middle:[0, .128, .004], radii:[.134, .148, .150] };
export const visor = { wide:1.16, tall:.70, tilt:-.06, frame:1.12 };
/** The hips are the origin of the trunk, and it bends at the waist. */
export const waist = .10;
/** Where the arms and legs are joined to the trunk, on the right side. */
export const shoulderAt = [.174, .420, -.006], hipAt = [.098, -.030, 0];
/** Where the rings sit at which the sleeves are locked in: so many metres down the arm and the leg. */
export const lockedAt = { arm:.050, leg:.092 };

const { shell, cloth, metal, helmet:head, pack, boot, sole, strap, panel, pad } = kinds;
/** Mirrors stations or points to the other side of the body. */
const onSide = (side, stations) => stations.map(([x, ...rest]) => [side*x, ...rest]);
/** Sections that lie level, one above the other: [height, half the width, half the depth, how far ahead, how far to the right]. */
const upright = stations => stations.map(([y, w, d, z = 0, x = 0]) => [x, y, z, w, d]);

/** A ball in which an arm or a leg turns, as part of the shell around it. */
const ball = ({ sweep }, bone, [x, y, z], r) => sweep(Array.from({ length:15 }, (_, i) => { const a = Math.PI*(i/14-.5), wide = Math.max(.001, r*Math.cos(a)); return [x, y+r*Math.sin(a), z, wide, wide]; }), shell, bone, { columns:36, fine:1, curve:straight });
/** How much a place so high on the hips follows the chest when somebody bows. */
const bowsWith = y => between(.05, .17, y);
/** The belt. The cloth under it was made in Blender, see suitedHips. */
function belt({ sweep }) {
  const { hips } = bones, follows = ([, y]) => bowsWith(y);
  // A belt with a buckle.
  sweep(bevelled(upright([[.052, .150, .109], [.053, .161, .119], [.084, .160, .118], [.085, .149, .108]])), strap, hips, { square:2.3, columns:48, curve:straight, bend:follows });
  sweep(bevelled([[0, .0685, .112, .020, .012], [0, .0685, .124, .024, .017], [0, .0685, .128, .022, .015], [0, .0685, .1282, .002, .002]]), metal, hips, { square:5, columns:24, curve:straight, bend:() => follows([0, .0685]) });
}
/** The hard upper part, with a broad ring at its lower edge and one around the neck. */
function chest(surface) {
  const { chest } = bones, { sweep } = surface;
  for (const side of [-1, 1]) ball(surface, chest, [side*shoulderAt[0], shoulderAt[1], shoulderAt[2]], .0765);
  sweep(bevelled(upright([[.176, .146, .104], [.178, .162, .120], [.187, .164, .122], [.189, .159, .117], [.196, .159, .117], [.198, .163, .121], [.206, .162, .120], [.208, .150, .110]])), metal, chest, { square:2.4, columns:48, curve:straight });
  sweep(upright([[.200, .150, .110], [.210, .162, .121], [.26, .172, .130, -.002], [.32, .180, .136, -.005], [.38, .184, .136, -.008], [.425, .178, .128, -.010], [.462, .156, .114, -.011], [.492, .122, .106, -.007], [.507, .100, .098, -.003]]),
    shell, chest, { square:2.6, columns:56, fine:5, hollow:([, y, z]) => 1-.35*between(.06, .12, -z)*between(.5, .4, y) });
  // The ring at the neck has two halves with a gap between them, and its lock sits in front. Between the ring and the helmet one looks into the dark.
  sweep(bevelled(upright([[.488, .110, .108], [.489, .124, .122], [.501, .124, .122], [.502, .119, .117], [.506, .119, .117], [.507, .124, .122], [.520, .123, .121], [.522, .110, .108]])), metal, chest, { columns:56, curve:straight, hollow:([x, , z]) => Math.hypot(x, z) < .113 ? .1 : 1 });
  sweep(upright([[.498, .111, .109], [.505, .102, .100], [.512, .002, .002]]), strap, chest, { columns:40, curve:straight, hollow:() => .1 });
  sweep(bevelled([[0, .5045, .112, .016, .010], [0, .5045, .130, .018, .012], [0, .5045, .134, .016, .010], [0, .5045, .1342, .002, .002]]), metal, chest, { square:4, columns:20, curve:straight });
}
/** What is worn before the chest: a box with a small display and switches, the straps of the pack, and two hoses. */
function harness({ sweep }) {
  const { chest } = bones, ahead = (x, y, list) => bevelled(list.map(([z, w, h]) => [x, y, z, w, h]), .0015);
  sweep(ahead(0, .272, [[.118, .072, .046], [.119, .076, .050], [.146, .076, .050], [.151, .071, .045], [.1512, .002, .002]]), panel, chest, { square:6, columns:40, curve:straight });
  // Three knobs, a row of switches with a guard over them, and a lock.
  for (const x of [.030, .050, .068]) sweep(ahead(x-.004, .290, [[.148, .0072, .0072], [.160, .0070, .0070], [.1615, .0058, .0058], [.1616, .0004, .0004]]), metal, chest, { columns:16, curve:straight });
  for (const x of [-.052, -.036, -.020, -.004]) sweep(ahead(x, .2385, [[.148, .0032, .0052], [.1585, .0026, .0030], [.1586, .0003, .0003]]), metal, chest, { square:3, columns:12, curve:straight });
  sweep(onSide(1, [[-.064, .2475, .150, .0016, .0016], [-.063, .2475, .162, .0016, .0016], [-.028, .2475, .1645, .0016, .0016], [.007, .2475, .162, .0016, .0016], [.008, .2475, .150, .0016, .0016]]), metal, chest, { side:[0, 1, 0], columns:8, fine:6 });
  for (const side of [-1, 1]) {
    // A hose comes from the pack, round the side to the box. It is ribbed, and has a lock of metal at its end.
    const way = [[.100, .115, -.165], [.150, .112, -.120], [.194, .140, -.030], [.198, .182, .070], [.150, .222, .136], [.098, .246, .150], [.074, .254, .142]], rings = 168;
    sweep(onSide(side, Array.from({ length:rings+1 }, (_, i) => [...through(way, i/rings), .0112+.0012*Math.sin(i*Math.PI/2), .0112+.0012*Math.sin(i*Math.PI/2)])), strap, chest, { columns:14, fine:1, curve:straight });
    sweep(onSide(side, bevelled([[.092, .2475, .1475, .004, .004], [.0915, .2476, .1475, .0155, .0155], [.083, .251, .1455, .0155, .0155], [.0825, .2512, .1455, .0135, .0135], [.074, .254, .142, .0135, .0135]]), .001), metal, chest, { side:[0, 1, 0], columns:20, curve:straight });
    // The straps lie on the shoulders. Each has a buckle.
    sweep(onSide(side, [[.092, .440, -.150, .021, .0045], [.094, .488, -.100, .021, .0045], [.096, .503, -.020, .021, .0045], [.095, .480, .078, .021, .0045], [.092, .418, .127, .021, .0045], [.088, .345, .1405, .021, .0045], [.083, .270, .1395, .021, .0045], [.080, .214, .1325, .021, .0045]]), strap, chest, { square:5, columns:16, fine:6 });
    sweep(onSide(side, bevelled([[.0895, .356, .138, .026, .004], [.0895, .3555, .142, .027, .0165], [.0895, .3553, .1475, .025, .0145], [.0895, .3552, .1477, .002, .002]])), metal, chest, { side:[1, 0, 0], square:5, columns:20, curve:straight });
  }
}
function backpack({ sweep }) {
  const { chest } = bones;
  sweep(bevelled(upright([[.040, .02, .012, -.196], [.041, .112, .050, -.196], [.055, .128, .064, -.199], [.085, .137, .072, -.202], [.24, .142, .077, -.205], [.40, .140, .076, -.204], [.468, .130, .068, -.198], [.492, .112, .052, -.192], [.494, .02, .012, -.19]]), .004),
    pack, chest, { square:5, columns:48, fine:3 });
  // A handle by which one is pulled out of trouble.
  sweep([[-.055, .478, -.200, .006, .006], [-.053, .505, -.200, .006, .006], [-.030, .517, -.200, .006, .006], [.030, .517, -.200, .006, .006], [.053, .505, -.200, .006, .006], [.055, .478, -.200, .006, .006]], metal, chest, { side:[0, 0, 1], columns:12, fine:6 });
  for (const side of [-1, 1]) sweep(bevelled(upright([[.090, .004, .004, -.274, side*.078], [.094, .022, .022, -.274, side*.078], [.110, .032, .032, -.274, side*.078], [.34, .032, .032, -.274, side*.078], [.362, .022, .022, -.274, side*.078], [.368, .010, .010, -.274, side*.078], [.392, .010, .010, -.268, side*.078], [.394, .002, .002, -.268, side*.078]]), .004),
    metal, chest, { columns:24, curve:straight });
}
/** The edge of the visor on the helmet, at a SHARE of the way around it. */
function visorEdge(share) {
  const [c, s] = [Math.cos(turn*share), Math.sin(turn*share)].map(v => Math.sign(v)*Math.sqrt(Math.abs(v))), aside = visor.wide*c*1.03, up = visor.tall*s*1.03+visor.tilt, way = [Math.sin(aside)*Math.cos(up), Math.sin(up), Math.cos(aside)*Math.cos(up)];
  return way.map((v, k) => helmet.middle[k]+helmet.radii[k]*1.030*v);
}
function headParts({ grid, sweep }) {
  // The visor bulges a little out of the shell, and its frame hides the step.
  grid(72, 88, (u, v) => {
    const rise = (u-.5)*Math.PI*.985, round = turn*v, way = [Math.cos(rise)*Math.sin(round), Math.sin(rise), Math.cos(rise)*Math.cos(round)];
    const a = Math.atan2(way[0], way[2])/visor.wide, e = (Math.asin(way[1])-visor.tilt)/visor.tall, edge = Math.sqrt(Math.hypot(a*a, e*e));
    const swell = 1+.040*Math.min(1, Math.max(0, (visor.frame+.01-edge)/.10));
    return way.map((x, k) => helmet.middle[k]+helmet.radii[k]*x*swell);
  }, () => [head, bones.head, 0, 1]);
  // A seal of rubber runs around the glass.
  sweep(Array.from({ length:97 }, (_, i) => [...visorEdge(i/96), .0052, .0052]), sole, bones.head, { side:[0, 0, 1], columns:10, fine:1, curve:straight });
  // On both sides sits the hinge of the visor: a cap with a groove and a bolt.
  for (const side of [-1, 1]) sweep(onSide(side, bevelled([[.116, .122, -.006, .034, .034], [.1385, .122, -.006, .034, .034], [.1425, .122, -.006, .029, .029], [.1427, .122, -.006, .018, .018], [.1405, .122, -.006, .0165, .0165], [.1405, .122, -.006, .0125, .0125], [.1455, .122, -.006, .0110, .0110], [.1456, .122, -.006, .001, .001]])),
    kinds.metal, bones.head, { side:[0, 1, 0], columns:32, curve:straight });
}
function foot({ sweep }, bone) {
  sweep([[0, -.058, -.092, .012, .012], [0, -.054, -.086, .036, .036], [0, -.046, -.046, .045, .046], [0, -.044, .010, .046, .048], [0, -.053, .075, .050, .039], [0, -.062, .130, .049, .030], [0, -.068, .168, .038, .022], [0, -.073, .184, .012, .010]], boot, bone, { square:2.8, columns:36, fine:5 });
  // The toes and the heel are of rubber, like the sole, and the sole stands out a little.
  sweep([[0, -.074, .098, .0535, .0155], [0, -.072, .130, .0525, .0185], [0, -.071, .170, .0405, .0185], [0, -.073, .190, .012, .010]], sole, bone, { square:3, columns:32, fine:5 });
  sweep([[0, -.084, -.101, .010, .008], [0, -.083, -.096, .038, .0125], [0, -.083, -.045, .049, .0125], [0, -.083, .010, .048, .0125], [0, -.083, .080, .055, .0125], [0, -.083, .140, .053, .0125], [0, -.082, .180, .038, .0125], [0, -.081, .196, .010, .008]], sole, bone, { square:5, columns:32, fine:5 });
  sweep(upright([[-.045, .052, .055, -.012], [0, .060, .063, -.006], [.05, .063, .066, -.003], [.10, .066, .068], [.124, .067, .069]]), boot, bone, { columns:36, fine:6, swell:u => 1+.022*Math.abs(Math.sin(u*Math.PI*4)) });
  sweep(bevelled(upright([[.108, .064, .066], [.109, .073, .075], [.118, .073, .075], [.119, .070, .072], [.124, .070, .072], [.125, .073, .075], [.136, .072, .074], [.137, .060, .061]])), metal, bone, { columns:36, curve:straight });
  // Two straps with buckles hold it.
  for (const [y, z, wide] of [[.022, .064, .0095], [-.016, .062, .0095]]) {
    sweep([[-.058, y, .004, .0035, wide], [-.040, y-.002, .052, .0035, wide], [0, y-.004, z+.008, .0035, wide], [.040, y-.002, .052, .0035, wide], [.058, y, .004, .0035, wide]], strap, bone, { side:[0, 0, 1], square:4, columns:12, fine:5 });
    sweep(bevelled([[0, y-.004, z+.009, .013, .0085], [0, y-.004, z+.0145, .013, .0085], [0, y-.004, z+.0147, .001, .001]]), metal, bone, { square:4, columns:16, curve:straight });
  }
}

// --- What is on the arms and legs ----------------------------------------------------------------------------------------------------
/** A band around a limb from its STATIONS [how far down, how high over the sleeve]. */
const band = ({ onLimb }, limb, leg, kind, stations) => { const edges = bevelled(stations, .001); onLimb(edges.length-1, 56, limb, leg, kind, (u, v) => { const [s, high] = straight(edges, u); return [s, turn*v, high]; }); };
/** Pads before the knees and on the elbows: [how far down its middle is, half its length, half its angle]. They have three broad ribs, and are sewn on. */
const pads = { arm:[.284, .058, .92], leg:[.418, .086, .98] };
/** The rings, the bands and the pads of a limb. Its cloth is a surface of its own. */
function limb(surface, part) {
  const leg = part >= sleeves.leftLeg, at = leg ? lockedAt.leg : lockedAt.arm, high = leg ? .0065 : .0075;
  // Over the ring the sleeve is a hard cone that turns in the joint.
  band(surface, part, leg, shell, [[.012, -.004], [.013, .002], [at-.022, .0035], [at-.021, -.004]]);
  band(surface, part, leg, metal, [[at-.020, -.004], [at-.019, high], [at-.006, high], [at-.005, high-.0035], [at-.001, high-.0035], [at, high], [at+.013, high], [at+.014, -.004]]);
  const [middle, half, wide] = pads[leg ? 'leg' : 'arm'], thick = leg ? .011 : .008;
  surface.onLimb(30, 26, part, leg, pad, (u, v) => {
    const x = 2*u-1, y = 2*v-1, edge = Math.min(1, Math.max(0, (1-(x**6+y**6)**(1/6))/.10)), ribs = .0030*Math.sqrt(Math.abs(Math.cos(x*Math.PI*1.5)));
    // Where the arm is bent the cloth bulges, and the pad lies over it.
    return [middle+half*x, wide*y, -.003+(leg ? 0 : .007*Math.min(1, 3*edge))+(thick+ribs)*Math.sqrt(edge*(2-edge))+.004*Math.exp(-((x*2.2)**2+(y*2.2)**2))];
  });
  // A pocket with a flap sits outside on the thigh.
  if (leg) for (const [from, to, thick, half] of [[.205, .312, .0085, .40], [.196, .226, .0125, .43]]) surface.onLimb(16, 18, part, leg, strap, (u, v) => {
    const x = 2*u-1, y = 2*v-1, edge = Math.min(1, Math.max(0, (1-(x**8+y**8)**(1/8))/.14)), outwards = part === sleeves.leftLeg ? 1 : -1;
    return [from+(to-from)*u, outwards*1.62+half*y, -.003+thick*Math.sqrt(edge*(2-edge))];
  });
}

/**
 * A part of glass-suit-model.mjs, a generator like the others, of a KIND and on a BONE. SIDE is 1 as it was made and -1 for its mirror picture: a glove was made for a right hand. FOLLOWS tells how much a height goes with the next bone.
 * On a glove the last three numbers of a vertex say how much rubber and how much of a strap there is, and how far along its finger it lies, from 0 at the knuckle to 1 at the tip.
 */
function* surfaceFrom({ points, normals, open, stuff, near, middle, coarse }, kind, bone, side, follows = () => 0) {
  const many = points.length/3, vertices = new Float32Array(many*numbersOfAVertex);
  for (let i = 0; i < many; i++) {
    const at = [0, 1, 2].map(k => 3*i+k), [x, y, z] = at.map(n => inMetres(points[n])), [u, v, w] = at.map(n => normals[n]/127);
    vertices.set([side*x, y, z, side*u, v, w, kind, bone, follows(y), open[i]/255, ...at.map(n => stuff ? stuff[n]/255 : 0)], i*numbersOfAVertex);
    if (i%4000 === 3999) yield;
  }
  return { vertices, weaves:[near, middle, coarse] };
}
/** What a surface has gathered, in the form that the graphics card takes. These lists are long, so it rests after each. */
function* finished({ vertices, indices, medium, coarse }) {
  const made = { vertices:new Float32Array(vertices), weaves:[] };
  for (const list of [indices, medium, coarse]) {
    yield;
    made.weaves.push(new Uint32Array(list));
  }
  return made;
}
/**
 * All of a suit but its sleeves and its gloves, made part by part, because the film goes on meanwhile: a generator that rests after each part and returns { vertices, weaves }, where `weaves` are three lists of triangles between
 * the same points, for near, for a few steps away, and for shadows and mirrors. OPEN says of every point how open it lies, as pack.py has found out.
 */
export function* suitedBody(open) {
  const surface = createSurface(), { leftHand, rightHand, leftFoot, rightFoot } = bones;
  for (const part of [belt, chest, harness, backpack, headParts, it => wristLock(it, leftHand, 1), it => wristLock(it, rightHand, -1), it => foot(it, leftFoot), it => foot(it, rightFoot), torch]) {
    // Each piece of a part waits for its turn, so that no step takes long.
    const pieces = [], later = name => (...how) => pieces.push(() => surface[name](...how));
    part({ ...surface, sweep:later('sweep'), grid:later('grid') });
    for (const piece of pieces) {
      piece();
      yield;
    }
  }
  for (const part of Object.values(sleeves)) {
    limb(surface, part);
    yield;
  }
  const body = yield* finished(surface);
  open?.forEach((share, i) => { body.vertices[i*numbersOfAVertex+9] *= share/255; });
  return body;
}
/** The cloth of the four limbs of somebody, WHO is `hers` or `his`, in a SCENE, `dust` or `plate`: in the same form, and also a generator. */
export function* suitedSleeves({ limbs }, who, scene) {
  const surface = createSurface();
  for (const [name, part] of Object.entries(sleeves)) {
    const leg = part >= sleeves.leftLeg, grid = leg ? clothGrid.leg : clothGrid.arm, one = limbs[`${who}-${scene}-${name.replace(/[A-Z]/, letter => `-${letter.toLowerCase()}`)}`];
    yield* surface.sleeve(grid, part, leg, cloth, fallenOn(one, grid[1]), one.bends);
    yield;
  }
  return yield* finished(surface);
}
/** The heavy cloth over hips and waist, in the same form. */
export const suitedHips = ({ hips }) => surfaceFrom(hips, cloth, bones.hips, 1, bowsWith);
/** A glove in one of its grips, on the left hand or on the right one. */
export const suitedGlove = ({ gloves }, grip, left) => surfaceFrom(gloves[grip], kinds.glove, left ? bones.leftHand : bones.rightHand, left ? 1 : -1);
