// Sample real camera and prop poses. Only the swimmers require a mesh cache.
// Their vertex programs are evaluated directly in the project's pose reader.
import * as T from '/three/three.module.js';
import {swimmer} from './pose.mjs';

const fps=24;
const compact=n=>Math.round(1e6*n)*1.e-6;
const matrix=m=>m.elements.map(compact);
const hold={35:424.65,36:435,38:451.1,39:455.21,44:494,63:612.5,64:618.35,66:632};

function anatomy(ob) {
  const shader={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader};
  ob.material.onBeforeCompile(shader);
  return shader.uniforms;
}

function stream(){
  const chunks=[];
  let bytes=0;
  function store(xyz){
    const points=new Int16Array(xyz.length);
    for(let i=0;i<xyz.length;i++){
      const v=Math.round(xyz[i]*7400);
      if(!(Math.abs(v)<=32767))throw Error('Out-of-range vertex '+xyz[i]);
      points[i]=v;
    }
    const start=bytes;
    chunks.push(new Uint8Array(points.buffer));
    bytes+=points.byteLength;
    return [start,points.byteLength];
  }
  return {store,finish(){
    // Assemble small transferable blocks without repeatedly copying the take.
    const data=new Uint8Array(bytes);
    let offset=0;
    for(const chunk of chunks){
      data.set(chunk,offset);
      offset+=chunk.length;
    }
    chunks.length=0;
    const width=1024*1024;
    window.orchardBlock=i=>{
      const part=data.subarray(i*width,(i+1)*width);
      let out='';
      for(let start=0;start<part.length;start+=16384){
        out+=String.fromCharCode(...part.subarray(start,start+16384));
      }
      return btoa(out);
    };
    return {bytes,blocks:Math.ceil(bytes/width)};
  }};
}

function collectPlants(root,n){
  const all=[];
  root.traverse(ob=>{
    if(!ob.isMesh)return;
    const key=ob.name.slice('Garden | '.length);
    if(n===44&&key.endsWith(' • buds'))all.push({ob,key:key.split(' • ')[0],type:'field'});
    if((n===35||n===39)&&['White seven','Copper eleven'].includes(key)
      ||n===36&&['Early six','White seven','Year 6 • eaten'].includes(key)
      ||n===38&&/^(First year|Sieve \d+|Empty \d+)$/.test(key))all.push({ob,key,type:'plant'});
    if((n===36||n===38)&&/^(Cold flank|Honey flank) \d+$/.test(key))all.push({ob,key,type:'fish'});
  });
  return all;
}

function subjects(scene,n){
  const id=n===36||n===38 ? 36 : n>=63 ? 66 : 44;
  const root=scene.getObjectByName('Garden | '+id);
  const actors=collectPlants(root,n);
  if(n===35||n===44){
    let group=0;
    for(const prop of scene.getObjectByName('People over the crescent').children){
      if(prop.isInstancedMesh&&prop.visible){
        for(let index=0;index<prop.count;index++){
          actors.push({ob:prop,key:group+'-'+index,type:'background',index});
        }
        group++;
      }
      const body=prop.children.find(x=>x.name==='Swimmer');
      if(!prop.visible||!body)continue;
      const stride=prop.name==='The one who stayed'?8:48;
      actors.push({ob:prop,key:prop.name,type:'actor',body,uniforms:anatomy(body),stride});
    }
  }
  for(const lamp of root.children.filter(o=>o.isLight&&o.visible)){
    actors.push({ob:lamp,key:lamp.name.slice('Garden | '.length),type:'lamp'});
  }
  return actors.map(item=>({...item,track:{type:item.type,key:item.key,keys:[],poses:[]}}));
}

function sample(item,f,first,end,stream){
  const {ob,body,uniforms,type,track,stride}=item;
  const record={f};
  if(type==='field'){
    const weights={morphTargetInfluences:[0,0]};
    ob.getMorphAt(0,weights);
    record.fold=weights.morphTargetInfluences.map(compact);
    if(!first&&!end&&record.fold.every(x=>!x)&&track.keys.at(-1)?.fold.every(x=>!x))return;
  }else{
    const pose=new T.Matrix4();
    if(type==='background')ob.getMatrixAt(item.index,pose);
    record.m=matrix(pose.premultiply(ob.matrixWorld));
    record.on=ob.visible;
  }
  if(type==='lamp'){
    record.power=ob.intensity;
    if(ob.target){
      record.angle=ob.angle;
      record.to=ob.target.getWorldPosition(new T.Vector3()).toArray().map(compact);
    }
  }
  if(ob.morphTargetInfluences)record.fold=ob.morphTargetInfluences.map(compact);
  track.keys.push(record);
  if(body&&(first||end||f%stride===0)){
    const block=stream.store(swimmer(body,uniforms).position);
    track.poses.push({f,block});
  }
}

/** Whole frames on the film's absolute 24 fps timeline. */
export function tracks(number){
  const {film}=window.live;
  const set=film.stage,shot=film.shots.find(s=>s.number===number);
  if(!hold[number]||!shot)throw Error('Missing shot '+number);
  const start=Math.ceil(shot.from*fps),end=Math.ceil((shot.from+shot.duration)*fps)-1;
  const cues=Object.entries(shot.cues??{}).map(([name,t])=>[Math.round(t*fps),name]);
  const events=[[start,shot.name],...cues];
  const view=[],store=stream();
  const stride=number===36||number===38 ? 2:4;
  const frames=new Set([start,end,...cues.map(pair=>pair[0])]);
  for(let n=start+1;n<end;n++)if(n%stride===0)frames.add(n);
  const stop=number===44?Math.ceil(shot.cues.stops*fps):end;
  frames.add(stop);
  let actors;
  for(const f of [...frames].sort((a,b)=>a-b)){
    if(f>stop)break;
    const time=f/fps,seconds=time-shot.from;
    set.update({...shot,seconds,progress:seconds/shot.duration,time,studio:true,fineness:2});
    const {scene,camera}=set;
    scene.updateMatrixWorld(true);
    camera.updateMatrixWorld(true);
    const {fov,userData:{focus,aperture},near,far,aspect}=camera;
    view.push({f,world:matrix(camera.matrixWorld),fov,focus,aperture,near,far,aspect});
    actors??=subjects(scene,number);
    for(const item of actors)sample(item,f,f===start,f===stop,store);
  }
  const parts=actors.map(a=>a.track).filter(part=>part.type==='field'||part.keys.some(row=>row.on));
  return {number,fps,start,end,preview:Math.round(hold[number]*fps),view,cues:events,parts,...store.finish()};
}
