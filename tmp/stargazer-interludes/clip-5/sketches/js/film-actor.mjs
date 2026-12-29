// Native FBX point order. Pose the face in bind space, apply skin clusters, then
// light all the geometry again. No screen coordinates enter the performance.
import * as T from '/three/three.module.js';
import { eyelashes } from './film-eyelids.mjs';
import { complexion } from './film-complexion.mjs';

const directory='/assets/clip5/faces/';
export async function part(file,kind='json'){
  const response=await fetch(directory+file);
  if(!response.ok)throw Error('Missing crew asset '+file);
  return response[kind]();
}

async function portrait(key) {
  const map=await new T.TextureLoader().loadAsync(directory+key+'.png');
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=8;
  return map;
}

const rad=Math.PI/180;
function pivot(p,yaw,nod,lean){
  const m=new T.Matrix4().makeRotationFromEuler(new T.Euler(rad*nod,rad*yaw,-rad*lean,'YZX'));
  const offset=new T.Vector3(...p);
  return m.setPosition(offset.clone().sub(offset.applyMatrix4(m)));
}

// Initial rotations of the FBX joints cancel against the inverse bind matrices.
function articulate(meta,pose){
  const frames=[new T.Matrix4()];
  for(const [k,share] of [.27,.24,.49].entries()){
    const m=pivot(meta.joints[k+1],pose.yaw*share,pose.nod*share,pose.lean*share);
    frames.push(frames[k].clone().multiply(m));
  }
  // Both eyes converge on the listener. Their geometry and iris turn together.
  for(const [k,center] of meta.eyes.entries()){
    const rotation=pivot(center,pose.eyeYaw+(k===0?1.32:-1.32),pose.eyeNod,0);
    frames.push(frames[3].clone().multiply(rotation));
  }
  return frames;
}

export function deform(target,points,weights,frames,count=4){
  const matrices=frames.map(f=>f.elements);
  const result=target.array;
  for(let p=0,i=0;p<points.length;p+=3,i+=count){
    const x=points[p],y=points[p+1],z=points[p+2];
    let a=0,b=0,c=0;
    for(let k=0;k<count;k++){
      const w=weights[i+k];
      if(w===0)continue;
      const m=matrices[k];
      a+=w*(m[0]*x+m[4]*y+m[8]*z+m[12]);
      b+=w*(m[1]*x+m[5]*y+m[9]*z+m[13]);
      c+=w*(m[2]*x+m[6]*y+m[10]*z+m[14]);
    }
    result[p]=a;result[p+1]=b;result[p+2]=c;
  }
  target.needsUpdate=true;
}

export function readPose(take,time){
  const t=Math.max(0,(time-take.start)*take.fps),p={};
  for(const [name,values] of Object.entries(take.channels)){
    const j=Math.min(values.length-1,Math.floor(t));
    p[name]=values[j]+((values[j+1]??values[j])-values[j])*(t-j);
  }
  return p;
}

function face(meta,buf,materials){
  const f32=p=>new Float32Array(buf,...p),u16=p=>new Uint16Array(buf,...p);
  const rest=f32(meta.position),posed=rest.slice();
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.BufferAttribute(posed.slice(),3).setUsage(T.DynamicDrawUsage));
  geo.setAttribute('rest',new T.BufferAttribute(rest,3));
  geo.setAttribute('uv',new T.BufferAttribute(f32(meta.uv),2));
  geo.setAttribute('features',new T.BufferAttribute(f32(meta.tint),4));
  if(meta.turning)geo.setAttribute('turning',new T.BufferAttribute(f32(meta.turning),3));
  const list=[],indices=[],base=f32(meta.skin),weights=new Float32Array(base.length/4*6);
  for(let i=0;i<rest.length/3;i++){
    for(let k=0;k<4;k++)weights[i*6+k]=base[i*4+k];
  }
  for(const [slot,block] of Object.entries(meta.components)){
    const faces=u16(block);
    geo.addGroup(indices.length,faces.length,list.length);
    for(const i of faces){
      indices.push(i);
      if(slot==='3'||slot==='4'){
        weights.fill(0,i*6,i*6+4);
        weights[i*6+(slot==='4'?4:5)]=1;
      }
    }
    list.push(materials[slot]);
  }
  geo.setIndex(indices);
  const shapes=Object.entries(meta.shapes).map(([control,[idx,delta]])=>
    ({control,indices:u16(idx),delta:new Int16Array(buf,...delta)}));
  const mesh=new T.Mesh(geo,list);
  mesh.frustumCulled=false;
  mesh.name=meta.name+' • Head';
  return {mesh,update(pose,frames){
    posed.set(rest);
    for(const {control,indices,delta} of shapes){
      const gain=(pose[control]??0)*.000001;
      if(Math.abs(gain)<1.e-10)continue;
      for(let j=0;j<indices.length;j++){
        const a=3*indices[j],b=j*3;
        posed[a]+=gain*delta[b];
        posed[a+1]+=gain*delta[b+1];
        posed[a+2]+=gain*delta[b+2];
      }
    }
    deform(geo.attributes.position,posed,weights,frames,6);
    geo.computeVertexNormals();
  }};
}

export async function performer(key,{master,light,withHair=true,seated=false}){
  const [meta,buf,map,hair]=await Promise.all([
    part(key+'.json'),part(key+'.bin','arrayBuffer'),portrait(key),
    withHair?import('./film-groom.mjs').then(({groom})=>groom(key,{master,light})):null
  ]);
  const turn=meta.turning?await portrait(key+'-turn'):map;
  const finishes=complexion(key,meta,new Float32Array(buf,...meta.position),map,turn,light);
  const head=face(meta,buf,finishes),body=new T.Group(),skull=new T.Group(),root=new T.Group();
  root.name=meta.name;
  root.add(body);
  const {costume}=await import('./film-costume.mjs');
  const clothes=await costume(key,{master,light,skin:finishes[0],seated});
  body.add(clothes);
  const lashes=eyelashes(meta,master);
  body.add(head.mesh,skull,lashes.mesh);
  skull.matrixAutoUpdate=false;
  if(hair)skull.add(hair);
  const eyeCenter=new T.Vector3(...meta.eyes[0]).lerp(new T.Vector3(...meta.eyes[1]),.5);
  const sight=new T.Vector3(),orbit=new T.Matrix4();
  // Measure each aperture after the face controls have moved its rim. Convert
  // into the rotating globe's bind coordinates, the same frame as its iris.
  const upper=[new T.Vector3(),new T.Vector3()],lower=upper.map(()=>new T.Vector3());
  function shadeLids(frames){
    const position=head.mesh.geometry.attributes.position;
    for(let i=0;i<2;i++){
      orbit.copy(frames[4+i]).invert();
      upper[i].fromBufferAttribute(position,meta.rings[i][45]).applyMatrix4(orbit);
      lower[i].fromBufferAttribute(position,meta.rings[i][15]).applyMatrix4(orbit);
    }
    finishes.lids?.(upper,lower);
  }
  head.mesh.onBeforeRender=(_renderer,_scene,camera)=>{
    orbit.copy(skull.matrixWorld).invert();
    sight.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(orbit).sub(eyeCenter);
    finishes.incidence(Math.atan2(-sight.x,sight.z),Math.atan2(sight.y,Math.hypot(sight.x,sight.z)));
  };
  return {root,eyeCenter,skull,clothes,seating:clothes.userData.seating,samples:meta.samples,update(pose){
    pose.restLids=1;
    const frames=articulate(meta,pose);
    body.rotation.y=pose.body*rad;
    body.position.y=pose.breath;
    skull.matrix.copy(frames[3]);
    skull.matrixWorldNeedsUpdate=true;
    clothes.userData.pose(frames,pose);
    head.update(pose,frames);
    shadeLids(frames);
    lashes.follow(head.mesh.geometry.attributes.position,frames[3],pose.blink);
    hair?.userData.express?.(head.mesh,frames[3]);
    finishes.dim(light.power);
    hair?.userData.dim(light.power);
  },dispose(){map.dispose();if(turn!==map)turn.dispose();}};
}
