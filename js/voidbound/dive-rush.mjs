// What the dive to the shell adds to its pictures: everything runs away from the plate that we fall towards. The
// picture from near, which the painter before has just left on the canvas, lies over the one from afar.

/** For how many seconds the shutter is open: a quarter of the time of a picture. */
const shutter = 1/120;
/** In how many steps that is seen. */
const steps = 12;
/** The same where everything stays sharp. */
const brief = .2/30;

const fragment = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D near;
uniform sampler2D afar;
uniform vec2 at; // where we fall, from below
uniform vec2 spread; // how much everything grows while the shutter is open, on our mesh and around it
uniform float plate; // how large our plate is, from its middle
uniform float wide; // pixels across the picture
uniform vec3 disc; // where the ball stands, from below, and its radius: only there, and in the glow right around it, is the picture from near
uniform vec3 before; // the ball in the picture from afar, which only grows with it while the real one comes near: what stood beside it, as high over the edge of the green world, is seen instead
uniform float nights; // how far the picture from near has taken over the sky around the ball too
uniform bool distant; // whether there is a picture from afar
uniform vec3 laid; // where the middle of the picture from afar lies now, from its own middle, and how much larger than it is
uniform vec4 limb; // a line, from its left end to its right one: the picture from near ends there. All 0 for none
uniform vec3 lit; // how much light the picture from afar has left
vec3 lightOf(vec3 seen) { return -log(1.-min(seen,.985)); }
/** The engine sees the star from here without its shell, and its glare lies as a warm haze over the sea and the sky. Without it both have the colours of the window: jade, and black to violet. Bright things stay as they are. */
vec3 clear(vec3 light, vec2 aside, float world_) { vec3 haze = mix(vec3(.17,.14,.045),vec3(.80,.34,.24)*exp(-dot(aside,aside)/(900.*900.))+vec3(.24,.10,.08),world_); return light*light/(light+haze); }
void main() {
  vec2 off = (uv-at)*vec2(1600.,900.);
  // How far a place looks back towards the plate at most. On the green world that is a part of the way to its edge: the air there is so bright that it would wash out the sea and the clouds.
  float world = 0., back = 9.;
  vec2 level_ = vec2(1.,0.); // along that edge
  if (limb != vec4(0.)) {
    level_ = normalize(limb.zw-limb.xy); vec2 way = level_, to = uv*vec2(1600.,900.)-limb.xy;
    vec2 there = at*vec2(1600.,900.)-limb.xy;
    float over = way.x*to.y-way.y*to.x, plateOver = way.x*there.y-way.y*there.x;
    world = 1.-smoothstep(-10.,10.,over);
    if (over < 0.) back = -log(1.-clamp(.30*(-over-12.)/(plateOver-over),0.,.9));
  }
  float around = smoothstep(.9*plate,2.4*plate,length(off)), grows = mix(spread.x,spread.y,around), growsFar = min(mix(grows,4.*grows,world),max(spread.x,back));
  float long_ = length(off)*(1.-exp(-grows))*wide/1600.;
  int count = clamp(int(long_/2.5)+1,1,${steps});
  // Between two steps the picture may be coarser, and noise hides the rest.
  float level = max(0.,log2(long_/float(count))-1.), levelFar = max(0.,log2(length(off)*(1.-exp(-growsFar))*wide/1600./float(count))-1.), even = fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  vec3 light = vec3(0.), beside = vec3(0.);
  for (int i=0; i<count; i++) {
    float ago = (float(i)+(count > 1 ? even : 0.))/float(count);
    vec2 here = at+(uv-at)*exp(-grows*ago); float close_ = distant ? max(nights,smoothstep(1.034*disc.z,1.026*disc.z,length((here-disc.xy)*vec2(1600.,900.))))*(1.-world) : 1.;
    if (close_ > 0.) { light += close_*lightOf(textureLod(near,here,level).rgb); }
    vec2 from_ = at+(uv-at)*exp(-growsFar*ago), aside = (from_-before.xy)*vec2(1600.,900.); float far_ = length(aside);
    if (far_ < before.z && world < 1.) { float on = dot(aside,level_), over = dot(aside,vec2(-level_.y,level_.x)), rim = sqrt(before.z*before.z-over*over); from_ += level_*((on < 0. ? -1. : 1.)*(rim+.35*(rim-abs(on)))-on)*(1.-world)/vec2(1600.,900.); }
    if (close_ < 1.) beside += (1.-close_)*clear(lightOf(textureLod(afar,.5+(from_-.5-laid.xy)/laid.z,levelFar).rgb),aside/laid.z,world);
  }
  color = vec4(1.-exp(-(light+beside*lit)/float(count)),1.);
}`;

/** How a picture from afar has to be laid so that it still fits later: its place ONCE has come to NOW, and it has grown TIMES as large. */
export const laidAs = (once, now, times) => [(now[0]-800-(once[0]-800)*times)/1600, -(now[1]-450-(once[1]-450)*times)/900, times];

/** STATE: at, where we fall in the picture of 1600 x 900, y down; rate, how fast everything grows, as a share a second, and grown, the logarithm of how much it has; plate, see the shader; afar, a texture, with how it is laid; and disc and before, y down, and limb, see the shader. */
export function createRush(gl, compile) {
  const pass = compile(gl, fragment), place = name => pass.uniforms[name] ??= gl.getUniformLocation(pass.program, name);
  let near, width = 0, height = 0;
  function takeOver() {
    gl.activeTexture(gl.TEXTURE0);
    if (width !== gl.drawingBufferWidth || height !== gl.drawingBufferHeight) {
      gl.deleteTexture(near);
      near = gl.createTexture(); width = gl.drawingBufferWidth; height = gl.drawingBufferHeight;
      gl.bindTexture(gl.TEXTURE_2D, near);
      gl.texStorage2D(gl.TEXTURE_2D, 1+Math.floor(Math.log2(width)), gl.RGB8, width, height);
      for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, name, value);
    }
    gl.bindTexture(gl.TEXTURE_2D, near);
    gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, width, height);
    gl.generateMipmap(gl.TEXTURE_2D);
  }
  function draw(seconds, textures, { at, rate = 0, grown = 0, plate = 0, lit = [1, 1, 1], afar, laid = [0, 0, 1], disc = [800, 450, 1e4], nights = 0, before = [800, 450, 0], limb }) {
    takeOver();
    gl.useProgram(pass.program);
    gl.uniform1i(place('near'), 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, afar || near);
    gl.uniform1i(place('afar'), 1);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform2f(place('at'), at[0]/1600, 1-at[1]/900);
    // No streak is longer than the way since the cut.
    gl.uniform2f(place('spread'), brief*rate, Math.min(grown, shutter*rate));
    gl.uniform1f(place('plate'), plate);
    gl.uniform3f(place('lit'), ...lit);
    gl.uniform1f(place('wide'), width);
    gl.uniform1f(place('nights'), nights);
    gl.uniform3f(place('laid'), ...laid);
    gl.uniform3f(place('before'), before[0]/1600, 1-before[1]/900, before[2]);
    gl.uniform3f(place('disc'), disc[0]/1600, 1-disc[1]/900, disc[2]);
    gl.uniform1i(place('distant'), afar ? 1 : 0);
    gl.uniform4f(place('limb'), ...limb ? limb.flatMap(([x, y]) => [x, 900-y]) : [0, 0, 0, 0]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  return { draw, release() { gl.deleteTexture(near); gl.deleteProgram(pass.program); near = undefined; width = 0; } };
}
