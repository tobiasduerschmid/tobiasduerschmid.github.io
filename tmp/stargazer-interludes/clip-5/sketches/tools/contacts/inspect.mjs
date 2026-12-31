import * as T from '/three/three.module.js';
import {school} from './swimmer.mjs';
import {wornParts} from './wear.mjs';
import {isGlider,gliders} from './glider.mjs';
import {topology,surface} from './surface.mjs';
import {examine,reachesBed,worldPoints} from './contacts.mjs';
import {components} from '../sets/pose.mjs';
import {crew,crewOwner} from './crew.mjs';
import {skinnedParts} from './skin.mjs';
import {blend} from './shape-keys.mjs';
import {movingProp} from './moving-prop.mjs';
import {identity,instances,unpack,snapshot} from './batch.mjs';

const shapes=new WeakMap(), resolved=new WeakMap(), contacts=new WeakMap();

function nameOf(ob) {
  const names=[];
  for (let o=ob;o;o=o.parent) if(o.name)names.unshift(o.name);
  return names.join('/')||'mesh '+ob.id;
}

function world(ob,i){
  const matrix=ob.matrixWorld.clone();
  if(ob.isInstancedMesh||ob.isBatchedMesh){
    const m=new T.Matrix4();
    ob.getMatrixAt(i,m);
    matrix.multiply(m);
  }
  return matrix;
}

const limits=new WeakMap();
function ranges(attr){
  const version=attr.data?.version??attr.version;
  const prior=limits.get(attr);
  if(!prior||prior.version!==version||prior.data!==attr.array){
    const box=new T.Box3().setFromBufferAttribute(attr);
    limits.set(attr,{version,data:attr.array,extent:[...box.min,...box.max]});
  }
  return limits.get(attr).extent;
}

function articulated(ob,id,keepPose){
  const g=ob.geometry;
  if(ob.isSkinnedMesh){
    const xyz=new Float32Array(g.attributes.position.count*3);
    const point=new T.Vector3(),box=new T.Box3();
    for(let i=0;i<xyz.length/3;i++){
      ob.getVertexPosition(i,point);
      point.toArray(xyz,i*3);
      box.expandByPoint(point);
    }
    return {box,points:()=>xyz};
  }
  const targets=g.morphAttributes.position;
  if(!targets?.length||!(ob.morphTargetInfluences||ob.morphTexture))return;
  let weights=ob.morphTargetInfluences;
  if(ob.morphTexture){
    weights=new Array(targets.length);
    ob.getMorphAt(id,{morphTargetInfluences:weights});
  }
  const mix=blend(weights,g.morphTargetsRelative);
  const attrs=[g.attributes.position,...targets];
  const bound=mix.box(attrs.map(ranges));
  const box=new T.Box3(new T.Vector3().fromArray(bound),new T.Vector3().fromArray(bound,3));
  const arrays=attrs.map(a=>keepPose?snapshot(a,components):components(a));
  return {box,points:()=>mix.points(arrays)};
}

// Cache each distinct part of a batch, even when a detail change
// switches which geometry occupies an instance.
const batches=new WeakMap();
function geometryAt(ob,i){
  const g=ob.geometry;
  if(!ob.isBatchedMesh)return g;
  const id=ob.getGeometryIdAt(i);
  const p=g.attributes.position;
  let batch=batches.get(g);
  if(!batch||batch.attr!==p||batch.version!==p.version||batch.index!==g.index||batch.elements!==g.index?.version){
    batch={attr:p,version:p.version,index:g.index,elements:g.index?.version,parts:new Map()};
    batches.set(g,batch);
  }
  if(!batch.parts.has(id)){
    const {xyz,faces}=unpack(components(p),g.index?.array,ob.getGeometryRangeAt(id));
    const part=new T.BufferGeometry();
    part.setAttribute('position',new T.BufferAttribute(xyz,3));
    if(faces)part.setIndex(new T.BufferAttribute(faces,1));
    batch.parts.set(id,part);
  }
  return batch.parts.get(id);
}

function obstacle(ob,i,matrix,keepPose,mounted) {
  const g=geometryAt(ob,i), attr=g.attributes.position;
  const posed=mounted??articulated(ob,i,keepPose)??movingProp(ob,i,ranges(attr));
  const version=posed??attr.data?.version??attr.version;
  const start=g.drawRange.start, end=Math.min(g.index?.count??attr.count,start+g.drawRange.count);
  const elements=g.index,elementVersion=elements?.version;
  const unchanged=prior=>prior?.geometry===g&&prior.start===start&&prior.end===end&&
    prior.elements===elements&&prior.elementVersion===elementVersion;
  const base=ranges(attr);
  const box=posed?.box??new T.Box3(new T.Vector3().fromArray(base),new T.Vector3().fromArray(base,3));
  box.applyMatrix4(matrix);
  const extent=[...box.min,...box.max];
  const instance=identity(ob,i);
  const key='solid '+ob.id+'#'+instance;
  // Replacing a position buffer starts again at version zero. Keep
  // topology for the sweep, but never reuse its previous world points.
  const data=attr.array;
  const samePose=prior=>unchanged(prior)&&prior.attr===attr&&prior.data===data&&
    prior.version===version&&prior.matrix.equals(matrix);
  const cached=resolved.get(ob)?.get(i);
  if(samePose(cached)) {
    return {key,extent,fixed:cached,resolve:()=>cached.item};
  }
  // A later call to update() can overwrite a streaming vertex buffer.
  const frozen=!posed&&keepPose?snapshot(attr,components):null;
  const indices=elements&&(keepPose?snapshot(elements):elements.array);
  return {key,extent,resolve(){
    let record=resolved.get(ob);
    if(!record)resolved.set(ob,record=new Map());
    const prev=record.get(i);
    if(samePose(prev))return prev.item;
    const layout={geometry:g,start,end,elements,elementVersion};
    if(!unchanged(shapes.get(g))){
      const faces=indices?indices.subarray(start,end):Uint32Array.from({length:end-start},(_,j)=>j+start);
      shapes.set(g,{...layout,shape:topology(faces)});
    }
    const item=surface(shapes.get(g).shape,worldPoints(posed?.points()??frozen??components(attr),matrix));
    if(mounted)item.wearer=mounted.wearer;
    item.filled=ob.userData.filled??(g.type==='BoxGeometry'&&ob.material.side===T.FrontSide);
    item.label=nameOf(ob)+(ob.isInstancedMesh||ob.isBatchedMesh?'#'+i:'');
    record.set(i,{...layout,attr,data,version,matrix,item});
    return item;
  }};
}

export async function inspect(scene,frame,only,palettes,history,{external=false}={}){
  const people=[];
  const skins=[],obstacles=[],mounts=[];
  const pressing=[],beds=new Map();
  const shoal=new Map();
  let count=0,checked=0;
  // In a macro shot the glass can be composited over an earlier
  // pass containing the hand. Test both layers together.
  for(const layer of scene.userData.contactLayers?.()??[scene]){
    layer.updateMatrixWorld(true);
    layer.traverseVisible(collect);
  }
  function collect(ob){
    if(ob.userData.contactSurface){
      if(!contacts.has(ob))contacts.set(ob,ob.userData.contactSurface());
      const body=contacts.get(ob);
      body.updateMatrix();
      obstacles.push(obstacle(body,0,ob.matrixWorld.clone().multiply(body.matrix),!!history));
    }
    if(!ob.isMesh||ob.userData.solid===false||!ob.geometry.attributes.position)return;
    const g=ob.geometry,skinned=ob.isSkinnedMesh&&ob.userData.contactRegions;
    const fish=isGlider(ob);
    const actor=fish||skinned||g.attributes.bones&&g.attributes.held;
    if(ob.material.visible===false||!g.drawRange.count||g.drawRange.start>=(g.index?.count??g.attributes.position.count))return;
    if(ob.parent?.userData.seating){
      if(ob.name==='MetaHuman body')people.push(ob.parent);
      return;
    }
    if(!actor&&ob.userData.solid!==true&&g.userData.solid!==true&&(ob.name==='lamps'||ob.material.isShaderMaterial&&!/Head$|Communicator|earpiece|Mug|cup|Table|Kite|Glass/.test(ob.name)))return;
    let posed;
    for(const i of instances(ob)){
      const matrix=world(ob,i);
      if (matrix.determinant()===0) continue;
      if(actor) {
        const instance=identity(ob,i);
        // A glider's fins and body have separate animated meshes.
        // Count one animal per group and instance across those parts.
        const root=fish?ob.parent:ob;
        const owner=nameOf(root)+'@'+root.id+'#'+instance;
        if(!fish||!shoal.has(owner)){
          count++;
          const selected=typeof only==='function'?only(ob,owner):!only||count<=only;
          if(fish)shoal.set(owner,selected);
          if(!selected)continue;
          checked++;
        }else if(!shoal.get(owner))continue;
        if(skinned)posed=()=>({parts:skinnedParts(ob),positions:articulated(ob,i).points()});
        else posed??=fish?gliders(ob):school(ob);
        const {parts,positions}=posed(i);
        const xyz=worldPoints(positions,matrix);
        const bed=ob.userData.pressing?.(frame.time);
        if(bed)pressing.push({owner,bed});
        for(const {part,shape,seam,flank} of parts){
          const label=owner+' '+(fish?ob.name+(seam?' hinge':''):part);
          try{
            skins.push({...surface(shape,xyz),part,owner,skin:ob,label,limb:fish||part!=='trunk',fullBody:true,external,seam,flank});
          }catch(error){
            throw Error(label+' at '+frame.time+'s: '+error.message);
          }
        }
      } else if(ob.material.userData?.contactMount){
        mounts.push({ob,i,matrix,...ob.material.userData.contactMount()});
      } else {
        const solid=obstacle(ob,i,matrix,!!history);
        if(ob.userData.pressureSurface)beds.set(ob,solid);
        obstacles.push(solid);
      }
    }
  }
  for(const {owner,bed} of pressing){
    const target=beds.get(bed)?.resolve();
    if(!target)throw Error('Missing pressure surface for '+owner+' at '+frame.time);
    for(const side of ['L','R']){
      const hand=skins.filter(s=>s.owner===owner&&s.part.startsWith(side)&&/digit|palm/.test(s.part));
      if(!reachesBed(hand,target,.005))throw Error(owner+' '+side+' hand more than 5 mm above sand at '+frame.time);
    }
  }
  for(const {ob,i,matrix,pose} of wornParts(mounts)){
    obstacles.push(obstacle(ob,i,matrix,!!history,pose));
  }
  for(const clothes of people){
    const owner=crewOwner(clothes);
    if(typeof only==='function'&&!only(clothes,owner))continue;
    const parts=await crew(clothes,frame,palettes,owner);
    checked++;
    skins.push(...parts);
  }
  return {count:count+people.length,checked:checked,parts:skins.length,solids:obstacles.length,
    hits:history?history.sample(skins,obstacles):examine(skins,obstacles)};
}
