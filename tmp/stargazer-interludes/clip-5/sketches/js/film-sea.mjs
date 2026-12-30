// A curved ocean with resolved swells from Blender and Clip 4's smaller
// capillary waves. Both the sea and the hall reflect a fresh view of this sky.
import * as T from '/three/three.module.js';
import { picture } from '/js/assets.mjs';
import { milkyWay, lights } from './film-sky.mjs';
import { stage } from './film-light.mjs';
import { station, markFor } from './film-blocking.mjs';
import { waterGrain } from './film-bay-grain.mjs';
import { baySurface,waterIndex } from './film-bay-optics.mjs';
import { lastSun } from './film-sky-sunset.mjs';
import { flyingFish } from './film-night-flight.mjs';
import { nearLight, waterViews } from './film-waterline.mjs';
import { look } from './draft-kit.mjs';
import { swell, waveSurface } from '/js/voidbound/film-swell.mjs';

import { reflectCamera, waterReflection } from '/js/voidbound/film-reflection.mjs';

// Secondary views keep the original ripples. On the open bay use
// non-repeating patches through all three visible wave bands.
const waterShader=(moving,wake)=>`
  ${moving ? waterGrain : 'vec3 surfaceGrain(sampler2D field,vec2 p){return texture2D(field,p).rgb-.5;}'}
  ${waterReflection}
  ${wake ? nearLight+ wake.field : ''}
  varying vec3 here,along;
  uniform sampler2D mirror,ripples;
  uniform vec2 scale;
  uniform float tideTime,daylight;
  varying float swell;
  void main(){
    vec3 v=normalize(here-cameraPosition);
    vec2 p=here.xz;
    vec2 driftA=tideTime*vec2(-.00149,.00101);
    vec2 driftB=tideTime*vec2(-.00167,.00547);
    vec2 driftC=tideTime*vec2(-.011,.028);
    vec3 a=surfaceGrain(ripples,p*.0137+vec2(.39,.62)+driftA);
    vec3 b=surfaceGrain(ripples,p.yx*.071+vec2(-.04,.31)+driftB);
    vec3 c=surfaceGrain(ripples,p*.421+vec2(.72,-.23)+driftC);
    vec2 drift=.23*a.xy+.66*b.yx+.5*c.xy;
    float distance_=length(here-cameraPosition);
    float loss=smoothstep(.018,.67,length(fwidth(p)));
    vec2 slope=8.*(.0118*a.xy+.0073*(.93*b.yx+.81*c.xy));
    ${wake?.slope??''}
    vec3 n=normalize(along+vec3(slope.x,0.,slope.y));
    vec3 r=reflect(v,n);
    vec2 q=mirrorUV(r,scale);
    float level=mirrorLod(mirror,q,loss);
    vec3 glow=textureLod(mirror,q,level).rgb*.55+
      textureLod(mirror,q+.0016*drift,level+1.).rgb*.30+
      textureLod(mirror,q+.0014*drift.yx,level+2.17).rgb*.15;
    float angle=max(.0,dot(n,-v));
    float fresnel=waterFresnel(angle,.035,4.8);
    // Unpolarised reflectance of the same interface as the dive. Carry
    // the night grade into the plankton bloom as direct sunlight fails.
    float eta=${waterIndex};
    float refraction=sqrt(1.-(1.-angle*angle)/(eta*eta));
    float rs=(angle-eta*refraction)/(angle+eta*refraction);
    float rp=(eta*angle-refraction)/(eta*angle+refraction);
    fresnel=mix(fresnel,.5*(rs*rs+rp*rp),daylight);
    float capillary=pow(max(.0,.765+.85*c.b+.28*b.b),9.);
    float shallows=exp(-.138*distance_);
    vec3 deep=mix(vec3(.001,.006,.018),vec3(.0008,.052,.084),shallows);
    vec3 blue=vec3(.012,.435,.58)*(.006+.232*capillary)*shallows*(.19+1.7*max(0.,drift.y));
    float edge=smoothstep(.20,.70,.35+b.b+.73*a.b);
    float band=exp(-pow(abs((p.y+.016*tideTime+1.62+.49*(p.x-.027*tideTime)+.33*sin(3.*(p.x-.027*tideTime)))/.31),2.));
    blue+=vec3(.005,.327,.45)*band*edge*edge*(.17+.26*smoothstep(-.034,.07,swell));
    blue*=1.-daylight;
    ${wake?.scatter??''}
    vec3 medium=deep+blue;
    float reflectance=mix(1.24*(.16+.84*fresnel),.068+.932*fresnel,daylight);
    ${wake ? 'contactLight(medium,glow,here,v,n,fresnel);' : ''}
    vec3 water=medium+glow*reflectance;
    gl_FragColor=vec4(water,1.);
  }`;

function surfaceMesh(wake){
  if(!wake)return waveSurface;
  const pivot='here=orbit(position,0.,change,swell);';
  if(!waveSurface.includes(pivot))throw Error('Missing ocean displacement in waveSurface');
  return wake.lift+waveSurface.replace(pivot,pivot+'\n    here.y+=localLift(here.xz,tideTime);');
}

async function load(file,as) {
  const answer=await fetch('/assets/clip5/sets/'+file);
  if(!answer.ok)throw Error('Missing 3D data '+file);
  return answer[as]();
}

function reflection(renderer,sky,camera,width,dynamic){
  const lens=camera.clone(),scale=new T.Vector2();
  const target=new T.WebGLRenderTarget(width,width*9/16,{type:T.HalfFloatType,
    depthBuffer:dynamic,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});
  function draw(field){
    reflectCamera(camera,lens,1.32);
    const projection=lens.projectionMatrix.elements;
    scale.set(projection[0],projection[5]);
    const before=renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(field,lens);
    } finally {renderer.setRenderTarget(before);}
  }
  if(!dynamic){
    const field=new T.Scene();
    field.add(sky);
    draw(field);
  }
  return {target,scale,draw};
}

export async function sea({renderer,fineness=2,capture},view,options={}) {
  const [meta,data,map,marks]=await Promise.all([
    options.catalogue?.[0]??load('starwater.json','json'),options.catalogue?.[1]??load('starwater.bin','arrayBuffer'),picture('listeners-ripples'),
    view?null:markFor('17-night')
  ]);
  const seat=view??(marks?station(marks.view):{eye:[.11,.76,1.28],aim:[.04,1.94,-9.29],lens:{fov:59,focus:104}});
  const {scene,camera}=stage({density:0,near:.05,far:9750,grade:{
    shade:0,haze:0,bloom:.90,exposure:1.15,clarity:.58,reach:.7,vibrance:.24,
    vignette:.76,grain:.51,warmth:.24,lampHaze:0
  }});
  look(camera,seat.eye,seat.aim,seat.lens);
  const sky=milkyWay(meta,data,options.moving);
  const twilight=options.moving?await lastSun(sky):null;
  const subject=!view&&!new URLSearchParams(location.search).has('clear');
  const visitor=options.visitor??(subject?await flyingFish(meta):null);
  const dynamic=!!(visitor||options.moving);
  const mirror=reflection(renderer,sky,camera,capture?2784:[640,960,1632][fineness],dynamic);
  const shape=new T.BufferGeometry();
  const baked=new Float32Array(data,...meta.sea.positions);
  const positions=options.moving?baySurface(baked):baked;
  shape.setAttribute('position',new T.BufferAttribute(positions,3));
  shape.setIndex(new T.BufferAttribute(new Uint32Array(data,...meta.sea.faces),1));
  shape.computeVertexNormals();
  const ocean=swell(meta);
  const daylight={value:0};
  const views=visitor?waterViews({renderer,scene,camera},{ocean,visitor},capture?2272:[608,880,1472][fineness]):null;
  const material=new T.ShaderMaterial({
    defines:ocean.defines,
    uniforms:{...ocean.uniforms,...visitor?.uniforms,...views?.uniforms,daylight,mirror:{value:mirror.target.texture},scale:{value:mirror.scale},ripples:{value:map}},
    side:T.DoubleSide,
    vertexShader:surfaceMesh(visitor?.wake),
    fragmentShader:waterShader(options.moving,visitor?.wake)
  });
  const waves=new T.Mesh(shape,material);
  waves.name='Sea of Paradise';
  const tide=lights(meta['Blue tides'],data,ocean);
  tide.material.depthTest=!!options.visitor;
  scene.add(sky,waves,tide);
  if(visitor)scene.add(visitor.group);
  function updateWater(time){
    ocean.uniforms.tideTime.value=time;
    visitor?.update(time);
    if(!dynamic)return;
    const lit=tide.visible,seen=visitor?.root.visible;
    const auto=renderer.shadowMap.autoUpdate;
    try{
      renderer.shadowMap.autoUpdate=false;
      waves.visible=tide.visible=false;
      if(visitor)visitor.root.visible=false;
      mirror.draw(scene);
      if(visitor)visitor.root.visible=seen;
      views?.update();
    }finally{
      if(visitor)visitor.root.visible=seen;
      renderer.shadowMap.autoUpdate=auto;
      waves.visible=true;
      tide.visible=lit;
    }
  }
  const offset=options.visitor?swell({...meta,baked:false}).offsetAt:undefined;
  return {scene,camera,offset,updateWater,update(frame) {
    look(camera,seat.eye,seat.aim,seat.lens);
    if(twilight){
      options.viewAt?.(camera,frame.lensTime??frame.time,true,seat);
      const bright=twilight(frame.lensTime??frame.time,camera.position.y);
      daylight.value=T.MathUtils.smoothstep(bright,.053,.69);
      scene.userData.look.exposure=1.15-.29*bright;
      scene.userData.look.warmth=.24+.24*bright;
      tide.material.uniforms.responseGain.value=1-T.MathUtils.smoothstep(bright,.12,.84);
      tide.visible=bright<.84;
    }
    updateWater(frame.time-193);
  },dispose(){
    views?.dispose();
    sky.children[0].material.uniforms.grains.value.dispose();
    mirror.target.dispose();
  }};
}
