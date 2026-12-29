import { riftSource } from './scene-sun.mjs';
import { jumpCamera } from './departure.mjs';
import { collapse, driveBeam, impact, jumpTravel, secondsPerFilm, warpEntry } from './flight-time.mjs';
import { asteroidFragment, asteroidShape, asteroidVertex, sheet, sheetFragment } from './asteroid.mjs';
import { passageCourse } from './passage.mjs';
import { filmDetail } from './film-detail.mjs';

// All particle positions are functions of the film clock. No integration
// buffer is required to reproduce a frame after a pause, cut or seek.
const projection = `#version 300 es
precision highp float;
precision highp int;
uniform float time;
uniform float phase;
uniform vec2 resolution;
${jumpCamera}
${passageCourse}

const vec2 filmHalf = vec2(836.,470.5);

float randomAt(float key) {
  uint n = uint(key)+1u;
  n ^= n >> 16;
  n *= 0x7feb352du;
  n ^= n >> 15;
  n *= 0x846ca68bu;
  n ^= n >> 16;
  return float(n)*(1./4294967296.);
}

// A stream of volcanic rock crosses the course at a shallow angle. One piece
// meets the starboard plating at the instant of the hit. It comes across the
// open space between the camera and the hull and keeps its own speed. The
// fading optical flow of the distant field does not brake it. Everything here
// is in keel space and goes through freeEye, which does not turn with the ship.
vec3 incomingAt(float id, float t, bool collision) {
  if (collision) return rockCentre+rockVelocity*sinceHit(t);
  float crossing = 4.74+1.89*randomAt(id+4.), age = t-crossing;
  float distance = 2070.*(tunnelTravel(t)-tunnelTravel(crossing));
  float side = randomAt(id+5.)>.35 ? 1. : -1.;
  return rockStream+vec3(-distance,side*(157.+237.*randomAt(id+6.))-332.*age,
    360.*(randomAt(id+7.)-.42)-123.*age);
}

// The boulder skims the starboard plating. Rock chips rebound from
// the stone's centre and sparks scatter from the point of contact.
// Retain the tangential velocity, reverse the normal component and
// let each piece follow a straight path once it has separated.
vec3 reboundAt(vec3 origin, float id, float age, float speed) {
  vec3 scatter = normalize(vec3(.86*randomAt(id+5.)-.74,1.52*randomAt(id+6.)-.88,
                               .38+.62*randomAt(id+7.)));
  vec3 slide = rockVelocity*vec3(.23,.19,-.095)*(.42+.74*randomAt(id+18.));
  return origin+(slide+speed*scatter)*age;
}
`;

// How many stars are on their way through the passage at any moment.
const passing = 1300;

// The two ends of each streak are projected separately. The tail samples
// the beginning of the exposure and the head samples the current instant.
const trails = `
uniform vec3 beam;
out vec2 brush;
flat out vec3 radiance;
flat out float extent;
const vec2 corners[] = vec2[6](vec2(0),vec2(1,0),vec2(1),vec2(0),vec2(1),vec2(0,1));

void streak(vec3 tail, vec3 head, float width, vec3 tint) {
  vec2 axis = head.xy-tail.xy;
  float span = length(axis);
  vec2 tangent = span < .0001 ? vec2(1.,0.) : axis/span;
  vec2 side = vec2(-tangent.y,tangent.x);
  vec2 corner = corners[gl_VertexID];
  float radius = max(.68*filmHalf.x/resolution.x,width);
  vec2 q = corner*2.-1.;
  vec2 pixel = mix(tail.xy,head.xy,corner.x) + (tangent*q.x+side*q.y)*radius*2.7;
  brush = vec2(corner.x*span/radius,0.)+q*2.7;
  extent = span/radius;
  radiance = tint*(width/radius);
  gl_Position = vec4(pixel/filmHalf,mix(tail.z,head.z,corner.x),1.);
}

// The stars of ordinary space are far too distant to pass anyone. Only in the
// passage, where the ship covers a light-year in a second, do they fly by. So
// they show inside the rim of the opening alone, while it grows and while it
// closes. SEEN is a place in the picture, from its middle and y up.
float insideRim(vec2 seen, float t) {
  vec2 ray = seen*vec2(1.,-1.)+filmHalf-apertureCenter(t);
  return smoothstep(0.,16.,warpRadius(t)-length(ray/vec2(1.,.82)));
}

void stars(float id, float t) {
  // Keep the same point in 3D throughout an exposure, even at the wrap.
  float pass = randomAt(id) + particleRate*tunnelTravel(t)/1.72;
  float z = .115 + (1.-fract(pass))*1.72;
  id += 50000.*floor(pass);
  float inside = passageLight(t);
  // A longer exposure than that of the walls lets the speed be seen.
  float farZ = z + mix(1.,2.5,inside)*particleRate*(tunnelTravel(t)-tunnelTravel(t-shutter));
  // Near the boundary the bundle of rays from each star is stretched
  // radially. Keep the far end pinned to the same projected direction.
  float lens = warpStretch(t);
  float stretch = lens*(2.-lens);
  farZ += stretch*(.18+.54*randomAt(id+6.))*z;
  float angle = 6.283185*randomAt(id+1.);
  float distance = 54.+1235.*pow(randomAt(id+2.),.77);
  vec2 plane = vec2(cos(angle),sin(angle)*.77)*distance;
  // All of them come from the far end of the passage.
  vec2 eye = (apertureCenter(t)-filmHalf)*vec2(1.,-1.);
  vec3 head = vec3(eye+plane/z,0.);
  vec3 tail = vec3(eye+plane/farZ,0.);
  // Most are faint and fine, a few are strong. Equally bright ones would only
  // make a grid of lines.
  float size = pow(randomAt(id+3.),7.);
  float close = inside*smoothstep(.2,.95,.34/z);
  float width = (.52+size*1.15)*(.73+.34/z)*(1.+.38*stretch+.7*close);
  float fade = smoothstep(.115,.32,z)*(1.-smoothstep(1.48,1.835,z));
  float power = (.15+size*1.1)*fade*(.67+.33/z);
  power *= .64+.57*max(stretch,smoothstep(.07,.65,tunnelSpeed(t)))+.45*stretch+.9*inside;
  // Far ahead they crowd into a point, and would only flicker there.
  power *= smoothstep(26.,230.,length(plane/z));
  // Half of them are golden. Starlight ahead arrives blue, and once a star is
  // behind the ship its light is redder: here it turns to gold.
  vec3 tint = randomAt(id+4.) < .55 ? vec3(1.,.62,.19) : vec3(.34,.66,1.);
  float behind = smoothstep(260.,980.,length(plane/z));
  tint = mix(tint,mix(vec3(.50,.76,1.25),vec3(1.28,.78,.27),behind),.6*inside);
  tint = mix(tint,vec3(1.),randomAt(id+5.)*.30);
  // A star too bright for the picture keeps its colour.
  float peak = max(tint.r,max(tint.g,tint.b));
  streak(tail,head,width,tint/peak*1.12*(1.-exp(-power*peak))*insideRim(head.xy,t));
}

`;

const glowFragment = `#version 300 es
precision highp float;
${filmDetail}
uniform float phase;
in vec2 brush;
flat in vec3 radiance;
flat in float extent;
out vec4 color;
void main() {
  float x = clamp(brush.x,0.,extent);
  vec2 q = vec2(brush.x-x,brush.y);
  float r2 = dot(q,q);
  float exposure = mix(1.,.25+.75*x/max(extent,.01),smoothstep(1.,9.,extent));
  float density = exp2(-2.7*r2)+.145*exp2(-.44*r2);
#ifdef FILM_DETAIL
  if (filmDetail() > 0. && phase < .5) {
    // Integrate narrow star trails across the pixel. Keep the same energy
    // when widening the core. The drive beam and the flash have other phases.
    vec2 step_ = vec2(dFdx(brush.y),dFdy(brush.y));
    float spread = 1.+.31*dot(step_,step_);
    density = inversesqrt(spread)*exp2(-2.7*r2/spread)+.145*exp2(-.44*r2);
  }
#endif
  color = vec4(radiance*exposure*density,0.);
}`;

// The rocks that drift past her, the one that hits first, and the pieces that
// it breaks into.
const drifting = 22, pieces = 14;
const impactLight = `
vec3 filmPoint(vec3 eye) {
  vec4 clip = jumpClip(eye);
  return clip.xyz/max(.01,clip.w)*vec3(filmHalf,1.);
}

// Last cross-section of the navigation boom in the dock drawing.
// Project it through the same bank, dolly and lens as the hull. Only
// the narrow beam and its two pools of light need fragment shading.
void openPassage() {
  vec3 bow = filmPoint(jumpLocalEye(keelSpace(vec3(1286.,378.,0.)),time));
  vec3 target = vec3((apertureCenter(time)-filmHalf)*vec2(1.,-1.),1.);
  vec3 front = mix(bow,target,beam.z);
  vec3 source = beam.x*vec3(.34,.5,1.);
  vec3 light = beam.y*vec3(.32,.5,1.);
  if (gl_InstanceID == 0) streak(bow,bow,44.,source*.62);
  else if (gl_InstanceID == 1) streak(bow,bow,11.,source*2.8);
  else if (gl_InstanceID == 2) streak(bow,front,13.,light*.57);
  else if (gl_InstanceID == 3) streak(bow,front,3.6,light*2.3);
  else if (gl_InstanceID == 4) streak(front,bow,2.,beam.y*vec3(.93,1.,1.));
  else if (gl_InstanceID == 5) streak(front,front,24.,light*.94);
  else streak(front,front,7.,light*3.4);
}

// A short flash on the exterior follows the direction of the scrape.
// The moving sparks carry the last of the light away from the ship.
void flash(float t) {
  float seconds = sinceHit(t);
  float burst = smoothstep(0.,.04,seconds)*(1.-smoothstep(.04,.19,seconds));
  vec3 point = strikePoint+vec3(0.,0.,7.);
  vec3 eye = jumpLocalEye(point,t), p = filmPoint(eye);
  float scale = 1470./eye.z;
  if (gl_InstanceID == 0) streak(p,p,scale*69.,burst*vec3(.48,.21,.056));
  else {
    vec3 rim = filmPoint(jumpLocalEye(point+vec3(-17.,-11.,9.),t));
    streak(p,rim,scale*18.,burst*vec3(1.6,1.24,.86));
  }
}

void sparks(float id, float t) {
  float seconds = sinceHit(t), start = randomAt(id+1.);
  float age = seconds-.085*start*start;
  // The finest chips cool first. A few embers can still be seen
  // travelling clear of the ship as the engines shut down.
  float life = .19+.59*randomAt(id+8.);
  if (age <= 0. || age >= life) {
    gl_Position = vec4(2.,2.,2.,1.);
    return;
  }
  float speed = 140.+990.*pow(randomAt(id+9.),1.46);
  vec3 source = strikePoint+vec3(-12.*start,9.*(randomAt(id+4.)-.5),6.);
  // The exposure starts no earlier than first contact.
  vec3 eye = freeEye(reboundAt(source,id,age,speed),t);
  vec3 previous = reboundAt(source,id,max(0.,age-1./36.),speed);
  vec3 head = filmPoint(eye), tail = filmPoint(freeEye(previous,t));
  float heat = 1.-age/life;
  float power = smoothstep(0.,.03,age)*(.65+1.15*randomAt(id+10.))*sqrt(heat);
  vec3 tint = mix(vec3(1.,.106,.012),vec3(1.,.84,.49),heat*heat);
  streak(tail,head,(.4+1.04*randomAt(id+11.))*clamp(1700./eye.z,.6,2.),power*tint);
}

void main() {
  float id = 16.*float(gl_InstanceID);
  if (phase < .5) stars(id,time);
  else if (phase < 1.5) sparks(id,time);
  else if (phase < 2.5) flash(time);
  else openPassage();
}
`;

export function createJumpDebris(gl, compile) {
  const coarseMesh = 7;
  const glow = compile(gl, glowFragment, projection + trails + impactLight);
  const head = '#version 300 es\nprecision highp float;\nprecision highp int;\n';
  const sheetPass = compile(gl, head+asteroidShape+sheetFragment);
  const rockPass = drawn => compile(gl, `${head}uniform float time;\nconst bool drawn = ${drawn};\n`
    +riftSource+jumpTravel+asteroidShape+asteroidFragment,
  `${projection}const int drifting = ${drifting};\n${asteroidShape}${asteroidVertex}`);
  const striking = rockPass(true), rocks = rockPass(false);
  if (!glow || !rocks || !striking || !sheetPass) throw new Error('Jump debris program unavailable');
  const library = rockLibrary(gl, sheetPass,
    Array.from({ length:drifting-1+pieces }, (_, i) => [22000+64*(i+1), i+1 < drifting ? 0 : 1]));
  function stones(pass, seconds, grid, first, count) {
    gl.useProgram(pass.program);
    gl.uniform1f(pass.uniforms.time, seconds);
    gl.uniform2i(pass.uniforms.mesh ??= gl.getUniformLocation(pass.program, 'mesh'), grid, first);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 36*grid*grid, count);
  }
  function draw(seconds, afterShip = false, fine = false) {
    const beam = afterShip && driveBeam(seconds);
    if (afterShip ? seconds <= collapse && !beam : !warpEntry(seconds)) return;
    // Select the mesh at the same precision as the shader's time uniform.
    // On the contact frame the rock is still whole.
    const intact = Math.fround(seconds) <= impact;
    // The rocks appear when the passage falls.
    if (afterShip && seconds > collapse) {
      // Preserve the ship's depth buffer to occlude fragments at contact.
      gl.enable(gl.DEPTH_TEST);
      // Only the approaching rock gets close enough to resolve its crater rims.
      if (intact) draw.striking(seconds, fine);
      gl.activeTexture(gl.TEXTURE4);
      gl.bindTexture(gl.TEXTURE_2D, library.image);
      gl.useProgram(rocks.program);
      gl.uniform1i(rocks.uniforms.light, 4);
      stones(rocks, seconds, coarseMesh, 1, drifting-1+(intact ? 0 : pieces));
    }
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(glow.program);
    gl.uniform1f(glow.uniforms.time, seconds);
    gl.uniform2f(glow.uniforms.resolution, gl.drawingBufferWidth, gl.drawingBufferHeight);
    if (!afterShip) {
      gl.uniform1f(glow.uniforms.phase, 0);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, passing);
    }
    if (beam) {
      gl.uniform1f(glow.uniforms.phase, 3);
      gl.uniform3f(glow.uniforms.beam ??= gl.getUniformLocation(glow.program, 'beam'),
        beam.charge, beam.power, beam.reach);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, 7);
    }
    if (afterShip && !intact) {
      const age = (seconds-impact)*secondsPerFilm;
      if (age < .88) {
        gl.uniform1f(glow.uniforms.phase, 1);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, 176);
      }
      if (age < .19) {
        gl.uniform1f(glow.uniforms.phase, 2);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, 2);
      }
    }
    if (afterShip) gl.disable(gl.DEPTH_TEST);
    gl.blendFunc(gl.ONE, gl.ZERO);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
  }
  /** Works out rocks off screen. Call it before the picture is begun. */
  draw.expose = seconds => library.prepare(seconds > collapse ? Infinity : 1);
  // The software player's exposure needs this one rock on a clear sky.
  draw.striking = (seconds, fine) => stones(striking, seconds, fine ? 44 : 24, 0, 1);
  return draw;
}

// The sheet with all rocks but the one that hits, see asteroid.mjs. They are
// worked out one a picture during the flight, long before anyone sees them.
// ROCKS are the number of each and whether it has just broken off.
export function rockLibrary(gl, pass, rocks) {
  const { across, cell } = sheet, width = 2*across*cell, height = across*cell, all = rocks.length;
  const image = gl.createTexture(), buffer = gl.createFramebuffer();
  let done = 0;
  gl.activeTexture(gl.TEXTURE4);
  gl.bindTexture(gl.TEXTURE_2D, image);
  gl.texStorage2D(gl.TEXTURE_2D, 3, gl.RGBA8, width, height);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  function prepare(count) {
    if (done === all) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, image, 0);
    gl.useProgram(pass.program);
    const rock = pass.uniforms.rock ??= gl.getUniformLocation(pass.program, 'rock');
    const part = pass.uniforms.part ??= gl.getUniformLocation(pass.program, 'part');
    for (const end = Math.min(all, done+count); done < end; done++) {
      gl.uniform2f(rock, ...rocks[done]);
      for (const half of [0, 1]) {
        gl.uniform1f(part, half);
        gl.viewport((done%across+half*across)*cell, Math.floor(done/across)*cell, cell, cell);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    if (done < all) return;
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, image);
    gl.generateMipmap(gl.TEXTURE_2D);
  }
  return { image, prepare };
}
