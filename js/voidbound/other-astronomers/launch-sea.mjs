// The open sea at dawn, the weather over it and the sky, for a lens anywhere between the waves and a thousand kilometres above them.
// The whole world is drawn for every point of the picture. Only round the vessel a real skin of water lies over it, which can bulge, tear and carry foam.
// The sea of the Listeners ends after two kilometres and stays flat, so this one is its own; both take their waves from the same picture.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { picture } from './assets.mjs';
import { film, opticsSize } from './light-fineness.mjs';
import { reflectedHull, vesselReflection } from './launch-reflection.mjs';
import { dawnSky } from './launch-dawn.mjs';
import { cloudField, marineClouds } from './launch-weather.mjs';
import { airOf, radius, skyOf } from './launch-air.mjs';
import { wholeScreen } from './cosmos-fog.mjs';
import { cells, gas as turbulence } from './launch-gas.mjs';

const sunAngle = 24*Math.PI/180, sunrise = 3.7*Math.PI/180;
export const starLight = 6;
/** The way to the sun, seen from so many kilometres above the sea: low, on the left behind the vessel. The flight carries the vessel round the planet
 *  into the dark, so the star stays close above the edge of the world while that edge sinks: it goes on rising all the way up. */
export function sunFrom(high, out) {
  const dip = Math.acos(radius/(radius + high)), up = sunrise - .68*dip*T.MathUtils.smoothstep(high, 4, 60);
  return out.set(-Math.sin(sunAngle)*Math.cos(up), Math.sin(up), -Math.cos(sunAngle)*Math.cos(up));
}

// Steam, droplets and the white sea catch the blue core of the jet.
// The hot core is below the bell, with a small gap before the plume.
export const jetSpill = /* glsl */`
  uniform float engineLight, vesselAt;
  vec3 lightFromJet(vec3 p) {
    float below = vesselAt - 45. - p.y;
    if(engineLight<=0. || below < -4. || below>250.) return vec3(0.);
    float wide = 6. + min(11.,max(below,0.)*.16);
    float core = exp(-dot(p.xz,p.xz)/(wide*wide));
    return vec3(.21,.62,1.4)*engineLight*core*4.2*exp(-max(below,0.)*.028)*smoothstep(-4.,5.,below);
  }`;

const seaLight = /* glsl */`
  precision highp sampler3D;
  ${airOf}
  ${skyOf}
  uniform sampler2D ripples; uniform sampler3D gas; uniform float seconds;
  ${jetSpill}
  ${cloudField}
  const vec3 jade=vec3(.006,.141,.229); // blue with a breath of jade: most of what one sees of it is the sky
  vec3 sunHere(float h,float up){return sunLight*${starLight.toFixed(1)}*sunLeftAt(h,up);}
  // A patch of changing wind can span hundreds of metres. Keep it
  // fixed in sea coordinates across the detailed mesh and the planet.
  vec3 windBand(vec2 p, float foot) {
    mat2 bias=mat2(.87,.49,-.49,.87);
    vec2 km=bias*p*.001;
    vec2 curl=textureLod(ripples,km*.028,log2(max(1.,foot*.014))).xy-.5;
    vec2 line=km*vec2(.28,.087)+curl*.044;
    vec3 band=textureLod(ripples,line,log2(max(1.,foot*.142))).xyz-.5;
    vec3 crossSea=textureLod(ripples,bias*km*.108+.22,log2(max(1.,foot*.056))).xyz-.5;
    return band+.74*crossSea+vec3(.48*curl,.12*curl.y);
  }
  // Slopes of the waves at a place in metres. What is smaller than a point of the picture makes the water rougher instead.
  vec2 waves(vec2 p,float foot,out float rough){
    vec2 sum=vec2(0.); rough=.0016;
    vec4 long_=vec4(173.,41.,11.3,2.7), high_=vec4(.070,.105,.135,.13), pace=vec4(.0052,.0125,.031,.075);
    for(int i=0;i<4;i++){
      float a=float(i)*2.1+.4; vec2 q=mat2(cos(a),sin(a),-sin(a),cos(a))*p/long_[i];
      float lod=log2(max(foot/long_[i]*512.,1.)), kept=1.-smoothstep(4.5,8.,lod);
      vec2 s=textureLod(ripples,q+seconds*pace[i]*vec2(.8,.6),lod).xy+textureLod(ripples,q.yx*1.31-seconds*pace[i]*vec2(.5,.9),lod).xy-1.;
      sum+=mat2(cos(a),-sin(a),sin(a),cos(a))*s*high_[i]*1.6; rough+=high_[i]*high_[i]*.11*(1.-kept*.85);
    }
    #ifdef CAPTURE_HULL
      // Small capillaries advect with the swell. Unresolved peaks broaden the sun.
      float kept=1.-smoothstep(.007,.075,foot);
      if(kept>0.) {
        vec2 crest=p*1.68+sum*.18+seconds*vec2(.12,-.08);
        vec2 fringe=textureLod(ripples,crest,log2(max(foot*860.,1.))).xy-.5;
        sum+=fringe*.049*kept;
      }
      rough+=.00024*(1.-kept);
    #endif
    float far=smoothstep(.25,2.8,foot);
    if (far>0.) {
      vec3 squall=windBand(p,foot);
      float chop=clamp(1.+1.04*squall.z,.51,1.71);
      rough*=mix(1.,chop,far);
      sum+=squall.xy*(.12*far);
    }
    return sum;
  }
  // The vessel and the light in it, as the water shows them turned upside down.
  #ifdef CAPTURE_HULL
  ${reflectedHull}
  #else
  vec4 vesselIn(vec3 place,vec3 way,float rough){
    if(vesselAt>400.) return vec4(0.);
    float flat_=max(dot(way.xz,way.xz),1e-4), t=max(-dot(place.xz,way.xz)/flat_,0.); vec3 q=place+way*t; float y=(q.y-vesselAt)/45., soft=1.5+t*sqrt(rough)*.9;
    float wide=7.2*sqrt(max(1.-y*y,0.)), in_=(1.-smoothstep(wide-soft,wide+soft,length(q.xz)))*(1.-smoothstep(.9,1.05,abs(y)))*step(.01,t)*min(1.,8./(6.+soft));
    return vec4(mix(vec3(.05,.10,.075),vec3(.52,.30,.13),smoothstep(-.2,.5,y)*.8)*.6*in_,in_*.85);
  }
  #endif
  vec3 seaColour(vec3 place,vec3 way,vec2 bent,float foam,float foot){
    float rough; vec2 slope=bent+waves(place.xz,foot,rough); vec3 n=normalize(vec3(-slope.x,1.,-slope.y));
    float cosv=max(dot(n,-way),.02); n=normalize(n-way*max(0.,.04-dot(n,-way))); vec3 r=reflect(way,n); r.y=max(r.y,.006+.35*sqrt(rough)*(1.-cosv)); r=normalize(r);
    float f=.02+.98*pow(1.-clamp(dot(n,-way),0.,1.),5.)/(1.+9.*rough);
    vec3 sun=sunHere(.004,toSun.y), above=airAt(vec3(0.,1.,0.)), sky=.55*airAt(r)+.45*airAt(normalize(r+vec3(0.,.16,0.)));
    sky=reflectedWeather(place,r,sky);
    vec4 ship=vesselIn(place,r,rough);
    sky=sky*(1.-ship.a)+ship.rgb;
    // The mirror image of the sun, broken by all the slopes that are too small to be seen.
    vec3 h=normalize(toSun-way); vec2 s=-h.xz/max(h.y,.05)-slope;
    // While the water sheet drains, it spreads the reflected solar disc.
    float spread=rough*2.+.007*(1.-smoothstep(7.14,7.43,seconds));
    float glint=exp(-dot(s,s)/spread)/(3.14159*spread);
    vec3 glitter=sun*min(glint/(4.*max(cosv,.08)*pow(max(h.y,.2),4.)),420.)*(.02+.98*pow(1.-clamp(dot(h,toSun),0.,1.),5.));
    vec3 light=sun*max(dot(n,toSun),0.)/3.14159+above*1.1;
    float through=pow(max(dot(way,toSun),0.),3.)*smoothstep(.02,.35,length(slope));
    vec3 body=jade*(light*1.25+sun*.20*through);
    // Foam is full of small bubbles: light that enters comes out again on every side.
    vec3 white=vec3(.86,.93,.95)*(light*1.5+sun*.13*(1.+max(dot(way,toSun),0.)))*(.42+1.05*textureLod(ripples,place.xz*.33,log2(max(foot*170.,1.))).z);
    // The sea reflects the pink dawn and the cooler shade of the cloud banks.
    vec3 reflected = sky*mix(vec3(1.,.75,.68),vec3(.48,.56,.83),smoothstep(.03,.34,r.y));
    vec3 dawn=mix(body*(1.-f)+reflected*f+.79*glitter*(1.-foam),white,foam);
    return dawn+lightFromJet(place)*(.17+.83*foam);
  }`;

const weather = /* glsl */`
  const vec3 storms[3]=vec3[](vec3(-.36,.915,-.18),vec3(.10,.95,-.42),vec3(-.70,.70,-.30));
  vec3 wound(vec3 p){
    for(int i=0;i<3;i++){
      vec3 e=normalize(storms[i]); float r=length(p-e), a=(i%2==0?1.:-1.)*4.4*exp(-r*r*(95.+40.*float(i)));
      p=mix(e*dot(e,p),p,cos(a))+cross(e,p)*sin(a);
    }
    return p;
  }
  uniform float octaves; uniform vec3 elsewhere;
  // How much cloud stands over a place of the planet. GRAIN is the size of a point of the picture there, the planet being 1.
  float weather(vec3 p,float grain){
    vec3 q=wound(p)+elsewhere; vec2 bend=textureLod(gas,q*.9+.3,0.).rg-.5;
    #ifdef CAPTURE_HULL
      bend.y+=.35*(textureLod(gas,q.zxy*1.73+.67,0.).r-.5);
    #endif
    q+=.05*vec3(bend.x,bend.y*.6,-bend.x);
    float f=2.1, w=.60, sum=0.; vec3 s=vec3(1.,1.6,1.);
    for(int i=0;i<11;i++){
      #ifdef CAPTURE_HULL
      // Power in the advected gas lies mostly in the first six modes.
      // Taper these before the bank shrinks to a single pixel at the limb.
      float kept=1.-smoothstep(.22,.87,f*grain*2.16);
      if(kept<=0.||float(i)>=octaves) break;
      #else
      float kept=1.-smoothstep(.10,.45,f*grain); if(kept<=0.||float(i)>=octaves) break;
      #endif
      // Read so that the large waves show no edges of the cells of the picture.
      vec3 c=(q*s*f*.36+float(i)*.137)*${cells}.-.5, part=fract(c); part=part*part*(3.-2.*part);
      sum+=(textureLod(gas,(floor(c)+part+.5)/${cells}.,0.).r-.5)*w*kept; f*=2.35; w*=i<6?.67:.60;
    }
    return sum;
  }`;

const world = `
  in vec2 at; out vec4 color;
  uniform vec2 lens; uniform mat3 toWorld; uniform vec3 eye; uniform float pixel, disc, skinned;
  #ifdef CAPTURE_HULL
  uniform vec2 lensOffset;
  #endif
  ${seaLight}
  ${weather}
  const float cloudLow=1.5, cloudHigh=2.3;
  // Where a ray crosses the shell at this height above the sea.
  float toShell(float h,float up,bool farSide){
    float b=up*(R+high), c=(high-h)*(2.*R+high+h), d=b*b-c; if(d<0.) return -1.;
    float s=sqrt(d); return farSide?-b+s:(b<0.?c/(-b+s):-b-s);
  }
  ${dawnSky}
  ${marineClouds}
  vec4 clouds(vec3 way,float hit){
    float from,to;
    if(high<cloudLow){ if(hit>0.) return vec4(0.,0.,0.,1.); from=toShell(cloudLow,way.y,true); to=toShell(cloudHigh,way.y,true); }
    else if(high<cloudHigh){ from=0.; to=hit>0.?toShell(cloudLow,way.y,false):toShell(cloudHigh,way.y,true); if(to<0.) to=toShell(cloudHigh,way.y,true); }
    else { from=toShell(cloudHigh,way.y,false); if(from<0.) return vec4(0.,0.,0.,1.); to=hit>0.?toShell(cloudLow,way.y,false):toShell(cloudHigh,way.y,true); }
    #ifdef CAPTURE_HULL
      // The sight line can miss the sea but still go through both cloud
      // decks. Stop at the underside of the near one, before the clear air.
      if(high>cloudHigh){
        float underside=toShell(cloudLow,way.y,false);
        if(underside>from) to=min(to,underside);
      }
    #endif
    float path=max(to-from,0.), t=from+min(path*.35,1.2);
    vec3 n=normalize((vec3(eye.x*.001,R+high,eye.z*.001)+way*t)/(R+(cloudLow+cloudHigh)*.5));
    float facing=max(abs(dot(n,way)),.01), grain=max(pixel*t/pow(facing,mix(.5,1.,smoothstep(20.,150.,high)))/R,2e-6);
    float w=weather(n,grain), round_=length(n.xz)*R;
    float near=exp(-round_*round_/90000.), cover=smoothstep(.10+.14*near,.50+.16*near,w)*smoothstep(.02,.14,abs(dot(n,way)));
    float before=octaves<9.?w-.10:weather(normalize(n+(toSun-n*dot(n,toSun))*max(.0025,grain*2.)),max(grain,.005));
    float relief=clamp(.75+2.4*(w-before),.19,1.6), thick=cover*path*3.4, up=dot(n,toSun);
    #ifdef CAPTURE_HULL
      // Integrate the free top and bottom of a bank along the slant of the
      // sight line. A single sample stretches into a sharp stripe at the limb.
      if(high>10.&&facing<.42){
        vec3 centre=vec3(eye.x*.001,R+high,eye.z*.001);
        float mass=0.;
        for(int j=0;j<7;j++){
          float v=(float(j)+.5)/7.;
          vec3 highAt=normalize(centre+way*mix(from,to,v));
          float parcel=weather(highAt,grain);
          float crown=.08+.17*pow(abs(v-.62)*1.55,2.);
          mass+=smoothstep(crown,.49,parcel)*(.66+.34*sin(v*3.141593));
        }
        float bank=mass/7.*min(path,11.)*2.65;
        bank*=smoothstep(.035,.17,facing);
        thick=mix(thick,bank,smoothstep(10.,60.,high)*(1.-smoothstep(.22,.42,facing)));
      }
      // The low sun picks out folds on each cloud crown inside the broad shadow.
      vec3 toward=toSun-n*up;
      float nearby=weather(normalize(n+toward*max(.00019,grain)),grain);
      float distant=weather(normalize(n+toward*max(.006,grain*3.)),max(grain,.002));
      relief*=clamp(1.+1.3*(w-nearby),.65,1.26)*exp(-.64*max(distant-w,0.));
      // A separate band of wind-sheared cirrus above the water clouds.
      // Project it at its own altitude to keep the parallax through ascent.
      if(high>24.){
        float upper=toShell(9.,way.y,false);
        vec3 cirrus=normalize(vec3(eye.x*.001,R+high,eye.z*.001)+way*upper);
        vec3 radial=cirrus*vec3(11.,25.,22.);
        float wind=textureLod(gas,radial,0.).r;
        float fray=textureLod(gas,radial*3.6+wind*.62,0.).r;
        float opal=smoothstep(.52,.96,.62*wind+.38*fray)*smoothstep(.035,.18,abs(dot(cirrus,way)));
        float altitude=smoothstep(24.,110.,high);
        thick+=opal*.52*altitude;
        relief*=1.+altitude*(fray-.5)*.34;
      }
    #endif
    float seen=1.-exp(-min(thick,24.));
    // The eye gets used to the dark up there: the last red light on the clouds looks golden to it.
    vec3 sun=sunHere(2.,up); sun=mix(sun,vec3(1.,.60,.27)*dot(sun,vec3(.55,.40,.05))*1.5,.75*smoothstep(15.,80.,high)); float c=dot(way,toSun), ahead=(1.-.55)/pow(1.56-1.5*c,1.5);
    float day=smoothstep(-.05,.6,up);
    vec3 light=sun*vec3(1.08,.93,.83)*(.085+.15*day+.115*ahead*exp(-thick*.35))*relief+airAt(vec3(0.,1.,0.))*(.55*(1.-smoothstep(3.,40.,high)))+sun*vec3(.010,.016,.022)+vec3(.010,.017,.030)*smoothstep(20.,150.,high);
    // The lee of each cloud bank sees blue sky while the crown still sees the sun.
    float lee=(1.-smoothstep(.2,.96,relief))*smoothstep(3.,19.,high);
    light=light*mix(vec3(1.),vec3(.64,.81,1.10),lee)+vec3(.006,.018,.047)*lee;
    return vec4(light*seen,1.-seen);
  }
  void main(){
    #ifdef CAPTURE_HULL
    vec3 way=normalize(toWorld*vec3((at*2.-1.+lensOffset)*lens,-1.));
    #else
    vec3 way=normalize(toWorld*vec3((at*2.-1.)*lens,-1.));
    #endif
    float hit=toSea(high,way.y); vec3 air=airAt(way), left_=leftAt(way), behind=vec3(0.); float solid=0.;
    vec4 cloud=clouds(way,hit);
    if(hit>0.){
      vec3 n=normalize(vec3(eye.x*.001,R+high,eye.z*.001)+way*hit); float facing=clamp(-dot(n,way),0.,1.), up=dot(n,toSun);
      // Round the vessel the skin of water lies over this and is drawn after it.
      if(hit<60.&&(skinned<.5||length(eye.xz+way.xz*hit*1000.)>1450.)) behind=seaColour(vec3(eye.x+way.x*hit*1000.,0.,eye.z+way.z*hit*1000.),way,vec2(0.),0.,pixel*hit*1000./sqrt(max(facing,.02)));
      if(hit>30.){
        // From high above single waves are gone and what is left is the colour of the water and a broad shine.
        vec3 sun=sunHere(.01,up), h=normalize(toSun-way); float over=max(dot(n,h),.05), bent=(1.-over*over)/(over*over);
        // The same broken mirror as near by, with every wave too small to be seen.
        vec3 wind=windBand(n.xz*(R*1000.),pixel*hit*1000./sqrt(max(facing,.02)));
        float spread=.0144*clamp(1.+wind.z,.52,1.65);
        vec2 slope=n.xz-h.xz/over-.12*wind.xy;
        float shine=min(exp(-mix(dot(slope,slope),bent,smoothstep(45.,120.,high))/spread)
          /(3.14159*spread)/(4.*max(facing,.08)*pow(over,4.)),60.);
        vec3 wide=jade*(sun*max(up,0.)*1.25+sun*.06)*(.8+.5*(textureLod(gas,n*9.,0.).r-.5))+sun*shine*(.02+.98*pow(1.-clamp(dot(h,toSun),0.,1.),5.))+sun*vec3(.004,.010,.016)*pow(1.-facing,3.)+vec3(.0016,.0085,.0120);
        behind=mix(behind,wide,smoothstep(30.,60.,hit));
      }
      // As short waves merge into a broad reflection, shoals of white
      // caps and long, smooth water lanes interrupt the path of the sun.
      float rising=smoothstep(.55,1.98,high)*(1.-smoothstep(8.,36.,high));
      if(rising>0.){
        vec2 place=n.xz*R;
        float footprint=pixel*hit*1000./sqrt(max(facing,.02));
        vec3 stream=windBand(place*731.,footprint);
        float broken=smoothstep(-.28,.32,.7*stream.z+.6*stream.y);
        float slick=textureLod(gas,vec3(.012*place,.52),0.).r;
        float caps=smoothstep(.54,.81,slick+.24*broken);
        behind*=mix(1.,.27+.83*broken+.35*slick,rising);
        behind+=vec3(.014,.038,.057)*rising*(caps+.22*broken);
      }
      // Seen from above, the gleam of the sun is broad and golden, not white, and it lies under the clouds: even a thin veil scatters it away.
      float top=max(behind.r,max(behind.g,behind.b)), kept=mix(1.,.062*log(1.+6.*top)/max(top,.01),smoothstep(.03,.25,top)*(.73*smoothstep(.55,2.67,high)+.27*smoothstep(3.,45.,high)));
      float gleam=smoothstep(.03,.25,top); behind=mix(behind*kept,vec3(1.,.62,.27)*top*kept,gleam*smoothstep(10.,60.,high)*.8)*mix(1.,cloud.a*cloud.a*cloud.a,gleam*smoothstep(1.,6.,high));
      solid=1.;
    } else {
      // Low down the air makes a wide glow round the sun. From above it is a small sharp disc with a thin golden rim.
      float c=dot(way,toSun), thin=smoothstep(6.,45.,high), off=length(way-toSun), wide=mix(.0085,.0066,thin), edge=max(pixel*.8,.0003);
      float round_=1.-smoothstep(wide-edge,wide+edge,off), rim=exp(-max(off-wide,0.)/.0032)*(1.-round_);
      behind=disc*(sunLight*round_*mix(900.,34.,thin)+vec3(1.,.55,.16)*rim*2.6*thin+sunLight*(9.*exp(-(1.-c)*2600.)+1.1*exp(-(1.-c)*150.))*(1.-thin));
    }
    vec3 light=behind*cloud.a*left_+cloud.rgb*left_+air*mix(vec3(1.),hit>0.?vec3(.30,.44,.74):vec3(.62),smoothstep(20.,150.,high));
    if(hit<=0.) light=sunriseBanks(way,dawn(way,light));
    float dim=dot(air,vec3(.3,.6,.1));
    color=vec4(light,solid>.5?1.:1.-cloud.a*dot(left_,vec3(.333))*exp(-dim*26.));
  }`;

const skinVertex = heave => `
  out vec3 place; out vec2 bent;
  uniform float shift, seconds; uniform sampler2D ripples;
  ${heave}
  void main(){
    vec2 p=position.xz; float h=heave(p), e=.15+.004*length(p);
    bent=vec2(heave(p+vec2(e,0.))-heave(p-vec2(e,0.)),heave(p+vec2(0.,e))-heave(p-vec2(0.,e)))/(2.*e);
    place=vec3(p.x,h-dot(p,p)/12e6,p.y);
    gl_Position=projectionMatrix*viewMatrix*vec4(place-vec3(0.,shift,0.),1.);
  }`;

function disc(reach, rings, spokes) {
  const points = [0, 0, 0], index = [], at = (i, j) => i ? 1 + (i - 1)*spokes + j%spokes : 0;
  for (let i = 1; i <= rings; i++) for (let j = 0; j < spokes; j++) {
    const r = reach*(.18*(i/rings) + .82*(i/rings)**4), a = 2*Math.PI*j/spokes;
    points.push(r*Math.cos(a), 0, r*Math.sin(a));
  }
  for (let j = 0; j < spokes; j++) index.push(0, at(1, j + 1), at(1, j));
  for (let i = 1; i < rings; i++) for (let j = 0; j < spokes; j++) index.push(at(i, j), at(i, j + 1), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j));
  const shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  shape.setIndex(index);
  return shape;
}

/** HEAVE is GLSL with two functions of a place in metres round the axis: heave(vec2), how high the water stands there, and foamAt(vec2), how white it is. */
export async function createSea(air, heave, fineness = 2) {
  const [ripples, gas] = await Promise.all([picture('listeners-ripples'), turbulence()]);
  const mirror = film.ultra ? vesselReflection() : null, defines = mirror ? { CAPTURE_HULL:1 } : {};
  const uniforms = {
    ...mirror?.uniforms,
    lensOffset:{ value:new T.Vector2() },
    ...air.uniforms, ripples:{ value:ripples }, gas:{ value:gas }, seconds:{ value:0 }, vesselAt:{ value:0 }, engineLight:{ value:0 },
    lens:{ value:new T.Vector2() }, toWorld:{ value:new T.Matrix3() }, eye:{ value:new T.Vector3() }, pixel:{ value:.001 }, disc:{ value:1 }, skinned:{ value:0 }, octaves:{ value:11 }, elsewhere:{ value:new T.Vector3(.94, .67, .13) }, shift:{ value:0 },
  };
  const all = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
    glslVersion:T.GLSL3, defines, uniforms, vertexShader:wholeScreen, fragmentShader:world, depthTest:false, depthWrite:false,
    blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor,
  }));
  const skin = new T.Mesh(disc(1500, ...opticsSize([[70, 140], [90, 200], [130, 300]][fineness], [512, 832])), new T.ShaderMaterial({
    glslVersion:T.GLSL3, defines, uniforms, vertexShader:skinVertex(heave), fragmentShader:`
      in vec3 place; in vec2 bent; out vec4 color; uniform vec3 eye; uniform float pixel;
      ${seaLight}
      ${heave}
      void main(){
        vec3 way=place-eye; float far=length(way); way/=far;
        vec3 left_=leftAt(vec3(way.x,min(way.y,horizon(high)-.0004),way.z)); float share=clamp(far/max(toSea(high,min(way.y,-.0001))*1000.,1.),0.,1.);
        vec3 light=seaColour(place,way,bent,foamAt(place.xz),pixel*far/sqrt(max(-way.y,.02)));
        color=vec4(light*pow(left_,vec3(share))+airAt(way)*share,1.);
      }`,
  }));
  all.frustumCulled = skin.frustumCulled = false;
  all.renderOrder = -90;
  skin.renderOrder = -3;
  const size = new T.Vector4();
  all.onBeforeRender = (renderer, _, camera) => {
    const lens = camera.projectionMatrix.elements;
    renderer.getCurrentViewport(size);
    uniforms.lens.value.set(1/lens[0], 1/lens[5]);
    if (mirror) uniforms.lensOffset.value.set(lens[8],lens[9]);
    uniforms.toWorld.value.setFromMatrix4(camera.matrixWorld);
    uniforms.pixel.value = 2/lens[5]/size.w;
    all.material.uniformsNeedUpdate = true;
  };
  return { all, skin, uniforms, mirror, dispose() { mirror?.dispose(); } };
}
