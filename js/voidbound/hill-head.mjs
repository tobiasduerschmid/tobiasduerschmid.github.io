import { createPlate, plateShader } from './hill-plate.mjs';
import { headLight, headLightShader } from './hill-head-light.mjs';
import { headMiddle, rimAt } from './hill-scalp.mjs';
import { setStance, stanceShader } from './hill-stance.mjs';
import { nightCamera } from './discovery.mjs';
import { setAir } from './night-air.mjs';
import { lampLight } from './night-materials.mjs';

export const box = [966,224,104,94];

// Lines traced from the painting. The face turns away from us: its edge is
// the brow, the cheek and the jaw.
const faceEdge = [[993,247],[990.6,253.5],[989.2,258.4],[985.8,261.6],[982.2,265],[980,270],[978.4,276],[976.6,282],[977.2,286.8],
  [981.3,291.3],[986,294.6],[989,297],[990.3,300],[990.9,304],[990.4,309],[987,315]];
const hairline = [[991.5,248],[992,254],[994,258],[995.4,263],[995.6,268],[996,272],[999.4,273.4],[1002.4,275.4],[1004,279.6],[1004.4,285],[1004.6,289.5],[1006.6,294],[1009.4,298.5],[1010.4,303],[1009.4,307],[1011,312],[1013,320]];
const helix = [[990.9,286.2],[991.6,287.9],[994.3,287.6],[997,285.2],[998.9,281.6],[999.4,278],[998.5,275.2],[996.4,274],[994.4,275],[993.5,277.6]];
const antihelix = [[994.2,285],[996.1,282.8],[996.9,279.8],[996.2,277.2]];

const cubic = (p,q,r,s,t) => q+.5*t*(r-p+t*(2*p-5*q+4*r-s+t*(3*(q-r)+s-p)));
export function smoothLine(points, pieces) {
  const line = [];
  for (let i = 0; i < points.length-1; i++) for (let k = 0; k < pieces; k++) {
    const p = n => points[Math.max(0,Math.min(points.length-1,n))];
    line.push([0,1].map(c => cubic(p(i-1)[c],p(i)[c],p(i+1)[c],p(i+2)[c],k/pieces)));
  }
  return [...line,points.at(-1)];
}
const glsl = v => v.map(c => c.toFixed(2)).join(',');
// NAME(q) is how far a place lies from a line. It is positive to the right of a
// line that runs down the picture.
export function lineShader(name, points, pieces = 3) {
  const line = smoothLine(points,pieces);
  return `
const vec2 ${name}Line[${line.length}]=vec2[${line.length}](${line.map(p => `vec2(${glsl(p)})`).join(',')});
float ${name}(vec2 q) {
  float best=1e6, side=1.;
  for (int i=0;i<${line.length-1};i++) {
    vec2 a=${name}Line[i], b=${name}Line[i+1]-a, d=q-a;
    vec2 e=d-b*clamp(dot(d,b)/dot(b,b),0.,1.);
    float far=dot(e,e);
    if (far<best) { best=far; side=b.x*d.y-b.y*d.x; }
  }
  return side>0. ? -sqrt(best) : sqrt(best);
}`;
}

// The edge of the face runs down the picture, so its place at each height
// tells it completely: from FACE_TOP on, one number every STEP.
const faceTop = 244, faceStep = 3;   // in pixels of the painting
const faceTable = (() => {
  const line = smoothLine(faceEdge,20), at = y => {
    const i = Math.max(1,line.findIndex(p => p[1] >= y)), [a,b] = [line[i-1],line[i]];
    return y > line.at(-1)[1] ? line.at(-1)[0] : a[0]+(b[0]-a[0])*(y-a[1])/(b[1]-a[1]);
  };
  return Array.from({ length:28 },(_,i) => at(Math.max(247,faceTop+faceStep*i)).toFixed(2));
})();

const rims = Array.from({ length:73 },(_,i) => rimAt(-Math.PI+i*Math.PI/36).toFixed(2));

const paintedVertex = `#version 300 es
out vec2 q;
${plateShader(box)}
void main() {
  vec2 uv=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
  q=onPlate(uv);
  gl_Position=vec4(uv*2.-1.,0.,1.);
}`;

const table = (name, values) => `const float ${name}[${values.length}]=float[${values.length}](${values.join(',')});`;

// What the lamp leaves on her head. It reaches the cheek from below and
// shines a little way into the hair around the ear. N is where a point faces.
export const headLampShader = `
${table('rims',rims)}
float rimAt(vec2 q) {
  vec2 d=q-vec2(${glsl(headMiddle)});
  float at=(atan(d.y,d.x)+3.1415927)*11.459156;
  int i=min(int(at),71);
  return mix(rims[i],rims[i+1],at-float(i));
}
// The outermost hairs stand in the light of the sky, brightest above the
// forehead and again behind the crown. INSIDE is how far from the outline.
vec3 skyOnOutline(vec2 q,float inside) {
  vec2 d=q-vec2(${glsl(headMiddle)});
  float turn=atan(d.y,d.x), at=max(0.,inside-.2);
  float bright=.80*exp(-pow((turn+2.30)/.46,2.))+.26*exp(-pow((turn+1.62)/.34,2.))+.46*exp(-pow((turn+1.08)/.28,2.));
  return (vec3(.34,.47,.64)*exp(-pow(at/1.2,2.))+vec3(.10,.17,.28)*exp(-at/3.4))*bright;
}
vec3 lampOnHead(vec2 q,vec3 n) {
  vec2 cheek=(q-vec2(979.,286.))/vec2(19.,15.), ear=(q-vec2(998.,287.))/vec2(15.,13.);
  float side=.55+.75*max(0.,dot(n,normalize(vec3(-.93,.36,.10))));
  return vec3(1.,.51,.145)*(.19*exp(-dot(cheek,cheek))+.062*exp(-dot(ear,ear)))*side;
}`;

// The bright line that the sky draws along brow, cheek and neck, from
// FACE_TOP on, one number every three steps of the table above.
const edgeShine = [0,0,0,0,.36,.95,.86,.78,.62,.52,.47,.46,.38,.20,.06,.03,.05,.16,.26,.31,.34,.34,.3,.2,.1,0,0,0];

const paintedFragment = `#version 300 es
precision highp float;
precision highp int;
in vec2 q;
layout(location=0) out vec4 skyLit;
layout(location=1) out vec4 lampLit;
${headLightShader}
${headLampShader}
${table('faceAt',faceTable)}
${table('edgeShine',edgeShine.map(v => v.toFixed(2)))}
// How far a place lies inside the edge of the face.
float insideFace(vec2 q) {
  float u=clamp((q.y-${faceTop}.)/${faceStep}.,1.,25.999);
  int i=int(u);
  float t=u-float(i), a=faceAt[i-1], b=faceAt[i], c=faceAt[i+1], d=faceAt[i+2];
  float x=(a+4.*b+c+t*(3.*(c-a)+t*(3.*(a-2.*b+c)+t*(d-a+3.*(b-c)))))/6.;
  float slope=(3.*(c-a)+t*(6.*(a-2.*b+c)+3.*t*(d-a+3.*(b-c))))/6./${faceStep}.;
  return (q.x-x)/sqrt(1.+slope*slope);
}
float shineAt(float y) {
  float u=clamp((y-${faceTop}.)/${faceStep}.,0.,26.999);
  int i=int(u);
  float t=u-float(i);
  return mix(edgeShine[i],edgeShine[i+1],t*t*(3.-2.*t));
}
${lineShader('hairline',hairline)}
${lineShader('helix',helix,4)}
${lineShader('antihelix',antihelix,4)}
float sq(float x) { return x*x; }
float bump(vec2 d,vec2 r) { d/=r; return exp(-dot(d,d)); }
float hash(vec2 p) { return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
float noise(vec2 p) { vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y); }

// The relief of ear and jaw, in pixels towards the viewer. The large form of
// the face is already in its light.
float form(vec2 q) {
  float ear=bump(q-vec2(995.4,280.8),vec2(4.4,8.2)), rolled=helix(q);
  float h=1.3*smoothstep(.18,.78,ear);
  h+=.75*exp(-sq(rolled/1.2))+.26*exp(-sq(antihelix(q)/1.));
  h-=.42*bump(q-vec2(994.4,281.4),vec2(1.7,2.6));
  h+=.4*bump(q-vec2(992.1,282.4),vec2(1.3,1.9))+.85*bump(q-vec2(992.5,286.),vec2(1.8,1.8));
  // Behind the corner of the jaw the neck lies deeper.
  vec2 corner=q-vec2(991.,292.7);
  h-=1.4*smoothstep(-2.4,4.2,dot(corner,vec2(.922,.388)))*smoothstep(8.5,1.,dot(corner,vec2(.388,-.922)));
  return h;
}
void main() {
  float hair=rimAt(q)-length(q-vec2(${glsl(headMiddle)})), skin=insideFace(q), line=-hairline(q);
  float texel=max(fwidth(q.x),fwidth(q.y));
  // Skin fades out under the hair that begins in it, and the hair fades out
  // against the sky.
  float isSkin=smoothstep(-4.2,1.6,line+1.6*(noise(q*vec2(1.7,.6))-.5));
  // Her hair falls over the forehead. The face begins below it.
  float brow=smoothstep(253.,257.5,q.y+.8*(noise(q*1.3)-.5));
  float inFace=smoothstep(-.6*texel,.6*texel,skin)*smoothstep(-6.,-3.,line)*brow;
  float inHair=smoothstep(-.9,1.5,hair+1.3*(noise(q*.9)-.5))*max(smoothstep(-2.5,2.,skin),1.-brow);
  isSkin*=brow;
  float cover=max(inFace,inHair*(1.-isSkin));
  const float e=.2;
  float h=form(q);
  vec3 n=normalize(vec3(form(q-vec2(e,0.))-form(q+vec2(e,0.)),form(q-vec2(0.,e))-form(q+vec2(0.,e)),2.*e));
  float open=0.;
  for (int i=0;i<12;i++) {
    float a=.5236*float(i)+.2;
    vec2 d=vec2(cos(a),sin(a));
    open+=1.-clamp(max((form(q+d*1.2)-h)/1.7,(form(q+d*3.6)-h)/5.),0.,1.);
  }
  open/=12.;
  float mottle=noise(q*1.7)*.5+noise(q*4.1)*.3+noise(q*.6)*.4-.6;
  // The glow on the skin is the painter's. The relief only shapes it.
  float fromLeft=dot(n.xy,vec2(-.80,.10));
  vec3 cool=skinLight(q)*(1.+.85*fromLeft)*mix(.62,1.04,open)*(1.+.09*mottle);
  float shine=shineAt(q.y);
  vec3 sky=mix(vec3(.70,.86,1.),vec3(.52,.68,.88),smoothstep(262.,290.,q.y));
  cool+=sky*shine*(.78*exp(-sq(max(0.,skin-.25)/.62))+.20*exp(-sq(skin/2.1)));
  vec3 facing=normalize(vec3(n.x-exp(-skin/5.),n.y+.35*exp(-skin/5.),n.z));
  vec3 warm=lampOnHead(q,facing)*(1.+.55*fromLeft)*mix(.6,1.03,open)*(1.+.10*mottle);
  // The edge of the cheek stands full in the light. It sinks into the skin
  // and comes out a little further on, redder.
  float below=smoothstep(266.,284.,q.y)*(1.-smoothstep(295.,300.,q.y));
  warm+=(vec3(.30,.150,.055)*exp(-max(0.,skin)/1.5)+vec3(.12,.045,.014)*exp(-max(0.,skin)/4.6))*below;
  warm+=vec3(.05,.020,.008)*exp(-max(0.,skin)/1.6)*smoothstep(296.,301.,q.y)*(1.-smoothstep(304.,311.,q.y));
  // Under the strands lies the dark of the hair itself.
  float rim=smoothstep(8.5,1.5,hair)*smoothstep(268.,240.,q.y);
  vec3 dark=mix(hairLight(q)*.9,crownLight(q)*(.45+.75*noise(q*vec2(.9,.35)+5.)),rim)+.004;
  dark+=skyOnOutline(q,hair)*(.35+.8*noise(q*vec2(1.6,.8)));
  skyLit=vec4(mix(dark,cool,isSkin)*cover,cover);
  lampLit=vec4(mix(lampOnHead(q,vec3(-.3,0.,.9))*.5,warm,isSkin)*cover,cover);
}`;

const vertex = `#version 300 es
precision highp float;
layout(location=0) in vec2 place;
out vec2 st;
${nightCamera}
${stanceShader}
void main() {
  st=place;
  vec2 d=(place-vec2(${glsl(headMiddle)}))/vec2(43.,41.);
  float depth=43.*sqrt(max(0.,1.-dot(d,d)));
  vec3 p=onNeck(unproject(vec3(place,depth),false),1.-smoothstep(293.,312.,place.y));
  gl_Position=offset(expose(onTrunk(p,place.y),false));
}`;

const fragment = `#version 300 es
precision highp float;
in vec2 st;
out vec4 color;
uniform sampler2D skyLit;
uniform sampler2D lampLit;
${nightCamera}
${lampLight}
${plateShader(box)}
vec4 lightAt(vec2 uv,float burns) {
  vec4 sky=texture(skyLit,uv,-1.);
  return vec4(sky.rgb+texture(lampLit,uv,-1.).rgb*burns,sky.a);
}
void main() {
  // Four places in every pixel, as in her clothes.
  vec2 uv=plateUV(st), right=.25*dFdx(uv), down=.25*dFdy(uv);
  float burns=flame();
  color=.25*(lightAt(uv-right-down,burns)+lightAt(uv+right-down,burns)+lightAt(uv-right+down,burns)+lightAt(uv+right+down,burns));
  if (color.a<.004) discard;
}`;

// A net of triangles over the box of a plate.
export function netOver([left,top,width,height], across, down) {
  const places = [];
  for (let j = 0; j < down; j++) for (let i = 0; i < across; i++) {
    const p = (u,v) => [left+width*(i+u)/across,top+height*(j+v)/down];
    places.push(...p(0,0),...p(1,0),...p(1,1),...p(0,0),...p(1,1),...p(0,1));
  }
  return new Float32Array(places);
}

// STRANDS paints the combed hair on top of the dark below it.
export function createHead(gl, compile, strands) {
  const painter = compile(gl,paintedFragment,paintedVertex), pass = compile(gl,fragment,vertex);
  const light = headLight(gl);
  const plate = createPlate(gl,box,density => {
    gl.useProgram(painter.program);
    gl.bindTexture(gl.TEXTURE_2D,light);
    gl.uniform1i(gl.getUniformLocation(painter.program,'headLight'),0);
    gl.drawArrays(gl.TRIANGLES,0,3);
    strands(density,light);
  });
  const net = netOver(box,16,16), vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,net,gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
  gl.bindVertexArray(null);
  return { paint:plate.at, draw(story, air, stance, aside, density) {
    const [skyLit,lampLit] = plate.at(density);
    gl.useProgram(pass.program);
    const at = name => pass.uniforms[name] ??= gl.getUniformLocation(pass.program,name);
    [skyLit,lampLit].forEach((image,i) => {
      gl.activeTexture(gl.TEXTURE0+i);
      gl.bindTexture(gl.TEXTURE_2D,image);
    });
    gl.uniform1i(at('skyLit'),0);
    gl.uniform1i(at('lampLit'),1);
    gl.uniform1f(at('story'),story);
    setAir(gl,pass,air);
    gl.uniform2f(at('aside'),2*aside[0]/gl.drawingBufferWidth,2*aside[1]/gl.drawingBufferHeight);
    setStance(gl,pass,stance);
    gl.bindVertexArray(vao);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLES,0,net.length/2);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
  } };
}
