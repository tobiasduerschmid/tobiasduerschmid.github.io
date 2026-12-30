import { stone } from '../crater-shape.mjs';
import { bulkNoise } from '../orbit-noise.mjs';
import { clipping, head, setting } from './library-valley-light.mjs';
import { city, isRead } from './library-valley-places.mjs';

// The dust at the feet of the monoliths. There is no wind that could drift it there: everything that has hit the floor in a very long time has thrown some of it against them. So a bank goes around every foot,
// higher here and lower there, and nowhere does a stone meet the floor in a straight line. It is drawn with the shader of the ground, so it has the same dust and the same light.

/** From here on they are too small to be seen, in kilometres. */
const farthest = 11;
export const bankVertex = `${head}
layout(location=0) in vec4 edge;  // a place on the foot, from -1 to 1 along its thickness and its width, and the way from there outwards
layout(location=1) in float off;  // 0 at the stone, 1 where the bank ends
layout(location=2) in vec4 stone; // the middle of the foot, its width, and how it is turned
layout(location=3) in vec2 one;   // how high the bank may be, and how thick the monolith is
${setting}
${bulkNoise}
${clipping}
out vec3 place;
out vec2 heap;
out float dark;
void main() {
  float c=cos(stone.w), s=sin(stone.w); mat2 turned=mat2(c,s,-s,c);
  vec2 way=turned*edge.zw, foot=stone.xy+turned*(edge.xy*.5*vec2(one.y,stone.z));
  float first=.5+.5*lump(vec3(foot*3.3+way*.3,2.)), second=.5+.5*lump(vec3(foot*9.7+way*.5,5.)), third=.5+.5*lump(vec3(foot*31.+way*.4,8.));
  float high=one.x*(.16+.95*first*first+.40*second*first+.14*third)*smoothstep(${farthest.toFixed(1)},${(.65*farthest).toFixed(2)},distance(stone.xy,eye.xz)), wide=.004+high*(1.7+1.5*second), left=1.-off;
  vec2 q=foot+way*(wide*off-.003);
  place=vec3(q.x,craterGround(q)+high*left*left*(1.+.35*off)-.0006*off,q.y);
  heap=way*high/wide*1.8*left;
  dark=0.;
  gl_Position=clipped(place);
}`;

/** The first number that `lattice` of orbit-noise.mjs gives for the cell [NUMBER, 71]. */
function chance(number) {
  let h = Math.imul(number, 1597334677)+Math.imul(71, 3812015801)>>>0;
  h = Math.imul((h ^ h>>>16)>>>0, 2246822519)>>>0;
  return ((h ^ h>>>13)>>>0)/4294967296;
}
/** The ring around a foot, from the stone outwards. */
function ring() {
  const around = [], sides = [[1, 0, 14], [0, 1, 5], [-1, 0, 14], [0, -1, 5]], offs = [0, .10, .26, .52, 1];
  for (const [n, [x, z, many]] of sides.entries()) {
    // Along one side, and then around the corner to the next.
    for (let i = 0; i < many; i++) { const t = 2*(i+.5)/many-1; around.push(x ? [x, x*t, x, 0] : [-z*t, z, 0, z]); }
    const [nx, nz] = sides[(n+1)%4], corner = [x || nx, z || nz];
    for (let i = 0; i < 5; i++) { const a = (i/4)*Math.PI/2; around.push([...corner, x*Math.cos(a)+nx*Math.sin(a), z*Math.cos(a)+nz*Math.sin(a)]); }
  }
  const corners = offs.flatMap(off => around.flatMap(edge => [...edge, off])), index = [], many = around.length;
  for (let k = 0; k < offs.length-1; k++) for (let i = 0; i < many; i++) { const a = k*many+i, b = k*many+(i+1)%many; index.push(a, b, a+many, b, b+many, a+many); }
  return { corners:new Float32Array(corners), index:new Uint16Array(index) };
}

/** The banks. DRAW draws those that a camera can see with the program that is in use. */
export function uploadBanks(gl, store) {
  const { corners, index } = ring(), array = store.array();
  // On the reading wall signs stand near the floor, so the dust lies lower there. The others are not equally thick, see thickOf in library-valley-stones.mjs.
  const all = city.map(one => ({ x:one.x-one.aside*Math.sin(one.turn), z:one.z+one.aside*Math.cos(one.turn), wide:one.wide, turn:one.turn, most:isRead(one) ? .016 : .030, thick:stone.thick*(isRead(one) ? 1 : .84+.36*chance(one.number)) })), numbers = new Float32Array(6*all.length);
  gl.bindVertexArray(array);
  store.buffer(gl.ELEMENT_ARRAY_BUFFER, index);
  store.buffer(gl.ARRAY_BUFFER, corners);
  for (const [place, many, from] of [[0, 4, 0], [1, 1, 16]]) { gl.enableVertexAttribArray(place); gl.vertexAttribPointer(place, many, gl.FLOAT, false, 20, from); }
  const each = store.buffer(gl.ARRAY_BUFFER, numbers);
  for (const [place, many, from] of [[2, 4, 0], [3, 2, 16]]) { gl.enableVertexAttribArray(place); gl.vertexAttribPointer(place, many, gl.FLOAT, false, 24, from); gl.vertexAttribDivisor(place, 1); }
  gl.bindVertexArray(null);
  return {
    draw({ eye, look, focal }) {
      const wide = 800/focal, round = .6*Math.hypot(1, wide);
      let many = 0;
      for (const { x, z, wide:w, turn, most, thick } of all) {
        const dx = x-eye[0], dz = z-eye[2], ahead = -(dx*look[6]-eye[1]*look[7]+dz*look[8]), right = dx*look[0]-eye[1]*look[1]+dz*look[2];
        if (dx*dx+dz*dz < farthest*farthest && ahead > -.6 && Math.abs(right) < Math.max(0, ahead)*wide+round) numbers.set([x, z, w, turn, most, thick], 6*many++);
      }
      if (!many) return;
      gl.bindVertexArray(array);
      gl.bindBuffer(gl.ARRAY_BUFFER, each);
      gl.bufferData(gl.ARRAY_BUFFER, numbers.subarray(0, 6*many), gl.STREAM_DRAW);
      gl.drawElementsInstanced(gl.TRIANGLES, index.length, gl.UNSIGNED_SHORT, 0, many);
      gl.bindVertexArray(null);
    },
  };
}
