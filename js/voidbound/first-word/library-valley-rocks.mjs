import { ground } from '../crater-shape.mjs';
import { ball } from './library-valley-ball.mjs';
import { glowLook } from './library-valley-glow.mjs';
import { clipping, developing, head, lights, setting } from './library-valley-light.mjs';
import { reliefLook } from './library-valley-near.mjs';
import { city, emptyPart, reach } from './library-valley-places.mjs';
import { bitByBit } from './library-valley-passes.mjs';
import { bulkNoise } from '../orbit-noise.mjs';

// What lies around: fragments that have come off the monoliths, at their feet, boulders all over the floor, and blocks that have rolled down from the wall. Each has a form of its own, and always the same
// place. From far away a small one is less than a pixel, and it shrinks to nothing before that.

/** Every rock as five numbers, x, y, z, half its size, and what makes it different, in kilometres. They are sorted into squares of the floor, and in each the largest come first. */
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
  // The nearer to the foot of the wall, the more of them.
  for (let n = 0; n < 7000; n++) {
    if (n%16 === 0) yield;
    const r = 32.75-2.4*(1-Math.sqrt(1-next())), a = 2*Math.PI*next();
    put(r*Math.cos(a), r*Math.sin(a), size(.014, .30, 2.4));
  }
  // A boulder in the middle of a monolith would stick out of it.
  const near = new Map(); for (const one of city) { const key = `${Math.round(one.x)},${Math.round(one.z)}`; near.set(key, [...near.get(key) ?? [], one]); }
  const free = ([x, , z, r]) => ![-1, 0, 1].some(i => [-1, 0, 1].some(j => (near.get(`${Math.round(x)+i},${Math.round(z)+j}`) ?? []).some(one => { const c = Math.cos(one.turn), s = Math.sin(one.turn), dx = x-one.x, dz = z-one.z; return Math.abs(dx*c+dz*s) < .075+.2*r && Math.abs(-dx*s+dz*c-one.aside) < one.wide/2+.2*r; })));
  const squares = new Map();
  yield;
  for (const [n, one] of all.entries()) if (n%32 === 0 && (yield), free(one)) { const key = `${Math.floor(one[0]/square)},${Math.floor(one[2]/square)}`; if (!squares.has(key)) squares.set(key, []); squares.get(key).push(one); }
  yield;
  const sorted = [];
  for (const [key, list] of squares) {
    yield;
    const [i, j] = key.split(',').map(v => (Number(v)+.5)*square);
    sorted.push({ middle:[i, ground(i, j), j], rocks:new Float32Array(list.sort((a, b) => b[3]-a[3]).flat()) });
  }
  return sorted;
}

const form = `
${setting}
${bulkNoise}
${reliefLook}
layout(location=0) in vec3 corner;
layout(location=1) in vec4 rock;   // where it lies, and half its size
layout(location=2) in float other; // what makes it different
// Broken stone.
vec3 formed(vec3 v) {
  float s=other*91.; vec4 a=lattice(vec2(floor(other*4096.),13.)), b=lattice(vec2(floor(other*4096.),29.));
  vec3 long_=vec3(1.,.62+.30*a.x,.72+.45*a.y); float r=1.;
  // Ten flat cuts all around, some near the middle and some far out, leave corners and edges. Only then come the small unevennesses.
  for (int k=0;k<10;k++) { vec4 c=lattice(vec2(floor(other*4096.)+7.*float(k),61.)); float up=1.-(float(k)+.5)*.2, around=2.39996*float(k)+1.1*(c.x-.5)+s; vec3 way=vec3(sqrt(1.-up*up)*vec2(cos(around),sin(around)),up).xzy; r=min(r,(.56+.30*c.y)/max(.15,dot(v,normalize(way+.35*(c.xyz-.5))))); }
  r=min(r,1.05)*(1.+.055*lump(v*3.1+s)+.035*lump(v*8.3+s)+.018*lump(v*19.+s));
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
  vec3 p=formed(corner), lies=rock.xyz+vec3(0.,reliefAt(rock.xz,rock.w),0.); high=p.y; place=lies+size*p; one=vec4(lies,other);
  gl_Position=clipped(place);
}`;
export const rockShadowVertex = `${head}
${form}
uniform mat4 fromLight;
void main() { gl_Position=fromLight*vec4(rock.xyz+vec3(0.,reliefAt(rock.xz,rock.w),0.)+rock.w*formed(corner),1.); }`;
export const rockFragment = `${head}
in vec3 place;
flat in vec4 one;
in float high;
out vec4 color;
uniform vec3 eye;
uniform sampler2D crag; // see library-valley-dust.mjs
${setting}
${lights}
${developing}
${glowLook}
void main() {
  vec3 dx=dFdx(place), dy=dFdy(place), n=normalize(cross(dx,dy)), to=normalize(eye-place), a=abs(n); if (dot(n,to) < 0.) n=-n;
  vec4 h=lattice(vec2(floor(one.w*4096.),47.));
  vec2 q=a.y > max(a.x,a.z) ? place.xz-one.xz : a.x > a.z ? place.zy-one.zy : place.xy-one.xy, ax=a.y > max(a.x,a.z) ? dx.xz : a.x > a.z ? dx.zy : dx.xy, ay=a.y > max(a.x,a.z) ? dy.xz : a.x > a.z ? dy.zy : dy.xy;
  q+=h.xy; vec4 rough=textureGrad(crag,q*5.3,ax*5.3,ay*5.3), fine=textureGrad(crag,q.yx*21.,ax.yx*21.,ay.yx*21.); vec2 lean=(rough.xy*2.-1.)*.7+(fine.yx*2.-1.)*.45;
  n=normalize(n+(a.y > max(a.x,a.z) ? vec3(lean.x,0.,lean.y) : a.x > a.z ? vec3(0.,lean.y,lean.x) : vec3(lean.x,lean.y,0.)));
  float dust=smoothstep(.55,.90,n.y)*.7+smoothstep(.05,-.24,high)*.6, foot=smoothstep(-.30,.30,high), open_=mix(.5,1.,smoothstep(.10,.60,rough.w*fine.w));
  vec3 albedo=mix(vec3(.092)*mix(.65,1.25,h.x)*(.10+1.15*(rough.z+fine.z)),vec3(.074,.072,.070),clamp(dust,0.,.85));
  float in_=max(0.,dot(n,lampWay)), gold=platesAt(place,0.), open=in_ > 0. && gold > 0. ? overRim(place.xz,place.y)*unshaded(place,vec3(0.,1.,0.)) : 0.;
  vec3 c=goldKey*gold*open*open_*in_*albedo+goldKey*vec3(1.,.62,.36)*albedo*gold*.110*(1.-.6*n.y);
  c+=albedo*starlight(n)*mix(1.4,.45,min(1.,gold*3.))*mix(.35,1.,foot)+albedo*(lampOn(place,n)+smallLampsOn(place,n)+floodOn(place,n));
  float blue=glowAt(place.xz); if (blue > 0.) c+=glowKey*blue*smoothstep(0.,dense.y,awakeAt(place.xz))*albedo*(.03+2.6*fromStones(place.xz))*(.4+.6*abs(n.x))*mix(.5,1.,foot);
  color=vec4(developed(c),1.);
}`;

export function createRocks(gl, store, programs, tell) {
  const pass = programs.ask(rockFragment, rockVertex), shadow = programs.ask(`${head}\nvoid main() {}`, rockShadowVertex);
  /** So many rocks of one kind can be drawn at once. A kind is a ball cut as finely as its rocks need, and the list of those rocks that are drawn with it in this picture. */
  const most = 14000;
  let squares, kinds;
  function kindOf(fine) {
    const { corners, faces } = ball(fine), index = new Uint16Array(faces.flat()), array = store.array(), numbers = new Float32Array(5*most);
    gl.bindVertexArray(array);
    store.buffer(gl.ELEMENT_ARRAY_BUFFER, index);
    store.buffer(gl.ARRAY_BUFFER, new Float32Array(corners.flat()));
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    const each = store.buffer(gl.ARRAY_BUFFER, new Float32Array(5));
    for (const [place, many, from] of [[1, 4, 0], [2, 1, 16]]) { gl.enableVertexAttribArray(place); gl.vertexAttribPointer(place, many, gl.FLOAT, false, 20, from); gl.vertexAttribDivisor(place, 1); }
    gl.bindVertexArray(null);
    const kind = {
      numbers, many:0,
      draw() {
        if (!kind.many) return;
        gl.bindVertexArray(array);
        gl.bindBuffer(gl.ARRAY_BUFFER, each);
        gl.bufferData(gl.ARRAY_BUFFER, numbers.subarray(0, 5*kind.many), gl.STREAM_DRAW);
        gl.drawElementsInstanced(gl.TRIANGLES, index.length, gl.UNSIGNED_SHORT, 0, kind.many);
        gl.bindVertexArray(null);
      },
    };
    return kind;
  }
  /**
   * Draws each rock as the kind that KINDFOR gives for its place and size, or not at all. This goes through thousands of them in every picture, so it asks for each only once. Within a square they come from the largest to
   * the smallest, so REACHES, the least size there, ends it early.
   */
  function drawThose(reaches, kindFor) {
    for (const kind of kinds) kind.many = 0;
    for (const { middle, rocks } of squares) {
      const least = reaches(middle);
      for (let at = 0; at < rocks.length && rocks[at+3] >= least; at += 5) {
        const kind = kindFor(rocks[at], rocks[at+1], rocks[at+2], rocks[at+3]);
        if (!kind || kind.many === most) continue;
        const to = 5*kind.many++;
        for (let i = 0; i < 5; i++) kind.numbers[to+i] = rocks[at+i];
      }
    }
    for (const kind of kinds) kind.draw();
  }
  return {
    pass,
    jobs:[bitByBit(function* () { squares = yield* scattered(); }), bitByBit(function* () { kinds = []; for (const fine of [1, 2, 4]) { kinds.push(kindOf(fine)); yield; } })],
    /** The rocks that a CAMERA sees in a picture so many points WIDE. The program has been told everything about the light. */
    draw({ eye:[eyeX, eyeY, eyeZ], look, focal }, width) {
      const least = .95/(focal*width/1600), wide = Math.hypot(800, focal)/focal, round = square*.75, [coarse, middling, fine] = kinds;
      tell.numbers(pass, { least });
      drawThose(([x, y, z]) => {
        const dx = x-eyeX, dy = y-eyeY, dz = z-eyeZ, ahead = -(dx*look[6]+dy*look[7]+dz*look[8]), right = dx*look[0]+dy*look[1]+dz*look[2];
        return ahead < -round || Math.abs(right) > Math.max(0, ahead)*800/focal+round*wide ? Infinity : least*Math.max(0, Math.sqrt(dx*dx+dy*dy+dz*dz)-round);
      }, (x, y, z, size) => {
        // For thousands of rocks in every picture Math.hypot would take half of the time.
        const share = size/Math.sqrt((x-eyeX)**2+(y-eyeY)**2+(z-eyeZ)**2);
        return share > 22*least ? fine : share > 6*least ? middling : share > least ? coarse : undefined;
      });
    },
    /** Their shadows: all that lie in a box, REACHES, and are larger than LEAST. TELLRELIEF tells a program how high the ground lies. */
    cast(matrix, reaches, least, tellRelief) {
      gl.useProgram(shadow.program);
      tell.lay(shadow, 'fromLight', matrix);
      tellRelief(shadow);
      const [coarse] = kinds;
      drawThose(middle => reaches(middle, square*.75) ? least : Infinity, () => coarse);
    },
  };
}
