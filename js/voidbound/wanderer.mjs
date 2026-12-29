import { yardSpace } from './yard-space.mjs';
import { hullFrame, instrumentDrive } from './wanderer-frame.mjs';
import { energyLight } from './energy-lines.mjs';
import { engineLight } from './exhaust.mjs';
import { environmentLight, launchReflections, solarShadow } from './ship-light.mjs';
import { jumpTravel } from './flight-time.mjs';
import { hullStrike } from './hull-strike.mjs';
import { archShape } from './jump-arches.mjs';
import { driveClock } from './jump-drive.mjs';
import { driveLight } from './drive-light.mjs';
import { passageCourse } from './passage.mjs';
import { riftSource } from './scene-sun.mjs';
import { deckLights } from './wanderer-fit.mjs';
import { hullSurface } from './wanderer-surface.mjs';
import { hullInputs, hullCoating } from './wanderer-coating.mjs';
import { uniformLocation } from './shader-program.mjs';
import { liftNozzles } from './lift-off.mjs';

// Docking coordinates use the station marks on the 1672 × 941 yard drawing.
// Lift each section into camera space along the foreshortened keel. Positive
// transverse distance is starboard, toward the camera and to screen right.
const vertex = `#version 300 es
precision highp float;
invariant gl_Position;
layout(location=0) in vec3 place;
layout(location=1) in float kind;
layout(location=2) in vec2 detail;
${hullInputs}
out vec3 eye;
out vec3 world;
out vec2 local;
out vec3 paintUV;
flat out float material;
flat out float shade;
${hullFrame}
${yardSpace}
${instrumentDrive}
uniform bool depthOnly;
flat out vec3 lightRay;
out vec3 shadowPosition;
uniform float time;
void main() {
  // The dock keeps the shadows of its first picture, so they must not depend on its time.
  vec3 station = followSky(place,floor(kind/instrumentStep),depthOnly ? 0. : takeoff.clock,-1.);
  float finish = mod(kind,instrumentStep);
  world = dockSpace(station);
  paintUV = vec3(.5*(world.xy*dockFocal/dockCenter+world.z),world.z);
  eye = dockView(world,time);
  gl_Position = trimLens(dockClip(eye));
  if (finish >= 10. && finish < 14.) gl_Position.xy += detail * eye.z / dockCenter;
  lightRay = dockRay();
  vec3 berth = world*vec3(1.,-1.,-1.)*surveyScale+vec3(0.,0.,dockFocal);
  shadowPosition = lightSpace(berth);
  if (depthOnly) gl_Position = vec4(shadowPosition,1.);
  local = detail;
  material = floor(finish);
  shade = fract(finish);
  readFinish();
}`;

const fragment = `#version 300 es
precision highp float;
in vec3 eye;
in vec3 world;
in vec2 local;
in vec3 paintUV;
flat in float material;
flat in float shade;
out vec4 color;
uniform sampler2D plate;
uniform sampler2D alloy;
uniform sampler2D frame;
uniform sampler2D plating;
uniform highp sampler2DShadow shadowMap;
flat in vec3 lightRay;
in vec3 shadowPosition;
${riftSource}
${jumpTravel}
${hullStrike}
${passageCourse}
${environmentLight}
${hullFrame}
${driveClock}
${archShape}
${driveLight}
const vec3 fixtures[] = vec3[](${deckLights.map(p => 'vec3('+p.join(',')+')').join(',')});
${liftNozzles}
uniform float time;
// Fixed for each program, see surfaceOf.
uniform bool halos;
uniform float amount;
uniform float phase;
// On her first orbit: the share of the star's light, and see powerBack.
uniform float starlight;
uniform float waking;
uniform vec4 welders[3];
const vec3 blue = vec3(.085,.51,1.);
const vec3 amber = vec3(1.,.47,.093);

float halo(float x) { return 1. / (1. + x*x); }

// Integrated coverage of the repeated opening from .18 to .72 of each
// window bay. A distant row resolves to its lit fraction as it recedes.
float glassArea(float x) {
  return .54*floor(x)+clamp(fract(x)-.18,0.,.54);
}

// How far a point lies inside the edges of its plate, in hull units.
float plateMargin(vec2 slope, float unit) {
  vec2 margin = min(local,1.-local)/max(slope,vec2(.00001));
  return min(margin.x,margin.y)*unit;
}

// Share of a pixel of the given size that a joint covers. Joints repeat along x.
float joint(float x, float spacing, float unit) {
  float away = abs(fract(x/spacing)-.5)*spacing, size = max(.55,unit);
  return clamp(1.-(.5*spacing-away)/size,0.,1.)*.55/size;
}

// Share of a pixel that one half of a repeating pair of stripes covers.
float stripes(float x) {
  float width = max(.02,fwidth(x));
  float inside = clamp(.5+(.25-abs(fract(x)-.5))/width,0.,1.);
  return mix(inside,.5,smoothstep(.35,1.,width));
}

// One soft light every three and a half seconds, never a flash.
float strobeLight(float t) {
  float swing = (fract(t/3.5)-.5)*7.;
  return .06+exp2(-swing*swing);
}

// The bright sky around the low sun, as satin metal mirrors it. AWAY is one less the
// cosine of the angle to the sun. The colour of the sun comes on top, see main.
vec3 skyAroundSun(float away) {
  return vec3(1.,1.34,1.70)*5.*exp2(-away/.020)
    + vec3(1.,1.03,.70)*2.6*exp2(-away/.062) + vec3(1.,.77,.41)*.28*exp2(-away/.16);
}

${engineLight}
${energyLight}
${hullSurface}
${hullCoating}
${launchReflections}
void main() {
  if (halos) {
    vec2 edge = local.x<0. && material!=13. ? vec2(283.,63.) : vec2(103.,63.);
    vec2 falloff = 1.-smoothstep(edge*vec2(.64,.58),edge,abs(local));
    color = vec4(bloom()*falloff.x*falloff.y, 0.);
    return;
  }
  vec2 uv = paintUV.xy/paintUV.z;
  vec2 p = vec2(uv.x,1.-uv.y)*vec2(1672.,941.);
  // Rotate the eye vector into the same space as the surface relief and
  // solar shadows. Both tangent frames follow the current camera, including
  // the bank into the rift and the reverse view from the landing deck.
  vec3 dx = dFdx(world), dy = dFdy(world);
  vec3 wn = normalize(cross(dx,dy));
  vec3 n = normalize(cross(dFdx(eye),dFdy(eye)));
  vec3 right = normalize(dx), cameraRight = normalize(dFdx(eye));
  mat3 toHull = mat3(right,cross(wn,right),wn)*transpose(mat3(cameraRight,cross(n,cameraRight),n));
  vec3 view = toHull*normalize(-eye);
  if (dot(wn,view)<0.) wn = -wn;
  // Model-space coordinates keep the texture scale consistent around the
  // hull, including surfaces that face away from the original dock camera.
  vec3 sun = toHull*lightRay;
  vec3 axis = normalize(vec3(1.,.06,1.));
  vec3 beam = normalize(vec3(1.,0.,-1.));
  float station = dot(world,axis);
  float side = dot(world,beam);
  vec2 along = vec2(station,abs(wn.y) > .65 ? -side : world.y);
  if (abs(dot(wn,axis))>.72) along = vec2(side,world.y);
  vec2 armorUV = along/vec2(287.,242.);
  vec2 serviceUV = along/vec2(171.,148.);
  vec3 ceramics = texture(plating,armorUV).rgb;
  vec3 workings = texture(frame,serviceUV).rgb;
  vec3 detail = ceramics - textureLod(plating,armorUV,3.4).rgb;
  vec3 pipes = workings - textureLod(frame,serviceUV,3.).rgb;
  // A broad tint ties the panel groups to the painted livery.
  // Resolve fine seams and fasteners with the tileable material maps.
  vec3 art = texture(plate,uv).rgb;
  art += clamp(art - textureLod(plate,uv,1.25).rgb,-.18,.18)*.58;
  vec3 surface = vec3(.32,.345,.395);
  vec3 emission = vec3(0.);
  float artWeight = .035, polish = .57;
  // How much of the busy surface maps a finish shows.
  float relief = 1.;
  vec2 steel = along/191.;
  // The alloy map is brushed in one direction, which looks like wood on a
  // plate. Its coarse levels keep the blotches of wear and lose the lines.
  float grain = .15*(texture(alloy,steel).r - textureLod(alloy,steel,3.).r);
  float inspection = halo((p.x - 397. - 92.*time)/45.);
  float pulse = .5 + .5*cos(p.x*.047 - time*3.6);
  float windows = smoothstep(.19,.63,art.r-art.b);
  float wear = textureLod(alloy,armorUV*.44,4.).r;
  float age = .62+.32*wear+.051*sin(station*.164);
  vec3 porcelain = ceramics*age;
  vec3 gunmetal = workings*vec3(.65,.74,.88);
  float metal = 0.;
  // Field coils and trim lights charge up with the engines, across the cut.
  float charged = amount < .5 || phase == 0. ? takeoff.engines : 1.;
  float footprint = max(.11,fwidth(local.x));
#ifdef SCULPTED_HULL
  if (material >= panels) {
    artWeight = 0.;
    relief = 0.;
    grain = 0.;
  } else
#endif
  if (material == 0.) {
    // The docking crew's torches reflect on the lower hull only in port.
    float torch = length(p-vec2(604.,435.));
    torch = min(torch,min(length(p-vec2(980.,422.)),length(p-vec2(1161.,412.))));
    art = mix(art,vec3(.086,.093,.112)+grain,1.-smoothstep(9.,28.,torch));
    art *= 1.-amount*(1.-smoothstep(7.,21.,length(p-vec2(873.,423.))));
    // Keep the dock plate's illuminated windows off the engine jackets.
    // The recessed galleries carry their own individual light sources.
    float ceramic = smoothstep(.155,.49,art.r-.45*windows);
    surface = mix(gunmetal,porcelain,ceramic);
    artWeight = mix(.27,.14,amount)*(1.-windows);
    emission += vec3(1.,.57,.18)*windows*inspection*.21*(1.-amount);
    polish = .35;
    metal = 1.-ceramic;
  } else if (material == 1.) {
    surface = gunmetal*.72;
    metal = 1.;
    polish = .33;
  } else if (material == 2.) {
    surface = mix(porcelain,gunmetal,.36);
    artWeight = .105;
    metal = .62;
  } else if (material == 3.) {
    surface = vec3(.79,.412,.17)*(.55+.8*wear+grain);
    artWeight = .08;
    polish = .8;
  } else if (material == 4.) {
    float r = length(local);
    float vanes = .5 + .5*cos(32.*atan(local.y,local.x + .0001) + time*3.3);
    float coil = halo((r-.82)*24.) + .6*halo((r-.58)*36.);
    float power = spool(p.x < 461. ? 2. : p.x > 489. ? 1. : 0.);
    float glow = exp2(-7.*r*r);
    emission = power*(exhaustTint()*(.29+coil*.61+.34*vanes*r) + vec3(1.25,1.96,2.19)*glow);
    emission *= 1.-.49*smoothstep(.47,.53,r)*(1.-smoothstep(.55,.59,r));
    surface *= .22;
    artWeight = .06;
  } else if (material == 5.) {
    float pane = (glassArea(local.x+.5*footprint)-glassArea(local.x-.5*footprint))/footprint;
    float dim = .72 + .32*cos(floor(local.x)*4.4);
    dim *= .62+.38*smoothstep(-.73,-.29,sin(floor(.28*local.x)*12.64));
    float tint = .5+.5*sin(floor(.59*local.x)*8.7+floor(p.x*.021));
    vec3 lamp = mix(vec3(1.66,.68,.19),vec3(1.56,.99,.52),tint);
    emission = lamp*(pane+.11)*dim*(1.07 + .18*pulse + .47*inspection*(1.-amount));
    surface = vec3(.03,.052,.08);
    polish = .12;
  } else if (material == 6.) {
    emission = vec3(1.62,.80,.26)*(.86+.2*pulse);
  } else if (material == 7.) {
    emission = blue * (1.1 + .63*sin(time*2.1));
  } else if (material == 8.) {
    float track = local.x*29. - time*.19;
    float gap = abs(fract(track)-.5);
    surface = mix(vec3(.82,.41,.096),vec3(.21,.096,.039),smoothstep(.405,.5,gap));
    float running = abs(fract(track/11. - time*.15)-.5);
    emission = amber * halo(running*22.) * 1.31;
    polish = .86;
  } else if (material == 9.) {
    surface = vec3(.75,.381,.072);
    float seam = abs(fract(local.x*48.)-.5);
    surface *= 1. - .6*smoothstep(.43,.5,seam);
    surface *= .51+.91*wear+.71*detail.r;
    artWeight = .11;
    polish = .81;
    float glint = halo((local.x-.098-.019*sin(time*.27))*102.);
    surface += vec3(.41,.29,.14)*glint*amount;
  } else if (material == 14. || material == 18.) {
    float boundary = min(min(local.x,local.y),min(1.-local.x,1.-local.y));
    float edgeWear = .8+.2*smoothstep(0.,.13,boundary);
    surface = porcelain * (material == 14. ? .87 : .67)*edgeWear;
    artWeight = .13;
    polish = .44;
  } else if (material == 15.) {
    surface = gunmetal*.57;
    polish = .18;
    metal = 1.;
  } else if (material == 16.) {
    surface = vec3(.5,.52,.54)*(.29+wear+grain);
    polish = .81;
    metal = .78;
  } else if (material == 17.) {
    surface = gunmetal*.49;
    emission = blue*mix(.038,.21,charged)*(.79+wear);
    metal = 1.;
  } else if (material == 19.) {
    float occupancy = .77+.25*sin(floor(station*.124)*7.31);
    emission = vec3(1.9,1.06,.38)*occupancy*(.95+.08*pulse);
  } else if (material == 20.) {
    emission = vec3(.16,.71,1.03)*(.8+.2*pulse)*mix(.22,1.,charged);
  } else if (material == 21.) {
    // Recessed field windings pick up charge as the ship enters the rift.
    float current = .5+.5*cos(.035*station+.041*world.y-time*2.3);
    float charge = phase==2. ? .36*smoothstep(.5,5.9,time) : 0.;
    surface = vec3(.03,.08,.11);
    emission = vec3(.20,.92,1.30)*(.72+.24*current+charge)*mix(.34,1.,charged);
    polish = .28;
  } else if (material == 22.) {
    // Large plates of rolled bronze-grey metal. Fine joints divide them, stains
    // run aft from the joints, and some tiles have been replaced on the way.
    float unit = max(length(dx),length(dy));
    float margin = plateMargin(fwidth(local),unit);
    float edge = 1.-smoothstep(.35,1.5+1.2*wear,margin);
    vec2 cell = along/vec2(31.,17.);
    float repair = fract(sin(dot(floor(cell),vec2(12.99,78.23))+shade*40.)*4375.85);
    float joints = max(joint(along.x,31.,unit),joint(along.y,17.,unit));
    float leak = smoothstep(.5,.72,texture(alloy,vec2(floor(cell.x)*.37,along.y/53.)).r);
    float stain = leak*exp2(-5.*(1.-fract(cell.x)));
    surface = (ceramics-.72*detail)*vec3(.79,.765,.735)*mix(.42,1.08,shade);
    surface *= (.8+.38*wear)*(1.-.34*stain);
    surface *= mix(vec3(1.),vec3(.66,.70,.77),step(.9,repair))*mix(vec3(1.),vec3(1.14,1.05,.93),step(repair,.12));
    surface *= 1.-.8*joints;
    surface = mix(surface,vec3(.60,.52,.43),.75*edge);
    artWeight = .06;
    relief = .38;
    polish = .42+.5*edge;
  } else if (material == 23.) {
    // Ivory letters on a dark calm plate. The years show in the field, never
    // through a letter. Two lamps above it light the name, see nameplates().
    float ivory = step(.5,shade);
    surface = mix(vec3(.058,.053,.050)*(.7+.6*wear),vec3(.95,.90,.80)*(.86+.2*wear),ivory);
    vec2 lamps = (vec2(local.x)-vec2(.25,.75))*vec2(3.2);
    float pool = exp2(-lamps.x*lamps.x)+exp2(-lamps.y*lamps.y);
    // Her name is lit from within, and its light lies on the plate around it.
    float spill = exp2(-14.*(local.y-.5)*(local.y-.5))*smoothstep(0.,.07,local.x)*smoothstep(1.,.93,local.x);
    emission = mix(vec3(.010,.009,.008)+vec3(.18,.09,.02)*spill,vec3(2.9,2.45,1.7),ivory);
    relief = 0.;
    polish = .06;
    artWeight = 0.;
  } else if (material == 24.) {
    surface = mix(vec3(.05,.05,.052),vec3(.66,.36,.06),stripes(local.x+.8*local.y))*(.6+.5*wear);
    relief = .4;
    polish = .25;
    artWeight = 0.;
  } else if (material == 25.) {
    surface = vec3(.80,.50,.18)*(.5+.5*shade+1.6*grain);
    polish = .95;
    artWeight = 0.;
  } else if (material == 26.) {
    // Titanium keeps the colours of its hottest hour: straw, violet, blue.
    float heat = clamp(shade+.5*(wear-.5),0.,1.);
    surface = mix(vec3(.55,.40,.22),mix(vec3(.34,.21,.32),vec3(.18,.26,.42),smoothstep(.5,1.,heat)),smoothstep(.1,.55,heat));
    polish = .85;
    metal = 1.;
    relief = .5;
  } else if (material >= 30.) {
    // Lines of light, see energy-lines.mjs: their source and the walls beside it.
    vec3 current = material < 32. ? lineCurrent(local.x,shade) : cabinLight(local.x,shade);
    bool source = material == 30. || material == 32.;
    emission = source ? energyThread(current,local.y,fwidth(local.y)) : .34*abs(local.y)*current;
    surface = source ? vec3(.02,.025,.03) : gunmetal*.6;
    artWeight = 0.;
    relief = .3;
    polish = .3;
    metal = 1.;
  } else if (material >= 27.) {
    surface = vec3(.05);
    emission = material == 27. ? vec3(1.5,.09,.05) : material == 28. ? vec3(.06,1.3,.42) :
      vec3(1.5,1.45,1.3)*strobeLight(time);
  }
  // The plates around the engines have been baked for years.
  if (material == 0. || material == 14. || material == 18. || material == 22.) {
    surface *= mix(vec3(1.),vec3(.74,.62,.60),.7*exp2(-max(0.,station-800.)/55.));
  }
  vec3 keel = vec3(0.);
  if (phase == 2. || phase == 4.) {
    keel = keelOf(world);
    if (phase == 2. && material == 21.) emission = chargedBand(emission,keel,local.x,time);
  }
  // The finish shows as the sun comes up. Before that she looks as she did in the dock.
  float sunup = amount > .5 && phase != 2. ? takeoff.sunrise : 0.;
  // In front of the counting star its light falls on her directly, and she mirrors it only a little.
  if (phase == 4.) sunup *= .25;
  bool plated = material == 0. || material == 2. || material == 14. || material == 18. || material == 22.;
  bool golden = material == 3. || material == 8. || material == 9. || material == 25.;
  if (plated) {
    // Calm plates of satin metal: an even tone, joints and wear, no grain.
    surface = mix(surface,mix(surface,vec3(.43,.41,.39)*(.6+.7*wear),.55),sunup);
    relief *= 1.-.6*sunup;
  } else if (golden) surface = mix(surface,dot(surface,vec3(.5,.4,.1))*vec3(1.9,1.25,.52),sunup);
  artWeight *= 1.-.85*sunup;
  // Four filtered taps keep shadows from the aerials, cooling collars and
  // overlapping plates attached to the receivers while the camera passes.
  vec3 st = .5+.5*shadowPosition-vec3(0.,0.,.00021);
  vec2 stepUV = .61/vec2(textureSize(shadowMap,0));
  float visibility = .25*(
    texture(shadowMap,st+vec3(stepUV,0.)) + texture(shadowMap,st-vec3(stepUV,0.)) +
    texture(shadowMap,st+vec3(stepUV.x,-stepUV.y,0.)) + texture(shadowMap,st-vec3(stepUV.x,-stepUV.y,0.)));
  // Perturb the normal from surface relief, without disturbing the silhouette.
  float height = relief*mix(ceramics.r,workings.r,metal) + grain*.24;
  vec3 across = cross(dy,wn), up = cross(wn,dx);
  float det = dot(dx,across);
  vec3 slope = dFdx(height)*across + dFdy(height)*up;
  vec3 normal = normalize(wn - .46*sign(det)*slope/max(.12,abs(det)));
  float rough = clamp(.51+grain*.26-.21*polish,.24,.75);
  float exposed = 1.;
#ifdef FILM_DETAIL
  if (filmDetail() > 0.
#ifdef SCULPTED_HULL
      || material >= panels
#endif
  ) {
    const mat3 toDeck = mat3(.70710678,0.,.70710678, 0.,1.,0., -.70710678,0.,.70710678);
    vec3 plateNormal = toDeck*normal;
    vec3 deck = toDeck*(world-dockSpace(vec3(470.,383.,0.)));
#ifdef SCULPTED_HULL
    if (material >= panels) {
      exposed = coatShip(deck,toDeck*dx,toDeck*dy,toDeck*view,plateNormal,surface,emission,rough,metal);
      // This camera mixes the dock photograph in display space.
      surface = sqrt(surface)*.89;
      polish = .14+.54*metal*(1.-rough);
      plated = material == panels;
      golden = material == brass;
    } else
#endif
    exposed = finishHull(deck,toDeck*dx,toDeck*dy,toDeck*view,plateNormal,surface,emission,rough);
    normal = transpose(toDeck)*plateNormal;
  }
#endif
  float diffuse = max(0.,dot(normal,sun));
  float facing = clamp(dot(wn,view),0.,1.);
  float fresnel = pow(1.-facing,3.);
  float bow = smoothstep(740.,1287.,p.x);
  float high = smoothstep(-.31,.62,normal.y);
  float reflected = smoothstep(.02,.96,-normal.y);
  Illumination light = surroundings(amount,phase,time,bow);
  float ambient = 1.;
  if (phase==4.) light.key *= starlight;
  if (phase==2.) {
    // The arches carry their own lamps.
    bool arch = material == 3. || material == 8. || material == 9.;
    vec2 at = eye.xy/eye.z*vec2(1470.,-1470.)+vec2(836.,470.5);
    ambient = arch ? 1. : starlightLeft(time,at,dot(wn,sun));
    light.key *= ambient;
    light.sky *= ambient;
    light.ground *= ambient;
  }
  vec3 fill = ambient*vec3(.092,.12,.176)+light.sky*(.13+.82*high)+light.ground*(.06+.8*reflected);
  if (phase==4.) {
    // The green sea lights what looks down on it. Her sides see it only from the corner
    // of the eye, and there the haze over it is blue.
    float down = clamp(.5-.5*normal.y,0.,1.);
    fill += (vec3(.05,.62,.39)*down*down*down*down+vec3(.075,.075,.11)*down)*mix(.75,1.,starlight);
    // Her sunlit decks throw some of the gold on what stands above them.
    fill += vec3(.075,.022,0.)*(1.-down)*starlight;
    // Blue air on yellow metal would look like olive.
    if (material == 3. || material == 8. || material == 9. || material == 25.) surface *= vec3(1.12,.80,.85);
  }
  fill *= mix(.74,1.,visibility);
  vec3 halfVector = normalize(view+sun);
  float specular = clamp(dot(normal,halfVector),0.,1.);
  // Broaden and dim highlights smaller than a pixel so the polished rails
  // do not sparkle on and off during the camera move.
  float variance = min(.22,.72*fwidth(height)*fwidth(height));
#ifdef FILM_DETAIL
  if (filmDetail() > 0.) {
    vec3 bend = fwidth(normal);
    variance = min(.24,variance+.23*dot(bend,bend));
  }
#endif
  float width = rough*rough*rough;
  float lobe = pow(specular,2./(width+variance))*width/(width+variance);
  vec3 direct = light.key*visibility;
  float grazing = smoothstep(-.06,.24,dot(wn,sun));
  vec3 highlight = direct*grazing*(.18*pow(specular,8.)+1.51*lobe+.71*fresnel);
  vec3 ray = reflect(-view,normal);
  mat3 toEye = transpose(toHull);
  // Polished metal mirrors the thin blue air on the horizon, not the sea.
  if (phase==4.) light.ground = mix(light.ground,vec3(.20,.42,.62),smoothstep(.35,-.35,normal.y+.35));
  vec3 environment = reflectedHorizon(light,toEye*ray,rough);
  vec2 fromSun = eye.xy/eye.z-lightRay.xy/lightRay.z;
  float sourceDistance = length(fromSun);
  if (amount>.5 && phase<1.5) {
    vec3 bounce = earthshine(toEye*ray,toEye*normal,lightRay,rough);
    bounce *= takeoff.earthglow*mix(.3,1.,takeoff.sunrise);
    environment += bounce*(.11+.36*bow);
    fill += takeoff.sunrise*vec3(.44,.28,.099)*bow*(.16+1.69*high)*.12;
    // Optical flare is additive and narrow, clipped by distance to the
    // projected disc. It never changes the direction of direct light.
    highlight += takeoff.sunrise*vec3(1.,.479,.153)*(.31+fresnel)*exp2(-sourceDistance*11.);
  }
  highlight += environment*(.22+.92*fresnel)*(.54+.78*polish);
  if (phase==4.) {
    // Whoever looks towards the star sees its light run around her edges.
    highlight += direct*fresnel*smoothstep(-.1,.9,-dot(view,sun))*1.5;
  }
  if (phase == 2.) {
    vec3 facing = keelTurn(normal), mirrored = keelTurn(ray);
    vec3 near = archGlow(keel,facing,mirrored,time)+beamGlow(keel,facing,mirrored,time);
    fill += near;
    highlight += near*(.10+.55*fresnel);
  }
  // The lower galleries pick up indirect light from the landing lights.
  float lane = exp2(-abs(p.y-392.)*.065);
  float windowsill = halo((p.y-358.+.014*(p.x-614.))/5.);
  float heat = (.34+.32*wear+.13*pulse)*(lane+.72*windowsill);
  if (amount<.5) heat *= 1.-.47*takeoff.dockLamps;
  fill += vec3(.37,.155,.043)*heat;
  // Small pools of warm work light break up the blue ambient reflection.
  if (phase<1.5 && p.x<855. && p.y<359.) {
    float flank = sign(dot(world-dockSpace(vec3(836.,386.,0.)),beam));
    for (int i=0;i<fixtures.length();i++) {
      vec3 lamp = fixtures[i];
      lamp.z *= flank;
      vec3 d = dockSpace(lamp)-world;
      float falloff = 1./(1.+dot(d,d)*.00086);
      float cone = smoothstep(-.38,.49,-dot(normalize(d),beam)*flank);
      float power = max(.0,dot(normal,normalize(d)))*(.47+.53*cone)*falloff;
      fill += vec3(3.06,1.94,.94)*power;
      highlight += vec3(1.,.64,.36)*power*pow(max(0.,dot(ray,normalize(d))),11.);
    }
  }
  vec3 mirrored = vec3(0.);
  if (sunup > 0.) {
    // The sun stands behind her, so the side we see lies in shade: dim light of the night sky and of the Earth.
    fill *= mix(vec3(1.),mix(vec3(.40,.44,.54),vec3(.62,.86,1.18),reflected),sunup);
    // But at a flat angle metal is a mirror, and what it mirrors there is the golden sky around the sun.
    // No two tiles lie exactly level, and the bare hull is a little wavy, so each spot shows another part of that sky.
    vec2 tile = floor(along/vec2(31.,17.));
    vec2 lean = material == 22. ? fract(sin(vec2(dot(tile,vec2(12.99,78.23)),dot(tile,vec2(39.35,11.14)))+shade*40.)*4375.85)-.5 : vec2(wear-.5,age-.8);
    vec3 seat = normalize(mix(wn,normal,.35)+(plated ? .05 : .04)*(lean.x*axis+lean.y*vec3(0.,1.,0.)));
    float slant = clamp(dot(seat,view),0.,1.);
    vec3 sky = skyAroundSun(1.-dot(reflect(-view,seat),sun))*light.key/light.key.r;
    float mirror = golden ? .72 : plated ? .33 : .20;
    mirror += (1.-mirror)*pow(1.-slant,4.2);
    vec3 tone = golden ? vec3(1.,.80,.46) : vec3(1.,.95,.86);
    bool lamps = material >= 4. && material <= 7. || material >= 19. && material <= 21. || material == 23. || (material >= 27. && material < 34.) || material >= 37.;
    // Joints and pits do not mirror.
    mirrored = (phase==4. ? starlight : 1.)*sunup*sky*tone*mirror*(lamps ? .15 : 1.)*(plated ? .45+.9*smoothstep(.05,.42,surface.r) : 1.);
    // Her lit name shines on the plates around it.
    vec3 off = (keelOf(world)-keelSpace(vec3(1066.,376.,42.)))/vec3(120.,34.,40.);
    if (material != 23.) fill += sunup*vec3(1.1,.72,.30)*exp2(-2.6*dot(off,off));
  }
  vec3 base = surface*(fill+direct*diffuse*(1.+.9*sunup));
  vec3 paint = mix(base,art*(.39+.47*visibility),artWeight);
  paint += relief*(.12+.27*high)*mix(detail,pipes,metal)+.17*grain;
  paint += vec3(.10,.042,.012)*heat;
  // Backlighting at the bow and blue spill from the engine mouths on the
  // concentric collars. Spool-down dims the reflection along with the jet.
  paint += direct*grazing*amount*bow*bow*(.072+.26*fresnel+.038*high)*(1.-sunup);
  float stern = exp2(-max(0.,station-790.)/37.);
  float aft = max(0.,-dot(normal,axis));
  float burning = amount>.5 ? 1. : takeoff.pilot;
  paint += exhaustTint()*burning*stern*spool(1.)*(.018+.121*aft+.26*fresnel);
#ifdef FILM_DETAIL
  if (filmDetail() > 0. && material != 23.) {
    // A grazing reflection sees many fine scratches at once.
    vec3 satin = normalize(mix(wn,normal,.62));
    paint += skimLight(view,satin,sqrt(rough*rough+variance),surface)*ambient*(.85+.51*sunup);
  }
#endif
  vec3 reflectedLight = exposed*(paint*(1.-.28*sunup)+polish*highlight*(1.-.72*sunup)+mirrored);
  if (phase==0. && (plated || golden || material==16.)) {
    float spread = min(1.,sqrt(rough*rough+variance));
    reflectedLight += exposed*launchGlints(normal,ray,sun,surface,spread,facing,visibility,bow,golden);
  }
  if (amount>.5 && phase<1.5) {
    reflectedLight += takeoff.sunrise*vec3(1.,.54,.217)*.22*exp2(-sourceDistance*14.);
  }
  if (phase==2.) {
    float t = time;
    float around = atan(normal.y,dot(normal,beam))/6.2831853;
    float edge = .45*surface.b+1.2*fresnel, polished = .8*lobe+.3*max(0.,normal.y);
    reflectedLight += ambient*starlitEdge(t,edge,polished)+passageReflection(t,station,fract(around+1.),edge,polished);
  }
  if (phase==2. || phase==4.) {
    // A grazing impact dulls a patch of paint. The armor stays intact.
    if (phase == 4. || sinceHit(time) > 0.) {
      vec3 off = keel-strikePoint;
      float scuff = exp2(-dot(off,off)/350.)*(.65+.35*wear);
      reflectedLight *= 1.-.16*scuff;
    }
    if (material!=4.) emission *= phase==2. ? powerLeft(material,keel,time) : powerBack(material,keel,waking);
  }
  if (amount < .5) {
    // The lift jets put a cold edge on the plates next to them.
    for (int i=0;i<nozzles.length() && takeoff.jets>0.;i++) {
      vec3 d = dockSpace(nozzles[i])-world;
      reflectedLight += vec3(.10,.19,.34)*takeoff.jets*exp2(-dot(d,d)/420.);
    }
    // The same wrist positions drive the actual torches and their pools of
    // light. Only the nearby down-facing skin catches the welding arcs.
    for (int i=0; i<3; ++i) {
      vec3 offset = vec3(welders[i].xy-p, 8.+welders[i].z);
      float welding = welders[i].w/(1.+dot(offset,offset)*.0019);
      reflectedLight += vec3(1.82,.83,.26)*welding*(.19+.98*reflected)*(.58+wear);
    }
  } else {
    float peak = max(reflectedLight.r,max(reflectedLight.g,reflectedLight.b));
    float excess = max(0.,peak-.57);
    // Roll off highlights together and let very hot glints go white.
    // Windows and engines are independent emitters.
    float shoulder = .57+.52*(1.-exp(-excess/.52));
    reflectedLight *= min(1.,shoulder/max(.01,peak));
    // Gold stays gold at its brightest.
    vec3 burnt = mix(vec3(shoulder),1.06*shoulder*vec3(1.,.88,.58),sunup);
    reflectedLight = mix(reflectedLight,burnt,.54*smoothstep(.49,2.5,excess));
  }
  vec3 radiance = max(vec3(0.),reflectedLight+emission);
  // Soft highlight shoulder with headroom for the warm sun and the blue cores.
  color = vec4(min(radiance,vec3(.76))+.27*(1.-exp(-max(vec3(0.),radiance-.76)*3.9)),1.);
}`;

// The hull, or the light around its engines and lamps. As a constant the choice
// lets the compiler leave out the other half. The hull covers many samples, so
// every instruction in it counts.
// Another FINISH is that of a ship under way. It brings its own main function for the hull and what that needs beside
// the declarations here, see wanderer-steel.mjs.
function surfaceOf({ halos, finish, sculpt }) {
  const start = fragment.indexOf('void main()');
  const text = finish && !halos ? fragment.slice(0,start)+finish.declarations+finish.main : fragment;
  const source = text.replace('uniform bool halos;',`${finish ? '#define UNDER_WAY\n' : ''}const bool halos = ${halos};`);
  return sculpt ? source.replace('#version 300 es','#version 300 es\n#define SCULPTED_HULL') : source;
}

// Both the dock and the flight camera use this one immutable vertex array.
export function uploadShip(gl, {points,opaque,resting,finishes,skin}) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const mesh = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,mesh);
  gl.bufferData(gl.ARRAY_BUFFER,points,gl.STATIC_DRAW);
  for (const [slot,size,offset] of [[0,3,0],[1,1,3],[2,2,4]]) {
    gl.enableVertexAttribArray(slot);
    gl.vertexAttribPointer(slot,size,gl.FLOAT,false,24,offset*4);
  }
  let coating;
  if (finishes) {
    coating = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,coating);
    gl.bufferData(gl.ARRAY_BUFFER,finishes,gl.STATIC_DRAW);
    for (const [slot,size,type,offset] of [[3,3,gl.BYTE,0],[4,4,gl.UNSIGNED_BYTE,4],[5,4,gl.UNSIGNED_BYTE,8]]) {
      gl.enableVertexAttribArray(slot);
      gl.vertexAttribPointer(slot,size,type,true,12,offset);
    }
  }
  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ARRAY_BUFFER,null);
  function release() {
    gl.deleteVertexArray(vao);
    gl.deleteBuffer(mesh);
    if (coating) gl.deleteBuffer(coating);
  }
  return {vao, opaque, resting, skin, release, additive:points.length/6-opaque};
}

// `aim` hands a program the camera, if VERTEXSOURCE needs one.
// WITHIN tells the part of the picture that she fills, see shipInPicture. FINISH is another look of her hull, with the
// size of its shadow and whether it is worth more samples.
export function createWanderer(gl, compile, hullSampling, {ship, vertexSource=vertex, berth, aim, within, finish}) {
  const pass = compile(gl,surfaceOf({ halos:false, finish, sculpt:!!ship.skin }),vertexSource);
  const glow = compile(gl,surfaceOf({ halos:true, finish }),vertexSource);
  if (!pass || !glow) throw new Error('Ship shader unavailable');
  // A camera from outside sees many of her walls behind each other.
  const depth = within && compile(gl,`#version 300 es
precision highp float;
out vec4 color;
void main() { color = vec4(0.); }`,vertexSource);
  const {vao, opaque, resting, additive} = ship;
  const solidAt = phase => phase === 2 ? opaque : resting;
  let lights;
  const flight = vertexSource !== vertex;
  const shadow = flight ? solarShadow(gl,compile,vao,opaque,vertexSource,...finish?.shadow ?? []) :
                          solarShadow(gl,compile,vao,opaque,vertexSource,3072,1536);
  let dockShadowReady = false;
  // The light and color passes must see the same launch camera.
  function setCamera({ program, uniforms }, seconds, phase) {
    gl.useProgram(program);
    gl.uniform1f(uniforms.amount,flight ? 1 : 0);
    gl.uniform1f(uniforms.phase,phase);
    gl.uniform1f(uniforms.time,seconds);
    aim?.({ program, uniforms });
  }
  // All that the hull's program reads.
  function light(seconds, textures, phase, berthed) {
    const u = pass.uniforms;
    setCamera(pass,seconds,phase);
    const maps = [[u.plate,textures.get('yard')],[u.alloy,textures.get('alloy')],
      [u.frame,textures.get('machinery')],[u.plating,textures.get('hull')],[u.shadowMap,shadow.image]];
    for (const [unit,[sampler,image]] of maps.entries()) {
      gl.activeTexture(gl.TEXTURE0+unit);
      gl.bindTexture(gl.TEXTURE_2D,image);
      gl.uniform1i(sampler,unit);
    }
    if (ship.skin) {
      gl.activeTexture(gl.TEXTURE7);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY,ship.skin);
      gl.uniform1i(uniformLocation(gl,pass,'finishes'),7);
    }
    if (berth) {
      lights ??= gl.getUniformLocation(pass.program, 'welders[0]');
      gl.uniform4fv(lights,berth.lights(seconds,berthed));
    }
    gl.uniform2f(u.resolution,gl.drawingBufferWidth,gl.drawingBufferHeight);
  }
  function draw(seconds, textures, phase = 0, berthed = false) {
    const docking = phase === 3;
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    if (!hullSampling.place()) {
      light(seconds,textures,phase,berthed);
      gl.bindVertexArray(vao);
      gl.drawArrays(gl.TRIANGLES,0,solidAt(phase));
    }
    gl.disable(gl.DEPTH_TEST);
    if (docking) {
      gl.bindVertexArray(null);
      return;
    }
    setCamera(glow,seconds,phase);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D,textures.get('alloy'));
    gl.uniform1i(glow.uniforms.alloy,1);
    gl.bindVertexArray(vao);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE,gl.ONE);
    gl.drawArrays(gl.TRIANGLES,opaque,additive);
    gl.disable(gl.BLEND);
    gl.blendFunc(gl.ONE,gl.ZERO);
    gl.bindVertexArray(null);
    berth?.draw(seconds,textures,shadow.image,berthed);
  }
  /** Works out her shadow and her hull off screen. Call it before the picture is begun. */
  draw.expose = (seconds, textures, phase = 0, berthed = false) => {
    if (flight || !dockShadowReady) {
      setCamera(shadow.pass,seconds,phase);
      shadow.render(berth?.cast,berth?.lightAndCastGround,solidAt(phase));
      dockShadowReady = true;
    }
    const part = within?.();
    const cropOf = ({ program, uniforms }) => values => gl.uniform4f(uniforms.crop ??= gl.getUniformLocation(program,'crop'),...values);
    light(seconds,textures,phase,berthed);
    hullSampling.expose(pass.program,vao,solidAt(phase),!!aim,part && { part, finest:Boolean(finish?.finest),
      crop:cropOf(pass), depthFirst:rest => { setCamera(depth,seconds,phase); cropOf(depth)(rest); } });
  };
  /** Gives back what only the dock needs. */
  draw.release = () => {
    if (!dockShadowReady) return;
    berth?.release();
    dockShadowReady = false;
  };
  return draw;
}
