// The chair moves in world metres. Finger contacts and the lamp penumbra
// follow the actual seated take, independent of the camera or playback order.
import * as T from '/three/three.module.js';
import {shipGrain,finishCabin,trimWindow,relief} from './film-ship-finish.mjs';
import {fade} from './film-architect-camera.mjs';

const folder='/assets/clip5/';
const roles=['malik','mara','sophia','captain'];

async function timeline(){
  const reply=await fetch(folder+'table-motion.json');
  if(!reply.ok)throw Error('Missing tabletop performance '+reply.status);
  return reply.json();
}

// Keep references to pairs of regions in the atlas. The signed changes there
// only cover the portion of the table that moves between the selected poses.
function contacts({tracks,patches,contact,beam},atlas){
  const rects=Array.from({length:8},()=>new T.Vector4());
  const origins=Array.from({length:8},()=>new T.Vector4());
  const weights=new T.Vector4(-1,-1,-1,-1);
  const grid=new T.Vector4(contact,beam,1/atlas.image.width,1/atlas.image.height);
  function region(index,id){
    if(id){
      rects[index].fromArray(patches[id].rect);
      origins[index].fromArray(patches[id].source);
    }else{
      rects[index].set(0,0,0,0);
      origins[index].set(0,0,0,0);
    }
  }
  function sample(role,k,time){
    const keys=tracks[role];
    let i=0;
    while(i+2<keys.length&&time>keys[i+1][0])i++;
    const [a,left]=keys[i], [b,right]=keys[i+1];
    if(!left&&!right)return -1;
    region(2*k,left);
    region(2*k+1,right);
    return left===right?0:T.MathUtils.clamp((time-a)/(b-a),0,1);
  }
  return {
    uniforms:{
      tabletopAtlas:{value:atlas},tableGrid:{value:grid},tablePhase:{value:weights},
      tableRects:{value:rects},tableOrigins:{value:origins}
    },
    seek(time){
      for(let i=0;i<roles.length;i++)weights.setComponent(i,sample(roles[i],i,time));
    }
  };
}

const shadows=`
  uniform sampler2D impressions,tabletopAtlas;
  uniform vec4 presence,tableGrid,tablePhase,tableRects[8],tableOrigins[8];
  varying vec3 tablePoint;
  vec3 lampVisibility(vec2 uv){
    vec2 p=clamp(uv*tableGrid.y,vec2(.5),vec2(tableGrid.y-.5));
    return texture2D(tabletopAtlas,p*tableGrid.zw).rgb;
  }
  vec2 regionAt(vec2 uv,int i){
    vec4 bounds=tableRects[i];
    if(bounds.z<.5)return vec2(0.);
    vec4 local=uv.xyxy*tableGrid.xxyy-tableOrigins[i];
    vec4 xy=clamp(local+bounds.xyxy,bounds.xyxy+.5,bounds.zwzw-.5);
    vec2 values=vec2(texture2D(tabletopAtlas,xy.xy*tableGrid.zw).r,
                     texture2D(tabletopAtlas,xy.zw*tableGrid.zw).g);
    return (255.*values-128.)/127.;
  }
  vec2 gesture(vec2 uv,int i,float weight){
    if(weight<0.)return vec2(0.);
    vec2 first=regionAt(uv,i);
    if(weight==0.)return first;
    return mix(first,regionAt(uv,i+1),weight);
  }
  float tableContact(vec2 q){
    vec2 uv=q/1.28+.5;
    vec4 surface=texture2D(impressions,uv);
    vec3 warm=lampVisibility(uv);
    // The Captain's station goes 61 mm forward. Follow the chair for
    // both channels, including the small change in the lamp's angle.
    vec2 seated=uv-presence.w*vec2(.03411,-.05057)/1.28;
    if(presence.w>0.){
      surface.b=texture2D(impressions,seated).b;
      warm.b=lampVisibility(seated).b;
    }
    vec2 sides=gesture(uv,0,tablePhase.x)+gesture(uv,2,tablePhase.y);
    vec2 lead=gesture(uv,4,tablePhase.z);
    vec2 captain=gesture(seated,6,tablePhase.w);
    vec3 contact=clamp(surface.rgb+vec3(sides.x,lead.x,captain.x),0.,1.);
    warm=clamp(warm+vec3(sides.y,lead.y,captain.y),0.,1.);
    float resting=q.x-.67451*q.y<0.?presence.b:presence.r;
    float cell=mix(1.,clamp(2.*surface.a-1.,0.,1.),presence.g);
    float hands=contact.r*mix(1.,contact.g,resting)*contact.b;
    float penumbra=warm.r*mix(1.,warm.g,resting)*warm.b;
    return hands*cell*mix(1.,penumbra,presence.g);
  }`;

export async function enamel(scene){
  const loader=new T.TextureLoader();
  const [occlusion,atlas,meta,grain]=await Promise.all([
    loader.loadAsync(folder+'table-contact.png'),
    loader.loadAsync(folder+'table-motion.png'),
    timeline(),shipGrain(),trimWindow(scene)
  ]);
  occlusion.flipY=false;
  occlusion.anisotropy=8;
  // The precision of each penumbra is baked in. Prevent neighbouring
  // rectangles from bleeding into each other through shared mip levels.
  atlas.flipY=false;
  atlas.minFilter=T.LinearFilter;
  atlas.generateMipmaps=false;
  finishCabin(scene,grain);
  const motion=contacts(meta,atlas);
  const mesh=scene.getObjectByName('Round table').children[0];
  const presence={value:new T.Vector4(1,1,1,0)};
  const finish=mesh.material=mesh.material.clone();
  finish.roughness=.362;
  finish.machineStock=grain;
  finish.onBeforeCompile=s=>{
    s.uniforms.machineStock={value:grain};
    s.uniforms.impressions={value:occlusion};
    s.uniforms.presence=presence;
    Object.assign(s.uniforms,motion.uniforms);
    s.vertexShader='varying vec3 tablePoint;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      tablePoint=(modelMatrix*vec4(position,1.)).xyz;`);
    s.fragmentShader=`
      ${shadows}
      uniform sampler2D machineStock;
      ${relief}
    `+s.fragmentShader.replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      vec2 q=tablePoint.xz-vec2(.689,.298);
      float r=length(q);
      float footprint=max(.000001,length(fwidth(q)));
      vec3 coat=texture2D(machineStock,q*1.57+.36).rgb;
      vec3 wiped=texture2D(machineStock,mat2(.863,.724,-.724,.863)*q*.54+.5).rgb;
      float wear=smoothstep(.417,.625,r);
      float glaze=.57*coat.r+.43*wiped.r-.5;
      float lathe=striation(3967.*r+coat.r*2.65);
      float track=striation(1008.*r+wiped.r*2.1);
      float scratch=coat.b*(.41+wear)*(.19+1.27*wiped.r);
      float nick=smoothstep(.56,.86,.41*coat.r+.59*wiped.r+.25*scratch);
      float brass=1.-smoothstep(.0014,.0031+footprint,abs(r-.582));
      float rub=wear*(.11+.63*nick+.05*track);
      float turned=lathe*wear;
      diffuseColor.rgb*=1.+.66*glaze+.21*(coat.g-.5)+.08*turned;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.298,.255,.201),min(.48,.26*rub+.41*scratch));
      diffuseColor.rgb*=1.-.47*brass;
      roughnessFactor=clamp(roughnessFactor+.32*glaze+.146*(coat.g-.5)-.113*rub+
        .26*scratch+.055*turned,.17,.64);
      float profile=.00022*(coat.g-.5)-.00024*scratch+.000051*turned-.00031*brass;
    `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      normal=tooling(normal,-vViewPosition,profile*(1.-smoothstep(.002,.011,footprint)));
    `).replace('#include <opaque_fragment>',`
      float lid=smoothstep(.966,.981,tablePoint.y);
      outgoingLight*=mix(1.,tableContact(q),lid);
      #include <opaque_fragment>`);
  };
  return {
    update({time}){
      motion.seek(time);
      presence.value.set(1-fade(686.316,686.65,time),1-fade(687.126,687.37,time),
                         1-fade(685.339,685.58,time),1-fade(18.85,19.7,time));
    },
    dispose(){
      atlas.dispose();
      occlusion.dispose();
    }
  };
}
