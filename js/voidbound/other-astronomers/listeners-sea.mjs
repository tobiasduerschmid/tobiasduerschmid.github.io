// The sea at the receiver of the Listeners, from below and from above. The still surface lies at y = 0 where the great fan stands,
// and it falls away to all sides, because their world is a ball.
//
// Whoever needs this sea in another scene, by day or by night:
//   const state=conditions(), below=new T.Scene();
//   const sea=await openSea(scene,{state,cast:below,renderer,sunWay}); await sea.ready;     SUNWAY: towards the sun, as one sees it from under the water
//   sea.update({time,camera,sun,gold,swell,fine,glow,turn,starlight,broken});               in every picture, after the camera has been placed
// SUN 1 is day and .03 night, GOLD 1 a low sun, STARLIGHT 1 the full night sky and 0 none. SWELL and FINE are slopes: .0035 is dead calm, .045 a light wind.
// FOAM [on the folds, half the width of what breaks through at z = 0, seconds since a burst at BURST [x,z]]. SKY 1: the blue evening. FINENESS 2, 1 or 0.
// GLOW: the lamps of the city below. LASTLIGHT 1: a band of dusk on the horizon. BROKEN [x,z,seconds]: rings where something came through the surface so long ago, [0,0,-1] for none.
// BELOW holds what the water has to mirror, turned upside down at the surface; it may stay empty. Set state.waterline.value with waterlineAt().
// Shaders of things that stand in this sea begin with MEDIUM and end with throughWater() where underWater() is true.
// By day the scene draws its own sky; openAir(way) in MEDIUM is the light that this water mirrors from there.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import {heavens} from './heavens.mjs';
import {picture} from './assets.mjs';
import {optics,underWater,water} from './water.mjs';

/** In metres. Small enough for a horizon that is faintly curved. */
export const radius=42000;
const reach=2600;

/** Light under and over the water, for everything that stands in this sea. Put it before the shaders that call it. */
export const medium=`
  ${optics}
  uniform vec3 sunlight;      // the sun just above the water
  uniform vec3 sky;           // the daylight sky
  uniform float lastLight;    // the band of dusk along a part of the horizon
  uniform vec4 waterline;     // where the surface crosses the lens: height at the left, slope, waves in it, clock
  uniform vec2 pictureSize;
  float lineAt(float x){
    return waterline.x+waterline.y*x+waterline.z*(sin(x*9.+waterline.w*3.1)*.5+sin(x*23.-waterline.w*4.3)*.2);
  }
  bool underWater(){
    vec2 q=gl_FragCoord.xy/pictureSize;
    return q.y<lineAt(q.x);
  }
  float levelAt(vec2 p){return -dot(p,p)/${(2*radius).toFixed(1)};}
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
  return {water:{value:water}, sunlight:{value:new T.Color()}, sky:{value:new T.Color()}, lastLight:{value:0}, waterline:{value:new T.Vector4(9,0,0,0)}, pictureSize:{value:new T.Vector2(1,1)}};
}

/** The line of the water across the lens for state.waterline: HEIGHT is how far the lens stands over the surface. The glass of a lens is .15 m high. */
export const waterlineAt=(height,seconds,out)=>out.set(.5-height/.30,.05*Math.sin(seconds*2.1),.05,seconds);

function disc(){
  const rings=96, spokes=160, points=[0,0,0], index=[];
  for(let i=1;i<=rings;i++){
    const r=reach*(i/rings)**3;
    for(let j=0;j<spokes;j++){
      const a=2*Math.PI*j/spokes;
      points.push(r*Math.cos(a),0,r*Math.sin(a));
    }
  }
  const at=(i,j)=>i?1+(i-1)*spokes+j%spokes:0;
  for(let j=0;j<spokes;j++) index.push(0,at(1,j+1),at(1,j));
  for(let i=1;i<rings;i++) for(let j=0;j<spokes;j++)
    index.push(at(i,j),at(i,j+1),at(i+1,j), at(i,j+1),at(i+1,j+1),at(i+1,j));
  const shape=new T.BufferGeometry();
  shape.setAttribute('position',new T.Float32BufferAttribute(points,3));
  shape.setIndex(index);
  return shape;
}

const surfaceShader=`
  ${medium}
  varying vec3 place;
  uniform float seconds, swell, fine, cityGlow;
  uniform float air;          // how much daylight is left over the water
  uniform vec4 foam;          // lace on the folds, half the width of what breaks through the surface, seconds since the burst
  uniform vec2 broken;        // where we came out
  uniform sampler2D lace;
  uniform vec3 rings;         // where something broke the surface, and how long ago
  uniform sampler2D ripples, heavensBelow, lampsBelow;
  uniform vec4 lensOf;        // half the width and the height of the picture and of the picture of the sky
  vec2 slopes(vec2 p,out float lost,out float plankton){
    vec2 a=texture2D(ripples,p*.0137+seconds*vec2(.0021,.0012)).xy-.5;
    vec2 b=texture2D(ripples,p.yx*.071+seconds*vec2(-.0052,.0061)).xy-.5;
    vec2 c=texture2D(ripples,p*.41+seconds*vec2(.021,-.012)).xy-.5;
    float metre=length(fwidth(p));
    lost=smoothstep(.02,1.6,metre);
    vec2 slope=8.*(swell*a+fine*(.8*b.yx+.6*c));
    // A back that came up and went down again leaves rings, which widen and fade.
    plankton=0.;
    if(rings.z<0.) return slope;
    vec2 d=p-rings.xy;
    float r=length(d), front=rings.z*1.15, ring=(r-front*.62)/(.35+front*.30);
    float packet=exp(-ring*ring-rings.z*.42);
    float crest=sin((r-front)*8.5);
    // Small patches of plankton respond to the pressure of the wake.
    // The underlying wave map breaks the light into uneven strands.
    float wakeLife=smoothstep(0.,.38,rings.z)*(1.-smoothstep(2.,5.,rings.z));
    plankton=packet*wakeLife*smoothstep(-.06,.20,c.x+.45*b.y)*(.22+.78*crest*crest);
    return slope+d/max(r,.05)*crest*packet*.16;
  }
  // Foam is a net of small cells. It lies along the folds, round everything that breaks through, and spreads in a ring from the burst.
  float foamAt(vec2 p){
    float line=foam.y>0.?exp(-p.y*p.y*1.6)*(1.-smoothstep(foam.y,foam.y+1.2,abs(p.x))):0.;
    float folds=foam.x*smoothstep(.60,.74,texture2D(ripples,p*vec2(.013,.031)+seconds*.0016).z);
    float r=length(p-broken), ring=foam.z>0.?(exp(-pow((r-.6-foam.z*2.1)/(.45+foam.z*.8),2.))+.45*exp(-r*r/(3.+9.*foam.z)))*exp(-foam.z*.85):0.;
    float much=max(folds,max(line,ring*1.3));
    if(much<.02) return 0.;
    vec2 q=p+.5*(texture2D(ripples,p*.07+seconds*.004).xy-.5);
    float net=texture2D(lace,vec2(q.x*.42,.32+.5*abs(fract(q.y*.05)*2.-1.))).r, fine=texture2D(lace,vec2(q.y*1.1+.3,.32+.5*abs(fract(q.x*.13)*2.-1.))).r;
    return clamp((net*.8+fine*.55)*much*1.3+max(0.,much-.62)*.9,0.,1.);
  }
  float mirrored(float cosine){return .02+.98*pow(1.-clamp(cosine,0.,1.),5.);}
  // The city lies 38 m below. Its lamps reach the surface as dim soft spots of green gold, in groups as its houses are.
  vec3 cityBelow(vec2 p){
    vec2 cell=floor(p/7.5), in_=fract(p/7.5)-.5;
    float sum=0.;
    for(int i=0;i<CELLS;i++){
      vec2 o=CELLS==1?vec2(0.):vec2(i%3-1,i/3-1), c=cell+o, r=fract(sin(vec2(dot(c,vec2(12.9,78.2)),dot(c,vec2(39.3,11.1))))*43758.5);
      vec2 d=in_-o-(r-.5)*(CELLS==1?.3:.8);
      sum+=r.x*r.x*exp(-dot(d,d)*(CELLS==1?26.:mix(5.,16.,r.y)));
    }
    float quarters=texture2D(ripples,p*.0042+.31).z*1.5+texture2D(ripples,p*.0011).z-1.08;
    return vec3(.045,.053,.021)*sum*smoothstep(.0,.42,quarters);
  }
  vec3 fromAbove(vec3 way,vec3 normal,float plankton,float lost){
    // Where a wave is smaller than a point of the picture, its slope still spreads the mirror image upright.
    vec3 r=reflect(way,normal);
    r.y=max(r.y,.004);
    vec3 v=mat3(viewMatrix)*vec3(r.x,-r.y,r.z);
    vec2 q=.5+.5*vec2(v.x,-v.y)/max(.05,-v.z)/lensOf.zw;
    float soft=1.2+2.2*lost;
    vec3 image=air*openAir(r)+duskLight(r)+textureLod(heavensBelow,q,soft).rgb*.5+textureLod(heavensBelow,q+vec2(0.,.012*(.3+lost)),soft+.7).rgb*.25+textureLod(heavensBelow,q-vec2(0.,.012*(.3+lost)),soft+.7).rgb*.25;
    // The mirror images of the fans stand in the picture where the surface shows them, moved by the slope of the wave.
    vec3 flat_=normalize(vec3(place.xz/${radius}.,1.)).xzy;
    vec3 calm=reflect(way,flat_), moved=mat3(viewMatrix)*(vec3(r.x,-r.y,r.z)-vec3(calm.x,-calm.y,calm.z));
    vec2 at=gl_FragCoord.xy/pictureSize+moved.xy*.5/lensOf.xy*vec2(.8,1.);
    float smear=.0015+.012*lost;
    vec4 lamps=texture2D(lampsBelow,at)*.28+(texture2D(lampsBelow,at+vec2(0.,smear))+texture2D(lampsBelow,at-vec2(0.,smear)))*.2
      +(texture2D(lampsBelow,at+vec2(0.,2.3*smear))+texture2D(lampsBelow,at-vec2(0.,2.3*smear)))*.16;
    float f=mirrored(dot(-way,normal)+.02);
    vec3 down=refract(way,normal,.75);
    vec3 body=vec3(.0006,.0035,.014)+waterLight(0.,down)*.6+cityGlow*cityBelow(place.xz+down.xz/max(.2,-down.y)*20.);
    body+=vec3(.012,.74,.93)*plankton;
    float white=foamAt(place.xz);
    return mix(body*(1.-f)+f*(image*(1.-lamps.a)+lamps.rgb),vec3(.010,.017,.034)+air*sky*.6+lamps.rgb*.5+duskLight(vec3(-.72,.0,-.69))*.10,white*.8);
  }
  vec3 fromBelow(vec3 way,vec3 normal,float lost){
    // Light from the whole sky comes in through one round window. Outside of it the surface mirrors the deep, and the fan that stands in it.
    float c=dot(way,normal), k=1.-1.7796*(1.-c*c), rough=.17+.20*lost;
    vec3 out_=normalize(1.334*way+(sqrt(max(k,.0004))-1.334*c)*normal), back=reflect(way,-normal);
    // On every wave are smaller ones that no lens can tell apart, so the window and the mirror flow into each other over its slope.
    float inside=smoothstep(-rough,rough*1.9,k)*(1.-mirrored(sqrt(max(k,0.))+.12));
    // Where a crest just lets the light through, it gathers it into a thin line.
    float crest=exp(-pow((k-.16)/(.030+.05*lost),2.))*(1.-lost);
    vec3 above=openAir(out_)+skyLight(out_)*1.5;
    vec3 calm=vec3(way.x,-way.y,way.z), moved=mat3(viewMatrix)*(back-calm);
    vec4 fan=texture2D(lampsBelow,gl_FragCoord.xy/pictureSize+moved.xy*.5/lensOf.xy*vec2(-.8,-1.));
    vec3 deep=mix(waterLight(0.,vec3(back.x,-abs(back.y),back.z)),fan.rgb*exp(-water.clear*35.),fan.a);
    vec3 seen=mix(deep,above,inside)+sky*crest*.8;
    // Drops of light run along the crests, and foam shines through from above.
    vec2 flat_=water.toSun.xz*1.334;
    float towards=max(dot(out_,normalize(vec3(flat_.x,sqrt(max(.02,1.-dot(flat_,flat_))),flat_.y))),0.);
    float glint=foam.x*smoothstep(.760,.88,texture2D(ripples,place.xz*1.9+seconds*vec2(.09,.05)).z*.55+texture2D(ripples,place.zx*.67-seconds*vec2(.05,.03)).z*.60)*exp(-pow((k-.06)/.16,2.))*(1.-lost);
    seen+=(sunlight*vec3(1.5,.95,.36)+sky*.5)*glint*(.25+pow(towards,3.)*1.6);
    return mix(seen,sky*1.5+sunlight*vec3(.50,.36,.18)*(.25+pow(towards,3.)),foamAt(place.xz)*.72);
  }
  void main(){
    vec3 way=place-cameraPosition;
    float far=length(way);
    way/=far;
    #ifdef CROSSING
      if(underWater()==gl_FrontFacing) discard;
    #endif
    float lost, plankton;
    vec2 slope=slopes(place.xz,lost,plankton);
    slope*=mix(1.,.55,lost);
    vec3 normal=normalize(vec3(-slope.x+place.x/${radius}.,1.,-slope.y+place.z/${radius}.));
    if(gl_FrontFacing) gl_FragColor=vec4(fromAbove(way,normal,plankton,lost),1.);
    else{
      gl_FragColor=vec4(throughWater(fromBelow(way,normal,lost),way,far),1.);
    }
  }`;

/** CAST is everything that the water has to mirror: a scene of its own, already turned upside down at the surface. */
export async function openSea(scene,{state,cast,renderer,sunWay}){
  const [ripples,lace]=await Promise.all([picture('listeners-ripples'),picture('listeners-web')]);
  const target=(size,options)=>new T.WebGLRenderTarget(size,size*9/16,{type:T.HalfFloatType,...options});
  const heavensBelow=target(1024,{depthBuffer:false,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});
  const lampsBelow=target(1280,{samples:4});
  const uniforms={...state,
    seconds:{value:0}, swell:{value:.01}, fine:{value:.01}, cityGlow:{value:1}, air:{value:0}, foam:{value:new T.Vector4()}, broken:{value:new T.Vector2()}, lace:{value:lace}, rings:{value:new T.Vector3(0,0,-1)},
    ripples:{value:ripples}, heavensBelow:{value:heavensBelow.texture}, lampsBelow:{value:lampsBelow.texture}, lensOf:{value:new T.Vector4()},
  };
  const shape=disc();
  const material=defines=>new T.ShaderMaterial({defines,uniforms,side:T.DoubleSide,
    vertexShader:`varying vec3 place;
      void main(){
        place=vec3(position.x,-dot(position.xz,position.xz)/${2*radius}.,position.z);
        gl_Position=projectionMatrix*viewMatrix*vec4(place,1.);
      }`,
    fragmentShader:surfaceShader});
  // Only while the lens is half in the water do both sides show at once. The plain surface keeps the card fast.
  const surfaces=[{CELLS:9},{CELLS:9,CROSSING:''}].map(defines=>{
    const mesh=new T.Mesh(shape,material(defines));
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
    water.halo.multiplyScalar(1-.28*deep);
  };
  const dusk=new T.Mesh(dome.geometry,new T.ShaderMaterial({uniforms:state,side:T.BackSide,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:dome.material.vertexShader,fragmentShader:`${medium} varying vec3 way; void main(){gl_FragColor=vec4(duskLight(normalize(way)),1.);}`}));
  dusk.frustumCulled=false;
  dusk.renderOrder=-95;
  scene.add(dusk);
  const sky=heavens({renderer}), skyBelow=heavens({renderer});
  scene.add(sky,dome);
  const eye=new T.PerspectiveCamera(), size=new T.Vector2(), wide=1.35, right=new T.Vector3(), up=new T.Vector3(), back=new T.Vector3();

  function mirrorSky(camera){
    camera.matrixWorld.extractBasis(right,up,back);
    // The way into the mirror, with its upright axis turned round so that it stays a real turn of a camera.
    right.y*=-1;back.y*=-1;up.set(-up.x,up.y,-up.z);
    eye.projectionMatrix.copy(camera.projectionMatrix);
    eye.projectionMatrix.elements[0]/=wide;
    eye.projectionMatrix.elements[5]/=wide;
    eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
    eye.matrixWorld.makeBasis(right,up,back);
    eye.matrixWorldInverse.copy(eye.matrixWorld).invert();
  }
  eye.matrixAutoUpdate=eye.matrixWorldAutoUpdate=false;
  function mirror(card,_,camera){
    const before=card.getRenderTarget(), lens=camera.projectionMatrix.elements;
    const clear=card.getClearColor(new T.Color()), alpha=card.getClearAlpha(), automatic=card.shadowMap.autoUpdate;
    uniforms.lensOf.value.set(1/lens[0],1/lens[5],wide/lens[0],wide/lens[5]);
    card.shadowMap.autoUpdate=false;
    card.setClearColor(0,0);
    if(camera.position.y>-.5){
      mirrorSky(camera);
      card.setRenderTarget(heavensBelow);
      card.render(skyBelow,eye);
    }
    card.setRenderTarget(lampsBelow);
    card.clear();
    card.render(cast,camera);
    card.setClearColor(clear,alpha);
    card.shadowMap.autoUpdate=automatic;
    card.setRenderTarget(before);
  }
  for(const mesh of surfaces) mesh.onBeforeRender=mirror;
  const evening=new T.Color(.10,.34,.86);
  let level=2;
  /** Smaller computers mirror into smaller pictures and see fewer lamps of the city. */
  function refine(fineness){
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
    update({time,camera,sun,gold,swell,fine,glow,turn,starlight,broken,lastLight=0,foam=[0,0,0],burst=[0,0],air=1-starlight,sky:blue=0,fineness=2}){
      refine(fineness);
      uniforms.air.value=air;uniforms.foam.value.set(...foam,0);uniforms.broken.value.set(...burst);
      state.lastLight.value=lastLight;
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
    dispose(){for(const thing of [heavensBelow,lampsBelow,shape,sky,skyBelow]) thing.dispose();},
  };
}
