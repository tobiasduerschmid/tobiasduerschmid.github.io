import { ringShapes } from './broken-world.mjs';
import { latticeNoise } from './orbit-noise.mjs';
import { starHere } from './fallen-light.mjs';

// The ring from close by, as a sheet of dust and countless small stones. What stands how
// densely at which distance from the planet is painted once along a line, and the stones
// once on a tile. The star does not move, so their long shadows are part of the tile.
// The boulders stand in ring-stones.mjs.

const level = Math.hypot(starHere[0], starHere[2]);
/** The way to the star along the ring. */
export const alongRing = [starHere[0]/level, starHere[2]/level];
const inner = 1.2, outer = 2.36;
/** A small moon has swept the wide gap clean. */
export const moon = { orbit:1.83, bearing:.11, size:.036 };

const head = `#version 300 es
precision highp float;
precision highp int;
out vec4 color;
uniform vec2 origin;
uniform vec2 unit;
${latticeNoise}
float noise(vec2 p) {
  vec4 n = lattice(floor(p));
  vec2 f = fract(p);
  f = f*f*(3.-2.*f);
  vec2 row = mix(n.xz,n.yw,f.x);
  return mix(row.x,row.y,f.y);
}`;

// X is how much matter there is, Y the shade of the dust.
const lanes = `${head}
const float time = 0.;
mat2 turn(float a) { float c = cos(a), s = sin(a); return mat2(c,s,-s,c); }
float band(float orbit, float from, float to, float blur) {
  return clamp((orbit-from)/blur+.5,0.,1.)-clamp((orbit-to)/blur+.5,0.,1.);
}
${ringShapes(false)}
// Moonlets far away press waves into the ring that get narrower on their way out.
float waves(float orbit, float from, float strength) {
  float on = orbit-from;
  return on < 0. ? 0. : strength*smoothstep(0.,.006,on)*exp(-on*17.)*sin(900.*on+9000.*on*on);
}
void main() {
  float at = (origin.x+gl_FragCoord.x*unit.x)*${(outer-inner).toFixed(3)}, orbit = ${inner.toFixed(3)}+at, blur = unit.x*${(outer-inner).toFixed(3)};
  float matter = ringLane(vec2(orbit,0.),max(blur,.0005));
  matter *= 1.+waves(orbit,1.415,.5)+waves(orbit,1.585,.55)+waves(orbit,1.925,.5)+waves(orbit,2.128,.45);
  float shade = ringShade(orbit,blur);
  color = vec4(matter/1.8,shade,0.,1.);
}`;

// The stones on their tile. Up the tile is towards the star. X is what light the shadows
// leave to the dust, Y where there is a stone, Z how much light it shows, W its shade.
const rubble = `${head}
vec4 wrapped(vec2 cell, float cells, float layer) { return lattice(mod(cell,cells)+layer*vec2(211.,97.)); }
void layer(vec2 at, float cells, float which, float crowd, inout vec4 seen, inout float tall) {
  vec2 q = at*cells, cell = floor(q);
  for (int y=-1;y<=5;y++) for (int x=-1;x<=1;x++) {
    vec2 place = cell+vec2(x,y);
    vec4 h = wrapped(place,cells,which);
    if (h.w > crowd) continue;
    vec2 d = q-place-.5-.92*(h.xy-.5);
    float size = .09+.33*h.z*h.z*h.z+.05*h.x, down = -d.y;
    // Its shadow gets narrower, because the star is wide.
    float reach = 9.*size, on = down/reach;
    if (on > 0. && on < 1.) {
      float wide = size*(1.-.8*on), soft = size*(.18+.5*on);
      seen.x *= 1.-.9*(1.-smoothstep(wide-soft,wide+soft,abs(d.x)))*(1.-on*on);
    }
    if (abs(float(y)) > 1.) continue;
    float a = atan(d.y,d.x), bumpy = size*(1.+.16*sin(2.*a+6.*h.x)+.11*sin(5.*a+9.*h.y)+.06*sin(11.*a+20.*h.z));
    float r = length(d)/bumpy, edge = 1.4*cells*unit.x/bumpy;
    float cover = 1.-smoothstep(1.-edge,1.+edge,r);
    if (cover <= 0.) continue;
    float up = sqrt(max(0.,1.-r*r)), height = size*up/cells;
    vec2 lean = d/bumpy+.35*(vec2(noise(q*13./size*.3),noise(q*13./size*.3+40.))-.5);
    // Light from ahead catches the far sides and runs along the tops.
    float day = clamp(1.05*lean.y+.24*up,0.,1.);
#ifdef FILM_DETAIL
    // A broken face of ice catches the low star. Bake its glint into the
    // tile so a distant point receives exactly the mean light of the chips.
    float facet = cos(floor(2.2*a+3.*h.w)*1.9+11.*h.x);
    float flank = smoothstep(-.17,.63,lean.y+.24*up+.20*facet);
    day = mix(day,flank*(.32+.52*up+.36*max(0.,facet)),.53);
    day += .22*smoothstep(.54,.96,r)*max(0.,lean.y);
#endif
    if (height < tall) cover *= .15;
    seen = mix(seen,vec4(seen.x,1.,day,h.y),cover);
    tall = max(tall,height*cover);
  }
}
void main() {
  vec2 at = origin+gl_FragCoord.xy*unit;
  vec4 seen = vec4(1.,0.,0.,.5);
  float tall = 0.;
  layer(at,9.,1.,.40,seen,tall);
  layer(at,23.,2.,.48,seen,tall);
  layer(at,57.,3.,.52,seen,tall);
  layer(at,141.,4.,.50,seen,tall);
  color = seen*vec4(1.,1.,seen.y,1.);
}`;

export const sheetPictures = ['ring-lanes', 'ring-rubble'];
/** What the sheet is painted from, for paintedPlates. */
export function sheetPlates(gl, compile, compact) {
  const size = [[compact ? 4096 : 8192, 1], compact ? [1024, 1024] : [2048, 2048]];
  return [lanes, rubble].map((shader, i) => ({ name:sheetPictures[i], painter:{ background:compile(gl, shader) }, size:size[i],
    corner:[0, 0], unit:size[i].map(texels => 1/texels), repeat:true }));
}

/** How much stands where in the ring. It needs the sampler ringLanes. */
export const ringPlaces = `
const float ringOuter = 2.34;
const vec2 ringStar = vec2(${alongRing.map(v => v.toFixed(5)).join(',')});
// The moon draws waves into the edges of its gap: outside behind itself, inside ahead.
float ruffled(vec2 place, float orbit) {
  float off = orbit-${moon.orbit.toFixed(3)}, near = exp(-abs(abs(off)-.055)/.030);
  if (near < .02) return orbit;
  float past = (atan(place.x,place.y)-${(Math.PI/2-moon.bearing).toFixed(4)})*sign(off)*${moon.orbit.toFixed(3)};
  // Long and gentle, and lower with every turn. Short ones would look like a torn edge.
  float on = smoothstep(0.,.16,past)*exp(-2.3*past);
  return orbit+.0070*near*on*sin(past*34.-22.*abs(off));
}
vec2 laneAt(float orbit, float blur) {
  if (abs(orbit-${((inner+outer)/2).toFixed(3)}) > ${((outer-inner)/2-.005).toFixed(3)}) return vec2(0.);
  float texel = ${(outer-inner).toFixed(3)}/float(textureSize(ringLanes,0).x);
  return textureLod(ringLanes,vec2((orbit-${inner.toFixed(3)})/${(outer-inner).toFixed(3)},.5),max(0.,log2(blur/texel))).rg*vec2(1.8,1.);
}`;

/** The ring where RAY meets its plane, as colour and cover. Needs ringLight, ringPlaces, the camera and sunlight. */
export const ringSheet = `
uniform sampler2D ringLanes;
uniform sampler2D ringRubble;
${ringPlaces}
vec4 ringAt(vec3 ray, float way, float pixel) {
  vec2 place = (from+way*ray).xz;
  float orbit = length(place);
  if (orbit < 1.21 || orbit > ringOuter) return vec4(0.);
  float slant = max(.012,abs(ray.y)), across = pixel*way;
  // A pixel covers far more of the ring along the view than across it.
  vec2 outward = place/orbit, view = normalize(ray.xz);
  float radial = across*mix(1.,1./slant,abs(dot(outward,view)));
  orbit = ruffled(place,orbit);
  vec2 lane = laneAt(orbit,radial);
  float matter = lane.x;
  if (matter < .0003) return vec4(0.);
  // Between the dense ringlets it is nearly empty, and black space shows.
  matter = 1.25*pow(matter/1.25,1.45);
  // Its footprint, for the pictures on the sheet.
  vec2 wide = across*vec2(view.y,-view.x), deep = across/slant*view;
  vec2 st = vec2(dot(place,vec2(ringStar.y,-ringStar.x)),dot(place,ringStar));
  vec2 sx = vec2(dot(wide,vec2(ringStar.y,-ringStar.x)),dot(wide,ringStar)), sy = vec2(dot(deep,vec2(ringStar.y,-ringStar.x)),dot(deep,ringStar));
  // Rubble gathers in long wisps that run around the planet.
  float along = atan(place.y,place.x);
  vec2 wisp = vec2(orbit*31.,along*1.3), wx = vec2(radial*31.,across*1.), wy = vec2(0.,across/slant*.7);
  float wisps = 1.2*textureGrad(clouds,wisp*vec2(2.1,1.7),wx*2.1,wy*1.7).r;
  matter *= mix(1.,.30+1.7*wisps,.6);
  // Veils of finer dust hover over the lanes and lie across them, as over Saturn. They take the light away
  // in wide, soft shadows that turn slowly around the planet.
  float around = (along+.010*time)*.15915;
  float veils = smoothstep(.10,.55,textureLod(clouds,vec2(around*8.+.12*orbit,orbit*.30+.15),4.).r)*.65+smoothstep(.10,.60,textureLod(clouds,vec2(around*22.-.20*orbit,orbit*.55+.6),4.).r)*.35;
  float crowd = clamp(.25+1.1*matter,0.,1.);
  vec4 large = textureGrad(ringRubble,st*11.3,sx*18.,sy*18.), small = textureGrad(ringRubble,st*53.7+.37,sx*86.,sy*86.);
  // Far away only their mean is left, or the tile would show as a weave.
  // Close by the long shadows of the stones would lie over all as a rough weave, so they are soft.
  float shade = mix(mix(.50,1.,large.x)*mix(.40,1.,small.x),.60,smoothstep(.0005,.0022,across/slant));
  vec3 light = vec3(starAt(vec3(place.x,0.,place.y))*passing(vec3(place.x,0.,place.y)));
  float ahead = max(0.,dot(ray,starWay));
  vec3 tint = ringTint(orbit,lane.y);
  // Fine dust glows when the star stands behind it. That makes a road of light.
  float a2 = ahead*ahead, a8 = a2*a2*a2*a2, a32 = a8*a8*a8*a8;
  float scatter = .075+.42*a2*ahead+.62*a8+1.9*a32+3.2*a32*a32*a32;
  vec3 day = vec3(4.4,3.55,2.65)*light;
  vec3 night = ringEmber(orbit)+vec3(.018,.025,.044);
  vec3 dust = mix(tint,vec3(1.,.76,.47),.5*a8)*(day*scatter*(.12+.88*shade)*mix(1.18,.40,veils)+night);
  // The thinnest ringlets are ice and shine through where the star stands behind them.
  float thin_ = smoothstep(.10,.32,matter)*smoothstep(.80,.42,matter);
  dust += vec3(1.9,1.12,.50)*light*thin_*(.16*a8+1.1*a32)*(1.-.6*veils);
  // The stones stand dark before the light, with a bright edge on the far side.
  vec3 stone = tint*mix(.45,1.05,small.w)*(.55+.45*small.x);
  vec3 lit = stone*(day*.50+night*.4), dark = stone*(day*.025+night*.8);
  float cover = 1.-exp(-matter*(.30+.22/max(.07,slant)));
  vec4 seen = vec4(dust*(.45+.55*min(matter,1.3)),.96*cover);
  for (int i=0;i<2;i++) {
    vec4 of = i == 0 ? large : small;
    float there = of.y*smoothstep(.05,.5,crowd)*smoothstep(0.,.035,lane.x);
    vec3 one = there > .001 ? mix(dark,lit,min(1.,of.z/max(of.y,.01)*(.35+.9*ahead))) : dark;
    seen.rgb = mix(seen.rgb,one,(i == 0 ? .44 : .72)*there);
    seen.a = max(seen.a,.96*there);
  }
#ifdef FILM_DETAIL
  if (filmDetail() > 0.) {
    // Streaks of dark material break up the bright lanes. Map them in
    // orbital coordinates so they bend with the ring. Both gradients are
    // in the ring plane, including the long footprint towards the horizon.
    vec2 tangent = vec2(-outward.y,outward.x);
    vec2 alongLane = tangent*2.864789/orbit+outward*4.1;
    vec2 curl = vec2(orbit*113.,along*2.864789+orbit*4.1);
    vec2 cx = vec2(dot(wide,outward)*113.,dot(wide,alongLane));
    vec2 cy = vec2(dot(deep,outward)*113.,dot(deep,alongLane));
    float folds = textureGrad(clouds,curl,cx,cy).r;
    float wake = (folds-.42)*(1.-smoothstep(.0018,.011,radial));
    seen.rgb *= 1.+.30*wake;
    // A layer of individual shards above the dust. Shadow, coverage and
    // scattered light are filtered together, even when a shard is edge-on.
    float visible = smoothstep(.00013,.00053,across)*(1.-smoothstep(.0011,.009,across/slant));
    if (visible > 0.) {
      vec4 chips = textureGrad(ringRubble,st*5.3+.17,sx*6.7,sy*6.7);
      float grains = visible*min(1.,1.7*matter)*smoothstep(.025,.33,lane.x);
      float shimmer = max(0.,chips.z-.20*chips.y);
      float occlusion = .27*(1.-chips.x)+.38*chips.y;
      vec3 frost = mix(tint,vec3(.81,.84,.94),.37*chips.w);
      vec3 shine = frost*(light*vec3(1.55,1.18,.77)*shimmer+night*.62*chips.y);
      seen.rgb += grains*(shine-seen.rgb*occlusion);
    }
  }
#endif
  return vec4(1.-exp(-1.32*seen.rgb),seen.a);
}`;
