import { dockCamera, earthMotion } from './scene-sun.mjs';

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

float hash(vec2 p) {
  vec3 q = fract(p.xyx * vec3(.1031,.1030,.0973));
  q += dot(q,q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float glow(vec2 p, vec2 radii) {
  p /= radii;
  return exp2(-dot(p,p));
}
vec3 stars(vec2 p, float size, float selectStar) {
  vec2 id = floor(p/size);
  float flux = hash(id+15.);
  vec2 xy = (fract(p/size)-.19-.62*vec2(hash(id),hash(id+34.)))*size;
  float width = max(.57*1672./resolution.x,size*.024);
  float core = glow(xy,vec2(width)) + .09*glow(xy,vec2(width*4.));
  return mix(vec3(.4,.65,1.),vec3(1.,.79,.48),hash(id+41.))*
         core*smoothstep(selectStar,1.,flux);
}

vec2 weather(vec3 normal, mat3 basis) {
  // Match the orbital shot's European coast. A stereographic crop keeps
  // both weather layers and the northern-hemisphere atlas in register.
  vec3 q = normalize(normal*basis);
  const float zoom = .612;
  vec2 plane = zoom*q.xy/(1.+q.z);
  float r = dot(plane,plane);
  q = vec3(2.*plane,1.-r)/(1.+r);
  const float tilt = 1.043;
  vec2 cs = vec2(cos(tilt),sin(tilt));
  q.yz = mat2(cs.x,-cs.y,cs.y,cs.x)*q.yz;
  return vec2(.573+.159155*atan(q.x,q.z)+earthTurns(time-4.8),
              .5+.31831*asin(clamp(q.y,-1.,1.)));
}

vec3 earth(vec3 ray,vec3 sky) {
  vec3 center = skyDirection(dockEarth);
  float distance = dot(center,ray);
  // Compress the distance to the sky for this establishing shot. Keep
  // the world-space Sun direction for the crescent and ocean highlights.
  const float radius = .0166 * 8.45;
  vec3 closest = distance*ray-center;
  float edge = 1.-dot(closest,closest)/(radius*radius);
  if (edge < -.64) return sky;
  vec3 n = normalize(closest/radius-ray*sqrt(max(0.,edge)));
  vec3 right = normalize(cross(vec3(0,1,0),center));
  mat3 basis = mat3(right,cross(center,right),-center);
  vec2 st = weather(n,basis);
  vec2 mapUV = vec2(st.x,st.y*2.-1.);
  vec3 ground = texture(dayMap,mapUV).rgb;
  float sea = smoothstep(.012,.054,ground.b-ground.r);
  vec3 light = dockRay();
  float exposed = dot(n,light);
  float day = smoothstep(-.27,.17,exposed);
  float twilight = exp2(-15.*abs(exposed));
  float lights = max(0.,texture(nightMap,mapUV).r-.088);
  float sprawl = max(0.,textureLod(nightMap,mapUV,3.2).r-.1);
  float glint = pow(max(0.,dot(reflect(ray,n),light)),28.);
  vec3 ocean = vec3(.015,.196,.42)+vec3(.84,.81,.69)*glint;
  vec3 planet = mix(ground,ocean,sea)*(.29+1.20*day) + vec3(.009,.024,.067);
  planet += vec3(2.26,1.35,.62)*(lights+.42*sprawl)*(1.-.92*day);

  vec2 wind = cloudDrift(time-4.8)*vec2(5.6,2.8);
  vec3 lowN = (closest/radius-ray*sqrt(max(0.,edge+.0036)))/1.0018;
  vec3 highN = (closest/radius-ray*sqrt(max(0.,edge+.008)))/1.004;
  vec2 low = weather(lowN,basis)*vec2(5.6,2.8)+wind;
  vec2 high = weather(highN,basis)*vec2(13.,6.5)+3.1*wind;
  vec3 shadowN = normalize(n+light*.0018/max(.15,exposed));
  float shade = texture(clouds,weather(shadowN,basis)*vec2(5.6,2.8)+wind).r;
  float vapor = texture(clouds,low).r;
  float veil = texture(clouds,high).r;
  vec3 cloud = mix(vec3(.157,.289,.441),vec3(.9,.94,1.),day)*(.73+.45*vapor);
  cloud += vec3(.88,.907,1.)*(.56*max(0.,vapor-shade)*day+.12*veil);
  planet = mix(planet*(1.-.38*shade),cloud,min(.96,.96*smoothstep(.21,.93,vapor)+.18*veil));
  // Blue atmospheric limb, warm terminator and a short outer falloff.
  float a = abs(edge);
  vec3 air = mix(vec3(.022,.124,.317),vec3(.1,.62,1.),day);
  planet += air*exp2(-5.*a)+vec3(.21,.139,.081)*twilight;
  float edgeAA = .98*1672./(resolution.x*dockFocal*radius);
  float coverage = smoothstep(-edgeAA,edgeAA,edge);
  vec3 limb = air*(.55*exp2(-22.*a)+.56*exp2(-69.*a));
  limb += day*vec3(.78,.95,1.)*exp2(-78.*a);
  vec3 halo = air*.442*exp2(-8.*a);
  return mix(sky,planet,coverage)+limb+halo;
}

void main() {
  vec2 p = vec2(uv.x,1.-uv.y)*2.*dockCenter;
  vec3 ray = skyDirection(p);
  // Airless sky. The camera's diffraction is applied after the foreground.
  vec3 sky = vec3(.004,.012,.024);
  sky += stars(p,25.,.88)*.51+stars(p+19.,53.,.78)*.65+stars(p,91.,.88)*.62;
  sky += vec3(.013,.034,.081)*glow(p-dockEarth,vec2(401.,310.));
  sky = earth(ray,sky);
  vec2 delta = p-dockSun;
  float angle = length(ray-dockRay());
  float aa = .69*1672./(resolution.x*dockFocal);
  float disc = 1.-smoothstep(.00465-aa,.00465+aa,angle);
  sky += vec3(1.,.83,.55)*glow(delta,vec2(18.))*1.72+vec3(1.64)*disc;
  color = vec4(sky,1.);
}`;
