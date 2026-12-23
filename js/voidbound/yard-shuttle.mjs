import { sceneTime, shotTime, timing } from './edit.mjs';
import { openingAudio } from './opening-cues.mjs';
import { openingPerformances } from './speech-cues.mjs';
import { yardSpace } from './yard-space.mjs';
import { boatLeaves } from './launch.mjs';

// The bow reaches the Sun on "dim" and the cabin passes on "star".
// Follow the recorded word through the yard camera's slower clock.
const star = openingPerformances['shipyard-3']?.[1].star ?? 371;
const transitTime = timing('shipyard').lead/1000 + openingAudio.shipyard.starts[3] + star/100;
const transit = sceneTime('shipyard', transitTime);

// While the runabout crosses the Sun, in real seconds from the moment its cabin
// does: when its bow and its stern pass the disc, and how long its light needs
// to come back. NEAR is how long before and after that it is close to the disc.
const near = .5, bow = -.6, covered = -.17, stern = .52, brighten = .35;
const soft = t => { const x = Math.min(1,Math.max(0,t)); return x*x*(3-2*x); };

/**
 * How much of the Sun's glare the lens still sees at a time of the yard's
 * camera: the rays, which come from the disc alone, and the wide glow, which
 * the boat cannot hide. Undefined while the boat is elsewhere.
 */
export function sunBehindShuttle(seconds) {
  const t = shotTime('shipyard',seconds)-transitTime;
  if (t < bow-near || t > stern+brighten+near) return;
  const hidden = soft((t-bow)/(covered-bow))*(1-soft((t-stern)/brighten));
  return { rays:1-hidden, glow:1-.4*hidden };
}

// All traffic uses the same solid model, local coordinate system and
// illuminated materials. The workboats share the station depth buffer.
const camera = `
${yardSpace}
const float focal = dockFocal;
const vec2 center = dockCenter;
vec2 project(vec3 p) {
  return center + p.xy * vec2(focal,-focal) / p.z;
}

`;

const vertex = `#version 300 es
precision highp float;
uniform float time;
flat out vec3 position;
flat out mat3 basis;
flat out float power;
out vec2 pixel;
${camera}
// Double integral of a smoothstep throttle. The velocity is continuous at
// both ends of the ramp, including when scrubbing the narration clock.
float rampTravel(float elapsed, float duration) {
  float t = clamp(elapsed/duration,0.,1.);
  float coast = max(0.,elapsed-duration);
  return duration*duration*t*t*t*t*(.25-.10*t) + .5*coast*(duration+coast);
}

const vec3 first = vec3(.512,.015,.12);
const vec3 second = vec3(.55,.025,.362);
const float cut = 2.55, stopBurn = 3.75, restart = 5.18, full = 6.60;
// The boat clears the sky above the berth before the ship lifts.
const vec3 third = vec3(9.6,4.4,1.5);
const float away = ${boatLeaves[0].toFixed(3)}, flatOut = ${boatLeaves[1].toFixed(3)};
const float cameraScale = surveyScale/28.;

// Two prograde burns separated by a constant-velocity coast during the slew,
// then a last one up and out of the picture.
vec3 tugTravel(float t) {
  vec3 offset = vec3(3.84,.42,.48)*t;
  offset += first*(.5*t*t-rampTravel(t-cut,stopBurn-cut));
  offset += second*rampTravel(t-restart,full-restart);
  return .85*offset+third*rampTravel(t-away,flatOut-away);
}

// Back-project the camera's solar sightline at the crossing, then undo
// the travel to get a fixed starting point. Only the upper deck grazes
// the disc. sunBehindShuttle says what the lens still sees of its light.
vec3 tugOrigin() {
  const float crossing = ${transit.toFixed(6)};
  vec3 ray = dockRay();
  vec3 mark = ray*(27.1/ray.z);
  mark.xy += cameraScale*dolly(crossing);
  mark.y -= .525;
  return mark-tugTravel(crossing);
}

void main() {
  float t = time;
  position = tugOrigin() + tugTravel(t);
  float drive = length(first)*(1.-smoothstep(cut,stopBurn,t)) + length(second)*smoothstep(restart,full,t);
  power = sqrt(drive/length(second));
  float slew = smoothstep(stopBurn,restart,t);
  vec3 forward = normalize(mix(normalize(first),normalize(second),slew));
  float pullUp = smoothstep(away-.35,flatOut,t);
  forward = normalize(mix(forward,normalize(third),pullUp));
  power += .35*pullUp;
  float roll = -.27+.53*slew;
  if (gl_InstanceID>0) {
    // Survey marks at mid-shot, with depth and relative orbital velocity.
    const vec4 lanes[7] = vec4[7](
      vec4(388.,289.,99.,2.6),vec4(346.,471.,117.,-2.1),
      vec4(708.,492.,153.,2.1),vec4(978.,504.,134.,-1.4),
      vec4(1345.,458.,111.,2.8),vec4(1515.,302.,102.,-3.1),
      vec4(1527.,451.,159.,2.4));
    vec4 lane = lanes[gl_InstanceID-1];
    float i = float(gl_InstanceID);
    vec3 velocity = vec3(lane.w,.27*cos(i*3.),.53+.49*sin(i*1.76));
    position = vec3((lane.xy-center)*vec2(1.,-1.)*(lane.z/focal),lane.z)+velocity*(time-4.8);
    forward = normalize(velocity);
    roll = .22*cos(.17*t+i);
    power = .77+.21*sin(i+.46*t);
  }
  position -= dockEye(time)*cameraScale;
  float scale = focal/position.z;
  vec3 side = normalize(cross(forward,vec3(0,1,0)));
  vec3 top = cross(side,forward);
  vec3 up = top*cos(roll) + side*sin(roll);
  basis = mat3(forward,up,cross(forward,up));

  vec2 corners[6] = vec2[6](vec2(-1),vec2(1,-1),vec2(1),vec2(-1),vec2(1),vec2(-1,1));
  pixel = project(position) + scale*vec2(5.32,2.58)*corners[gl_VertexID];
  float w = position.z*28./focal;
  gl_Position = shiftLens(vec4((pixel-center)/vec2(center.x,-center.y)*w,w-1550.*surveyScale/focal,w));
}`;

const fragment = `#version 300 es
precision highp float;
flat in vec3 position;
flat in mat3 basis;
flat in float power;
in vec2 pixel;
uniform sampler2D alloy;
uniform sampler2D frame;
uniform sampler2D plating;
uniform float time;
uniform vec2 resolution;
out vec4 color;
${camera}
const vec3 ice = vec3(.12,.64,1.);
const vec3 sun = vec3(1.,.54,.19);

float hash(vec2 p) {
  vec3 q = fract(p.xyx * vec3(.1031,.1030,.0973));
  q += dot(q,q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f*f*(3. - 2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}

float glow(vec2 p, vec2 radii) {
  p /= radii;
  return exp2(-dot(p,p));
}

float box(vec3 p, vec3 extent, float bevel) {
  vec3 d = abs(p) - extent + bevel;
  return min(0.,max(d.x,max(d.y,d.z))) + length(max(d,0.)) - bevel;
}

vec2 closer(vec2 part, float distance, float material) {
  return distance < part.x ? vec2(distance,material) : part;
}

// Local +X is the bow. Reflecting Z builds matching port and starboard hardware.
vec2 tug(vec3 p) {
  p.z = abs(p.z);
  float body = box(p-vec3(.12,0.,0.),vec3(1.04,.31,.43),.072);
  body = max(body,dot(p.xz,vec2(.61,.79))-.905);
  body = max(body,dot(p.xy,vec2(.67,-.74))-.828);
  vec2 part = vec2(body,1.);
  float cabin = box(p-vec3(.572,.301,0.),vec3(.56,.225,.393),.06);
  cabin = max(cabin,dot(p.xy,vec2(.654,.756))-.866);
  cabin = max(cabin,dot(p.xz,vec2(.61,.79))-.886);
  part = closer(part,cabin,2.);
  part = closer(part,box(p-vec3(-.48,.26,0.),vec3(.418,.166,.348),.04),3.);
  // Armored thruster housings, recessed bells and stabilizer fins.
  vec3 q = p-vec3(-.435,-.089,.54);
  float pod = box(q,vec3(.69,.207,.229),.086);
  pod = max(pod,dot(q.xy,vec2(.64,.768))-.433);
  part = closer(part,pod,4.);
  part = closer(part,max(abs(q.x+.79)-.118,length(q.yz)-.177),5.);
  float fin = box(p-vec3(-.85,.198,.57),vec3(.215,.24,.054),.027);
  part = closer(part,max(fin,dot(p.xy,vec2(.79,.61))+.404),6.);
  part = closer(part,box(p-vec3(.045,-.329,.298),vec3(.775,.054,.077),.026),7.);
  // Ribbed nozzle collars, externally routed coolant pipes, skids and a
  // glazed observation blister break up the silhouette from every angle.
  vec3 neck = q+vec3(.784,0,0);
  float barrel = abs(neck.x-.042);
  part = closer(part,max(barrel-.019,length(neck.yz)-.196),8.);
  vec3 coil = p-vec3(-.536,.139,.621);
  part = closer(part,max(abs(coil.x)-.392,length(coil.yz)-.056),9.);
  vec3 vent = p-vec3(-.579,.293,.383);
  float finPitch = fract((vent.x+.392)*10.)-.5;
  part = closer(part, max(box(vent,vec3(.351,.137,.056),.013),abs(finPitch)*.1-.024),10.);
  part = closer(part,box(p-vec3(.236,.544,.192),vec3(.172,.032,.133),.016),7.);
  part = closer(part,box(p-vec3(.234,.579,.126),vec3(.061,.021,.046),.012),9.);
  part = closer(part,box(p-vec3(.27,-.391,.245),vec3(.313,.042,.136),.019),3.);
  part = closer(part,max(abs(q.z-.234)-.031,length(q.xy-vec2(-.163,0.))-.107),11.);
  return part;
}

vec3 normalAt(vec3 p) {
  vec2 k = vec2(.004,-.004);
  return normalize(k.xyy*tug(p+k.xyy).x + k.yyx*tug(p+k.yyx).x
                 + k.yxy*tug(p+k.yxy).x + k.xxx*tug(p+k.xxx).x);
}

float seam(float x, float width) {
  return 1. - smoothstep(width, width+.019, abs(x));
}

vec3 surroundings(vec3 ray) {
  float earth = pow(max(0.,dot(ray,normalize(vec3(.48,.41,1.)))),24.);
  vec3 light = mix(vec3(.24,.113,.048),vec3(.047,.095,.161),smoothstep(-.42,.23,ray.y));
  return light+vec3(.34,.61,.91)*earth+sun*pow(max(0.,dot(ray,dockRay())),15.);
}

vec3 paint(vec3 p, vec3 n, vec3 eye, mat3 basis, float id, float thrust) {
  vec3 key = transpose(basis)*dockRay();
  vec3 ceramic = vec3(.54,.567,.6);
  vec3 steel = vec3(.18,.204,.227);
  vec3 orange = vec3(.86,.39,.084);
  vec3 surface = ceramic;
  vec3 emission = vec3(0);
  float polish = .38;
  float z = abs(p.z);
  // Project brushed plates, inset seams and fasteners onto each face of the hull.
  vec2 skin = abs(n.x) > .72 ? p.zy : abs(n.y) > .72 ? p.xz : p.xy;
  float lod = clamp(log2(1240./(resolution.x*.031)),1.5,5.6);
  vec3 ceramicMap = textureLod(plating,skin*.41+.35,lod).rgb;
  vec3 plumbing = textureLod(frame,skin*.29+.22,lod).rgb;
  vec2 brush = skin*vec2(.51,.91)+.41;
  float grain = textureLod(alloy,brush,lod).r;
  vec2 panel = skin*vec2(3.15,5.5) + .34;
  panel.x += .17 * floor(panel.y);
  vec2 tile = abs(fract(panel)-.5);
  float groove = max(tile.x,tile.y);
  float weather = .84 + .22*hash(floor(panel)) + .11*(noise(skin*25.)-.5);
  weather *= 1. - .44*smoothstep(.406,.498,groove);
  weather += .15*seam(groove-.402,.033);
  weather -= .22*smoothstep(.37,.45,min(tile.x,tile.y));
  if (id == 1.) {
    surface = p.y < -.162 ? steel : ceramic;
    if (p.x > .91 && p.x < 1.055) surface = orange;
    if (p.y < -.06 && p.y > -.134) surface *= .22;
    if (p.x > .81) emission = vec3(1.,.84,.58) * seam(p.y+.095,.012);
    if (p.x < -.11 && z > .381) surface *= .38;
    float sockets = seam(p.y-.125,.06)*smoothstep(.06,.09,p.x)*(1.-smoothstep(.92,.96,p.x));
    surface = mix(surface, steel*.28, sockets);
    float panes = 1. - smoothstep(.17,.39,abs(fract(p.x*8.)-.5));
    emission += vec3(1.42,.8,.21)*sockets*panes*seam(p.y-.126,.008);
    emission += sun*.28*sockets;
  } else if (id == 2.) {
    // Raked glass, a center mullion and two narrow side posts.
    float height = p.y + .052*p.x;
    float glass = smoothstep(.33,.35,height) * (1. - smoothstep(.49,.515,height));
    glass *= smoothstep(.162,.195,p.x) * smoothstep(.014,.038,z);
    glass *= 1. - seam(p.x-.535+.23*p.y,.021) - seam(p.x-.92+.21*p.y,.023);
    vec3 reflectedSky = basis * reflect(-eye,n);
    vec3 cabin = surroundings(reflectedSky);
    vec3 reflection = vec3(.013,.048,.093) + .33*cabin + ice*.21*smoothstep(.34,.51,height);
    surface = mix(surface,reflection,glass);
    emission += glass * (vec3(.015,.076,.11) + sun*.73*seam(height-.361,.007));
    polish += glass * .51;
    weather = mix(weather,1.,glass);
  } else if (id == 3.) {
    surface = p.x < -.81 ? steel : orange*.7;
    surface *= 1. - .55 * seam(abs(p.x+.45)-.244,.033);
    if (p.y > .408) surface *= .38 + .45 * smoothstep(.18,.37,fract(p.x*13.));
  } else if (id == 4.) {
    surface = p.x < -.85 ? steel : ceramic;
    if (p.x < -.857 || (p.y > -.189 && p.y < -.011 && p.x < -.28)) {
      surface *= .42 + .4 * smoothstep(.24,.47,fract(p.x*15.));
    }
    if (p.x > -.216) surface = orange;
    if (p.x > -.086) surface = steel;
    surface *= 1. - .6 * seam(p.x+.17,.018);
    if (z > .74 && p.x < -.26 && p.x > -.64) emission = ice * 1.8 * seam(p.y+.1,.014);
  } else if (id == 5.) {
    surface = steel * (1. - .53 * seam(p.x+1.246,.025));
    if (p.x < -1.33) {
      float r = length(vec2(p.y+.089,z-.54));
      float aperture = 1. - smoothstep(.101,.137,r);
      float rim = seam(r-.143,.004);
      emission = thrust * (vec3(.64,1.3,1.9)*aperture + ice*.64*rim);
      surface *= 1.-.87*aperture;
    }
  } else if (id == 6.) {
    surface = p.y > .34 ? orange : ceramic;
    emission = vec3(1.4,.21,.045) * smoothstep(.383,.42,p.y);
  } else if (id == 8.) {
    surface = vec3(.47,.424,.382);
    polish = .81;
  } else if (id == 9.) {
    surface = mix(orange,steel,seam(fract(p.x*10.)-.5,.11));
    if (p.y>.551) emission = ice*.86;
    polish = .69;
  } else if (id == 10.) {
    surface = p.y>.4 ? ceramic : steel;
  } else if (id == 11.) {
    float radius = length(p.xy + vec2(.598,.089));
    surface = mix(steel,ceramic,seam(radius-.077,.009));
    emission = ice*thrust*seam(radius-.051,.006);
  } else surface = steel;
  if (id != 2.) {
    vec3 coating = id == 1. || id == 6. ? ceramicMap : plumbing;
    surface *= .56+coating*.99+grain*.22;
    polish *= .52+.73*coating.r;
    weather *= .89+.16*grain;
  }

  // Warm sunlight above the gantry, cold Earth fill and a low deck bounce.
  float diffuse = max(dot(n,key),0.);
  float visibility = clamp(tug(p+n*.014+key*.26).x * 9.,0.,1.);
  float ambient = clamp(tug(p+n*.105).x * 8.,.18,1.);
  vec3 fill = mix(vec3(.51,.33,.21),vec3(.45,.56,.76),n.y*.5+.5);
  vec3 lit = surface * weather * (fill * (.25 + .75 * ambient) + vec3(1.1,.79,.46) * diffuse * visibility);
  vec3 bounced = basis * reflect(-eye,n);
  vec3 reflection = surroundings(bounced);
  float specular = pow(max(0.,dot(n,normalize(key+eye))),28.);
  float rim = pow(1. - clamp(dot(eye,n),0.,1.),3.);
  vec3 radiance = lit + emission + polish * (vec3(1.,.84,.56)*specular + fill*rim*.69 + reflection*.49*ambient);
  radiance += vec3(1.,.531,.205)*rim*.13 + vec3(.086,.253,.442)*max(0.,n.y)*.22;
  return min(radiance,vec3(.72))+.28*(1.-exp(-3.57*max(vec3(0.),radiance-.72)));
}

// Integrate two diverging vacuum jets in the tug's local space. Stop the
// ray at the first hull surface, so the nearer pod can hide the far jet.
vec3 plume(vec3 origin, vec3 ray, float hit, float power, float port) {
  vec3 a = (vec3(-2.92,-.86,-.86)-origin)/ray;
  vec3 b = (vec3(0.,.86,.86)-origin)/ray;
  vec3 lo = min(a,b), hi = max(a,b);
  float nearEdge = max(0.,max(lo.x,max(lo.y,lo.z)));
  float farEdge = min(hit,min(hi.x,min(hi.y,hi.z)));
  if (nearEdge >= farEdge) return vec3(0.);
  float stepSize = (farEdge-nearEdge)/14.;
  vec3 gas = vec3(0.);
  for (int i = 0; i < 14; ++i) {
    vec3 p = origin + ray * (nearEdge + (float(i)+.5)*stepSize);
    float d = -p.x;
    float radius = .126 + d*.247;
    vec2 q = p.yz/radius;
    float r2 = dot(q,q);
    if (r2 > 2.3) continue;
    float flow = d*7.3-time*15.1+port;
    float strands = sin(11.*q.x+2.*q.y+flow)*cos(9.*q.y-.73*flow);
    float filament = noise(vec2(flow*.37,14.*q.y+q.x))-.5;
    float edge = sqrt(r2)-.77-.031*strands-.093*filament;
    float shell = (.69+.32*filament)*exp2(-46.*edge*edge);
    float core = .84*exp2(-r2*6.5)+.69*exp2(-r2*26.);
    float dilution = .126/radius;
    float fade = 1.-smoothstep(1.36,2.89,d);
    float density = fade*dilution*dilution*(1.+.10*strands);
    gas += density*(vec3(.11,.48,1.)*(shell+.43*exp2(-1.9*r2))
                  + vec3(.75,1.39,1.78)*core);
  }
  return 1.-exp(-gas*stepSize*power*6.6);
}

void main() {
  float scale = focal/position.z;
  vec3 scene = vec3(0.);
  mat3 local = transpose(basis);
  vec3 eye = local * -position;
  vec3 ray = local * normalize(vec3((pixel-center)*vec2(1.,-1.),focal));
  // Clip each ray against the local bounds before evaluating any hull geometry.
  vec3 start = (vec3(-1.35,-.45,-.82) - eye)/ray;
  vec3 end = (vec3(1.17,.62,.82) - eye)/ray;
  vec3 enter = min(start,end), leave = max(start,end);
  float depth = max(enter.x,max(enter.y,enter.z));
  float stop = min(leave.x,min(leave.y,leave.z));
  float noHit = length(position)+8.;
  float hit = noHit;
  if (depth < stop) {
    float epsilon = .27 * 941. / (resolution.y * scale);
    for (int i = 0; i < 30; i++) {
      vec3 point = eye + depth * ray;
      vec2 part = tug(point);
      if (part.x < epsilon) {
        hit = depth;
        vec3 paintwork = paint(point,normalAt(point),-ray,basis,part.y,power);
        scene = paintwork;
        break;
      }
      depth += part.x;
      if (depth > stop) break;
    }
  }

  // A rotating warning beacon marks the port fin. The windows cast a softer
  // glow than the two plasma jets, strongest when the cabin passes broadside.
  vec3 beacon = position + basis*vec3(-.932,.418,-.57);
  if (length(beacon) < hit+.08) {
    float intensity = .2 + .8 * smoothstep(.53,1.,sin(time*4.));
    vec2 q = (pixel - project(beacon))/scale;
    scene += vec3(1.,.37,.05) * intensity * (glow(q,vec2(.088)) + .39 * glow(q,vec2(.41,.023)));
  }
  vec3 windows = position + basis*vec3(.53,.125,-.43);
  if (length(windows) < hit+.28) {
    vec2 q = (pixel - project(windows))/scale;
    scene += sun * .18 * glow(q,vec2(.49,.079));
  }

  if (power > 0.) {
    for (int i = 0; i < 2; i++) {
      vec3 nozzle = vec3(-1.343,-.089,i==0 ? -.54 : .54);
      scene += plume(eye-nozzle,ray,hit,power,float(i));
      vec3 bell = position + basis*nozzle;
      if (length(bell) < hit+.055) {
        vec2 q = (pixel-project(bell))/scale;
        scene += power*(ice*.28*glow(q,vec2(.39)) + vec3(.37,.72,1.)*.39*glow(q,vec2(.72,.022)));
      }
    }
  }
  color = vec4(scene,hit<noHit ? 1. : 0.);
}`;

export function createShuttle(gl, compile) {
  const pass = compile(gl,fragment,vertex);
  if (!pass) throw new Error('Shuttle program unavailable');
  return seconds => {
    gl.useProgram(pass.program);
    const u = pass.uniforms;
    gl.uniform1f(u.time,seconds);
    gl.uniform2f(u.resolution,gl.drawingBufferWidth,gl.drawingBufferHeight);
    // The dock hardware has already bound the surface maps.
    gl.uniform1i(u.alloy,1);
    gl.uniform1i(u.frame,2);
    gl.uniform1i(u.plating,3);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.drawArraysInstanced(gl.TRIANGLES,0,6,8);
    gl.depthMask(true);
    gl.blendFunc(gl.ONE,gl.ZERO);
    gl.disable(gl.BLEND);
  };
}
