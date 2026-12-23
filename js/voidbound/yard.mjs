import { dockCamera, earthMotion } from './scene-sun.mjs';
import { earthGlobe } from './earth-globe.mjs';
import { starPoint } from './star-points.mjs';

// Only distant light reaches this pass. The dock, traffic and ground are
// depth-tested geometry. A ray hits Earth and each layer of its atmosphere
// independently, using the same lens as the construction camera.
export const yardShader = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D dayMap;
uniform sampler2D nightMap;
uniform sampler2D clouds;
uniform vec2 resolution;
uniform float time;
${dockCamera}
${earthMotion}
${earthGlobe}
// Angular radius of Earth in this sky and the light that falls on it.
uniform float earthRadius;
uniform vec3 earthSun;

float hash(vec2 p) {
  vec3 q = fract(p.xyx * vec3(.1031,.1030,.0973));
  q += dot(q,q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float glow(vec2 p, vec2 radii) {
  p /= radii;
  return exp2(-dot(p,p));
}
${starPoint}
vec3 stars(vec2 p, float size, float selectStar) {
  vec2 id = floor(p/size);
  float flux = hash(id+15.);
  vec2 xy = (fract(p/size)-.19-.62*vec2(hash(id),hash(id+34.)))*size;
  float width = max(starSpot*1672./resolution.x,size*.024);
  float core = starPoint(xy,width) + .09*starPoint(xy,width*4.);
  return mix(vec3(.4,.65,1.),vec3(1.,.79,.48),hash(id+41.))*
         core*.6*smoothstep(selectStar,1.,flux);
}

// How cloudy a place is, from 0 to 1. Rain clouds ring the equator and storms
// the cold seas. Between them trade winds leave a clear sky, most of all over deserts.
float climate(vec2 st,vec2 mapUV) {
  float north = 180.*st.y-90.;
  float belts = max(exp2(-(north-5.)*(north-5.)/81.),smoothstep(30.,52.,abs(north)));
  // Look at a wide area, so that no cloud follows a coast.
  vec3 land = textureLod(dayMap,mapUV,5.5).rgb;
  float dry = smoothstep(.13,.28,land.r);
  // Weather comes in systems with open sky between them.
  float systems = smoothstep(.10,.30,textureLod(clouds,st*vec2(2.3,1.15)+cloudShift,5.).r);
  return mix(.80,1.,belts)*mix(1.,.12,dry)*mix(.50,1.,systems);
}

// The picture of the clouds repeats in mirrors, and an eye finds the faces along
// them at once. So two parts of it take turns around the globe, and neither ever
// shows its own mirror: each fades into the other before its edge.
float cloudPattern(vec2 at) {
  const float scale = .88;
  vec2 across = scale*dFdx(at), down = scale*dFdy(at);
  float turn = mod(at.x,2.);
  float one = turn-.5-2.*step(1.5,turn), other = turn-1.5+2.*step(turn,.5);
  float first = textureGrad(clouds,vec2(.5+scale*one,scale*at.y),across,down).r;
  float second = textureGrad(clouds,vec2(.5+scale*other,scale*at.y+.63),across,down).r;
  return mix(first,second,smoothstep(.44,.56,abs(one)));
}

vec3 earth(vec3 ray,vec3 sky) {
  vec3 center = skyDirection(dockEarth);
  float distance = dot(center,ray);
  // The table may enlarge Earth for this establishing shot.
  float radius = earthRadius;
  vec3 closest = distance*ray-center;
  float edge = 1.-dot(closest,closest)/(radius*radius);
  if (edge < -.64) return sky;
  vec3 right = normalize(cross(vec3(0,1,0),center));
  mat3 basis = mat3(right,cross(center,right),-center);
  vec2 q = vec2(dot(closest,right),dot(closest,basis[1]))/radius;
  float turns = earthTurns(time-4.8);
  vec3 spot = globePoint(q,1.);
  vec3 n = basis*spot;
  vec2 st = geography(spot,turns);
  vec2 mapUV = onMap(st);
  vec3 ground = texture(dayMap,mapUV).rgb;
  float sea = openWater(ground);
  vec3 light = normalize(earthSun);
  float exposed = dot(n,light);
  // Against the Sun all one sees of the day is a rim, brightened by twilight.
  // A face in full light shades off gradually.
  bool backlit = dot(light,center)>0.;
  float day = backlit ? smoothstep(-.27,.17,exposed) : smoothstep(-.12,.75,exposed);
  float dusk = exp2(-15.*abs(exposed))*(backlit ? 1. : .3);
  float lights = cityLight(texture(nightMap,mapUV).rgb);
  float sprawl = cityLight(spread(nightMap,mapUV,.4*float(textureSize(nightMap,0).x)/360.));
  float glint = pow(max(0.,dot(reflect(ray,n),light)),28.);
  vec3 ocean = mix(vec3(.010,.085,.215),vec3(.015,.15,.36),day)+vec3(.84,.81,.69)*glint;
  ocean = mix(ocean,1.15*turquoise,.85*shallowWater(ground));
  // The full Moon gives the night side a faint, cool light.
  vec3 land = pow(ground,vec3(.85))*mix(vec3(.80,.90,1.08),vec3(1.),day);
  vec3 planet = mix(land,ocean,sea)*(.34*earthExposure+1.15*day);
  // Film holds back in full light, so that bright deserts keep their colour.
  if (!backlit) planet /= 1.+.55*max(planet.r,max(planet.g,planet.b));
  planet += vec3(.006,.016,.040);
  planet += vec3(2.26,1.35,.62)*(lights+.42*sprawl)*(backlit ? 1.-.92*day : 1.-smoothstep(0.,.3,day))*cityStrength;

  vec2 wind = cloudDrift(time-4.8)*vec2(5.6,2.8)+cloudShift;
  // Bend the pattern by its own wide shapes, so that no two banks are alike.
  wind += .34*vec2(textureLod(clouds,(st+.2*st.yx)*vec2(1.3,.7)+.37,7.).r,textureLod(clouds,st*vec2(.9,1.1)+.81,7.).r);
  vec2 low = geography(globePoint(q,1.0018),turns)*vec2(5.6,2.8)+wind;
  vec2 high = geography(globePoint(q,1.004),turns)*vec2(13.,6.5)+3.1*wind;
  vec3 shadowN = normalize(n+light*.0018/max(.15,exposed));
  float shade = cloudPattern(geography(shadowN*basis,turns)*vec2(5.6,2.8)+wind);
  float vapor = cloudPattern(low);
  float veil = texture(clouds,high).r;
  // Thin weather throws no shadow.
  float cover = cloudCover*climate(st,mapUV);
  float forms = max(.01,.46-.50*cover), dense = forms+.52, cloudShadow = smoothstep(forms,dense,shade);
  vec3 cloud = mix(vec3(.157,.289,.441),vec3(.9,.94,1.),day)*(.73+.45*vapor);
  cloud += vec3(.88,.907,1.)*(.56*max(0.,vapor-shade)*day+.12*veil);
  planet = mix(planet*(1.-.38*cloudShadow),cloud,min(.96,.96*smoothstep(forms,dense,vapor)*smoothstep(0.,.45,cover)+.3*veil*cover));
  // Blue atmospheric limb, warm terminator and a short outer falloff.
  // Twilight carries the light a little past the horns of the crescent.
  // The night side keeps the thin glow of its own air.
  float a = abs(edge);
  float sunlit = smoothstep(-.15,.17,exposed);
  // A thin crescent of air outshines the night, but not a planet in full light.
  vec3 air = (backlit ? vec3(.1,.62,1.) : vec3(.06,.24,.46))*sunlit;
  planet += air*exp2(-5.*a)+vec3(.21,.139,.081)*dusk;
  float edgeAA = .98*1672./(resolution.x*dockFocal*radius);
  float coverage = smoothstep(-edgeAA,edgeAA,edge);
  vec3 limb = air*(.55*exp2(-22.*a)+.56*exp2(-69.*a));
  limb += sunlit*(backlit ? vec3(.78,.95,1.) : vec3(.25,.42,.6))*exp2(-78.*a);
  limb += (1.-sunlit)*vec3(.085,.19,.26)*exp2(-90.*a);
  vec3 halo = air*.442*exp2(-8.*a);
  return mix(sky,mix(sky,planet,coverage)+limb+halo,takeoff.farEarth);
}

void main() {
  vec2 p = vec2(uv.x,1.-uv.y)*2.*dockCenter;
  p.y -= takeoff.tilt;
  vec3 ray = skyDirection(p);
  // Airless sky. The camera's diffraction is applied after the foreground.
  vec3 sky = vec3(.004,.012,.024);
  sky += stars(p,25.,.88)*.51+stars(p+19.,53.,.78)*.65+stars(p,91.,.88)*.62;
  sky += takeoff.farEarth*vec3(.013,.034,.081)*glow(p-dockEarth,vec2(1.93,1.49)*dockFocal*earthRadius);
  sky = earth(ray,sky);
  vec2 delta = p-dockSun;
  float angle = length(ray-dockRay());
  float aa = .69*1672./(resolution.x*dockFocal);
  float disc = 1.-smoothstep(.00465-aa,.00465+aa,angle);
  sky += takeoff.farSun*(vec3(1.,.83,.55)*glow(delta,vec2(18.))*1.72+vec3(1.64)*disc);
  color = vec4(sky,1.);
}`;
