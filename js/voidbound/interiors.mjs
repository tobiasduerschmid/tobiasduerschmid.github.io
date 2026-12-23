import { radioSun } from './scene-sun.mjs';

// Light travels through the set, while each face and prop remains fixed on
// its 1672 × 941 plate. Foreground geometry uses the same scene clock.
export const interiorShader = `#version 300 es
precision highp float;
precision highp int;
in vec2 uv;
out vec4 color;
uniform sampler2D plate;
uniform vec2 resolution;
uniform float time;
uniform float phase;
${radioSun}

const vec3 gold = vec3(1., .54, .19);
const vec3 blue = vec3(.085, .68, 1.);

float glow(vec2 q, vec2 axes) {
  q /= axes;
  return exp2(-dot(q, q));
}

// Four adjacent noise samples in one hash.
vec4 corners(vec2 tile) {
  uvec2 p = uvec2(ivec2(tile));
  uvec4 v = p.x * 1597334677u + p.y * 3812015801u
    + uvec4(0u, 1597334677u, 3812015801u, 1114383182u);
  v ^= v >> 16;
  v *= 2246822519u;
  v ^= v >> 13;
  return vec4(v) * (1. / 4294967296.);
}

float noise(vec2 p) {
  vec4 cell = corners(floor(p));
  vec2 f = fract(p);
  f = f * f * (3. - 2. * f);
  vec2 row = mix(cell.xz, cell.yw, f.x);
  return mix(row.x, row.y, f.y);
}

// A dilute plume spreads and cools as it rises. Two layers have different
// flow rates and curl around the same large eddies.
float vapor(vec2 q, float height, float width, float speed) {
  float rise = -q.y / height;
  float spread = width * (.55 + .56 * max(0., rise));
  vec2 flow = vec2(q.x, q.y + speed * time) / width;
  float eddy = noise(flow * .75 + time * .046) - .5;
  float density = noise(flow + 1.7 * eddy);
  density += .48 * noise(2.1 * flow + vec2(1.35 * eddy, -.29 * time));
  density += .23 * noise(4.6 * flow + 1.43 * density);
  float x = q.x / spread + eddy * (.76 + rise) + .22 * sin(9. * rise - .88 * time);
  return smoothstep(.38, 1.37, density) * exp2(-2.1 * x * x)
    * smoothstep(-.03,.15,rise) * (1. - smoothstep(.51,1.,rise));
}

// The cone widens away from the source. The same narrow gaps in the
// overhead grille project into the far and near layers of suspended dust.
float shafts(vec2 q, float slope, float reach) {
  float axis = q.x / max(1., q.y) - slope;
  float beam = exp2(-14. * axis * axis - q.y / reach);
  float slats = noise(vec2(19. * axis, time * .097));
  float haze = noise(vec2(.008, .012) * q + time * vec2(.063, .142));
  return beam * (.32 + haze) * (.13 + slats * slats + .23 * noise(vec2(68. * axis, time * .082)));
}

float motes(vec2 p, vec2 wind) {
  vec2 tile = (p - wind * time) / 45.;
  vec4 seed = corners(floor(tile));
  vec2 at = fract(tile) - .17 - .66 * seed.xy;
  at.x += .055 * sin(seed.z * 15. + time * .7);
  float radius = max(710. / resolution.x, .42 + seed.w * seed.w * 1.29);
  return glow(at * 45., vec2(radius)) * (.17 + .73 * seed.z * seed.z);
}

vec3 receiver(vec2 p, vec3 image) {
  vec3 light = vec3(0.);
  // Viewport bevels, including the rising lower sill and angled uprights.
  float left = max(42., 294. - .81 * p.y);
  float right = 1007. - .476 * p.y;
  float sill = min(423., 363. + .123 * p.x);
  float opening = min(min(p.x - left, right - p.x), min(sill - p.y, p.y - .255 * (p.x - 536.)));
  if (opening > 0.) {
    vec2 sun = p - windowSun;
    float horizon = 147. + .000173 * (p.x - 156.) * (p.x - 156.) - p.y;
    float rim = exp2(-abs(horizon) * .09);
    float field = noise(p * vec2(.011,.032) + time * vec2(.142,.047));
    float angle = sun.x * inversesqrt(dot(sun,sun) + 320.);
    float rays = noise(vec2(angle * 14., .072 * time));
    float shimmer = smoothstep(.26, .82, image.r) * field;
    vec3 dawn = blue * rim * (.22 + field * .58);
    dawn += vec3(1., .44, .11) * glow(sun, vec2(191.,212.)) * (.13 + .34 * rays * rays + shimmer);
    float lens = .27 + .075*cos(1.6*time);
    dawn += gold * lens * (glow(sun,vec2(414.,3.2)) + .48*glow(sun,vec2(306.,15.)));
    dawn += gold * motes(p,vec2(-8.1,5.4)) * smoothstep(-15.,45.,horizon);
    light += dawn * smoothstep(0., 19., opening);
  }
  // The existing 2.7 second radio sweep reflects along the glass desk.
  if (p.x < 698. && p.y > 389.) {
    float cursor = fract(time / 2.7);
    vec2 q = p - vec2(580. * cursor, 523. + 16. * cursor);
    float phosphor = smoothstep(.055,.36,image.g - image.r);
    float envelope = sin(3.14159 * cursor);
    light += vec3(.02,.88,.84) * envelope * glow(q,vec2(87.,115.)) * (.12 + phosphor);
    light += gold * glow(p - vec2(522.,541.),vec2(72.,35.)) *
      smoothstep(.43,.89,image.r) * (.35 + .29 * cos(.87 * time));
  }
  if (p.x > 743.) {
    float rim = smoothstep(.075,.35,image.b - image.r);
    float response = .47 + .31 * cos(2.32 * time);
    light += blue * rim * response * glow(p - vec2(1011.,254.),vec2(115.,244.));
    light += blue * (.13 + .58 * rim) * response * glow(p - vec2(1323.,228.),vec2(18.,29.));
    vec2 bud = p-vec2(1317.,225.);
    bud.x += bud.y*.28;
    float signal = .43 + .41*pow(.5+.5*cos(time*2.327),2.);
    light += blue * signal * (.55*glow(bud,vec2(7.,23.))+.21*glow(bud,vec2(24.,22.)));
    vec2 gilding = p - vec2(905. + 113. * sin(.67 * time),491.);
    light += gold * smoothstep(.47,.94,image.r) * glow(gilding,vec2(35.,61.)) * .73;
  }
  return light;
}

vec3 reunion(vec2 p, vec3 image) {
  vec3 light = vec3(0.);
  // The upper baffles cast converging shafts through the gap between the
  // two silhouettes. The paper bird catches the same moving amber light.
  float warmth = .62 + .29 * sin(.57 * time);
  float corridor = smoothstep(704.,802.,p.x) * (1. - smoothstep(984.,1045.,p.x));
  if (corridor > 0.) {
    float haze = shafts(p - vec2(1116.,-123.),-.49,515.);
    float back = smoothstep(.064,.41,image.r);
    light += vec3(1.,.57,.21) * haze * corridor * back * warmth;
    vec2 source = p - vec2(989.,36.);
    float scatter = glow(source,vec2(282.,86.))*.23 + glow(source,vec2(163.,4.1))*.42;
    light += gold * warmth * scatter * corridor;
    vec2 flare = p - vec2(855.,291.);
    light += vec3(.85,.62,.25) * glow(flare,vec2(34.,32.)) * warmth * .092;
  }
  vec2 bird = p - vec2(946.,539.);
  float paper = smoothstep(.61,.95,image.r) * smoothstep(.36,.77,image.g);
  float fold = bird.x + bird.y * .62 - 72. * sin(.48 * time);
  light += vec3(1.,.8,.53) * paper * glow(vec2(fold,bird.y),vec2(32.,58.)) * warmth;
  if (p.x < 750.) {
    light += vec3(.18,.85,.99) * smoothstep(.13,.62,image.b - image.r) *
      glow(p - vec2(208.,177.),vec2(153.,233.)) * (.35 + .24 * cos(.64 * time));
    float tear = glow(p - vec2(581.,252. + 11. * sin(time * .71)),vec2(3.,8.));
    light += vec3(1.,.85,.68) * tear * smoothstep(.5,.88,image.r) * .72;
    if (p.x < 159.) {
      float silhouette = min(159. - p.x, 501. - .63 * p.x - p.y);
      light += vec3(.38,.57,.63) * .41 * vapor(p - vec2(87.,457.),257.,79.,31.)
        * smoothstep(0.,48.,silhouette);
    }
  }
  return light;
}

vec3 approach(vec2 p, vec3 image) {
  vec3 light = vec3(0.);
  float x = 1600. - p.x;
  float sea = p.y - (343. + x * (.057 + .000145 * x));
  if (sea > -42.) {
    float sunlit = glow(vec2(x - 115.,sea),vec2(283.,156.));
    float waves = noise(p * vec2(.021,.072) - vec2(.28,.15) * time);
    float cloud = smoothstep(.42,.88,image.r) * smoothstep(.31,.87,image.b);
    light += gold * sunlit * (.11 + waves * .45);
    light += blue * glow(vec2(sea,0.),vec2(12.,1.)) * (.19 + .43 * waves);
    light += vec3(.58,.3,.19) * cloud * waves * waves;
    light *= smoothstep(-42.,-10.,sea);
  } else if (p.x < 1360.) {
    // The bridge dome and side windows retain the plate's original geometry.
    float glazing = smoothstep(.16,.53,image.r - image.b) * smoothstep(.48,.82,image.r);
    float sweep = .5 + .5 * cos(.016 * p.x - 1.22 * time + .005 * p.y);
    light += gold * glazing * (.09 + .91 * sweep * sweep);
    vec2 drum = p - vec2(985. + 119. * sin(.69 * time),134.);
    light += gold * glow(drum,vec2(31.,28.)) * smoothstep(.29,.71,image.r);
    if (p.x > 437. && p.x < 819. && p.y > 267. && p.y < 422.) {
      float haze = shafts(p - vec2(583.,192.),.24,220.);
      vec2 edge = min(p - vec2(437.,267.),vec2(819.,422.) - p);
      float bay = smoothstep(0.,24.,min(edge.x,edge.y)) * smoothstep(.22,.72,image.r);
      light += gold * haze * (.36 + motes(p,vec2(9.,-5.))) * bay;
    }
    light *= smoothstep(0.,25.,min(-42. - sea,1360. - p.x));
  }
  return light;
}

void main() {
  vec2 p = vec2(uv.x,1. - uv.y) * vec2(1672.,941.);
  vec3 image = texture(plate,uv).rgb;
  vec3 light;
  if (phase < .5) light = receiver(p, image);
  else if (phase < 2.5) light = reunion(p, image);
  else light = approach(p, image);
  color = vec4(1. - (1. - image) * exp2(-light * 1.34), 1.);
}
`;
