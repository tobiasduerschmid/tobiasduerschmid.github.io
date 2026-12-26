import { craterShape, stone } from './crater-shape.mjs';
import { latticeNoise } from './orbit-noise.mjs';
import { groundLook } from './library-telescope-ground.mjs';
import { emptyPart, field, mirrorWays, reach } from './library-telescope-places.mjs';

// The library in the ship's telescope, a million kilometres away. With every dim of the star more of its mirrors turn their light
// into the dark crater, and 2,584 slabs come out of the night. It is a sunrise: a mirror stands so far away, and the star in it is
// so wide (1.14 degrees), that its light covers 1.8 million kilometres. It cannot draw a border on the ground. The only border is
// the shadow of the crater's own rim.
//
// The numbers, calculated from the ground as it is built (crater-shape.mjs, without the small relief): the rim is 8.2 km high and
// stands 42 km from the middle, the slabs stand within 31 km of the middle on a floor between 0 and 1.6 km high and are about 1 km
// tall. Where the shadow of the rim ends for a mirror so many degrees above the horizon, in km from the middle, minus is the far side:
//   degrees        4     5     6     7    8.5  10.2   12   13.4  15
//   on the ground -36   -33   -26   -19   -11   -3    +4    +9   +13
//   on the tops   -34   -27   -20   -13    -5   +3   +10   +14   +18
// So with the lowest mirrors only the far wall and the tops of the farthest slabs are lit, and everywhere the tops are lit
// 5 to 7 km, several rows, before the feet. The higher mirrors stay out: 15 degrees is the highest of the twenty-eight, so the
// border comes to rest at about two thirds of the floor and the last third stays night. They stand on a circle
// round the star, 14 degrees beside it the lowest and straight above it the highest, most of them on the side of the ship. With the
// round rim that lays the border as a diagonal through the picture.
//
// The light comes from the star's side, which is the right side of the picture. So the light grows from the left to the right.
//
// This is how the slabs and the ground look in plain light. The result is the light of the mirrors, and in the fourth value what the
// stars would add to it.

const f = x => x.toFixed(6), vec = v => `vec${v.length}(${v.map(f).join(',')})`;
const head = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;`;
const clipping = `
uniform mat3 look; // right, up, back
uniform vec3 eye;
uniform vec4 lens; // focal lengths for the clip space, near, far
uniform vec4 part; // which part of the picture is drawn: its size and its place
vec4 clipped(vec3 p) {
  vec3 v=(p-eye)*look;
  return vec4(v.xy*lens.xy*part.xy-v.z*part.zw,(-v.z*(lens.w+lens.z)-2.*lens.w*lens.z)/(lens.w-lens.z),-v.z);
}`;

const setting = `
${latticeNoise}
${craterShape}
const vec3 slabHalf=${vec([stone.thick/2, stone.tall, stone.wide/2])};
const vec2 apart=${vec(field.apart)}, inField=${vec(field.many)}, turnedAt=${vec(field.turnedAt)}, turnedBy=${vec([Math.cos(field.turnedBy), Math.sin(field.turnedBy)])};
const float avenue=${f(field.avenue)}, slabsEnd=${f(reach)};
float floorAt(float r) { return bowlRise*r*r/(footRadius*footRadius); }
float lineAt(float n,float step_,float many) { float m=n < 0. ? -1.-n : n; return (n < 0. ? -1. : 1.)*(step_*(m+.5)+avenue*(floor(m/many)+.5)); }
float nearestLine(float x,float step_,float many) {
  float a=abs(x), part=floor(a/(step_*many+avenue)), m=part*many+clamp(floor((a-part*(step_*many+avenue)-.5*avenue)/step_),0.,many-1.);
  return x < 0. ? -1.-m : m;
}
// One district stands a little askew. This takes a place in it to where it would be if it stood like the others.
vec2 straight(vec2 q) {
  vec2 d=q-turnedAt, back=vec2(d.x*turnedBy.x+d.y*turnedBy.y,-d.x*turnedBy.y+d.y*turnedBy.x), size=.5*apart*inField+.35;
  return abs(back.x) < size.x && abs(back.y) < size.y ? turnedAt+back : q;
}
float insideField(vec2 q) {
  vec2 size=apart*inField, a=mod(abs(q),size+avenue)-.5*avenue, e=min(a,size-a);
  return min(e.x,e.y);
}`;

const mirrors = mirrorWays.length, horizonPart = 46;
const lights = `
uniform float closer;   // from the whole crater to a few slabs
uniform vec4 lit[${mirrors}]; // the way to each mirror, and how much it sends
uniform mat4 fromLamp[${mirrors}];
uniform ivec2 lamps;    // the first mirror that sends anything, and the one after the last
uniform float shadowTexel; // in kilometres
uniform highp sampler2DArrayShadow shadows;
uniform highp sampler2DArray horizon; // from every place towards the mirrors: how high the ridge is that hides them, and how far away
uniform float dayOutside; // the star itself, which only touches the crest. Below 0 only the ridge is painted
const vec3 lampKey=vec3(1.,.680,.330)*11.;
// All mirrors together at a place P whose surface looks to N. X is the light on it, Y the light in the air above it without what
// the slabs take, and Z the part that is mirrored to us.
vec3 mirrorsAt(vec3 p,vec3 n,vec3 to,float polish) {
  vec3 sum=vec3(0.);
  vec2 at=.5+.5*p.xz/${horizonPart.toFixed(1)};
  const vec2 ring[8]=vec2[8](vec2(1.,.1),vec2(-.9,.4),vec2(.1,-1.),vec2(-.2,.95),vec2(.45,.38),vec2(-.42,-.45),vec2(.62,-.68),vec2(-.35,.1));
  float wide_=max(1.3,.052/shadowTexel)/float(textureSize(shadows,0).x);
  vec3 from=p+n*(.008+.8*shadowTexel*mix(1.,.2,closer));
  for (int i=lamps.x;i<lamps.y;i++) {
    vec3 way=lit[i].xyz;
    vec2 ridge=texture(horizon,vec3(at,float(i))).xy;
    float over=way.y/length(way.xz)-(ridge.x-p.y)/max(ridge.y,.05), seen=smoothstep(-.0045,.0045,over)*lit[i].w;
    if (seen <= 0.) continue;
    sum.y+=seen;
    float in_=dot(n,way);
    if (in_ <= 0.) continue;
    vec3 s=.5+.5*(fromLamp[i]*vec4(from,1.)).xyz;
    float open=1.;
    if (all(greaterThan(s.xy,vec2(0.))) && all(lessThan(s.xy,vec2(1.)))) {
      // Each of these stands for a whole group of mirrors side by side, so its shadow has a border as wide as a spot of the telescope.
      s.z-=.00016;
      open=0.;
      for (int k=0;k<8;k++) open+=.125*texture(shadows,vec4(s.xy+ring[k]*wide_,float(i),s.z));
    }
    sum.x+=seen*open*in_;
    sum.z+=seen*open*in_*pow(max(0.,dot(n,normalize(way+to))),polish);
  }
  return sum;
}
// How high the ridge towards the first two mirrors stands over a place, as a slope, 0 to .2.
vec4 ridgeOver(vec3 p) {
  vec2 at=.5+.5*p.xz/${horizonPart.toFixed(1)}, a=texture(horizon,vec3(at,0.)).xy, b=texture(horizon,vec3(at,1.)).xy;
  return vec4(vec3(clamp(.5*((a.x-p.y)/max(a.y,.05)+(b.x-p.y)/max(b.y,.05))/.2,0.,1.)),0.);
}
// The stars, from all sides and mostly from above.
float starlight(vec3 up) { return .60+.40*up.y; }`;

const leaning = `vec3 leant(vec3 p,float lean) { return vec3(p.x*cos(lean)+p.y*sin(lean),p.y*cos(lean)-p.x*sin(lean),p.z); }`;
export const shadowVertex = `${head}
layout(location=0) in vec3 corner;   // -1 or 1
layout(location=1) in vec3 facing;
layout(location=2) in vec4 where;    // its foot, and its number
layout(location=3) in vec4 shape;    // how tall, how far it is turned, how far it leans and its mark
uniform mat4 fromLamp;
${leaning}
void main() {
  vec3 local=vec3(corner.x*.5*${f(stone.thick)},corner.y > 0. ? shape.x : -.05,corner.z*.5*${f(stone.wide)});
  float c=cos(shape.y), s=sin(shape.y);
  local=leant(local,shape.z);
  gl_Position=fromLamp*vec4(where.xyz+vec3(local.x*c-local.z*s,local.y,local.x*s+local.z*c),1.);
}`;
export const shadowFragment = `${head}
out vec4 color;
void main() { color=vec4(1.); }`;

export const groundVertex = `${head}
uniform sampler2D columns;
uniform sampler2D rows;
uniform int firstColumn;
uniform int firstRow;
uniform int perRow;
${clipping}
${groundLook.split('\nuniform sampler2D surfaceMain')[0]}
out vec3 place;
void main() {
  float a=texelFetch(columns,ivec2(firstColumn+gl_VertexID%perRow,0),0).r, r=texelFetch(rows,ivec2(firstRow+gl_VertexID/perRow,0),0).r;
  vec2 q=r*vec2(cos(a),sin(a));
  place=vec3(q.x,heightAt(q),q.y);
  gl_Position=clipped(place);
}`;

export const groundFragment = `${head}
in vec3 place;
out vec4 color;
uniform vec3 eye;
uniform sampler2D grain;
uniform sampler2D standing; // which places of the grid are taken
${setting}
${groundLook}
${lights}
vec4 surfaceOf(vec2 q,vec2 dx,vec2 dy,out vec3 light) {
  vec2 w=1./(partMain.zw-partMain.xy), at=inPart(q,partMain);
  light=textureGrad(lightMain,at,dx*w,dy*w).xyz;
  return textureGrad(surfaceMain,at,dx*w,dy*w);
}
const mat2 askew=mat2(.8,.6,-.6,.8), aslant=mat2(.921,-.389,.389,.921);
// Small craters in the dust: X and Y how the ground leans in them, Z fresh pale dust around the young ones.
vec3 pits(vec2 q,float cell,float seed,float share,float fine) {
  vec2 p=q/cell, i=floor(p);
  vec3 sum=vec3(0.);
  for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++) {
    vec2 c=i+vec2(x,y);
    vec4 h=lattice(c+seed*vec2(71.,37.));
    if (h.z > share) continue;
    float wide=.09+.27*h.w*h.w, fresh=fract(h.z*37.7);
    vec2 off=p-c-.2-.6*h.xy;
    float r=length(off)/wide;
    if (r > 2.6) continue;
    float seen=smoothstep(1.4,.5,fine/(wide*cell));
    sum.xy+=off/max(length(off),1e-4)*seen*(.35+.55*fresh)*(r < 1. ? r*smoothstep(1.02,.86,r) : -.42*exp(-(r-1.)*5.));
    sum.z+=seen*fresh*fresh*smoothstep(2.6,1.,r);
  }
  return sum;
}
uniform float whole; // all the light that the mirrors send
const vec4 emptyPart=${vec(emptyPart)}; // its middle, and half its size
// The empty place: 1 within it, going to 0 over its border.
float emptyAt(vec2 k) {
  vec2 d=abs(k-emptyPart.xy)-emptyPart.zw;
  return smoothstep(.02,-.14,max(d.x,d.y));
}
// The footings on it, flat frames of the slabs' stone with a slot in which one could stand. X is the frame, Y the slot.
vec2 footing(vec2 k,vec2 n,vec2 soft) {
  vec2 e=abs(k-vec2(lineAt(n.x,apart.x,inField.x),lineAt(n.y,apart.y,inField.y)))-slabHalf.xz, o=clamp(.5-(e-.098)/soft,0.,1.), i=clamp(.5-e/soft,0.,1.);
  return vec2(o.x*o.y-i.x*i.y,i.x*i.y);
}
bool taken(vec2 n) { return texelFetch(standing,ivec2(n)+ivec2(64),0).r > .5; }
// The trodden dark ground lies only where slabs stand, and ends softly after the last of them.
float amongSlabs(vec2 k) {
  vec2 n=vec2(nearestLine(k.x,apart.x,inField.x),nearestLine(k.y,apart.y,inField.y));
  float near=9.;
  for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++) {
    vec2 m=n+vec2(x,y);
    if (taken(m)) near=min(near,length((k-vec2(lineAt(m.x,apart.x,inField.x),lineAt(m.y,apart.y,inField.y)))/apart));
  }
  return smoothstep(1.15,.60,near);
}
void main() {
  if (dayOutside < 0.) { color=ridgeOver(place); return; }
  vec2 q=place.xz, dx=dFdx(q), dy=dFdy(q);
  vec3 to=normalize(eye-place), light;
  float r=length(q), across=length(dx)+length(dy);
  vec4 s=surfaceOf(q,dx,dy,light);
  vec2 slope=2.*s.xy-1., steep=q+place.y*vec2(.8,.6)*step(33.,r);
  float inside=smoothstep(33.2,32.6,r), contact=1.;
  vec4 g1=.5+.72*(textureGrad(grain,aslant*q*.61,aslant*dx*.61,aslant*dy*.61)+textureGrad(grain,q.yx*.37+.31,dx.yx*.37,dy.yx*.37)-1.),
    g2=textureGrad(grain,askew*steep*3.7,askew*dx*3.7,askew*dy*3.7), g3=textureGrad(grain,steep.yx*23.3,dx.yx*23.3,dy.yx*23.3);
  g1=mix(g1,vec4(.5),smoothstep(.05,.14,across)); g2=mix(g2,vec4(.5),smoothstep(.010,.040,across)); g3=mix(g3,vec4(.5),smoothstep(.003,.012,across));
  float empty=emptyAt(q);
  // Somebody swept it smooth.
  slope=mix(slope,vec2(0.),.85*empty);
  // Two pits that touch behind the last slabs looked like a letter A. The ground is even there.
  vec3 hit=(1.-empty)*smoothstep(.38,.55,length(q-vec2(-24.74,-21.01)))*(pits(q,1.7,1.,.55,across)+pits(q+.7,.62,2.,.60,across)+pits(q+.3,.23,3.,.65,across))*inside;
  slope-=(g1.xy-.5)*mix(.55,.12,inside)+(g2.xy-.5)*mix(.75,.24,inside)+(g3.xy-.5)*mix(.55,.30,inside);
  slope=slope*(1.-.80*empty)-hit.xy;
  vec2 k=straight(q);
  float rubble=(g2.z-.5)*.6+(g3.z-.5)*.6+(g1.z-.5)*.5, tread=smoothstep(-.10,.55,insideField(k)+.35*(g1.z-.5)+.12*(g2.z-.5))*(r < slabsEnd+1.5 ? amongSlabs(k) : 0.);
  rubble*=1.-.85*empty;
  s.zw=mix(s.zw,mix(vec2(.60,.55),s.zw,.45),inside);
  float frost=clamp(mix(.5,s.z,1.25)+.75*rubble,0.,1.);
  float cover=mix(smoothstep(.10,.90,frost)*.50,mix(.62,.10,tread)*smoothstep(.22,.85,frost+.55*(g2.z-.5)+.5*(g3.z-.5)),inside), ember=0.;
  if (inside > 0. && length(q) < slabsEnd+1.) {
    vec2 n=vec2(nearestLine(k.x,apart.x,inField.x),nearestLine(k.y,apart.y,inField.y)), near=vec2(lineAt(n.x,apart.x,inField.x),lineAt(n.y,apart.y,inField.y)), e=abs(k-near)-slabHalf.xz;
    if (taken(n)) {
      float d=length(max(e,0.))+min(0.,max(e.x,e.y));
      contact=.30+.70*smoothstep(-.01,.24,d);
      cover=mix(cover,.50,.8*smoothstep(.055,.0,d+.050*(g2.z-.5)+.030*(g3.z-.5)));
    }
    // Before every lit face the floor glows.
    float left=k.x > near.x ? n.x : n.x-1., u=k.x-lineAt(left,apart.x,inField.x)-slabHalf.x;
    if (u > 0. && taken(vec2(left,n.y))) ember=exp(-u/.42)*(.35+.65*smoothstep(.45,.20,abs(k.y-near.y)));
  }
  cover=mix(cover,.08+.05*(g1.z-.5),empty);
  float slot=0., frame=0., shaded=0.;
  if (empty > 0.) {
    vec2 n=vec2(nearestLine(k.x,apart.x,inField.x),nearestLine(k.y,apart.y,inField.y)), soft=1.2*(abs(dx)+abs(dy))+.006, f=footing(k,n,soft);
    frame=f.x*empty; slot=f.y*empty;
    // They stand out by a hand's breadth of the slabs: a narrow shade on the side away from the mirrors.
    vec2 behind=footing(k+vec2(.055,-.030),n,soft+.05);
    shaded=max(0.,behind.x+behind.y-f.x-f.y)*empty;
    ember*=1.-empty;
  }
  cover=clamp(cover+.30*hit.z,0.,1.);
  vec3 up=normalize(vec3(slope.x,sqrt(max(.05,1.-dot(slope,slope))),slope.y));
  vec3 rock=mix(vec3(.080,.082,.088),vec3(.200,.196,.190),s.w)*mix(.95,mix(.74,.42,tread),inside)*(1.+.7*rubble), ice=vec3(.52,.55,.60)*(1.+.35*rubble), albedo=mix(rock,ice,cover)*mix(vec3(.235,.245,.275),vec3(1.),smoothstep(35.,32.6,r));
  albedo=mix(albedo,vec3(.094,.098,.106)*(1.+.10*(g1.z-.5)+.10*rubble),empty);
  albedo=mix(albedo,vec3(.21,.22,.24)*(1.+.10*(g2.z-.5)),frame)*mix(vec3(1.),vec3(.05,.07,.12),slot);
  vec3 sun=mirrorsAt(place,up,to,24.)*(1.-.65*shaded);
  // Dust sends light back in all directions, seen flat it looks brighter.
  vec3 c=lampKey*albedo*sun.x*1.55;
  // The faces around the empty place light it a little. Without that its shadow would be a hole in the pattern.
  c+=lampKey*albedo*sun.y*.17*empty*(1.-.9*slot);
  // Frost seen against the light gleams, and here and there a grain of it mirrors the light.
  vec4 facet=lattice(floor(q/.011));
  c+=lampKey*cover*(sun.z*.14+sun.x*smoothstep(.975,1.,facet.x)*2.2*smoothstep(.020,.006,across));
  vec3 back=thrownBack(q);
  c+=lampKey*vec3(1.,.74,.54)*albedo*whole*(max(0.,dot(up,back))*1.5+.30*length(back))*light.z*contact*mix(.34,.06,inside);
  c+=lampKey*vec3(1.,.66,.36)*sun.y*albedo*ember*mix(.06,.03,closer);
  // Behind the crest the ground turns away from us, and the night there is as black as space.
  float crest=rimRadius+rimShift(atan(q.y,q.x));
  c*=smoothstep(crest+1.4,crest+.3,r);
  // Outside it is day whenever the star shines, far too bright for this exposure. Only its first line is in the picture, broken where the crest is low.
  float along=atan(q.y,q.x)*17., part_=fract(along), high=mix(lattice(vec2(floor(along),71.)).x,lattice(vec2(floor(along)+1.,71.)).x,part_*part_*(3.-2.*part_));
  c+=vec3(1.,.74,.42)*dayOutside*smoothstep(.34,.60,high)*(.55+.45*light.y)*smoothstep(crest+.10,crest+.30,r)*smoothstep(crest+.62,crest+.40,r);
  // The night sky lights floor and wall alike.
  float stone_=mix(dot(albedo,vec3(1./3.)),.21*(1.+.7*rubble)*(.7+.6*s.w),smoothstep(29.,35.,r));
  color=vec4(c,stone_*starlight(up)*mix(light.z*contact,.35+.65*light.z,smoothstep(31.,35.,r))*mix(.03,1.,smoothstep(crest+.8,crest-.4,r)));
}`;

// What stands highest between a place and the mirrors, looked for along the ground. X is its height, Y how far away it is.
export const horizonShader = `${head}
in vec2 uv;
out vec4 color;
uniform vec2 way;
${craterShape}
${groundLook}
void main() {
  vec2 q=(2.*uv-1.)*${horizonPart.toFixed(1)};
  float h=heightAt(q)+.02, go=.10, most=-1.;
  color=vec4(-9.,1.,0.,1.);
  for (int i=0;i<420;i++) {
    vec2 x=q+way*go;
    float r=length(x), high=heightAt(x);
    if ((high-h)/go > most) { most=(high-h)/go; color.xy=vec2(high,go); }
    if (r > 48. && dot(x,way) > 0.) break;
    go+=max(.06,go*.008);
  }
}`;

export const slabVertex = `${head}
layout(location=0) in vec3 corner;   // -1 or 1
layout(location=1) in vec3 facing;
layout(location=2) in vec4 where;    // its foot, and its number
layout(location=3) in vec4 shape;    // how tall, how far it is turned, how far it leans and its mark
${clipping}
out vec3 place;
out vec3 local;
out vec3 bent;
flat out vec3 facing_;
flat out vec4 mine; // its number, how tall, and its turn
flat out float edgeLight;
flat out int mark; // which shape it carries, with 16 more in the first row
uniform float texel; // its size in kilometres
${leaning}
void main() {
  // From afar a worn edge is thinner than a texel. It is drawn wider then, and darker by as much.
  float bevel=clamp(1.2*texel,.0050,.040);
  edgeLight=.0050/bevel;
  mark=int(shape.w+.5);
  local=vec3(corner.x*.5*${f(stone.thick)},corner.y > 0. ? shape.x : -.05,corner.z*.5*${f(stone.wide)});
  local-=corner*bevel*(1.-abs(facing))*(corner.y < 0. ? vec3(1.,0.,1.) : vec3(1.));
  float c=cos(shape.y), s=sin(shape.y);
  vec3 stands=leant(local,shape.z);
  place=where.xyz+vec3(stands.x*c-stands.z*s,stands.y,stands.x*s+stands.z*c);
  bent=leant(facing,shape.z);
  mine=vec4(where.w,shape.x,c,s);
  facing_=facing;
  gl_Position=clipped(place);
}`;

export const slabFragment = `${head}
in vec3 place;
in vec3 local;
in vec3 bent;
flat in vec4 mine;
flat in float edgeLight;
flat in int mark;
out vec4 color;
uniform vec3 eye;
uniform sampler2D grain;
${setting}
${groundLook}
${lights}
// What a slab carries on its face: one of twelve large, dark shapes. AT is the place on the face, from its middle and its foot, in kilometres of a
// slab that is one kilometre tall. The telescope blurs them, so that one sees something dark that differs from slab to slab and can read nothing.
// How far a place lies within a patch of a SIZE that is TURNED.
float blotAt(vec2 q,float turned,vec2 size) { float c=cos(turned), s=sin(turned); q=vec2(c*q.x-s*q.y,s*q.x+c*q.y); return (1.-length(q/size))*size.x; }
float shapeOn(vec2 at,vec2 fine,float number,int mark_) {
  const vec2 half_=vec2(.236,.455);
  vec2 q=vec2(at.x,at.y-.5), rim=half_-abs(q);
  int kind=mark_&15;
  // In the rows behind only the upper part is lit, so the shapes sit higher there.
  if (mark_ < 16) q.y=.82*q.y-.17;
  vec4 own=lattice(vec2(mod(number,701.),floor(number/701.)+77.))-.5;
  // Worn and uneven, so nothing on them looks drawn.
  q+=vec2(.045*sin(8.*q.y+40.*own.x)+.02*sin(19.*q.y+9.*own.z),.045*sin(9.*q.x+40.*own.y)+.025*sin(23.*q.x+30.*own.w));
  float side=own.x < 0. ? -1. : 1., inside=0.; // how far within the shape
  // The first eight run out over an edge of the slab: where a neighbour's shadow takes the lower part, a dark field with light all round would
  // look like the hole of a letter. The others lie free on a face that is lit as a whole: slanted, of unequal size and never in the middle.
  if (kind == 0) inside=q.y-.20-.12*own.y+.5*side*q.x;                                       // the top
  else if (kind == 1) inside=side*q.x-.03-.35*q.y;                                           // one side, wider towards the foot
  else if (kind == 2) inside=q.y-.08-.10*own.y+1.5*side*q.x;                                 // a slanted half from above
  else if (kind == 3) inside=-q.y-.16+.12*own.y+.3*side*q.x;                                 // the foot
  else if (kind == 4) inside=.13-abs(q.y+.10+.10*own.y-.5*side*q.x)*.9;                      // a band across the whole width
  else if (kind == 5) inside=q.y-(side*q.x > .02 ? -.10 : .27)-.08*own.y;                    // two unequal fields side by side, from the top
  else if (kind == 6) inside=-q.y+.02+.10*own.y+.55*side*q.x;                                // more than the lower half
  else if (kind == 7) inside=.02-q.y+1.5*side*q.x;                                                          // a slanted half from below
  else if (kind == 8) inside=blotAt(q-vec2(.02*side,.13),.45*side,vec2(.125,.225));                             // one slanted patch
  else if (kind == 9) inside=max(blotAt(q-vec2(-.085*side,.27),.9*side,vec2(.075,.10)),blotAt(q-vec2(.075*side,-.13),1.2*side,vec2(.085,.12))); // two, far apart
  else if (kind == 10) inside=blotAt(q-vec2(.01*side,.02),-.55*side,vec2(.10,.27));                            // a long one, lower
  else inside=blotAt(q-vec2(-.02*side,.17),1.35*side,vec2(.115,.165));                                         // a broad one, higher
  float dark=smoothstep(-.025,.025,inside);
  // From very far away they are one tone, so nothing can shimmer.
  return mix(dark,.47*step(0.,min(rim.x,rim.y)),smoothstep(.045,.130,max(fine.x,fine.y)));
}

void main() {
  if (dayOutside < 0.) { color=ridgeOver(place); return; }
  vec3 b=normalize(bent), n=vec3(b.x*mine.z-b.z*mine.w,b.y,b.x*mine.w+b.z*mine.z), dx=dFdx(local), dy=dFdy(local), a=abs(normalize(cross(dx,dy))), to=normalize(eye-place);
  bool wide=a.x > .9, top=a.y > .9;
  vec2 at=wide ? local.zy : a.z > .9 ? local.xy+3. : local.xz+7., ax=wide ? dx.zy : a.z > .9 ? dx.xy : dx.xz, ay=wide ? dy.zy : a.z > .9 ? dy.xy : dy.xz;
  float fine=max(length(dx),length(dy)), number=mine.x, high=clamp(local.y/mine.y,0.,1.);
  vec4 h=lattice(vec2(number,53.)), g1=textureGrad(grain,at*1.7+number*.37,ax*1.7,ay*1.7), g2=textureGrad(grain,at*9.+number*.11,ax*9.,ay*9.);
  float each=mix(.72,1.22,h.x)*(h.y > .95 ? .66 : 1.), worn=1.+.22*(g1.z-.5)+.14*(g2.z-.5)*smoothstep(.03,.008,fine);
  vec3 albedo=vec3(.190,.194,.200)*each*worn*mix(.82,1.10,smoothstep(0.,.8,high));
  float dust=max(top ? .30+.45*h.z*(.6+.8*g1.z) : 0.,.75*smoothstep(.055,.0,local.y-.05*(g1.z-.4)-.02*(g2.z-.5)));
  if (wide) {
    vec2 size=.75*vec2(abs(ax.x)+abs(ay.x),abs(ax.y)+abs(ay.y));
    albedo*=1.-mix(.30,mark > 15 ? 1. : .92,smoothstep(0.,.25,closer))*shapeOn(vec2(at.x,at.y/mine.y),size,mine.x,mark);
  }
  // The row behind the empty place stands in the full light. Its stone is darker, or it would shine out of the field.
  vec2 beside=place.xz-vec2(${f(emptyPart[0]-emptyPart[2])},${f(emptyPart[1])});
  albedo*=1.-.52*smoothstep(1.3,1.1,abs(beside.x+.6)+.5)*smoothstep(${f(emptyPart[3]+.5)},${f(emptyPart[3]-.4)},abs(beside.y));
  albedo=mix(albedo,vec3(.170,.172,.178)*(1.+.8*(g2.z-.5)),dust);
  vec3 sun=mirrorsAt(place,n,to,9.), c=lampKey*(albedo*sun.x+sun.z*.05*(1.-dust)*(.6+.8*h.w));
  float edge=1.-max(abs(b.x),max(abs(b.y),abs(b.z)));
  c+=lampKey*sun.x*smoothstep(.02,.16,edge)*smoothstep(.15,.45,b.y)*3.0*edgeLight*(.5+g1.z);
  // The street: light goes back and forth between the faces.
  float across=(b.x < -.5 ? .12 : b.x > .5 ? .03 : .04)*mix(1.,.35,closer);
  c+=lampKey*vec3(1.,.62,.34)*sun.y*albedo*across*exp(-1.7*abs(high-.42))*(top ? 0. : 1.);
  color=vec4(c,dot(albedo,vec3(1./3.))*starlight(n)*mix(.45,1.,high)*mix(2.3,3.6,closer));
}`;

// What the mirror of the telescope leaves: it is 18 m wide, so a point is a spot of 35 m, or SPOT texels. The fourth value is the
// brightness blurred by more, with which the last step takes back a part of the blur. PART is how much of the texture is used.
// Uneven ground in a tile that goes on at its edges. X and Y the slope, Z the height.
export const grainShader = `${head}
out vec4 color;
${latticeNoise}
const float size=1024.;
float tiled(vec2 p,float n) {
  vec2 i=floor(p), f=fract(p), u=f*f*f*(f*(6.*f-15.)+10.);
  float a=lattice(mod(i,n)+n*7.).x, b=lattice(mod(i+vec2(1.,0.),n)+n*7.).x, c=lattice(mod(i+vec2(0.,1.),n)+n*7.).x, d=lattice(mod(i+1.,n)+n*7.).x;
  return mix(mix(a,b,u.x),mix(c,d,u.x),u.y);
}
float high(vec2 at) {
  float sum=0., weight=.5, n=7.;
  for (int i=0;i<7;i++) { float v=tiled(at*n,n); sum+=weight*mix(v,1.-abs(2.*v-1.),.35); weight*=.56; n=floor(n*2.)+1.; }
  // A few pits.
  vec2 p=at*23., i=floor(p);
  for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++) {
    vec2 c=i+vec2(x,y);
    vec4 h=lattice(mod(c,23.)+401.);
    if (h.z > .17) continue;
    float r=length(p-c-.1-.8*h.xy)/(.06+.30*h.w*h.w*h.w);
    if (r < 1.7) sum+=.16*(.2+h.w)*(r < 1. ? r*r-1.+.25 : .25*(1.7-r)/.7);
  }
  return sum;
}
void main() {
  vec2 at=gl_FragCoord.xy/size;
  float e=1./size, h=high(at);
  vec2 slope=vec2(high(at+vec2(e,0.))-high(at-vec2(e,0.)),high(at+vec2(0.,e))-high(at-vec2(0.,e)))/(2.*e);
  color=vec4(clamp(.5+slope*.028,0.,1.),clamp(.5+(h-.56)*1.1,0.,1.),1.);
}`;
