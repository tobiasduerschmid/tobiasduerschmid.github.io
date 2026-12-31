// The sea at the receiver of the Listeners, from below and from above. The still surface lies at y = 0 where the great fan stands,
// and it falls away to all sides, because their world is a ball.
//
// Whoever needs this sea in another scene, by day or by night:
//   const state=conditions(), below=new T.Scene();
//   const sea=await openSea(scene,{state,cast:below,renderer,sunWay}); await sea.ready;     SUNWAY: towards the sun, as one sees it from under the water
//   sea.update({time,camera,sun,gold,swell,fine,glow,turn,starlight,broken});               in every picture, after the camera has been placed
// WAVE TIME defaults to TIME. Pass a shared ocean and a continuous waveTime
// when a take spans multiple shots or includes floating actors.
// SUN 1 is day and .03 night, GOLD 1 a low sun, STARLIGHT 1 the full night sky and 0 none. SWELL and FINE are slopes: .0035 is dead calm, .045 a light wind.
// FOAM [on the folds, half the width of the emerging fan, seconds since a burst at BURST [x,z], height of the joint]. SKY 1: the blue evening. FINENESS 2, 1 or 0.
// GLOW: the lamps of the city below. LASTLIGHT 1: a band of dusk on the horizon. BROKEN [x,z,seconds]: rings where something came through the surface so long ago, [0,0,-1] for none.
// BELOW holds what the water has to mirror, turned upside down at the surface; it may stay empty. Set state.waterline.value with waterlineAt().
// Shaders of things that stand in this sea begin with MEDIUM and end with throughWater() where underWater() is true.
// By day the scene draws its own sky; openAir(way) in MEDIUM is the light that this water mirrors from there.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import {swell,seaMotion} from '../film-swell.mjs';
import {reflectCamera,waterReflection} from '../film-reflection.mjs';
import {oceanDisc} from './ocean-surface.mjs';
import {film,formatOf,opticsSize} from './light-fineness.mjs';
import {engrave} from './surface-detail.mjs';
import {heavens} from './heavens.mjs';
import {picture} from './assets.mjs';
import {optics,underWater,water} from './water.mjs';
import {currents} from './listeners-waterlight.mjs';
import {curtains} from './listeners-aurora.mjs';

/** In metres. Small enough for a horizon that is faintly curved. */
export const radius=42000;
const reach=2600;

// Long, low swell under the receivers. Leave the little scales of wind
// and the wake around the swimmer to the surface material.
export function listenerSwell(){
  return swell({gravity:9.81,baked:false,falloff:.055,waves:[
    [23.5,-.92,.62,.078], [13.1,-.54,2.9,.044], [7.65,1.09,3.71,.026],
    [4.29,-1.31,1.75,.016], [2.61,.36,5.08,.009], [1.42,1.57,1.2,.0051],
    [.81,-.84,4.5,.0028], [.47,2.02,.3,.0014],
  ]});
}

const curvature=`float levelAt(vec2 p){return -dot(p,p)/${(2*radius).toFixed(1)};}`;

/** The swell at the actor's world position, once the spray has settled. */
export const surfaceAtActor=`
  ${curvature}
  ${seaMotion}
  float surfaceAt(vec2 p,out vec2 slope){
    float crest;
    vec3 sea=orbit(vec3(p.x,0.,p.y),0.,slope,crest);
    // Invert the horizontal orbit to first order. Ignoring it leaves
    // the film of water on the skin up to a centimetre off the mesh.
    float height=sea.y-dot(slope,sea.xz-p)+levelAt(p);
    slope-=p/${radius}.;
    return height;
  }`;

/** Light under and over the water, for everything that stands in this sea. Put it before the shaders that call it. */
export const medium=`
  ${optics}
  uniform vec3 sunlight;      // the sun just above the water
  uniform vec3 sky;           // the daylight sky
  uniform float lastLight;    // the band of dusk along a part of the horizon
  uniform vec4 waterline;     // where the surface crosses the lens: height at the left, slope, waves in it, clock
  uniform vec2 pictureSize;
  float waterlineAt(float x){
    return waterline.x+waterline.y*x+waterline.z*(sin(x*9.+waterline.w*3.1)*.5+sin(x*23.-waterline.w*4.3)*.2);
  }
  bool underWater(){
    vec2 q=gl_FragCoord.xy/pictureSize;
    return q.y<waterlineAt(q.x);
  }
  ${curvature}
  // Light that the water itself sends from one direction to a place so many metres deep.
  vec3 waterLight(float depth,vec3 way){return between(max(depth,0.),way,400.);}
  vec3 throughWater(vec3 light,vec3 way,float metres){
    return light*exp(-water.clear*metres)+between(max(water.surface-cameraPosition.y,0.),way,metres);
  }
  // The night sky for metal that is too rough to show it: blue from above, a broad band of stars, black water below.
  vec3 skyLight(vec3 way){
    vec3 blue=mix(vec3(.0006,.0012,.0030),vec3(.0052,.011,.034),smoothstep(-.12,.35,way.y));
    float across=dot(way,normalize(vec3(.88,.42,.22)));
    float band=exp(-across*across*16.)*smoothstep(-.05,.3,way.y);
    return blue+vec3(.038,.029,.058)*band;
  }
  // What surrounds a place, in the air or in the water.
  vec3 surroundings(vec3 place,vec3 way){
    float deep=levelAt(place.xz)-place.y;
    return mix(skyLight(way)*1.7,waterLight(deep,way),smoothstep(-.05,.05,deep));
  }
  // The sky by day with the sun in it, for a direction in the air.
  vec3 openAir(vec3 way){
    vec2 low=water.toSun.xz*1.334;
    vec3 sun=normalize(vec3(low.x,sqrt(max(.02,1.-dot(low,low))),low.y));
    float towards=max(dot(way,sun),0.);
    return sky*mix(1.25,.62,max(way.y,0.))*(.62+.5*pow(towards,6.))+sunlight*(vec3(.46,.33,.16)*pow(towards,26.)+26.*smoothstep(.9950,.9992,towards))
      +sunlight*vec3(.40,.19,.04)*pow(towards,20.);
  }
  // What is left of the day after sunset: deep orange on the line of the sea, then rose, then teal, on one side only.
  vec3 duskLight(vec3 way){
    float up=max(way.y+.032,0.), side=dot(normalize(way.xz+1e-5),normalize(vec2(-.72,-.69)));
    float part=smoothstep(.45,1.,side);
    vec3 band=vec3(.88,.29,.035)*exp(-up*42.)+vec3(.105,.041,.086)*exp(-up*17.)+vec3(.003,.030,.132)*exp(-up*6.5);
    return lastLight*part*band;
  }
  vec3 sunAt(vec3 place){
    return place.y>levelAt(place.xz)?vec3(0.):sunlight*sunInWater(place);
  }`;

/** What all shaders of the sea share: one change reaches every one of them. */
export function conditions(){
  return {water:{value:water}, sunlight:{value:new T.Color()}, sky:{value:new T.Color()}, lastLight:{value:0},
    stations:{value:null}, receiverTime:{value:0}, firstSignal:{value:new T.Vector2()}, lastSignal:{value:new T.Vector2()},
    skimming:{value:new T.Vector4()}, course:{value:new T.Vector2()},
    waterline:{value:new T.Vector4(9,0,0,0)}, pictureSize:{value:new T.Vector2(1,1)}};
}

// The dome and the clinging meniscus span just over half a metre.
// Their passage determines both the wet image and what runs off the glass.
const domeHeight=.56;
export const waterlineAt=(height,seconds,out)=>out.set(.5-height/domeHeight,.05*Math.sin(seconds*2.1),.05,seconds);

const surfaceShader=`
  ${medium}
  ${waterReflection}
  varying vec2 seaSlope;
  varying vec3 place;
  #ifdef CROSSING
    varying float wetSide;
  #endif
  uniform float seconds, swell, fine, cityGlow;
  uniform float air;          // how much daylight is left over the water
  uniform vec4 foam;
  uniform vec2 broken;        // where we came out
  uniform vec3 rings;         // where something broke the surface, and how long ago
  uniform vec4 skimming;      // visitor's position, exposure above water, and crest light
  uniform vec2 course;
  uniform sampler2D ripples, heavensBelow, lampsBelow;
  ${currents}
  uniform vec4 lensOf;        // half the width and the height of the picture and of the picture of the sky
  // The shoulders push two narrow crests aside. They lead into the
  // circular wake left at the point where the swimmer took a breath.
  vec2 bowWave(vec2 p,vec2 drift,float footprint,out float plankton,out float crestLight){
    plankton=0.; crestLight=0.;
    vec2 to=p-skimming.xy;
    if(skimming.z<=0. || dot(to,to)>21.) return vec2(0.);
    vec2 across=vec2(-course.y,course.x);
    float aft=.73-dot(to,course), side=dot(to,across);
    float seam=abs(side)-.11-.58*aft+.29*drift.x;
    float arc=exp(-8.1*seam*seam)*smoothstep(-.07,.33,aft)*(1.-smoothstep(1.33,3.56,aft));
    float crest=cos(20.*seam-2.53*receiverTime+1.7*drift.y);
    float push=arc*skimming.z;
    plankton=push*(.052+.093*max(0.,crest))*smoothstep(-.18,.15,drift.y+.5*drift.x);
    if(skimming.w>0.){
      // Keep the near ridge readable when it is narrower than a pixel.
      float ridge=seam/sqrt(.05+footprint*footprint*.12);
      float brokenRidge=smoothstep(-.24,.13,drift.y+.55*drift.x);
      crestLight=skimming.w*push*exp(-ridge*ridge)*brokenRidge
        *smoothstep(.16,.48,aft)*(1.-smoothstep(1.65,2.65,aft))*smoothstep(-.04,.18,-side);
    }
    return (across*sign(side)+.58*course)*push*crest*.036;
  }
  vec2 slopes(vec2 p,out float lost,out float plankton,out float crestLight,out vec2 drift){
    vec2 a=texture2D(ripples,p*.0137+seconds*vec2(.0021,.0012)).xy-.5;
    vec2 b=texture2D(ripples,p.yx*.071+seconds*vec2(-.0052,.0061)).xy-.5;
    vec2 c=texture2D(ripples,p*.41+seconds*vec2(.021,-.012)).xy-.5;
    drift=.26*a+.72*b.yx+.42*c;
    float metre=length(fwidth(p));
    lost=smoothstep(.02,1.6,metre);
    vec2 slope=8.*(swell*a+fine*(.8*b.yx+.6*c));
    ${engrave(`
    // The capillary waves ride the long swell. Integrate the unresolved
    // end of their spectrum into the soft reflection, as in the deep sea.
    vec2 carried=p+.11*a+.024*b;
    for(int i=0;i<12;i++){
      float k=11.*exp(.21*float(i)), az=.7+2.17*sin(2.4*float(i));
      vec2 dir=vec2(cos(az),sin(az));
      float phase=k*dot(dir,carried)-.5*sqrt(9.81*k+.000073*k*k*k)*seconds;
      slope-=fine*.24*dir*sin(phase)*exp(-.42*k*k*metre*metre);
    }
    `)}
    // A back that came up and went down again leaves rings, which widen and fade.
    slope+=bowWave(p,drift,metre,plankton,crestLight);
    if(rings.z<0.) return slope;
    vec2 d=p-rings.xy;
    float r=length(d), front=rings.z*1.15, ring=(r-front*.62)/(.35+front*.30);
    float packet=exp(-ring*ring-rings.z*.42);
    float crest=sin((r-front)*8.5);
    // Small patches of plankton respond to the pressure of the wake.
    // The underlying wave map breaks the light into uneven strands.
    float wakeLife=smoothstep(0.,.38,rings.z)*(1.-smoothstep(2.,5.,rings.z));
    plankton+=packet*wakeLife*smoothstep(-.06,.20,c.x+.45*b.y)*(.22+.78*crest*crest);
    return slope+d/max(r,.05)*crest*packet*.16;
  }
  // The tips lean towards the lens. The bow of the fan sets the position
  // of the wake, and the passing waves break up its edge.
  float bowAt(float x){
    float along=clamp((length(vec2(x,min(foam.w,0.)))-1.36)/11.,0.,1.);
    return 1.3*along*along;
  }
  float contact(vec2 p){
    float drift=texture2D(ripples,p*.15+seconds*vec2(-.024,.013)).z-.5;
    float offset=p.y-bowAt(p.x)+drift*1.4;
    float edge=abs(p.x)+drift*1.7;
    float span=smoothstep(0.,2.,foam.y)*(1.-smoothstep(foam.y-.8,foam.y+.35,edge));
    return span*(.68*exp(-offset*offset*9.)+.32*exp(-offset*offset*1.05));
  }
  // Wind stretches whitecaps into streaks. Bubbles drift at a different
  // speed from the wave that made them, leaving small pools of clear water.
  float froth(vec2 p){
    vec2 flow=texture2D(ripples,p*.09+seconds*vec2(-.011,.008)).xy-.5;
    vec2 q=p+flow*.42;
    float eddy=texture2D(ripples,q*vec2(.44,.8)-seconds*vec2(.043,.06)).z;
    float bubbles=texture2D(ripples,q.yx*1.8+seconds*vec2(.07,-.11)).z;
    return smoothstep(.32,.68,.6*eddy+.4*bubbles)+.28*smoothstep(.59,.74,bubbles);
  }
  float foamAt(vec2 p){
    if(foam.x<=0.&&foam.y<=0.&&(foam.z<-.06||foam.z>5.)) return 0.;
    float folds=foam.x*smoothstep(.65,.82,texture2D(ripples,p*vec2(.013,.031)+seconds*.0016).z);
    float r=length(p-broken), t=max(0.,foam.z), edge=(r-.6-t*2.1)/(.45+t*.8);
    float ring=smoothstep(-.06,.12,foam.z)*(exp(-edge*edge)+.45*exp(-r*r/(3.+9.*t)))*exp(-t*.85);
    float much=max(folds*.54,max(contact(p),ring*1.3));
    if(much<.02) return 0.;
    return clamp(much*(.14+.93*froth(p)),0.,1.);
  }
  // The roofs of the submerged city rise from 38 m to 16 m below
  // the waves. Project through the surface normal into each neighbourhood.
  vec3 cityBelow(vec2 p,float footprint){
    vec2 cell=floor(p/6.1), in_=fract(p/6.1)-.5;
    vec3 sum=vec3(0.);
    float soften=min(.27,footprint*.07);
    for(int i=0;i<CELLS;i++){
      vec2 o=CELLS==1?vec2(0.):vec2(i%3-1,i/3-1), c=cell+o, r=fract(sin(vec2(dot(c,vec2(12.9,78.2)),dot(c,vec2(39.3,11.1))))*43758.5);
      vec2 d=in_-o-(r-.5)*(CELLS==1?.21:.85);
      float power=fract(17.1*r.y+53.3*r.x), gold=smoothstep(.45,.67,fract(12.7*r.y));
      float room=dot(d,d), blur=.011+soften*soften;
      vec2 street=vec2(r.y-.48,.49-r.x)*.59;
      float pane=exp(-room/blur)+.66*exp(-dot(d+street,d+street)/blur)+.4*exp(-dot(d-street,d-street)/blur);
      float halo=exp(-room*12.)*(1.-smoothstep(.21,.34,room));
      vec3 lamps=mix(vec3(.013,.162,.189),vec3(.239,.146,.035),gold);
      sum+=lamps*(.04+power*power)*(.60*halo+1.30*pane*.011/blur);
    }
    float quarters=texture2D(ripples,p*.0042+.31).z*1.5+texture2D(ripples,p*.0011).z-1.08;
    return sum*(.08+.92*smoothstep(-.06,.51,quarters))*(1.-smoothstep(.98,6.,footprint));
  }
  // Each wave tilts only the last part of the optical path. A reflection
  // at the foot of a fan stays at its foot while the rays sway above it.
  vec4 goldBelow(vec3 way, vec3 reflected, float lost) {
    vec3 flatWater=normalize(vec3(place.x/${radius}.,1.,place.z/${radius}.));
    vec3 calm=reflect(way,flatWater);
    float distanceToWave=distance(place,cameraPosition);
    float beyond=max(0.,place.z-bowAt(place.x))/max(.05,-calm.z);
    vec3 hit=place+beyond*calm;
    float nearFan=(1.-smoothstep(10.,13.,abs(hit.x)))*(1.-smoothstep(13.,16.,hit.y))*smoothstep(-2.,0.,place.z);
    vec2 toRelay=normalize(relay-cameraPosition.xz);
    float relayView=smoothstep(.991,.997,dot(normalize(way.xz),toRelay));
    float high=mix(7.,47.,relayView);
    float share=mix(high/(high+max(.1,cameraPosition.y)),beyond/(beyond+distanceToWave),nearFan);
    float stretch=share+.18*smoothstep(0.,.13,share)*(1.-share);
    // The reflected animal is centimetres from the surface. Large
    // deflections appropriate to distant lamps detach it from its wake.
    float nearby=skimming.z*(1.-smoothstep(.58,1.85,distance(place.xz,skimming.xy)));
    stretch=mix(stretch,.085,nearby);
    vec3 movement=(reflected-calm)*vec3(1.13,-1.42,1.13);
    // Project the ray into the unshifted camera that drew the mirror.
    vec3 sight=mat3(viewMatrix)*(way+stretch*movement);
    vec2 at=.5+.5*sight.xy/(lensOf.xy*max(.05,-sight.z));
    vec2 pixels=vec2(textureSize(lampsBelow,0));
    float spread=length(fwidth(at)*pixels);
    // Each pixel also sees unresolved waves. Integrate their angular
    // spread with the projected footprint so a lamp crossing the crest
    // of a ripple can't switch between a pinprick and a broad reflection.
    float cone=pixels.y*(.0019+.0036*stretch+.0041*lost);
    float level=.5*log2(1.+cone*cone+.75*spread*spread);
    float smear=.00067+.0029*stretch+.0031*lost;
    vec2 shift=vec2(0.,smear);
    vec4 light=textureLod(lampsBelow,at,level)*.34;
    light+=(textureLod(lampsBelow,at+shift,level)+textureLod(lampsBelow,at-shift,level))*.216;
    light+=(textureLod(lampsBelow,at+2.4*shift,level+.66)+textureLod(lampsBelow,at-2.4*shift,level+.66))*.114;
    // A ray bent beyond the mirror must not repeat the outermost
    // illuminated pixel in a streak along the edge of the picture.
    vec2 edge=.5-abs(at-.5);
    return light*smoothstep(-.009,.0,min(edge.x,edge.y));
  }
  vec3 fromAbove(vec3 way,vec3 normal,float plankton,float lost,vec3 gleam){
    // Where a wave is smaller than a point of the picture, its slope still spreads the mirror image upright.
    vec3 r=reflect(way,normal);
    r.y=max(r.y,.004);
    vec2 q=mirrorUV(r,1./lensOf.zw);
    float soft=max(1.2+2.2*lost,mirrorLod(heavensBelow,q,lost));
    vec3 image=air*openAir(r)+duskLight(r)+textureLod(heavensBelow,q,soft).rgb*.5+textureLod(heavensBelow,q+vec2(0.,.012*(.3+lost)),soft+.7).rgb*.25+textureLod(heavensBelow,q-vec2(0.,.012*(.3+lost)),soft+.7).rgb*.25;
    vec4 lamps=goldBelow(way,r,lost);
    float f=waterFresnel(dot(-way,normal)+.02,.02,5.);
    vec3 down=refract(way,normal,.75);
    vec2 path=down.xz/max(.2,-down.y);
    float width=length(fwidth(place.xz));
    vec3 lights=cityBelow(place.xz+path*16.,width);
    #if CELLS > 1
      lights+=vec3(.12,.32,.43)*cityBelow(place.xz+path*38.,width+.69);
    #endif
    vec3 body=vec3(.0006,.0035,.014)+waterLight(0.,down)*.6+cityGlow*lights;
    body+=vec3(.012,.74,.93)*plankton;
    float white=foamAt(place.xz);
    float burnish=f+.049*(1.-f);
    return mix(gleam+body*(1.-f)+f*image*(1.-lamps.a)+burnish*lamps.rgb,vec3(.010,.017,.034)+air*sky*.6+lamps.rgb*.5+duskLight(vec3(-.72,.0,-.69))*.10,white*.8);
  }
  // Intersect the reflected sightline with the fan, then project that
  // point into the mirror. The image stays attached to the waterline.
  vec3 reflectedFan(vec3 back){
    vec3 deep=waterLight(0.,vec3(back.x,-abs(back.y),back.z));
    float beyond=place.z-bowAt(place.x);
    float range=max(0.,beyond)/max(.025,-back.z);
    vec3 hit=place+back*range;
    vec3 view=mat3(viewMatrix)*(vec3(hit.x,-hit.y,hit.z)-cameraPosition);
    vec2 uv=.5+.5*view.xy/(lensOf.xy*max(.05,-view.z));
    float border=min(.5-abs(uv.x-.5),.5-abs(uv.y-.5));
    float valid=smoothstep(0.,.04,border)*smoothstep(-.1,.2,beyond)*smoothstep(0.,.12,-back.z);
    vec4 fan=texture2D(lampsBelow,uv);
    vec3 transmission=exp(-water.clear*min(50.,range));
    return deep*(1.-valid*fan.a)+valid*fan.rgb*transmission*.71;
  }
  vec3 fromBelow(vec3 way,vec3 normal,float lost){
    // Light from the whole sky comes in through one round window. Outside of it the surface mirrors the deep, and the fan that stands in it.
    float c=dot(way,normal), k=1.-1.7796*(1.-c*c), rough=.17+.20*lost;
    vec3 out_=normalize(1.334*way+(sqrt(max(k,.0004))-1.334*c)*normal), back=reflect(way,-normal);
    // On every wave are smaller ones that no lens can tell apart, so the window and the mirror flow into each other over its slope.
    float inside=smoothstep(-rough,rough*1.9,k)*(1.-waterFresnel(sqrt(max(k,0.))+.12,.02,5.));
    // Where a crest just lets the light through, it gathers it into a thin line.
    float fold=(k-.16)/(.042+.05*lost), crest=exp(-fold*fold)*(1.-lost);
    vec3 above=openAir(out_)+skyLight(out_)*1.5;
    vec3 seen=mix(reflectedFan(back),above,inside)+sky*crest*.48;
    // Drops of light run along the crests, and foam shines through from above.
    vec2 flat_=water.toSun.xz*1.334;
    float towards=max(dot(out_,normalize(vec3(flat_.x,sqrt(max(.02,1.-dot(flat_,flat_))),flat_.y))),0.);
    float glint=foam.x*smoothstep(.760,.88,texture2D(ripples,place.xz*1.9+seconds*vec2(.09,.05)).z*.55+texture2D(ripples,place.zx*.67-seconds*vec2(.05,.03)).z*.60)*exp(-39.*(k-.06)*(k-.06))*(1.-lost);
    seen+=(sunlight*vec3(1.5,.95,.36)+sky*.5)*glint*(.25+pow(towards,3.)*1.6);
    return mix(seen,sky*1.5+sunlight*vec3(.50,.36,.18)*(.25+pow(towards,3.)),foamAt(place.xz)*.72);
  }
  void main(){
    vec3 way=place-cameraPosition;
    float far=length(way);
    way/=far;
    #ifdef CROSSING
      bool wet=wetSide>.5;
      if(wet==gl_FrontFacing || wet!=underWater()) discard;
    #endif
    float lost, plankton, crestLight;
    vec2 drift, slope=slopes(place.xz,lost,plankton,crestLight,drift);
    slope=seaSlope+slope*mix(1.,.55,lost);
    vec3 gleam=vec3(0.);
    if(gl_FrontFacing) gleam=waterlight(place.xz,length(fwidth(place.xz)),drift,slope)+vec3(.10,.59,.65)*crestLight;
    vec3 normal=normalize(vec3(-slope.x+place.x/${radius}.,1.,-slope.y+place.z/${radius}.));
    if(gl_FrontFacing) gl_FragColor=vec4(fromAbove(way,normal,plankton,lost,gleam),1.);
    else{
      gl_FragColor=vec4(throughWater(fromBelow(way,normal,lost),way,far),1.);
    }
  }`;

/** CAST is everything that the water has to mirror: a scene of its own, already turned upside down at the surface. */
export async function openSea(scene,{state,cast,renderer,sunWay,ocean=listenerSwell()}){
  const ripples=await picture('listeners-ripples');
  const {capture}=formatOf(renderer);
  const central=capture?.ultra ? new T.PerspectiveCamera() : null;
  const target=(size,options)=>new T.WebGLRenderTarget(size,size*9/16,{type:T.HalfFloatType,...options});
  const heavensBelow=target(opticsSize(1024,3072),{depthBuffer:false,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});
  const lampsBelow=target(opticsSize(1280,3840),{samples:4,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});
  const uniforms={...state,...ocean.uniforms,
    seconds:{value:0}, swell:{value:.01}, fine:{value:.01}, cityGlow:{value:1}, air:{value:0}, foam:{value:new T.Vector4()}, broken:{value:new T.Vector2()}, rings:{value:new T.Vector3(0,0,-1)},
    ripples:{value:ripples}, heavensBelow:{value:heavensBelow.texture}, lampsBelow:{value:lampsBelow.texture}, lensOf:{value:new T.Vector4()},
  };
  const shape=oceanDisc({reach,inner:2.4,rings:opticsSize(160,384),spokes:opticsSize(256,576)});
  const material=defines=>new T.ShaderMaterial({defines:{...defines,...ocean.defines},uniforms,side:T.DoubleSide,
    vertexShader:`${seaMotion}
      ${curvature}
      varying vec3 place;
      varying vec2 seaSlope;
      #ifdef CROSSING
        varying float wetSide;
      #endif
      uniform sampler2D ripples;
      uniform float seconds;
      uniform vec4 foam;
      void main(){
        float crest;
        place=orbit(position,0.,seaSlope,crest);
        place.y+=levelAt(place.xz);
        // The rising fan adds a short, local wake on top of the swell.
        float nearFan=1.-smoothstep(11.,17.,length(position.xz));
        float ruffle=textureLod(ripples,position.xz*.07+seconds*vec2(-.028,.032),3.).z-.5;
        place.y+=nearFan*foam.x*ruffle*.42;
        #ifdef CROSSING
          // The top and bottom of the dome see opposite faces at once. Keep
          // the near patch outside the lens so the near plane cannot cut a
          // horizontal strip from the reflection as the lens centre surfaces.
          wetSide=float(gl_InstanceID);
          float side=2.*wetSide-1.;
          float gap=side*(place.y-cameraPosition.y);
          float closeUp=1.-smoothstep(.75,3.5,distance(cameraPosition.xz,place.xz));
          place.y+=side*max(0.,${domeHeight/2}-gap)*closeUp;
        #endif
        gl_Position=projectionMatrix*viewMatrix*vec4(place,1.);
      }`,
    fragmentShader:surfaceShader});
  // Draw both sides of the dome in one call, sharing a single mirror pass.
  // Once the lens clears the surface, the ordinary sea needs no extra work.
  const surfaces=[{CELLS:9},{CELLS:9,CROSSING:''}].map(defines=>{
    const mesh='CROSSING' in defines
      ? new T.InstancedMesh(shape,material(defines),2)
      : new T.Mesh(shape,material(defines));
    mesh.frustumCulled=false;
    scene.add(mesh);
    return mesh;
  });
  const dome=new T.Mesh(new T.SphereGeometry(1,8,6),new T.ShaderMaterial({
    uniforms:state,side:T.BackSide,depthWrite:false,
    vertexShader:'varying vec3 way; void main(){way=position;gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;}',
    fragmentShader:`${medium} varying vec3 way;
      void main(){ if(!underWater()) discard; gl_FragColor=vec4(waterLight(water.surface-cameraPosition.y,normalize(way)),1.); }`,
  }));
  dome.frustumCulled=false;
  dome.renderOrder=-90;
  // The shared water gives light, fog and drifting specks to the builders who swim here. Its surface is replaced by the one above.
  const others=new Set(scene.children), immerse=underWater(scene,{density:.045,surface:0,snow:.7});
  const [drift,shared]=scene.children.filter(one=>!others.has(one)&&(one.isPoints||one.isMesh)).sort(one=>one.isPoints?-1:1);
  scene.remove(shared);
  immerse(0);
  scene.userData.sun.position.copy(sunWay).multiplyScalar(60);
  const fill=scene.onBeforeRender, plainFog=new T.FogExp2(0,0), wetFog=scene.fog;
  scene.onBeforeRender=(card,...rest)=>{
    fill(card,...rest);
    const {width,height}=card.getRenderTarget()??card.getDrawingBufferSize(size);
    state.pictureSize.value.set(width,height);
    // The card only listens to the shared water while the lens is in it.
    water.here=+(rest[1].position.y<0);
    // The builders swim between the sun and the lens: what one sees of them is their shade.
    water.brightness*=.05;
    // The water just under the surface is clearer than in the city.
    water.clear.multiplyScalar(.17);water.down.multiplyScalar(.17);water.veil.multiplyScalar(.62);water.halo.multiplyScalar(.62);
    // Sapphire in the shadow of the fan, with the green confined to the shallows.
    const deep=T.MathUtils.smoothstep(-rest[1].position.y,2,19);
    water.veil.b*=1.56+.39*deep;water.veil.g*=.97-.40*deep;water.veil.r*=.30;
    water.halo.multiplyScalar(.79-.21*deep);
  };
  const dusk=new T.Mesh(dome.geometry,new T.ShaderMaterial({uniforms:state,side:T.BackSide,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:dome.material.vertexShader,fragmentShader:`${medium} varying vec3 way; void main(){gl_FragColor=vec4(duskLight(normalize(way)),1.);}`}));
  dusk.frustumCulled=false;
  dusk.renderOrder=-95;
  scene.add(dusk);
  const sky=heavens({renderer}), skyBelow=heavens({renderer});
  const aurora=curtains(sky,skyBelow);
  scene.add(sky,dome);
  const eye=new T.PerspectiveCamera(), size=new T.Vector2(), wide=1.35;
  function mirror(card,_,camera){
    // The 4x multisampled mirror belongs to the surface. Render it at the
    // lens centre once, then shift each film sample when looking it up.
    if(central){
      if(capture.repeat) return;
      camera=central;
    }
    const before=card.getRenderTarget(), lens=camera.projectionMatrix.elements;
    const face=card.getActiveCubeFace(), level=card.getActiveMipmapLevel();
    const clear=card.getClearColor(new T.Color()), alpha=card.getClearAlpha(), automatic=card.shadowMap.autoUpdate;
    uniforms.lensOf.value.set(1/lens[0],1/lens[5],wide/lens[0],wide/lens[5]);
    try {
      card.shadowMap.autoUpdate=false;
      card.setClearColor(0,0);
      if(camera.position.y>-.5){
        reflectCamera(camera,eye,wide);
        card.setRenderTarget(heavensBelow);
        card.render(skyBelow,eye);
      }
      card.setRenderTarget(lampsBelow);
      card.clear();
      card.render(cast,camera);
    } finally {
      card.setClearColor(clear,alpha);
      card.shadowMap.autoUpdate=automatic;
      card.setRenderTarget(before,face,level);
    }
  }
  for(const mesh of surfaces) mesh.onBeforeRender=mirror;
  const evening=new T.Color(.10,.34,.86);
  let level=2;
  /** Smaller computers mirror into smaller pictures and see fewer lamps of the city. */
  function refine(fineness){
    if(film.ultra) return;
    if(fineness===level) return;
    level=fineness;
    heavensBelow.setSize([384,640,1024][level],[216,360,576][level]);
    lampsBelow.dispose();
    lampsBelow.samples=[0,2,4][level];
    lampsBelow.setSize([512,896,1280][level],[288,504,720][level]);
    for(const {material} of surfaces){material.defines.CELLS=level?9:1;material.needsUpdate=true;}
  }

  return {
    ready:Promise.all([sky.ready,skyBelow.ready]), sky, heavensBelow:heavensBelow.texture,
    /** SUN from 1 at noon to .02 at night, GOLD from 0 to 1 when it stands low. */
    update({time,waveTime=time,camera,sun,gold,swell,fine,glow,turn,starlight,broken,lastLight=0,foam=[0,0,0,0],burst=[0,0],air=1-starlight,sky:blue=0,fineness=2}){
      refine(fineness);
      uniforms.tideTime.value=waveTime;
      if(central) central.copy(camera,false);
      uniforms.air.value=air;uniforms.foam.value.set(...foam);uniforms.broken.value.set(...burst);
      state.lastLight.value=lastLight;
      const clock=state.receiverTime.value;
      aurora.show(clock,starlight*(.32+.68*T.MathUtils.smoothstep(clock,11.5,15.3))*(1-.60*T.MathUtils.smoothstep(clock,17.8,22.8)));
      dusk.visible=lastLight>0&&camera.position.y>-.6;
      immerse(time,{sun,dusk:gold});
      const under=camera.position.y<0, key=scene.userData.sun;
      scene.fog=under?wetFog:plainFog;
      drift.visible=camera.position.y<-.4;
      key.visible=true;
      state.sunlight.value.copy(key.color).multiplyScalar(key.intensity*.35);
      key.intensity*=.03;
      state.sky.value.setRGB(T.MathUtils.lerp(.22,1.1,gold),T.MathUtils.lerp(.82,.92,gold),T.MathUtils.lerp(1.44,.74,gold)).lerp(evening,blue).multiplyScalar(.40*Math.max(sun,.45*blue)**.8);
      const crossing=Math.abs(camera.position.y)<.6;
      surfaces[0].visible=!crossing;surfaces[1].visible=crossing;
      dome.visible=camera.position.y<.6;
      sky.visible=camera.position.y>-.6;
      for(const one of [sky,skyBelow]){one.turn.copy(turn);one.brightness=starlight;}
      uniforms.seconds.value=time;uniforms.swell.value=swell;uniforms.fine.value=fine;uniforms.cityGlow.value=glow;
      uniforms.rings.value.set(...broken);
    },
    dispose(){for(const thing of [heavensBelow,lampsBelow,shape,sky,skyBelow,aurora]) thing.dispose();},
  };
}
