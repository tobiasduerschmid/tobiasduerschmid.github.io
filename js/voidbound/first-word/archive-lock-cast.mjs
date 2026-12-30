import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { castMaterials } from './archive-hall-bronze.mjs';
import { loadKit } from './archive-hall-kit.mjs';
import { ceiling } from './archive-lock-shapes.mjs';
import { there } from './archive-staging.mjs';
import { around, betweenAt, lock, ring, stemAt, wall } from './glass-lock-measures.mjs';

// The bronze of the lock. Its parts come from tools/lock-door, which builds them on the workbench of the hall, so that both are of one casting: the ring at its foot, half a metre deep, the twelve petals of its floor, the wall with its shelves, the ceiling with a smaller flower as its hatch, and the beams that carry all of it. In the frame of a part
// x goes to the side, y away from the axis, or for a petal from its hinge to the middle of the flower, and z up. The floor of the lock is 0 in here.

const up = new T.Vector3(0, 1, 0), size = new T.Vector3(), matrix = new T.Matrix4();
/** How a part is turned whose y goes level along WAY and whose z goes up. */
const turnedTo = way => new T.Quaternion().setFromRotationMatrix(matrix.makeBasis(new T.Vector3().crossVectors(way, up), way, up));
const outAt = angle => there(around(1, angle, 0));
/** So much smaller than the floor is the hatch in the ceiling. */
const hatch = .742/ring.inner;

/** Tells the bronze of the hall where its parts stand in here. NUMBER is that of the member to which a piece belongs, which decides how light its casting is, and that of the piece itself, so that no two of them have aged alike. In a part z goes up, and what runs down over it does so along y in the hall. */
function standing(material, shared) {
  const cast = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => 'in the lock '+key;
  material.onBeforeCompile = (shader, renderer) => {
    cast.call(material, shader, renderer);
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = 'attribute vec4 turns; attribute vec2 number; varying vec3 vHallAt, vThere;\n'+shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vTurn=turns; vChance=fract(number.x*.618034); vHallAt=position.xzy+number.y*vec3(3.7,1.9,2.3);').replace('#include <project_vertex>', '#include <project_vertex>\n  vThere=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;');
    shader.fragmentShader = `varying vec3 vHallAt, vThere; uniform vec3 lampsAt[2]; uniform float lampsOn[2], glows; uniform vec4 fromRoom;\n`+shader.fragmentShader.replace('#include <opaque_fragment>', `${inTheGas}\n#include <opaque_fragment>`);
  };
  return material;
}
/**
 * Gas throws light aside, so whatever is near a lamp is lit a little by the bright gas around it, wherever the lamp shines, and the edges of the open petals by the bright room over them. The lights of three.js know nothing of that. `glows` says how much there is of it.
 */
const inTheGas = `
  if (glows > 0.) {
    vec3 faces=inverseTransformDirection(normal,viewMatrix), sum=vec3(0.);
    for (int k=0;k<2;k++) { vec3 d=lampsAt[k]-vThere; float far2=dot(d,d); sum+=vec3(.80,.92,1.)*lampsOn[k]*max((dot(faces,d)*inversesqrt(far2)+.25)/1.25,0.)/(far2+.35); }
    vec3 d=fromRoom.xyz-vThere; float far2=dot(d,d); sum+=vec3(.80,.90,1.)*fromRoom.w*max((dot(faces,d)*inversesqrt(far2)+.40)/1.40,0.)/(far2+.30);
    outgoingLight+=(diffuseColor.rgb+.04)*sum*glows*mix(.25,1.,kitOpen);
  }`;
/** MANY pieces of one part, each of which can stand somewhere and be turned. MEMBER tells to which member of the lock the K-th belongs. */
function createPieces(shape, material, many, member = k => k+1) {
  const mesh = new T.InstancedMesh(shape, material, many), turns = new T.InstancedBufferAttribute(new Float32Array(4*many), 4);
  shape.setAttribute('turns', turns);
  shape.setAttribute('number', new T.InstancedBufferAttribute(Float32Array.from({ length:2*many }, (_, i) => i%2 ? (i >> 1)+1 : member(i >> 1)), 2));
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  return {
    mesh,
    stand(k, place, turn, large = 1) {
      mesh.setMatrixAt(k, matrix.compose(place, turn, size.setScalar(large)));
      turns.setXYZW(k, ...turn);
      mesh.instanceMatrix.needsUpdate = turns.needsUpdate = true;
    },
  };
}

/**
 * Everything of bronze: { root, live({ turns, whole }), mirrors(inside, below), dispose }. TURNS says how far each petal hangs down, in radians. SHARED are the numbers that all of the lock has in common. While we are in the room, only the bays with these numbers, SEEN, stand there, because our camera is where the others would be; it is WHOLE when
 * we look at it from below. MIRRORS says what metal mirrors in the room, and what it does under it.
 */
export async function createCast({ renderer, rest, fineness = 2 }, shared, seen) {
  const [walls, door] = await Promise.all([loadKit(['lock-bay'], { renderer, rest, size:[512, 1024, 2048][fineness] }), loadKit(['lock-throat', 'lock-petal', 'lock-lid', 'lock-hanger'], { renderer, rest, size:[512, 1024, 1024][fineness] })]);
  const [inRoom, atFoot] = (await Promise.all([castMaterials(walls), castMaterials(door)])).map(({ near }) => standing(near, shared)), root = new T.Group(), all = Array.from({ length:lock.stems }, (_, n) => n), one = () => 1;
  const bays = [...seen, ...all.filter(n => !seen.includes(n))], rows = Array.from({ length:wall.rows }, (_, row) => row);
  // Only the wall is so near that one sees its rivets stand out. Those of the others are in the picture of their surface.
  const wallOf = createPieces(walls.parts['lock-bay'].full, inRoom, bays.length*wall.rows, one), throat = createPieces(door.parts['lock-throat'].plain, atFoot, lock.stems, one), lid = createPieces(door.parts['lock-lid'].plain, atFoot, lock.stems, one), petals = createPieces(door.parts['lock-petal'].plain, atFoot, 2*lock.stems), carriers = createPieces(door.parts['lock-hanger'].plain, atFoot, lock.stems);
  bays.forEach((n, i) => rows.forEach(row => wallOf.stand(i*wall.rows+row, new T.Vector3(0, wall.first+row*wall.row, 0), turnedTo(outAt(betweenAt(n))))));
  for (const n of all) for (const [ring_, high] of [[throat, 0], [lid, ceiling]]) ring_.stand(n, new T.Vector3(0, high, 0), turnedTo(outAt(betweenAt(n))));
  for (const n of all) carriers.stand(n, new T.Vector3(), turnedTo(outAt(stemAt(n))));
  // The hatch in the ceiling is the same flower, only smaller. It has shut behind them.
  for (const n of all) petals.stand(lock.stems+n, there(around(hatch*ring.inner, betweenAt(n), ceiling+.062)), turnedTo(outAt(betweenAt(n)).negate()), hatch);
  for (const { mesh } of [throat, petals]) mesh.castShadow = true;
  const pieces = [wallOf, throat, lid, petals, carriers];
  root.add(...pieces.map(({ mesh }) => mesh));
  const hinges = all.map(n => ({ at:there(around(ring.inner, betweenAt(n), 0)), shut:turnedTo(outAt(betweenAt(n)).negate()) })), bent = new T.Quaternion(), sideways = new T.Vector3(1, 0, 0), now = new T.Quaternion();
  return {
    root,
    live({ turns, whole }) {
      wallOf.mesh.count = (whole ? lock.stems : seen.length)*wall.rows;
      carriers.mesh.visible = whole;
      hinges.forEach(({ at, shut }, n) => petals.stand(n, at, now.copy(shut).multiply(bent.setFromAxisAngle(sideways, -turns[n]))));
    },
    mirrors(inside, below) { Object.assign(inRoom, { envMap:inside }); Object.assign(atFoot, { envMap:below }); },
    dispose() { for (const { mesh } of pieces) mesh.dispose(); for (const one of [walls, door, inRoom, atFoot]) one.dispose(); },
  };
}
