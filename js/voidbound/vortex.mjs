import { riftSource } from './scene-sun.mjs';
import { jumpTravel } from './flight-time.mjs';

// The rift is the distant sky behind a volume of rotating gas.
export const jumpShader = `#version 300 es
precision highp float;
precision highp int;
in vec2 uv;
out vec4 color;
uniform sampler2D plate;
uniform vec2 resolution;
uniform float time;
uniform sampler2D clouds;

${riftSource}
${jumpTravel}
const vec2 focus = riftCenter;
mat2 rotate(float angle) {
  float c = cos(angle), s = sin(angle);
  return mat2(c, s, -s, c);
}

float noise(vec2 point) {
  uvec2 p = uvec2(ivec2(floor(point)));
  uvec4 h = p.x * 1597334677u + p.y * 3812015801u
    + uvec4(0u, 1597334677u, 3812015801u, 1114383182u);
  h ^= h >> 16;
  h *= 2246822519u;
  h ^= h >> 13;
  vec2 f = fract(point);
  f = f * f * (3. - 2. * f);
  vec4 n = vec4(h) * (1. / 4294967296.);
  vec2 row = mix(n.xz, n.yw, f.x);
  return mix(row.x, row.y, f.y);
}

float cloud(vec2 q) {
  float sum = .553 * noise(q);
  mat2 octave = mat2(1.63, 1.24, -1.24, 1.63);
  q = octave * q;
  sum += .282 * noise(q);
  return sum + .165 * noise(octave * q);
}

// Integrate emission and extinction front to back through a rotating annulus.
// A ray from the camera crosses a cylinder of radius r at z = r / |ray.xy|.
// The flow winds up with depth and accelerates toward the narrow throat.
vec3 current(vec2 p, vec3 stars, float t, float travel, float failure) {
  vec2 ray = rotate(.24) * (p - focus) / vec2(710., 469.);
  float slope = max(.003, length(ray));
  vec2 direction = ray / slope;
  float radius = slope / (1. + .089 * travel + .23 * failure);
  float heat = 1. - smoothstep(.21, .83, radius);
  float spin = .33 * t + .33 * travel;
  float advection = log(1. + .093 * travel);
  vec2 field = rotate(-.27 * spin) * ray / (1. + .13 * travel);
  float eddy = cloud(field * 4.3 + vec2(advection, -.071 * t)) - .5;
  float detail = cloud(field * 25. + vec2(3. * eddy, -.16 * t)) - .5;
  float grain = noise(106. * field + 3. * detail) - .5;
  float near = smoothstep(.058, .39, slope);
  float clarity = smoothstep(0., .31, slope) * min(1., resolution.x / 1080.);
  vec3 glow = vec3(0.);
  float transmission = 1.;
  for (int i = 0; i < 3; ++i) {
    float layer = float(i) * .5;
    float z = (.75 + .33 * layer) / (slope + .036);
    float depth = log(z) + advection;
    float twist = -1.37 * depth - spin * (.81 + .16 * layer) + .31 * eddy;
    vec2 streamline = rotate(twist) * direction;
    vec2 sampleAt = streamline * (4.2 + 2.1 * depth) + 1.48 * layer;
    sampleAt += field * (.42 + .38 * layer) + detail * .62;
    float billow = noise(sampleAt) * .72 + noise(2.31 * sampleAt + .83 * eddy) * .28;
    float filament = mix(.5, noise(4.8 * sampleAt + 1.14 * billow), clarity);
    float gas = .64 * billow + .22 * filament + .33 * eddy + .42 * detail + .10 * grain;
    float vapor = textureLod(clouds,sampleAt*.113+vec2(.02*depth,.35*layer),.72).r;
    gas += .31*(vapor-.42);
    float opacity = .049 + .46 * smoothstep(.24, .75, gas);
    float ion = smoothstep(.38, .82, gas);
    vec3 blue = mix(vec3(.25,.055,.52), vec3(.19,.62,1.62), billow);
    vec3 red = mix(vec3(.68,.051,.018), vec3(2.14,1.04,.35), ion);
    vec3 tint = mix(blue, red, smoothstep(.097, .85, heat + .73 * eddy));
    vec3 emission = tint * ion + vec3(.82,.63,.31) * pow(ion, 4.);
    glow += transmission * opacity * emission;
    transmission *= 1. - opacity;
  }
  float mixAmount = (.4 + .33 * heat + .14 * failure) * (1. - smoothstep(1.15, 2.05, slope));
  mixAmount *= .24 + .76 * near;
  vec3 exposed = stars * transmission + glow;
  return mix(stars, exposed, mixAmount);
}

// Strands of gas on the near wall stream out from the vanishing point.
// Their footprint grows as the camera overtakes a layer. Sample along
// unit directions to avoid a polar seam across the dark side of the ship.
vec3 streamers(vec2 ray, float travel, float speed, float failure) {
  vec2 aperture = rotate(.24)*ray/vec2(710.,469.);
  float radius = max(.018,length(aperture));
  vec2 direction = aperture/radius;
  float depth = log(radius) - log(1.+.57*travel);
  float spiral = .32*depth + .074*travel;
  vec2 flow = rotate(spiral)*direction;
  float billow = noise(flow*5.7 + vec2(depth*2.41, .21*travel));
  float veil = noise(flow*(15.+.44*depth) + vec2(.8*billow, 1.75*depth));
  float stream = noise(flow*70.+vec2(depth*3.5,billow*2.6));
  float mist = smoothstep(.48,.84,.41*billow+.59*veil);
  float filaments = smoothstep(.43,.87,stream)*mist;
  float extent = smoothstep(.09,.34,radius)*(1.-smoothstep(1.25,2.4,radius));
  float light = smoothstep(.04,.72,speed)*(.22+.78*extent);
  vec3 tint = mix(vec3(1.,.48,.13), vec3(.23,.49,1.),smoothstep(.41,1.38,radius));
  return tint*light*(.089*mist+.22*filaments)*(1.+.35*failure);
}

// A quiet field of distant stars in the same direction as the nose.
// Close particles are separate, so they can smear during the exposure.
vec3 normalSky(vec2 p, vec2 ray, float timeInShot) {
  // A different star field emerges behind the receding boundary.
  bool arriving = timeInShot >= collapseAt;
  if (arriving) p += vec2(914.,-268.);
  vec2 q = rotate(.28)*p;
  q.y -= 422.;
  float band = exp2(-abs(q.y)/116.);
  float haze = cloud(q/173.);
  float gas = cloud(q/53.+haze*3.);
  float dust = textureLod(clouds,p/525.+gas*.036,1.3).r;
  float light = band*pow(.27+haze*.61+gas*.36+dust*.34,3.);
  vec3 sky = vec3(.007,.015,.036)+light*mix(vec3(.13,.06,.16),vec3(.042,.14,.23),haze);
  float star = noise(p*.45);
  sky += vec3(.76,.84,1.)*smoothstep(.917,1.,star)*(.16+.57*band);
  if (timeInShot < contact) return sky;
  float charge = smoothstep(contact,ignition+.04,timeInShot);
  float halo = arriving ? 112. : 13.+charge*45.;
  sky += charge*vec3(.97,.62,.32)*.7/(1.+dot(ray,ray)/(halo*halo));
  sky += charge*vec3(1.,.88,.79)*(exp2(-length(ray)*.16)+.45*exp2(-abs(ray.y)/2.-abs(ray.x)/153.));
  return sky;
}

// Observer-frame Doppler factor. The plate has no spectrum, so approximate
// continuum colors in RGB and compress bolometric gain for display.
vec3 observedGas(vec3 rgb, float ratio) {
  float stops = log2(ratio);
  float blue = smoothstep(0.,2.55,stops);
  float red = smoothstep(0.,.65,-stops);
  float luma = dot(rgb,vec3(.299,.587,.114));
  vec3 cold = luma*vec3(.48,.88,1.36) + .39*luma*luma;
  vec3 warm = luma*vec3(1.23,.78,.54);
  return mix(mix(rgb,cold,blue),warm,red)*exp2(.14*stops);
}

void main() {
  float t = time;
  float travel = tunnelTravel(t);
  float speed = tunnelSpeed(t);
  float failure = smoothstep(collapseAt, emergedAt, t);
  vec2 p = vec2(uv.x, 1. - uv.y) * vec2(1672., 941.);
  vec2 ray = p-apertureCenter(t);
  float opening = warpRadius(t);
  float radius = length(ray/vec2(1.,.82));
  float width = 4.+opening*(t >= collapseAt ? .095 : .029);
  float lens = warpStretch(t)*smoothstep(0.,26.,opening);
  float shape = .5;
  float curve = (radius-opening)/width;
  if (abs(curve)<23.) {
    // The current behind the lens disturbs the otherwise smooth rim.
    // Sample along its circumference to carry the same folds outward.
    vec2 flow = ray/max(1.,radius);
    shape = cloud(flow*14.+.68*t);
    curve += (shape-.5)*1.55;
  }
  float fold = lens*exp2(-.41*abs(curve));
  // Rays ahead of the boundary bend toward the image of the star.
  // Behind it the same lens magnifies the walls of the passage.
  vec3 outside = vec3(0.);
  float beta = cameraBeta(t);
  if (curve > -1.8) {
    // In stereographic sky coordinates radius is proportional to tan(θ/2).
    // Inverse aberration samples farther out as stars crowd ahead.
    float scale = sqrt((1.+beta)/(1.-beta));
    outside = normalSky(p+ray*(scale-1.-.24*fold),ray,t);
  }
  if (curve > 24. || opening == 0.) {
    color = vec4(outside*(1.-.76*smoothstep(7.82,8.7,t)),1.);
    return;
  }
  ray *= 1.-.14*fold;
  p = focus+ray;
  // Distant clouds drift more slowly than the streamers in front of them.
  // Keep the throat fixed while the whole field expands on approach.
  vec2 distant = focus+ray/(1.+.042*travel);
  vec3 image = texture(plate,vec2(distant.x/1672.,1.-distant.y/941.)).rgb;
  vec3 sky = current(p, image, t, travel, failure);
  sky += streamers(ray,travel,speed,failure)*(1.-.69*sky);
  float rim = length(ray*vec2(.86,1.))/(1.+.093*travel);
  float bloom = (.47+.079*sin(t*1.74)+.21*smoothstep(.13,.86,speed)+.23*failure)
              / (1.+.000049*rim*rim);
  float flare = exp2(-abs(ray.y)/2.3-abs(ray.x)/(231.+148.*speed));
  sky += vec3(1.,.49,.13)*(bloom+.25*flare)*(1.-sky*.61);
  sky = observedGas(sky,frequencyRatio(beta,ray));
  if (curve > -24.) {
    // A single refracted front passes the camera, never a screen-wide
    // flash. The cold leading edge resolves into the hot gas behind it.
    sky = mix(outside,sky,(1.-smoothstep(-1.8,1.4,curve))*smoothstep(0.,9.,opening));
    float caustic = lens*exp2(-abs(curve)*3.6)*(.3+1.1*shape);
    float fringe = lens*exp2(-abs(curve-.6-shape)*4.)*.22;
    vec3 edge = mix(vec3(.94,.55,.31),vec3(.24,.5,1.),smoothstep(-1.1,.24,curve));
    sky += (edge*(fold*.55+caustic+fringe)+vec3(.48,.61,.86)*caustic)*(1.-sky*.84);
  }
  color = vec4(sky*(1.-.76*smoothstep(7.82,8.7,t)),1.);
}
`;
