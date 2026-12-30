// A character performance is geometry, never a projected image. Store the
// actual posed XYZs as sparse absolute shape keys. The timeline still owns
// the timings. Lights, transforms and the lens use a denser 8 Hz track.
import * as T from '/three/three.module.js';
import {transfer} from './stage.mjs';
import {swimmer} from './pose.mjs';
import {shape} from '/js/pair-builder.mjs';

const fps=24;
const compact=n=>Math.round(n*1e6)*1e-6;
const matrix=m=>m.elements.map(compact);
const local=ob=>matrix(ob.matrix);

function haveScene(set,shot){
  if(shot===7||shot===43)return new T.Group();
  if(shot===27){
    const group=new T.Group();
    group.name='Swimmers and light';
    group.children=set.scene.children.filter(o=>o.name==='Listening at the surface'||o.isLight);
    return group;
  }
  if(shot===8||shot===9)return set.players.home;
  return set.scene.getObjectByName('Observatory windows');
}

function sourceFor(ob){
  const shader={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,
    fragmentShader:T.ShaderLib.standard.fragmentShader};
  ob.material.onBeforeCompile(shader);
  return shader.uniforms;
}

// The wide school's outer bodies use the same anatomical model at its
// swimming distance. The gesture in the middle retains the full hand.
function prepare(root,number){
  const figures=[];
  root.traverseVisible(ob=>{
    if(ob.name!=='Swimmer')return;
    const i=figures.length;
    if(number===27&&i)ob.geometry=i<5?shape.near1:shape.near0;
    else if(number===8||number===9)ob.geometry=shape.near2;
    figures.push(ob);
  });
}

// Name the actual objects through the live cast. The six bindings around the
// lamp and the fin rods change the child indices when the models are refined.
function labelFriends({lamp,fish}){
  const bulb=lamp.children.find(o=>o.material?.customProgramCacheKey?.()==='First pearl');
  const light=lamp.children.find(o=>o.isPointLight);
  const body=fish.root.children.find(o=>o.geometry?.attributes.position?.usage===T.DynamicDrawUsage);
  if(!bulb||!light||!body)throw Error('Missing lamp or swimming fish at the window');
  lamp.name='Crooked lamp';
  bulb.name='First lamp';
  light.name='Light in the crooked lamp';
  fish.root.name='Gold fish';
  body.name='Gold fish mantle';
}

function follower(root,item,number){
  let ob=root;
  for(const key of item.path.split('.').slice(1))ob=ob.children[Number(key)];
  const body=ob.name==='Swimmer',herb=ob.name?.endsWith('blade');
  const u=body?sourceFor(ob):null;
  const hero=body&&ob.parent.name==='listeners · 8';
  const fish=ob.name==='Gold fish mantle';
  const friends=number===8||number===9;
  const stride=body?(number===27?hero?6:24:friends||number===40?6:12):fish?3:herb?12:null;
  const finger=body&&number===27&&hero;
  const costume=ob.name==='Gold fish'||ob.name==='Signal fan'||ob.name==='Seagrass'||ob.name==='The six-sided frame';
  const animated=ob.isGroup||ob.isLight||ob.isObject3D&&!ob.geometry||ob.isInstancedMesh&&ob.count===1;
  const state={keys:[],path:item.path};
  let last='';
  function sample(frame,first,done,write){
    const values={};
    if(animated){
      values.m=local(ob);
      if(ob.isInstancedMesh){
        const fit=new T.Matrix4();
        ob.getMatrixAt(0,fit);
        values.instance=matrix(fit);
      }
      if(costume)values.on=ob.visible;
    }
    if(ob.isLight){
      values.power=compact(ob.intensity);
      if(ob.target)values.to=ob.target.getWorldPosition(new T.Vector3()).toArray().map(compact);
    }
    if(body){
      if(u.pulse)values.pulse=compact(u.pulse.value);
      if(u.grown)values.grown=compact(u.grown.value);
      if(u.juvenileCoat)values.coat=compact(u.juvenileCoat.value);
    }
    const delta=JSON.stringify(values);
    if(first||last!==delta||done){
      state.keys.push({f:frame,...values});
      last=delta;
    } else if(state.keys.length){
      const prev=state.keys.at(-1);
      if(state.keys.length===1||!prev.keep)state.keys.push({...prev,f:frame,keep:true});
      else prev.f=frame;
    }
    if(!stride)return;
    const seconds=frame/fps;
    const close=finger&&seconds>311&&seconds<317 ||
      body&&number===8&&seconds>38&&seconds<51 ||
      body&&number===9&&(seconds<58||seconds>87||seconds>68&&seconds<73);
    if(first||done||frame%(close?3:stride)===0){
      const xyz=body?swimmer(ob,u).position:ob.geometry.attributes.position.array;
      const block=write(xyz);
      (state.poses??=[]).push({f:frame,block});
    }
  }
  return {state,sample,animated:animated||body||herb||fish};
}

function stream(){
  let offset=0;
  const arrays=[];
  function write(xyz){
    const compact=new Int16Array(xyz.length);
    for(let i=0;i<xyz.length;i++){
      const cm=Math.round(7400*xyz[i]);
      if(!(Math.abs(cm)<=32767))throw Error('Pose outside capture volume: '+xyz[i]);
      compact[i]=cm;
    }
    arrays.push(compact);
    const start=offset;
    offset+=compact.byteLength;
    return [start,compact.byteLength];
  }
  function finish(){
    const blob=new Blob(arrays),size=2097152;
    window.readPerformance=async i=>{
      const piece=blob.slice(i*size,(i+1)*size);
      return new Promise((yes,no)=>{
        const reader=new FileReader();
        reader.onload=()=>yes(reader.result.split(',')[1]);
        reader.onerror=()=>no(reader.error);
        reader.readAsDataURL(piece);
      });
    };
    return {blocks:Math.ceil(blob.size/size),bytes:blob.size};
  }
  return {write,finish};
}

export async function capture(number,time){
  const {film}=window.live;
  const set=film.stage;
  const shots=film.shots.filter(shot=>shot.number===number||number===27&&shot.number>=28&&shot.number<=30);
  const start=Math.ceil(shots[0].from*fps),end=Math.ceil((shots.at(-1).from+shots.at(-1).duration)*fps)-1;
  const frameAt=t=>{
    const shot=shots.findLast(shot=>shot.from<=t);
    const seconds=t-shot.from;
    return {...shot,time:t,seconds,progress:seconds/shot.duration,fineness:2,beats:[],studio:true};
  };
  set.update(frameAt(time));
  const root=haveScene(set,number);
  if(!root)throw Error('Missing geometry for '+number);
  if(number===8||number===9)labelFriends(set.players);
  prepare(root,number);
  const result=await transfer({scene:root,camera:set.camera},false);
  const tracks=result.report.items.map(item=>follower(root,item,number)).filter(track=>track.animated);
  const view=[],data=stream();
  const frames=[start];
  for(let f=start+1;f<end;f++)if(f%3===0)frames.push(f);
  frames.push(end);
  for(const f of frames){
    set.update(frameAt(f/fps));
    root.updateMatrixWorld(true);
    for(const track of tracks)track.sample(f,f===start,f===end,data.write);
    const camera=set.camera;
    camera.updateMatrixWorld(true);
    view.push({f,world:matrix(camera.matrixWorld),fov:compact(camera.getEffectiveFOV()),
      focus:compact(camera.userData.focus),aperture:compact(camera.userData.aperture),
      dim:set.scene.userData.dimming});
    if(f%48===0)await new Promise(done=>setTimeout(done,5));
  }
  const parts=tracks.map(track=>track.state).filter(({poses,keys})=>poses||keys.length>3);
  const cues=shots.map(shot=>[Math.ceil(shot.from*fps),shot.name]);
  const moving={fps,start,end,cues,view,parts,preview:Math.round(time*fps),...data.finish()};
  return {...result,moving};
}
