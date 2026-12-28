// The lights of the builders on the shell: a swarm at each growing end, and thin streams of craft on their way along the great arches.
// They are drawn by the painter of the shell among its own girders, so that these hide them.
import { compile } from '../shader-program.mjs';
import { archEnds } from '../cathedral-shape.mjs';
import { reached } from './building-shell.mjs';
import { engrave } from './surface-detail.mjs';

const each = 420, head = '#version 300 es\nprecision highp float;\nprecision highp int;\n';

const corners = () => head + `
layout(location=0) in vec3 x_; layout(location=1) in vec3 y_; layout(location=2) in vec3 z_; layout(location=3) in vec4 own;
uniform mat3 look; uniform vec3 from; uniform vec4 lens; uniform float nearest, bright, seconds, pixel; uniform vec4 cutAway;
uniform vec2 bridge;
${reached}
out vec2 q; out vec3 light;
void projectLight(vec3 e, float r) {
  gl_Position = vec4((lens.x*e.xy+lens.zw*e.z)/vec2(800.,lens.y)+q*r*2./vec2(800.,lens.y)*e.z,e.z-2.*nearest,e.z);
}
// The two spans out of the rose have their own angular clock in building-shell.
// Three pairs of unresolved welds ride the upper chords just behind each front.
void workLights(float branch, float front, int index) {
  if (index >= 6) return;
  float lag = .003+.012*float(index/2)+.005*own.x;
  float t = branch*(front+lag);
  // Fade at the same local y = 1 boundary as the growing arch.
  float strength = smoothstep(1.,1.006,1.0222*cos(t));
  if (strength <= 0.) return;
  float x = abs(t)/${archEnds.ends.toFixed(8)};
  float wide = (.0225+.0065*x*x*x)*(index%2 == 0 ? 1. : -1.);
  vec3 p = (x_*sin(t)+y_*cos(t))*1.026+z_*wide;
  vec3 e = (p-from)*look;
  if (e.z <= nearest || dot(cutAway,vec4(p,1.)) < 0.) return;
  strength *= smoothstep(nearest,nearest+.04,e.z)*exp(-lag*29.);
  light = vec3(.58,1.21,1.85)*bright*strength*(.85+.15*own.y);
  projectLight(e,max(1.55*pixel,1.12));
}
void main() {
  q = vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;
  int arch = gl_InstanceID/${each};
  if (bridge.x > -.5 && (arch == 22 || arch == 23)) {
    gl_Position = vec4(2.,2.,2.,1.);
    if (arch == 22) workLights(1.,bridge.x,gl_InstanceID%${each});
    else workLights(-1.,bridge.y,gl_InstanceID%${each});
    return;
  }
  bool travels = own.w > .72;
  // Those at work stay near one place for a while; the others glide along the arch.
  float x = travels ? fract(own.x+seconds*.010*(own.y > .5 ? 1. : -1.))*2.-1. : own.x*2.-1., t = x*${archEnds.ends.toFixed(5)};
  float drift = .0012*sin(seconds*(.4+own.y)+own.x*90.), wide = travels ? .034*sign(own.y-.5) : (own.y*2.-1.)*.027;
  float high = travels ? 1.030+.004*own.z : mix(1.006,1.027,own.z);
  vec3 p = x_*sin(t)*high+y_*cos(t)*high+z_*(wide+drift);
  float age = since(p,leads(y_));
  float there = travels ? smoothstep(-.03,.01,age)*exp(-max(0.,age)*6.)*.35 : smoothstep(-.016,-.004,age)*exp(-max(0.,age)*30.);
  vec3 e = (p-from)*look;
  if (there*bright < .01 || e.z < nearest*3. || dot(cutAway,vec4(p,1.)) < 0.) { gl_Position = vec4(2.,2.,2.,1.); return; }
  // Each is a point. What is smaller than a pixel gets fainter instead.
  float true_ = .00042*lens.x/e.z, r = max(1.15*pixel,true_);
  light = mix(vec3(3.2,1.9,.85),vec3(1.5,2.2,2.3),step(.80,own.y)*step(own.w,.72))*bright*there*min(1.,.30+true_*true_/(r*r))*(1.4+1.6*own.w);
  projectLight(e,r);
}`;
const surface = () => head + `
in vec2 q; in vec3 light; out vec4 color;
void main() {
  float r = dot(q,q);
  color = vec4(light*exp(-r*5.)*(1.-smoothstep(.6,1.,r)),0.);
  ${engrave(`
    // A tight hot core and a softer halo emerge once a weld is resolved.
    float sharp=1.-smoothstep(.16,.68,length(fwidth(q)));
    vec3 centre=mix(light,vec3(dot(light,vec3(.26,.64,.10))),.24);
    vec3 arc=centre*1.72*exp(-r*14.)+light*.24*exp(-r*3.05);
    color.rgb=mix(color.rgb,arc*(1.-smoothstep(.7,1.,r)),sharp);
  `)}
}`;

export function sparkLights(gl, { arch }) {
  const pass = compile(gl, surface(), corners()), count = arch.length*each, data = new Float32Array(count*13);
  if (!pass) throw Error('The lights of the builders could not be made ready.');
  const chance = n => { const v = Math.sin(n*127.1 + 311.7)*43758.5453; return v - Math.floor(v); };
  arch.forEach(({ place }, a) => {
    for (let i = 0; i < each; i++) data.set([...place.slice(3, 12), chance(a*each + i), chance(a*each + i + .31), chance(a*each + i + .57), chance(a*each + i + .83)], 13*(a*each + i));
  });
  const buffer = gl.createBuffer(), vao = gl.createVertexArray(), at = Object.fromEntries(
    ['look','from','lens','nearest','bright','seconds','pixel','cutAway','built','later','bridge'].map(name => [name, gl.getUniformLocation(pass.program, name)]));
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  [3,3,3,4].reduce((offset, size, i) => {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, size, gl.FLOAT, false, 52, offset);
    gl.vertexAttribDivisor(i, 1);
    return offset + 4*size;
  }, 0);
  gl.bindVertexArray(null);

  function draw(seconds, { eye, look, focal, middle, high, nearest, cutAway }, { built, later, bridge }, bright, size) {
    gl.useProgram(pass.program);
    gl.uniformMatrix3fv(at.look, false, look.flat());
    gl.uniform3fv(at.from, eye);
    gl.uniform4f(at.lens, focal, high, ...middle);
    gl.uniform4fv(at.cutAway, cutAway);
    gl.uniform4fv(at.built, built);
    gl.uniform2fv(at.later, later);
    gl.uniform2fv(at.bridge, bridge);
    for (const [name, value] of Object.entries({ nearest, bright, seconds, pixel:1600/size.x })) gl.uniform1f(at[name], value);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.depthMask(false);
    gl.bindVertexArray(vao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
    gl.bindVertexArray(null);
  }
  return { draw, release() { gl.deleteBuffer(buffer); gl.deleteVertexArray(vao); gl.deleteProgram(pass.program); } };
}
