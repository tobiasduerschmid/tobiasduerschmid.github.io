import { riftSource } from './scene-sun.mjs';
import { jumpCamera } from './departure.mjs';
import { collapse, driveBeam, jumpTravel, warpEntry } from './flight-time.mjs';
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
const vec3 breach = vec3(844.,394.,78.);
const vec3 centerline = vec3(844.,383.,0.);

float randomAt(float key) {
  uint n = uint(key)+1u;
  n ^= n >> 16;
  n *= 0x7feb352du;
  n ^= n >> 15;
  n *= 0x846ca68bu;
  n ^= n >> 16;
  return float(n)*(1./4294967296.);
}

// A pressure pulse dislodges the first plates, then the torn seam vents
// smaller particles. Each inherits the ship's velocity at the release time.
float releaseTime(float id) {
  float r = randomAt(id+1.);
  return 6. + (randomAt(id+2.) < .43 ? .21*r*r : 1.92*r);
}

// Recover station scale and roll from the shared camera. Work in an
// unbanked orthonormal basis after release so the ship can turn underneath
// the fragments without stretching them or changing their direction.
mat3 launchFrame(float t) {
  vec3 origin = jumpLocalEye(vec3(0.),t);
  mat3 axes = mat3(jumpLocalEye(vec3(100.,0.,0.),t)-origin,
                   jumpLocalEye(vec3(0.,100.,0.),t)-origin,
                   jumpLocalEye(vec3(0.,0.,100.),t)-origin)*.01;
  vec3 forward = normalize(axes[0]);
  vec3 side = normalize(cross(vec3(0.,1.,0.),forward));
  return transpose(mat3(forward,cross(side,forward),side))*axes;
}

vec3 stationAt(vec3 freePoint, float t) {
  return keelSpace(centerline)+transpose(launchFrame(t))*freePoint;
}

// Part of the exposure in which the rear of the rock leaves a trail. With all
// of it the rock would be a streak and no longer a rock.
const float rockTrail = .5;
// The rock that hits comes from ahead, below and starboard, across the open
// space between the camera and the hull. It keeps its own speed. The fading
// optical flow of the distant field does not brake it.
const vec3 rockVelocity = -7600.*vec3(.52,.46,.72);

// A stream of volcanic rock crosses the course at a shallow angle. One piece
// intersects the starboard plating at the same instant as the hull recoil.
vec3 incomingAt(float id, float t, bool collision) {
  float crossing = collision ? 6. : 4.74+1.89*randomAt(id+4.);
  float age = t-crossing;
  vec3 origin = keelSpace(breach)-keelSpace(centerline);
  if (collision) return launchFrame(crossing)*(origin+rockVelocity*age);
  float distance = 2070.*(tunnelTravel(t)-tunnelTravel(crossing));
  float side = randomAt(id+5.)>.35 ? 1. : -1.;
  origin += vec3(0.,side*(157.+237.*randomAt(id+6.)),360.*(randomAt(id+7.)-.42));
  return launchFrame(crossing)*(origin+vec3(-distance,-332.*age,-123.*age));
}

vec3 debrisAt(float id, float birth, float t, float impulse) {
  float age = max(0.,t-birth);
  float lag = tunnelTravel(t)-tunnelTravel(birth)-tunnelSpeed(birth)*age;
  vec3 source = breach + vec3((randomAt(id+3.)-.3)*19.,(randomAt(id+4.)-.5)*7.,1.);
  // Everything leaves through the gap between the two rings. It is outside
  // of them before it can drift aft across the nearer one.
  float outward = 74.+119.*randomAt(id+7.);
  vec3 velocity = vec3(outward*(.8*randomAt(id+5.)-.12),(randomAt(id+6.)-.39)*278.,outward);
  // Early splinters bounce off with the speed of the strike. The later
  // ones inherit less of it as the drive falls away.
  float carried = (1.-smoothstep(0.,.21,birth-6.))*randomAt(id+18.);
  vec3 eject = velocity*impulse + vec3(-90.,-185.,900.)*carried;
  return launchFrame(birth)*(keelSpace(source)-keelSpace(centerline)+eject*age-vec3(2070.*lag,0.,0.));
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

// Each hull shard is a folded, irregular seven-sided casting with two
// broad faces and a closed torn edge. It spins about one inertial axis.
const fragments = `
out vec3 point;
out vec3 skin;
flat out float cut;
flat out float heat;
flat out float finish;
flat out int volcanic;
out float smear;

vec3 brokenPlate(int side, int corner, float face, float id) {
  if (corner == 0) return vec3(0.,0.,.083*face);
  int edge = (side+corner-1)%7;
  float seed = id + 20. + float(edge)*3.;
  float angle = .897598*(float(edge)+.48*randomAt(seed));
  float radius = .58+.69*randomAt(seed+1.);
  vec2 p = vec2(cos(angle),sin(angle)*(.33+.55*randomAt(id+14.)))*radius;
  float fold = abs(p.x-.23)*(.12+.39*randomAt(id+15.));
  return vec3(p,fold-.12+.085*face+.12*(randomAt(seed+2.)-.5));
}

void main() {
  float id = 22000.+64.*float(gl_InstanceID);
  bool approach = gl_InstanceID < 22;
  bool collision = gl_InstanceID == 0;
  float birth = approach ? collapseAt : releaseTime(id);
  float age = time-birth;
  if (age <= 0. || (collision && time >= 6.)) {
    gl_Position = vec4(2.,2.,2.,1.);
    return;
  }
  int index = gl_VertexID%12;
  int corner[] = int[12](0,1,2,0,2,1,1,2,2,2,1,1);
  float face = index < 3 || (index >= 8 && index <= 10) ? 1. : -1.;
  cut = index < 6 ? 0. : 1.;
  skin = brokenPlate(gl_VertexID/12,corner[index],face,id);
  // The incoming stones have a deep, uneven profile. Only the material
  // that breaks away from Wanderer has thin folded edges.
  volcanic = approach ? 1 : 0;
  if (approach) {
    skin.y *= 1.3;
    skin.z += face*(corner[index]==0 ? .62 : .19);
    if (collision) skin.z *= 1.5;
  }
  float weight = pow(randomAt(id+8.),2.);
  float size = 3.4+12.5*weight;
  if (approach) size = collision ? 36. : 4.8+13.4*weight;
  vec3 axis = normalize(vec3(randomAt(id+9.)-.5,.24+randomAt(id+10.),randomAt(id+11.)-.5));
  float angle = randomAt(id+12.)*.88 + age*(2.1+6.8*randomAt(id+13.))/(.76+weight);
  float c = cos(angle);
  vec3 spin = skin*c+cross(axis,skin)*sin(angle)+axis*dot(axis,skin)*(1.-c);
  vec3 offset = approach ? incomingAt(id,time,collision) : debrisAt(id,birth,time,.89-.38*weight);
  smear = 0.;
  if (collision) {
    // The open shutter draws the rear of the rock out into a fading trail.
    vec3 drawn = offset-incomingAt(id,time-shutter,true);
    smear = smoothstep(.2,-.9,dot(spin,normalize(drawn)));
    offset -= drawn*smear*rockTrail;
  }
  vec3 station = stationAt(offset+spin*size,time);
  point = jumpLocalEye(station,time);
  heat = approach ? 0. : exp(-age*(1.9+.87*randomAt(id+16.)));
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
flat in float heat;
flat in float finish;
flat in int volcanic;
in float smear;
flat in float cut;
uniform float time;
${riftSource}
${jumpTravel}
out vec4 color;

void main() {
  // The rocks drift in normal space. The passage hides them until its edge
  // has drawn past.
  vec2 pixel = point.xy/point.z*vec2(1.,-1.)*1470.+vec2(836.,470.5);
  if (length((pixel-riftCenter)/vec2(1.,.82)) < warpRadius(time)) discard;
  vec3 n = normalize(cross(dFdx(point),dFdy(point)));
  vec3 eye = normalize(-point);
  if (dot(n,eye)<0.) n = -n;
  vec3 key = normalize(vec3((riftCenter-vec2(836.,470.5))*vec2(1.,-1.),1470.));
  float diffuse = max(0.,dot(n,key));
  float glint = pow(max(0.,dot(n,normalize(key+eye))),22.);
  float rim = pow(1.-clamp(dot(n,eye),0.,1.),3.);
  vec3 cool = vec3(.136,.19,.28)*(.46+max(0.,-n.z));
  vec3 gold = vec3(1.,.68,.32);
  if (volcanic == 1) {
    // Rough stone scatters light past its own terminator.
    float scattered = max(0.,(dot(n,key)+.55)/1.55);
    vec2 grain = .34*skin.xy+.21*skin.z+finish;
    float stone = texture(alloy,grain).r + .27*texture(alloy,grain*2.7).b;
    color = vec4((cool*.61+vec3(1.,.80,.56)*(1.9*scattered+.55*rim))*(.22+.65*stone)*(1.-.92*smear),1.);
    return;
  }
  // Use the hull's panel and frame textures on the exposed facets. The
  // edge catches a little light from the rift as each shard tumbles.
  vec2 casing = skin.xy*.172+vec2(finish,fract(finish*17.3));
  float plating = texture(alloy,casing).g;
  float ribs = texture(frame,casing*.64).g;
  float surface = mix(plating,1.64*ribs,max(cut,step(.62,finish)));
  float close = 1.-smoothstep(.04,.26,length(fwidth(skin)));
  float band = abs(fract(skin.y*1.73+finish)-.5);
  float seam = smoothstep(.43,.47,band)*close;
  float lip = close*exp2(-1670.*(band-.39)*(band-.39));
  float line = dot(reflect(-eye,n),key);
  float arcLight = exp2(-65.*(line-.58)*(line-.58));
  vec3 shell = (cool+gold*.68*diffuse)*(.16+.28*finish-.17*seam+.21*lip+.93*surface);
  shell += gold*(.19+.21*close)*arcLight*(1.-.77*seam);
  vec3 arc = vec3(1.,.32,.062)*heat*(.24+1.46*cut);
  color = vec4(shell + gold*(.8*glint+.28*rim+.12*cut)*(.46+1.18*surface) + arc,1.);
}`;

const rupture = `
vec3 filmPoint(vec3 p, float t) {
  vec4 clip = jumpClip(jumpLocalEye(p,t));
  return clip.xyz/max(.01,clip.w)*vec3(filmHalf,1.);
}

// Last cross-section of the navigation boom in the dock drawing.
// Project it through the same bank, dolly and lens as the hull. Only
// the narrow beam and its two pools of light need fragment shading.
void openPassage() {
  vec3 bow = filmPoint(keelSpace(vec3(1286.,378.,0.)),time);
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

void vent(float t) {
  float age = t-6.;
  float light = smoothstep(0.,.085,age)*(.45+.83*exp(-1.75*age));
  light *= .96+.04*sin(7.*age);
  vec3 p = filmPoint(keelSpace(breach+vec3(0.,0.,7.)),t);
  vec3 axis = filmPoint(keelSpace(breach+vec3(19.,-2.,8.)),t)-p;
  if (gl_InstanceID == 0) {
    streak(p,p,43.,light*vec3(.51,.119,.027));
  } else if (gl_InstanceID == 1) {
    streak(p-axis,p+axis,5.2,light*vec3(1.45,.71,.22));
  } else {
    vec3 nozzle = filmPoint(keelSpace(breach+vec3(-3.,4.,39.)),t);
    streak(nozzle,p,11.,light*vec3(.71,.22,.12));
  }
}

// The glow expands into a diffuse jet after the initial metal spray.
// The gas cools and falls behind the accelerating hull even as the
// rotating seam changes the direction of each new release.
void vapor(float id, float t) {
  float birth = 6. + .044*float(gl_InstanceID);
  float age = t-birth;
  if (age <= 0. || age >= .94) {
    gl_Position = vec4(2.,2.,2.,1.);
    return;
  }
  vec3 origin = keelSpace(breach)-keelSpace(centerline);
  vec3 jet = vec3(-20.-16.*randomAt(id), 74.*(randomAt(id+1.)-.27), 177.+67.*randomAt(id+2.));
  float drift = 2070.*(tunnelTravel(t)-tunnelTravel(birth)-age*tunnelSpeed(birth));
  vec3 center = launchFrame(birth)*(origin+jet*age-vec3(drift,0.,0.));
  vec3 point = jumpLocalEye(stationAt(center,t),t);
  vec4 clip = jumpClip(point);
  vec3 pixel = clip.xyz/clip.w*vec3(filmHalf,1.);
  float width = (8.+age*(49.+33.*randomAt(id+3.)))*1470./clip.w;
  float density = smoothstep(0.,.053,age)*(1.-smoothstep(.09,.94,age));
  vec3 gas = mix(vec3(1.,.38,.09),vec3(.26,.51,.85),smoothstep(.04,.45,age));
  streak(pixel,pixel,width,.139*density*gas*(1.-smoothstep(6.18,8.16,birth)));
}

void sparks(float id, float t) {
  float birth = releaseTime(id);
  float age = t-birth;
  float life = .24+.87*randomAt(id+8.);
  if (age <= 0. || age >= life) {
    gl_Position = vec4(2.,2.,2.,1.);
    return;
  }
  float impulse = 1.04+1.74*randomAt(id+9.);
  float openTime = max(birth,t-shutter);
  vec3 head = filmPoint(stationAt(debrisAt(id,birth,t,impulse),t),t);
  vec3 tail = filmPoint(stationAt(debrisAt(id,birth,openTime,impulse),openTime),openTime);
  float heat = 1.-age/life;
  float power = smoothstep(0.,shutter,age)*(.56+.98*randomAt(id+10.))*heat;
  vec3 tint = mix(vec3(1.,.106,.012),vec3(1.,.84,.49),heat*heat);
  streak(tail,head,.54+1.01*randomAt(id+11.),power*tint);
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
  if (!glow || !shards) throw new Error('Jump debris program unavailable');
  return (seconds, afterShip = false) => {
    const beam = afterShip && driveBeam(seconds);
    if (afterShip ? seconds <= collapse && !beam : !warpEntry(seconds)) return;
    // The rocks appear when the passage falls.
    if (afterShip && seconds > collapse) {
      // Preserve the ship's depth buffer to occlude particles at the breach.
      gl.enable(gl.DEPTH_TEST);
      gl.useProgram(shards.program);
      gl.uniform1f(shards.uniforms.time, seconds);
      // The flight pass leaves both materials on these units.
      gl.uniform1i(shards.uniforms.alloy, 1);
      gl.uniform1i(shards.uniforms.frame, 2);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 7 * 12, seconds < 6 ? 22 : 69);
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
    if (afterShip && seconds > 6) {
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
  };
}
