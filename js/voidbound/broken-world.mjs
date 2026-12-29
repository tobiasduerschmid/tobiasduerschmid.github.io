import { bulkNoise, latticeNoise } from './orbit-noise.mjs';
import { filmDetail, hasFilmDetail } from './film-detail.mjs';

// The ringed planet: highlands of dark basalt with ranges and craters, plains that
// old lava has filled, and a crust that is broken along a net of glowing canyons, with
// a coarse ring of rubble and ice. Lengths are in radii of the planet.
//
// Its ground is painted once on a map of the globe: once around from left to
// right, the poles below and above. The first map holds the colour of the
// ground and how hot it is, the second the slope of the relief to the east and
// north, the warmth of the rock beside the lava, and the height.
const steepest = 2.5, lowest = -.14, highest = .20;

/** The shape of the ground and its lava at a place of the globe. Needs lattice and lump. */
const crustShapes = `
// The finest shape that the map can hold.
float pixel;
// Bowls of all sizes with a raised lip.
float bowls(vec3 p) {
  vec3 cell=floor(p);
  float height=0.;
  for (int z=-1;z<=1;z++) for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++) {
    vec3 c=cell+vec3(x,y,z);
    vec4 h=lattice(c.xy+c.z*vec2(61.,29.));
    float size=.2+.5*h.w*h.w, r=length(p-c-.2-.6*h.xyz)/size;
    if (r<1.6) height+=size*(r<1. ? .9*(r*r-1.)+.28 : .28*exp(-9.*(r-1.)*(r-1.)-1.8*(r-1.)));
  }
  return height;
}
// Ranges with sharp crests, whose side ridges get finer the higher they stand.
float ranges(vec3 p,int octaves,float fine) {
  float sum=0., weight=.5, keep=1.;
  for (int i=0;i<octaves;i++) {
    float crest=1.-abs(lump(p));
    crest*=crest;
    sum+=weight*crest*keep*smoothstep(1.,.35,fine);
    keep=clamp(1.7*crest,0.,1.);
    p=mat3(0.,1.6,1.2,-1.6,.72,-.96,-1.2,-.96,1.28)*p+11.7;
    fine*=2.;
    weight*=.53;
  }
  return sum;
}
// The net along which the crust has broken: the distance to the nearest
// border between two plates, and the number of the plate.
vec2 border(vec3 p) {
  vec3 cell=floor(p);
  float first=9., second=9., mine=0.;
  for (int z=-1;z<=1;z++) for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++) {
    vec3 c=cell+vec3(x,y,z);
    vec4 h=lattice(c.xy+c.z*vec2(47.,83.));
    float d=length(p-c-h.xyz);
    if (d<first) { second=first; first=d; mine=h.w; } else second=min(second,d);
  }
  return vec2(second-first,mine);
}
// Everything that both maps need to know about a place.
struct Ground { float height; float heat; float warmth; float ash; float plain; };
Ground groundAt(vec3 m,bool full) {
  Ground g;
  vec3 bend=vec3(lumps(m*3.1,5,3.1*pixel),lumps(m*3.1+9.,5,3.1*pixel),lumps(m*3.1+21.,5,3.1*pixel));
  float high=lumps(m*1.6+.35*bend+2.,5,1.6*pixel);
  g.plain=smoothstep(.02,-.22,high);
  // The great canyons. Some have cooled, some still run.
  vec3 bent=m+.105*bend+.020*vec3(lumps(m*13.,4,13.*pixel),lumps(m*13.+9.,4,13.*pixel),lumps(m*13.+21.,4,13.*pixel));
  vec2 net=border(bent*2.2);
  float wide=.020+.045*smoothstep(-.3,.6,lump(m*3.3+5.));
  float canyon=exp(-net.x*net.x/(wide*wide*9.));
  g.height=.095*smoothstep(-.25,.45,high)*ranges(m*3.4+.4*bend,9,3.4*pixel)
    +.05*high+.042*bowls(m*3.4)*(1.-.6*g.plain)+.024*bowls(m*8.3+5.)*smoothstep(.3,.1,8.*pixel)*(1.-.75*g.plain)
    +.010*lumps(m*24.,5,24.*pixel)*(1.-.6*g.plain)-.085*canyon;
#ifdef FILM_DETAIL
  // Fractured outcrops follow the folds of the original terrain. Bake the
  // same relief into the slopes, shadow map and exposed edges of the planet.
  float crags=ranges(m*54.+3.6*bend,3,54.*pixel);
  g.height+=.0052*(crags-.40)*(.95-.55*g.plain+.25*canyon);
#endif
  if (!full) return g;
  float alive=smoothstep(-.28,.30,lump(m*1.9+4.)+.45*lump(m*4.7));
  float least=1.5*pixel;
  // Along a canyon the lava rises in some places and has sunk away in others.
  float risen=smoothstep(-.42,.22,lump(m*4.1+13.)+.45*lump(m*10.3+2.));
  float river=exp(-net.x/(wide*(.22+.30*risen)+least*2.3))*min(1.,wide/(wide+2.*least))*(.10+.90*risen);
  // Streams wind through the plains, with a skin of cooled lava that tears.
  float wind=abs(lumps(bent*4.4+3.,6,4.4*pixel)), thin=.011+.018*smoothstep(-.1,.6,lump(m*7.));
  float stream=exp(-wind/(thin+least*2.))*min(1.,thin/(thin+least))*(.25+.75*g.plain);
  float small=abs(lumps(bent*11.+7.,5,11.*pixel));
  stream=max(stream,.7*exp(-small/(.012+4.*pixel))*min(1.,.014/(.014+2.*pixel))*g.plain);
  // Lakes of lava carry plates of crust that drift apart.
  float lake=smoothstep(.24,.42,lumps(m*2.7+31.+.3*bend,4,2.7*pixel))*g.plain;
  vec2 floes=border(bent*17.+.8*bend);
  float cracks=exp(-floes.x/(.055+22.*pixel))*(.35+.65*floes.y)+.16*floes.y;
  float skin=.55+.65*lumps(m*31.,4,31.*pixel);
  float heat=max(river*(.55+.6*alive),max(stream*.85,lake*cracks))*clamp(skin+.35*alive,.12,1.25);
  g.heat=min(1.2,heat*(.18+1.05*alive))/1.2;
  g.warmth=clamp(max(exp(-net.x/(5.*wide)),max(.85*lake,.6*exp(-wind/.09)*g.plain))*alive,0.,1.);
  g.ash=.5+.5*lumps(m*3.7+3.,6,3.7*pixel);
  return g;
}`;

const crustShader = `#version 300 es
precision highp float;
precision highp int;
out vec4 color;
uniform vec2 origin;
uniform vec2 unit;
${latticeNoise}
${bulkNoise}
${crustShapes}
void main() {
  vec2 at=origin+gl_FragCoord.xy*unit;
  float around=6.2831853*at.x, height=3.14159265*(at.y-.5);
  vec3 m=vec3(sin(around)*cos(height),sin(height),cos(around)*cos(height));
  vec3 east=vec3(cos(around),0.,-sin(around)), north=cross(m,east);
  pixel=3.14159265*unit.y;
  Ground here=groundAt(m,true);
#ifdef RELIEF
  float e=max(.0015,pixel);
  vec2 slope=(vec2(groundAt(m+e*east,false).height,groundAt(m+e*north,false).height)-here.height)/e;
  color=vec4(.5+.5*clamp(slope/${steepest.toFixed(1)},-1.,1.),here.warmth,(here.height-(${lowest}))/${(highest-lowest).toFixed(2)});
#else
  // Basalt, grey ash on the heights, and sulphur the colour of ochre around the lava.
  vec3 rock=mix(vec3(.105,.105,.120),vec3(.36,.31,.27),here.ash*(1.-.55*here.plain));
  float yellow=smoothstep(.30,.75,here.warmth)*smoothstep(.35,.8,here.ash)*(1.-here.plain);
  rock=mix(rock,vec3(.50,.36,.15),.62*yellow);
#ifdef FILM_DETAIL
  // Old lava flows weather into layers of rust and grey tuff. Follow the
  // contours of the land and fade bands narrower than the map can hold.
  float grain=lumps(m*86.+11.,3,86.*pixel);
  float bed=330.*here.height+3.2*lump(m*19.+24.)+.8*grain;
  float strata=cos(bed)*(1.-smoothstep(1.3,3.1,fwidth(bed)));
  rock*=vec3(1.)+.48*grain+vec3(.17,.13,.085)*strata*(1.-.8*here.plain);
  // A raft of cooled crust only shades part of a river. Keep its average
  // glow on the globe map where a texel covers the whole channel.
  float rafts = 1.-smoothstep(.0015,.003,pixel);
  here.heat*=mix(1.,.89+.24*grain,rafts*smoothstep(.18,.68,here.heat));
#endif
  color=vec4(rock*clamp(.72+5.*here.height,.28,1.6),here.heat);
#endif
}`;

const reliefShader = crustShader.replace('out vec4 color;','out vec4 color;\n#define RELIEF');

export function globePlates(gl,compile,compact) {
  const size=compact ? [1024,512] : [1536,768];
  return [['crust',crustShader],['relief',reliefShader]]
    .map(([name,shader])=>({ name, painter:{ background:compile(gl,shader) }, size, corner:[0,0],
      unit:size.map(texels=>1/texels), repeat:true }));
}

// The buoy and ship pass the same face of the globe. In onMap coordinates
// their longitudes run from -.51 to .04 after spin, across the map seam.
// Leave a margin for the crossfade back to the full globe at either end.
const closeFace = { from:[-.545,.14], to:[.085,.86] };
const originalFace = { from:[-.15,.14], to:[.55,.86] };
export const nearFace = gl => hasFilmDetail(gl) ? closeFace : originalFace;

/** The fine part of the globe. FROM and TO are its corners as shares of the map. */
export const nearPictures = ['crust-near','relief-near'];
export function nearPlates(gl,compile,{ from, to },size=[4096,2560]) {
  return [crustShader,reliefShader].map((shader,i)=>({ name:nearPictures[i], painter:{ background:compile(gl,shader) }, size,
    corner:from, unit:size.map((texels,k)=>(to[k]-from[k])/texels), repeat:true }));
}

// Thousands of ringlets, like the grooves of a record: how often they come, how strong they are
// and a number of their own. From afar only the first three are wider than a pixel.
const grooves = [[8,.44,3],[21,.36,5],[57,.30,8],[150,.27,11],[410,.24,14],[1100,.20,17]];
// Empty lanes, as if cut with a knife: the middle of each and half its width.
const cuts = [[1.392,.0030],[1.476,.0017],[1.553,.0044],[1.668,.0024],[1.951,.0040],[2.031,.0019],[2.187,.0034]];
/** The ring, as fine as one sees it from FAR away or close by. It needs noise, band and turn of planet.mjs and the uniform time. */
export const ringShapes = far => `
// Where the ring ends.
const float ringEnd = 2.34;
// One size of ringlet, from -1 to 1. Where it gets finer than BLUR it fades.
float ringlets(float orbit,float often,float seed,float blur) {
  return (2.*noise(vec2(orbit*often,seed))-1.)*smoothstep(.55,.16,blur*often);
}
// How much stands in the way at PLACE in the plane of the ring, with nothing
// smaller than BLUR.
float ringMatter(vec2 place,float blur) {
  // All of it turns as one, or its clumps would be wound up in time.
  place=turn(.013*time)*place;
  float orbit=length(place), along=atan(place.y,place.x);
  // Moonlets have swept two gaps, and they draw small waves into their edges.
  float wave=orbit+.0032*sin(23.*along+31.*orbit)*exp(-abs(orbit-1.83)/.10)+.0014*sin(47.*along)*exp(-abs(orbit-2.10)/.04);
  float lane=smoothstep(1.23,1.36,wave)*smoothstep(ringEnd,2.18,wave);
  lane*=1.-.97*band(wave,1.775,1.885,blur)+.34*band(wave,1.824,1.831,blur);
  lane*=1.-.88*band(wave,2.092,2.110,blur);
  float crowd=.56${grooves.slice(0,far ? 3 : 6).map(([often,strong,seed])=>`+${strong.toFixed(2)}*ringlets(wave,${often}.,${seed}.,blur)`).join('')};
${far ? `#ifdef FILM_DETAIL
  // A few narrower lanes can be distinguished through the bridge glass.
  // The same radial footprint filters them as the view turns edge-on.
  if (filmDetail() > 0.) crowd+=.20*ringlets(wave,81.,15.,blur)+.13*ringlets(wave,128.,21.,blur);
#endif` : ''}
  return 1.30*lane*clamp(crowd,.03,1.7);
}
// The lanes as they look from near and far: what is dense hides what is thin beside it, so
// they stand out from each other.
float ringLane(vec2 place,float blur) {
  float matter=ringMatter(place,blur), orbit=length(place);
${cuts.map(([middle,half])=>`  matter*=1.-.85*band(orbit,${(middle-half).toFixed(4)},${(middle+half).toFixed(4)},blur);`).join('\n')}
  return 1.25*pow(matter/1.25,1.5);
}
// The shade of the dust changes from lane to lane.
float ringShade(float orbit,float blur) {
  return .5+.25*ringlets(orbit,13.,4.,blur)+.15*ringlets(orbit,61.,6.,blur)${far ? '' : '+.1*ringlets(orbit,240.,9.,blur)'};
}
// Rust inside, sand in the middle, ice towards the rim.
vec3 ringTint(float orbit,float shade) {
  float out_=smoothstep(1.30,2.25,orbit+.10*(shade-.5));
  return mix(mix(vec3(.58,.37,.23),vec3(.70,.57,.43),smoothstep(0.,.5,out_)),vec3(.64,.67,.72),smoothstep(.45,1.,out_))*(.55+.9*shade);
}
// What the lava of the planet throws on the ring.
vec3 ringEmber(float orbit) { return vec3(.40,.070,.012)*(.9/(orbit*orbit*orbit)+1.3*smoothstep(1.62,1.24,orbit)); }
`;

// The planet in the sky. It needs lattice, noise, band, turn and sunlight of
// planet.mjs, the uniform time and the samplers crust and relief. M is a
// place on the globe with the axis along y, seen from the ship along z, and
// STAR the direction of the star there. SHADE is what the ring leaves of it.
const brokenWorldWith = maps => `
${filmDetail}
// There is iron rust in its rock, and it reddens the light of the lava a little.
const vec3 ruddy = vec3(1.55,.84,.70), redder = vec3(1.08,.84,.80);
${maps}
${bulkNoise}
// The cracks breathe, each part in its own slow rhythm.
float breath(vec3 g) {
  vec3 part=vec3(lump(g*2.1+3.),lump(g*2.1+17.),lump(g*2.9+31.));
  vec3 beat=sin(time*vec3(.98,.73,.55)+7.*part.yzx);
  return clamp(.74+1.05*dot(part,beat),.22,1.3);
}
vec3 brokenGround(vec3 m, vec3 star, float shade) {
  float turned = .014*time+1.1;
  // The seam of the angle stays on the far side.
  vec2 at = vec2(atan(m.x,m.z)-turned,asin(clamp(m.y,-1.,1.)))/vec2(6.2831853,3.14159265)+vec2(0.,.5);
  vec4 rock = rockAt(at), form = formAt(at);
  vec3 east = normalize(vec3(m.z,0.,-m.x)), north = cross(m,east);
  vec2 slope = (2.*form.xy-1.)*${steepest.toFixed(1)};
  vec3 up = normalize(m-slope.x*east-slope.y*north);
  float lit = dot(m,star);
  float exposed = smoothstep(-.04,.62,dot(up,star))*smoothstep(-.09,.08,lit)*shade;
  vec3 day = mix(vec3(1.2,.52,.24),vec3(1.6,1.22,.86),smoothstep(-.05,.42,lit))*exposed;
  // The night is lit by the ocean of the planet below, and a little by the
  // glowing clouds of gas all around.
  float ocean = .5+.5*dot(up,vec3(.1,-.78,.62));
  vec3 night = vec3(.36,.43,.56)*(.3+.7*ocean*ocean);
  vec3 g = m;
  g.xz = turn(turned)*g.xz;
  float region = smoothstep(-.3,.35,lump(g*1.9+4.)+.3*lump(g*5.));
  float alive = region*breath(g), heat = 1.2*rock.a*alive;
  vec3 glow = vec3(.62,.145,.028)*heat+vec3(.5,.3,.1)*heat*heat*heat+vec3(.05,.01,.002)*alive
    +vec3(1.1,.3,.07)*rock.rgb*form.z*alive;
#ifdef FILM_DETAIL
  if (filmDetail() > 0.) {
    float ledge = dot(up-m,vec3(.35,.77,-.32));
    float face = clamp(1.+.72*ledge,.56,1.46);
    night *= face;
    glow += vec3(.38,.092,.013)*heat*(.24+.76*smoothstep(.08,.47,heat));
    glow += vec3(.079,.021,.005)*form.z*alive*face*min(1.,length(slope));
  }
#endif
  // Only the light of the star passes the collector.
  return rock.rgb*ruddy*(1.15*day+night)*sunlight()+glow*redder*(1.-exposed);
}
${ringShapes(true)}`;

/** The planet as every window shows it. */
export const brokenWorld = brokenWorldWith(`
vec4 rockAt(vec2 at) { return texture(crust,at); }
vec4 formAt(vec2 at) { return texture(relief,at); }`);

// What no map of the globe can hold: blocks of basalt with cracks between them, on a tile.
// X are the cracks between the large blocks, Y those between the small ones, Z the shade
// of a block and W its grain.
const blockShader=`#version 300 es
precision highp float;
precision highp int;
out vec4 color;
uniform vec2 origin;
uniform vec2 unit;
${latticeNoise}
vec4 around(vec2 cell,float cells,float layer) { return lattice(mod(cell,cells)+layer*vec2(173.,71.)); }
float smooth_(vec2 p,float cells,float layer) {
  vec2 i=floor(p), f=p-i;
  f=f*f*(3.-2.*f);
  float a=around(i,cells,layer).x, b=around(i+vec2(1.,0.),cells,layer).x, c=around(i+vec2(0.,1.),cells,layer).x, d=around(i+1.,cells,layer).x;
  return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
}
// The distance to the nearest gap between two blocks, and the number of the block.
vec2 blocks(vec2 p,float cells,float layer) {
  vec2 cell=floor(p), mine=vec2(0.);
  float first=9., gap=9., number=0.;
  for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++) {
    vec4 h=around(cell+vec2(x,y),cells,layer);
    vec2 d=cell+vec2(x,y)+.1+.8*h.xy-p;
    if (dot(d,d)<first) { first=dot(d,d); mine=d; number=h.z; }
  }
  for (int y=-2;y<=2;y++) for (int x=-2;x<=2;x++) {
    vec4 h=around(cell+vec2(x,y),cells,layer);
    vec2 d=cell+vec2(x,y)+.1+.8*h.xy-p, off=d-mine;
    if (dot(off,off)>.0001) gap=min(gap,dot(.5*(mine+d),normalize(off)));
  }
  return vec2(gap,number);
}
void main() {
  vec2 at=origin+gl_FragCoord.xy*unit;
  vec2 bent=at+.020*(vec2(smooth_(at*24.,24.,1.),smooth_(at*24.,24.,2.))-.5)+.008*(vec2(smooth_(at*80.,80.,3.),smooth_(at*80.,80.,4.))-.5);
  vec2 large=blocks(bent*9.,9.,5.), small=blocks(bent*31.,31.,6.);
  float grain=.5*smooth_(at*64.,64.,7.)+.3*smooth_(at*160.,160.,8.)+.2*smooth_(at*390.,390.,9.);
  color=vec4(exp(-large.x*(18.+30.*grain)),exp(-small.x*(10.+16.*grain)),.6*large.y+.4*small.y,grain);
}`;
export const blockPicture='crust-blocks';
export function blockPlate(gl,compile) {
  return { name:blockPicture, painter:{ background:compile(gl,blockShader) }, size:[1024,1024], corner:[0,0], unit:[1/1024,1/1024], repeat:true };
}

// The same ground for a camera close by: the long shadows of a low star, the mountains
// on the horizon, canyons that go deep, and lava that shows between blocks of cooled crust.
const nearGround = `
uniform sampler2D crustBlocks;
vec2 onMap(vec3 m) {
  return vec2(atan(m.x,m.z)-.014*time-1.1,asin(clamp(m.y,-1.,1.)))/vec2(6.2831853,3.14159265)+vec2(0.,.5);
}
// How high the ground stands, on a level of the maps.
float standing(vec2 at,float level) {
  vec2 place;
  float share=insideNear(at,place);
  float seen=share < 1. ? textureLod(relief,at,max(0.,level-1.3)).a : 0.;
  if (share > 0.) seen=mix(seen,textureLod(reliefNear,place,level).a,share);
  return ${lowest}+${(highest-lowest).toFixed(2)}*seen;
}
// The blocks lie on the three sides of a cube, so that none of them is drawn out.
vec4 blocksAt(vec3 p,vec3 px,vec3 py,vec3 share) {
  vec4 sum=vec4(0.);
  if (share.x > .03) sum+=share.x*textureGrad(crustBlocks,p.yz,px.yz,py.yz);
  if (share.y > .03) sum+=share.y*textureGrad(crustBlocks,p.zx+.37,px.zx,py.zx);
  if (share.z > .03) sum+=share.z*textureGrad(crustBlocks,p.xy+.71,px.xy,py.xy);
  return sum;
}
#ifdef FILM_DETAIL
// A river illuminates the cliffs that face it. Estimate the direction to
// the hot side from the same filtered heat map used for the diffuse glow.
float riverLight(vec2 at,vec2 slope) {
  vec2 step_ = 3.5/vec2(textureSize(crust,0));
  vec2 x = vec2(step_.x,0.), y = vec2(0.,step_.y);
  vec2 across = vec2(textureLod(crust,at+x,1.5).a-textureLod(crust,at-x,1.5).a,
                     textureLod(crust,at+y,1.5).a-textureLod(crust,at-y,1.5).a);
  return dot(across,-slope)*inversesqrt(.20+dot(slope,slope));
}
// How much light from the ring reaches a ledge. Deep fissures catch very
// little sky, while deposits of pale ash show up on the outward slopes.
float ledgeLight(vec4 form) {
  vec2 slope=(2.*form.xy-1.)*${steepest.toFixed(1)};
  vec3 face=normalize(vec3(-slope,1.));
  return clamp(.85+.92*dot(face,vec3(-.62,.75,.14))+.65*(form.a-.40),.27,1.78);
}
#endif
/* M is the place, STAR the way to the star from there and VIEW the way to the camera. */
vec3 groundNear(vec3 m,vec3 star,vec3 view,vec3 mx,vec3 my,float shade) {
  vec2 at=onMap(m);
  vec3 east=normalize(vec3(m.z,0.,-m.x)), north=cross(m,east);
  // Looking aslant into a canyon one sees its far wall. Follow the view down into it.
  float steep=max(.55,dot(view,m)), straight=smoothstep(.25,.75,dot(view,m));
  vec2 slide=-vec2(dot(view,east)/max(.25,length(m.xz)),dot(view,north))/steep/vec2(6.2831853,3.14159265);
  vec2 top=at;
  if (straight > 0.) for (int i=0;i<2;i++) at=top+straight*slide*min(0.,1.3*standing(at,3.)-.008);
  vec4 rock=rockAt(at), form=formAt(at);
  vec3 g=m;
  g.xz=turn(.014*time+1.1)*g.xz;
  vec3 share=pow(abs(g),vec3(12.));
  share/=share.x+share.y+share.z;
  mat2 back=turn(.014*time+1.1);
  mx.xz=back*mx.xz; my.xz=back*my.xz;
  vec4 wide=blocksAt(g*7.,mx*7.,my*7.,share), fine=blocksAt(g*29.,mx*29.,my*29.,share);
  vec2 slope=(2.*form.xy-1.)*${steepest.toFixed(1)}+.55*(vec2(fine.w,wide.w)-.5);
  vec3 up=normalize(m-slope.x*east-slope.y*north);
  float lit=dot(m,star), open=1.;
  if (lit > -.10 && lit < .75) {
    // Walk towards the star over the relief. What stands higher than its light hides it.
    vec2 way=vec2(dot(star,east),dot(star,north));
    float level=length(way), rise=lit/max(level,.05), here=standing(at,0.), go=.0032;
    way=vec2(way.x/max(.2,length(m.xz)),way.y)/max(level,.001)/vec2(6.2831853,3.14159265);
    for (int i=0;i<8;i++) {
      float over=.62*(standing(at+go*way,.35*float(i))-here)-go*rise-.5*go*go;
      open=min(open,1.-smoothstep(-.09,.05,over/go));
      go*=1.7;
    }
  }
  float sun=smoothstep(-.08,.62,dot(up,star))*smoothstep(-.09,.05,lit)*open*shade;
  vec3 day=mix(vec3(1.7,.54,.17),vec3(2.15,1.52,.94),smoothstep(-.02,.30,lit))*sun;
  rock.rgb*=(.45+.75*wide.z)*(.50+.95*fine.w)*(1.-.55*max(wide.x,.8*fine.x));
  // Lava. In the middle of a river it runs free, with rafts of crust on it. Towards its
  // banks only the cracks between the blocks still show it, finer and finer.
  // The cracks breathe, each part in its own slow rhythm.
  float slow=textureLod(clouds,g.xy*.35+.2,4.).r, calm=.5+.5*sin(.8*time+19.*slow+5.*g.z), hot=1.75*pow(rock.a,.8)*mix(.88,1.10,calm);
  float free=smoothstep(.40,.95,hot-.30*fine.z-.12*wide.z);
  float torn=1.5*textureGrad(clouds,(g.xy+g.z)*2.9,(mx.xy+mx.z)*2.9,(my.xy+my.z)*2.9).r-.15+.45*form.z;
  float cracks=max(wide.x*smoothstep(.05,.45,hot+.16*form.z)*clamp(torn+hot,.12,1.),fine.x*smoothstep(.14,.50,hot));
  cracks=max(cracks,.75*fine.y*smoothstep(.24,.62,hot));
  float heat=max(hot*free*(.80+.35*fine.w),cracks*(.30+.85*hot));
  vec3 glow=vec3(2.1,.36,.040)*pow(heat,1.45)+vec3(2.3,1.30,.34)*pow(heat,4.6)*(.25+.75*straight);
  // Its light climbs the walls beside it and hangs in the haze above.
  float near=textureLod(crust,at,2.6).a, far=textureLod(crust,at,4.4).a;
  vec3 spill=rock.rgb*vec3(4.2,.70,.10)*(1.6*near+1.5*far+.30*form.z)*(.35+near)*(.45+.75*clamp(length(slope),0.,1.));
  spill+=vec3(.12,.019,.003)*near*near;
  // The clouds of gas all around and the lit ring leave a little light on the night side.
  vec3 night=vec3(.150,.165,.245)*(.55+.45*up.y)+vec3(.16,.10,.06)*pow(1.-clamp(dot(view,m),0.,1.),2.);
#ifdef FILM_DETAIL
  if (filmDetail() > 0.) {
    float ledge=ledgeLight(form);
    float facing=riverLight(at,slope);
    float broken=max(wide.x,.85*fine.y);
    float openRock=1.-.70*broken;
    night*=mix(1.,ledge*openRock,.69);
    night+=vec3(.018,.023,.038)*ledge*ledge*openRock;
    // Dust in a fissure is warm and diffuse. A bare lip picks up a much
    // narrower reflection, even on the side turned away from the star.
    spill*=clamp(.83+3.3*facing,.40,1.8)*(.58+.42*openRock);
    float reflected=max(0.,facing)*(.38+.95*fine.z)*openRock;
    spill+=vec3(.72,.16,.027)*reflected;
    spill+=vec3(.19,.034,.007)*near*(.28+.72*form.z);
    // Rafts of cooled lava break up a bright core at close range.
    float raft=smoothstep(.43,.87,fine.z)*smoothstep(.14,.74,hot)*openRock;
    glow*=1.-.47*raft;
  }
#endif
  return rock.rgb*ruddy*(day+night)+(glow+spill)*redder*(1.-.75*sun);
}`;

/** The same with the finer maps, for the part of the globe that they show. */
export const nearWorld = brokenWorldWith(`
uniform sampler2D crustNear;
uniform sampler2D reliefNear;
uniform vec4 nearPart; // the corners of the finer maps
float insideNear(vec2 at, out vec2 place) {
  at.x = nearPart.x+mod(at.x-nearPart.x,1.);
  place = (at-nearPart.xy)/(nearPart.zw-nearPart.xy);
  vec2 edge = min(place,1.-place);
  return nearPart.z > nearPart.x ? smoothstep(0.,.03,min(edge.x,edge.y)) : 0.;
}
// The angle jumps where the globe closes, so the level of detail comes from outside.
vec2 globeX, globeY;
vec4 nearly(sampler2D far, sampler2D near, vec2 at) {
  vec2 place;
  float share = insideNear(at,place);
  vec2 fine = 1./(nearPart.zw-nearPart.xy);
  vec4 detailed = share > 0. ? textureGrad(near,place,globeX*fine,globeY*fine) : vec4(0.);
  return share < 1. ? mix(textureGrad(far,at,globeX,globeY),detailed,share) : detailed;
}
vec4 rockAt(vec2 at) { return nearly(crust,crustNear,at); }
vec4 formAt(vec2 at) { return nearly(relief,reliefNear,at); }`)+nearGround;
