import { yardSpace, yardShadows } from './yard-space.mjs';

// The projected field is sampled more densely near the camera. A crater
// has a sunken floor, a raised rim and a skirt of expelled debris.
const basins = [
  [286,1062,186], [534,1071,48], [86,923,42], [-84,987,61],
  [139,749,93], [-212,877,103], [-382,1335,97], [84,1090,21],
  [430,947,39], [194,917,23], [361,854,16], [-12,829,21],
];
const saturate = v => Math.max(0,Math.min(1,v));
function hash(x,z) {
  let h = Math.imul(x,16807)^Math.imul(z,214013);
  h = Math.imul(h ^ (h>>>13),1274126177);
  return (h ^ (h>>>16))/2147483648;
}
function noise(x,z,scale) {
  x /= scale;
  z /= scale;
  const a = Math.floor(x), b = Math.floor(z);
  const u = x-a, v = z-b;
  const row = i => hash(a,i)*(1-u)+hash(a+1,i)*u;
  return row(b)*(1-v)+row(b+1)*v;
}
function height(x,d) {
  const broad = noise(x,d,89)+.58*noise(x,d,43);
  const rock = noise(x,d,17)+.67*noise(x,d,7.5)+.49*noise(x,d,3.1);
  const ridge = saturate((d-2140)/907)*saturate((4170-d)/687);
  const massif = noise(x,d,435)+.55*noise(x,d,216);
  const elevation = 188+74*massif+29*broad+6.9*rock+72*saturate(Math.abs(x)/870);
  const fore = saturate((836-d)/185)+saturate((-x-209)/217)*saturate((1421-d)/348);
  const impact = saturate((1357-d)/218);
  let level = 198-fore*(23+9*broad+2.9*rock)-ridge*elevation
    + impact*(1.73*broad+.84*rock);
  for (const [cx,cd,r] of basins) {
    if (Math.abs(x-cx)>r*1.6 || Math.abs(d-cd)>r*1.6) continue;
    const q = Math.hypot(x-cx,d-cd)/r+.025*broad+.014*rock;
    level += r*(.184*saturate(1.31-1.62*q*q)-.071*Math.exp(-((q-1)**2)*58));
  }
  return level;
}

export function lunarGround() {
  const cols = 348, rows = 158;
  const vertices = [], faces = [];
  for (let j=0;j<=rows;j++) {
    const t = j/rows;
    const d = 455+1500*t+2130*t**6;
    for (let i=0;i<=cols;i++) {
      const x = (i/cols-.5)*1.36*d;
      const y = height(x,d);
      const nx = height(x+2,d)-height(x-2,d);
      const nz = height(x,d-2)-height(x,d+2);
      vertices.push(x,y,1480-d,nx,-4,nz);
      if (!i || !j) continue;
      const v = j*(cols+1)+i;
      faces.push(v,v-1,v-cols-1,v-1,v-cols-2,v-cols-1);
    }
  }
  // Irregular shards on the ejecta blanket have physical silhouettes
  // and cast their own shadows, even across the bends of the near ridge.
  for (let i=0;i<3050;i++) {
    const d = 659+Math.abs(hash(i,74))*655;
    const x = hash(i,51)*.59*d;
    const r = .35+Math.abs(hash(i,809))**8*4.6;
    const y = height(x,d), z = 1480-d;
    const v = vertices.length/6;
    vertices.push(x+r*.28,y-r*1.32,z,0,0,0);
    for (let k=0;k<5;k++) {
      const a = k*Math.PI*.4+hash(i,59);
      const size = r*(1+.31*hash(k,i));
      const dx = Math.cos(a)*size, dz = Math.sin(a)*size;
      vertices.push(x+dx,y+r*.77,z+dz,0,0,0,x+dx*.87,y-r*(.68+.19*hash(i,k)),z+.87*dz,0,0,0);
      const b = v+1+2*k, c = v+1+2*((k+1)%5);
      faces.push(v,b+1,c+1,b,b+1,c,c,c+1,b+1);
    }
  }
  return { vertices:new Float32Array(vertices), faces:new Uint32Array(faces) };
}

const vertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 slope;
uniform float time;
uniform bool depthOnly;
out vec3 point;
out vec3 gradient;
${yardSpace}
void main() {
  point = position;
  gradient = slope;
  gl_Position = depthOnly ? vec4(lightSpace(position),1.) : yardClip(position,time);
}`;

const fragment = `#version 300 es
precision highp float;
in vec3 point;
in vec3 gradient;
out vec4 color;
uniform sampler2D basalt;
uniform float time;
${yardSpace}
${yardShadows}

void main() {
  vec3 eye = stationEye(time)-point;
  vec3 view = normalize(eye);
  vec3 light = yardLight();
  vec3 dx = dFdx(point), dy = dFdy(point);
  vec3 facet = normalize(cross(dx,dy));
  if (dot(facet,view)<0.) facet = -facet;
  vec3 n = length(gradient)<.1 ? facet : normalize(gradient);
  vec2 uv = point.xz+.46*point.y;
  float broken = texture(basalt,uv/317.).r;
  float gravel = texture(basalt,mat2(.6,.8,-.8,.6)*uv/126.).r;
  float fines = texture(basalt,uv/43.).r;
  float relief = .55*broken+.32*gravel+.13*fines;
  vec3 a = cross(dy,n), b = cross(n,dx);
  float det = dot(dx,a);
  vec3 slope = a*dFdx(relief)+b*dFdy(relief);
  vec3 normal = normalize(n-1.74*sign(det)*slope/max(.001,abs(det)));
  float exposure = sunVisibility(point,n);
  // The dusty soil is brightest on slopes facing the light. There is
  // no atmospheric fog between the camera and the far peaks.
  float incidence = max(0.,dot(light,normal));
  float emission = max(.08,dot(normal,view));
  float diffuse = incidence*(.68+.41/max(.38,incidence+emission))*exposure;
  float bounce = clamp(.31-.64*normal.y,.14,1.);
  vec3 fill = vec3(.071,.089,.126)*bounce;
  float apron = smoothstep(-276.,-38.,point.z)*(1.-smoothstep(12.,244.,point.z));
  float lamps = max(exp2(-abs(point.x+132.)*.018),exp2(-abs(point.x-332.)*.018));
  fill += vec3(1.,.52,.19)*apron*(.17+.72*lamps);
  float ao = .46+.54*smoothstep(.04,.54,relief);
  float dust = (.215+.96*relief)*ao;
  vec3 rock = dust*(fill+vec3(1.,.957,.903)*diffuse*1.76);
  rock += dust*vec3(.046,.054,.081);
  color = vec4(rock,1.);
}`;

export function createTerrain(gl,compile) {
  const skyward = compile(gl,'#version 300 es\nvoid main() {}',vertex);
  const ground = compile(gl,fragment,vertex);
  if (!skyward || !ground) throw new Error('Lunar terrain shader unavailable');
  const {vertices,faces} = lunarGround();
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
  for (const slot of [0,1]) {
    gl.enableVertexAttribArray(slot);
    gl.vertexAttribPointer(slot,3,gl.FLOAT,false,24,slot*12);
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,faces,gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return (time,shadow=false) => {
    const pass = shadow ? skyward : ground;
    gl.useProgram(pass.program);
    if (shadow) gl.uniform1i(gl.getUniformLocation(pass.program,'depthOnly'),1);
    else {
      gl.uniform1f(pass.uniforms.time,time);
      gl.uniform1i(pass.uniforms.shadowMap,4);
      gl.uniform1i(pass.uniforms.basalt,5);
    }
    gl.bindVertexArray(vao);
    gl.drawElements(gl.TRIANGLES,faces.length,gl.UNSIGNED_INT,0);
    gl.bindVertexArray(null);
  };
}
