import { bulkNoise, latticeNoise } from './orbit-noise.mjs';
import { craterShape, primes, ringAt, stone } from './crater-shape.mjs';
import { crestHigh, globeReach, nearby, shared, sunk } from './crater-moon-shape.mjs';

// What crater-moon.mjs paints once: the craters stamped into maps, the ground with them, and the windows onto it.
const placing = `
uniform vec4 part; // corners of a flat map, or nothing for the globe
vec2 onMap(vec3 m) { return part.z > part.x ? (aroundPole(m)-part.xy)/(part.zw-part.xy) : onGlobe(m); }
vec3 fromMap(vec2 at) { return part.z > part.x ? fromPole(mix(part.xy,part.zw,at)) : fromGlobe(at); }`;

export const stampVertex = `${shared}
${placing}
layout(location=0) in vec4 where;
layout(location=1) in vec4 kind;
flat out vec4 crater;
flat out vec4 sort;
out vec2 at;
void main() {
  vec2 corner=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;
  crater=where; sort=kind;
  float reach=where.w*(kind.z > 0. ? 13. : 2.7)*1.12;
  vec2 size=part.z > part.x ? reach*1.15/(part.zw-part.xy) : vec2(.5*reach/R/globeReach/sqrt(.5+.5*where.z));
  at=onMap(where.xyz)+corner*size;
  gl_Position=vec4(2.*at-1.,0.,1.);
}`;

// X is the height, Y bright dust.
export const stampShader = `${shared}
${placing}
${latticeNoise}
${bulkNoise}
flat in vec4 crater;
flat in vec4 sort;
in vec2 at;
uniform int textureSize_;
out vec4 color;
float least(float a,float b,float soft) {
  float h=max(soft-abs(a-b),0.)/soft;
  return min(a,b)-.25*h*h*soft;
}
void main() {
  vec3 m=fromMap(at), c=crater.xyz, off=m-c;
  float r=crater.w, fresh=sort.x, seed=6.2831853*sort.y, blur=(part.z > part.x ? (part.z-part.x)/float(textureSize_) : 2.*globeReach*R/float(textureSize_));
  vec3 east=normalize(cross(vec3(.31,.2,.93),c)), north=cross(c,east);
  vec2 way=vec2(dot(off,east),dot(off,north));
  float around=atan(way.y,way.x), t=length(off)*R/r;
  // No rim is a circle.
  float bent=.045*sin(2.*around+seed)+.030*sin(3.*around+2.7*seed)+.020*sin(5.*around+5.1*seed)+.012*sin(9.*around+3.*seed);
  t*=1.+bent*(1.2-.4*fresh);
  // The rims and walls of the larger ones have crumbled.
  if (r > 1.2 && t < 2.) t+=.13*smoothstep(1.2,3.,r)*lumps(vec3(way*R/r*2.6,seed),6,2.6*blur/r)*smoothstep(0.,.5,t);
  float deep=.38*r*mix(.12,1.,fresh)/(1.+max(0.,r-5.)*.085), lip=.20*deep;
  float bowl=deep*(pow(t,mix(2.6,1.9,fresh))-1.)+lip, outside=lip*exp(-(t-1.)*2.9)*smoothstep(2.7,1.7,t);
  // Large ones are filled with rubble, and the ground has sprung back in the middle.
  float filled=smoothstep(5.,14.,r);
  float h=least(bowl,outside,deep*mix(.62,.07,fresh));
  float bed=-deep*mix(1.,.62,filled)+lip;
  h=-least(-h,-bed,deep*.35);
  h+=filled*smoothstep(.55,1.,sin(37.*seed)*.5+.8)*.30*deep*exp(-t*t*26.);

  float dust=0.;
  if (sort.z > 0.) {
    vec2 d=normalize(way);
    float beams=pow(clamp(.5+.60*lump(vec3(d*4.6,seed))+.46*lump(vec3(d*11.3,seed+4.)),0.,1.),2.4);
    float patchy=.55+.75*lump(vec3(way*R/r*1.1,seed));
    dust=smoothstep(12.5,1.5,t)*beams*clamp(patchy,0.,1.)*1.25/(1.+.16*t*t*.25)+.8*smoothstep(1.7,.8,t);
  } else dust=.35*smoothstep(.75,1.,fresh)*smoothstep(2.2,.8,t);
  if (t > 2.65 && sort.z == 0.) { h=0.; dust=0.; }
  color=vec4(h,dust,0.,0.);
}`;

// ---- The ground ----

// Height in two halves, because one half float is too coarse for a deep crater, then bright dust and frost.
export const groundShader = `${shared}
${placing}
${latticeNoise}
${bulkNoise}
uniform sampler2D stamps;
uniform vec2 size;
out vec4 color;
float crests(vec3 p,int octaves,float fine) {
  float sum=0., weight=.5, keep=1.;
  for (int i=0;i<octaves;i++) {
    float crest=1.-abs(lump(p));
    crest*=crest;
    sum+=weight*crest*keep*smoothstep(1.,.35,fine);
    keep=clamp(1.6*crest,0.,1.);
    p=mat3(0.,1.6,1.2,-1.6,.72,-.96,-1.2,-.96,1.28)*p+11.7;
    fine*=2.;
    weight*=.5;
  }
  return sum;
}
${craterShape}
// The crater at the pole: its shared form, and on it what ages have done to its walls. X is its
// height over the ball, Y how much of the older ground it has swallowed, Z its frost.
vec3 polarCrater(vec3 m,float fine) {
  float up=dot(m,pole), h=0.;
  if (up < cos(120./R)) return vec3(0.);
  // The shared form stands on a plane, and this map on a ball.
  vec2 flat_=vec2(m.x,dot(m,ahead)), q;
  for (int i=0;i<4;i++) { q=flat_*(R+h); h=(craterGround(q)+R-${sunk.toFixed(4)})/up-R; }
  float far=length(q);
  vec2 way=q/max(far,.001);
  float a=atan(q.y,q.x), edge=rimRadius+rimShift(a), top=craterDeep+rimCrest(a);
  float u=(edge-far)/(edge-footRadius); // 0 on the crest, 1 at the foot of the wall
  float wall=smoothstep(1.02,.80,u)*smoothstep(-.9,.0,u);
  // Slumps have eaten small bays into the crest, with sharp spurs between them.
  float bays=lump(vec3(way*7.,1.7));
  bays=sqrt(bays*bays+.01)-.38+.35*lump(vec3(way*19.,3.));
  float g=craterGround(way*(far+1.5*bays*wall));
  // The wall has slid down in steps that split and join along the way.
  float inside_=smoothstep(.0,.12,u)*smoothstep(1.,.80,u);
  float drift=.9*lump(vec3(q*.075,8.))+.4*lump(vec3(q*.21,4.)), step_=g*.62+drift, part=fract(step_);
  float stair=floor(step_)+smoothstep(.0,.60,part)*.92+.08*part;
  g=mix(g,(stair-drift)/.62,.50*inside_*smoothstep(-.35,.35,lump(vec3(q*.07,17.))));
  // Rubble has run down between ribs of rock.
  vec2 bent=q+1.6*vec2(lump(vec3(q*.16,41.)),lump(vec3(q*.16,57.)));
  float ribs=crests(vec3(normalize(bent)*13.,.16*far+3.),6,13.*fine/max(far,4.));
  g+=wall*smoothstep(-.25,.15,u)*(.50*(ribs-.42)+.62*lumps(vec3(q*.34,9.),8,.34*fine)+.30*(crests(vec3(q*.30,70.),6,.30*fine)-.4));
  // Small peaks stand on the crest, higher ones on the side that the star can touch.
  float across=.5-.5*dot(way,normalize(vec2(.8,-.6)));
  g+=(mix(.25,1.15,smoothstep(.2,.7,across))+1.7*exp(-(a+2.45)*(a+2.45)/.2))*exp(-u*u*18.)*(crests(vec3(q*.21,6.),7,.21*fine)-.30);
  g+=.045*lumps(vec3(q*.9,21.),6,.9*fine)*smoothstep(.8,1.1,u);
  // Outside, what the blow threw out lies in long hummocks that point away from it. Close to the
  // edge the ground has cracked along the crest and sunk a step or two towards the hole.
  float beyond=far-edge, blanket=smoothstep(0.,2.5,beyond)*exp(-max(0.,beyond)/13.);
  if (blanket > .001) {
    vec2 sway=q+3.*vec2(lump(vec3(q*.11,81.)),lump(vec3(q*.11,97.)));
    vec2 away=normalize(sway);
    g+=blanket*(.62*(crests(vec3(away*15.,.19*far+5.),6,15.*fine/far)-.42)+.62*lumps(vec3(q*.30,44.),8,.30*fine)+.30*(crests(vec3(q*.24,52.),6,.24*fine)-.4));
    float crack=beyond+2.2*lump(vec3(q*.13,61.))+1.1*lumps(vec3(q*.4,67.),4,.4*fine), here=smoothstep(-.10,.25,lump(vec3(way*2.7,33.)));
    g-=here*(.40*smoothstep(3.3,2.5,crack)+.24*smoothstep(6.3,5.2,crack))*smoothstep(-.5,.8,beyond);
  }
  h=(g+R-${sunk.toFixed(4)})/up-R;
  h*=smoothstep(115.,60.,far);
  // Frost lies where it is coldest: on the floor, and higher up on what is less steep.
  float frost=smoothstep(5.6,3.0,g+1.3*lumps(vec3(q*.20,31.),7,.20*fine)+2.4*(ribs-.45)*wall)*step(0.,u);
  frost*=1.-.16*smoothstep(-.1,.5,lumps(vec3(q*.13,3.),5,.13*fine));
  // A thin crust of it clings to the crest.
  frost=max(frost,.5*exp(-u*u*900.)*smoothstep(-.35,.3,lump(vec3(q*.3,14.))));
  return vec3(h,smoothstep(edge+13.,edge-1.,far),frost);
}
void main() {
  vec2 at=gl_FragCoord.xy/size;
  vec3 m=fromMap(at);
  float fine=part.z > part.x ? (part.z-part.x)/size.x : 2.*globeReach*R/size.x;
  vec4 hit=texture(stamps,at);
  vec2 q=aroundPole(m);
  float calm=mix(.40,1.,smoothstep(50.,130.,length(q)));
  // Rolling ground, and the rubble on it.
  float h=calm*(1.5*lumps(m*2.4+3.,4,0.)+.42*lumps(m*11.,4,11.*fine/R));
  h+=.085*lumps(m*70.+9.,8,70.*fine/R)*(1.+.6*lump(m*9.));
  h+=hit.x;
  vec3 crater=polarCrater(m,fine);
  h=mix(h,hit.x*smoothstep(1.,.2,crater.z),crater.y)+crater.x;
#ifdef FILM_DETAIL
  // Broken ribs and ejecta in the near maps. This is actual relief,
  // sampled below by both the eye and the shadow rays. Leave the
  // library floor and the shape shared with its close shot untouched.
  float reach=length(q);
  float bare=(1.-crater.z)*smoothstep(34.,41.,reach)*(1.-smoothstep(.10,.23,fine));
  if (bare>.001) {
    vec3 soil=vec3(q*2.,h*1.7);
    float ribs=crests(soil+2.3*lump(soil*.19),4,2.*fine);
    float chips=lumps(soil*2.46+9.,3,4.92*fine);
    float dust=smoothstep(-.23,.51,lump(soil*.17));
    h+=bare*(.049*(ribs-.41)+.019*chips)*(.49+.74*dust);
  }
#endif
  float coarse=unpackHalf2x16(packHalf2x16(vec2(h,0.))).x;
  color=vec4(coarse,h-coarse,hit.y*(1.-crater.y),crater.z);
}`;

const readGround = `
uniform sampler2D globe;
uniform sampler2D middle;
uniform sampler2D close;
uniform sampler2D crest;
uniform vec4 texels; // kilometres
${nearby.map(({ name, from, to }) => `const vec4 ${name}Part = vec4(${[...from, ...to].map(v => v.toFixed(1)).join(',')});`).join('\n')}
float inside(vec2 at) { vec2 e=min(at,1.-at); return clamp(min(e.x,e.y)*22.,0.,1.); }
// The ground at a place, with nothing finer than FINE.
vec4 groundAt(vec3 m,float fine) {
  vec2 q=aroundPole(m), c=(q-crestPart.xy)/(crestPart.zw-crestPart.xy);
  float best=inside(c);
  if (best >= 1.) return textureLod(crest,c,log2(fine/texels.w));
  vec2 a=(q-closePart.xy)/(closePart.zw-closePart.xy), b=(q-middlePart.xy)/(middlePart.zw-middlePart.xy);
  float near=inside(a), mid=near < 1. ? inside(b) : 1.;
  vec4 g=vec4(0.);
  if (mid < 1.) g=textureLod(globe,onGlobe(m),log2(fine/texels.x));
  if (mid > 0. && near < 1.) g=mix(g,textureLod(middle,b,log2(fine/texels.y)),mid);
  if (near > 0.) g=mix(g,textureLod(close,a,log2(fine/texels.z)),near);
  if (best > 0.) g=mix(g,textureLod(crest,c,log2(fine/texels.w)),best);
  return g;
}
float heightAt(vec3 m,float fine) { vec4 g=groundAt(m,fine); return g.x+g.y; }
vec3 uprightAt(vec3 m,float fine,float centre,out float relief) {
  vec3 a=normalize(cross(pole.yzx,m)), b=cross(m,a);
  float e=fine/R;
  float east=heightAt(normalize(m+e*a),fine), west=heightAt(normalize(m-e*a),fine);
  float north=heightAt(normalize(m+e*b),fine), south=heightAt(normalize(m-e*b),fine);
  vec2 slope=vec2(east-west,north-south)/(2.*fine);
  relief=0.;
#ifdef FILM_DETAIL
  // Signed curvature from the same four heights as the normal. A
  // hollow sees less of the planet, a bare crest catches more light.
  relief=clamp((4.*centre-east-west-north-south)/max(fine,.03),-1.,1.);
#endif
  return normalize(m-slope.x*a-slope.y*b);
}
// How much of a round light in direction WAY is seen from X. WIDE is its radius as an angle. What
// comes closest to the line of sight decides, so the edge of a shadow is as soft as it is in truth.
float open(vec3 x,vec3 way,float wide,float fine,float reach) {
  float go=1.6*fine, clear=1.;
  for (int i=0;i<150;i++) {
    vec3 p=x+way*go;
    float high=length(p);
    if (go > reach || high > R+5.) break;
    clear=min(clear,(high-R-heightAt(p/high,max(fine,.30*go*wide+.022*go)))/go);
    if (clear < -wide) return 0.;
    go*=1.065;
  }
  return smoothstep(-wide,wide,clear);
}`;

// ---- The library ----

// Lines through the stones, in the crater's own directions. Along a line we look every .4 km which
// stone is the nearest. No two stand closer together than 1.2 km, so none is missed.
const stonesShader = `
${craterShape}
const float primes[${primes.length}]=float[${primes.length}](${primes.map(p => p.toFixed(1)).join(',')});
vec3 toCrater(vec3 way) { return vec3(way.x,dot(way,pole),dot(way,ahead)); }
vec3 inCrater(vec3 x) { return toCrater(x)-vec3(0.,R-${sunk.toFixed(4)},0.); }
const float highest=bowlRise+${(stone.tall+.05).toFixed(2)};
// How far it is to the first stone, or -1, and UP is the way its face looks.
float stoneOn(vec3 o,vec3 d,float reach,out vec3 up,out float high) {
  float flat_=length(d.xz), go=d.y < 0. ? max(0.,(highest-o.y)/d.y) : 0.;
  float end=min(reach,d.y > 0. ? (highest-o.y)/d.y : (-.1-o.y)/d.y), best=1e9;
  up=vec3(0.,1.,0.);
  high=0.;
  for (int i=0;i<26;i++) {
    if (go > end+.4 || best < go-.8) break;
    vec3 p=o+d*go;
    go+=.4/flat_;
    float r=length(p.xz), ring=floor((r-${ringAt(0)}) /${(ringAt(1)-ringAt(0)).toFixed(4)}+.5);
    if (ring < 0. || ring > ${(primes.length-1).toFixed(1)}) continue;
    float count=primes[int(ring)], first=.5*mod(ring,2.), begin=.61*ring;
    float turn=6.28318531*(floor((atan(p.z,p.x)-begin)/6.28318531*count-first+.5)+first)/count+begin;
    vec2 out_=vec2(cos(turn),sin(turn)), place=out_*(${ringAt(0)}+${(ringAt(1)-ringAt(0)).toFixed(4)}*ring);
    float foot=craterGround(place);
    vec3 a=vec3(dot(o.xz-place,out_),o.y-foot-${(stone.tall/2-.1).toFixed(3)},dot(o.xz-place,vec2(-out_.y,out_.x)));
    vec3 b=vec3(dot(d.xz,out_),d.y,dot(d.xz,vec2(-out_.y,out_.x)));
    b=mix(b,vec3(1e-6),lessThan(abs(b),vec3(1e-6)));
    const vec3 half_=vec3(${(stone.thick/2).toFixed(4)},${(stone.tall/2+.1).toFixed(3)},${(stone.wide/2).toFixed(4)});
    vec3 near=(-sign(b)*half_-a)/b, away=(sign(b)*half_-a)/b;
    float in_=max(near.x,max(near.y,near.z)), gone=min(away.x,min(away.y,away.z));
    if (in_ > gone || in_ < 1e-4 || in_ > reach || in_ > best) continue;
    best=in_;
    vec3 n=in_ == near.x ? vec3(-sign(b.x),0.,0.) : in_ == near.y ? vec3(0.,-sign(b.y),0.) : vec3(0.,0.,-sign(b.z));
    up=vec3(n.x*out_-n.z*vec2(out_.y,-out_.x),n.y).xzy;
    high=o.y+d.y*in_-foot;
  }
  return best > 1e8 ? -1. : best;
}`;

// ---- The windows ----

// X is the light of the star that comes to us from here, Z the little light
// of the sky, W how much of the pixel is moon. As roots, so that the dark keeps its steps.
export const windowShader = `${shared}
${latticeNoise}
${bulkNoise}
${readGround}
${stonesShader}
uniform vec4 frame_;
uniform vec2 size;
uniform float least;
uniform int samples;
out vec4 color;
// Dust sends light back in all directions alike, frost like snow.
float dusty(float in_,float out_) { return in_ <= 0. ? 0. : mix(in_,1.15*in_/(in_+max(out_,.04)),.62); }
vec4 seen(vec2 p,float pixel) {
  float across=dot(p,p), top=R+5.;
  if (across > top*top) return vec4(0.);
  float begin=sqrt(top*top-across), z=begin, before=z, fine=max(pixel,least);
  vec3 x=vec3(p,z);
  bool hit=false;
  for (int i=0;i<260;i++) {
    x.z=z;
    float high=length(x), clear=high-R-heightAt(x/high,fine);
    if (clear < 0.) { hit=true; break; }
    before=z;
    z-=max(.45*pixel,clear/(max(0.,z/high)+.95));
    if (z < -begin) break;
  }
  if (!hit) return vec4(0.);
  for (int i=0;i<7;i++) {
    float mid=.5*(z+before);
    x.z=mid;
    float high=length(x);
    if (high-R-heightAt(x/high,fine) < 0.) z=mid; else before=mid;
  }
  x.z=before;
  vec3 m=normalize(x);
  vec4 g=groundAt(m,fine);
  float relief;
  vec3 up=uprightAt(m,fine,g.x+g.y,relief);
  vec2 q=aroundPole(m);
  float away=length(q), level=dot(up,m);
  // Rubble that is too fine for the maps, most of it where it is steep.
  if (pixel < .12) {
    vec3 rubble=m*R*2.1;
    up=normalize(up+mix(.10,.42,smoothstep(.97,.80,level))*vec3(lumps(rubble,5,2.1*pixel),lumps(rubble+31.,5,2.1*pixel),lumps(rubble+67.,5,2.1*pixel)));
  }
  float mottled=lumps(m*6.,6,6.*pixel/R), grain=lumps(m*160.,6,160.*pixel/R);
  float frost=g.a, ground=.108*(1.+.42*mottled+.20*grain)*mix(.56,1.34,smoothstep(-.32,.40,lumps(m*2.7+5.,6,2.7*pixel/R)+.10*mottled))+.27*g.z;
  // Fine dark dust lies around the crater.
  ground*=mix(.78,1.,smoothstep(44.,120.,away));
  // Where it is steep the dust has slid away from paler rock.
  ground*=1.+1.1*smoothstep(.90,.70,level);
  frost*=mix(.35,1.,smoothstep(.50,.74,level+.12*grain));
  float albedo=mix(ground,.75*(1.+.10*grain),frost);
  // Among the stones the frost is thin and dull with dust.
  albedo*=mix(.50,1.,smoothstep(32.5,37.,length(inCrater(x).xz)+2.6*lumps(vec3(q*.35,5.),6,.35*pixel)));
  vec3 lifted=x+up*.25*fine, face;
  // A stone may stand before the ground that we have found.
  float high_=0.;
  if (away < 36.) {
    vec3 o=inCrater(x)+toCrater(vec3(0.,0.,1.))*6.;
    float to=stoneOn(o,toCrater(vec3(0.,0.,-1.)),6.05,face,high_);
    if (to > 0.) {
      x.z+=6.-to;
      up=vec3(face.x,face.y*pole.yz+face.z*ahead.yz);
      lifted=x+up*.004;
      // Dark stone, and frost on top of it.
      albedo=mix(.24,.85,step(.5,face.y));
      frost=1.;
    }
  }
  float out_=max(.02,up.z);
  float in_=dot(up,star), sun=0., planet=0.;
  if (in_ > 0. && dot(m,star) > -.16) sun=albedo*dusty(in_,out_)*open(lifted,star,.014,fine,210.);
  // Of the little light of the night nothing comes back out of the crater.
  vec2 flat_=inCrater(x).xz;
  float inward=rimRadius+rimShift(atan(flat_.y,flat_.x))-length(flat_);
  float night=smoothstep(.12,-.40,inward)*(1.-.6*frost);
  // The ringed planet stands to the left and gives back a trace of the star's light.
  const vec3 planetWay=vec3(-.895,.135,.425);
  in_=dot(up,planetWay);
  if (night > 0. && in_ > 0.) planet=dusty(in_,out_)*open(lifted,planetWay,.05,fine,90.);
  float sky=albedo*night*(.16+.10*up.y+1.05*planet);
#ifdef FILM_DETAIL
  float grit=night*(1.-frost);
  sky*=1.+.63*relief*grit;
  sun*=1.+(.36*relief+.12*grain)*grit;
  // Opposite sides of small pits catch a trace of warm reflected
  // light from the rim. Never illuminate the floor of the dark crater.
  sun+=.018*grit*albedo*max(0.,dot(m,star))*smoothstep(.96,.52,level);
#endif
  // But the sunlit crest throws a trace of light on the wall across from us. It dies away on the way down, and the floor stays black.
  vec3 k=inCrater(x);
  float beyond=smoothstep(.10,.80,-k.z/max(length(k.xz),1.)), risen=pow(smoothstep(.12,1.,k.y/craterDeep),1.1);
  float wall=(1.-night)*step(0.,inward)*beyond*risen*(.25+.75*clamp(dot(up,normalize(vec3(-.42,.62,.66)))*1.3,0.,1.))*mix(.75,1.25,smoothstep(.1,.6,albedo))*(1.+.5*mottled);
  sun+=.0028*wall;
  sky+=.095*wall;
  return vec4(sun,0.,sky,1.);
}
void main() {
  vec2 unit=(frame_.zw-frame_.xy)/size;
  vec4 sum=vec4(0.);
  for (int i=0;i<samples;i++) {
    vec2 jitter=fract(vec2(.7548777,.5698403)*(float(i)+.5))-.5;
    sum+=seen(frame_.xy+(gl_FragCoord.xy+jitter)*unit+vec2(0.,${crestHigh.toFixed(4)}),unit.x)/float(samples);
  }
  vec4 loose=lattice(gl_FragCoord.xy)-.5;
  color=vec4(sqrt(clamp(sum.xyz*vec3(2.,1.6,1.6),0.,1.))+loose.xyz/255.,sum.w);
}`;
