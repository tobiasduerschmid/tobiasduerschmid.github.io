import { packing, signShapes, strokes, swimmerShape } from './library-valley-carving.mjs';
import { head } from './library-valley-light.mjs';
import { latticeNoise } from '../../orbit-noise.mjs';

// The pencil with which everything on the monoliths is drawn: one small program that lays one shape after the other into a picture of distances, see library-valley-carving.mjs. A picture is only a list of
// shapes, so a new one costs no new program. What is laid later covers what was there: lines end where something stands out over them.

/** Shapes. Places are [x, y] in the units of the picture, sizes too. */
const kinds = ['disc', 'oval', 'way', 'line', 'ring', 'swimmer', 'wave', 'box', 'dome', 'arch', 'stem', 'bell', 'train', 'arms', 'sign', 'lens'];
const shape = (kind, a, b = [], reach) => ({ kind:kinds.indexOf(kind), a:[...a, 0, 0, 0, 0].slice(0, 4), b:[...b, 0, 0, 0, 0].slice(0, 4), reach });
const around = ([x, y = 0], wide, high = wide) => [x-wide, y-high, x+wide, y+high], both = (p, q, wide) => [Math.min(p[0], q[0])-wide, Math.min(p[1] ?? 0, q[1] ?? 0)-wide, Math.max(p[0], q[0])+wide, Math.max(p[1] ?? 0, q[1] ?? 0)+wide];
export const disc = (at, r) => shape('disc', [at[0], at[1] ?? 0, r], [], around(at, r));
export const oval = (at, [rx, ry], turn = 0) => shape('oval', [at[0], at[1] ?? 0, rx, ry], [turn], around(at, Math.max(rx, ry)));
/** A way around something: a thin oval, of which the far half is hidden behind a ball with the radius BEHIND. */
export const way = (at, [rx, ry], turn, wide, behind = 0) => shape('way', [at[0], at[1] ?? 0, rx, ry], [turn, wide, behind], around(at, Math.max(rx, ry)+wide));
export const line = (p, q, wide) => shape('line', [p[0], p[1] ?? 0, q[0], q[1] ?? 0], [wide], both(p, q, wide));
export const ring = (at, r, wide) => shape('ring', [at[0], at[1] ?? 0, r, wide], [], around(at, r+wide));
/** One of the builders: where it is, where it swims to, how long it is, its beat, how far its arms are stretched out, how its tail bends, and how much of that one sees. */
export const swimmer = (x, y, heading, size, beat, arms = 1, bend = 0, tail = 1) => shape('swimmer', [x, y, heading, size], [beat, arms, bend, tail], around([x, y], (2.85+3*Math.abs(bend))*size));
/** A line that goes up and down: at Y, HIGH and OFTEN, beginning FROM, and a second wave on it. */
export const wave = ({ y, high, often, from = 0, more = 0, moreOften = 0, moreFrom = 0, wide }) => shape('wave', [y, high, often, from], [more, moreOften, moreFrom, wide], [-1e3, y-high-more-wide, 1e3, y+high+more+wide]);
export const box = (at, half) => shape('box', [at[0], at[1] ?? 0, ...half], [], around(at, ...half));
/** The part of an oval that stands over the ground. */
export const dome = (at, [rx, ry]) => shape('dome', [at[0], at[1] ?? 0, rx, ry], [], around(at, rx, ry));
/** A gate: half a ring on two pillars that go down so far. */
export const arch = (at, r, wide, down) => shape('arch', [at[0], at[1] ?? 0, r, wide], [down], [at[0]-r-wide, at[1]-down, at[0]+r+wide, at[1]+r+wide]);
/** Something thin that grows upwards and sways. */
export const stem = ({ x, from, to, sways, often, turned = 0, wide, stiff = 0 }) => shape('stem', [x, from, to, wide], [sways, often, turned, stiff], [x-sways-wide, from, x+sways+wide, to]);
export const bell = (at, size) => shape('bell', [at[0], at[1], size], [], around(at, 1.1*size));
/** A wave whose crests come closer and closer, over so much of the picture. */
export const train = (y, high, long, wide) => shape('train', [y, high, long, wide], [], [0, y-high-wide, long, y+high+wide]);
/** Two arms that wind around a middle. */
export const arms = (at, r, flat, turn = 0) => shape('arms', [at[0], at[1] ?? 0, r, flat], [turn], around(at, r));
export const glass = (at, r, apart) => shape('lens', [at[0], at[1] ?? 0, r, apart], [], around(at, r));
/** A sign or a digit, with a line that is so WIDE in its own units. */
export const sign = (id, unit = 1, at = [0, 0], wide = .150) => shape('sign', [...at, unit], [id, wide], around(at, 1.2*unit));
/** Nothing but a place from which all lines are gone. */
export const clear = one => ({ ...one, clears:true });
/** The same shape as a line that is cut into the stone, also into what stands out there already. */
export const cut = one => ({ ...one, cut:true });
/** The same shape at another place. */
export const moved = (one, [x, y]) => ({ ...one, a:one.kind === kinds.indexOf('line') ? [one.a[0]+x, one.a[1]+y, one.a[2]+x, one.a[3]+y] : one.kind === kinds.indexOf('stem') ? [one.a[0]+x, one.a[1]+y, one.a[2]+y, one.a[3]] : [one.a[0]+x, one.a[1]+y, one.a[2], one.a[3]], reach:[one.reach[0]+x, one.reach[1]+y, one.reach[2]+x, one.reach[3]+y] });

const n = v => v.toFixed(4);
/** The middle of an open palm of a swimmer in its own length, and how far its hand leans to the outside, when its arms are stretched out. */
export const palmOf = beat => { const leans = .30+.10*Math.sin(beat-.6); return { ahead:.99+.075*Math.cos(leans), aside:.50+.075*Math.sin(leans), leans }; };
const pencilShader = `${head}
out vec4 color;
uniform int kind;
uniform int laying;    // 0 clears the lines under a shape, 1 lays it, 2 cuts it, 3 keeps only its line, in the first colour
uniform vec4 a;
uniform vec4 b;
uniform vec4 field;    // the place of the first point of the picture, and how far it is from one point to the next
uniform float unit;    // so many kilometres is one unit of the picture
${latticeNoise}
${strokes}
${packing}
${swimmerShape}
${signShapes}
// X how far P lies inside of the shape, Y how far inside of a line on it.
vec2 shapeAt(vec2 p) {
  vec2 q=p-a.xy;
  if (kind == 0) return vec2(a.z-length(q),-9.);
  if (kind == 1) return vec2(oval(turnedTo(q,b.x),a.zw),-9.);
  if (kind == 2) { vec2 t=turnedTo(q,b.x); return vec2(t.y > 0. && length(q) < b.z ? -9. : b.y-abs(oval(t,a.zw)),-9.); }
  if (kind == 3) return vec2(b.x-bar(p,a.xy,a.zw),-9.);
  if (kind == 4) return vec2(a.w-abs(length(q)-a.z),-9.);
  if (kind == 5) { vec2 t=turnedTo(q,a.z)/a.w; t.y-=b.z*t.x*t.x*(t.x < 0. ? 1. : .35); return swimmer(t,b.x,b.y,b.w)*a.w; }
  if (kind == 6) { float one=p.x*a.z+a.w, two=p.x*b.y+b.z, slope=a.y*a.z*cos(one)+b.x*b.y*cos(two); return vec2(b.w-abs(p.y-a.x-a.y*sin(one)-b.x*sin(two))/sqrt(1.+slope*slope),-9.); }
  if (kind == 7) { vec2 e=a.zw-abs(q); return vec2(min(e.x,e.y),-9.); }
  if (kind == 8) return vec2(min(oval(q,a.zw),q.y),-9.);
  if (kind == 9) return vec2(min(a.w-(q.y > 0. ? abs(length(q)-a.z) : abs(abs(q.x)-a.z)),q.y+b.x),-9.);
  if (kind == 10) { float x=p.x-a.x-b.x*sin(p.y*b.y+b.z)*smoothstep(b.w,b.w+.4,p.y); return vec2(min(a.w-abs(x),min(p.y-a.y,a.z-p.y)),-9.); }
  if (kind == 11) {
    q/=a.z; float r=length(q*vec2(1.,1.15)), turn=atan(q.x,q.y+.35), hem=-.02+.10*abs(sin(q.x*7.));
    return vec2(min(.97-r,q.y-hem),min(.022-abs(fract(turn*2.6)-.5)/2.6*r,min(r-.26,min(.90-r,q.y-hem-.04))))*a.z;
  }
  if (kind == 12) {
    float s=p.x/a.z, turn=6.2832*(3.*s+13.*s*s), high=a.y*smoothstep(0.,.05,s)*smoothstep(1.,.95,s), slope=high*cos(turn)*6.2832*(3.+26.*s)/a.z;
    return vec2(a.w-abs(p.y-a.x-high*sin(turn))/sqrt(1.+slope*slope),-9.);
  }
  if (kind == 13) {
    vec2 s=turnedTo(q,b.x)*vec2(1.,a.w); float r=max(length(s),.02*a.z), turn=atan(s.y,s.x), d=-9.;
    for (int i=0;i<2;i++) { float t=log(r/(.09*a.z))/.42-turn+3.1416*float(i); d=max(d,.030*a.z+.055*r-abs(fract(t/6.2832+.5)-.5)*6.2832*.36*r); }
    return vec2(min(d,a.z-r),-9.);
  }
  if (kind == 14) return vec2(-9.,(b.y-signShape(q/a.z,int(b.x+.5)))*a.z);
  return vec2(min(a.z-length(q-vec2(a.w,0.)),a.z-length(q+vec2(a.w,0.))),-9.);
}
void main() {
  vec2 c=shapeAt(field.xy+gl_FragCoord.xy*field.zw)*unit;
  // A trace of unevenness, always the same at the same point, so that slopes show no steps.
  float trace=(fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.;
  if (laying == 0) color=vec4(packed(vec2(-c.x-.004)),0.,0.);
  else if (laying == 2) { float d=max(c.x,c.y); color=vec4(0.,packed(vec2(d)).x,0.,0.); }
  else if (laying == 3) color=packed(c.yy).xxxx;
  else color=vec4(packed(c),0.,0.);
  color+=trace;
}`;

/** The pencil. It draws lists of shapes into the framebuffer that is bound. */
export function createPencil(gl, programs, tell) {
  const pass = programs.ask(pencilShader);
  return {
    /** Everything drawn from now on goes into a picture of WIDTH times HEIGHT points, which shows the units from FROM to TO, of which one is so many kilometres long. An empty picture is far from everything. */
    begin({ width, height, from, to, unit }) {
      gl.useProgram(pass.program);
      gl.viewport(0, 0, width, height);
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(0, 0, width, height);
      gl.disable(gl.BLEND);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      const step = [(to[0]-from[0])/width, (to[1]-from[1])/height];
      this.now = { width, height, from, step, margin:.036/unit };
      tell.numbers(pass, { field:[...from, ...step], unit });
    },
    draw(shapes) {
      const { width, height, from, step, margin } = this.now;
      for (const { kind, a, b, reach, cut:cuts, alone, clears } of shapes) {
        // Only that part of the picture is touched to which the shape is near.
        const [x0, y0, x1, y1] = reach.map((v, i) => { const k = i%2, at = (v+(i < 2 ? -margin : margin)-from[k])/step[k]; return Math.min(k ? height : width, Math.max(0, i < 2 ? Math.floor(at) : Math.ceil(at))); });
        if (x1 <= x0 || y1 <= y0) continue;
        gl.scissor(x0, y0, x1-x0, y1-y0);
        tell.whole(pass, 'kind', kind);
        tell.numbers(pass, { a, b });
        if (cuts || alone) {
          gl.blendEquation(gl.MAX);
          tell.whole(pass, 'laying', cuts ? 2 : 3);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
          continue;
        }
        gl.blendEquation(gl.MIN);
        gl.colorMask(false, true, false, false);
        tell.whole(pass, 'laying', 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.colorMask(true, true, true, true);
        if (clears) continue;
        gl.blendEquation(gl.MAX);
        tell.whole(pass, 'laying', 1);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    },
    end() {
      gl.blendEquation(gl.FUNC_ADD);
      gl.disable(gl.BLEND);
      gl.disable(gl.SCISSOR_TEST);
    },
  };
}
