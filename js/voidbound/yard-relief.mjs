import { yardSpace } from './yard-space.mjs';

// The shape of the lunar ground, as shader source. Heights point up and are
// measured in station units. Distances d run from the lens into the picture.
export const basins = [
  // x, d, radius, freshness
  [286,1062,186,.12], [534,1071,48,.3], [86,923,42,.55], [-84,987,61,.15],
  [139,749,93,.08], [-212,877,103,.2], [-382,1335,97,.1], [84,1090,21,.8],
  [430,947,39,.35], [194,917,23,.25], [361,854,16,.9], [-12,829,21,.5],
];

// One map holds the ground from the lens to the last peak. Its columns fan
// out with the view and its rows widen with distance, so a texel covers
// about the same part of the picture near and far.
export const reliefMap = `
const float mapNear = 455., mapDepth = 2.1948, mapFan = 1.46;
vec2 groundAt(vec2 st) {
  float d = mapNear*exp(mapDepth*st.y);
  return vec2((st.x-.5)*mapFan*d,d);
}
vec2 mapAt(vec2 p) {
  return vec2(p.x/(mapFan*p.y)+.5,log(p.y/mapNear)/mapDepth);
}
// 1 where the peaks stand behind the dock.
float mountains(float d) {
  return smoothstep(2140.,3047.,d)*(1.-smoothstep(3483.,4170.,d));
}
// A height takes the red, green and blue bytes of an ordinary texture.
// Every device can draw into one, and no filter may blend it.
vec4 packHeight(float h) {
  uint v = uint(clamp((h+512.)/1024.,0.,1.)*16777215.);
  return vec4(v>>16u,(v>>8u)&255u,v&255u,255u)/255.;
}
float unpackHeight(vec4 texel) {
  return dot(floor(texel.rgb*255.+.5),vec3(65536.,256.,1.))*(1024./16777215.)-512.;
}`;

export const reliefHash = `
vec4 lot(ivec2 cell,int salt) {
  uvec4 v = uvec4(cell,salt,cell.x^salt)*1664525u+1013904223u;
  v += v.yzxy*v.wxyz;
  v ^= v>>16u;
  v += v.yzxy*v.wxyz;
  return vec4(v>>8u)/16777216.;
}
// Boulders lie one to a cell and mostly alone. x, d, radius, turn.
const float boulderCell = 46.;
vec4 boulder(ivec2 cell) {
  vec4 l = lot(cell,71);
  float r = l.w<.34 ? 1.5+4.6*pow(l.z,5.) : 0.;
#ifdef FILM_DETAIL
  // Broken blocks along the near lip of the escarpment. Both the solid
  // stones and the survey that casts their shadows use the same radius.
  float nearRim = 1.-smoothstep(14.,24.,float(cell.y));
  r *= 1.+1.43*nearRim*smoothstep(.3,.98,l.z);
#endif
  return vec4((vec2(cell)+.15+.7*l.xy)*boulderCell,r,6.2832*fract(l.z*37.));
}
// Smaller stones: half an ellipsoid above the soil. x, d, radius, width over depth.
const float pebbleCell = 9., pebbleRise = .66;
vec4 pebble(ivec2 cell,float texel) {
  vec4 l = lot(cell,72);
  float r = .28+1.1*pow(l.z,4.);
  // A stone finer than the map would only leave a speck.
  if (l.w>.13 || r<.8*texel) r = 0.;
  return vec4((vec2(cell)+.2+.6*l.xy)*pebbleCell,r,.85+.6*fract(l.z*53.));
}`;

export const relief = `
${reliefMap}
${reliefHash}
float swell(vec2 p,float size,int salt) {
  p /= size;
  vec2 f = fract(p);
  ivec2 c = ivec2(floor(p));
  f = f*f*f*(f*(f*6.-15.)+10.);
  float near = mix(lot(c,salt).x,lot(c+ivec2(1,0),salt).x,f.x);
  float far = mix(lot(c+ivec2(0,1),salt).x,lot(c+ivec2(1,1),salt).x,f.x);
  return 2.*mix(near,far,f.y)-1.;
}
// Impacts wear down with age. A young bowl is deep and has a sharp rim, an
// old one is a shallow dish. q is the distance from the middle in radii.
float impact(float q,float r,float fresh) {
  if (q>2.4) return 0.;
  float inside = max(0.,1.-q*q);
  float bowl = mix(.062,.31,fresh)*pow(inside,mix(1.9,1.1,fresh));
  float w = (q-1.)/(q<1. ? mix(.34,.16,fresh) : mix(.5,.34,fresh));
  return r*(mix(.014,.075,fresh)*exp(-w*w)-bowl);
}
float pits(vec2 p,float size,int salt) {
  ivec2 c = ivec2(floor(p/size));
  float h = 0.;
  for (int j=-1;j<=1;j++) for (int i=-1;i<=1;i++) {
    ivec2 cell = c+ivec2(i,j);
    vec4 l = lot(cell,salt);
    if (l.w>.72) continue;
    // Most are old. The product of two draws leaves few young ones.
    float r = size*mix(.09,.3,l.z*l.z);
    float fresh = pow(l.w/.72,5.);
    h += impact(length(p-(vec2(cell)+l.xy)*size)/r,r,fresh);
  }
  return h;
}
// Everything large enough to hide the ground behind it.
float landform(vec2 p) {
  float x = p.x, d = p.y;
  float broad = swell(p,109.,1)+.5*swell(p,53.,2);
  float ridge = mountains(d);
  float massif = swell(p,435.,3)+.5*swell(p,216.,4);
  float peaks = 176.+92.*massif+17.*broad+66.*min(1.,abs(x)/870.);
  float fore = 1.-smoothstep(641.,846.,d)+smoothstep(199.,436.,-x)*(1.-smoothstep(1063.,1431.,d));
  float open = 1.-smoothstep(1139.,1377.,d);
  float h = -198.+fore*(20.+4.*broad)+ridge*(peaks+7.*swell(p,97.,5)+3.4*swell(p,41.,6))+open*2.2*broad;
  h += (open+ridge)*pits(p,157.,11);
  h += (.25+.75*max(open,ridge))*pits(p,71.,12);
  ${basins.map(([x,d,r,fresh]) =>
    `h += impact(length(p-vec2(${x}.,${d}.))/${r}.,${r}.,${fresh.toFixed(2)});`).join('\n  ')}
  return h;
}
// Soil that only the light reveals. A feature fades out before the texels
// of the map (measured along d) get too coarse to hold its shape.
float soil(vec2 p,float texel) {
  float h = 0.;
  const float cells[4] = float[4](33.,15.3,7.1,3.3);
  for (int i=0;i<4;i++) h += smoothstep(3.,9.,cells[i]/texel)*pits(p,cells[i],21+i);
  // Knolls along the peaks. The Sun reaches over a crest and finds some of them.
  h += mountains(p.y)*(2.6*swell(p,31.,35)+1.1*swell(p,17.,36));
  h += .42*swell(p,23.,31)*smoothstep(3.,8.,23./texel);
  h += .17*swell(p,8.7,32)*smoothstep(3.,8.,8.7/texel);
  h += .085*swell(p,3.1,33)*smoothstep(2.,5.,3.1/texel);
  h += .042*swell(p,1.3,34)*smoothstep(1.,3.,1.3/texel);
  return h;
}
// Buried stones. The ground around a boulder also takes its dome from here,
// so that the shadow starts at the foot of the modeled rock.
float stones(vec2 p,float texel) {
  float h = 0.;
  ivec2 c = ivec2(floor(p/boulderCell));
  for (int j=-1;j<=1;j++) for (int i=-1;i<=1;i++) {
    vec4 b = boulder(c+ivec2(i,j));
    if (b.z>0.) h = max(h,.74*b.z*sqrt(max(0.,1.-dot(p-b.xy,p-b.xy)/(b.z*b.z))));
  }
  vec4 b = pebble(ivec2(floor(p/pebbleCell)),texel);
  if (b.z>0.) {
    vec2 q = (p-b.xy)/(b.z*vec2(b.w,1.));
    h = max(h,pebbleRise*b.z*sqrt(max(0.,1.-dot(q,q))));
  }
  return h;
}`;

export const reliefFragment = `#version 300 es
precision highp float;
precision highp int;
in vec2 uv;
out vec4 color;
uniform vec2 resolution;
uniform bool meshOnly;
${relief}
void main() {
  if (meshOnly) {
    // The outer texels sit on the edges of the map, one for each vertex.
    color = packHeight(landform(groundAt((gl_FragCoord.xy-.5)/(resolution-1.))));
    return;
  }
  vec2 p = groundAt(uv);
  float texel = p.y*mapDepth/resolution.y;
  color = packHeight(landform(p)+soil(p,texel)+stones(p,texel));
}`;

// The light that reaches soil and stones: the Sun, the lamps along the dock,
// and what the sky and the sunlit plain send back.
export const moonlight = `
const float dustTint = .55;
float lampsAt(vec3 point) {
  float apron = smoothstep(-276.,-38.,point.z)*(1.-smoothstep(12.,244.,point.z));
  return apron*(.17+.72*max(exp2(-abs(point.x+132.)*.018),exp2(-abs(point.x-332.)*.018)));
}
// Dust lies on a stone and its rough top catches the low Sun well before a
// smooth ball would. The front stays dark.
vec3 dusted(vec3 n) { return normalize(n+vec3(-.1,-.5,-.36)); }
vec3 regolith(vec3 n,vec3 view,float sun,float lamps,float open) {
  // Dust scatters light out of its depth. It does not follow Lambert, and a
  // plain under a low Sun stays bright.
  float incidence = max(0.,dot(n,yardLight()));
  float diffuse = incidence/(incidence+max(.09,dot(n,view)));
  vec3 fill = vec3(.072,.083,.11)*(.55-.45*n.y);
  // Slopes that face the lens look back over a sunlit plain.
  fill += vec3(.3,.285,.265)*max(0.,n.z)*max(0.,n.z+.25*n.x);
  // The lamps hang behind the stones, but their glow comes from all along the dock.
  vec3 glow = vec3(1.,.52,.19)*lamps*max(.7,1.-1.6*n.z);
#ifdef FILM_DETAIL
  // The lowest grazing light brings out a warm scattering fringe along
  // the ridge. Shadowed dust sees the cool Earth and the local lamps.
  float fringe = 1.-smoothstep(.02,.40,dot(n,view));
  vec3 direct = mix(vec3(1.07,.939,.843),vec3(1.27,.924,.692),fringe);
  return fill*open+glow+direct*diffuse*sun*1.5;
#else
  return fill*open+glow+vec3(1.,.957,.903)*diffuse*sun*1.5;
#endif
}`;

// Sun and camera direction stay the same for the whole shot, apart from a
// few steps of the dolly. Work the light out once for every spot of the
// ground. The result can be averaged like paint, however many bumps and
// shadows share a pixel. Shading the bumps in each frame cannot do that.
export const groundLight = `#version 300 es
precision highp float;
precision highp int;
in vec2 uv;
out vec4 color;
uniform sampler2D heights;
uniform highp sampler2DShadow shadowMap;
${reliefMap}
${reliefHash}
${yardSpace}
${moonlight}
float heightAt(ivec2 at) {
  return unpackHeight(texelFetch(heights,clamp(at,ivec2(0),textureSize(heights,0)-1),0));
}
// The highest thing on the way to the Sun decides how much of the disc shows.
float overRelief(vec2 p,float h,vec3 light,float texel,float jitter) {
  vec2 toward = vec2(light.x,-light.z);
  float rise = -light.y/length(toward);
  toward = normalize(toward);
  vec2 size = vec2(textureSize(heights,0));
  float horizon = -1.;
  float s = texel*(1.3+.4*jitter);
  for (int i=0;i<76;i++) {
    vec2 q = p+s*toward;
    vec2 st = mapAt(q);
    if (st.y>=1. || horizon>rise+.0085) break;
    horizon = max(horizon,(heightAt(ivec2(st*size))-h)/s);
    s += max(texel,s*.105);
  }
  return smoothstep(-.0085,.0085,rise-horizon);
}
// Dock and ship stand far from where their shadows fall. The width of the
// Sun has blurred the edges by then.
float pastDock(vec3 point,float turn) {
  vec3 p = .5+.5*lightSpace(point);
  p.z -= .0004;
  float sum = 0.;
  float radius = 2.6;
#ifdef FILM_DETAIL
  // The same angular solar radius as the visible disc. Near the foot of
  // a gantry its shadow is much crisper than on the distant foreground.
  radius = clamp(.00465*(point.z+116.),1.25,5.);
#endif
  for (int i=0;i<24;i++) {
    float a = 2.39996*float(i)+turn;
    vec2 disc = sqrt((float(i)+.5)/24.)*vec2(cos(a),sin(a));
    sum += texture(shadowMap,p+vec3(radius*disc/vec2(3360.,1540.),0.));
  }
  return sum/24.;
}
// A stone also stands in the way of the lamps, which hang low over the dock.
float overStones(vec2 p,float h,float texel) {
  vec2 size = vec2(textureSize(heights,0));
  float horizon = -1.;
  for (int i=2;i<9;i++) {
    float s = float(i)*max(texel,1.4);
    horizon = max(horizon,(heightAt(ivec2(mapAt(p+vec2(0.,s))*size))-h)/s);
  }
  return 1.-.6*smoothstep(.12,.42,horizon);
}
// The mesh is flat where a pebble lies. Seen from the lens, a stone covers the
// soil behind it: find the stone on the way from this spot to the lens and
// return where the look lands on it, relative to the spot. w is 0 without one.
vec4 pebbleInView(vec2 p,vec3 view,float texel,out vec3 normal) {
  vec4 hit = vec4(0.);
  ivec2 c = ivec2(floor(p/pebbleCell));
  for (int j=-1;j<=1;j++) for (int i=-1;i<=1;i++) {
    vec4 b = pebble(c+ivec2(i,j),texel);
    if (b.z==0.) continue;
    vec3 radii = b.z*vec3(b.w,pebbleRise,1.);
    vec3 from = vec3(p.x-b.x,0.,b.y-p.y)/radii, way = view/radii;
    float a = dot(way,way), k = dot(from,way), root = k*k-a*(dot(from,from)-1.);
    if (root<0.) continue;
    float s = (sqrt(root)-k)/a;
    if (s<=hit.w) continue;
    hit = vec4(s*view,s);
    normal = normalize((from+s*way)/radii);
  }
  return hit;
}
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  vec2 size = vec2(textureSize(heights,0));
  vec2 p = groundAt(uv);
  float h = heightAt(at);
  vec3 point = vec3(p.x,-h,dockFocal-p.y);
  float across = mapFan*p.y/size.x, along = p.y*mapDepth/size.y;
  float dx = (heightAt(at+ivec2(1,0))-heightAt(at-ivec2(1,0)))/(2.*across);
  float dv = (heightAt(at+ivec2(0,1))-heightAt(at-ivec2(0,1)))/(2.*along);
  // A column of the map fans out. Take its sideways drift out of the slope.
  float dd = dv-dx*p.x/p.y;
  vec3 n = normalize(vec3(-dx,-1.,dd));
  vec3 light = yardLight();
  vec3 view = normalize(vec3(0.,0.,dockFocal)-point);
  vec4 chance = lot(at,91);
  float tint = dustTint*(.93+.14*lot(ivec2(floor(p/3.)),92).x);
  float hollow = .25*(heightAt(at+ivec2(9,0))+heightAt(at-ivec2(9,0))
                     +heightAt(at+ivec2(0,9))+heightAt(at-ivec2(0,9)))-h;
  float open = clamp(1.-.55*hollow/(9.*along),.45,1.15);
  vec3 facing;
  vec4 stone = pebbleInView(p,view,along,facing);
  if (stone.w>0.) {
    n = dusted(facing);
    // Look for shade from the far side of the stone. It is round, so it does
    // not shade the side that faces the Sun.
    p += vec2(stone.x,-stone.z)+3.*normalize(vec2(light.x,-light.z));
    h -= stone.y;
    open = .4;
    tint = .6;
  }
  float sun = pastDock(point,6.2832*chance.y);
  if (sun>0. && dot(n,light)>0.) sun *= overRelief(p,h,light,along,chance.x);
  float lamps = lampsAt(point);
  if (lamps>0.) lamps *= overStones(p,h,along);
  // Dust throws light forward. Where the look only grazes a far crest against
  // the Sun, the edge shines and parts the peak from the sky.
  float crest = mountains(p.y)*(1.-smoothstep(.02,.4,dot(n,view)));
  vec3 rock = tint*regolith(n,view,sun*(1.+1.*crest),lamps,open);
  color = vec4(rock,sun);
}`;
