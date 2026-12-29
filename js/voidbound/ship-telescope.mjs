import { brokenWorld, globePlates } from './broken-world.mjs';
import { builtAside } from './built-aside.mjs';
import { filmDetail, hasFilmDetail } from './film-detail.mjs';
import { latticeNoise } from './orbit-noise.mjs';
import { ringedAfar } from './ringed-afar.mjs';
import { bandLook, createNightSky } from './milky-way.mjs';
import { aimAt, band, eyeAt, floodAt, focal, horizon, moonAt, slidesAt, starWay, stationAt, wayTo, moonFromHere, zoomAt } from './ship-telescope-path.mjs';
import { focus, hexagon, kinds, lamps as working, parts, mirrorAt, packed, packedTelescope } from './ship-telescope-shape.mjs';
import { secondAt } from './ship-telescope-sizes.mjs';
import { preloadPass } from './shader-program.mjs';
import { starPoint } from './star-points.mjs';

// Outside on the hull of the Stargazer her large telescope swings round and settles on the small moon of the ringed planet.
// The camera goes round it, so the sky is painted anew for each picture. The telescope and the hull are drawn as triangles with the shadow of the star.

const vec = v => `vec3(${v.map(n => n.toFixed(6)).join(',')})`, unit = v => v.map(x => x/Math.hypot(...v));
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const head = '#version 300 es\nprecision highp float;\nprecision highp int;\n';
// The ringed planet stands beside the moon as in the window of the bridge.
const toMoon = wayTo(moonAt);
const planetAt = [moonAt[0]+158, moonAt[1]+52], far = 1/Math.sin(.0683);
const toPlanet = wayTo(planetAt), planetRight = unit(cross([0, 1, 0], toPlanet)), planetAbove = cross(toPlanet, planetRight);

// In the end the picture is enlarged: what stands at the place `holds` goes to `goes`, both from the lower left.
const zooming = `
uniform float larger;
uniform vec2 holds, goes;
vec2 unzoomed(vec2 p) { return holds+(p-goes)/larger; }`;
const skyFragment = `${head}
in vec2 uv;
out vec4 color;
uniform vec2 resolution;
uniform mat3 look;
uniform vec3 stand;
uniform mat3 toPlanet;
uniform vec3 light;
uniform sampler2D nebula, crust, relief, clouds;
uniform sampler2D moonPicture; // the moon as the telescope sees it, in the picture that follows
uniform vec4 moonDisc; // where it stands now, how large it is, and how large in that picture
${zooming}
${bandLook}
const float time=61.;
${latticeNoise}
${starPoint}
float sunlight() { return 1.; }
mat2 turn(float a) { float c=cos(a), s=sin(a); return mat2(c,s,-s,c); }
float noise(vec2 p) { vec4 n=lattice(floor(p)); vec2 f=fract(p); f=f*f*(3.-2.*f); vec2 row=mix(n.xz,n.yw,f.x); return mix(row.x,row.y,f.y); }
float band(float orbit,float from,float to,float blur) { return clamp((orbit-from)/blur+.5,0.,1.)-clamp((orbit-to)/blur+.5,0.,1.); }
${brokenWorld}
${ringedAfar}
// The ways to the moon and the planet, and for the planet what is right and above there.
const vec3 moonWay=${vec(toMoon)}, planetWay=${vec(toPlanet)}, planetRight=${vec(planetRight)}, planetAbove=${vec(planetAbove)};
// How far P is from the place where something in the direction WAY stands in the picture.
vec2 beside(vec2 p,vec3 way) { vec3 there=way*look; return there.z > .2 ? p-vec2(800.,${900-horizon}.)-there.xy/there.z*${focal}. : vec2(1e4); }
void main() {
  float pixel=1600./resolution.x/larger; vec2 seen=uv*vec2(1600.,900.), p=unzoomed(seen);
  vec3 ray=look*normalize(vec3((p.x-800.)/${focal}.,(p.y-${900-horizon}.)/${focal}.,1.)); float a=atan(ray.x,ray.z), b=asin(ray.y);
  float come=smoothstep(3.,30.,moonDisc.z); // how far we have come to the moon
  vec3 veil=textureLod(nebula,1.-abs(1.-abs(fract(vec2(.40+a*.38,.34+b*.55)*.5)*2.)),.6).rgb;
  vec3 c=vec3(.0006,.0010,.0026)*(1.+3.*come)+.21*(1.+1.6*come)*veil*smoothstep(.05,.75,veil+.3*dot(veil,vec3(.33)));
  // The band of the Milky Way, faint behind the gas.
  c+=milkyWay(ray,log2(max(1.,pixel*${(2048/6.2832/focal).toFixed(4)})))*vec3(.060,.066,.092);
  c=1.-exp(-1.32*c);
  // The planet is drawn as if it stood in the middle of the lens. Beside it a wide lens would draw it out into an egg.
  vec2 off=beside(p,planetWay)/${focal}.; float open=smoothstep(.0675,.0695,length(off)); vec3 without=c;
  if (dot(off,off) < .05) c=ringedFrom(c,stand,normalize(planetWay+off.x*planetRight+off.y*planetAbove)*toPlanet,light,pixel/${focal}.);
  open*=smoothstep(.05,.0,dot(abs(c-without),vec3(.6)));
  float before=open; // the planet hides the faint stars as well
  vec2 moon=beside(p,moonWay); open*=smoothstep(12.,55.,length(moon)*sqrt(larger));
  // Once it is larger than a point it is the moon of the next picture, and in the end all of that picture is there.
  if (moonDisc.z > 2.6) {
    vec2 out_=seen-moonDisc.xy; float small=smoothstep(115.,12.,moonDisc.z), disc=clamp((moonDisc.z-length(out_))/(1600./resolution.x)+.5,0.,1.)*smoothstep(2.6,5.5,moonDisc.z), last=smoothstep(22.,70.,moonDisc.z);
    // Only the moon itself is drawn larger there than it is here. The stars around it stay where they are.
    vec3 there=textureLod(moonPicture,length(out_) > moonDisc.w+2. ? uv : (moonDisc.xy+out_*moonDisc.w/moonDisc.z)/vec2(1600.,900.),0.).rgb; there=1.-pow(1.-there,vec3(1.+2.2*small));
    // Its faint stars come first, then the gas around us thins out.
    c=mix(1.-(1.-c*(1.-last))*(1.-there*max(last,before*smoothstep(3.,9.,moonDisc.z))),there,disc); open*=(1.-disc)*(1.-last);
  }
  // From here the moon is only a bright point. To see more takes the telescope.
  // As soon as one sees its shape, the light comes from the side that the star shines on.
  moon.x-=.86*moonDisc.z/larger*smoothstep(2.6,5.5,moonDisc.z); float near=length(moon)/pixel;
  c=1.-(1.-c)*exp(-vec3(1.,.93,.80)*smoothstep(24.,4.,moonDisc.z)*(4.5*starPoint(moon,1.15*starSpot*pixel)+.16/(1.+near*near*.05)*smoothstep(40.,4.,near)));
  // A grain finer than one step of colour, so that the dark has no bands.
  color=vec4(c+(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.,open);
}`;

const placing = `
layout(location=0) in vec3 place;
layout(location=1) in vec4 facing; // and the kind
layout(location=2) in vec2 own; // a number of chance and the part
uniform mat3 turns[5];
uniform vec3 stands[5];
uniform mat4 fromStar;`;
const vertex = `${head}invariant gl_Position;${placing}
uniform vec3 eye;
uniform mat3 look;
${zooming}
centroid out vec3 mine;
centroid out vec3 mineFacing;
centroid out vec3 point;
centroid out vec3 normal;
centroid out vec3 inShadow;
flat out int kind;
flat out int part;
flat out float chance;
void main() {
  part=int(own.y*255.+.5); kind=int(facing.w*127.+.5); chance=own.x; mine=place; mineFacing=facing.xyz;
  point=turns[part]*place+stands[part]; normal=turns[part]*facing.xyz;
  inShadow=(fromStar*vec4(point+normalize(normal)*.03,1.)).xyz*.5+.5;
  vec3 e=(point-eye)*look;
  gl_Position=vec4(e.x*${focal}./800.,(e.y*${focal}.+${450-horizon}.*e.z)/450.,e.z*1.002-.8,e.z);
  gl_Position.xy=gl_Position.xy*larger+gl_Position.w*((goes-holds*larger)/vec2(800.,450.)+larger-1.);
}`;
const shadowVertex = `${head}${placing}
void main() { int part=int(own.y*255.+.5); gl_Position=fromStar*vec4(turns[part]*place+stands[part],1.); }`;
const nothing = `${head}void main() {}`;

const lit = working.length;
// What stands around the ship, for everything that mirrors it: the gas, the haze about the star, and the green world far below with its blue edge.
const aroundShader = `${head}
in vec2 uv;
uniform sampler2D nebula;
out vec4 color;
const vec3 starWay=${vec(starWay)};
void main() {
  float a=(uv.x-.5)*6.2831853, b=(uv.y-.5)*3.14159265; vec3 r=vec3(sin(a)*cos(b),sin(b),cos(a)*cos(b));
  vec2 st=vec2(.40+a*.40,.45+b*.62); st=1.-abs(1.-abs(fract(st*.5)*2.)); vec3 veil=textureLod(nebula,st,2.).rgb;
  vec3 c=vec3(.004,.005,.010)+veil*vec3(1.0,.88,1.12)*(.20+1.3*dot(veil,vec3(.33)));
  float off=acos(clamp(dot(r,starWay),-1.,1.)); c+=vec3(1.,.66,.36)*(5.*smoothstep(.16,.10,off)+.55*exp(-off/.16)+.10*exp(-off/.6));
  float under=r.y+.17, day=.25+.75*smoothstep(-.6,.8,dot(normalize(r.xz),normalize(starWay.xz)));
  c=mix(c,vec3(.012,.075,.066)*day,smoothstep(.0,-.05,under)); c+=vec3(.10,.34,.85)*day*(exp(-abs(under)*22.)*.75+exp(-abs(under)*90.)*.9);
  // Most of the world is hidden by the ship herself.
#ifdef FILM_DETAIL
  // Reflections of the warm, slotted deck lights between cold rails.
  float deck = smoothstep(-.02,-.35,r.y);
  float lane = abs(fract(11.*a/3.14159265+.1)-.5);
  float strip = smoothstep(.21,.08,lane)*exp(-1400.*(r.y+.30)*(r.y+.30));
  c += deck*(vec3(.067,.086,.142)+strip*vec3(2.6,1.42,.51));
  c += vec3(.032,.061,.105)*(.4+.6*day)*exp(-abs(r.y)*5.);
#endif
  color=vec4(mix(c,vec3(.020,.023,.030),smoothstep(-.34,-.52,r.y)),1.);
}`;
const farOff = 'float farOff(vec2 at) { return .8/(1.002-(textureLod(depth,at,0.).r*2.-1.)); }';
// Where surfaces meet, less of the sky reaches them. Near and wide, asked in the depth of the picture.
const nookShader = `${head}
in vec2 uv;
uniform sampler2D depth;
uniform vec2 resolution;
out vec4 color;
${farOff}
${zooming}
vec3 spot(vec2 at) { float z=farOff(at); vec2 p=unzoomed(at*vec2(1600.,900.)); return vec3((p-vec2(800.,${900-horizon}.))*z/${focal}.,z); }
void main() {
  vec3 p=spot(uv); if (p.z > 120.) { color=vec4(1.); return; }
  vec2 one=1./resolution; vec3 l=p-spot(uv-vec2(one.x,0.)), r=spot(uv+vec2(one.x,0.))-p, d=p-spot(uv-vec2(0.,one.y)), u=spot(uv+vec2(0.,one.y))-p;
  vec3 n=normalize(cross(abs(l.z) < abs(r.z) ? l : r,abs(d.z) < abs(u.z) ? d : u)); if (n.z > 0.) n=-n;
  float turned=6.2831853*fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
  float near=0., wide=0.;
  for (int i=0;i<24;i++) {
    bool far=i > 11; int k=far ? i-12 : i; float s=(float(k)+.5)/12., reach=far ? 2.4 : .42, a=turned+2.399963*float(k)+(far ? 1. : 0.);
    vec3 v=spot(uv+vec2(cos(a),sin(a))*vec2(1.,1.7777778)*(reach*sqrt(s)*larger*${focal}./1600.)/p.z)-p; float m=length(v)+1e-4;
    float hides=max(0.,dot(n,v)/m-.20)*smoothstep(1.6*reach,.5*reach,m); if (far) wide+=hides; else near+=hides;
  }
  color=vec4(clamp(1.-near/12.*1.9,0.,1.),clamp(1.-wide/12.*1.9,0.,1.),0.,1.);
}`;
const calmShader = `${head}
in vec2 uv;
uniform sampler2D nook, depth;
uniform vec2 resolution;
out vec4 color;
${farOff}
void main() {
  float z=farOff(uv), w=0.; vec2 s=vec2(0.);
  for (int y=-2;y<3;y++) for (int x=-2;x<3;x++) { vec2 at=uv+vec2(x,y)*1.6/resolution; float k=exp(-abs(farOff(at)-z)*9./(.4+.05*z)); s+=k*textureLod(nook,at,0.).rg; w+=k; }
  color=vec4(s/w,0.,1.);
}`;
// The numbers are taken where a piece really covers a pixel (centroid), or thin edges would break into dots.
const fragment = `${head}
${filmDetail}
centroid in vec3 mine;
centroid in vec3 mineFacing;
centroid in vec3 point;
centroid in vec3 normal;
centroid in vec3 inShadow;
flat in int kind;
flat in int part;
flat in float chance;
uniform vec3 eye;
uniform float flood; // the lamp at the second mirror, before the work begins
uniform vec2 resolution;
uniform mat3 turns[5];
uniform vec3 stands[5];
uniform vec4 lamps[${lit}]; // the places, and how strong
uniform float warm[${lit}];
uniform sampler2D armour, plates, alloy, surroundings, nook, raw;
uniform highp sampler2DShadow shadow;
out vec4 color;
const vec3 starWay=${vec(starWay)}, starKey=vec3(11.2,6.9,2.9), mount=${vec(stationAt.place)};
${Object.entries(kinds).map(([name, i]) => `const int ${name}=${i};`).join(' ')}
// A worn surface around a piece, laid on from its three sides: how it leans there, in the frame of the piece, and how bright it is.
vec4 around(sampler2D map,vec3 p,vec3 n,float size) {
  vec3 w=pow(abs(n),vec3(8.)); w/=w.x+w.y+w.z; vec3 q=p/size+vec3(chance*7.3,chance*3.1,chance*5.7);
  vec4 a=texture(map,q.zy), b=texture(map,q.xz), c=texture(map,q.xy); a.xy=a.xy*2.-1.; b.xy=b.xy*2.-1.; c.xy=c.xy*2.-1.;
  return vec4(vec3(0.,a.y,a.x)*w.x+vec3(b.x,0.,b.y)*w.y+vec3(c.x,c.y,0.)*w.z,a.z*w.x+b.z*w.y+c.z*w.z);
}
// A dull surface gathers light from a wide part of the sky, and its colours grey each other.
vec3 mirrored(vec3 r,float rough) { vec3 c=textureLod(surroundings,vec2(atan(r.x,r.z)/6.2831853+.5,asin(clamp(r.y,-1.,1.))/3.14159265+.5),1.+rough*7.).rgb; return mix(c,dot(c,vec3(.25,.55,.20))*vec3(.86,1.,1.22),.68*smoothstep(.15,.6,rough)); }
float speckle() { return fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))); }
// The star is wide: the farther a shadow falls, the softer its edge.
float litBy() {
  if (any(lessThan(inShadow,vec3(0.)))||any(greaterThan(inShadow,vec3(1.)))) return 1.;
  float a=6.2831853*speckle(), over=0., found=0.; mat2 m=mat2(cos(a),sin(a),-sin(a),cos(a));
  for (int i=0;i<6;i++) { float r=sqrt((float(i)+.5)/6.)*.0042, t=2.399963*float(i), d=textureLod(raw,inShadow.xy+m*vec2(cos(t),sin(t))*r,0.).r; if (d < inShadow.z-.0010) { over+=inShadow.z-d; found++; } }
  if (found < .5) return 1.;
  float soft=clamp(over/found*120.*.055/42.,.00032,.0042), s=0.;
  for (int i=0;i<10;i++) { float r=sqrt((float(i)+.5)/10.)*soft, t=2.399963*float(i); s+=texture(shadow,vec3(inShadow.xy+m*vec2(cos(t),sin(t))*r,inShadow.z-.0007-.30*soft)); }
  return s/10.;
}
// A highlight that brushed metal draws out across its grooves, which run along T.
float glitter(vec3 n,vec3 t,vec3 b,vec3 h,float along,float over) { float x=dot(h,t)/along, y=dot(h,b)/over, z=dot(n,h), k=x*x+y*y+z*z; return 1./(3.14159*along*over*k*k); }
void main() {
  vec3 n=normalize(normal), away=point-eye, view=-normalize(away);
  if (kind == black && dot(n,view) < 0.) n=-n;
  if (kind == amber || kind == blue) { vec3 c=(kind == amber ? vec3(3.2,2.1,1.05) : vec3(.55,1.25,2.1))*(.35+.65*max(0.,dot(n,view)))*(part == 0 ? .7 : 1.); color=vec4(1.-exp(-1.32*c),1.); return; }
  vec3 own=normalize(mineFacing), smooth_=n; float far=length(away);
  // Each surface was turned or drawn in one direction. On the tube that is around its axis, elsewhere level.
  vec3 grain=part >= 2 ? vec3(-mine.y,mine.x,0.) : vec3(own.z,0.,-own.x); if (abs(own.y) > .8 && part < 2) grain=vec3(1.,0.,0.); if (part >= 2 && dot(grain,grain) < .2) grain=vec3(1.,0.,0.);
  vec3 t=turns[part]*normalize(grain); t=normalize(t-n*dot(n,t)); vec3 b=cross(n,t);
  float turned=length(mine.xy); vec2 lies=part >= 2 && turned > .4 ? vec2(atan(mine.y,mine.x)*floor(turned+1.),abs(own.z) > .7 ? turned : mine.z) : abs(own.y) > .8 ? mine.xz : vec2(abs(own.x) > .7 ? mine.z : mine.x,mine.y);
  float streaks=texture(alloy,lies*vec2(.045,2.3)+chance*vec2(3.7,9.1)).z/.52-1., hair=texture(alloy,lies*vec2(.16,7.9)+chance*vec2(5.7,2.1)).z/.52-1.;
  vec4 sheet=around(plates,mine,own,part == 0 ? 6.1 : 5.3), blot=around(alloy,mine.yzx,own.yzx,4.7);
  float seams=sheet.w/.52-1., wear=blot.w/.52-1.;
  vec3 base; float metal=1., rough=.4, bumps=.1, brushed=.0;
  if (kind == brass) { base=vec3(1.,.70,.31)*(1.+.10*wear); rough=.17+.05*streaks+.05*wear; brushed=.45; bumps=.03; }
  else if (kind == plate) { base=vec3(.30,.335,.40)*(1.+.22*wear+.10*seams)*(.88+.24*fract(chance*9.7)); rough=.36+.10*fract(chance*5.1)+.14*wear; brushed=.55; bumps=part == 0 ? .55 : .16; }
  else if (kind == bright) { base=vec3(.56,.58,.62)*(1.+.2*wear); rough=.24+.08*wear; brushed=.35; bumps=.04; }
  else if (kind == gold) { base=vec3(1.,.74,.31); rough=.10; bumps=0.; }
  else if (kind == rubber) { base=vec3(.020,.020,.022); metal=0.; rough=.50; bumps=.05; }
  else if (kind == black) { base=vec3(.010); metal=0.; rough=.8; bumps=0.; }
  else { base=vec3(.235,.255,.30)*(1.+.25*wear+.08*seams)*(.85+.3*fract(chance*9.7)); rough=.30+.10*fract(chance*3.3)+.14*wear; brushed=.6; bumps=.12; }
  rough=clamp(rough+.05*brushed*streaks,.08,.9); base*=1.+brushed*(.10*streaks+.07*hair);
  if (part == 0 && kind == steel) { base*=.42; rough=clamp(rough+.12,.0,.7); brushed*=.4; }
  // Her armour is that of clip 1: panels of many sizes, vents, and pipes in the gaps between them.
  float gaps=1.;
  if (part == 0 && (kind == plate || kind == steel && own.y > .8)) {
    vec3 w=abs(own), q=mine/6.1+vec3(chance*7.3,chance*3.1,chance*5.7); vec3 photo=texture(armour,w.y > .6 ? q.xz : w.x > w.z ? q.zy : q.xy).rgb; photo*=photo;
    float lum=dot(photo,vec3(.30,.55,.15)); gaps=smoothstep(.02,.16,lum);
    base=(.030+.20*lum)*vec3(.33,.76,1.75)*(.60+.75*fract(chance*9.7)); metal=.85; rough=clamp(.50-.25*lum+.14*wear,.26,.7); bumps=1.1; brushed=0.;
  }
#ifdef FILM_DETAIL
  if (filmDetail()>0. && part>0 && (kind==plate || kind==steel || kind==bright || kind==brass)) {
    // Circumferential tool marks on the sleeves, longitudinal ones on
    // the legs. Integrate the finish as the camera recedes.
    float footprint = max(length(dFdx(mine)),length(dFdy(mine)));
    float brushedLight = smoothstep(.056,.009,footprint)*(.4*hair+.6*streaks);
    float scuffed = clamp(.58*abs(wear)+.42*abs(seams),0.,1.);
    float scratch = texture(alloy,lies*vec2(.25,1.45)+.21*chance).b-.52;
    base *= vec3(1.14,1.09,1.06)*clamp(1.+.38*brushedLight+.45*scratch+.17*wear,.58,1.5);
    rough = clamp(rough+.12*scuffed-.13*brushedLight,.105,.74);
    n = normalize(n+.075*brushedLight*b-.023*scratch*t);
    // The gap between the steel bands and the twelve removable plates.
    if (part==2 && kind==plate && abs(own.z)<.2) {
      float seat = min(abs(abs(mine.z)-.92),min(abs(mine.z+2.75),abs(mine.z-3.21)));
      float arc = (atan(mine.y,mine.x)*6./3.14159265);
      float gap = abs(fract(arc+.5)-.5)*2.49;
      base *= 1.-.38*exp(-min(seat,gap)*16.);
      float width = max(.008,footprint);
      float lip = exp(-abs(gap-.065)/width)*min(.014/width,1.);
      base += vec3(.34,.32,.30)*lip;
      rough = mix(rough,.17,.62*lip);
    }
  }
#endif
  // Dust in the seams of the plates.
  n=normalize(n-bumps*(turns[part]*(.75*sheet.xyz+.35*blot.zxy))+b*brushed*.035*(streaks+hair)); if (dot(n,view) < .02) n=normalize(n+view*(.02-dot(n,view)));
  vec2 near=textureLod(nook,gl_FragCoord.xy/resolution,0.).rg; near.x=mix(near.x,1.,.22); float open=near.x*(.25+.75*near.y)*mix(.35,1.,gaps);
  if (part == 1) open*=mix(.5,1.,smoothstep(.2,3.,mine.y));
  if (kind == mirror) {
    // The second mirror looks back at the first: there, small, stands the golden honeycomb.
    vec3 into=transpose(turns[2])*-view, out_=normalize(vec3(mine.xy*.26,-1.)), r=reflect(into,out_);
    float s=((${mirrorAt.toFixed(2)})-mine.z)/min(-.02,r.z); vec2 h=mine.xy+r.xy*s; vec3 c=mirrored(turns[2]*r,.1);
    if (length(h) < 6.) {
      const float w=${hexagon.toFixed(5)}; vec2 cell=vec2(w,w*1.7320508), a=mod(h,cell)-.5*cell, d=mod(h-.5*cell,cell)-.5*cell, q=dot(a,a) < dot(d,d) ? a : d, id=h-q; vec2 u=abs(q);
      float edge=.5*w-max(u.x,.5*u.x+.8660254*u.y), size=fwidth(edge), there=step(length(id),3.6)*step(.3,length(id));
      vec3 tilt=normalize(vec3(-h/${(2*focus).toFixed(1)}+.05*(fract(sin(dot(floor(id*9.+.5),vec2(3.1,7.7)))*vec2(91.,47.))-.5),1.)), back=reflect(r,tilt);
      vec3 seen=vec3(1.,.72,.30)*(.10+2.6*mirrored(turns[2]*back,.18));
      c=mix(vec3(.003),seen,there*smoothstep(.0,.03+size,edge));
    }
    color=vec4(1.-exp(-1.32*c),1.); return;
  }
  // A bent or bumpy pixel spreads its highlight.
  vec3 bend=fwidth(n); float a=clamp(rough*rough+min(.22,.5*dot(bend,bend)),.02,.9), along=max(.02,a*(1.-.75*brushed)), over=min(.95,a*(1.+1.1*brushed)+.10*brushed);
  float facing=max(.02,dot(n,view)), sun=max(0.,dot(n,starWay)); vec3 h=normalize(view+starWay);
  float light=sun > 0. ? litBy()*smoothstep(-.02,.06,dot(smooth_,starWay)) : 0.;
  vec3 f0=mix(vec3(.04),base,metal), skin=base*(1.-metal), f=f0+(1.-f0)*pow(1.-max(0.,dot(h,view)),5.), k=f0+(max(vec3(1.-rough),f0)-f0)*pow(1.-facing,5.);
  float shy=.5/(mix(2.*sun*facing,sun+facing,a)+1e-4);
  vec3 c=starKey*light*sun*(skin/3.14159*1.6+f*min(glitter(n,t,b,h,along,over),16.)*shy+base*metal*.045)*(part == 0 ? .55 : part == 1 ? mix(1.,.26,smoothstep(.7,.95,smooth_.y)) : 1.);
  // The hard light runs along whatever turns away from us on the side of the star.
  c+=starKey*light*pow(1.-max(0.,dot(smooth_,view)),4.)*smoothstep(0.,.3,sun)*(.09+.45*f0)*(part >= 2 ? 1. : .25);
  // What it mirrors, drawn out by the grooves. What lies in a nook mirrors its dark neighbours.
  vec3 r=reflect(-view,normalize(mix(n,normalize(view-t*dot(view,t)+1e-4),.45*brushed)));
  float shines=mix(open,1.,.15)*clamp(open+.25,0.,1.);
  // There is only one sun, and it is gold. The gas all around fills the shade with a weak blue.
  c+=(k*mirrored(r,rough)*shines*2.1+(skin+base*metal*.22)*mirrored(n,.95)*open*2.2)*vec3(.62,.72,.92);
#ifdef FILM_DETAIL
  if (filmDetail()>0. && part>0 && kind!=black && kind!=gold) {
    // Broad bounce from the blue planet and warm deck. Light catches
    // polished edges while the shadowed gaps retain their depth.
    float blueSide = max(0.,dot(n,vec3(-.34,.16,-.91)));
    float deckSide = max(0.,-.80*n.y-.45*n.z);
    c += open*open*base*(vec3(.023,.038,.052)+vec3(.076,.135,.21)*blueSide+vec3(.36,.17,.061)*deckSide);
    c += shines*(.24+.76*f0)*vec3(.14,.26,.45)*pow(1.-facing,4.);
  }
#endif
  if (kind == gold) {
    // The great mirror: each segment looks a little another way, so each one holds another piece of sky. A lamp at the second mirror tests it before the work begins.
    vec3 lean=.055*(fract(sin(chance*vec3(917.,413.,731.))*4375.5)-.5), g=normalize(smooth_+turns[2]*lean), back=reflect(-view,g);
    vec3 v=turns[2]*vec3(0.,0.,${(secondAt-.1).toFixed(2)})+stands[2]-point; float d=dot(v,v); v/=sqrt(d); float hits=pow(max(0.,dot(back,v)),16.), soft_=max(0.,dot(g,v));
    // It also mirrors its own tube: the dark wall, the second mirror and the four blades that hold it.
    vec3 q=mine, w=transpose(turns[2])*back; vec2 atMouth=q.xy+w.xy/max(.05,w.z)*(3.6-q.z), atSecond=q.xy+w.xy/max(.05,w.z)*(6.2-q.z), across=abs(vec2(atSecond.x+atSecond.y,atSecond.x-atSecond.y))*.7071;
    float reaches=length(atMouth), blades=smoothstep(.05,.11,min(across.x,across.y)), sees=(1.-.60*smoothstep(4.1,4.9,reaches))*mix(1.,blades*.75+.25,smoothstep(4.4,4.,length(atSecond)))*mix(.18,1.,smoothstep(.52,.66,length(atSecond)));
    c=base*sees*(8.5*mirrored(back,.0)+flood*(soft_*.13+2.3*hits)*(60./(d+20.)))+base*.012;
    c*=.72+.56*chance; if (abs(dot(smooth_,turns[2]*vec3(0.,0.,1.))) < .8) c*=.35;
#ifdef FILM_DETAIL
    if (filmDetail()>0.) {
      // Slight variation of the deposited gold with incidence angle.
      vec3 film = .5+.5*cos(vec3(.5,2.,4.)+13.*dot(g,view)+chance);
      c *= vec3(1.,.90,.74)+.21*film;
      c += .21*base*mirrored(back,.14)*open;
    }
#endif
  }
  // The lamps for those who work here: small pools that fade fast.
  for (int i=0;i<${lit};i++) {
    vec3 v=lamps[i].xyz-point; float d=dot(v,v); if (d > 30.) continue; v/=sqrt(d); float s=max(0.,dot(n,v)); vec3 g=normalize(v+view);
    c+=mix(vec3(.50,.74,1.),vec3(1.,.89,.74),warm[i])*lamps[i].w*smoothstep(30.,8.,d)/(.05+d)*s*((skin+base*metal*.22)*2.4+f0*min(glitter(n,t,b,g,max(along,.08),max(over,.08)),12.)*.8)*(.25+.75*near.x);
  }
  color=vec4(1.-exp(-1.32*c),1.);
}`;
// Last the lens: what is nearest to it is a little out of focus.
const lensShader = `${head}
in vec2 uv;
uniform sampler2D drawn, depth, sky;
uniform vec2 resolution;
out vec4 color;
${farOff}
float blur(vec2 at) { return 4.5*smoothstep(19.,12.5,farOff(at))*smoothstep(.30,.02,at.y); }
void main() {
  // Where nothing stands before the sky it is taken as it was painted, or the stars would be soft.
  vec2 one=1.5/resolution; if (min(min(textureLod(depth,uv+one,0.).r,textureLod(depth,uv-one,0.).r),min(textureLod(depth,uv+vec2(one.x,-one.y),0.).r,textureLod(depth,uv+vec2(-one.x,one.y),0.).r)) == 1.) { color=textureLod(sky,uv,0.); return; }
  float mineBlur=blur(uv), most=max(mineBlur,blur(uv+vec2(0.,-9./900.))); vec3 c=vec3(0.); float all=0.;
  for (int y=-1;y<2;y++) for (int x=-1;x<2;x++) { float k=exp(-.75*float(x*x+y*y)); c+=k*texture(drawn,uv+vec2(x,y)*.8/resolution).rgb; all+=k; }
  c/=all;
  if (most < .25) { color=vec4(c,1.); return; }
  float w=1.; float a=6.2831853*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  for (int i=1;i<32;i++) { float r=sqrt(float(i)/32.)*most, t=2.399963*float(i)+a; vec2 at=uv+r*vec2(cos(t),sin(t))/vec2(1600.,900.); float k=smoothstep(r-1.,r+.3,max(blur(at),mineBlur*.0+min(blur(at),mineBlur))); c+=k*texture(drawn,at).rgb; w+=k; }
  color=vec4(c/w,1.);
}`;
// A photograph as a surface: how it leans, from how its brightness changes, and the brightness itself.
const leanShader = `${head}
in vec2 uv;
uniform sampler2D sky;
uniform vec2 resolution;
out vec4 color;
float high(vec2 o) { return dot(texture(sky,uv+o/resolution).rgb,vec3(.33)); }
void main() {
  float a=high(vec2(-1.5,0.)), b=high(vec2(1.5,0.)), c=high(vec2(0.,-1.5)), d=high(vec2(0.,1.5));
  color=vec4(clamp(vec2(b-a,d-c)*1.4,-1.,1.)*.5+.5,.5*high(vec2(0.))+.125*(a+b+c+d),1.);
}`;
const copyShader = `${head}
in vec2 uv;
uniform sampler2D sky;
out vec4 color;
void main() { color=texture(sky,uv); }`;

/** The shot lasts 5.27 s, and everything still moves a little at the cut. There is no state. */
export function createShipTelescope(gl, compile, { small = false, targetWidth, fineFrame = () => false } = {}) {
  const passes = {}, made = { textures:[], buffers:[], arrays:[] }, framebuffer = gl.createFramebuffer();
  const waitsFor = [], later = (...code) => { const pass = preloadPass(gl, ...code); waitsFor.push(pass); return pass; };
  const at = (p, name) => p.places[name] ??= gl.getUniformLocation(p.program, name);
  const bind = (p, pictures) => Object.entries(pictures).forEach(([name, image], unit_) => { gl.activeTexture(gl.TEXTURE0+unit_); gl.bindTexture(gl.TEXTURE_2D, image); gl.uniform1i(at(p, name), unit_); });
  const keep = (kind, one) => { made[kind].push(one); return one; };
  const picture = (w, h, format, smooth) => {
    const t = keep('textures', gl.createTexture()); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, smooth ? Math.floor(Math.log2(Math.max(w, h)))+1 : 1, format, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, smooth ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); return t;
  };
  const wrap = way => { for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, way); };
  let bare, model, corners = 0, room, near, plain, sharp, ground = {}, worn = {}, shadow;
  const fine = !small && hasFilmDetail(gl);
  let shadowSize;
  // Keep a single depth map. Resize only on a tier change, before
  // drawing the shadow and all of the surfaces that read it.
  function sizeShadow(width) {
    const size = small ? 2048 : fine && width >= 1920 ? 4096 : 3072;
    if (size === shadowSize) return;
    shadowSize = size;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, shadow);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, size, size, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
  }
  function paint(target, w, h) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, null, 0);
    gl.viewport(0, 0, w, h); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.bindVertexArray(bare); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, target); gl.generateMipmap(gl.TEXTURE_2D);
  }
  const sampling = small ? .6 : fine ? 1.12 : 1;
  const shape = builtAside(new URL('./ship-telescope-worker.mjs', import.meta.url), sampling, () => packedTelescope(sampling));
  const plates = globePlates(gl, (_, ...code) => later(...code), small), size = fine ? [2048, 1024] : [1024, 512];
  for (const [name, ...code] of [['sky', skyFragment], ['shadow', nothing, shadowVertex], ['model', fragment, vertex], ['depth', nothing, vertex], ['copy', copyShader], ['nook', nookShader], ['calm', calmShader], ['lens', lensShader], ['around', aroundShader], ['lean', leanShader]]) passes[name] = { pass:later(...code), places:{}, get program() { return this.pass.program; } };
  const night = createNightSky(gl, (_, ...code) => later(...code), { small });
  let compiled = false; Promise.all(waitsFor.map(pass => pass.settled)).then(() => { compiled = true; });
  // Each step of the preparation says whether it is done.
  const building = [
    () => compiled,
    () => night.advance(),
    ...plates.map(({ name, painter }) => () => { bare ??= keep('arrays', gl.createVertexArray()); const { program } = painter.background, t = picture(...size, gl.RGBA8, true); wrap(gl.REPEAT); gl.useProgram(program); for (const [name_, ...v] of [['origin', 0, 0], ['unit', 1/size[0], 1/size[1]], ['size', ...size]]) gl.uniform2f(gl.getUniformLocation(program, name_), ...v); paint(t, ...size); gl.deleteProgram(program); ground[name] = t; return true; }),
    () => {
      if (!shape.result) return false;
      corners = shape.result.byteLength/packed; model = keep('arrays', gl.createVertexArray()); gl.bindVertexArray(model); gl.bindBuffer(gl.ARRAY_BUFFER, keep('buffers', gl.createBuffer())); gl.bufferData(gl.ARRAY_BUFFER, shape.result, gl.STATIC_DRAW);
      for (const [slot, size, kind, whole, from] of [[0, 3, gl.FLOAT, false, 0], [1, 4, gl.BYTE, true, 12], [2, 2, gl.UNSIGNED_BYTE, true, 16]]) { gl.enableVertexAttribArray(slot); gl.vertexAttribPointer(slot, size, kind, whole, packed, from); }
      gl.bindVertexArray(null); return true;
    },
    () => {
      shadow = keep('textures', gl.createTexture());
      sizeShadow(targetWidth);
      for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, f, gl.LINEAR);
      wrap(gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
      // The shadow as plain numbers, to ask how far away what hides the star is.
      plain = gl.createSampler(); for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.samplerParameteri(plain, f, gl.NEAREST);
      // One looks along the hull, where a pixel is far longer than wide.
      sharp = gl.createSampler(); const few = gl.getExtension('EXT_texture_filter_anisotropic'); gl.samplerParameteri(sharp, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); if (few) gl.samplerParameterf(sharp, few.TEXTURE_MAX_ANISOTROPY_EXT, 8); return true; },
    textures => { const p = passes.around, wide = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'); near = picture(1024, 512, wide ? gl.RGBA16F : gl.RGBA8, true); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.useProgram(p.program); bind(p, { nebula:textures.get('space') }); paint(near, 1024, 512); return true; },
    ...['hull', 'alloy'].map(name => textures => { const p = passes.lean, t = picture(1024, 1024, gl.RGBA8, true), few = gl.getExtension('EXT_texture_filter_anisotropic'); wrap(gl.REPEAT); if (few) gl.texParameterf(gl.TEXTURE_2D, few.TEXTURE_MAX_ANISOTROPY_EXT, 4); gl.useProgram(p.program); bind(p, { sky:textures.get(name) }); gl.uniform2f(at(p, 'resolution'), 1024, 1024); paint(t, 1024, 1024); worn[name] = t; return true; }),
  ];
  // The star looks at the telescope and the hull around it.
  const side = unit(cross([0, 1, 0], starWay)), upright = cross(starWay, side), middle = [stationAt.place[0]+1, 4.5, stationAt.place[2]], wide = 21, deep = 60, dot = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const fromStar = [0, 1, 2].flatMap(i => [side[i]/wide, upright[i]/wide, -starWay[i]/deep, 0]).concat([-dot(side, middle)/wide, -dot(upright, middle)/wide, dot(starWay, middle)/deep, 1]);
  const enlarge = (p, { larger, around, to }) => { gl.uniform1f(at(p, 'larger'), larger); gl.uniform2f(at(p, 'holds'), around[0], 900-around[1]); gl.uniform2f(at(p, 'goes'), to[0], 900-to[1]); };
  function paintSky(textures, look, w, h, { zoom, disc, next }) {
    const p = passes.sky, to = wayTo(planetAt), right = unit(cross([0, 1, 0], to)), above = cross(to, right), lean = .287, opens = .161, rise = Math.sqrt(1-opens*opens);
    // The planet's axis leans to the left, and its ring opens towards us as in the window.
    const axis = [0, 1, 2].map(i => rise*(Math.cos(lean)*above[i]-Math.sin(lean)*right[i])-opens*to[i]), x = unit(cross(to, axis)).map(v => -v), z = cross(x, axis), into = v => [x, axis, z].map(b => b[0]*v[0]+b[1]*v[1]+b[2]*v[2]);
    gl.useProgram(p.program); gl.uniform2f(at(p, 'resolution'), w, h); gl.uniformMatrix3fv(at(p, 'look'), false, look); gl.uniform3fv(at(p, 'stand'), into(to.map(v => -v*far))); gl.uniformMatrix3fv(at(p, 'toPlanet'), false, [...x, ...axis, ...z]); gl.uniform3fv(at(p, 'light'), into(starWay));
    enlarge(p, zoom); gl.uniform4f(at(p, 'moonDisc'), disc[0], 900-disc[1], disc[2], next?.radius ?? 1); gl.uniformMatrix3fv(at(p, 'bandFrame'), false, band);
    bind(p, { nebula:textures.get('space'), clouds:textures.get('clouds'), bandPicture:night.band, moonPicture:next?.picture ?? textures.get('space'), ...ground }); gl.bindVertexArray(bare); gl.drawArrays(gl.TRIANGLES, 0, 3);
    // The stars are points, however much the picture is enlarged. With it one sees fainter ones.
    night.drawStars({ look, band, focal, middle:[800, horizon], strength:.62*Math.sqrt(zoom.larger), larger:zoom.larger, around:zoom.around, to:zoom.to, behind:true, share:.5 });
  }
  // Pictures of the size of the film: how far everything is, how open it lies, and the drawing itself with smooth edges.
  function makeRoom(w, h, across, down) {
    // The model can sit at 2304 across while the sky changes size.
    if (room?.w === w && room.h === h && room.across === across) return;
    leaveRoom();
    const sheet = (format, part = 1) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, format, Math.ceil(w/part), Math.ceil(h/part)); const f = format === gl.RGBA8 ? gl.LINEAR : gl.NEAREST; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f); wrap(gl.CLAMP_TO_EDGE); return t; };
    const many = format => { const b = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, b); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, Math.min(4, gl.getParameter(gl.MAX_SAMPLES)), format, w, h); return b; };
    room = { w, h, across, depth:sheet(gl.DEPTH_COMPONENT24), first:sheet(gl.RGBA8, 2), nook:sheet(gl.RGBA8), drawn:sheet(gl.RGBA8), sky:sheet(gl.RGBA8, w/across), color:many(gl.RGBA8), deep:many(gl.DEPTH_COMPONENT24), many:gl.createFramebuffer() };
    gl.bindFramebuffer(gl.FRAMEBUFFER, room.many); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, room.color); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, room.deep);
  }
  function leaveRoom() { if (!room) return; for (const t of [room.depth, room.first, room.nook, room.drawn, room.sky]) gl.deleteTexture(t); gl.deleteRenderbuffer(room.color); gl.deleteRenderbuffer(room.deep); gl.deleteFramebuffer(room.many); room = undefined; }
  return {
    pictures:['space', 'clouds', 'hull', 'alloy'],
    /** One step of the preparation. True once all is ready. */
    advance(textures) { if (building.length && building[0](textures)) building.shift(); return !building.length; },
    /** NEXT is the picture of the moon that follows, once we go there: { picture, disc:[x, y, radius] where it has to stand now, radius of the moon in the picture }. */
    draw(seconds, textures, { next } = {}) {
      const zoom = zoomAt(seconds, next?.disc), sky = { zoom, next, disc:[...zoom.to, moonFromHere*zoom.larger] };
      const across = gl.drawingBufferWidth, down = gl.drawingBufferHeight;
      const { place:stood, aside:yaw } = eyeAt(seconds), look = [Math.cos(yaw), 0, -Math.sin(yaw), 0, 1, 0, Math.sin(yaw), 0, Math.cos(yaw)];
      // With no more hull in view there is no shadow, depth or
      // multisampled model to resolve. Go straight to the film.
      if (zoom.larger > 5) {
        leaveRoom();
        gl.disable(gl.DEPTH_TEST);
        gl.disable(gl.CULL_FACE);
        gl.disable(gl.BLEND);
        gl.viewport(0, 0, across, down);
        paintSky(textures, look, across, down, sky);
        gl.bindVertexArray(null);
        gl.activeTexture(gl.TEXTURE0);
        return;
      }
      sizeShadow(fineFrame() ? across : 0);
      const target = gl.getParameter(gl.FRAMEBUFFER_BINDING);
      const finer = small ? 1 : Math.min(1.2, Math.max(.87, 2304/across));
      const W = Math.round(across*finer), H = Math.round(down*finer);
      const { aside, up } = aimAt(seconds), [ca, sa, cu, su] = [Math.cos(aside), Math.sin(aside), Math.cos(up), Math.sin(up)], [x, , z] = stationAt.place;
      const fork = [ca, 0, -sa, 0, 1, 0, sa, 0, ca], tube = [ca, 0, -sa, -sa*su, cu, -ca*su, sa*cu, su, ca*cu], turns = [1, 0, 0, 0, 1, 0, 0, 0, 1, ...fork, ...tube, ...tube, ...tube], out = slidesAt(seconds).flatMap(d => [x+d*tube[6], stationAt.high+d*tube[7], z+d*tube[8]]), stands = [0, 0, 0, x, 0, z, x, stationAt.high, z, ...out];
      const glowing = working.flatMap(([on, a, b, c, strong]) => { const m = turns.slice(9*on, 9*on+9), o = stands.slice(3*on, 3*on+3), lift = on === parts.tube ? [a, b, c-.12] : [a, b+.05, c-.10]; return [...[0, 1, 2].map(i => o[i]+m[i]*lift[0]+m[3+i]*lift[1]+m[6+i]*lift[2]), strong]; });
      const begin = p => { gl.useProgram(p.program); gl.uniformMatrix3fv(at(p, 'turns[0]'), false, turns); gl.uniform3fv(at(p, 'stands[0]'), stands); gl.uniformMatrix4fv(at(p, 'fromStar'), false, fromStar); };
      gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.clearDepth(1);
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadow, 0);
      gl.viewport(0, 0, shadowSize, shadowSize); gl.clear(gl.DEPTH_BUFFER_BIT); begin(passes.shadow); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2); gl.bindVertexArray(model); gl.drawArrays(gl.TRIANGLES, 0, corners); gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, null, 0);
      makeRoom(W, H, across, down);
      const onto = (image, depth = null) => { gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, image, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0); gl.viewport(0, 0, W, H); };
      const whole = (name, pictures) => { const p = passes[name]; gl.disable(gl.DEPTH_TEST); gl.useProgram(p.program); bind(p, pictures); gl.uniform2f(at(p, 'resolution'), W, H); gl.bindVertexArray(bare); gl.drawArrays(gl.TRIANGLES, 0, 3); };
      const solid = p => { gl.enable(gl.DEPTH_TEST); begin(p); enlarge(p, zoom); gl.uniform3fv(at(p, 'eye'), stood); gl.uniformMatrix3fv(at(p, 'look'), false, look); gl.bindVertexArray(model); };
      gl.disable(gl.DEPTH_TEST); onto(room.sky); gl.viewport(0, 0, across, down); paintSky(textures, look, across, down, sky);
      onto(null, room.depth); gl.clear(gl.DEPTH_BUFFER_BIT); solid(passes.depth); gl.drawArrays(gl.TRIANGLES, 0, corners);
      onto(room.first); gl.viewport(0, 0, Math.ceil(W/2), Math.ceil(H/2)); gl.useProgram(passes.nook.program); enlarge(passes.nook, zoom); whole('nook', { depth:room.depth }); onto(room.nook); whole('calm', { nook:room.first, depth:room.depth });
      gl.bindFramebuffer(gl.FRAMEBUFFER, room.many); gl.viewport(0, 0, W, H); gl.clear(gl.DEPTH_BUFFER_BIT); whole('copy', { sky:room.sky });
      // First only how far everything is, so that nothing hidden is lit.
      solid(passes.depth); gl.colorMask(false, false, false, false); gl.drawArrays(gl.TRIANGLES, 0, corners); gl.colorMask(true, true, true, true);
      const p = passes.model; solid(p); gl.uniform4fv(at(p, 'lamps[0]'), glowing); gl.uniform1f(at(p, 'flood'), floodAt(seconds)); gl.uniform1fv(at(p, 'warm[0]'), working.map(l => l[5])); gl.uniform2f(at(p, 'resolution'), W, H);
      bind(p, { armour:textures.get('hull'), plates:worn.hull, alloy:worn.alloy, shadow, surroundings:near, nook:room.nook, raw:shadow }); gl.bindSampler(0, sharp); gl.bindSampler(6, plain); gl.drawArrays(gl.TRIANGLES, 0, corners); gl.bindSampler(0, null); gl.bindSampler(6, null);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, room.many); onto(room.drawn); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, room.many); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, framebuffer); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      // Drawn finer than the film and gathered here, so that thin bars and edges stay whole while everything turns.
      gl.bindFramebuffer(gl.FRAMEBUFFER, target); gl.viewport(0, 0, across, down); whole('lens', { drawn:room.drawn, depth:room.depth, sky:room.sky });
      gl.bindVertexArray(null); gl.activeTexture(gl.TEXTURE0);
    },
    release() { night.release(); shape.cancel(); leaveRoom(); for (const one of [plain, sharp]) if (one) gl.deleteSampler(one); Object.values(passes).forEach(p => gl.deleteProgram(p.program)); made.textures.forEach(t => gl.deleteTexture(t)); made.buffers.forEach(b => gl.deleteBuffer(b)); made.arrays.forEach(a => gl.deleteVertexArray(a)); gl.deleteFramebuffer(framebuffer); },
  };
}
