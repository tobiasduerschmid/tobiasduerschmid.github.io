import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { fingerNumber } from './archive-suit-fingers.mjs';
import { hanging, standingLeg } from './archive-suit-frames.mjs';
import { carriers, stuff } from './archive-suit-kinds.mjs';
import { jointAt, shown } from './archive-suit-standing.mjs';
import { inMetres, loadSuitModel } from './glass-suit-model.mjs';
import { numbersOfAVertex } from './glass-suit-surface.mjs';
import { dot, long, plus, scaled, unit } from './glass-vectors.mjs';

// The nets of the suit for three.js, each in three grades of detail. tools/pack.py has made the hard parts and the chest. Shoulders, arms and legs are plain nets here, because the graphics card gives them their form.

const parts = [['position', 0, 3], ['normal', 3, 3], ['surface', 6, 4], ['moved', 10, 3]];
/** The ways in which cloth looks are told in finer steps than those of hard parts, or a light that grazes it would show the steps. */
const finely = 32767;
/** So many rows and columns has the cloth of a part, near, a few steps away, and far. */
const fine = { cap:[[64, 112], [28, 56], [8, 24]], arm:[[132, 80], [66, 40], [28, 20]], leg:[[120, 88], [60, 44], [28, 22]] };

/** A geometry from VERTICES, a list of numbers or a buffer that several share, and the lists of triangles for each grade. Our axes are the mirror picture of those of the suit, so every triangle is turned round. */
function netOf(vertices, grades) {
  const all = Array.isArray(vertices) ? new T.InterleavedBuffer(new Float32Array(vertices), numbersOfAVertex) : vertices, net = new T.BufferGeometry(), turned = new Uint32Array(grades.reduce((sum, list) => sum+list.length, 0));
  let from = 0;
  net.userData.grades = grades.map(list => {
    for (let i = 0; i < list.length; i += 3) turned.set([list[i], list[i+2], list[i+1]], from+i);
    from += list.length;
    return [from-list.length, list.length];
  });
  for (const [name, at, many] of parts) net.setAttribute(name, new T.InterleavedBufferAttribute(all, many, at));
  net.setIndex(new T.BufferAttribute(turned, 1));
  return net;
}
/** Every so many of the numbers from 0 to LAST, and LAST itself. */
const some = (last, step) => [...Array.from({ length:Math.ceil(last/step) }, (_, i) => i*step), last];
/** The triangles of a net of ROWS and COLUMNS that begins at point START. Only every STEP of the columns and every DOWN of the rows count. FLIPPED turns them round, and KEPT(row, column) may leave some out. */
function woven(start, rows, columns, { flipped = false, step = 1, down = step, kept = () => true } = {}) {
  const list = [], along = some(rows, down), around = some(columns, step);
  for (let i = 1; i < along.length; i++) for (let j = 1; j < around.length; j++) {
    if (!kept(along[i-1], around[j-1])) continue;
    const [a, b] = [along[i-1], along[i]].map(row => start+row*(columns+1)), [p, q] = [around[j-1], around[j]];
    list.push(...flipped ? [a+p, b+q, b+p, a+p, a+q, b+q] : [a+p, b+p, b+q, a+p, b+q, a+q]);
  }
  return list;
}
/** The hard parts that lie on certain CARRIERS each become a net of their own, so that nobody has to draw those that are out of the picture: { name:net }. GROUPS says which carriers belong to a name. */
function hardParts(groups, { scale, points, normals, kind, place, loose, open, out, uv, near, middle, coarse }) {
  const vertices = [], three = [0, 1, 2];
  for (let i = 0; i < kind.length; i++) vertices.push(...three.map(k => points[3*i+k]/scale), ...three.map(k => normals[3*i+k]/127), kind[i], place[i], loose[i]/255, open[i]/255, inMetres(uv[2*i]), inMetres(uv[2*i+1]), out[i]/255);
  const all = new T.InterleavedBuffer(new Float32Array(vertices), numbersOfAVertex), pick = (list, on) => {
    const kept = [];
    for (let i = 0; i < list.length; i += 3) if (on.includes(place[list[i]])) kept.push(list[i], list[i+1], list[i+2]);
    return kept;
  };
  return Object.fromEntries(Object.entries(groups).map(([name, on]) => [name, netOf(all, [near, middle, coarse].map(list => pick(list, on)))]));
}
/** The cloth of the chest or the hips, a KIND on a CARRIER, from the net of the body under it. FLIPPED turns its triangles round. */
function onABody({ points, normals, inside, rows, columns, high, at }, kind, carrier, flipped) {
  const vertices = [], three = [0, 1, 2];
  for (let i = 0; i < rows; i++) for (let j = 0; j <= columns; j++) {
    const n = i*columns+j%columns;
    vertices.push(...three.map(k => inMetres(points[3*n+k])), ...three.map(k => normals[3*n+k]/finely), stuff[kind], carriers[carrier], 0, 1, (j+.125)/columns, (at[i]+.5)/high, 0);
  }
  const kept = step => (row, column) => ![0, step].every(i => [0, step].every(j => inside[Math.min(rows-1, row+i)*columns+(column+j)%columns]));
  return netOf(vertices, [1, 2, 4].map(step => woven(0, rows-1, columns, { flipped, step, kept:kept(step) })));
}
/** What lies between a hole in the cloth of the body, for the arms or the legs, and the bearing of the limb: where the limb begins, which way it goes when it hangs, and in which piece of cloth. */
const joints = {
  arm:{ from:side => [side*.174, .420, -.006], hangs:hanging, carriers:[carriers.leftShoulder, carriers.rightShoulder], least:.085 },
  leg:{ from:side => [side*.098, -.030, 0], hangs:standingLeg, carriers:[carriers.leftHip, carriers.rightHip], least:.050 },
};
/** The cloth of a shoulder or of the beginning of a leg, on a SIDE, -1 or 1, from the points around its HOLE: each a place on the body and the way in which the cloth leaves it. */
function fromAHole(limb, hole, side) {
  const { from:begins, hangs, carriers:both, least } = joints[limb], [low, wide] = jointAt[limb], vertices = [], grades = [], around = 96, down = hangs(side), beside = way => unit(plus(way, down, -dot(way, down))), over = beside(limb === 'arm' ? [0, 1, 0] : [side, 0, 0]), front = beside([0, 0, 1]), from = begins(side);
  const seam = share => { const x = share*around, i = Math.floor(x), f = x-i; return Array.from({ length:6 }, (_, k) => hole[6*(i%around)+k]*(1-f)+hole[6*((i+1)%around)+k]*f); };
  for (const [rows, columns] of fine.cap) {
    const start = vertices.length/numbersOfAVertex;
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= columns; j++) {
      const share = j/columns, angle = 2*Math.PI*share, place = seam(share), at = place.slice(0, 3), leaves = place.slice(3), to = plus(plus(from, down, low), plus(scaled(over, Math.cos(angle)), front, Math.sin(angle)), wide), far = long(plus(to, at, -1));
      // The cloth was cut for a limb that hangs.
      vertices.push(...at, ...leaves, stuff.cap, both[side < 0 ? 0 : 1], 0, 1, i/rows, share, Math.max(least, 1.03*far*(1+.20*(1-dot(leaves, down)))));
    }
    grades.push(woven(start, rows, columns, { flipped:side > 0 }));
  }
  return netOf(vertices, grades);
}
function limb(name, carrier) {
  const vertices = [], grades = [], [from, to] = shown[name];
  for (const [rows, columns] of fine[name]) {
    const start = vertices.length/numbersOfAVertex;
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= columns; j++) vertices.push(from+(to-from)*i/rows, 2*Math.PI*j/columns, 0, 0, 0, 0, stuff[name], carrier, 0, 1, 0, 0, 0);
    grades.push(woven(start, rows, columns, { flipped:true }));
  }
  return netOf(vertices, grades);
}
/** The five fingers of a glove, for the left hand with SIDE 1 and mirrored for the right one with -1. Near, every row of the file becomes two, because a finger bends sharply. */
function fingers({ points, normals, along, share, rows, columns }, side) {
  const vertices = [], steps = [1, 2, 5], grades = steps.map(() => []), three = [0, 1, 2], soft = v => { const t = Math.min(1, Math.max(0, v)); return t*t*(3-2*t); }, fine = 2*rows-1;
  for (let finger = 0; finger < 5; finger++) {
    const start = vertices.length/numbersOfAVertex;
    for (let i = 0; i < fine; i++) {
      const row = finger*rows+Math.floor(i/2), next = row+i%2, between = list => (list[row]+list[next])/2, far = between(along);
      for (let j = 0; j <= columns; j++) {
        const both = [row, next].map(r => 3*(r*columns+j%columns)), middle = list => three.map(k => (list[both[0]+k]+list[both[1]+k])/2), [x, y, z] = middle(points).map(inMetres), [u, v, w] = middle(normals).map(n => n/finely);
        vertices.push(side*x, y, z, side*u, v, w, stuff.finger, side > 0 ? carriers.leftHand : carriers.rightHand, fingerNumber(finger, soft((far+.22)/.40)), 1, j/columns, (between(share)*(rows-1)+.5)/rows, Math.max(0, far/3));
      }
    }
    steps.forEach((step, k) => grades[k].push(...woven(start, fine-1, columns, { step, down:k ? 2*step : 1, flipped:side > 0 })));
  }
  return netOf(vertices, grades);
}
/** The palm, the back of the hand and the ball of the thumb. Seen from above, a place on it is its place in the picture of its seams. */
function palm({ points, normals, finger, follows, near, middle, coarse }, side) {
  const vertices = [], three = [0, 1, 2];
  for (let i = 0; i < finger.length; i++) {
    const [x, y, z] = three.map(k => inMetres(points[3*i+k])), [u, v, w] = three.map(k => normals[3*i+k]/127);
    vertices.push(side*x, y, z, side*u, v, w, stuff.palm, side > 0 ? carriers.leftHand : carriers.rightHand, fingerNumber(finger[i], follows[i]/255), 1, (x+.064)/.128, (z+.070)/.172, 0);
  }
  const turned = list => side > 0 ? list : list.map((n, i) => list[i%3 ? i+(i%3 === 1 ? 1 : -1) : i]);
  return netOf(vertices, [near, middle, coarse].map(turned));
}
const { hips:onHips, chest:onChest, neckRing, folded, opened } = carriers;
/** Which hard parts are drawn together. */
const harness = { harness:[onChest, neckRing] }, gearOf = {
  pack:[onChest], folded:[folded], opened:[opened], belt:[onHips, carriers.leftThigh, carriers.rightThigh],
  leftLocks:[carriers.leftHand, carriers.leftArm, carriers.leftBearing], rightLocks:[carriers.rightHand, carriers.rightArm, carriers.rightBearing], leftBoot:[carriers.leftFoot, carriers.leftLeg], rightBoot:[carriers.rightFoot, carriers.rightLeg],
};
// Both the contact pass and the dressed actors need the very same palm
// and finger meshes. Share within a set, never between renderer lifetimes.
export function wardrobe(kit) {
  return kit.wardrobe ??= suitNets();
}

/** All nets of the suit, by their names. */
export async function suitNets() {
  const { chest:hard, torso, armholes, fingers:five, palm:hand, gear, hips, legholes } = await loadSuitModel('first-word-archive-suit-body'), holes = (list, i) => list.subarray(576*i, 576*(i+1));
  return {
    ...hardParts(harness, hard), ...hardParts(gearOf, gear), chest:onABody(torso, 'torso', 'chest', true), hips:onABody(hips, 'waist', 'hips', false),
    leftShoulder:fromAHole('arm', holes(armholes, 0), -1), rightShoulder:fromAHole('arm', holes(armholes, 1), 1), leftHip:fromAHole('leg', holes(legholes, 0), -1), rightHip:fromAHole('leg', holes(legholes, 1), 1),
    leftArm:limb('arm', carriers.leftArm), rightArm:limb('arm', carriers.rightArm), leftLeg:limb('leg', carriers.leftLeg), rightLeg:limb('leg', carriers.rightLeg),
    leftFingers:fingers(five, 1), rightFingers:fingers(five, -1), leftPalm:palm(hand, 1), rightPalm:palm(hand, -1),
  };
}
/** Lets a NET be drawn in a GRADE of detail from now on, 0 to 2. Two people share it, so whoever draws it says that every time. */
export const drawn = (net, grade) => net.setDrawRange(...net.userData.grades[Math.min(2, grade)]);
