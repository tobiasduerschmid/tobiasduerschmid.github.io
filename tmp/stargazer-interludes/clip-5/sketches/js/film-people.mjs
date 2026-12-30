// A crowd in which everybody is somebody. company() in film-school.mjs draws
// many builders at once, but they share one pair of arms and hold their heads
// still. Here each one also has its own head, its own two wings and its own
// moment to lift a hand, still in one draw for the whole batch.
//
//   const batch=people(parent,'architects',members,{rest:{left:.2,right:.1},gesture:{left:.8,right:.9}});
//   batch.show(i,{place,turn,size,own,energy,bend,look,wings:[left,right],head:[aside,lift],gesture:.4});
//   batch.done();       // once, when everybody has been shown
//
// A MEMBER is {size,number}. REST and GESTURE are what pose() of pair-arms.mjs takes for the
//   right and the left arm, and `gesture` says how far this one has gone from the first to the second.
// WINGS: above 0 a wing lifts and opens, below 0 it folds down round the body.
// HEAD: radians to its right and up, up to .29. The other words are those of swim() in pair-builder.mjs.
//
//   batch.feel({joy:1,excite:.8});                                  // what all of the batch feel, in the words of face() in pair-face.mjs
//   batch.show(i,{…,felt:.7,lookAt:ring,toward:camera,show:.5});    // how much of it this one feels by now, and where its face goes
import * as T from '/three/three.module.js';
import {arms,childForm,grownForm} from './pair-arms.mjs';
import {being,shape} from './pair-builder.mjs';
import {createFace,faceUniforms} from './pair-face.mjs';
import {company} from './film-school.mjs';
import {individual} from './film-people-shader.mjs';

const both=pose=>{
  const {left=0,right=0,spread=.7,point=0,palm=0,held={},phase=2}=pose;
  return {phase,right:{reach:right,spread,point,palm,held:held.right},left:{reach:left,spread,point,palm,held:held.left}};
};
function bonesOf(pose,form) {
  const limbs=arms(shape.about.bones,form),{phase,right,left}=both(pose);
  limbs.pose(phase,right,left);
  return limbs.matrices;
}

function withMinds(material,uniforms,about) {
  const make=material.onBeforeCompile, key=material.customProgramCacheKey.call(material);
  material.customProgramCacheKey=()=>key+'-people'+(about.young?'-young':'');
  material.onBeforeCompile=shader=>{
    make(shader);
    Object.assign(shader.uniforms,uniforms);
    shader.vertexShader=individual(shader.vertexShader,about);
  };
}

export function people(parent,kind,members,{rest,gesture=rest,level=1,strength=1,young=false,seed=15}={}) {
  const form=young?childForm:grownForm;
  const cluster=company(parent,kind,members.map(()=>new T.Matrix4()),{level,strength,seed});
  const uniforms={bonesOf:{value:bonesOf(rest,form)},gestureOf:{value:bonesOf(gesture,form)}};
  // One head stands in for all: it is put where each of them is, and says how far a neck turns there.
  const stand=new T.Object3D(), mood=faceUniforms(), each=faceUniforms();
  const bearing={value:new T.Vector4()};       // the wings and the head as show() is told them, which a neck has to take into account
  const feel=createFace(stand,{...mood,cradle:{value:new T.Vector4()}},seed), turnHead=createFace(stand,{...each,cradle:bearing},seed);
  Object.assign(uniforms,mood,Object.fromEntries(Object.entries(mood).map(([name,value])=>['crowd_'+name,value])));
  let feelings={};
  withMinds(cluster.material,uniforms,{young,skin:true});
  for(const pass of [cluster.customDepthMaterial,cluster.customDistanceMaterial])withMinds(pass,uniforms,{young,skin:false});
  const {geometry}=cluster;
  geometry.deleteAttribute('wake');
  geometry.deleteAttribute('scarOf');
  geometry.deleteAttribute('nicksOf');
  const attribute=(name,width)=>{
    const one=new T.InstancedBufferAttribute(new Float32Array(members.length*width),width);
    geometry.setAttribute(name,one);
    return one;
  };
  const mind=attribute('mindOf',4), felt=attribute('feelOf',4), share=attribute('gestureShare',1), swim=geometry.getAttribute('swimOf');
  members.forEach(({number},i)=>{
    if(number===undefined)return;
    const self=being(number,young?1:0);
    for(const name of ['build','own','body'])geometry.getAttribute(name+'Of').setXYZW(i,...self[name].toArray());
  });
  const at=new T.Matrix4(), scale=new T.Vector3();
  return {
    cluster,
    feel(words) {feelings=words;feel(words);},
    show(i,{place,turn,size=members[i].size,own,energy=.2,bend=0,look=.5,wings=[0,0],head=[0,0],gesture:how=0,felt:much=0,lookAt,weight,toward,show}) {
      cluster.setMatrixAt(i,at.compose(place,turn,scale.setScalar(size)));
      swim.setXYZW(i,own,energy,bend,look);
      mind.setXYZW(i,wings[0],wings[1],head[0],head[1]);
      share.setX(i,how);
      if(much||lookAt||toward){
        stand.position.copy(place);
        stand.quaternion.copy(turn);
        stand.scale.setScalar(size);
        bearing.value.set(wings[0],wings[1],head[0],head[1]);
        turnHead({...feelings,posture:much,lookAt,weight,toward,show});
        felt.setXYZW(i,...each.faceHead.value.toArray(),much);
      }else felt.setXYZW(i,0,0,0,0);
    },
    done() {
      for(const one of [cluster.instanceMatrix,swim,mind,felt,share])one.needsUpdate=true;
    }
  };
}
