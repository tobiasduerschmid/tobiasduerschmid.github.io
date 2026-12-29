// A reef from the same living forms as home, planted along the two sides of a white channel.
import * as T from '/three/three.module.js';
import { shapes } from '/js/reef-store.mjs';
import { lots } from './draft-kit.mjs';
import { pose, scatter, tau, vec } from './film-forms.mjs';

const dyes={
  boulder:[0x21192b,0x97856f,0x274748],
  fan:[0x853150,0xff8061,0xe24b5b],
  branch:[0xe35426,0xffdb86,0xf56866],
  plate:[0x19544e,0x68eed4,0x398d7a],
  sponge:[0x7f3349,0xff9d70,0xef6747],
  tuft:[0x164136,0x95bd48,0x3b774a],
  kelp:[0x124455,0x87bd56,0x196f64],
  mound:[0x633456,0xc56e83,0xaa567f]
};

/** A single volumetric texture crosses cut stems and steep rock faces without a seam. */
async function reefGrain(){
  const source=await fetch('/assets/clip5/sets/reef-grain.bin');
  if(!source.ok)throw Error('Missing coral pore field');
  const volume=new T.Data3DTexture(new Uint8Array(await source.arrayBuffer()),96,96,96);
  volume.format=T.RGBAFormat;
  volume.wrapS=volume.wrapT=volume.wrapR=T.RepeatWrapping;
  volume.generateMipmaps=true;
  volume.magFilter=T.LinearFilter;
  volume.minFilter=T.LinearMipmapLinearFilter;
  volume.needsUpdate=true;
  return volume;
}

function living(kind,grain,time) {
  const material=new T.MeshStandardMaterial({roughness:.87,side:T.DoubleSide});
  const leafy=['tuft','kelp'].includes(kind), stone=kind==='boulder';
  material.customProgramCacheKey=()=>kind+'-lagoon';
  material.onBeforeCompile=shader=>{
    const [a,b,c]=dyes[kind];
    shader.uniforms.reefGrain={value:grain};
    shader.uniforms.surge=time;
    shader.uniforms.rootTint={value:new T.Color(a)};
    shader.uniforms.tipTint={value:new T.Color(b)};
    shader.uniforms.secondTint={value:new T.Color(c)};
    shader.vertexShader='uniform float surge; attribute vec4 life,light; varying vec4 detailOf,litAt; varying vec3 local; varying float variation;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`
      #include <begin_vertex>
      local=position;
      detailOf=life;
      litAt=light;
      vec3 patchSite=instanceMatrix[3].xyz;
      variation=fract(dot(patchSite,vec3(.8421,1.44,.3792)));
      float surgeAt=patchSite.z*1.15-.8*life.x;
      float flex=.47*sin(surgeAt+.67*surge)+.21*sin(1.17*surge+.69*patchSite.x-5.*life.x);
      float bend=life.x*life.x*(.85+flex);
      float vein=sin(64.*local.y+17.*local.x)*sin(25.*local.z+3.*local.x);
      transformed+=normal*vein*${stone?'.0071':leafy?'.0021':'.0032'};
      transformed.x+=${leafy?'bend*.18':'0.'};
      transformed.z+=${leafy?'sin(life.x*7.+variation+surge*1.64)*.05*bend':'0.'};`);
    shader.fragmentShader=`
      varying vec4 detailOf,litAt; varying vec3 local; varying float variation;
      uniform vec3 rootTint,tipTint,secondTint;
      uniform highp sampler3D reefGrain;
      `+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        float seed=variation*.74+detailOf.b*.26;
        float growth=clamp(detailOf.r+.115*sin(local.y*15.+seed*4.),0.,1.);
        vec3 base=mix(rootTint,secondTint,seed);
        vec3 tint=mix(base,tipTint,smoothstep(.03,1.,growth));
        float rim=.5+.5*cos(268.*detailOf.b+5.*sin(87.*local.y+variation*11.));
        vec3 coord=local*1.23+vec3(.314,.62,.013)*variation;
        vec4 film=texture(reefGrain,coord);
        vec4 rough=texture(reefGrain,coord.zxy*3.96+.057*film.y);
        vec4 polyp=texture(reefGrain,coord*8.16+.03*rough.b);
        float pores=.52+.33*film.g+.33*rough.b+.21*rough.g+.20*rough.a;
        float stony=.47*rough.g+.22*rough.b+.145*film.a+.17*film.b;
        float cups=polyp.r-.25;
        float moss=smoothstep(.33,.66,stony+.48*film.g-.35);
        float relief=${leafy?'.057*film.b+.024*rough.b':stone?'2.4*stony+.16*rough.a+.18*polyp.g':'.54*stony+.34*cups+.19*rough.a'};
        ${stone?`
          tint=mix(tint,vec3(.074,.198,.104),moss*.84);
          tint=mix(tint,vec3(.285,.159,.16),smoothstep(.7,.93,rough.g+.28*film.b));
          tint*=.49+.87*stony+.32*film.g;
        `:leafy?`
          tint*=.62+.34*film.g+.44*rough.b+.19*rough.a;
          tint+=vec3(.019,.041,.0031)*pow(clamp(detailOf.b*2.-1.,0.,1.),6.)*growth;
        `:`
          tint+=vec3(.21,.094,.034)*smoothstep(.6,.92,film.g+.19*rough.g);
          tint*=.75+.55*stony+.93*cups;
          tint+=tipTint*.84*smoothstep(.35,.69,cups);
        `}
        tint*=${leafy?'(.87+.19*rim+.21*exp(-abs(detailOf.b-.5)*56.))':'pores'};
        float occlusion=.37+.63*litAt.r;
        diffuseColor.rgb=tint*occlusion*(.71+.45*detailOf.g+.26*variation);
      `).replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        vec3 east=dFdx(-vViewPosition), north=dFdy(-vViewPosition);
        vec3 deltaX=cross(north,normal),deltaY=cross(normal,east);
        float area=dot(east,deltaX);
        vec3 heightChange=sign(area)*(dFdx(relief)*deltaX+dFdy(relief)*deltaY);
        normal=normalize(normal-0.0037*heightChange/max(1.e-9,abs(area)));
      `).replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        totalEmissiveRadiance+=tint*occlusion*(.18+1.13*growth*growth)*${stone?'.04':leafy?'.36':'.75'};
      `);
  };
  return material;
}

/** One batch per sculpt and distance. The high detail is reserved for the near gardens. */
export async function patchwork(scene,rest) {
  const shapesByName=await shapes('reef-life',rest), materials=new Map(), pieces=new Map();
  const grain=await reefGrain(), time={value:0};
  const add=(kind,index,at,size,turn,lean=0,thick=1,far=false)=>{
    const name=kind+'-'+index+'-'+(far?1:0);
    if(!pieces.has(name))pieces.set(name,[]);
    pieces.get(name).push(pose(at,[.12*Math.sin(turn),turn,lean,'YXZ'],[size*thick,size,size]));
  };
  function finish() {
    for(const [name,places] of pieces) {
      const kind=name.split('-')[0];
      if(!materials.has(kind))materials.set(kind,living(kind,grain,time));
      const material=materials.get(kind), geometry=shapesByName[name];
      const patch=scatter(scene,geometry,material,places);
      if(name.endsWith('-1')) patch.castShadow=false;
    }
  }
  return {add,finish,time,dispose:()=>grain.dispose()};
}

export async function gardens(scene,rest) {
  const bed=await patchwork(scene,rest);
  const {add,finish}=bed;
  const random=lots(248);
  function atoll(x,z,scale,group) {
    const far=z< -6, span=.82*scale, rows=far?9:19;
    for(let j=0;j<rows;j++) {
      const a=tau*random(), r=random()**.67;
      const px=x+Math.cos(a)*r*span, pz=z+.81*Math.sin(a)*r*span;
      const tall=scale*((1-r)*.41+.074+random()*.19);
      add('boulder',j%4,[px,-.067,pz],tall,random()*tau,(random()-.5)*.6,1.16,far);
      const kind=['branch','plate','mound','fan','sponge','tuft'][(group+j+Math.floor(random()*2))%6];
      const stem=tall*.52;
      for(let k=0;k<(far?2:4);k++) {
        const az=a+tau*.29*k;
        const foot=[px+Math.sin(az)*tall*.41,stem*.84-.055,pz+Math.cos(az)*tall*.46];
        const height=(.26+.55*random())*scale*(kind==='fan'?.54:kind==='sponge'?.29:kind==='tuft'?1.22:.72);
        add(kind,j%3,foot,height,az,(random()-.5)*.78,1,far);
      }
    }
    for(let j=0;j<10;j++){
      const a=tau*random();
      add('kelp',j%4,[x+span*Math.cos(a),-.083,z+.76*span*Math.sin(a)],scale*(.06+.148*random()),random()*tau,(random()-.5)*.29,1,far);
    }
  }
  const points=[[-2.26,1.92,1.56],[3.01,1.21,1.02],[-4.17,-1.27,3.11],[4.82,-3.24,2.80],
    [-7.28,-7.11,2.29],[-11.41,-6.2,3.27],[6.92,-8.65,3.76],[8.35,-2.1,4.91],[-5.8,-13.2,2.64],
    [10.15,-17,3.25],[-13.53,-18.14,4.65],[-4.51,-28,5.04],[-15,-8.56,3.6]];
  points.forEach(([x,z,s],i)=>atoll(x,z,s,i));
  for(let i=0;i<500;i++){
    const z=3.72-random()*15,x=.36*Math.sin(z*1.43)+.28+Math.sign(random()-.5)*(.99+random()**2*5.24);
    const size=(.24+.63*random()**2)*(.68+.53*Math.cos(z*2.05+x*.79));
    add('tuft',i%4,[x,-.05,z],size,random()*tau,(random()-.5)*.48,1,z< -7);
  }
  for(let i=0;i<640;i++){
    const z=3.8-random()*7.12,x=random()*8-4;
    if(Math.abs(x)<1.14&&random()<.85)continue;
    const scale=.007+.036*random()**4;
    add('boulder',i%4,[x,-.01,z],scale,random()*tau,.21,1.3,true);
  }
  for(let k=0;k<10;k++){
    add(k%2?'kelp':'tuft',k%3,[1.92+.71*random(),-.133,1.31+.67*random()],k%2?.138:.87,.75*k,.03,1);
  }
  add('fan',1,[-1.87,.15,1.434],.76,.12,.06,1.08);
  add('plate',2,[2.046,.077,1.31],1.07,1.26,.31,1);
  finish();
  return bed;
}
