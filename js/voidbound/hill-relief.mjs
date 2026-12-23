import { plateShader } from './hill-plate.mjs';

// Folds, seams and edges of her clothes are strokes: a line traced from the
// painting, how high the cloth stands along it and how wide the fold is.
// A stroke is drawn as a band along its line. It adds its height and its
// slope to a picture, so folds may cross, and every fold is as sharp as the
// picture is fine.

const cubic = (p,q,r,s,t) => q+.5*t*(r-p+t*(2*p-5*q+4*r-s+t*(3*(q-r)+s-p)));
export function smoothLine(points, pieces) {
  const line = [];
  for (let i = 0; i < points.length-1; i++) for (let k = 0; k < pieces; k++) {
    const p = n => points[Math.max(0,Math.min(points.length-1,n))];
    line.push([0,1].map(c => cubic(p(i-1)[c],p(i)[c],p(i+1)[c],p(i+2)[c],k/pieces)));
  }
  return [...line,points.at(-1)];
}

//   swell   a soft ridge, or a hollow if its height is negative
//   crease  sharp along its line
//   edge    cloth that ends here and lies on top: high on the left of the line
//   fold    a ridge with a crisp crest that falls off steeply on its right
//   seam    two layers sewn together, with stitches beside the line
export const profiles = ['swell','crease','edge','fold','seam'];

const floats = 11;
function band({ kind, height, width, points, ends = [1,1], tint = 0 }) {
  const line = smoothLine(points,Math.max(3,Math.ceil(14/points.length))), out = [];
  const far = [0];
  for (let i = 1; i < line.length; i++) far.push(far[i-1]+Math.hypot(line[i][0]-line[i-1][0],line[i][1]-line[i-1][1]));
  const length = far.at(-1), which = profiles.indexOf(kind);
  const row = i => {
    const [a,b] = [line[Math.max(0,i-1)],line[Math.min(line.length-1,i+1)]], n = Math.hypot(b[0]-a[0],b[1]-a[1]) || 1;
    const way = [(b[0]-a[0])/n,(b[1]-a[1])/n];
    return [-1,1].map(v => [line[i][0]-way[1]*v*width,line[i][1]+way[0]*v*width,v,far[i],length,height,width,...way,which+.5*(ends[0] ? 0 : .5)+(ends[1] ? 0 : .5),tint]);
  };
  for (let i = 1; i < line.length; i++) {
    const [[a,b],[c,d]] = [row(i-1),row(i)];
    out.push(...a,...b,...d,...a,...d,...c);
  }
  return out;
}

const strokeVertex = box => `#version 300 es
precision highp float;
layout(location=0) in vec3 at;
layout(location=1) in vec4 size;
layout(location=2) in vec4 kindOf;
out float across;
out vec3 along;
flat out vec2 form;
out vec2 way;
flat out vec2 kind;
${plateShader(box)}
void main() {
  across=at.z;
  along=vec3(size.x,size.y,0.);
  form=size.zw;
  way=kindOf.xy;
  kind=kindOf.zw;
  gl_Position=vec4(plateUV(at.xy)*2.-1.,0.,1.);
}`;

const strokeFragment = `#version 300 es
precision highp float;
in float across;
in vec3 along;
flat in vec2 form;
in vec2 way;
flat in vec2 kind;
out vec4 relief;
// x: the height at V, y: its slope there.
vec2 rise(float t) { return vec2(t*t*(3.-2.*t),6.*t*(1.-t)); }
// Cloth climbs softly from its foot and breaks at the crest.
vec2 climb(float t) { t=max(t,1e-3); float r=sqrt(t); return vec2(t*r*(1.5-.5*t),r*(2.25-1.25*t)); }
vec2 profile(int k,float v,float width) {
  if (k==0) return vec2(1.-v*v,-4.*v)*(1.-v*v);
  if (k==1) { float t=1.-abs(v); return vec2(pow(t,2.4),-2.4*pow(t,1.4)*sign(v)); }
  if (k==2) {
    if (v<0.) return rise(1.+v);
    float thin=min(1.,.85/width);
    return v<thin ? rise(1.-v/thin)*vec2(1.,-1./thin) : vec2(0.);
  }
  if (k==3) return v<.4 ? climb((v+1.)/1.4)*vec2(1.,1./1.4) : climb((1.-v)/.6)*vec2(1.,-1./.6);
  float a=v*3.4, b=(v+.5)*4.2, g=exp(-a*a), r=exp(-b*b);
  return vec2(-.8*g+.55*r,(1.6*a*g*3.4-1.1*b*r*4.2)*.99);
}
void main() {
  int k=int(kind.x);
  float open=fract(kind.x), s=along.x, whole=along.y;
  // The ends run out unless something holds them there.
  float run=min(.3*whole,mix(6.,14.,smoothstep(20.,80.,whole)));
  vec2 from=mod(open,.5)>.1 ? vec2(1.,0.) : rise(clamp(s/run,0.,1.))*vec2(1.,1./run);
  vec2 to=open>=.5 ? vec2(1.,0.) : rise(clamp((whole-s)/run,0.,1.))*vec2(1.,-1./run);
  vec2 p=profile(k,across,form.y)*form.x, w=normalize(way), n=vec2(-w.y,w.x);
  float share=from.x*to.x;
  float mark=kind.y*exp(-pow(across*2.2,2.))*share;
  float height=p.x*share;
  vec2 slope=n*p.y*share/form.y+w*p.x*(from.y*to.x+from.x*to.y);
  if (k==4) {
    // Stitches of 3 mm, sunk a little into the cloth, on both sides.
    float t=fract(s/1.45), dash=smoothstep(.08,.2,t)*smoothstep(.92,.74,t);
    float beside=exp(-pow((abs(across+.06)-.62)*form.y/.34,2.));
    mark+=.55*dash*beside*share;
  }
  relief=vec4(height,slope,mark);
}`;

// Draws strokes into a picture of heights and slopes over BOX.
export function strokePainter(gl, compile, box, strokes) {
  const pass = compile(gl,strokeFragment,strokeVertex(box));
  const data = new Float32Array(strokes.flatMap(band)), vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
  [[3,0],[4,12],[4,28]].forEach(([size,from],slot) => {
    gl.enableVertexAttribArray(slot);
    gl.vertexAttribPointer(slot,size,gl.FLOAT,false,floats*4,from);
  });
  gl.bindVertexArray(null);
  return () => {
    gl.useProgram(pass.program);
    gl.bindVertexArray(vao);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE,gl.ONE);
    gl.drawArrays(gl.TRIANGLES,0,data.length/floats);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
  };
}
