import { thrownBackAt } from './archive-thrown-back.mjs';
import { dazzledAt } from './archive-dazzled.mjs';
import { createRetainer } from './archive-retainer.mjs';
import { createThrusters } from './archive-thrusters.mjs';
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { hallAround } from './archive-around.mjs';
import { begins, scenes, when } from './glass-scenes.mjs';
import { goingIn } from './glass-way-in.mjs';
import { createSuit } from './archive-suit.mjs';
import { clothMaps } from './archive-suit-maps.mjs';
import { drawn, wardrobe } from './archive-suit-nets.mjs';
import { soilOf } from './archive-suit-soil.mjs';
import { createTorch, lampSize } from './archive-torch.mjs';
import { createStraps, createTrail, strapMaterials } from './archive-straps.mjs';

// The two people in the library of glass, near and far: Sophia with red bands, Malik with blue ones. They move as glass-swim.mjs poses them.

const owners = [[.40, .075, .035], [.055, .115, .19]], swims = [{ sleeves:'hers-dust', left:'lamp', right:'rest' }, { sleeves:'his-dust', left:'lamp', right:'rest' }];
/** As long as a metre of a suit has fewer pixels than this in the picture, nobody sees that it has fewer triangles: the middle net, and the coarse one. */
const enoughFor = [2600, 260];
/** How much of the night one sees in the hall that the visors mirror. Before the light has come nobody has seen it, and they must not give it away. */
const nightInHall = (after, gold) => after < scenes.light ? .05 : .6*(1-(after >= when.writes ? .95 : .5)*gold);
/** Balls around the parts of a body in a pose, [middle, radius] for somebody 1.75 m tall, so that nobody draws what is not in the picture. They are generous, because cloth and hoses move. */
const balls = {
  trunk:({ chest }) => [chest, .62], hips:({ trunk }) => [trunk.slice(0, 3), .42],
  ...Object.fromEntries(['leftArm', 'rightArm', 'leftLeg', 'rightLeg'].map((name, i) => [name, ({ sleeves }) => { const [a, b, c] = [0, 3, 6].map(k => sleeves.slice(12*i+k, 12*i+k+3)); return [a.map((v, k) => (v+b[k]+c[k])/3), i < 2 ? .58 : .78]; }])),
};
/** The nets of a suit, see archive-suit-nets.mjs: what each is dressed in, and the part of the body on which it lies. */
const parts = [
  ['harness', 'hard', 'trunk'], ['pack', 'hard', 'trunk'], ['folded', 'hard', 'trunk'], ['opened', 'hard', 'trunk'], ['belt', 'hard', 'hips'], ['chest', 'torso', 'trunk'], ['hips', 'waist', 'hips'],
  ...['left', 'right'].flatMap(side => [['Locks', 'hard', 'Arm'], ['Boot', 'hard', 'Leg'], ['Hip', 'cap', 'Leg'], ['Shoulder', 'cap', 'Arm'], ['Arm', 'arm', 'Arm'], ['Leg', 'leg', 'Leg'], ['Fingers', 'finger', 'Arm'], ['Palm', 'palm', 'Arm']].map(([net, piece, limb]) => [side+net, piece, side+limb])),
];
/** The place of a lamp in three.js for a POSE, or nothing where somebody has none. The lamp was built larger than one carries it: here its head is 7 cm wide. */
function placeOfLamp({ bones }) {
  const [right, up, ahead, origin] = [21*4, 21*4+3, 21*4+6, 21*4+9].map(i => new T.Vector3(bones[i], bones[i+1], -bones[i+2])), size = ahead.length();
  if (size < .1) return undefined;
  // Our axes are the mirror picture of those of the pose, so the way to the right is worked out again.
  return new T.Matrix4().makeBasis(right.crossVectors(up, ahead).setLength(size), up, ahead).scale(new T.Vector3(lampSize, lampSize, lampSize)).setPosition(origin);
}

/**
 * Makes them, as a part of the archive: { root, live(seconds, frame, camera), dispose }, and besides `poses`, where both are now, so that others can put a face or a plate there. POSESAT tells for SECONDS after 336.25 s how both hold
 * themselves and what they wear; without it they are on their way down. The STAR says how much gold there is, and STAGEDAT in which place they are.
 */
export async function createPeople(kit) {
  const { renderer, rest, star, stagedAt = () => ({ place:'hall' }), posesAt = seconds => goingIn(begins+seconds).map((pose, i) => ({ pose, wears:swims[i] })) } = kit;
  const [cloth, nets, around] = await Promise.all([clothMaps(renderer, rest), wardrobe(kit), hallAround()]), root = new T.Group(), eye = new T.Vector3(), at = new T.Vector3(), size = new T.Vector2(), trail = createTrail(posesAt), stuff = strapMaterials();
  const both = owners.map((owner, n) => {
    const suit = createSuit(cloth, around, owner, n), pieces = parts.map(([name, piece, where]) => {
      const { material, shades } = suit.pieces[piece], mesh = new T.Mesh(nets[name], material);
      mesh.customDepthMaterial = shades;
      mesh.castShadow = mesh.receiveShadow = true;
      // In a shadow nobody sees the finest folds, but fingers throw theirs on each other.
      const glove = /Fingers|Palm/.test(name);
      mesh.onBeforeRender = (renderer_, scene, camera, shape) => drawn(shape, mesh.userData.grade);
      mesh.onBeforeShadow = (renderer_, mesh_, camera, shadowCamera, shape) => drawn(shape, glove ? mesh.userData.grade : mesh.userData.grade+1);
      // The graphics card alone knows where exactly they are.
      mesh.boundingSphere = new T.Sphere();
      Object.assign(mesh.userData, { where, name });
      root.add(mesh);
      return mesh;
    });
    const straps = createStraps(stuff.cloth, stuff.metal, 2.4*n);
    root.add(straps.root);
    const torch = createTorch({ renderer });
    const jets = createThrusters();
    const latch = createRetainer();
    root.add(torch.root, jets.root, latch.root);
    return { n, suit, pieces, straps, torch, jets, latch };
  });
  await Promise.all(both.map(({ torch }) => torch.ready));
  root.name = 'people';
  const part = {
    root, poses:[],
    live(seconds, frame, camera) {
      camera.getWorldPosition(eye);
      // So many pixels has a metre that is one metre away.
      const pixels = camera.projectionMatrix.elements[5]*renderer.getDrawingBufferSize(size).y/2;
      const now = posesAt(seconds), gold = star?.goldAt(seconds) ?? 0, place = stagedAt(seconds).place, outside = ['ground', 'case'].includes(place), flying = place === 'hall', before = flying && trail.before(seconds);
      part.poses = now.map(({ pose }) => pose);
      both.forEach(({ n, suit, pieces, straps, torch, jets, latch }) => {
        const { pose, wears } = now[n], far = eye.distanceTo(at.set(pose.chest[0], pose.chest[1], -pose.chest[2])), grade = Math.max(2-frame.fineness, enoughFor.filter(many => pixels/far < many).length);
        latch.live(pose);
        jets.live(seconds, n, pose);
        suit.wear(pose, wears, before ? before.map(two => two[n]) : undefined, trail.every);
        suit.soils(soilOf(n, begins+seconds));
        // Beside the gold the glass of a lamp does not blind us any more, and a lamp that is turned down only glows.
        suit.lit(gold, nightInHall(seconds, gold), +outside, flying ? dazzledAt(seconds) : 0);
        torch.shines(26*(1-.8*gold)*(pose.lamp?.power ?? 1)**1.25);
        // Both standing lamps already belong to the padded case.
        const lies = place !== 'case' && placeOfLamp(pose);
        torch.root.visible = Boolean(lies);
        if (lies) torch.lies(lies);
        torch.grade?.(grade);
        suit.around(thrownBackAt(seconds, place), place === 'hall' ? 0 : 1);
        // Only where gas carries them something trails behind them.
        straps.root.visible = flying;
        if (flying) {
          straps.live(pose, before.map(two => two[n]), seconds);
          // As long as nobody has worked out how the hoses swing, they lag behind the way.
          suit.holdsBack(pose.hangs ? [0, 0, 0] : pose.chest.map((v, i) => Math.max(-.05, Math.min(.05, .16*(before[1][n].chest[i]-v)))));
        } else suit.holdsBack([0, 0, 0]);
        const around = Object.fromEntries(Object.entries(balls).map(([name, ball]) => { const [[x, y, z], wide] = ball(pose); return [name, new T.Sphere(new T.Vector3(x, y, -z), wide*pose.size)]; }));
        for (const piece of pieces) {
          piece.userData.grade = grade;
          piece.boundingSphere.copy(around[piece.userData.where]);
          if (piece.userData.name === 'folded') piece.visible = !pose.frame;
          if (piece.userData.name === 'opened') piece.visible = Boolean(pose.frame);
        }
      });
    },

    dispose() {
      for (const { suit, straps, torch, jets, latch } of both) {
        latch.dispose();
        jets.dispose();
        suit.dispose();
        torch.dispose();
        straps.dispose();
      }
      stuff.dispose();
      cloth.dispose();
      for (const net of Object.values(nets)) net.dispose();
    },
  };
  return part;
}
