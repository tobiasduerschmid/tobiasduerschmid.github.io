import { orbitalSun, earthMotion, orbitExposure, sunlightShader } from './scene-sun.mjs';
import { skyMotion } from './discovery.mjs';
import { earthGlobe } from './earth-globe.mjs';
import { layerLookups } from './earth-layers.mjs';

// Shared orbit for Earth Control, the title and Wanderer's departure.
// The airglow, two weather shells and ground use separate sphere intersections.
export const earthShader = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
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
${earthGlobe}
${layerLookups}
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

${skyMotion}
// Track the plate's upper sky and lunar crescent as a single distant plane.
// Fade into a sparse star field well above any ship geometry.
vec3 sky(vec2 p, float launch) {
  vec2 pos = p + skyTrack(launch) + vec2(0.,takeoff.sky);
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

// What a spot of the ground gets of the dawn.
struct Dawn { float height; float exposure; vec3 skylight; vec3 sun; };
Dawn dawnAt(vec3 ground, vec3 sunRay) {
  float height = sunHeight(ground,sunRay);
  // The camera opens while the dawn grows. Skylight comes first, then the low Sun.
  float exposure = mix(earthExposure.x,earthExposure.y,dawn(time));
  return Dawn(height,exposure,mix(vec3(.17,.22,.30),vec3(.46,.60,.80),twilight(height))*exposure,
              mix(vec3(1.,.42,.13),vec3(1.,.80,.58),smoothstep(-1.,9.,height)));
}

// How far the Sun stands to the east and to the north of this spot.
vec2 sunOnMap(vec3 ground, vec3 sunRay) {
  vec3 axis = vec3(earthRotation[0].y,earthRotation[1].y,earthRotation[2].y);
  vec3 east = normalize(cross(axis,ground));
  return vec2(dot(sunRay,east),dot(sunRay,cross(ground,east)));
}

vec3 land(vec3 ground, vec2 slope, vec2 toSun, Dawn dawn) {
  // Slopes that face the Sun catch more of it, and it reaches high snow first.
  float facing = max(0.,1.+dot(slope,toSun));
  return pow(ground,vec3(.9))*(dawn.skylight+1.35*dawn.sun*daylight(dawn.height,ground)*facing)+vec3(.004,.012,.024);
}

vec3 water(vec3 ground, float bank, Dawn dawn) {
  float light = daylight(dawn.height,vec3(0.));
  vec3 deep = vec3(.010,.057,.122)+vec3(.004,.04,.075)*twilight(dawn.height)+light*vec3(.012,.158,.229);
  return mix(deep,mix(turquoise,1.3*ground,.35)*(dawn.skylight*1.15+.9*dawn.sun*light+.03),.85*bank);
}

// City clusters give off a softer glow than their illuminated cores.
vec3 cities(float lamps, float glow, Dawn dawn) {
  return (vec3(1.,.58,.19)*(1.63*lamps+.45*glow)+vec3(.77,.76,.68)*lamps*lamps)
    * (1.-smoothstep(.05,.5,daylight(dawn.height,vec3(0.))))*mix(1.,.55,twilight(dawn.height))*cityStrength;
}

// Path of the Sun on the water, and on anything else that shines a little.
float glitter(vec2 delta, float depth) {
  return exp2(-sq((delta.x+.16*depth)/(19.+.19*depth)))*exp2(-depth*.0145)*takeoff.sunrise;
}

// Light and cover of the clouds over a spot. The veil drifts above the low
// banks. Each of them is seen past the ground from the ship.
vec4 weather(vec2 q, vec2 turned, vec2 drift, vec3 sunRay, float glint, float air, Dawn dawn) {
  vec3 low = globePoint(q,1.0017);
  float bank = texture(weatherLayer,restingSpot(low,turned+drift)).r;
  float veil = texture(weatherLayer,restingSpot(globePoint(q,1.003),turned+1.28*drift)).g;
  float thin = 1.-cloudCover;
  float cover = (smoothstep(.13+.42*thin,.85+.1*thin,bank)*.82+.19*veil)*(1.-.65*thin);
  // The side towards the Sun is brighter where the bank falls off.
  float rim = max(0.,bank-texture(weatherLayer,restingSpot(normalize(low+.0015*sunRay),turned+drift)).r);
  float light = daylight(dawn.height,vec3(0.));
  vec3 vapor = (mix(vec3(.07,.11,.17),vec3(.20,.29,.42),twilight(dawn.height))*dawn.exposure+vec3(.83,.71,.60)*dawn.sun*light)*(.66+.4*bank);
  return vec4(vapor+dawn.sun*(rim*.55+glint*.48+smoothstep(.18,.44,light)*air*.26),min(1.,cover));
}

vec3 earth(vec2 q, float depth, vec2 delta, float launch) {
  // The moments at which the map lies exactly where earth-views.mjs puts it.
  // Earth turns by less than a pixel around them.
  float elapsed = time - mix(3.4,${orbitExposure},launch);
  // The ground passes below her along the limb. The light stays.
  float radius = orbitRadius(launch);
  mat2 slide = rotate(takeoff.ground/radius);
  vec2 surfaceQ = slide*q;
  vec2 turned = vec2(earthTurns(elapsed),0.);
  vec2 drift = cloudDrift(elapsed);
  vec3 spot = globePoint(surfaceQ,1.);
  vec2 st = restingSpot(spot,turned);
  // The Sun is so far away that every spot sees it in the same direction.
  vec2 toSun = (orbitSun(time,launch)-orbitCenter(time,launch))*vec2(1.,-1.)/radius;
  Dawn dawn = dawnAt(globePoint(q,1.),sunOver(toSun));
  vec3 sunRay = sunOver(slide*toSun);

  vec4 ground = texture(groundLayer,st);
  vec4 detail = texture(detailLayer,st);
  vec3 surface = mix(land(ground.rgb,2.*detail.ba-1.,sunOnMap(spot,sunRay),dawn),
                     water(ground.rgb,smoothstep(.02,.45,detail.g),dawn),ground.a);
  // A glow nine plate pixels wide lies around the lamps.
  float glow = spread(detailLayer,st,9.*float(textureSize(detailLayer,0).y)*(1.-sheetDepth.w)/((1.-sheetDepth.y)*radius)).r;
  surface += cities(detail.r,glow,dawn);
  float glint = glitter(delta,depth);
  float waves = texture(clouds,geography(spot,turned.x)*vec2(158.,86.)).r;
  surface += dawn.sun*glint*(.07+1.05*ground.a)*(.64+1.17*waves);

  // Clouds lie over their own shadow, which falls away from the Sun.
  float air = exp2(-depth*.0082);
  float shade = texture(weatherLayer,restingSpot(normalize(spot+.003*sunRay),turned+drift)).r;
  vec4 sky = weather(surfaceQ,turned,drift,sunRay,glint,air,dawn);
  surface = mix(surface*(1.-.42*shade),sky.rgb,sky.a);

  // Blue air thickens towards the horizon. Around the Sun it is warm.
  surface += vec3(.025,.115,.183)*air*(.42+daylight(dawn.height,vec3(0.)));
  float amber = radial(delta,vec2(312.,262.))*takeoff.sunrise;
  return surface*mix(vec3(1.),vec3(1.63,1.06,.67),amber);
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
  float radius = orbitRadius(launch);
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
  float sunlight = radial(delta,vec2(252.,83.))*takeoff.sunrise;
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
  float direct = (launch > .5 ? 1. : mix(.68,1.,dawn(time)))*takeoff.sunrise;
  scene = 1.-(1.-min(scene,vec3(1.)))*exp2(-scatter*1.12*direct);
  scene += vec3(.324,.366,.388)*radial(delta,vec2(24.,17.))*direct;
  scene += vec3(.69,.74,.78)*(1.-smoothstep(9.-pixel,9.+pixel,length(delta))) * (1.-ground)*takeoff.sunrise;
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
