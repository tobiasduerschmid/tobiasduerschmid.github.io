import { jumpCamera } from './departure.mjs';
import { driveBubble } from './drive-bubble.mjs';
import { driveClock } from './jump-drive.mjs';
import { noiseShader } from './night-noise.mjs';
import { passageCourse, passageWalls } from './passage.mjs';
import { starPoint } from './star-points.mjs';

// The sky of the jump: ordinary space, the opening, the passage behind it and
// the foreign star at its end.
export const jumpShader = `#version 300 es
precision highp float;
precision highp int;
in vec2 uv;
out vec4 color;
uniform sampler2D plate;
uniform vec2 resolution;
uniform float time;
uniform sampler2D clouds;
uniform sampler2D net;

${jumpCamera}
${passageCourse}
${passageWalls}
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

${driveClock}
${driveBubble}

${noiseShader}
${starPoint}
// At most one star in each cell of a grid; SPARSE is the share of empty ones.
// In space filled evenly, stars half as bright are almost three times as
// common, so most are faint. PIXEL is the size of a pixel of the screen where
// the light comes from.
vec3 starsApart(vec2 p, float spacing, float faintest, float sparse, float pixel) {
  vec2 cell = floor(p/spacing);
  vec2 place = chance(ivec2(cell)+int(spacing)*131), nature = chance(ivec2(cell)+int(spacing)*131+7919);
  float rank = (nature.x-sparse)/(1.-sparse);
  if (rank < 0.) return vec3(0.);
  float light = faintest*pow(1.-.99*rank,-.667);
  float width = starSpot*pixel;
  // The cell must hold the whole spot.
  vec2 d = p-(cell+.3+.4*place)*spacing;
  float glare = .10*smoothstep(.5,1.,light)*starPoint(d,2.8*width);
  vec3 tint = mix(vec3(.62,.79,1.),vec3(1.,.80,.58),smoothstep(.45,1.,nature.y));
  return tint*light*(starPoint(d,width)+glare);
}

// The star ahead after the jump: a small hard disc. Its glare falls off
// steeply and leaves the sky around it black.
vec3 foreignStar(vec2 ray) {
  float r = length(ray);
  float disc = 1.-smoothstep(5.5,7.5,r);
  float corona = 1./(1.+pow(r/14.,2.2));
  float scatter = exp2(-r/34.);
  float streak = exp2(-abs(ray.y)/1.3-abs(ray.x)/92.);
  return vec3(1.,.97,.90)*2.*disc+vec3(1.,.66,.34)*(1.3*corona+.26*scatter)+vec3(1.,.80,.56)*.4*streak;
}

// A quiet field of distant stars in the same direction as the nose.
// The stars that fly by in the passage are separate, see jump-debris.mjs.
// CROWDED tells how much more of the sky one pixel shows at speed.
vec3 normalSky(vec2 p, vec2 ray, float crowded, float timeInShot) {
  // A different star field emerges behind the receding boundary.
  bool arriving = timeInShot >= collapseAt;
  if (arriving) p += vec2(914.,-268.);
  p -= skyTurn(timeInShot)*vec2(1.,-1.);
  vec2 q = rotate(.28)*p;
  q.y -= 422.;
  float band = exp2(-abs(q.y)/116.);
  float haze = cloud(q/173.);
  float gas = cloud(q/53.+haze*3.);
  float dust = textureLod(clouds,p/525.+gas*.036,1.3).r;
  float light = band*pow(.27+haze*.61+gas*.36+dust*.34,3.);
  vec3 sky = vec3(.007,.015,.036)+light*mix(vec3(.13,.06,.16),vec3(.042,.14,.23),haze);
  float pixel = crowded*1672./resolution.x;
  // They gather towards the band of the galaxy, and in loose groups.
  float empty = clamp(1.-.95*haze-.35*band,.05,.82);
  vec3 points = starsApart(q,11.,.052,empty,pixel)+starsApart(rotate(.9)*q,31.,.11,.32,pixel)
    +starsApart(rotate(2.1)*q,103.,.34,.34,pixel);
  sky += points*(.72+.28*band)/crowded;
  if (timeInShot < contact) return sky;
  float charge = fieldLight(timeInShot);
  if (arriving) return sky+foreignStar(ray);
  float halo = 13.+charge*45.;
  sky += charge*vec3(.36,.58,1.)*.6/(1.+dot(ray,ray)/(halo*halo));
  sky += charge*vec3(.86,.93,1.)*(exp2(-length(ray)*.16)+.45*exp2(-abs(ray.y)/2.-abs(ray.x)/153.));
  return sky;
}

void main() {
  float t = time;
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
    outside = normalSky(p+ray*(scale-1.-.24*fold),ray,scale,t);
  }
  if (curve > 24. || opening == 0.) {
    color = vec4(outside*(1.-.76*smoothstep(3.2,4.4,sinceHit(t))),1.);
    return;
  }
  ray *= 1.-.14*fold;
  float strain = tension(t);
  BentLight bent = bentLight(p,t);
  vec3 gas = passage(ray+bent.shift,bent.squeeze,t);
  vec3 sky = gas*(1.-bent.shade)+brightThread(bent,gas,strain);
  float r = length(ray*vec2(.9,1.));
  float knot = 1./(1.+pow(r/(26.+18.*strain),2.));
  sky += vec3(.72,.88,1.1)*(1.1*knot+.5*exp2(-r/(70.+40.*strain)))*(.8+.35*strain);
  // Bright clouds stay below the engines and the lit hull.
  sky = 1.1*sky/(1.+.8*sky);
  if (curve > -24.) {
    // A single refracted front passes the camera, never a screen-wide
    // flash. The gold of the drive stands in its edge. Behind it the gold fades
    // into the colours of the passage.
    sky = mix(outside,sky,(1.-smoothstep(-1.8,1.4,curve))*smoothstep(0.,9.,opening));
    float caustic = lens*exp2(-abs(curve)*3.6)*(.3+1.1*shape);
    float fringe = lens*exp2(-abs(curve-.6-shape)*4.)*.22;
    bool leaving = t >= collapseAt;
    float wake = exp2((leaving ? .8 : .21)*min(0.,curve))*smoothstep(0.,9.,opening);
    float lit = dot(sky,vec3(.3,.5,.2));
    sky = mix(sky,gold*(1.35*lit+.05),.72*wake*smoothstep(1.4,-1.8,curve));
    vec3 edge = mix(vec3(.42,.46,1.),gold,smoothstep(-1.5,-.1,curve));
    sky += (edge*(fold*.55+caustic+fringe)+paleGold*.6*caustic)*(1.-sky*.84);
  }
  color = vec4(sky*(1.-.76*smoothstep(3.2,4.4,sinceHit(t))),1.);
}
`;
