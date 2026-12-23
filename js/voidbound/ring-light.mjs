import { jumpCamera } from './departure.mjs';
import { archShape } from './jump-arches.mjs';
import { driveAt, driveClock } from './jump-drive.mjs';

const common = `#version 300 es
precision highp float;
uniform float time;
uniform vec2 resolution;
${jumpCamera}
${driveClock}
${archShape}
const float tau = 6.2831853;
`;

// Light that races around inside the closed rings, in tracks at different
// radii: bright heads with long tails. The two rings run against each other,
// so that their twist on the ship cancels out. Each track is its share of the
// radius, its place along the keel and the number of its streaks.
const tracks = [[.858,-14,4],[.775,-11,4]], turns = 128;
const spinVertex = `${common}
out float across;
out float run;
flat out float share;
flat out float wide;
flat out float number;
flat out vec2 track;
const vec3 tracks[${tracks.length}] = vec3[](${tracks.map(t => `vec3(${t.map(v => v.toFixed(3)).join(',')})`).join(',')});
vec2 film(vec4 clip) { return clip.xy/clip.w*vec2(836.,470.5); }
vec4 place(vec4 arch, vec3 at, float a) {
  return jumpClip(jumpLocalEye(onArch(vec4(arch.xy,arch.zw*at.x),a)+vec3(at.y,0.,0.),time));
}
void main() {
  number = float(gl_InstanceID);
  int ring = gl_InstanceID/${tracks.length};
  vec3 at = tracks[gl_InstanceID%${tracks.length}];
  // How many streaks there are, and which way they run.
  track = vec2(at.z,ring == 0 ? 1. : -1.);
  share = spinShare(time);
  run = float(gl_VertexID/2)/${turns}.;
  float a = tau*run;
  vec4 clip = place(arches[ring],at,a);
  vec2 along = normalize(film(place(arches[ring],at,a+.02))-film(place(arches[ring],at,a-.02)));
  across = float(gl_VertexID%2)*2.-1.;
  wide = 13.*clamp(1150./clip.w,.35,1.6);
  gl_Position = clip;
  gl_Position.xy += vec2(-along.y,along.x)*across*wide/vec2(836.,470.5)*clip.w;
}`;

const spinFragment = `${common}
in float across;
in float run;
flat in float share;
flat in float wide;
flat in float number;
flat in vec2 track;
out vec4 color;
void main() {
  // COVER is how much a light hides of what glows behind it.
  float r = abs(across)*wide, pixel = 1672./resolution.x, cover = 0.;
  // Distance behind a head, in distances between two streaks. RINGSPIN counts
  // clockwise, and RUN does so too.
  float x = track.x*(ringSpin(time).x-track.y*run)+.37*number, behind = fract(x);
  float id = mod(floor(x),track.x), h = fract(sin((id+7.*number)*41.3+1.7)*917.3);
  bool golden = mod(id+number,2.) == 1.;
  // The blue ones come first, one by one. With the power of the drive the
  // gold joins them, until it leads.
  float power = drivePower(time), rank = golden ? .30+.60*h : id < 1.5 && mod(number,2.) == 0. ? .02 : .12+.5*h;
  float shown = smoothstep(rank-.02,rank+.12,share*1.1)*(golden ? smoothstep(.2,.7,power) : 1.);
  float tail = exp2(-behind*mix(5.,1.9,share))*(1.-behind), head = exp2(-behind*mix(40.,24.,share));
  float size = wide/13., core = max(3.3*size*mix(1.,.45,behind),1.05*pixel);
  vec3 tint = golden ? vec3(1.,.66,.16) : vec3(.08,.50,1.15), hot = golden ? vec3(1.1,.95,.60) : vec3(.46,.86,1.15);
  vec3 light = (tint*tail+hot*1.1*head)*exp2(-r*r/(core*core))+tint*(.22*tail+.34*head)*exp2(-r*r/(26.*size*size));
  // Blue light that added up with the gold of the band would turn white.
  cover = .92*min(1.,1.3*tail+head)*exp2(-r*r/(1.4*core*core))*shown;
  // The front of a head is soft over a pixel.
  light *= shown*smoothstep(1.,1.-1.5*track.x*fwidth(run),behind);
  color = share*(1.-abs(across))*vec4(light,cover);
}`;

export function createRingLight(gl, compile) {
  const spin = compile(gl,spinFragment,spinVertex);
  if (!spin) throw new Error('Ring light program unavailable');
  // Draws into the picture of the ship while its depth is still there.
  return seconds => {
    if (!driveAt(seconds).spin) return;
    gl.useProgram(spin.program);
    gl.uniform1f(spin.uniforms.time,seconds);
    gl.uniform2f(spin.uniforms.resolution,gl.drawingBufferWidth,gl.drawingBufferHeight);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,2*(turns+1),2*tracks.length);
    gl.blendFunc(gl.ONE,gl.ZERO);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
    gl.disable(gl.DEPTH_TEST);
  };
}
