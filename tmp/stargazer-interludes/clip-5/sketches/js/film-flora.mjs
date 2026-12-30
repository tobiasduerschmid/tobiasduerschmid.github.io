// A reef from the same living forms as home, planted along the two sides of a white channel.
import * as T from '/three/three.module.js';
import {colony} from './film-reef-polyps.mjs';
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
  const motion=`
      vec3 patchSite=instanceMatrix[3].xyz;
      variation=fract(dot(patchSite,vec3(.8421,1.44,.3792)));
      float surgeAt=patchSite.z*1.15-.8*life.x;
      float flex=.47*sin(surgeAt+.67*surge)+.21*sin(1.17*surge+.69*patchSite.x-5.*life.x);
      float bend=life.x*life.x*(.85+flex);
      float vein=sin(64.*local.y+17.*local.x)*sin(25.*local.z+3.*local.x);
      transformed+=normal*vein*${stone?'.0071':leafy?'.0021':'.0032'};
      transformed.x+=${leafy?'bend*.18':'0.'};
      transformed.z+=${leafy?'sin(life.x*7.+variation+surge*1.64)*.05*bend':'0.'};`;
  // The same bend drives the visible frond, its shadow and its collision surface.
  // life.x is normalized. The largest possible flex factor is .85+.47+.21.
  material.userData.contactMotion={
    seconds:time,code:'float surge=seconds,variation; vec3 local=position;'+motion,
    inputs:leafy?['position','normal','life']:['position','normal'],
    localMargin:leafy?.29:.008
  };
  const deform=shader=>{
    shader.uniforms.surge=time;
    shader.vertexShader='uniform float surge; attribute vec4 life,light; varying vec4 detailOf,litAt; varying vec3 local; varying float variation;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`
      #include <begin_vertex>
      local=position;
      detailOf=life;
      litAt=light;${motion}`);
  };
  material.customProgramCacheKey=()=>kind+'-lagoon';
  material.onBeforeCompile=shader=>{
    const [a,b,c]=dyes[kind];
    shader.uniforms.reefGrain={value:grain};
    shader.uniforms.rootTint={value:new T.Color(a)};
    shader.uniforms.tipTint={value:new T.Color(b)};
    shader.uniforms.secondTint={value:new T.Color(c)};
    deform(shader);
    shader.fragmentShader=`
      varying vec4 detailOf,litAt; varying vec3 local; varying float variation;
      uniform vec3 rootTint,tipTint,secondTint;
      uniform highp sampler3D reefGrain;
      `+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        // Thin blades can cover only one corner of a sample. Limit
        // interpolated pigments to the range of the real leaflet.
        float blade=clamp(detailOf.b,0.,1.);
        float seed=variation*.74+blade*.26;
        float growth=clamp(detailOf.r+.115*sin(local.y*15.+seed*4.),0.,1.);
        vec3 base=mix(rootTint,secondTint,seed);
        vec3 tint=mix(base,tipTint,smoothstep(.03,1.,growth));
        float ridge=73.*blade+3.1*sin(36.*local.y+variation*11.);
        float rim=.5+.5*cos(ridge)*(1.-smoothstep(1.07,3.1,fwidth(ridge)));
        vec3 coord=local*1.23+vec3(.314,.62,.013)*variation;
        // Unique roots and growth directions bend the pore field. Fix
        // these in rest space so the pores stay on each flexing frond.
        coord+=.114*sin(1.932*coord.yzx+6.117*variation)
              +.057*sin(3.313*coord.zxy+1.971*coord.yzx-4.874*variation);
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
          float axis=abs(blade*2.-1.);
          float midrib=exp(-axis*18.);
          float veins=cos(79.*litAt.a+9.32*axis+5.3*detailOf.g);
          float grainLoss=1.-smoothstep(.012,.061,fwidth(litAt.a));
          tint*=.54+.39*film.g+.49*rough.b+.28*rough.a+.128*veins*grainLoss;
          tint+=vec3(.092,.089,.005)*growth*(midrib+.57*pow(axis,6.));
          // The pixel footprint above is for pigment. Keep derivatives
          // out of relief, whose slope is computed below.
          relief+=midrib*.047;
        `:`
          tint+=vec3(.21,.094,.034)*smoothstep(.6,.92,film.g+.19*rough.g);
          tint*=.75+.55*stony+.93*cups;
          tint+=tipTint*.84*smoothstep(.35,.69,cups);
          float lip=smoothstep(.64,.95,litAt.a)*smoothstep(.22,.74,litAt.r);
          tint=mix(tint,tipTint*vec3(1.21,1.06,1.)+vec3(.143,.099,.071),.54*lip);
          float skeleton=cos(97.*local.y+17.*film.r+15.*rough.a);
          tint*=1.+.143*skeleton*(1.-smoothstep(.008,.046,fwidth(local.y)));
        `}
        tint*=${leafy?'(.87+.19*rim+.21*exp(-abs(blade-.5)*56.))':'pores'};
        float occlusion=.37+.63*clamp(litAt.r,0.,1.);
        diffuseColor.rgb=tint*occlusion*(.71+.45*clamp(detailOf.g,0.,1.)+.26*variation);
      `).replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        vec3 east=dFdx(-vViewPosition), north=dFdy(-vViewPosition);
        vec3 deltaX=cross(north,normal),deltaY=cross(normal,east);
        float area=dot(east,deltaX);
        vec3 heightChange=sign(area)*(dFdx(relief)*deltaX+dFdy(relief)*deltaY);
        normal=normalize(normal-0.0037*heightChange/max(1.e-9,abs(area)));
      `).replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        ${leafy?`
          vec3 toSun=normalize(mat3(viewMatrix)*vec3(-.49,.68,-.71));
          #if NUM_DIR_LIGHTS > 0
            toSun=directionalLights[0].direction;
          #endif
          float across=clamp(-dot(toSun,normal),0.,1.);
          float through=pow(clamp(dot(-normalize(vViewPosition),toSun),0.,1.),3.);
          float filmThickness=clamp(litAt.b,0.,1.)*occlusion;
          totalEmissiveRadiance+=tint*vec3(1.16,.91,.39)*across*(.24+1.03*through)*filmThickness;
        `:''}
        totalEmissiveRadiance+=tint*occlusion*(.18+1.13*growth*growth)*${stone?'.04':leafy?'.36':'.75'};
      `);
  };
  // The leaf shadow on the sand has to turn with the living blade.
  const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide});
  depth.customProgramCacheKey=()=>leafy?'blades':stone?'stone':'polyps';
  depth.onBeforeCompile=deform;
  return {material,depth};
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
    const polyps=colony(scene);
    for(const [name,places] of pieces) {
      const kind=name.split('-')[0];
      if(!materials.has(kind))materials.set(kind,living(kind,grain,time));
      const {material,depth}=materials.get(kind), geometry=shapesByName[name];
      const patch=scatter(scene,geometry,material,places);
      patch.name=name;
      if(name.endsWith('-1')) patch.castShadow=false;
      else {
        patch.customDepthMaterial=depth;
        polyps.onBranch(kind,geometry,places);
      }
    }
    polyps.finish();
  }
  return {add,finish,time,dispose:()=>grain.dispose()};
}

export async function gardens(scene,rest) {
  const bed=await patchwork(scene,rest);
  const {add,finish}=bed;
  const random=lots(248);
  // The amber school descends past the channel mouth while the silver
  // school turns above it. Move entire outcrops with the corals anchored
  // to them. Kelp entries give the retained size, then a root offset.
  // Both tables use the planting order within the seeded atoll.
  const ledges={
    3:{6:[.4,-.7],16:[0,-.29]},
    5:{2:[0,.33]},7:{17:[.69,0]}
  };
  const fronds={
    2:{0:[.77],1:[.72],5:[.58],6:[.73]},
    3:{4:[.8,-.18,-1.25],5:[.94,0,-.16],8:[.8,0,.24]},
    4:{1:[.72],9:[.47]},6:{9:[.72]},7:{5:[.39],9:[.58]}
  };
  function atoll(x,z,scale,group) {
    const far=z< -6, span=.82*scale, rows=far?9:19;
    for(let j=0;j<rows;j++) {
      const a=tau*random(), r=random()**.67;
      const [dx,dz]=ledges[group]?.[j]??[0,0];
      const px=x+Math.cos(a)*r*span+dx, pz=z+.81*Math.sin(a)*r*span+dz;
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
      const px=x+span*Math.cos(a),pz=z+.76*span*Math.sin(a);
      // Leave a clear sight line to the fish on its approach. The outer
      // stalk bows behind its tail instead of obscuring the eye.
      const lip=group===0&&px>-1.34;
      const [growth,dx=0,dz=0]=fronds[group]?.[j]??[1];
      const foot=[px-(lip?.62:0)+dx,-.083,pz+(lip?.31:0)+dz];
      add('kelp',j%4,foot,scale*(.06+.148*random())*growth,random()*tau,(random()-.5)*.29,1,far);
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
