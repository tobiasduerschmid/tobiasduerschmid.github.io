import { riftSource } from './scene-sun.mjs';
import { jumpCamera } from './departure.mjs';
import { collapse, driveBeam, impact, jumpTravel, warpEntry } from './flight-time.mjs';
import { asteroidFragment, asteroidShape, asteroidVertex, sheet, sheetFragment } from './asteroid.mjs';
import { passageCourse } from './passage.mjs';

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
  if (collision) return breach+rockVelocity*sinceHit(t);
  float crossing = 4.74+1.89*randomAt(id+4.), age = t-crossing;
  float distance = 2070.*(tunnelTravel(t)-tunnelTravel(crossing));
  float side = randomAt(id+5.)>.35 ? 1. : -1.;
  return breach+vec3(-distance,side*(157.+237.*randomAt(id+6.))-332.*age,
    360.*(randomAt(id+7.)-.42)-123.*age);
}

// The blow throws out most of it at once. Then the air behind the torn plates
// blows out a little more, less and less of it. In seconds after the hit.
float releaseAt(float id) {
  float r = randomAt(id+1.);
  return randomAt(id+2.) < .62 ? .16*r*r : .1+3.9*r*r;
}

// Where a piece is that broke off at BIRTH. It takes along what the hull had
// there of her turn, and from then on nothing slows it down or bends its way.
// FAST is its speed in distances a second.
vec3 looseAt(float id, float birth, float seconds, float fast) {
  vec3 source = breach+vec3((randomAt(id+3.)-.5)*26.,(randomAt(id+4.)-.5)*22.,2.);
  // Everything leaves through the gap between the two rings. It is outside
  // of them before it can reach either.
  vec3 way = normalize(vec3(1.15*randomAt(id+5.)-.5,1.5*randomAt(id+6.)-.95,1.));
  vec3 carried = (knocked(source,birth+.02)-knocked(source,birth-.02))/.04;
  // What leaves with the blow flies on past the ship as the rock did.
  float early = 1.-smoothstep(0.,.16,birth);
  vec3 onward = rockVelocity*vec3(.16,.26,0.)*early*randomAt(id+18.);
  return knocked(source,birth)+(way*fast+onward+carried)*(seconds-birth);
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
  color = vec4(radiance*exposure*density,0.);
}`;

// The rocks that drift past her, the one that hits first, and the pieces that
// it breaks into.
const drifting = 22, pieces = 14;
// How finely the mesh of a rock is cut, along the edge of a cube. Only the one
// that hits is ever seen large before it has gone.
const fineMesh = 24, coarseMesh = 7;
const plates = 58;

// Each hull shard is a sheet torn out of the plating: thin, bent, with a
// ragged edge. It spins about one inertial axis.
const fragments = `
out vec3 point;
out vec3 skin;
flat out float outside;
flat out float edge;
flat out float heat;
flat out float finish;

const int teeth = 11;
vec3 tornSheet(int side, int corner, float face, float id) {
  if (corner == 0) return vec3(0.,0.,.022*face);
  int tooth = (side+corner-1)%teeth;
  float seed = id+20.+float(tooth)*3.;
  float angle = 6.2831853/float(teeth)*(float(tooth)+.7*randomAt(seed)-.35);
  // A sheet of four sides, with teeth where it tore.
  vec2 way = vec2(cos(angle),sin(angle));
  float square = 1./max(abs(way.x),abs(way.y));
  vec2 p = way*mix(1.,square,.8)*(.62+.42*randomAt(seed+1.))*vec2(1.,.34+.5*randomAt(id+14.));
  // Rolled up at one end and creased across the middle.
  float bend = .42*(randomAt(id+15.)-.3)*p.x*p.x+.30*(randomAt(id+18.)-.5)*abs(p.x+.7*p.y);
  return vec3(p,bend+.022*face+.10*(randomAt(seed+2.)-.5));
}

void main() {
  float id = 26000.+64.*float(gl_InstanceID);
  float seconds = sinceHit(time), birth = releaseAt(id), age = seconds-birth;
  if (age <= 0.) {
    gl_Position = vec4(2.,2.,2.,1.);
    return;
  }
  int index = gl_VertexID%12;
  int corner[] = int[12](0,1,2,0,2,1,1,2,2,2,1,1);
  float face = index < 3 || (index >= 8 && index <= 10) ? 1. : -1.;
  outside = index < 3 ? 1. : 0.;
  edge = index < 6 ? 0. : 1.;
  skin = tornSheet(gl_VertexID/12,corner[index],face,id);
  float weight = pow(randomAt(id+8.),2.), size = 4.+20.*weight;
  vec3 axis = normalize(vec3(randomAt(id+9.)-.5,.24+randomAt(id+10.),randomAt(id+11.)-.5));
  vec3 turn = axis*(6.2831853*randomAt(id+12.)+age*(1.+3.4*randomAt(id+13.))/(.76+weight));
  vec3 at = looseAt(id,birth,seconds,(70.+230.*randomAt(id+7.))*(1.-.55*weight));
  point = freeEye(at+turnedBy(skin,turn)*size,time);
  heat = exp(-age*(.9+.5*randomAt(id+16.)));
  finish = randomAt(id+17.);
  gl_Position = jumpClip(point);
}
`;

const metal = `#version 300 es
precision highp float;
uniform sampler2D alloy;
uniform sampler2D frame;
in vec3 point;
in vec3 skin;
flat in float outside;
flat in float edge;
flat in float heat;
flat in float finish;
${riftSource}
out vec4 color;

void main() {
  vec3 n = normalize(cross(dFdx(point),dFdy(point)));
  vec3 eye = normalize(-point);
  if (dot(n,eye)<0.) n = -n;
  vec3 key = normalize(vec3((riftCenter-vec2(836.,470.5))*vec2(1.,-1.),1470.));
  vec2 casing = skin.xy*.31+vec2(finish,fract(finish*17.3));
  float worn = texture(alloy,casing).g, ribs = texture(frame,casing*.8).g;
  float fine = 1.-smoothstep(.04,.26,length(fwidth(skin)));
  // Outside the bronze paint of the hull with its joints and rivets, inside
  // bare ribbed steel, and bright metal where it tore.
  vec2 panel = abs(fract(skin.xy*vec2(1.7,2.6)+finish)-.5);
  float joint = fine*smoothstep(.455,.485,max(panel.x,panel.y));
  float rivet = fine*(1.-smoothstep(.05,.09,length(fract(skin.xy*8.+finish)-.5)))*smoothstep(.34,.40,max(panel.x,panel.y));
  vec3 paint = vec3(.62,.39,.25)*(.45+.9*worn)*(1.-.75*joint)+.25*rivet;
  vec3 steel = vec3(.24,.29,.36)*(.3+1.5*ribs);
  vec3 base = mix(mix(steel,paint,outside),vec3(.52,.50,.47),edge);
  float gloss = mix(mix(.55,.30,outside),1.,edge);
  // Smooth sheet mirrors the star in one hard glint, and the blue of the sky.
  vec3 mirrored = reflect(-eye,n);
  float line = max(0.,dot(mirrored,key));
  float glint = pow(line,60.)*2.6+pow(line,9.)*.5;
  float sky = max(0.,.3+.7*dot(mirrored,normalize(vec3(-.45,.62,-.64))));
  vec3 light = vec3(3.2,2.2,1.3)*max(0.,dot(n,key))+vec3(.42,.52,.70)*(.45+.75*sky);
  color = vec4(base*light+gloss*(vec3(1.,.74,.44)*glint+vec3(.42,.56,.80)*sky*sky*sky)
    +vec3(1.,.32,.062)*heat*(.10+.75*edge),1.);
}`;

const rupture = `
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

// The burst of the blow, then the glow of what burns behind the torn plates.
void vent(float t) {
  float s = sinceHit(t);
  float glow = smoothstep(0.,.06,s)*(.30+.7*exp(-1.6*s))*(1.-.7*smoothstep(1.5,4.,s));
  float burst = smoothstep(0.,.05,s)*exp(-7.*s);
  vec3 hole = jumpLocalEye(breach+vec3(0.,0.,7.),t);
  vec3 p = filmPoint(hole);
  float near = 1470./hole.z;
  if (gl_InstanceID == 0) streak(p,p,near*(58.+90.*burst),glow*vec3(.40,.105,.026)+burst*vec3(.5,.24,.09));
  else if (gl_InstanceID == 1) streak(p,p,near*(13.+30.*burst),glow*vec3(1.05,.52,.17)+burst*vec3(1.3,1.,.66));
  else {
    vec3 reach = filmPoint(jumpLocalEye(breach+vec3(-2.,-4.,60.),t));
    streak(reach,p,near*15.,glow*vec3(.42,.15,.07));
  }
}

// Air rushes out of the hole for a while. It freezes to a thin mist that
// spreads and flies on.
void vapor(float id, float t) {
  float birth = .05+.05*float(gl_InstanceID), age = sinceHit(t)-birth;
  if (age <= 0. || age >= 1.5) {
    gl_Position = vec4(2.,2.,2.,1.);
    return;
  }
  vec3 eye = freeEye(looseAt(id,birth,birth+age,150.+90.*randomAt(id+7.)),t);
  vec3 pixel = filmPoint(eye);
  float width = (8.+age*(46.+34.*randomAt(id+3.)))*1470./eye.z;
  float density = smoothstep(0.,.08,age)*(1.-smoothstep(.1,1.5,age));
  vec3 gas = mix(vec3(1.,.42,.12),vec3(.30,.46,.68),smoothstep(.04,.5,age));
  streak(pixel,pixel,width,.10*density*gas*(1.-smoothstep(.6,2.5,birth)));
}

void sparks(float id, float t) {
  float seconds = sinceHit(t), birth = releaseAt(id), age = seconds-birth;
  float life = .5+2.1*randomAt(id+8.)*randomAt(id+12.);
  if (age <= 0. || age >= life) {
    gl_Position = vec4(2.,2.,2.,1.);
    return;
  }
  float fast = 110.+900.*pow(randomAt(id+9.),1.5);
  // A 24th of a second of the viewer.
  float open = max(birth,seconds-1./24.);
  vec3 eye = freeEye(looseAt(id,birth,seconds,fast),t);
  vec3 head = filmPoint(eye), tail = filmPoint(freeEye(looseAt(id,birth,open,fast),t));
  float heat = 1.-age/life;
  float power = smoothstep(0.,.03,age)*(.6+1.1*randomAt(id+10.))*heat;
  vec3 tint = mix(vec3(1.,.106,.012),vec3(1.,.84,.49),heat*heat);
  streak(tail,head,(.42+.95*randomAt(id+11.))*clamp(1700./eye.z,.6,2.),power*tint);
}

void main() {
  float id = 16.*float(gl_InstanceID);
  if (phase < .5) stars(id,time);
  else if (phase < 1.5) sparks(id,time);
  else if (phase < 2.5) vent(time);
  else if (phase < 3.5) vapor(id,time);
  else openPassage();
}
`;

export function createJumpDebris(gl, compile) {
  const glow = compile(gl, glowFragment, projection + trails + rupture);
  const shards = compile(gl, metal, projection + fragments);
  const head = '#version 300 es\nprecision highp float;\nprecision highp int;\n';
  const sheetPass = compile(gl, head+asteroidShape+sheetFragment);
  const rockPass = drawn => compile(gl, `${head}uniform float time;\nconst bool drawn = ${drawn};\n`
    +riftSource+jumpTravel+asteroidShape+asteroidFragment,
  `${projection}const int drifting = ${drifting};\n${asteroidShape}${asteroidVertex}`);
  const striking = rockPass(true), rocks = rockPass(false);
  if (!glow || !shards || !rocks || !striking || !sheetPass) throw new Error('Jump debris program unavailable');
  const library = rockLibrary(gl, sheetPass,
    Array.from({ length:drifting-1+pieces }, (_, i) => [22000+64*(i+1), i+1 < drifting ? 0 : 1]));
  function stones(pass, seconds, grid, first, count) {
    gl.useProgram(pass.program);
    gl.uniform1f(pass.uniforms.time, seconds);
    gl.uniform2i(pass.uniforms.mesh ??= gl.getUniformLocation(pass.program, 'mesh'), grid, first);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 36*grid*grid, count);
  }
  function draw(seconds, afterShip = false) {
    const beam = afterShip && driveBeam(seconds);
    if (afterShip ? seconds <= collapse && !beam : !warpEntry(seconds)) return;
    // The rocks appear when the passage falls.
    if (afterShip && seconds > collapse) {
      // Preserve the ship's depth buffer to occlude particles at the breach.
      gl.enable(gl.DEPTH_TEST);
      if (seconds < impact) stones(striking, seconds, fineMesh, 0, 1);
      gl.activeTexture(gl.TEXTURE4);
      gl.bindTexture(gl.TEXTURE_2D, library.image);
      gl.useProgram(rocks.program);
      gl.uniform1i(rocks.uniforms.light, 4);
      stones(rocks, seconds, coarseMesh, 1, drifting-1+(seconds < impact ? 0 : pieces));
      if (seconds > impact) {
        gl.useProgram(shards.program);
        gl.uniform1f(shards.uniforms.time, seconds);
        // The flight pass leaves both materials on these units.
        gl.uniform1i(shards.uniforms.alloy, 1);
        gl.uniform1i(shards.uniforms.frame, 2);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 11 * 12, plates);
      }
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
      gl.uniform1f(glow.uniforms.phase, 4);
      gl.uniform3f(glow.uniforms.beam ??= gl.getUniformLocation(glow.program, 'beam'),
        beam.charge, beam.power, beam.reach);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, 7);
    }
    if (afterShip && seconds > impact) {
      gl.uniform1f(glow.uniforms.phase, 1);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, 554);
      gl.uniform1f(glow.uniforms.phase, 2);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, 3);
      gl.uniform1f(glow.uniforms.phase, 3);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, 49);
    }
    if (afterShip) gl.disable(gl.DEPTH_TEST);
    gl.blendFunc(gl.ONE, gl.ZERO);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
  }
  /** Works out rocks off screen. Call it before the picture is begun. */
  draw.expose = seconds => library.prepare(seconds > collapse ? Infinity : 1);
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
