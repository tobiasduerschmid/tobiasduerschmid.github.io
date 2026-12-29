// Editable poses directly from the film's own shoulder, hand and fin rigs.
// Store positions in 1/8192 of a metre and delta-code successive coordinates.
import * as T from '/three/three.module.js';
import {shape} from '/js/pair-builder.mjs';
import {swimmer,components} from './pose.mjs';

const stems={
  '19':[['s.41.0','Skeptic',2],['s.16.0','Guide',1]],
  '22':[['s.21.0','Architect',2],['s.19.0.0.0','Parent',1],['s.19.0.1.0','Child',1]],
  '23':[['s.9.0','Architect',1]],
  '25':[['s.14.0','Skeptic',2]],
};

export function find(scene,path){
  const node=path.split('.').slice(1).reduce((body,n)=>body?.children[n],scene);
  if(!node)throw Error('Missing actor at '+path);
  return node;
}

function skeleton(artist){
  const shader={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader};
  artist.material.onBeforeCompile(shader);
  return shader.uniforms;
}

function bodyData(actor,name,keep){
  const {attributes:a,index}=actor;
  return {name,rest:keep(components(a.position)),up:keep(components(a.normal)),
    uv:keep(components(a.uv)),index:keep(new Uint32Array(index.array))};
}

function stride(role,key,t){
  if(role==='Guide'||role==='Parent'||role==='Child')return 22;
  if(key==='19')return t>=206.8&&t<215.3?5:t<218?10:19;
  if(key==='22')return t>=232.2&&t<240.3?5:t>=244?10:13;
  if(key==='25')return t>=287&&t<292?5:11;
  return 8;
}

function profile(scene,key,[path,role,level],keep,types){
  const artist=find(scene,path);
  const geometry=shape['near'+level],rig={geometry,material:artist.material};
  const params=skeleton(artist);
  types[level]??=bodyData(geometry,'Study '+level,keep);
  const previous=new Int16Array(3*geometry.attributes.position.count),forms=[];
  let next=1;
  return {
    data:{path,role,level,forms},
    mark(time,frame,last){
      if(frame<next&&!last)return;
      for(let o=artist;o;o=o.parent)if(!o.visible)return;
      const {position}=swimmer(rig,params);
      const packed=new Int16Array(position.length);
      for(let i=0;i<position.length;i++){
        const value=Math.round(position[i]*8192);
        if(value>32767||value< -32768)throw Error('Actor extends beyond the rig');
        packed[i]=value-previous[i];previous[i]=value;
      }
      forms.push([frame,keep(packed)]);
      next=frame+stride(role,key,time);
    }
  };
}

function crowd(scene,key){
  const groups=[];
  function collect(o,path){
    if(o.isInstancedMesh&&o.geometry.attributes.swimOf&&(key==='19'||key==='23'||path.startsWith('s.18.'))){
      groups.push({path,o,style:o.geometry.attributes.position.count>5000?'near':'far'});
    }
    o.children.forEach((child,i)=>collect(child,path+'.'+i));
  }
  collect(scene,'s');
  return groups;
}

export function company(scene,key,keep) {
  const types={};
  const players=stems[key].map(spec=>profile(scene,key,spec,keep,types));
  const groups=crowd(scene,key);
  const schools=groups.map(({path,o,style})=>({path,style,count:o.count,poses:[]}));
  let next=1;
  return {
    mark(time,frame,last){
      players.forEach(person=>person.mark(time,frame,last));
      if(frame<next&&!last)return;
      next=frame+(key==='22'&&time<241?22:key==='19'?12:10);
      for(const [i,{o}] of groups.entries()){
        const array=o.instanceMatrix.array.slice(0,16*o.count);
        schools[i].poses.push([frame,keep(array)]);
      }
    },
    data:{types,players:players.map(p=>p.data),schools}
  };
}
