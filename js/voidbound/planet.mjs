import { brokenWorld, nearWorld } from './broken-world.mjs';
import { filmDetail } from './film-detail.mjs';
import { orbitalWeather } from './orbital-weather.mjs';
import { latticeNoise } from './orbit-noise.mjs';
import { ringedAfar } from './ringed-afar.mjs';
import { skyChart } from './sky-chart.mjs';
import { shellLook } from './shell-picture.mjs';
import { bridgeExposure, rescueSun, sunlightShader } from './scene-sun.mjs';

// What lies outside the ship on her first orbit, for any window of any shot.
// A shader that includes this declares the uniforms time, resolution, count
// and compact, and the samplers basalt, clouds, nebula, cyclone, forms,
// crust and relief. COUNT is how far the collector has closed, from 0
// to 1; it sets the light of the star. COMPACT leaves out the fine grain of
// the clouds near the ship. The nebula is the picture space.webp, the last
// three are those of orbit-plates.mjs. All of it is as fine as the target it
// is drawn to, so draw it at the size of the screen.
//
//   vec3 outsideShip(vec3 ray)
//
// RAY is a unit direction from the ship: x to the right of the bridge, y up,
// z straight ahead. The result is ready for the screen.

// How far the light of the star spreads: in the glass of the window, and for a camera outside,
// before which there is no glass and nothing that could scatter the light.
const inWindow = 1, inSpace = .5;

// The ringed planet in the window: how large it is, how far its axis leans to the left, and how far
// its ring opens towards the ship, as sines. The last is the way of the star's light to it: to
// the right, along the axis and away from the ship. It comes more from the side than the star
// stands, for a wider crescent.
export const ringTilts = .287, ringOpens = .161;
const ringedSize = 86;
export const ringedLight = [.621, -.261, .739];

// What a camera outside needs that can leave the ship. BESIDE is its place by the ringed planet, or
// 0 while it is with the ship, SKYWARD takes a direction from there into this sky, and LIGHT is the
// way to the star there. NEARER is how much larger the star looks, and LEFT how far the green world
// has fallen back, in its radii.
const leaving = `
uniform vec3 beside;
uniform mat3 skyward;
uniform vec3 light;
uniform float nearer;
uniform vec3 left;
${ringedAfar}`;

// The light that spills out of the net of small mirrors, see cathedral-sheet.mjs: the edge of the world, the clouds and the sea before it catch it. Around it in empty space hangs only a trace of haze, for there is nothing that could shine.
const spilling = share => `
vec3 inTheSpill(vec3 seen, vec2 off, float depth) {
  float beyond = max(0.,length(off)-shellRadius*.94), left = ${share.toFixed(2)}*sunlight()*sunlight()*mix(1.,.10,count), low = max(0.,depth), aside = dot(off,vec2(.983,.184));
  vec3 haze = vec3(1.05,.48,.085)*exp(-beyond/30.)+vec3(.46,.175,.026)*exp(-beyond/160.);
  haze *= mix(.07,.55*exp(-low/90.),smoothstep(-6.,10.,depth));
  float lit = smoothstep(0.,12.,depth)*exp(-low/170.)*exp(-aside*aside/(2.*mix(150.,330.,smoothstep(0.,300.,low))*mix(150.,330.,smoothstep(0.,300.,low))));
  return 1.-(1.-min(vec3(1.),seen*(1.+left*lit*vec3(1.05,.62,.10))))*exp(-left*haze);
}`;

/**
 * The text of outsideShip. MISTED is how far the light of the star spreads, WORLD the ringed planet, and FREE says
 * that the camera can leave the ship. FARTHER is the text of moon-afar.mjs, for one that goes far away.
 */
const orbitViewWith = ({ misted, world = brokenWorld, free = false, farther = '', spills = 1 }) => `
${filmDetail}
const float misted = ${misted.toFixed(1)};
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
${skyChart}
${orbitalWeather}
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

// The world below is one shallow green ocean without land. Water absorbs the
// red of the light and fine rust in it the blue. Seen through the exposure
// these are #0E3B34, #1F6F5C, #5FB59A and, at night, #061C19.
const vec3 deepWater = vec3(.0492,.2293,.1987);
const vec3 openWater = vec3(.1129,.4979,.3899);
const vec3 bloomWater = vec3(.4061,1.0779,.8069);
const vec3 nightWater = vec3(.0171,.0837,.0743);
// The air is a thin blue edge. It must not tint the sea in front of us.
float airGlow(float depth) { return .6*exp(-abs(depth)*(depth > 0. ? .034 : .058)); }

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

// The frame of the bridge reaches this far to each side. Beyond it the sky goes on
// as a band around the ship, see frameAt.
const float frameTurn = .698, frameSlope = .8391;

// The old remnant that the star stands before is one picture, made ahead by
// scripts/voidbound-veil. It holds what lies from 60 degrees to port to 72 to
// starboard, and from 16 degrees below the level of the bridge to 40 above it.
vec3 remnant(vec2 p) {
  vec2 slope = (p-frame*.5)/lens;
  float over = abs(slope.x)-frameSlope;
  float turned = over < 0. ? atan(slope.x) : sign(slope.x)*(frameTurn+over/1.3541);
  float rise = over < 0. ? slope.y/sqrt(1.+slope.x*slope.x) : slope.y/1.3054;
  vec2 st = (degrees(vec2(turned,atan(rise)))+vec2(60.,16.))/vec2(132.,56.);
  // Behind the ship there is hardly any of it, and the sky is dark.
  return texture(nebula,1.-abs(1.-abs(st))).rgb*mix(1.,.16,smoothstep(1.35,1.95,abs(turned)));
}
// Perturb the direction of the camera, never the structure of the gas. Nearby
// fragments have independent parallax.
vec3 heavens(vec2 point, bool dusk) {
  vec2 p = point + vec2(9., -3.) * sin(time * .063);
  vec3 veil = remnant(p);
  float milky = dot(veil,vec3(.3,.5,.2));
  // Space is black. Only where the gas is dense does it shine out of the dark.
  vec3 sky = vec3(.0008,.0018,.0055)+.66*veil*smoothstep(.02,.66,veil+.35*milky);
  if (dusk) sky *= vec3(1.2,.73,.94);
  sky += stars(p, 9.,.45,.21) * (.16+.7*milky);
  sky += stars(p + 118., 27.,.79,.24)*.52;
  sky += stars(p + 636., 82.,1.37,.21)*.86;
  return sky;
}

// Whoever looks into a bright star sees the space around it black.
vec3 dazzled(vec2 offset) { return vec3(mix(${world === brokenWorld ? '.55' : '.16'},1.,smoothstep(70.,560.,length(offset))))${world === brokenWorld ? '*mix(vec3(1.42,.74,1.06),vec3(1.),smoothstep(120.,900.,length(offset)))' : ''}; }

// The ringed planet. Its axis leans towards the ship, and the rings lie in
// the plane across it. Lengths are in radii of the planet.
const float ringedSize = ${ringedSize.toFixed(1)};
const vec3 ringAxis = vec3(0.,.987,${ringOpens});

// The part of a band from FROM to TO that falls into a pixel as wide as BLUR.
float band(float orbit, float from, float to, float blur) {
  return clamp((orbit-from)/blur+.5,0.,1.)-clamp((orbit-to)/blur+.5,0.,1.);
}

${world}

// The disc of the planet under the light of the star and in the shadow of
// its ring. N is seen from the ship.
vec3 ringedBody(vec3 n, vec3 light, float pixel) {
  const vec3 aside = vec3(0.,-${ringOpens},.987);
  vec3 m = vec3(n.x,dot(n,ringAxis),dot(n,aside));
  vec3 star = vec3(light.x,dot(light,ringAxis),dot(light,aside));
  float through = -m.y/star.y, shade = 1.;
  // The star is wide, so the shadow of the ring is soft.
  if (through > 0.) shade = exp(-1.9*ringMatter((m+through*star).xz,max(.05,4.*pixel)));
  return brokenGround(m,star,shade);
}

// The ash of two volcanoes stands over the edge of the disc, tiny from here. Q is the place
// in radii of the planet. WAY is the way to the volcano, LEAN how the wind draws its cloud.
vec4 ashAfar(vec2 q, vec2 way, float lean) {
  vec2 off = vec2(dot(q,vec2(way.y,-way.x)),dot(q,way)-.995)/.105;
  if (off.y < -.2 || off.y > 1.5 || abs(off.x) > 1.4) return vec4(0.);
  float up = max(off.y,0.), aside = off.x-lean*up*up;
  float puffs = textureLod(clouds,off*.35+vec2(lean,-.004*time),3.).r-.4;
  vec2 cap = (off-vec2(.7*lean,.80))/vec2(.56,.42);
  float column = 1.-smoothstep(.0,.26+.34*up,abs(aside)+.22*puffs), cloud = smoothstep(1.3,.0,dot(cap,cap)+1.1*puffs);
  float thick = max(column*smoothstep(1.,.7,up),cloud)*smoothstep(-.05,.10,off.y);
  return vec4(vec3(.105,.080,.070)+vec3(.85,.17,.030)*exp(-3.6*up),.62*thick);
}

vec3 ringed(vec3 sky, vec2 p, vec2 sun) {
  vec2 centre = vec2(603. + 23.*sin(time*.041), 681.+9.*sin(time*.064));
  vec2 q = turn(-${ringTilts})*(p-centre)/ringedSize;
  float r = length(q);
  if (r > ringEnd) return sky;
  float pixel = frame.x/(resolution.x*ringedSize);
  vec3 light = normalize(vec3(turn(-${ringTilts})*(sun-centre),-519.));
  if (q.y > 0. && r < 1.24) {
    vec4 ash = ashAfar(q,vec2(-.707,.707),-.34)+ashAfar(q,vec2(.819,.574),.26);
    sky = mix(sky,ash.rgb,ash.a);
  }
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
    float blur = max(pixel,1.4*pixel*length(vec2(disk.x,disk.y*ringAxis.y/ringAxis.z))/orbit);
    vec2 turned = turn(.013*time)*vec2(disk.x,-disk.y);
    float matter = ringLane(vec2(disk.x,-disk.y),blur), along = atan(turned.y,turned.x);
    // Rubble gathers in long wisps that run around the planet.
    matter *= .72+.80*textureLod(clouds,vec2(9.*orbit,.8*along),max(0.,log2(blur*9.*float(textureSize(clouds,0).x)))).r;
    vec3 place = vec3(q,-disk.y*ringAxis.y);
    // The planet stands between the star and a part of the rings. The star is wide, so the
    // edge of this shadow gets softer the farther behind the planet it falls.
    float after = -dot(place,light), wide = .03+.10*max(0.,after);
    float open = after < 0. ? 1. : smoothstep(1.-wide,1.+wide,length(cross(place,light)));
    float cover = 1.-exp(-1.9*matter);
    // The star is behind the rings and shines through their dust. In the shadow the
    // lava below and the bright gas around still show the lanes.
    vec3 tint = ringTint(orbit,ringShade(orbit,blur));
    vec3 seen = tint*(vec3(1.42,1.15,.88)*(.42+.62*min(matter,1.15))*open*sunlight()+1.3*ringEmber(orbit)+vec3(.150,.140,.175));
    float before = q.y < 0. ? 1. : clamp((r-1.)/pixel+.5,0.,1.);
    sky = mix(sky,seen,.90*cover*before);
  }
  return sky;
}

// What covers the ground: X how much of it, Y the light of the star on that, times X,
// Z how strong the storm is here. FINE is the photograph of clouds, near enough to show
// its grain: X the grain itself, Y how it catches the light.
vec3 stormOver(vec3 sky, vec2 d, vec2 fine) {
  float radius = length(d);
  // It has drawn the clouds around it into its arms.
  sky.xy *= smoothstep(.62,1.5,radius);
  float storm = 1.-smoothstep(.62,1.06,radius);
  if (storm == 0.) return sky;
  mat2 wound = turn(.49-.032*time+.43*exp(-3.5*radius));
  float here = texture(cyclone,wound*d*.46+.5).r;
  float ahead = texture(cyclone,wound*(d+vec2(0.,.03))*.46+.5,1.).r, beyond = texture(cyclone,wound*(d+vec2(0.,.11))*.46+.5,2.5).r;
  float cover = smoothstep(.04,.60,here+.12*fine.x)*storm;
  // The arms rise like roofs towards the wall of the eye, and each shades the next.
  float light = .10+.86*here+1.15*(here-ahead)+.45*(here-beyond)+fine.y;
  // The wall falls steeply to the sea in the eye. The side before the star is dark.
  light *= 1.-.55*smoothstep(.13,.02,radius)*smoothstep(-.03,.05,d.y);
  return vec3(cover+(1.-cover)*sky.x,cover*clamp(light,.10,1.3)+(1.-cover)*sky.y,storm);
}

// The grain of the clouds near the ship, where the chart is coarser than the picture.
// Only what differs from its surroundings counts, so far away nothing is left of it.
vec2 cloudGrain(vec2 at, float near) {
  if (compact || near <= 0.) return vec2(0.);
  vec2 way = turn(.7)*at*.9, dx = 1.4*dFdx(way), dy = 1.4*dFdy(way);
  float here = textureGrad(clouds,way,dx,dy).r, around = textureGrad(clouds,way,9.*dx,9.*dy).r;
  float ahead = textureGrad(clouds,way+turn(.7)*vec2(0.,.012),dx,dy).r;
  return near*vec2(here-around,.55*(here-ahead));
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

// From the depths by way of open water to the bloom, as LEVEL goes from 0 to 1.
vec3 ocean(float level, float daylight) {
  vec3 water = mix(mix(deepWater,openWater,smoothstep(0.,.8,level)),bloomWater,.42*smoothstep(.42,1.,level));
  return mix(nightWater,water,smoothstep(0.,.75,daylight))*dayFill(daylight);
}

vec3 planet(vec2 p, vec2 ground, float depth, vec2 sun, bool dusk) {
  // From here on places are counted from the point below the ship.
  ground.y += dusk ? 20.09 : 14.55;
  vec2 drifted = ground-windDrift(time);
  vec4 chart = texture(forms,chartAt(drifted));
  vec2 fine = cloudGrain(drifted,1.-smoothstep(3.,7.,length(ground)));
  // The grain frays the edges and shades the tops. It neither adds nor takes cover.
  float cover = clamp(chart.r+3.*fine.x*chart.r*(1.-chart.r),0.,1.);
  vec3 sky = vec3(cover,max(0.,chart.g*1.3333*cover/max(chart.r,.02)+fine.y*cover),0.);
  sky = stormOver(sky,ground-(dusk ? vec2(-1.03,7.92) : vec2(.627,4.12)),fine);
#ifdef FILM_DETAIL
  if (filmDetail()>0.) cloudBanks(ground,drifted,chart,sky,chart.a);
#endif
  // By night the star on the horizon lights what lies below it.
  float low = halo(length((p-sun)*vec2(.55,1.))/95.);
  float daylight = dusk ? .026+.42*low*low : .05+.95*smoothstep(326.,1060.,p.x);
  float glint = abs(p.x-sun.x+.11*depth);
  float reflection = halo(glint/(27.+.28*depth))*exp(-.0057*depth);
  // Pale gold: a weak deep orange over green would look like mud.
  vec3 sunbeam = mix(vec3(1.3,.72,.34),vec3(1.8,1.08,.52),reflection)*sunlight();
  vec3 sea = ocean(chart.b,daylight);
  // Where the wind draws its lanes the waves are steeper and mirror more of the star.
  float lanes = .45+1.1*chart.b;
  sea += sunbeam*daylight*reflection*(.42*exp(-.012*depth)+.40*lanes);
#ifdef FILM_DETAIL
  if (filmDetail()>0.) sea = openSea(sea,drifted,chart,daylight,reflection,sunbeam);
#endif
  sea *= 1.-.55*chart.a*(1.-sky.z)*(.25+.75*daylight);
  // Clouds that the star does not reach have the light of the sky.
  vec3 shadow = mix(vec3(.036,.074,.108),vec3(.158,.268,.336),daylight);
  float light = sky.y/max(sky.x,.02);
  // The star stands low, so the tops that it reaches are bright and what lies behind them is deep in the shade.
  light *= mix(.62,1.10,smoothstep(.15,.95,light));
  shadow *= mix(1.,.80,daylight);
  // How near a place lies to the way towards the star. There one sees the clouds against the light.
  float before = halo(length((p-sun)*vec2(.62,1.))/430.)*daylight;
  // Where the day ends the light has come a long way through the air.
  vec3 peach = mix(vec3(1.36,1.05,.80),vec3(1.42,.66,.30),exp2(-5.*daylight));
  vec3 vapor = shadow*(.75+.5*light)*dayFill(daylight)+vec3(.2,.37,.48)*(.12+.45*light)*(1.-daylight);
  vapor += peach*daylight*(.88*light+.30*reflection*exp(-.012*depth))*sunlight();
  // Its gold lies on their tops, most where we look towards it, and their thin edges shine through.
  vapor *= mix(vec3(1.),vec3(1.16,1.,.76),clamp(light,0.,1.)*(.34+.66*before)*daylight);
  float thin_ = 4.*sky.x*(1.-sky.x);
  vapor += vec3(1.,.62,.26)*before*(.16*light+.42*thin_*thin_)*sunlight();
  vec3 surface = mix(sea,vapor,sky.x);
  surface += curtains(p,depth,dusk)*(1.-.6*sky.x);
  // The haze lies by the star. Nearer to us only the waves glint.
  surface += sunbeam*reflection*daylight*.62*exp(-.013*depth);
  // The longer the way through the air, the paler everything gets.
  float haze = exp2(-.042*depth)+.17*exp2(-.009*depth);
  return mix(surface,vec3(.067,.284,.636)*(.15+.85*daylight)*dayFill(daylight),haze*.9);
}

// The shell of plates around the star, from the pictures of cathedral-sheet.mjs: the lit inside
// of the half behind the star, which takes part in the exposure, and the dark plates before it.
const float shellRadius = 158.;
const float starRadius = 80.;
${shellLook}
vec2 gasChances(vec2 p) {
  uvec2 q = uvec2(ivec2(p));
  uint h = q.x*1597334677u+q.y*3812015801u;
  h ^= h>>16; h *= 2246822519u; h ^= h>>13;
  uint k = h*3266489917u;
  return vec2(h,k)*(1./4294967296.);
}
float gasNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f*f*(3.-2.*f);
  return mix(mix(gasChances(i).x,gasChances(i+vec2(1.,0.)).x,f.x),mix(gasChances(i+vec2(0.,1.)).x,gasChances(i+1.).x,f.x),f.y);
}
vec3 shell(vec3 sky, vec2 offset, float depth, bool rear) {
  vec4 seen = shellAt(turn(-.51)*offset/shellRadius,rear);
  if (seen.a == 0. || depth >= 0.) return sky;
  vec3 metal = seen.rgb/seen.a;
  if (rear) metal = -log(1.-min(metal,.98))*.55;
  return mix(sky,metal,seen.a*(1.-smoothstep(-13.,0.,depth)));
}

// Gas that hangs in loops over the edge of the star, held by its magnetic field.
vec3 prominences(vec2 way, float height) {
  float turned = 3.*atan(way.y,way.x), rise = height*19.;
  float foot = gasNoise(vec2(1.7*turned+4.,.03*time)), veil = gasNoise(vec2(9.*turned+2.*rise,rise-.12*time));
  float tall = .25+3.4*smoothstep(.62,.95,foot);
  return vec3(2.6,.72,.16)*smoothstep(tall,.15*tall,rise)*(.25+1.1*veil*veil)*smoothstep(.45,.80,foot);
}

vec3 dawn(vec2 offset, float depth) {
  float d = length(offset);
  float limb = max(d-starRadius,0.);
  vec3 glow = vec3(1.,.27,.059)*misted*(.10*halo(d/220.)+.32*halo(d/120.));
  glow += vec3(.91,.46,.121)*(.50*halo(limb/33.)+.30*halo(limb/6.));
  glow *= 1.-.84*smoothstep(0.,59.,depth);${world === brokenWorld ? '\n  // In empty space nothing scatters its light. Only the air of the world does.\n  glow *= mix(.13,1.,smoothstep(-10.,6.,depth));' : ''}
  // Only scattered light beyond the stellar limb responds to the shutter.
  glow *= mix(1.,sunlight(),smoothstep(starRadius,104.,d));
  if (d < starRadius+16. && depth < 14.) {
    vec2 place = turn(-.51)*offset/starRadius;
    float above = 1.-smoothstep(-8.,0.,depth);
    glow += prominences(place,limb/starRadius)*step(starRadius,d)*above;
    // Nothing of its face is seen through a plate.
    if (d > starRadius+.5 || shellAt(place*starRadius/shellRadius,false).a > .995) return glow;
    // Its living face comes with the picture of the shell, see star-gas.mjs. Until that is there it is an even disc.
    vec3 surface = vec3(2.1,1.05,.24)*mix(.45,1.,pow(max(0.,1.-dot(place,place)),.28));
    glow = mix(glow,surface,clamp(starRadius-d+.5,0.,1.)*above);
  }
  return glow;
}

// The place in the frame of the bridge where RAY passes. Beside the window
// the frame continues as a band around the ship.
vec2 frameAt(vec3 ray) {
  float turned = atan(ray.x,ray.z), over = abs(turned)-frameTurn;
  float rise = ray.y/max(.1,length(ray.xz));
  vec2 slope = over < 0. ? ray.xy/ray.z : vec2(sign(ray.x)*(frameSlope+1.3541*over),rise*1.3054);
  return frame*.5+lens*slope;
}

${free ? leaving : ''}
${farther}${spilling(spills)}
vec3 outsideShip(vec3 ray${free ? ', float pixel' : ''}) {
  vec2 p = frameAt(ray);
  vec2 sun = planetSun(0.,time);
  // A sphere of radius sqrt(1 - tangent²), whose limb crosses the frame below
  // the star and tilts with the horizon of the bridge.
  const float tangent = .144;
  vec3 forward = normalize(vec3(planetHorizon(0.,time)-frame*.5,lens));
  vec3 down = normalize(cross(vec3(1.,.187,0.),forward));
  vec3 east = cross(forward,down);
  float radius = sqrt(1.-tangent*tangent);
  vec3 center = forward*tangent+down*radius${free ? '-left' : ''};
  float reach = ${free ? 'sqrt(max(0.,dot(center,center)-radius*radius))' : 'tangent'};
  vec2 off = (p-sun)${free ? '/nearer' : ''}${farther ? '*afar;\n  vec2 near = sun+(p-sun)*afar' : ''};
  float projection = dot(ray,center);
  float depth = (projection-reach)*lens/max(.76,ray.z);
  vec3 rgb;
  if (depth > 0.) {
    float distance = projection-sqrt(max(0.,projection*projection-reach*reach));
    vec3 normal = (distance*ray-center)/radius;
    vec2 ground = vec2(dot(normal,east),dot(normal,forward))*100.;
    mat2 orbit = turn(.014*sin(.065*time));
    rgb = planet(p,orbit*ground,depth,sun,false);
  } else {
    rgb = heavens(p,false)*dazzled(off);
    ${free ? 'if (beside.z == 0.) ' : ''}rgb = ringed(rgb,${farther ? 'near' : 'p'},sun);
    if (length(off) > starRadius) rgb = shell(rgb,off,depth,true);
  }
  float lit = (.24+.76*smoothstep(117.,1010.,p.x))*sunlight();
  vec3 scattering = vec3(.038,.346,.87)*lit;
  float spread = airGlow(depth);
  float rim = exp(-abs(depth)*.21);
  rgb = mix(rgb,scattering,.81*rim)+scattering*(.76*spread+1.72*rim);
  rgb += vec3(.39,.94,1.)*lit*exp(-abs(depth)*.57);
  rgb += dawn(off,depth);
  vec3 exposed = inTheSpill(1.-exp(-rgb*1.32),off,depth);
  if (depth >= 0.) return exposed;
  exposed = shell(exposed,off,depth,false);
${farther ? '  if (beside.z == 0.) exposed = withMoon(exposed,near,frame.x/resolution.x*lens/focal*afar);\n' : ''}${free ? '  if (beside.z != 0.) exposed = mix(exposed,ringedFrom(exposed,beside,ray*skyward,light,pixel),1.-exp(.05*depth));\n' : ''}  return exposed;
}`;

export const orbitView = orbitViewWith({ misted:inWindow });
/** The same for a camera outside the ship, which may look in any direction. The shader declares the uniform focal, too. */
export const orbitAround = orbitViewWith({ misted:inSpace, free:true, spills:.14 });
/** The same with what is FARTHER away, see moon-afar.mjs. */
export const orbitFarther = farther => orbitViewWith({ misted:inSpace, free:true, farther });

/** The same with the ringed planet near by, see ringed-world.mjs. */
export const orbitPassing = orbitViewWith({ misted:inSpace, world:nearWorld, free:true });

const throughGlass = (view, ray) => `#version 300 es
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
uniform sampler2D forms;
uniform sampler2D crust;
uniform sampler2D relief;
uniform bool compact;
uniform float count;
${view}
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
    color = vec4(outsideShip(${ray}),alpha);
    return;
  }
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
  }
  float spread = airGlow(depth);
  const vec3 scattering = vec3(.11, .29, .76);
  float rim = exp(-abs(depth)*.21);
  rgb = mix(rgb,scattering,.81*rim);
  rgb += scattering * (.76*spread+1.72*rim);
  rgb += vec3(.39,.94,1.)*exp(-abs(depth)*.57);
  rgb += sunsetLight(p-sun, depth);
  color = vec4(1. - exp(-rgb * 1.32), alpha);
}
`;

const forward = 'normalize(vec3(p-frame*.5,lens))';
/** The view through the bridge glass. All geometry and weather live in the shader. */
export const planetShader = throughGlass(orbitView,forward);
/** The same for a ship that leaves her orbit, with what is FARTHER away. Hand it over with tellWay of orbit-view.mjs. */
export const planetLeaving = farther => throughGlass(`uniform float focal;
${orbitViewWith({ misted:inWindow, free:true, farther })}`,`${forward},frame.x/(resolution.x*lens)`);
