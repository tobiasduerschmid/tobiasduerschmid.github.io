import { hairWind, calm } from './ridge-hair.mjs';
import { uploadMesh } from './night-camera.mjs';

// Single hairs that the wind plays with one by one. They grow out of the
// painted ponytail and share its light and its gusts.
// Angles are in radians: 0 points to the right, positive hangs down.
//   from, to   where the roots lie, in pixels of the painting
//   heading    direction at the root of the first and the last strand
//   curl       how far a strand turns from root to tip in calm air
//   wave       how much it swings to and fro on the way
const close = [
  { count:7, from:[1326,450], to:[1384,500], heading:[-.42,.45], curl:1.25, length:[150,300], width:.8 },
  { count:5, from:[1392,515], to:[1436,590], heading:[.55,.85], curl:1.3, length:[120,230], width:.8 },
  { count:4, from:[1446,615], to:[1470,725], heading:[.95,1.2], curl:.7, length:[60,130], width:.7 },
  { count:5, from:[1324,250], to:[1324,420], heading:[-.4,.1], curl:1.3, length:[80,190], width:.6 },
];
const wide = [
  { count:12, from:[1053,295], to:[1056,303], heading:[.48,1], curl:-.45, wave:2.2, length:[75,130], width:.5 },
];

const segments = 20;
const floats = 9;
const strandPart = 10;

const hash = n => { const x = Math.sin(n*12.9898+4.1)*43758.5453; return x-Math.floor(x); };
const mix = (a,b,t) => a+(b-a)*t;

function grow(locks, share) {
  return locks.flatMap(({ count,from,to,heading,curl,wave=1.1,length,width },lock) => {
    const n = Math.ceil(count*share);
    return Array.from({ length:n },(_,i) => {
      const vary = k => hash(lock*97+i*3.1+k);
      const u = (i+vary(0))/n;
      return {
        root: from.map((v,k) => mix(v,to[k],u)),
        heading: mix(...heading,u)+.24*(vary(1)-.5),
        curl: curl*mix(.45,1.5,vary(2)),
        wave: wave*(vary(3)-.5),
        length: mix(...length,vary(4)**1.4),
        width: width*mix(.6,1.25,vary(5)),
        // A light hair gives way further and sooner than a heavy one.
        give: mix(.55,1.2,vary(6)),
        delay: .22*vary(7),
        drift: 6.283*vary(8),
      };
    });
  });
}

const air = [0,0,0];

// Follow one strand from its root to its tip: visit(x, y, joint).
function trace(strand, time, visit) {
  const { root,heading,curl,wave,length,give,delay,drift } = strand;
  const step = length/segments, cosine = Math.cos(drift), sine = Math.sin(drift);
  let [x,y] = root;
  visit(x,y,0);
  for (let i = 0; i < segments; i++) {
    const s = (i+.5)/segments;
    hairWind(time-delay-.08-.42*s,air);
    // The free end turns with the air, the root holds its direction.
    const turn = give*s*(.62*(air[0]-calm)+.5*(air[1]*cosine+air[2]*sine));
    const angle = heading+curl*s*s+wave*Math.sin(3.4*s+drift)*s-turn;
    x += step*Math.cos(angle);
    y += step*Math.sin(angle);
    visit(x,y,i+1);
  }
}

export function strandPath(strand, time) {
  const path = [];
  trace(strand,time,(x,y) => path.push([x,y]));
  return path;
}

export function hairStrands(near, compact) {
  return grow(near ? close : wide,compact ? .5 : 1);
}

// One ribbon per strand, in the vertex layout of the actor's mesh:
// [point, distance along the strand], [part, side, width], [direction, root].
function strandMesh(near, compact) {
  const strands = hairStrands(near,compact), row = segments+1;
  const vertices = new Float32Array(strands.length*row*2*floats);
  const indices = strands.flatMap((_,k) => Array.from({ length:segments },(_,i) => {
    const a = (k*row+i)*2;
    return [a,a+1,a+2,a+2,a+1,a+3];
  }).flat());
  // What the wind does not change is written once.
  strands.forEach(({ root,width },k) => {
    for (let i = 0; i < row*2; i++)
      vertices.set([0,0,(i>>1)/segments,strandPart,i%2 ? 1 : -1,width,0,...root],(k*row*2+i)*floats);
  });
  const xs = new Float32Array(row), ys = new Float32Array(row);
  const keep = (x,y,i) => { xs[i] = x; ys[i] = y; };
  function bend(time) {
    let o = 0;
    for (const strand of strands) {
      trace(strand,time,keep);
      for (let i = 0; i < row; i++) {
        const a = Math.max(0,i-1), b = Math.min(segments,i+1);
        const direction = Math.atan2(ys[b]-ys[a],xs[b]-xs[a]);
        for (let side = 0; side < 2; side++, o += floats) {
          vertices[o] = xs[i];
          vertices[o+1] = ys[i];
          vertices[o+6] = direction;
        }
      }
    }
    return vertices;
  }
  return { vertices, indices:new Uint16Array(indices), bend };
}

export function createStrands(gl, near, compact) {
  const { vertices,indices,bend } = strandMesh(near,compact);
  const vao = uploadMesh(gl,{ vertices,indices });
  const buffer = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,vertices.byteLength,gl.DYNAMIC_DRAW);
  for (let i = 0; i < 3; i++) gl.vertexAttribPointer(i,3,gl.FLOAT,false,floats*4,i*12);
  gl.bindVertexArray(null);
  return (pass, time) => {
    gl.uniform1f(pass.uniforms.pitch ??= gl.getUniformLocation(pass.program,'pitch'),1672/gl.drawingBufferWidth);
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER,0,bend(time));
    // The order of drawing decides what covers what. In the depth buffer
    // the clear parts of the painted hair would cut the strands off.
    gl.disable(gl.DEPTH_TEST);
    gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
    gl.enable(gl.DEPTH_TEST);
  };
}

export const strandVertex = `
uniform float pitch;
out vec3 fibre;
vec3 strandPoint(bool near) {
  vec2 root=localPoint.yz;
  float depth=near ? mix(56.,-14.,smoothstep(373.,453.,root.y)) : 45.;
  return unproject(vec3(rest.xy,depth),near);
}
// Never draw a ribbon narrower than the pixels can show. A finer hair
// covers less of the same ribbon, so it grows faint and does not flicker.
void widen(bool near) {
  float width=control.z*(near ? closeLens() : 1.)/gl_Position.w*mix(1.,.45,rest.z);
  // The painting is a little soft. Its companions must not look sharper.
  float drawn=max(width+1.5,2.*pitch);
  vec2 across=vec2(-sin(localPoint.x),cos(localPoint.x));
  gl_Position.xy+=.5*drawn*control.y*across/vec2(836.,-470.5)*gl_Position.w;
  // The lantern stands below. A hair shines where it crosses the light.
  float shine=abs(sin(localPoint.x-1.93));
  fibre=vec3(rest.z,min(1.,1.9*width/drawn),shine*shine);
}`;

export const strandFragment = `
in vec3 fibre;
vec4 strandColour(bool near) {
  float tone=fract(st.x*.731+st.y*.317);
  float cover=fibre.y*(1.-smoothstep(0.,1.,abs(edge)));
  cover*=smoothstep(0.,.16,fibre.x)*(1.-smoothstep(.55,1.,fibre.x));
  if (!near) return vec4(vec3(.016,.019,.027)+vec3(.03,.05,.085)*tone*fibre.z,cover);
  float low=smoothstep(-60.,250.,point.y);
  vec3 tint=mix(vec3(.55,.38,.29),vec3(.8,.47,.13),low);
  return vec4(tint*(.3+.7*fibre.z)*mix(.5,1.,tone),cover);
}`;
