import { orbitalSun, earthMotion, orbitExposure, sunlightShader } from './scene-sun.mjs';

// Shared orbit for Earth Control, the title and Wanderer's departure.
// The airglow, two weather shells and ground use separate sphere intersections.
export const earthShader = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D dayMap;
uniform sampler2D nightMap;
uniform sampler2D clouds;
uniform sampler2D nebula;
uniform sampler2D plate;
uniform float time;
uniform float phase;
uniform float count;
uniform vec2 resolution;
${sunlightShader}

${orbitalSun}
${earthMotion}
const float tau = 6.28318530718;
mat2 rotate(float a) { return mat2(cos(a),sin(a),-sin(a),cos(a)); }
float sq(float x) { return x*x; }
float radial(vec2 d, vec2 r) { return exp2(-dot(d/r,d/r)); }
float random(vec2 p) {
  vec3 q = fract(p.xyx * vec3(.1031,.103,.0973));
  q += dot(q,q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

vec3 stars(vec2 p, float cell, float size, float pick) {
  p /= cell;
  vec2 tile = floor(p);
  float brightness = random(tile + 55.);
  vec2 center = .2 + .6 * vec2(random(tile),random(tile+22.));
  vec2 d = (fract(p) - center)*cell;
  float radius = max(.63 * 1672./resolution.x, size * brightness);
  float star = radial(d, vec2(radius)) + .12 * radial(d, vec2(radius*3.8));
  return mix(vec3(.48,.69,1.),vec3(1.,.87,.67),center.y) *
         (star * size/radius * smoothstep(pick,1.,brightness));
}

// Track the plate's upper sky and lunar crescent as a single distant plane.
// Fade into a sparse star field well above any ship geometry.
vec3 sky(vec2 p, float launch) {
  vec2 track = vec2(28.,6.)*sin(time*.088) + launch*vec2(179.+22.*sin(time*.18),-3.);
  vec2 pos = p + track;
  vec2 crop = vec2(36.,8.) + pos*.953;
  vec3 plateSky = texture(plate,vec2(crop.x/1672.,1.-crop.y/941.)).rgb;
  float reach = 177.+69.*(1.-smoothstep(277.,650.,crop.x)) + 51.*smoothstep(1340.,1450.,crop.x);
  float valid = (1.-smoothstep(reach-67.,reach,crop.y)) * (1.-smoothstep(1590.,1672.,crop.x));
  float violet = smoothstep(885.,1550.,pos.x);
  float haze = texture(clouds,pos*vec2(.00047,.00092)+vec2(.18,.41),1.8).r;
  float dust = radial(pos-vec2(1322.,168.),vec2(468.,268.));
  vec3 base = vec3(.006,.028,.059) + vec3(.005,.012,.019)*haze;
  base += mix(vec3(.018,.057,.079),vec3(.045,.053,.099),violet)*dust*(.68+.23*haze);
  vec3 field = stars(pos,21.,.49,.76)*.39 + stars(pos+93.,63.,.84,.71)*.6;
  vec3 sky = mix(base+field,plateSky,valid);
  // The camera follows a different strip of the Milky Way near Earth.
  vec2 skyUV = vec2(pos.x/2130.+.015, (535.-pos.y)/723.);
  vec3 veil = texture(nebula,skyUV).rgb;
  float lane = smoothstep(.3,.78,skyUV.y);
  sky += veil.bgr*vec3(.17,.34,.47)*lane*(1.-.67*valid)*(1.+.92*launch);
  sky += stars(pos+67.,48.,.6,.77)*.34;
  // At twelve light-years the whole aperture falls inside one point.
  // Integrate transmitted flux before lens bloom and sensor saturation.
  // Most of what is seen is spill and diffraction around a small white
  // core, so the star visibly shrinks while its core stays saturated.
  vec2 target = pos - vec2(744.,170.);
  if (launch > .5 && dot(target,target) < 24000.) {
    float aperture = sunlight();
    float focus = 5.*radial(target,vec2(1.7)) + .8*radial(target,vec2(6.5));
    float scatter = .62*radial(target,vec2(15.)) + .24*radial(target,vec2(40.));
    float streaks = .95*radial(target,vec2(64.,.95)) + .5*radial(target,vec2(1.,42.));
    vec3 flux = vec3(.73,.92,1.) * aperture * (focus + scatter + streaks);
    sky += (1.-sky)*(1.-exp(-flux));
  }
  return sky;
}

vec2 globe(vec2 q, float radius, float longitude) {
  vec3 point = vec3(rotate(-.155)*q,sqrt(max(.00001,radius*radius-dot(q,q)))) / radius;
  point.yz = rotate(.528)*point.yz;
  // Widen the field around central Europe with a conformal
  // stereographic zoom. Keep the same projection for ground and both shells.
  const vec3 aim = vec3(0.,.656059,.75471);
  const float scale = 1.85;
  float axial = dot(aim, point);
  float spread = (1.-axial)*scale*scale;
  point = (2.*scale*(point-aim*axial) + aim*(1.+axial-spread)) / (1.+axial+spread);
  return vec2((atan(point.x,point.z)+longitude)/tau,asin(clamp(point.y,-1.,1.))*2./tau)+.5;
}

vec3 earth(vec2 q, float depth, vec2 delta, float launch) {
  // Match the longitude and weather of each reduced-motion frame.
  float elapsed = time - mix(3.4,${orbitExposure},launch);
  float longitude = mix(.2328,.0226,launch) + tau*earthTurns(elapsed);
  vec2 st = globe(q,1.,longitude);
  // Only latitudes 0 to 90 degrees north are resident on the GPU.
  vec2 mapUV = vec2(st.x,2.*st.y-1.);
  vec3 albedo = texture(dayMap,mapUV).rgb;
  vec3 night = texture(nightMap,mapUV).rgb;
  float sea = smoothstep(.007,.052,albedo.b-albedo.r);
  // The orbit plate uses a local tangent frame. The projected sunrise is
  // the horizon tangent, even as the camera slides along the limb.
  vec2 toSun = (orbitSun(time,launch)-orbitCenter(time,launch))*vec2(1.,-1.)/orbitRadius;
  vec2 sunward = normalize(vec2(1.,-toSun.x/toSun.y));
  float terminator = dot(q-toSun,sunward)*.82-.61*sqrt(max(0.,1.-dot(q,q)))+.20;
  float light = smoothstep(-.167,.238,terminator);
  vec3 sun = mix(vec3(1.,.44,.12),vec3(1.,.78,.55),light);
  float fresnel = exp2(-depth*.0082);
  vec3 land = (albedo*vec3(.49,.58,.635)+vec3(.01,.029,.05))*(.26+light*.68);
  vec3 water = vec3(.005,.044,.102)+light*vec3(.012,.158,.229)+sea*vec3(.006,.023,.036);
  vec3 surface = mix(land,water,sea);
  // City clusters give off a softer glow than their illuminated cores.
  float lights = max(0.,night.r-.088);
  float glow = max(0.,textureLod(nightMap,mapUV,2.3).r-.1);
  surface += (vec3(1.,.58,.19)*(1.63*lights+.45*glow)+vec3(.77,.76,.68)*lights*lights)
           * (1.-.67*light);
  float wake = texture(clouds,st*vec2(158.,86.)).r;
  float glitter = exp2(-sq((delta.x+.16*depth)/(19.+.19*depth)))*exp2(-depth*.0054);
  surface += sun*glitter*(.07+1.05*sea)*(.64+1.17*wake);
  // Parallax between lower cloud banks, high cirrus and their shadows on the surface.
  vec2 wind = mix(vec2(.00442,-.001496),vec2(.003315,-.001122),launch)
            + cloudDrift(elapsed)*vec2(6.4,3.2);
  vec2 low = globe(q,1.0017,longitude)*vec2(6.4,3.2)+wind;
  vec2 high = globe(q,1.003,longitude)*vec2(14.,7.)+wind*2.8;
  float shade = texture(clouds,st*vec2(6.4,3.2)+wind+vec2(.003,.001)).r;
  float cloudsLow = texture(clouds,low).r;
  float cirrus = texture(clouds,high).r;
  float alpha = smoothstep(.13,.85,cloudsLow)*.82 + .19*cirrus;
  float rim = max(0.,cloudsLow-texture(clouds,low+vec2(.0014,.001)).r);
  vec3 vapor = mix(vec3(.087,.142,.221),vec3(.742,.815,.872),light)*(.66+.4*cloudsLow);
  vapor += sun*(rim*.55+glitter*.48+smoothstep(.18,.44,light)*fresnel*.26);
  surface = mix(surface*(1.-.42*shade),vapor,min(1.,alpha));
  surface += vec3(.025,.115,.183)*fresnel*(.42+light);
  float amber = radial(delta,vec2(312.,262.));
  surface *= mix(vec3(1.),vec3(1.63,1.06,.67),amber);
  return surface;
}

// The passage forms at the end of the navigation shot and stays open
// until the pilot takes Wanderer through.
vec3 aperture(vec3 scene, vec2 delta, float time) {
  float open = smoothstep(2.38,5.91,time);
  if (open > .001) {
    vec2 d = rotate(.23)*delta/vec2(139.,175.)/open;
    float r = length(d);
    float angle = atan(d.y,d.x);
    float curl = angle - 1.63*log(r+.1)+time*.54;
    vec2 spiral = vec2(cos(curl),sin(curl));
    float field = texture(clouds,spiral*.55*r+.18*r+time*.039).r;
    float silk = texture(clouds,spiral*1.89*r-.09*time).r;
    float ring = abs(r - .963 -.074*field - .016*silk);
    scene *= 1.-open*(1.-smoothstep(.68,1.11,r))*.9;
    vec3 tint = mix(vec3(.018,.25,.89),vec3(.57,.19,1.),.47+.44*spiral.y);
    scene += open*tint*((.4+field)*exp2(-2.*ring) + (silk*2.+field*1.5)*exp2(-ring*7.));
    scene += open*vec3(.74,1.,1.2)*exp2(-ring*84.)*(1.4+silk);
    // Keep the lens streak local to the aperture as it opens.
    scene += open*vec3(.044,.14,.44)*radial(delta,vec2(228.*open,4.6));
  }
  return scene;
}

void main() {
  vec2 p = vec2(uv.x,1.-uv.y)*vec2(1672.,941.);
  float launch = phase < 0. ? 1. : 0.;
  vec2 center = orbitCenter(time,launch);
  float radius = orbitRadius;
  vec2 q = (p-center)*vec2(1.,-1.)/radius;
  float depth = (1.-length(q))*radius;
  vec2 delta = p-orbitSun(time,launch);
  // The air column grows optically thick toward the limb, concealing
  // foreshortened terrain before the first dark pixels of open space.
  float pixel = 1672. / resolution.x;
  float width = 2.6 + pixel;
  float ground = smoothstep(-width,width,depth);
  float day = smoothstep(-1460.,-350.,delta.x);
  float edge = max(0.,depth);
  float sunlight = radial(delta,vec2(252.,83.));
  vec3 air = mix(vec3(.008,.055,.1),vec3(.23,.69,.96), day);
  air = mix(air,vec3(1.,.597,.228),sunlight);
  vec3 scene;
  if (depth > 0.) {
    scene = earth(q,depth,delta,launch);
    scene = mix(air,scene,smoothstep(0.,32.,edge));
  } else {
    scene = sky(p,launch);
    scene = mix(scene,air,exp2(depth*.086));
  }
  // Molecular scatter just above the ground, with a broader and softer
  // blue veil away from the grazing sun. Both tails meet at the same color.
  float a = abs(depth);
  vec3 limb = vec3(.014,.082,.181) * exp2(-a*.024)
            + vec3(.125,.184,.188) * exp2(-a*.24);
  scene += limb * (.04 + .96*day) * (1.-sunlight);
  // Light scattered along the atmospheric tangent. The lens resolves
  // diffraction across both the horizon and the foreground hull later.
  float skyLight = 1.-.66*ground;
  vec3 scatter = vec3(1.,.316,.065)*(radial(delta,vec2(264.,148.))*.39 +
    radial(delta,vec2(122.,85.))*.81*skyLight);
  scatter += vec3(1.,.58,.199)*radial(delta,vec2(72.,42.))*1.13;
  float direct = launch > .5 ? 1. : mix(.68,1.,dawn(time));
  scene = 1.-(1.-min(scene,vec3(1.)))*exp2(-scatter*1.12*direct);
  scene += vec3(.324,.366,.388)*radial(delta,vec2(24.,17.))*direct;
  scene += vec3(.69,.74,.78)*(1.-smoothstep(9.-pixel,9.+pixel,length(delta))) * (1.-ground);
  float edgeShade = .66+.34*smoothstep(25.,520.,p.x);
  scene *= mix(vec3(.55,.69,.77),vec3(1.),edgeShade * (.78+.22*smoothstep(0.,290.,p.x)));
  scene += (random(gl_FragCoord.xy)-.5)*.006;
  // The drive starts building the field before the pilot takes us through.
  if (phase == 1. && time > 4.18) {
    vec2 gate = p-vec2(1500.-12.*(time-4.18),205.);
    scene = aperture(scene,gate*.90, min(6.,time-1.80));
  }
  color = vec4(scene,1.);
}
`;
