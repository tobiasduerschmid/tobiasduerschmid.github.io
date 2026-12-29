import * as T from '/three/three.module.js';
import {look} from './draft-kit.mjs';
import {put,form,skin,tau} from './film-forms.mjs';
import {beam,stage,still} from './film-light.mjs';
import {cradle,vessel} from './film-homecoming-model.mjs';
import {surveys} from './film-homecoming-probe.mjs';
import {deck,runoff,echo,fall,kick} from './film-homecoming-water.mjs';

function filings({color,metal,rough,light,grain}){
  const coat=new T.MeshStandardMaterial({color,metalness:metal,roughness:rough});
  if(light){
    coat.emissive.copy(coat.color);
    coat.emissiveIntensity=light;
    return coat;
  }
  if(grain){
    coat.customProgramCacheKey=()=>'brushed fixture';
    coat.onBeforeCompile=program=>{
      program.vertexShader='varying vec3 fitting;\n'+program.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\n fitting=position;');
      program.fragmentShader='varying vec3 fitting;\n'+program.fragmentShader.replace(
        '#include <roughnessmap_fragment>',`
          vec3 cell=fract(floor(fitting*vec3(227.,141.,196.))*.1737);
          cell+=dot(cell,cell.zyx+32.92);
          float salt=fract((cell.x+cell.y)*cell.z)-.5;
          diffuseColor.rgb*=1.+.248*salt;
          float roughnessFactor=roughness+.127*salt;
        `);
    };
  }
  return coat;
}

function pool(){
  // All impacts perturb one continuous water surface. Superpose short
  // capillary waves at the receiver so overlapping fronts share reflections.
  const ripples=Array.from({length:28},()=>new T.Vector4());
  const coat=new T.MeshPhysicalMaterial({color:0x263744,metalness:.31,roughness:.138,
    clearcoat:1.,clearcoatRoughness:.063,ior:1.332,side:T.DoubleSide});
  coat.customProgramCacheKey=()=>'drain waves';
  coat.onBeforeCompile=shader=>{
    shader.uniforms.impacts={value:ripples};
    shader.vertexShader='varying vec2 pan;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      pan=position.xz;
    `);
    shader.fragmentShader='varying vec2 pan;uniform vec4 impacts[28];\n'+
      shader.fragmentShader.replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        vec2 slope=vec2(0.);
        for(int i=0;i<28;i++){
          vec4 hit=impacts[i];
          if(hit.w<.0001)continue;
          vec2 d=pan-hit.xy;
          float r=max(.0001,length(d)),span=r-hit.z;
          float visible=1.-smoothstep(.012,.046,length(fwidth(pan)));
          slope+=visible*d/r*sin(185.*span)*hit.w*53.*exp(-41.*abs(span));
        }
        normal=normalize(normal+mat3(viewMatrix)*vec3(slope.x,0.,slope.y));
      `).replace('#include <clearcoat_normal_fragment_maps>',`
        #include <clearcoat_normal_fragment_maps>
        clearcoatNormal=normal;
      `);
  };
  return {ripples,coat};
}

function wash(parent,index,water,clear){
  const rows=runoff(index);
  const beads=put(parent,new T.InstancedMesh(new T.SphereGeometry(1,9,7),clear,rows.length));
  beads.frustumCulled=false;
  beads.instanceMatrix.setUsage(T.DynamicDrawUsage);
  beads.name='Water and spray';
  const pose=new T.Matrix4();
  function add(set,p){
    if(!p)return;
    pose.makeScale(...p.size);
    pose.setPosition(...p.center);
    set.setMatrixAt(set.count++,pose);
  }
  return t=>{
    beads.count=0;
    let used=0;
    for(const d of water.ripples)d.w=0;
    for(const event of rows){
      add(beads,fall(event,t));
      const ring=echo(event,t);
      if(ring&&used<water.ripples.length)water.ripples[used++].set(
        ring.center[0],ring.center[2],ring.size[0],ring.size[1]);
      for(let i=0;i<3;i++)add(beads,kick(event,t,i));
    }
    beads.instanceMatrix.needsUpdate=true;
  };
}

function runnels(){
  const clear=new T.MeshPhysicalMaterial({color:0x7395ad,clearcoat:1.,metalness:.47,
    transparent:true,opacity:.58,roughness:.051,clearcoatRoughness:.037,ior:1.332});
  clear.customProgramCacheKey=()=>'water skin';
  clear.onBeforeCompile=program=>{
    program.fragmentShader=program.fragmentShader.replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      float side=clamp(1.-abs(dot(normal,normalize(vViewPosition))),0.,1.);
      float band=exp(-10.*abs(normal.x-.42));
      totalEmissiveRadiance+=vec3(.17,.32,.52)*side*side+vec3(.36,.47,.62)*band;
    `);
  };
  return clear;
}

function puddle(bay,water){
  const mesh=skin(156,19,(u,v)=>{
    const a=tau*u;
    const r=v*(1.+.033*Math.sin(13*a)+.014*Math.sin(31*a+.65)+.011*Math.sin(55*a));
    return [1.417*r*Math.cos(a),deck+.00021*Math.sin(27*a+16*v)*v,.22+1.118*r*Math.sin(a)];
  });
  form(bay,mesh,water).name='Standing water';
}

function lights(scene){
  scene.add(new T.HemisphereLight(0xc6deff,0x8e6552,.56));
  beam(scene,{from:[-1,3.77,1.47],to:[0,.91,.2],power:64,wide:.71,
    edge:.81,far:8,tint:0xffdec3,shadow:1024});
  beam(scene,{from:[1.4,2.87,-.89],to:[-.24,1.2,.47],power:52,wide:.83,
    edge:.78,far:6.1,tint:0x81c9ff,shadow:1024});
  function lamp(at,rgb,energy,radius,span){
    const l=put(scene,new T.PointLight(rgb,energy,span),at);
    l.userData.size=radius;
    l.userData.noHaze=true;
  }
  for(const x of [-3.34,0,3.34]){
    lamp([x+.5,2.92,1.236],0xbae0ff,4.82,.31,4.3);
    lamp([x-.68,.386,1.256],0xff9b46,2.16,.245,2.62);
    lamp([x-.983,1.937,-.917],0x5b91e9,3.53,.22,2.96);
  }
}

function dolly(camera,t,alt){
  const u=t/3.47;
  const first=alt?[1.91-.39*u,.756+.12*u,2.96]:[-3.62+1.81*u,1.535-.469*u,4.99-.92*u];
  const aim=alt?[.27,.874,.366]:[-.31+.477*u,1.408-.356*u,.37];
  look(camera,first,aim,{roll:alt?.012:-.018+.012*u,fov:alt?31.5:34.5-.71*u,aperture:alt?.20:.267});
  camera.updateProjectionMatrix();
}

export async function pressureBay(tools){
  const setup=stage({near:.031,far:32,density:.021,back:0x040812,fog:0x0e1931,
    grade:{exposure:1.08,haze:.021,lampHaze:.014,shade:.69,reach:.355,bloom:.87,
      warmth:.71,vibrance:.27,clarity:.88,grain:.61,vignette:.85}});
  const {scene,camera}=setup;
  const [room,probe]=await Promise.all([cradle(),vessel('survey')]);
  await tools.rest();
  const mount=await surveys(probe,tools.capture||tools.fineness>0);
  const hardware=room.parts.map(part=>({...part,material:filings(part)}));
  const flows=[],clear=runnels();
  for(const [i,origin] of room.about.origins.entries()){
    const bay=put(scene,new T.Group(),origin);
    bay.name='Pressure lock '+(i+1);
    for(const {name,geometry,material} of hardware)form(bay,geometry,material).name=name;
    mount(bay);
    const water=pool();
    puddle(bay,water.coat);
    flows.push(wash(bay,i,water,clear));
    await tools.rest();
  }
  // The track continues into the empty maintenance position.
  const reserve=put(scene,new T.Group(),[6.68,1.59,-.09]);
  reserve.name='Spare station';
  for(const {name,geometry,material} of hardware)form(reserve,geometry,material).name=name;
  lights(scene);
  const alt=new URLSearchParams(location.search).get('angle')==='B';
  for(const flow of flows)flow(0);
  const lens=still(setup,tools.renderer,{probe:[-.68,1.14,1.47],reflections:.72});
  return {...lens,update({seconds,studio}){
    dolly(camera,seconds,alt);
    if(!studio)for(const flow of flows)flow(seconds);
  }};
}
