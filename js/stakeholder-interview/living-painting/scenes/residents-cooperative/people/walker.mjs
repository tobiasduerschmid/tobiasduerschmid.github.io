import {grid, smoothstep} from '../../../solid.mjs';
import {seen} from './floor.mjs';
import {createBoot} from './boot.mjs';
import {walkerPose, walkerShadows} from './pose.mjs';
import {byNearness, createSkin} from './skin.mjs';

/**
 * Someone who walks behind a trolley. A skeleton in space decides where the joints are; the painted figure
 * is a skin over the joints as they are seen. In the first moment the joints are where they were painted.
 */

const TOWARDS_US = [0, 0, 1];
/** One thing takes the place of another: first it appears below, then the other goes. So nothing shines through. */
const under = share => smoothstep(0, .5, share), over = share => 1 - smoothstep(.5, 1, share);

const UPPER = [['waist', 'seat'], ['hipL', 'kneeL'], ['hipR', 'kneeR'], ['waist', 'neck', 1.4], ['neck', 'crown', 1.6], ['shoulderL', 'elbowL'], ['shoulderR', 'elbowR']];
const THIGHS = [1, 2];                          // their places in the list above
const ARM = [['waist', 'neck', .7], ['shoulderR', 'elbowR'], ['elbowR', 'handR']];
const LEG = ['R', 'L'].map(side => [['waist', 'seat'], [`hip${side}`, `knee${side}`], [`knee${side}`, `ankle${side}`]]);
const BOOT = ['R', 'L'].map(side => [[`knee${side}`, `ankle${side}`], [`ankle${side}`, `toe${side}`]]);

/**
 * Half the breadth of parts of the body in metres, across and from front to back. As he turns, the painted
 * figure becomes as broad as such a part is from there.
 */
const BREADTH = {seat: [.19, .135], neck: [.2, .13], knee: [.085, .1], ankle: [.07, .07]};
const partOf = joint => BREADTH[joint.replace(/[RL]$/, '')];
const breadth = ([across, deep], view) => Math.hypot(across * Math.cos(view), deep * Math.sin(view));

/** Over these metres the trousers go from their painted breadth to the one they walk in. */
const FILLS_OUT = [.02, .4];

/** How broad a part looks now, as a share of how it was painted. */
const turnedBreadth = (part, joints, rest) => breadth(part, rest.faces + joints.view - rest.view) / breadth(part, rest.faces);

/** Bones as they are seen: joints in painted pixels, and as broad as their distance and the view of them make them. */
function bonesSeen(list, joints, {rest, shift = {}, full = []} = {}) {
  const place = name => {
    const [x, y, distance] = seen(joints[name]);
    const [dx, dy] = shift[name] ?? [0, 0];
    return [x + dx, y + dy, distance];
  };
  return list.map(([from, to, reach], i) => {
    const a = place(from), b = place(to), part = partOf(to);
    const turned = rest && part ? turnedBreadth(part, joints, rest) : 1;
    return {from: [a[0], a[1], 0], to: [b[0], b[1], 0], side: TOWARDS_US, reach, broad: rest ? turned * (full[i] ?? 1) * rest.distance / a[2] : 1};
  });
}

const box = ([left, top, right, bottom], cell) =>
  grid(Math.ceil((right - left) / cell), Math.ceil((bottom - top) / cell), (u, v) => [left + (right - left) * u, top + (bottom - top) * v, 0]);

/** Which bones hold a point of the trousers: the hips above, then the thigh, then the shin. The seat covers the top of the left leg. */
function trouserHolds({hipBlend, kneeBlend, seam, cell}) {
  const belowHip = y => smoothstep(...hipBlend, y);
  const belowKnee = y => smoothstep(...kneeBlend, y);
  return {
    belowHip,
    rightLeg: ([, y]) => [1 - belowHip(y), belowHip(y) * (1 - belowKnee(y)), belowHip(y) * belowKnee(y)],
    leftLeg: ([, y]) => [0, 1 - belowKnee(y), belowKnee(y)],
    /** How much of the seat belongs to the right leg. */
    right: x => smoothstep(seam - 1.5 * cell, seam + 1.5 * cell, x),
  };
}

/** The trunk hangs from its own bones, and its seat moves exactly as the legs do where it fades over them. */
function trunkHold(bones, holds, cell) {
  const nearest = byNearness(bones, cell);
  return point => {
    const legs = holds.belowHip(point[1]), right = holds.right(point[0]);
    const shares = nearest(point).map((share, i) => (THIGHS.includes(i) ? 0 : share));
    const total = shares.reduce((sum, share) => sum + share, 0);
    return shares.map((share, i) => (THIGHS.includes(i) ? legs * (i === THIGHS[0] ? 1 - right : right) : share / total * (1 - legs)));
  };
}

export function createWalker(cutouts, figure, plan) {
  const still = walkerPose(plan, 0);
  const rest = {distance: seen(still.waist)[2], view: still.view, faces: figure.faces};
  // The painter's legs are not quite where the skeleton would have them. The walk grows out of the painted ones.
  const drawn = Object.fromEntries(Object.entries(figure.joints).map(([name, [px, py]]) => {
    const [x, y] = seen(still[name]);
    return [name, [px - x, py - y]];
  }));
  const asPainted = bones => bonesSeen(bones, still, {shift: drawn});

  /**
   * Seen from his side, the far arm lies behind his trunk. Its sleeve is part of the painted back, so shoulder and
   * elbow stay at the edge of the back instead of folding over it. Moves `shift` to that end.
   */
  function keepFarArmBehind(joints, shift) {
    const room = Math.min(1, turnedBreadth(BREADTH.neck, joints, rest));
    for (const [arm, spine] of [['shoulderL', 'neck'], ['elbowL', 'waist']]) {
      const painted = seen(still[arm])[0] - seen(still[spine])[0];
      const [at, , distance] = seen(joints[spine]);
      const edge = at + painted * room * rest.distance / distance;
      shift[arm] = [Math.min(0, edge - seen(joints[arm])[0]), 0];
    }
  }

  /** A piece of the figure on its bones. `painted` is where these were painted. */
  function dress({look, bones, fit, firm, full, painted = look.bones, hold = byNearness(painted, figure.cell), ground, round}) {
    const area = box(look.pixels, figure.cell);
    const piece = cutouts.add(area);
    const place = createSkin(fit ? area.points.map(fit) : area.points, painted, hold, {firm});
    const aside = round && area.points.map(round);
    return {
      look, piece,
      /** `turned` is how much of the way round it has gone, for a piece that turns within the picture. */
      move(joints, shift, turned = 0) {
        const distance = seen(joints[ground.at])[2];
        const height = ground.of(joints);
        const filled = full?.map(value => 1 + (value - 1) * smoothstep(...FILLS_OUT, gone));
        place(bonesSeen(bones, joints, {rest, shift, full: filled}), (x, y, _depth, i) => piece.put(i, aside ? x + aside[i] * turned * rest.distance / distance : x, y, distance, height));
      },
    };
  }

  const holds = trouserHolds(figure);
  /** The hidden leg was painted with a hem that hangs beside the boot and ends too high: `hem` pulls it over the shaft. */
  const {hem} = figure.leftLeg;
  const pulledDown = ([x, y, z]) => {
    const share = smoothstep(hem.from, hem.to, y);
    return [hem.middle + (x - hem.middle) * (1 + (hem.wide - 1) * share) + hem.aside * share, y + hem.down * share, z];
  };
  const underFoot = side => ({at: `ankle${side}`, of: joints => joints[`foot${side}`].ground});
  const underBody = {at: 'waist', of: joints => joints.ground};
  const legs = ['R', 'L'].map((side, i) => ({
    side,
    trousers: dress({look: [figure.rightLeg, figure.leftLeg][i], fit: i === 1 && pulledDown, firm: true, full: [1, ...[figure.rightLeg, figure.leftLeg][i].full], bones: LEG[i], hold: [holds.rightLeg, holds.leftLeg][i], ground: underFoot(side)}),
    boot: createBoot(cutouts, figure.bootLight),
  }));
  const [right, left] = legs;
  const paintedRightBoot = dress({look: figure.paintedRightBoot, bones: BOOT[0], ground: underFoot('R')});
  const paintedLeftBoot = dress({look: figure.paintedLeftBoot, bones: BOOT[1], painted: asPainted(BOOT[1]), ground: underFoot('L')});
  const trunk = dress({look: figure.upper, bones: UPPER, painted: asPainted(UPPER), hold: trunkHold(asPainted(UPPER), holds, figure.cell), ground: underBody});
  const headOf = part => dress({...part, bones: UPPER, painted: asPainted(UPPER), hold: trunkHold(asPainted(UPPER), holds, figure.cell), ground: underBody});
  const head = figure.head && {painted: headOf(figure.head.painted), behind: headOf(figure.head.behind)};
  const arm = dress({look: figure.arm, bones: ARM, painted: asPainted(ARM), ground: underBody});
  let joints = still, gone = 0, turned = 0;
  const pieces = [right.trousers, left.trousers, paintedRightBoot, paintedLeftBoot, trunk, arm];

  const put = ({look, piece}, options, cover = 1, light = [1, 1, 1]) => cutouts.draw(piece, {
    ...look, ...options, light: light.map((value, i) => value * (look.light?.[i] ?? 1)), cover: cover * (options.cover ?? 1),
  });

  return {
    /** Take the pose of this moment. */
    move(distance) {
      gone = distance;
      joints = walkerPose(plan, gone);
      const share = 1 - smoothstep(0, .3, gone);
      const shift = Object.fromEntries(Object.entries(drawn).map(([name, offset]) => [name, offset.map(value => value * share)]));
      keepFarArmBehind(joints, shift);
      for (const piece of pieces) piece.move(joints, shift);
      if (head) {
        turned = smoothstep(...figure.head.turn, still.view - joints.view);
        head.painted.move(joints, shift, turned);
        head.behind.move(joints, shift, turned - 1);
      }
      for (const {side, boot} of legs) {
        const [ankle, knee] = [`ankle${side}`, `knee${side}`];
        boot.move(joints[`foot${side}`], {ankle: joints[ankle], knee: joints[knee]}, {ankle: shift[ankle], knee: shift[knee]});
      }
    },
    shadows: () => walkerShadows(plan, gone, joints),
    draw(options = {}) {
      // The painting shows his right boot from behind and bits of the left one. The solid ones take over as he sets off.
      const leftSolid = smoothstep(...figure.bootsPass.left, gone), rightSolid = smoothstep(...figure.bootsPass.right, gone);
      put(left.boot, options, under(leftSolid), figure.farLight);
      put(left.trousers, {...options, dressed: 1});
      put(paintedLeftBoot, options, over(leftSolid));
      put(right.boot, options, under(rightSolid));
      put(paintedRightBoot, options, over(rightSolid));
      // Its trousers are caught up on the raised heel in the painting, and fall straight once he walks.
      const straight = smoothstep(.04, .11, gone);
      put(right.trousers, {...options, dressed: 1}, under(straight));
      put(right.trousers, options, over(straight));
      if (head) {
        const behind = smoothstep(.25, .75, turned);
        put(head.behind, options, under(behind));
        put(head.painted, options, over(behind));
      }
      put(trunk, options);
      put(arm, options);
    },
  };
}
