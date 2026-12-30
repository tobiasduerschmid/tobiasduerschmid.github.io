import { stone } from '../crater-shape.mjs';
import { latticeNoise } from '../orbit-noise.mjs';
import { clipping, head } from './library-valley-light.mjs';
import { inRow, isRead } from './library-valley-places.mjs';

// The form of the monoliths. Each is a block of gray stone about a kilometre high, and none is a box any more: the top leans, corners have come off, every edge is worn and broken in its own way.
// What makes one different stands in a table on the graphics card. Near ones have a fine mesh and far ones a coarse one. What a coarser mesh cannot show is gone before one of them changes over.

const f = x => x.toFixed(6), perRow = 256, texels = 5;
/** How often a side is divided, across, up and along, and how near the monoliths are that are drawn like this, in kilometres. */
export const meshes = [{ divided:[8, 180, 64], until:2.2 }, { divided:[4, 60, 22], until:6.5 }, { divided:[2, 20, 8], until:17 }, { divided:[1, 1, 2], until:Infinity }];
const shortest = meshes.map(({ divided }) => 1.1/divided[1]);

/** For every shader that puts something on a monolith: what the table says about it, and how it stands. */
export const instance = `
${latticeNoise}
layout(location=0) in vec3 corner;   // a place on the block, from -1 to 1
layout(location=1) in vec3 facing;   // the face to which it belongs
layout(location=2) in uint which;    // the number of the monolith in the table
uniform highp sampler2D table;
uniform float finest;                // how long the shortest edge of this mesh is, in kilometres
uniform vec2 overBy;                 // between these distances everything goes that only this mesh can show
// Where it stands and its number; how tall it is, how it is turned and leans, and whether somebody reads it; its row, its place in the row, how wide it is and how far beside its place; its top; and what it shows.
struct Stone { vec4 where, shape, slot, top, shows; };
Stone stoneOf(uint n) {
  ivec2 at=ivec2(int(n%${perRow}u)*${texels},int(n/${perRow}u));
  return Stone(texelFetch(table,at,0),texelFetch(table,at+ivec2(1,0),0),texelFetch(table,at+ivec2(2,0),0),texelFetch(table,at+ivec2(3,0),0),texelFetch(table,at+ivec2(4,0),0));
}
float thickOf(Stone s) { return ${f(stone.thick)}*(s.shape.w > .5 ? 1. : .84+.36*lattice(vec2(s.where.w,71.)).x); }
float even(vec2 at) { float i=floor(at.x), u=fract(at.x); return mix(lattice(vec2(i,at.y)).x,lattice(vec2(i+1.,at.y)).x,u*u*(3.-2.*u)); }
// How far an edge is gone ALONG it: never quite straight, here and there a chip, and near the upper corners more. WAVES that this mesh cannot show are left out, before another one takes over.
float gone(float edge,float along,float toCorner,Stone s,float far_) {
  float seed=s.where.w*8.+edge, leaves=1.-smoothstep(overBy.x,overBy.y,far_);
  float shown_=1., sum=.0034*even(vec2(along*6.+17.,seed+1000.))*smoothstep(5.,2.,6.*finest*4.);
  float fades=smoothstep(.34,.12,19.*finest)*mix(1.,leaves,step(.12,38.*finest)), a=even(vec2(along*19.+7.,seed)), b=even(vec2(along*57.+3.,seed+3000.));
  sum+=fades*(.0100*pow(a,5.)*(.45+b)+.0016*a);
  float small_=smoothstep(.34,.12,57.*finest)*mix(1.,leaves,step(.12,114.*finest));
  sum+=small_*(.0011*b+.0052*pow(even(vec2(along*83.+11.,seed+5000.)),7.));
  float finer=smoothstep(.34,.12,210.*finest)*mix(1.,leaves,step(.12,420.*finest));
  sum+=finer*.0011*even(vec2(along*210.+5.,seed+7000.));
  return sum+smoothstep(.30,.10,9.*finest)*.034*pow(even(vec2(3.,seed+6000.)),5.)*smoothstep(.09,.0,toCorner);
}
// A mesh has a column exactly where the top breaks off, whatever its fineness. Z goes from -1 to 1.
float breaksAt(Stone s) { return sign(s.top.z)*(1.-2.*abs(s.top.z)); }
float columnAt(float z,Stone s) {
  float at=breaksAt(s), many=${meshes.map(({ divided }, n) => n === meshes.length-1 ? f(divided[2]) : `finest < ${f((shortest[n]+shortest[n+1])/2)} ? ${f(divided[2])}`).join(' : ')}, nearest=round((at+1.)*.5*many)/many*2.-1.;
  if (nearest < -.999 || nearest > .999) return z;
  return z < nearest ? mix(-1.,at,(z+1.)/(nearest+1.)) : mix(at,1.,(z-nearest)/(1.-nearest));
}
// How high the top is at a place of it, X across and Z along.
float topAt(vec2 at,Stone s) {
  float from=1.-2.*abs(s.top.z), lost=clamp((at.y*sign(s.top.z)-from)/(1.-from),0.,1.);
  return s.shape.x+s.top.y*at.x*.075+s.top.x*at.y*.5*s.slot.z-s.top.w*lost;
}
// How far a corner of a face is drawn back from the edge of the block. BEVEL is how wide every edge is worn.
vec3 drawnBack(float bevel,vec3 at,Stone s,float far_) {
  vec3 onEdge=step(.999,abs(corner)), back;
  float sx=step(0.,corner.x), sz=step(0.,corner.z), tall=topAt(vec2(corner.x,at.z),s), half_=.5*s.slot.z, thick=.5*thickOf(s);
  float up=.5*(corner.y+1.)*tall, z=at.z*half_, x=corner.x*thick;
  float upright=bevel+gone(sx+2.*sz,up,tall-up,s,far_), long_=bevel+gone(4.+sx,z+1.,half_-abs(z),s,far_), short_=bevel+gone(6.+sz,x+1.,thick-abs(x),s,far_);
  if (abs(facing.x) > .5) back=vec3(0.,long_,upright); else if (abs(facing.z) > .5) back=vec3(upright,short_,0.); else back=vec3(long_,0.,short_);
  return sign(corner)*onEdge*back*vec3(1.,step(0.,corner.y),1.);
}
// The corner on the block itself, before anything has worn it: X across, Y up, Z along from its middle. It gets a little narrower towards the top.
vec3 onBlock(vec3 at,Stone s) {
  float narrow=1.-(s.shape.w > .5 ? .006 : .035*lattice(vec2(s.where.w,73.)).y)*.5*(corner.y+1.);
  return vec3(corner.x*.5*thickOf(s)*narrow,mix(-.05,topAt(vec2(corner.x,at.z),s),.5*(corner.y+1.)),at.z*.5*s.slot.z*narrow);
}
vec3 leant(vec3 p,Stone s) { float c=cos(s.shape.z), n=sin(s.shape.z); return vec3(p.x*c+p.y*n,p.y*c-p.x*n,p.z); }
vec3 turnedRound(vec3 p,Stone s) { float c=cos(s.shape.y), n=sin(s.shape.y); return vec3(p.x*c-p.z*n,p.y,p.x*n+p.z*c); }
vec3 standing(vec3 local,Stone s) { return s.where.xyz+turnedRound(leant(local+vec3(0.,0.,s.slot.w),s),s); }`;

export const shadowVertex = `${head}
${instance}
uniform mat4 fromLight;
void main() {
  Stone s=stoneOf(which);
  vec3 at=vec3(corner.xy,columnAt(corner.z,s));
  gl_Position=fromLight*vec4(standing(onBlock(at,s)-drawnBack(.004,at,s,0.),s),1.);
}`;
export const shadowFragment = `${head}
void main() {}`;

export const monolithVertex = `${head}
${instance}
${clipping}
out vec3 place;
out vec3 local;         // across, up from the foot, and along from its middle
out vec3 bent;
flat out vec4 mine;     // its number, how tall it is, its row and its place in the row
flat out vec4 stands;   // the cosine and sine of its turn, how wide it is, and how far beside its place
flat out vec4 shows;
flat out vec2 foot;     // where it stands
flat out float read_;   // 1 if somebody reads it
flat out float worn;    // how much of what is drawn as an edge is one
flat out float thick;
out vec3 block;         // where this is on the block, from -1 to 1
uniform float texel;    // the size of a pixel at a distance of one
void main() {
  Stone s=stoneOf(which);
  // How an edge is worn the faces show themselves. This is only the last bit between them, about a pixel wide, so that no edge is a razor. From afar it is wider than what is worn, and then it is darker by as much.
  float far_=distance(s.where.xyz+vec3(0.,.5*s.shape.x,0.),eye), bevel=clamp(1.3*texel*far_,.0010,.045);
  vec3 at=vec3(corner.xy,columnAt(corner.z,s));
  worn=min(1.,.0042/bevel);
  thick=thickOf(s);
  block=at;
  local=onBlock(at,s)-drawnBack(bevel,at,s,far_);
  place=standing(local,s);
  bent=turnedRound(leant(facing,s),s);
  mine=vec4(s.where.w,s.shape.x,s.slot.xy);
  stands=vec4(cos(s.shape.y),sin(s.shape.y),s.slot.zw);
  shows=s.shows;
  foot=s.where.xz;
  read_=s.shape.w;
  gl_Position=clipped(place);
}`;

/** A block whose faces and worn edges are DIVIDED so often, across, up and along. Every corner knows the face to which it belongs, and between the faces lie strips whose light bends over. */
function* block(divided) {
  const corners = [], index = [], known = new Map();
  const place = (axis, side, u, v) => { const p = []; p[axis] = side; p[(axis+1)%3] = u; p[(axis+2)%3] = v; return p; };
  function at(p, axis) {
    const key = [...p.map(v => v.toFixed(4)), axis].join();
    if (!known.has(key)) {
      known.set(key, corners.length/6);
      corners.push(...p, ...[0, 1, 2].map(i => i === axis ? p[i] : 0));
    }
    return known.get(key);
  }
  const quad = (a, b, c, d) => index.push(a, b, c, a, c, d), step = (n, many) => 2*n/many-1;
  for (let axis = 0; axis < 3; axis++) for (const side of [-1, 1]) {
    // Nobody ever sees the bottom.
    if (axis === 1 && side < 0) continue;
    const [us, vs] = [divided[(axis+1)%3], divided[(axis+2)%3]];
    for (let u = 0; u < us; u++) for (let v = 0; v < vs; v++) if (v%64 === 0 && (yield), true) quad(...[[u, v], [u+1, v], [u+1, v+1], [u, v+1]].map(([a, b]) => at(place(axis, side, step(a, us), step(b, vs)), axis)));
  }
  for (let axis = 0; axis < 3; axis++) for (const u of [-1, 1]) for (const v of [-1, 1]) for (let n = 0; n < divided[axis]; n++) {
    const a = place(axis, step(n, divided[axis]), u, v), b = place(axis, step(n+1, divided[axis]), u, v), one = (axis+1)%3, two = (axis+2)%3;
    if (a[1] < 0 && b[1] < 0 && axis !== 1) continue;
    quad(at(a, one), at(b, one), at(b, two), at(a, two));
  }
  for (const x of [-1, 1]) for (const z of [-1, 1]) index.push(...[0, 1, 2].map(axis => at([x, 1, z], axis)));
  return { corners:new Float32Array(corners), index:corners.length/6 > 65535 ? new Uint32Array(index) : new Uint16Array(index) };
}

/** The four meshes. They are the same for every kind of monolith. A generator, because the finest takes a while. */
export function* uploadMeshes(gl, store) {
  const made = [];
  for (const [n, { divided, until }] of meshes.entries()) {
    const { corners, index } = yield* block(divided), array = store.array(), kind = index instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
    gl.bindVertexArray(array);
    store.buffer(gl.ELEMENT_ARRAY_BUFFER, index);
    store.buffer(gl.ARRAY_BUFFER, corners);
    for (const place of [0, 1]) { gl.enableVertexAttribArray(place); gl.vertexAttribPointer(place, 3, gl.FLOAT, false, 24, 12*place); }
    const chosen = store.buffer(gl.ARRAY_BUFFER, new Uint16Array(1));
    gl.enableVertexAttribArray(2);
    gl.vertexAttribIPointer(2, 1, gl.UNSIGNED_SHORT, 0, 0);
    gl.vertexAttribDivisor(2, 1);
    gl.bindVertexArray(null);
    made.push({ until, finest:shortest[n], overBy:n < meshes.length-1 ? [.72*until, .98*until] : [1e6, 2e6],
      /** Draws the monoliths of the bound table that have these NUMBERS. */
      draw(numbers) {
        if (!numbers.length) return;
        gl.bindVertexArray(array);
        gl.bindBuffer(gl.ARRAY_BUFFER, chosen);
        gl.bufferData(gl.ARRAY_BUFFER, new Uint16Array(numbers), gl.STREAM_DRAW);
        gl.drawElementsInstanced(gl.TRIANGLES, index.length, kind, 0, numbers.length);
        gl.bindVertexArray(null);
      } });
  }
  return made;
}

/** Lays STONES into a table on the graphics card. CONTENTS says what each shows, see library-valley-contents.mjs. */
export function uploadStones(gl, store, stones, contents) {
  const rows = Math.ceil(stones.length/perRow), values = new Float32Array(4*texels*perRow*rows);
  stones.forEach((one, n) => {
    const { i, j, x, y, z, number, tall, turn, lean, wide, aside, tops, broken } = one;
    values.set([x, y, z, number, tall, turn, lean, one.read ?? isRead(one) ? 1 : 0, i, one.place ?? ((j%inRow)+inRow)%inRow, wide, aside, ...tops, ...broken, ...contents[n]], 4*texels*n);
  });
  const table = store.texture();
  gl.bindTexture(gl.TEXTURE_2D, table);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, texels*perRow, rows, 0, gl.RGBA, gl.FLOAT, values);
  for (const name of ['MIN_FILTER', 'MAG_FILTER']) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_'+name], gl.NEAREST);
  return { table, stones };
}

/** The numbers of the STONES that a camera sees, one list for each mesh. Whoever is farther away than a mesh is made for goes to the next. */
export function inSight(stones, { eye, look, focal }) {
  const lists = meshes.map(() => []), wide = Math.hypot(800, focal)/focal, high = Math.hypot(450, focal)/focal;
  stones.forEach(({ x, y, z, tall }, n) => {
    const dx = x-eye[0], dy = y+.5*tall-eye[1], dz = z-eye[2], round = .5*tall+.12;
    const right = dx*look[0]+dy*look[1]+dz*look[2], up = dx*look[3]+dy*look[4]+dz*look[5], ahead = -(dx*look[6]+dy*look[7]+dz*look[8]);
    if (ahead < -round || Math.abs(right) > ahead*800/focal+round*wide || Math.abs(up) > ahead*450/focal+round*high) return;
    const far = Math.hypot(dx, dy, dz);
    lists[meshes.findIndex(({ until }) => far < until)].push(n);
  });
  return lists;
}
