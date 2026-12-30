// The light in the gas of the hall of glass, for clip 4's lens, in the place of its light-air.mjs. That one is made for water and lets a thin veil of light lie over everything. In a dark hall a thin veil of gold is brown.
// Here the gold is nearly white where there is much of it and falls away steeply; what is left of it where it is weak is pale and goes over into the blue of the night, which hangs everywhere, very faint.
//
// Between the flashes the stored light of the monoliths falls through the clear floor: a wide, soft, silver blue shaft straight down under the eye of the vault. This moonlight has a closed form.
//
// We look for the gold only inside of the shaft that comes through the clear floor. So all steps are spent where there is light, and the shadows of whoever floats in it stay sharp. The beams of the two lamps have a closed form.
// How dense the gas is at every place, and how it moves, is in archive-fog.mjs. Every light looks for it there: the gold and the moonlight on their way, and the layers of mist in the deep.
//
// All of it is a quarter of the size of the picture, then smoothed without crossing the edges of things.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { hallLight } from './archive-hall-light.mjs';
import { createFog, fogLook, layers } from './archive-fog.mjs';
import { bundlesLook, createRays } from './archive-rays.mjs';
import { canvas, pass, still } from '../other-astronomers/light-pass.mjs';
import { hangs, lock } from './glass-lock-measures.mjs';
import { soft } from '../cold-plates-cameras.mjs';
import { when } from './glass-scenes.mjs';
import { real, well, window_ } from './hall-measures.mjs';

/** What the set says of the gas for every picture: how much of the NIGHT hangs in it and how strong the MOONLIGHT is, both 0 to 1, how much the gas in the small ROOM of the lock glows, and the two LAMPS, { at, aim, power }. */
export const calmGas = () => ({ night:0, moonlight:0, clear:0, room:0, golden:0, lamps:[0, 1].map(() => ({ at:new T.Vector3(), aim:new T.Vector3(0, -1, 0), power:0 })), sharp:undefined, clock:0, fog:createFog(), rays:createRays() });
/** While the two hang beside the wall that burns, the lit gas before it glows softly, 0 to 1. */
const besideWallAt = after => soft(after, when.answers, when.answers+1.2)*+(after < when.crosses);
/** The fog that streams in with the gas and lies around the boots in the lock: how high it stands there, in metres, and how much of it there is. */
const lowFogAt = after => after < when.gas || after > when.dark+.4 ? [.1, 0] : [.07+.34*soft(after, when.gas, when.gas+6), soft(after, when.gas, when.gas+1.2)*(1-.7*soft(after, when.gas+5, when.dark))*(1-soft(after, when.dark, when.dark+.4))];
/** Half the angle of a lamp's cone, in degrees. */
export const lampWide = 13;
import { lampGlass } from './glass-suit-hands.mjs';

const march = `
  precision highp sampler2DShadow;
  in vec2 at; out vec4 light;
  uniform sampler2D distances;
  uniform vec3 eye, sun, toSun, lampAt[2], lampAim[2]; uniform vec2 lampPower, opening; uniform mat3 toWorld; uniform mat4 toShadow;
  uniform float haze, thickness, night, moonlight, clear, atEdge, room, golden, cell, calm, besideWall; uniform vec2 low;
  #ifdef SHADOWED
    uniform sampler2DShadow shadow;
  #endif
  #ifdef SHARP
    uniform sampler2DShadow lampShadow; uniform mat4 lampToShadow; uniform float clock;
  #endif
  ${still}
  ${fogLook}
  ${bundlesLook}
  ${/float throughEye[\s\S]*?\n}/.exec(hallLight)[0].replace(/toStar/g, 'toSun')}
  ${/vec2 acrossWindow[\s\S]*?\n}/.exec(hallLight)[0]}
  // The light of the shaft is never quite still. The shades that go across the window come from swings() in archive-hall-light.mjs. And as the light comes through gas that moves, faint stripes along the beam wander.
  float shimmer(vec3 p) {
    vec2 q=acrossWindow(p,toSun); float u=q.x, v=q.y;
    return swings(p,toSun,fogClock)*(1.14+.17*sin(u*2.3+.4*sin(v*.8+fogClock*.23)+fogClock*1.25)+.13*sin(u*5.2-fogClock*1.9+.5*sin(v*1.1+fogClock*.31)));
  }
  // How much of the star a place in the gas sees: past the frame of the clear floor alone, and past everybody who floats there, too.
  vec2 open(vec3 p) {
    float through=throughEye(p,.02+.0045*max(-p.y,0.)+atEdge*length(p-eye));
    #ifdef SHADOWED
      vec4 q=toShadow*vec4(p,1.); q.xyz/=q.w; vec2 c=q.xy*2.-1.;
      if (through > 0. && dot(c,c) < 1.) return through*vec2(1.,texture(shadow,vec3(q.xy,q.z-.00004)));
    #endif
    return vec2(through);
  }
  // From where to where a look goes through the shaft of light.
  vec2 inShaft(vec3 v,float far) {
    vec2 slant=toSun.xz/toSun.y, from=eye.xz-slant*eye.y, way=v.xz-slant*v.y; way=mix(way,vec2(1e-5),lessThan(abs(way),vec2(1e-5))); float half_=${real(window_.half+.25)}+10.*atEdge;
    vec2 a=(-half_-from)/way, b=(half_-from)/way; float begins=max(0.,max(min(a.x,b.x),min(a.y,b.y))), ends=min(far,min(max(a.x,b.x),max(a.y,b.y)));
    if (abs(v.y) > 1e-5) { float top=(-.1-eye.y)/v.y; if (v.y > 0.) ends=min(ends,top); else begins=max(begins,top); }
    return vec2(begins,ends);
  }
  // From where to where a look from O goes in the way D through a cone around AIM, whose edge has the cosine C.
  vec2 inCone(vec3 o,vec3 d,vec3 aim,float c) {
    float da=dot(d,aim), oa=dot(o,aim), c2=c*c, a=da*da-c2, b=oa*da-c2*dot(o,d), e=b*b-a*(oa*oa-c2*dot(o,o));
    if (e < 0.) return a > 0. && da > 0. ? vec2(-1e4,1e4) : vec2(1.,-1.);
    float s=sqrt(e), k=abs(a) < 1e-5 ? (a<0.?-1e-5:1e-5) : a; vec2 t=vec2(-b-s,-b+s)/k; t=vec2(min(t.x,t.y),max(t.x,t.y));
    if (a > 0.) return da > 0. ? vec2(t.y,1e4) : vec2(-1e4,t.x);
    return oa+da*.5*(t.x+t.y) > 0. ? t : vec2(1.,-1.);
  }
  // The apparent apex is behind the emitting disc. Clip the intersection
  // against the glass so no light starts in the handle or skips open air.
  const float apex=${real(lampGlass/Math.tan(lampWide*Math.PI/180))};
  vec2 inBeam(vec3 o,vec3 v,vec3 aim,float edge,float far) {
    vec2 t=inCone(o+apex*aim,v,aim,edge);
    float at=dot(o,aim), along=dot(v,aim);
    if (along>1e-6) t.x=max(t.x,-at/along);
    else if (along< -1e-6) t.y=min(t.y,-at/along);
    else if (at<0.) return vec2(1.,0.);
    return vec2(max(t.x,0.),min(t.y,far));
  }
  float round_(vec3 o,vec3 d,vec2 t) { if (t.y <= t.x) return 0.; float near=-dot(o,d), h=sqrt(max(dot(o,o)-near*near,0.)+.0025); return (atan((t.y-near)/h)-atan((t.x-near)/h))/h; }
  // How much light a look meets in the small round room of the lock: much near the two lamps, and what the glass throws around in there, which is strongest in the middle of the room and goes down to nothing at its wall.
  float throughTheRoom(vec3 v,float far) {
    float a=max(dot(v.xz,v.xz),1e-6), b=dot(eye.xz,v.xz), c=dot(eye.xz,eye.xz)-${real(lock.wide**2)}, e=b*b-a*c; if (e < 0.) return 0.;
    vec2 t=vec2(-b-sqrt(e),-b+sqrt(e))/a, h=(vec2(${real(-hangs)},-.12)-eye.y)/(abs(v.y) < 1e-4 ? 1e-4 : v.y); t=vec2(max(max(t.x,0.),min(h.x,h.y)),min(min(t.y,far),max(h.x,h.y))); if (t.y <= t.x) return 0.;
    float sum=-.62*(a*(t.y*t.y*t.y-t.x*t.x*t.x)/3.+b*(t.y*t.y-t.x*t.x)+c*(t.y-t.x))/${real(lock.wide**2)}; for (int n=0;n<2;n++) sum+=.085*round_(eye-lampAt[n],v,t); return sum;
  }
  // How much moonlight a look meets: a column that gets wider and fainter with its depth, brightest in its middle. We look at some places of the way on which it goes through the column.
  float moonAlong(vec3 v,float far,float first) {
    float a=max(dot(v.xz,v.xz),1e-5), near=-dot(eye.xz,v.xz)/a, wide=2.5*(3.1-.085*min(eye.y+v.y*clamp(near,0.,far),0.)), top=v.y > 0. ? min(far,max(0.,(-.1-eye.y)/v.y)) : min(far,150.);
    vec2 beside=eye.xz+v.xz*near; float reach=sqrt(max(wide*wide-dot(beside,beside),0.)/a), from=max(0.,near-reach), to=min(top,near+reach), sum=0., dense; if (to <= from) return 0.;
    // This light is soft and has no borders of its own. So the veils have to give it its form.
    for (int i=0;i<MOON;i++) { float t=mix(from,to,(float(i)+first)/float(MOON)); vec3 p=eye+v*t; float high=min(p.y,0.), w=3.1-.085*high; dense=min(fogOnWay(p,t,cell,calm),2.2); sum+=exp(-dot(p.xz,p.xz)/(w*w)+high/34.)*9.6/(w*w)*dense*mix(1.,.30+.60*dense,min(fogMuch,1.)*(1.-calm)); }
    return sum*(to-from)/float(MOON);
  }
  // How much mist a look meets in a layer that lies at a height, so THICK: 0 where the look does not go through it.
  float throughLayer(float high,float thick,vec3 v,float far) {
    float a=(eye.y-high)/thick; if (abs(v.y) < 1e-3) return exp(-a*a)*far;
    return thick*.886*(tanh(1.2*(a+v.y*far/thick))-tanh(1.2*a))/v.y;
  }
  // The layers of mist in the well, in the light that the hall itself throws around: a little blue everywhere, amber near the wall that burns.
  vec3 inTheDeep(vec3 v,float far) {
    float beyond=min(far,60.), steep=abs(v.y) < 1e-3 ? 1e-3 : v.y;
    vec3 wall=-toSun*(${real(well.radius*.95)}/max(length(toSun.xz),.2)), warm=vec3(1.00,.52,.20)*min(sun.r,9.)*haze;
    float t=clamp(((${real(layers.sheet)})-eye.y)/steep,0.,beyond); vec3 p=eye+v*t; vec4 drift=fogDrift(p), taken=fogTaken(p); float fine=t*cell;
    // It has long folds and wide holes. Near us one sees its two sides move against each other.
    vec3 on=p-drift.xyz-taken.xyz*1.6-fogTravelled(); float fine_=log2(max(fine*14.,1.)), broad=4.*textureLod(fogVeils,on*vec3(.17,.05,.105)+.37,fine_).r, fibres=4.*textureLod(fogVeils,(on+v*min(.45/abs(steep),2.))*vec3(.31,.05,.52)+.11+.04*broad,fine_+1.5).r, veil=broad*(.45+.55*fibres);
    float sheet=min(throughLayer(${real(layers.sheet)}+.55*drift.w,.42,v,beyond),3.)*1.25*smoothstep(.35,3.6,veil)*taken.w*taken.w;
    vec3 off=p-wall, sum=sheet*(night*mix(vec3(.00004,.00026,.0013),vec3(.0014,.0036,.0088),fogDive)+warm*(.0012+.010*fogDive)/(dot(off,off)+6.));
    // The sea: calm swells, lit from above, so that one sees where it begins.
    t=clamp((${real(layers.sea)}-eye.y)/steep,0.,beyond); p=eye+v*t; drift=fogDrift(p*.8); float high=${real(layers.sea)}+.9*drift.w, enters=v.y < -.001 ? max((high-eye.y)/v.y,0.) : eye.y < high ? 0. : 1e4;
    if (enters < beyond) { p=eye+v*enters; veil=4.*textureLod(fogVeils,(p-drift.xyz-fogTravelled())*vec3(.06,.10,.06),log2(max(enters*cell*7.,1.))).r; off=p-wall;
      sum+=(1.-exp(-.16*(beyond-enters)))*(.45+.55*veil)*(night*vec3(.0002,.0010,.0042)*(.6+.9*exp(-dot(p.xz,p.xz)/90.))+warm*.010/(dot(off,off)+6.)); }
    // Around the burning wall the haze is amber.
    float near=clamp(dot(wall-eye,v),0.,beyond); p=eye+v*near; vec3 o=eye-wall; float middle=dot(o,v), h=sqrt(max(dot(o,o)-middle*middle,0.)+4.);
    off=p-wall;
    // Beside the wall it glows only right before what is lit, and the dark cleft stays dark.
    return sum+warm*.00010*(1.+besideWall*(5.*exp(-dot(off,off)/7.)-.8))*(atan((beyond+middle)/h)-atan(middle/h))/h*(.6+.4*min(fogAt(p,near*cell),2.));
  }
  // The fog that lies on the floor of the lock, in the light of the lamps.
  vec3 aroundTheBoots(vec3 v,float far,float first) {
    float a=max(dot(v.xz,v.xz),1e-6), b=dot(eye.xz,v.xz), e=b*b-a*(dot(eye.xz,eye.xz)-${real((lock.wide-.03)**2)}); if (e < 0.) return vec3(0.);
    float steep=abs(v.y) < 1e-4 ? 1e-4 : v.y, top=${real(-hangs)}+2.6*low.x; vec2 h=(vec2(${real(-hangs)},top)-eye.y)/steep, t=vec2(max(max((-b-sqrt(e))/a,0.),min(h.x,h.y)),min(min((-b+sqrt(e))/a,far),max(h.x,h.y))); if (t.y <= t.x) return vec3(0.);
    float sum=0.;
    for (int i=0;i<6;i++) { vec3 p=eye+v*mix(t.x,t.y,(float(i)+first)/6.); float veil=4.*textureLod(fogVeils,p*vec3(.62,.95,.62)+vec3(0.,-.045,.02)*fogClock+.06*fogDrift(p*6.).xyz,0.).r, lit=.10;
      for (int n=0;n<2;n++) { vec3 d=p-lampAt[n]; float off=dot(d,d); lit+=lampPower[n]*(.16+1.6*smoothstep(.93,.99,dot(d*inversesqrt(off),lampAim[n])))/(off+.12); }
      sum+=exp(-pow(max(p.y+${real(hangs)},0.)/low.x,1.5))*(.12+.88*veil)*lit; }
    return vec3(.66,.84,1.)*.030*sum*(t.y-t.x)/6.;
  }
  #ifdef SHARP
    // Gas that streams in is not even.
    float wisps(vec3 p) { return .62+.38*sin(p.x*7.+2.*sin(p.y*5.+clock*.31))*sin(p.y*9.-clock*.43+2.*sin(p.z*6.-clock*.2))+.25*sin(p.z*17.+3.*sin(p.x*11.+clock*.5))*sin(p.y*19.-clock*.7); }
    // How much light a look meets in the beam of the second lamp, with the shadows of whatever stands in it. The steps are equal as the lamp sees them, so most of them are where its light is strong.
    float sharpBeam(vec3 o,vec3 v,float far) {
      const float edge=${Math.cos(lampWide*Math.PI/180).toFixed(6)}, core=${Math.cos(lampWide*.42*Math.PI/180).toFixed(6)}; vec2 t=inBeam(o,v,lampAim[1],edge,far); if (t.y <= t.x) return 0.;
      float near=-dot(o,v), h=sqrt(max(dot(o,o)-near*near,0.)+.0009), a=atan((t.x-near)/h), each=(atan((t.y-near)/h)-a)/float(BEAM), first=still(gl_FragCoord.xy), sum=0.;
      for (int i=0;i<BEAM;i++) {
        vec3 p=o+v*(near+h*tan(a+each*(float(i)+first)));
        vec4 q=lampToShadow*vec4(lampAt[1]+p,1.);
        vec3 coord=q.xyz/max(q.w,.00001);
        float visible=1.;
        if (coord.z>0. && all(lessThan(abs(coord.xy-.5),vec2(.5)))) {
          visible=texture(lampShadow,vec3(coord.xy,coord.z-.0008));
        }
        float spread=dot(normalize(p+apex*lampAim[1]),lampAim[1]);
        // Scattering takes light out of the beam as well as into
        // the eye. The far end thins before it can veil a helmet.
        float travelled=length(p);
        float gas=mix(.52,max(.08,wisps(lampAt[1]+p)),smoothstep(.045,.28,travelled));
        sum+=smoothstep(edge,core,spread)*visible*gas*exp(-.86*travelled);
      }
      return sum*each/h;
    }
  #endif
  void main() {
    float z=texture(distances,at).r;
    vec3 way=toWorld*vec3((at*2.-1.)*opening,-1.); float per=length(way), metres=z*per; vec3 v=way/per;
    float first=still(gl_FragCoord.xy);
    // The gold: how much of it a look meets on its way through the shaft.
    vec2 past=vec2(0.); vec2 shaft=haze > 0. ? inShaft(v,metres) : vec2(1.,0.);
    if (shaft.y > shaft.x) {
      float each=(shaft.y-shaft.x)/float(STEPS);
      for (int i=0;i<STEPS;i++) { float t=shaft.x+each*(float(i)+first); vec3 p=eye+v*t; vec2 lit=open(p); if (lit.x > 0.) past+=exp(-thickness*t)*shimmer(p)*lit*fogOnWay(p,t,cell,0.); }
      past*=each;
    }
    // A shadow that hangs in the gas is thin beside the shaft. Where we look towards the light our eyes find it all the same, so it counts more than twice.
    float met=max(past.x-mix(.89,1.68,smoothstep(-.1,.5,dot(v,toSun)))*(past.x-past.y),0.);
    // Dust throws most light on, and little of it back.
    float gold=dot(sun,vec3(.30,.60,.10))*haze*thickness*.018*met*(.17+.22/pow(1.46-1.36*dot(v,toSun),1.5));
    // Where we look along the beam there is so much of it that one would see nothing else. It gets no brighter than the window behind it, so its bars stay visible.
    float strong=gold*gold/(gold+.014); strong/=1.+1.1*strong;
    // Its colour goes from pale at the edge of the beam over warm to white in its middle. Where we stand in the beam there is little gas, so that one sees the hall, but the colours stay, or all of it would be a brown veil.
    float tone=gold*max(1.,.8/max(haze,.05)); vec3 pale=vec3(.90,.83,.82), warm=vec3(1.24,.795,.36), white=vec3(1.17,.935,.63);
    vec3 sum=strong*mix(mix(pale,warm,smoothstep(.004,.045,tone)),white,smoothstep(.10,.40,tone));
    // The night, more of it above us than below.
    sum+=night*vec3(.0016,.0037,.0115)*(1.-exp(-.052*metres))*(.75+.55*v.y);
    // Far down in the well there is so much gas between us and the hoops that they stand in blue, each one deeper in it, until there is nothing else.
    sum+=night*vec3(.0014,.0070,.0300)*(1.-smoothstep(-.95,-.55,v.y))*(1.-exp(-.016*max(metres-14.,0.)));
    if (moonlight > 0.) {
      // Where a look goes out through the window it may find the stars.
      vec2 out_=eye.xz-v.xz*(eye.y/max(v.y,.02)); float home=v.y > .02 ? clear*(1.-smoothstep(1.6,3.4,max(abs(out_.x),abs(out_.y)))) : 0.;
      float silver=moonlight*(1.04+.36*min(fogMuch,1.)*(1.-home))*(1.-.35*calm)*(1.-.80*home)*moonAlong(v,metres,first)*(.55+.45*pow(max(v.y,0.),2.)); sum+=silver*mix(vec3(.0036,.0100,.0310),vec3(.0190,.0300,.0440),smoothstep(1.,6.,silver)); }
    if (rayLight.r > 0.) sum+=throughBundles(eye,v,metres,cell);
    if (fogMuch > 0.) sum+=1.16*fogMuch*inTheDeep(v,metres);
    if (low.y > 0.) sum+=fogMuch*low.y*aroundTheBoots(v,metres,first);
    // The gas in the lock hangs in the light of both lamps, so from below its room is a bright round, and whoever comes down stands black before it.
    if (room > 0.) sum+=room*vec3(.70,.86,1.)*throughTheRoom(v,metres);
    // Near the wall that burns all of the gas is a little golden, also beside the shaft.
    if (golden > 0.) sum+=golden*vec3(1.,.66,.36)*(1.-exp(-.09*metres));
    // The lamps. The edge of a beam is soft: three cones, one in the other.
    for (int n=0;n<2;n++) if (lampPower[n] > 0.) {
      vec3 o=eye-lampAt[n]; float beam=0.;
      #ifdef SHARP
        if (n == 1) beam=9.*sharpBeam(o,v,metres); else
      #endif
      for (int i=0;i<3;i++) { vec2 t=inBeam(o,v,lampAim[n],mix(1.,${Math.cos(lampWide*Math.PI/180).toFixed(6)},float(i)*.28+.44),metres); beam+=round_(o,v,t); }
      sum+=vec3(.80,.91,1.)*lampPower[n]*(.020*beam*(.35+.65*pow(max(dot(v,-lampAim[n]),0.),3.))+.00016*round_(o,v,vec2(0.,metres)));
    }
    light=vec4(sum,z);
  }`;

const smooth_ = `
  in vec2 at; out vec4 light; uniform sampler2D rough; uniform vec2 along;
  void main() {
    vec4 here=texture(rough,at); vec3 sum=here.rgb; float all=1.;
    for (int i=-4;i<=4;i++) {
      if (i == 0) continue;
      vec4 beside=texture(rough,at+along*float(i)); float w=exp(-float(i*i)*.11-abs(beside.a-here.a)/(.03*here.a+.02));
      sum+=beside.rgb*w; all+=w;
    }
    light=vec4(sum/all,here.a);
  }`;

/** When our eye goes through the side of the shaft we look right along it, and it would stand in the picture as a hard line. So near it that side is soft: how much it widens with every metre from us. */
function softAtItsEdge(eye, toSun) {
  if (toSun.y <= 0) return 0;
  const beside = Math.max(...['x', 'z'].map(axis => Math.abs(eye[axis]-toSun[axis]/toSun.y*eye.y)))-window_.half;
  return .11*Math.exp(-((beside/1.4)**2));
}
/** The gas in the form that `lens` of archive-lens.mjs asks for. GAS is what calmGas makes, and the set changes it for every picture. */
export function hallAir(gas) {
  const inputs = () => ({ distances:null, eye:new T.Vector3(), sun:new T.Color(), toSun:new T.Vector3(0, 1, 0), toWorld:new T.Matrix3(), opening:new T.Vector2(), haze:0, thickness:.03, night:0, moonlight:0, clear:0, atEdge:0, room:0, golden:0, cell:.004, calm:0, besideWall:0, low:new T.Vector2(), ...gas.fog.inputs, ...gas.rays.inputs, toShadow:new T.Matrix4(), shadow:null,
    lampAt:gas.lamps.map(({ at }) => at), lampAim:gas.lamps.map(({ aim }) => aim), lampPower:new T.Vector2(), lampShadow:null, lampToShadow:new T.Matrix4(), clock:0 });
  // By fineness: a small computer looks fewer times into the shaft.
  const marches = [8, 14, 24].map(STEPS => { const looks = { STEPS, MOON:STEPS/2 }; return { plain:pass(march, inputs(), looks), shadowed:pass(march, inputs(), { ...looks, SHADOWED:1 }), sharp:pass(march, inputs(), { ...looks, SHARP:1, BEAM:STEPS }) }; }), even = pass(smooth_, { rough:null, along:new T.Vector2() }), first = canvas(), second = canvas();
  return {
    texture:first.texture,
    /** All its passes, for every fineness and kind of light, so that the lens can have them built before the film gets there. */
    passes:() => [even, ...marches.flatMap(Object.values)],
    /** Night and moonlight hang in the gas also when neither the star nor a lamp shines. */
    shines:() => gas.night > 0 || gas.moonlight > 0 || gas.room > 0 || gas.golden > 0,
    resize(width, height) { for (const target of [first, second]) target.setSize(width >> 2, height >> 2); },
    /** SOURCE is the star, whose shadows hang in the gas. */
    draw(renderer, source, level, { distances, eye, sun, toSun, toWorld, opening, haze, thickness }) {
      gas.fog.update(gas.clock);
      const shadow = source?.castShadow && source.shadow?.map?.depthTexture, own = { distances, eye, sun, toSun, toWorld, opening, haze, thickness, night:gas.night, moonlight:gas.moonlight, room:gas.room, golden:gas.golden, clear:gas.clear, atEdge:softAtItsEdge(eye, toSun), lampPower:new T.Vector2(...gas.lamps.map(({ power }) => power)), cell:2*opening.y/first.height, calm:+(gas.clock >= when.writes), besideWall:besideWallAt(gas.clock), low:new T.Vector2(...lowFogAt(gas.clock)), ...gas.fog.inputs, ...gas.rays.inputs };
      const lampShadow = !(haze > 0 && sun.r > 0) && gas.sharp?.shadow?.map?.depthTexture, kind = lampShadow ? 'sharp' : shadow ? 'shadowed' : 'plain';
      marches[level][kind].draw(renderer, first, { ...own, ...kind === 'shadowed' && { shadow, toShadow:source.shadow.matrix }, ...kind === 'sharp' && { lampShadow, lampToShadow:gas.sharp.shadow.matrix, clock:gas.clock } });
      even.draw(renderer, second, { rough:first.texture, along:new T.Vector2(1/first.width, 0) });
      even.draw(renderer, first, { rough:second.texture, along:new T.Vector2(0, 1/first.height) });
    },
    dispose() { for (const thing of [gas.fog, first, second, even, ...marches.flatMap(Object.values)]) thing.dispose(); },
  };
}
