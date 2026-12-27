import { ground } from '../../crater-shape.mjs';
import { bulkNoise, latticeNoise } from '../../orbit-noise.mjs';
import { glowLook } from './library-valley-glow.mjs';
import { clipping, developing, head, lights, setting } from './library-valley-light.mjs';
import { city, emptyPart, reach } from './library-valley-places.mjs';
import { bitByBit } from './library-valley-passes.mjs';
import { skinLook } from './library-valley-skin.mjs';

// What lies around: fragments that have come off the monoliths, at their feet, boulders all over the floor, and blocks that have rolled down from the wall. Each has a form of its own, and always the same
// place. From far away a small one is less than a pixel, and it shrinks to nothing before that.

/** Around and up, a ball of triangles, each cut into four as often as FINE says. */
function ball(fine) {
  const g = (1+Math.sqrt(5))/2, corners = [[-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0], [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g], [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1]].map(v => v.map(x => x/Math.hypot(...v)));
  let faces = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const known = new Map(), between = (a, b) => { const key = a < b ? `${a},${b}` : `${b},${a}`; if (!known.has(key)) { const m = corners[a].map((v, i) => v+corners[b][i]); known.set(key, corners.push(m.map(v => v/Math.hypot(...m)))-1); } return known.get(key); };
  for (let n = 0; n < fine; n++) faces = faces.flatMap(([a, b, c]) => { const [d, e, f] = [between(a, b), between(b, c), between(c, a)]; return [[a, d, f], [d, b, e], [f, e, c], [d, e, f]]; });
  return { corners:new Float32Array(corners.flat()), index:new Uint16Array(faces.flat()) };
}
/** Every rock as [x, y, z, half its size, what makes it different], in kilometres, sorted into squares of the floor, the largest first. */
const square = 1.5;
function* scattered() {
  let seed = 71;
  const next = () => { seed = (seed*1664525+1013904223)>>>0; return seed/4294967296; }, size = (least, most, how) => least*(most/least)**(next()**how), all = [];
  const put = (x, z, r) => all.push([x, ground(x, z)-.28*r, z, r, next()]);
  for (const { x, z, wide, aside, turn, broken } of city) {
    yield;
    // Where a corner has come off, more lies below it.
    const many = 5+Math.floor(7*next()+9*Math.min(1, broken[1]/.12)), c = Math.cos(turn), s = Math.sin(turn);
    for (let n = 0; n < many; n++) {
      const front = next() < .5 ? -1 : 1, narrow = next() < .22, along = (next()-.5)*(wide+.10), off = .006+.13*next()**1.7, u = narrow ? (next()-.5)*.2 : front*(.075+off), v = aside+(narrow ? front*(wide/2+off) : n%3 ? along : Math.sign(broken[0])*wide*(.5-.3*next()));
      put(x+u*c-v*s, z+u*s+v*c, size(.0035, n < 2 ? .046 : .020, 1.9));
    }
  }
  for (let n = 0; n < 15000; n++) {
    if (n%16 === 0) yield;
    const r = (reach+.6)*Math.sqrt(next()), a = 2*Math.PI*next(), x = r*Math.cos(a), z = r*Math.sin(a), swept = Math.abs(x-emptyPart[0]) < emptyPart[2] && Math.abs(z-emptyPart[1]) < emptyPart[3];
    if (!swept || next() < .25) put(x, z, size(.0032, swept ? .010 : .060, 2.7));
  }
  yield;
  for (let n = 0; n < 7000; n++) { const r = 32.7-1.9*next()**2, a = 2*Math.PI*next(); put(r*Math.cos(a), r*Math.sin(a), size(.014, .30, 2.4)); }
  // A boulder in the middle of a monolith would stick out of it.
  const near = new Map(); for (const one of city) { const key = `${Math.round(one.x)},${Math.round(one.z)}`; near.set(key, [...near.get(key) ?? [], one]); }
  const free = ([x, , z, r]) => ![-1, 0, 1].some(i => [-1, 0, 1].some(j => (near.get(`${Math.round(x)+i},${Math.round(z)+j}`) ?? []).some(one => { const c = Math.cos(one.turn), s = Math.sin(one.turn), dx = x-one.x, dz = z-one.z; return Math.abs(dx*c+dz*s) < .075+.2*r && Math.abs(-dx*s+dz*c-one.aside) < one.wide/2+.2*r; })));
  const squares = new Map();
  yield;
  for (const [n, one] of all.entries()) if (n%32 === 0 && (yield), free(one)) { const key = `${Math.floor(one[0]/square)},${Math.floor(one[2]/square)}`; if (!squares.has(key)) squares.set(key, []); squares.get(key).push(one); }
  yield;
  return [...squares].map(([key, list]) => { const [i, j] = key.split(',').map(v => (Number(v)+.5)*square); return { middle:[i, ground(i, j), j], rocks:list.sort((a, b) => b[3]-a[3]) }; });
}

const form = `
${latticeNoise}
${bulkNoise}
layout(location=0) in vec3 corner;
layout(location=1) in vec4 rock;   // where it lies, and half its size
layout(location=2) in float other; // what makes it different
// Broken stone: a few flat cuts, and a rough surface between them.
vec3 formed(vec3 v) {
  float s=other*91.; vec4 a=lattice(vec2(floor(other*4096.),13.)), b=lattice(vec2(floor(other*4096.),29.));
  vec3 long_=vec3(1.,.62+.30*a.x,.72+.45*a.y); float r=1.;
  vec3 one=normalize(a.xyz-.5), two=normalize(b.xyz-.5), three=normalize(vec3(a.w,b.w,a.x)-.5);
  r=min(r,.70/max(.2,dot(v,one))); r=min(r,.62/max(.2,dot(v,two))); r=min(r,.74/max(.2,dot(v,three))); r=min(r,.72/max(.2,-dot(v,one.zxy))); r=min(r,.66/max(.2,-dot(v,two.yzx)));
  r*=1.+.20*lump(v*1.9+s)+.09*lump(v*4.7+s)+.035*lump(v*11.+s);
  float turn=b.w*6.28; vec3 p=v*r*long_; return vec3(p.x*cos(turn)-p.z*sin(turn),p.y,p.x*sin(turn)+p.z*cos(turn));
}`;
const rockVertex = `${head}
${form}
${clipping}
uniform float least; // a rock whose size is less than this part of its distance is gone
out vec3 place;
flat out vec4 one;
out float high;
void main() {
  float far_=distance(rock.xyz,eye), size=rock.w*smoothstep(least,1.7*least,rock.w/far_);
  vec3 p=formed(corner); high=p.y; place=rock.xyz+size*p; one=vec4(rock.xyz,other);
  gl_Position=clipped(place);
}`;
export const rockShadowVertex = `${head}
${form}
uniform mat4 fromLight;
void main() { gl_Position=fromLight*vec4(rock.xyz+rock.w*formed(corner),1.); }`;
const rockFragment = `${head}
in vec3 place;
flat in vec4 one;
in float high;
out vec4 color;
uniform vec3 eye;
${setting}
${lights}
${developing}
${skinLook}
${glowLook}
void main() {
  vec3 dx=dFdx(place), dy=dFdy(place), n=normalize(cross(dx,dy)), to=normalize(eye-place), a=abs(n); if (dot(n,to) < 0.) n=-n;
  vec4 h=lattice(vec2(floor(one.w*4096.),47.));
  vec2 q=a.y > max(a.x,a.z) ? place.xz-one.xz : a.x > a.z ? place.zy-one.zy : place.xy-one.xy, ax=a.y > max(a.x,a.z) ? dx.xz : a.x > a.z ? dx.zy : dx.xy, ay=a.y > max(a.x,a.z) ? dy.xz : a.x > a.z ? dy.zy : dy.xy;
  vec4 rough=skinAt(q,19.,h,ax,ay);
  n=normalize(n+vec3(rough.x,rough.y*.5,-rough.y)*.7);
  float dust=smoothstep(.45,.85,n.y)*.8+smoothstep(.10,-.22,high)*.6, foot=smoothstep(-.30,.30,high);
  vec3 albedo=mix(vec3(.112,.112,.114)*mix(.7,1.25,h.x)*(1.+1.3*(rough.z-.47))*(1.-.4*rough.w),vec3(.112,.109,.106),clamp(dust,0.,.85));
  float in_=max(0.,dot(n,lampWay)), gold=platesAt(place,0.), open=in_ > 0. && gold > 0. ? overRim(place.xz,place.y)*unshaded(place,vec3(0.,1.,0.)) : 0.;
  vec3 c=goldKey*gold*open*in_*albedo+goldKey*vec3(1.,.62,.36)*albedo*gold*.110*(1.-.6*n.y);
  c+=albedo*starlight(n)*mix(1.4,.45,min(1.,gold*3.))*mix(.35,1.,foot)+albedo*(lampOn(place,n)+smallLampsOn(place,n)+floodOn(place,n));
  float blue=glowAt(place.xz); if (blue > 0.) c+=glowKey*blue*smoothstep(0.,dense.y,awakeAt(place.xz))*albedo*(.03+2.6*fromStones(place.xz))*(.4+.6*abs(n.x))*mix(.5,1.,foot);
  color=vec4(developed(c),1.);
}`;

export function createRocks(gl, store, programs, tell) {
  const pass = programs.ask(rockFragment, rockVertex), shadow = programs.ask(`${head}\nvoid main() {}`, rockShadowVertex);
  let squares, meshes;
  const most = 14000, numbers = new Float32Array(5*most);
  function mesh(fine) {
    const { corners, index } = ball(fine), array = store.array();
    gl.bindVertexArray(array);
    store.buffer(gl.ELEMENT_ARRAY_BUFFER, index);
    store.buffer(gl.ARRAY_BUFFER, corners);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    const each = store.buffer(gl.ARRAY_BUFFER, new Float32Array(5));
    for (const [place, many, from] of [[1, 4, 0], [2, 1, 16]]) { gl.enableVertexAttribArray(place); gl.vertexAttribPointer(place, many, gl.FLOAT, false, 20, from); gl.vertexAttribDivisor(place, 1); }
    gl.bindVertexArray(null);
    return (list, many) => {
      if (!many) return;
      gl.bindVertexArray(array);
      gl.bindBuffer(gl.ARRAY_BUFFER, each);
      gl.bufferData(gl.ARRAY_BUFFER, list.subarray(0, 5*many), gl.STREAM_DRAW);
      gl.drawElementsInstanced(gl.TRIANGLES, index.length, gl.UNSIGNED_SHORT, 0, many);
      gl.bindVertexArray(null);
    };
  }
  /** Draws with MESH the rocks for which TAKES is true, square by square. Within a square they come from the largest to the smallest, so REACHES, the least size there, ends it early. */
  function drawThose(mesh, reaches, takes) {
    let many = 0;
    for (const one of squares) {
      const least = reaches(one);
      for (const rock of one.rocks) { if (rock[3] < least || many === most) break; if (takes(rock)) { numbers.set(rock, 5*many); many++; } }
    }
    mesh(numbers, many);
  }
  return {
    pass,
    jobs:[bitByBit(function* () { squares = yield* scattered(); }), bitByBit(function* () { meshes = []; for (const fine of [1, 2, 4]) { meshes.push(mesh(fine)); yield; } })],
    /** The rocks that a CAMERA sees in a picture so many points WIDE. The program has been told everything about the light. */
    draw({ eye, look, focal }, width) {
      const least = .95/(focal*width/1600), wide = Math.hypot(800, focal)/focal, round = square*.75;
      tell.numbers(pass, { least });
      const reaches = ({ middle }) => {
        const d = middle.map((v, i) => v-eye[i]), ahead = -(d[0]*look[6]+d[1]*look[7]+d[2]*look[8]), right = d[0]*look[0]+d[1]*look[1]+d[2]*look[2];
        return ahead < -round || Math.abs(right) > Math.max(0, ahead)*800/focal+round*wide ? Infinity : least*Math.max(0, Math.hypot(...d)-round);
      };
      const share = rock => rock[3]/Math.hypot(rock[0]-eye[0], rock[1]-eye[1], rock[2]-eye[2]);
      drawThose(meshes[0], reaches, rock => { const s = share(rock); return s > least && s <= 6*least; });
      drawThose(meshes[1], reaches, rock => { const s = share(rock); return s > 6*least && s <= 22*least; });
      drawThose(meshes[2], reaches, rock => share(rock) > 22*least);
    },
    /** Their shadows: all that lie in a box, REACHES, and are larger than LEAST. */
    cast(matrix, reaches, least) {
      gl.useProgram(shadow.program);
      tell.lay(shadow, 'fromLight', matrix);
      drawThose(meshes[0], ({ middle }) => reaches(middle, square*.75) ? least : Infinity, () => true);
    },
  };
}
