import { brokenWorld } from './broken-world.mjs';
import { latticeNoise } from './orbit-noise.mjs';
import { bridgeExposure, rescueSun, sunlightShader } from './scene-sun.mjs';

// What lies outside the ship on her first orbit, for any window of any shot.
// A shader that includes this declares the uniforms time, resolution, count
// and compact, and the samplers basalt, clouds, nebula, cyclone, collector,
// forms, crust and relief. COUNT is how far the collector has closed, from 0
// to 1; it sets the light of the star. COMPACT leaves out the long shadows of
// the clouds. The nebula is the picture that deep-space.mjs paints, the last
// three are those of orbit-plates.mjs. All of it is as fine as the target it
// is drawn to, so draw it at the size of the screen.
//
//   vec3 outsideShip(vec3 ray)
//
// RAY is a unit direction from the ship: x to the right of the bridge, y up,
// z straight ahead. The result is ready for the screen.
export const orbitView = `
${rescueSun}
const float lens = 1260.;
const vec2 frame = vec2(1600., 900.);
// The collector hides part of the star. Direct sunlight and light the
// sunlit planet reflects fall together; stars, nebula and aurora do not.
${sunlightShader}
// The day side's sky and sea are lit by the star, the night side is not.
float dayFill(float daylight) { return mix(1., sunlight(), daylight); }
mat2 turn(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, s, -s, c);
}

${latticeNoise}
float noise(vec2 p) {
  vec4 n = lattice(floor(p));
  vec2 f = fract(p);
  f = f * f * (3. - 2. * f);
  vec2 row = mix(n.xz, n.yw, f.x);
  return mix(row.x, row.y, f.y);
}

float turbulence(vec2 q) {
  float density = 0.;
  float amplitude = .51;
  for (int i = 0; i < 6; ++i) {
    density += amplitude * noise(q);
    q = mat2(1.62, 1.23, -1.23, 1.62) * q + vec2(19.1, 37.2);
    amplitude *= .502;
  }
  return density;
}

float halo(float r) { return 1. / (1. + r * r); }

vec3 stars(vec2 p, float spacing, float radius, float fraction) {
  vec2 tile = p / spacing;
  vec4 seeds = lattice(floor(tile));
  vec2 delta = (fract(tile) - .15 - .7 * seeds.xy) * spacing;
  float d = length(delta);
  float size = radius * (.5 + .6 * seeds.w);
  // A star is a point. It fills the same few pixels on every screen, and
  // only its light tells a large star from a small one.
  float width = (1.05 + .3 * seeds.w) * frame.x / resolution.x;
  float light = smoothstep(1. - fraction, 1., seeds.z);
  vec3 tint = mix(vec3(.43, .7, 1.), vec3(1., .82, .57), seeds.w);
  return tint * light * min(1.3, size / width) *
    (1.32 * exp(-d * d / (width * width)) + .12 * exp(-d * d / (9. * width * width)));
}

// A far-field radiance texture. Perturb the direction of the camera, never
// the structure of the nebula. Nearby fragments have independent parallax.
vec3 heavens(vec2 point, bool dusk) {
  vec2 p = point + vec2(9., -3.) * sin(time * .063);
  vec2 st = .5+(p - vec2(800.,658.))/vec2(1740.,631.);
  // The picture covers the view ahead. Farther round it runs back.
  vec3 dust = texture(nebula, 1.-abs(1.-mod(st,2.))).rgb;
  float milky = dot(dust,vec3(.24,.64,.12));
  vec3 sky = vec3(.003,.008,.026) + dust*(.56 + .23*milky);
  sky *= dusk ? vec3(1.2,.73,.94) : vec3(.86,1.,1.14);
  sky += stars(p, 9.,.45,.21) * (.14+.82*milky);
  sky += stars(p + 118., 27.,.79,.24)*.52;
  sky += stars(p + 636., 82.,1.37,.21)*.86;
  return sky;
}

// The ringed planet. Its axis leans towards the ship, and the rings lie in
// the plane across it. Lengths are in radii of the planet.
const float ringedSize = 86.;
const vec3 ringAxis = vec3(0.,.987,.161);

// The part of a band from FROM to TO that falls into a pixel as wide as BLUR.
float band(float orbit, float from, float to, float blur) {
  return clamp((orbit-from)/blur+.5,0.,1.)-clamp((orbit-to)/blur+.5,0.,1.);
}

${brokenWorld}

// The disc of the planet under the light of the star and in the shadow of
// its ring. N is seen from the ship.
vec3 ringedBody(vec3 n, vec3 light, float pixel) {
  const vec3 aside = vec3(0.,-.161,.987);
  vec3 m = vec3(n.x,dot(n,ringAxis),dot(n,aside));
  vec3 star = vec3(light.x,dot(light,ringAxis),dot(light,aside));
  float through = -m.y/star.y, shade = 1.;
  if (through > 0.) shade = exp(-1.7*ringMatter((m+through*star).xz,4.*pixel));
  return brokenGround(m,star,shade);
}

vec3 ringed(vec3 sky, vec2 p, vec2 sun) {
  vec2 centre = vec2(603. + 23.*sin(time*.041), 681.+9.*sin(time*.064));
  vec2 q = turn(-.287)*(p-centre)/ringedSize;
  float r = length(q);
  if (r > ringEnd) return sky;
  float pixel = frame.x/(resolution.x*ringedSize);
  vec3 light = normalize(vec3(turn(-.287)*(sun-centre),-519.));
  if (r < 1.+pixel) {
    vec3 n = vec3(q,sqrt(max(0.,1.-r*r)));
    if (r > 1.) n.xy /= r;
    sky = mix(sky,ringedBody(n,light,pixel),clamp((1.-r)/pixel+.5,0.,1.));
  }
  // Its air is a thin line of light around the side of the star.
  float edge = smoothstep(-.32,.64,dot(vec3(q/max(r,.01),0.),light));
  float height = r-1.;
  sky += vec3(.5,.36,.24)*edge*sunlight()*(height > 0. ? .8*exp(-60.*height)+.2*exp(-13.*height) : exp(38.*height));
  vec2 disk = vec2(q.x,q.y*ringAxis.y/ringAxis.z);
  float orbit = length(disk);
  if (orbit < ringEnd && (q.y < 0. || r > 1.-pixel)) {
    // A pixel covers more of the rings where they run away from us.
    float blur = 1.4*pixel*length(vec2(disk.x,disk.y*ringAxis.y/ringAxis.z))/orbit;
    float matter = ringMatter(vec2(disk.x,-disk.y),max(blur,pixel));
    vec3 place = vec3(q,-disk.y*ringAxis.y);
    // The planet stands between the star and a part of the rings.
    float open = max(smoothstep(.97,1.04,length(cross(place,light))),step(0.,dot(place,light)));
    float cover = 1.-exp(-1.9*matter);
    // The star is behind the rings. Thin parts let more of it through.
    vec3 seen = ringColour(orbit,matter)*mix(vec3(.05,.06,.085),vec3(1.),open)*sunlight();
    float behind = q.y < 0. ? 1. : clamp((r-1.)/pixel+.5,0.,1.);
    sky = mix(sky,seen,.8*cover*behind);
  }
  return sky;
}

// The large weather: banks, fronts and the storm, from pictures whose texels
// are many pixels wide near the ship. X is how much of the sky is covered,
// Y how strong the storm is here.
vec2 weather(vec2 ground, vec2 wind, bool dusk) {
  vec2 d = ground - (dusk ? vec2(-1.03,-12.17) : vec2(.627,-10.43));
  float radius = length(d);
  float storm = 1.-smoothstep(.39,1.05,radius);
  float bank = texture(clouds,wind*vec2(.31,.15),.9).r;
  float haze = texture(clouds,ground*vec2(.72,.44)-vec2(.003,.00093)*time,.6).r;
  float open = .87*bank+.34*haze;
  vec2 vortex = turn(.49-.032*time+.43*exp(-3.5*radius))*d;
  return vec2(mix(open,texture(cyclone,vortex*.46+.5).r,storm),storm);
}

// How high the clouds stand. SKY is the weather there, REGION its kind: X
// where the clouds form lanes, Y where the clear air is full of small ones.
float cloudHeight(vec2 wind, vec2 sky, vec2 region) {
  vec4 form = texture(forms,wind*.42,-.25), small = texture(forms,wind*1.13+.21);
  float heaps = mix(form.r,form.g,region.x);
  float body = smoothstep(0.,.9,sky.x);
  float bank = heaps*mix(.95,.55,body)+.42*small.r*(1.-.6*body)+1.25*body-.8;
  // Crumbs of cloud around the banks, and fields of them in clear air.
  float scattered = .95*small.r+.3*heaps-1.02+.5*region.y+.5*smoothstep(0.,.3,sky.x);
  float open = max(bank,scattered);
  if (sky.y == 0.) return open;
  // The arms of the storm are combed smooth, with small towers on them.
  float arms = 1.9*sky.x-.84+(.4*form.r+.6*small.g)*(1.-sky.x)+.2*small.r;
  return mix(open,arms,smoothstep(.02,.35,sky.y));
}

vec3 curtains(vec2 p, float depth, bool dusk) {
  float x = p.x * .012 + .21 * time;
  float ridge = 81. + 22. * sin(x * .59 + .47) + 44. * noise(vec2(x, time * .06));
  float height = depth - ridge;
  float vein = noise(vec2(14. * x, .16 * time));
  float pillars = .28 + .8 * vein * noise(vec2(x * 4., time * .34));
  float curtain = exp(-abs(height) * (height > 0. ? .31 : .052)) * pillars;
  curtain += .37 * halo(height / 5.) + .35 * pillars * halo((height + 29.) / 7.);
  float energy = dusk ? 1.32 : .62 * (1. - smoothstep(200., 920., p.x));
  return mix(vec3(.011, .99, .74), vec3(.27, .43, .9), smoothstep(3., 61., -height))
       * curtain * energy;
}

vec3 planet(vec2 p, vec2 ground, float depth, vec2 sun, bool dusk) {
  // The star stands on the horizon. Its light comes from there, low.
  vec2 light = normalize(vec2(.85*(sun.x-p.x)/330.,1.));
  vec2 wind = turn(.19)*(ground+vec2(.008,-.0009)*time), lightWind = turn(.19)*light;
  vec2 sky = weather(ground,wind,dusk);
  vec2 region = vec2(smoothstep(.1,.32,textureLod(clouds,wind*vec2(.09,.13)+.37,4.).r),
    smoothstep(.08,.4,textureLod(clouds,wind*vec2(.13,.11)+.71,4.).r));
  float near = cloudHeight(wind,sky,region);
  vec2 before = weather(ground+.02*light,wind+.008*lightWind,dusk);
  float ahead = cloudHeight(wind+.006*lightWind,before,region);
  float far = compact ? ahead : cloudHeight(wind+.03*lightWind,before,region);
  // An edge that is finer than a pixel stays soft, or it would flicker.
  vec2 wideX = dFdx(wind), wideY = dFdy(wind);
  float soft = min(.2,4.*sqrt(max(dot(wideX,wideX),dot(wideY,wideY))));
  float cover = smoothstep(-soft,.16+soft,near);
  // A side that faces the star is lit, a cloud farther ahead shades it.
  float lit = clamp(.42+2.9*(near-ahead),0.,1.25);
  float shade = smoothstep(.0,.5,max(far,ahead)-near);
  float daylight = dusk ? .026 : .05+.95*smoothstep(326.,1060.,p.x);
  float glint = abs(p.x-sun.x+.11*depth);
  float reflection = halo(glint/(27.+.28*depth))*exp(-.0057*depth);
  vec3 sunbeam = mix(vec3(1.4,.356,.097),vec3(1.76,.99,.55),reflection)*sunlight();
  vec2 drift = ground+vec2(.007,-.00091)*time;
  float shelf = texture(basalt,drift*vec2(.57,.29),3.).r;
  float shoal = .6*smoothstep(.3,.75,shelf);
  vec3 abyss = mix(vec3(.002,.009,.032),vec3(.005,.064,.218),daylight);
  vec3 sea = (abyss+vec3(.012,.158,.261)*shoal*(.46+.54*daylight))*dayFill(daylight);
  // Each wave is a small mirror, and only some of them face the star.
  float chop = texture(forms,drift*2.3+vec2(.011,.004)*time).a*texture(forms,drift.yx*1.7-vec2(.003,.009)*time).a;
  sea += sunbeam*daylight*reflection*(.1+3.6*chop);
  float high = smoothstep(.1,.9,near);
  // Thin ice far above, drawn out by its own wind.
  // It has no edge. Where it gets thin only its fibres are left.
  vec2 aloft = turn(-.33)*wind+vec2(.004,.001)*time;
  aloft.y += .5*textureLod(clouds,aloft*vec2(.07,.05),5.).r;
  float ice = 1.9*textureLod(clouds,aloft*vec2(.16,.13)+.13,4.7).r-.25;
  float fibre = .6*texture(forms,aloft*vec2(.31,.47)).b+.4*texture(forms,aloft*vec2(.83,1.37)+.4).b;
  float veil = .46*smoothstep(.15,1.35,ice+1.7*(fibre-.5))*(1.-.7*sky.y);
  vec3 shadow = mix(vec3(.023,.049,.137),vec3(.125,.251,.55),daylight);
  vec3 vapor = shadow*(.62+.95*high)*dayFill(daylight);
  vec3 peach = mix(vec3(1.3,.56,.26),vec3(1.45,.93,.68),high);
  vapor += peach*daylight*(.16*high+.95*lit+.36*reflection)*(1.-.75*shade)*sunlight();
  vapor += vec3(.124,.29,.55)*lit*(1.-daylight);
  vec3 surface = mix(sea*(1.-.6*shade),vapor,cover);
  surface = mix(surface,(shadow*.9+vec3(.62,.5,.5)*daylight)*dayFill(daylight),veil);
  surface += curtains(p,depth,dusk)*(1.-.6*cover);
  surface += sunbeam*reflection*daylight*.42;
  float haze = exp2(-.027*depth);
  return mix(surface,vec3(.067,.284,.636)*(.15+.85*daylight)*dayFill(daylight),haze*.94);
}

// Orthographic ray intersections with the two sides of an open shell.
// The inner faces on the far side catch direct sunlight. The near side
// presents dark backs, with warm light along their machined edges.
const float shellRadius = 158.;
const float plateTurn = .40;
const float starRadius = 80.;
vec3 shell(vec3 sky, vec2 offset, float depth, bool rear) {
  vec2 screen = turn(-.51)*offset/shellRadius;
  float r2 = dot(screen,screen);
  if (r2 >= 1. || depth >= 0.) return sky;
  float z = sqrt(1.-r2);
  vec3 n = vec3(screen,rear ? -z : z);
  n.yz = turn(-.23)*n.yz;
  // Equatorial gores are broad. Keep a polar opening instead of
  // converging into a fine, high-contrast pattern at the poles.
  float latitude = asin(n.y);
  float longitude = atan(n.x,n.z);
  vec2 tile = vec2(longitude*10./3.14159265,latitude*5.);
  float row = floor(tile.y);
  if (abs(row+.5)>5.5) return sky;
  tile.x += .5*mod(row,2.);
  float column = floor(tile.x);
  float index = column+10.;
  vec2 local = fract(tile);
  float series = cos(index*1.884956 + row*1.43);
  float variation = .5+.5*cos(index*4.39823 + row*2.13);
  // Both hemispheres turn through the same angle. The spherical
  // projection alone foreshortens each bank as it approaches the limb.
  // The turn is sized so the plates hide blocked × count of the disc.
  float angle = .37 + .055*series + plateTurn*count;
  float width = sin(angle);
  // Two vanes on each truss always leave some photosphere exposed.
  float ridge = 1.-abs(local.x*2.-1.);
  bool upper = local.y > ridge;
  float h = upper ? 1.-ridge : ridge;
  float v = upper ? 1.-local.y : local.y;
  float aa = clamp(42./(resolution.x*max(z,.12)),.009,.19);
  float edge = h*width-v;
  float leaf = smoothstep(.018-aa,.018+aa,edge);
  float brace = min(v,abs(local.y-ridge)*.53);
  float truss = 1.-smoothstep(.021-aa,.021+aa,brace);
  vec2 st = vec2(tile.x,row+(upper ? 1.-v/width : v/width));
  vec4 vane = texture(collector,st/vec2(7.,12.));
  float reflection = upper ? 1.-variation : variation;
  vec3 gold = vec3(1.,.51,.19);
  vec3 metal = vec3(.026,.034,.058) + vane.rgb*(.52+.62*reflection);
  metal += gold*(.04+.11*reflection)*cos(angle);
  metal += gold*halo((edge-.048)*56.)*(.09+.32*reflection);
  vec3 rib = vec3(.091,.057,.039)+gold*(.035+.20*variation);
  metal = mix(metal,rib,truss);
  if (rear) metal = metal*.82+gold*(.13+.34*variation)*(.3+.7*z);
  else metal += vec3(.25,.17,.10)*halo(length(offset)/86.);
  float opacity = max(leaf,truss)*(1.-smoothstep(-13.,0.,depth));
  return mix(sky,metal,opacity*smoothstep(.0,.105,z));
}

vec3 dawn(vec2 offset, float depth) {
  float d = length(offset);
  float limb = max(d-starRadius,0.);
  vec3 glow = vec3(1.,.27,.059)*(.16*halo(d/220.)+.37*halo(d/124.));
  glow += vec3(.91,.46,.121)*(.67*halo(limb/33.)+.35*halo(limb/6.));
  glow *= 1.-.84*smoothstep(0.,59.,depth);
  // Only scattered light beyond the stellar limb responds to the shutter.
  glow *= mix(1.,sunlight(),smoothstep(starRadius,104.,d));
  if (d < starRadius+1.) {
    float z = sqrt(max(0.,1.-d*d/(starRadius*starRadius)));
    float grain = turbulence(offset*.086+vec2(z-time*.012,0.));
    glow += vec3(2.14,1.68,1.15)*(.38+.52*z+grain*grain)
      *(1.-smoothstep(starRadius-1.,starRadius+1.,d));
  }
  return glow;
}

// The place in the frame of the bridge where RAY passes. Beside the window
// the frame continues as a band around the ship. Its length is three times
// the width of the nebula, so the two ends meet behind her.
vec2 frameAt(vec3 ray) {
  const float aside = .698, across = .8391;
  float turned = atan(ray.x,ray.z), over = abs(turned)-aside;
  float rise = ray.y/max(.1,length(ray.xz));
  vec2 slope = over < 0. ? ray.xy/ray.z : vec2(sign(ray.x)*(across+1.3541*over),rise*1.3054);
  return frame*.5+lens*slope;
}

vec3 outsideShip(vec3 ray) {
  vec2 p = frameAt(ray);
  vec2 sun = planetSun(0.,time);
  // A sphere of radius sqrt(1 - tangent²), whose limb crosses the frame below
  // the star and tilts with the horizon of the bridge.
  const float tangent = .144;
  vec3 forward = normalize(vec3(planetHorizon(0.,time)-frame*.5,lens));
  vec3 down = normalize(cross(vec3(1.,.187,0.),forward));
  vec3 east = cross(forward,down);
  float radius = sqrt(1.-tangent*tangent);
  vec3 center = forward*tangent+down*radius;
  float projection = dot(ray,center);
  float depth = (projection-tangent)*lens/max(.76,ray.z);
  vec3 rgb;
  if (depth > 0.) {
    float distance = projection-sqrt(max(0.,projection*projection-tangent*tangent));
    vec3 normal = (distance*ray-center)/radius;
    vec2 ground = vec2(dot(normal,east),dot(normal,forward))*100.;
    mat2 orbit = turn(.014*sin(.065*time));
    rgb = planet(p,orbit*ground,depth,sun,false);
  } else {
    rgb = heavens(p,false);
    rgb = ringed(rgb,p,sun);
    if (length(p-sun) > starRadius) rgb = shell(rgb,p-sun,depth,true);
  }
  float lit = (.24+.76*smoothstep(117.,1010.,p.x))*sunlight();
  vec3 scattering = vec3(.038,.346,.87)*lit;
  float spread = exp(-abs(depth)*(depth > 0. ? .014 : .058));
  float rim = exp(-abs(depth)*.21);
  rgb = mix(rgb,scattering,.81*rim)+scattering*(.76*spread+1.72*rim);
  rgb += vec3(.39,.94,1.)*lit*exp(-abs(depth)*.57);
  rgb += dawn(p-sun,depth);
  vec3 exposed = 1.-exp(-rgb*1.32);
  return depth < 0. ? shell(exposed,p-sun,depth,false) : exposed;
}`;

/** The view through the bridge glass. All geometry and weather live in the shader. */
export const planetShader = `#version 300 es
precision highp float;
precision highp int;
in vec2 uv;
out vec4 color;
uniform float time;
uniform float phase;
uniform vec2 resolution;
uniform sampler2D glass;
uniform sampler2D basalt;
uniform sampler2D clouds;
uniform sampler2D nebula;
uniform sampler2D cyclone;
uniform sampler2D collector;
uniform sampler2D forms;
uniform sampler2D crust;
uniform sampler2D relief;
uniform bool compact;
uniform float count;
${orbitView}
vec3 sunsetLight(vec2 offset, float depth) {
  float d = length(offset);
  float r = 46.;
  float visible = 1. - smoothstep(0., 4., depth);
  float angle = atan(offset.y, offset.x);
  float shafts = noise(vec2(17. * angle, .12 * time));
  float glare = pow(max(0., shafts), 3.) * exp(-.012 * d) * .72;
  float streak = halo((offset.y - .18 * offset.x) / 2.2) * halo(offset.x / 174.);
  vec3 hot = vec3(1., .20, .075);
  float rim = 1. - smoothstep(r - 1.5, r + 1.5, d);
  vec3 light = hot * (.77 * halo(d / 85.) + 1.34 * glare * visible);
  light += (vec3(1., .82, .52) * streak + hot * 2.4 * halo(d / 35.));
  if (d < r + 2.) {
    vec2 q = offset / r;
    float z = sqrt(max(0., 1. - dot(q, q)));
    float granules = turbulence(7.4 * q + vec2(z - .15 * time, 0.));
    light += visible * rim * vec3(3.3, 1.84, .52) * (.23 + 3.9 * granules * granules);
  } else light += visible * rim * vec3(3., 2.7, 1.78);
  return light * mix(.031, 1., visible);
}

void main() {
  float alpha = phase == 3. ? 1. : texture(glass, uv).a;
  if (alpha == 0.) {
    color = vec4(0.);
    return;
  }
  vec2 p = uv * frame;
  if (phase < .5) {
    // In orbit the view creeps past the window. The still picture of the
    // bridge shows the moment when it lies exactly behind the frame.
    p -= vec2(13.,2.6)*sin(.09*(time-${bridgeExposure}));
    color = vec4(outsideShip(normalize(vec3(p-frame*.5,lens))),alpha);
    return;
  }
  bool orders = phase == 2.;
  vec2 horizon = planetHorizon(phase,time);
  vec2 sun = planetSun(phase,time);
  // The camera sits just above a sphere of radius sqrt(1 - tangent²).
  // Aim its tangent at the sunrise and tilt it along the bridge's horizon.
  vec3 ray = normalize(vec3(p - frame * .5, lens));
  vec3 forward = normalize(vec3(horizon - frame * .5, lens));
  vec3 down = normalize(cross(vec3(1., .12, 0.), forward));
  vec3 east = cross(forward, down);
  const float tangent = .197;
  float radius = sqrt(1. - tangent * tangent);
  vec3 center = forward * tangent + down * radius;
  float projection = dot(ray, center);
  float depth = (projection - tangent) * lens / ray.z;
  vec3 rgb;
  if (depth > 0.) {
    float distance = projection - sqrt(max(0., projection * projection - tangent * tangent));
    vec3 normal = (distance * ray - center) / radius;
    vec2 ground = vec2(dot(normal, east), dot(normal, forward)) * 100.;
    ground = turn(.014 * sin(.065 * time)) * ground;
    rgb = planet(p, ground, depth, sun, true);
  } else {
    rgb = heavens(p, true);
    if (orders) rgb = ringed(rgb, p, sun);
  }
  float spread = exp(-abs(depth) * (depth > 0. ? .014 : .058));
  const vec3 scattering = vec3(.11, .29, .76);
  float rim = exp(-abs(depth)*.21);
  rgb = mix(rgb,scattering,.81*rim);
  rgb += scattering * (.76*spread+1.72*rim);
  rgb += vec3(.39,.94,1.)*exp(-abs(depth)*.57);
  rgb += sunsetLight(p-sun, depth);
  if (orders) rgb *= vec3(.54, .8, .97);
  color = vec4(1. - exp(-rgb * 1.32), alpha);
}
`;
