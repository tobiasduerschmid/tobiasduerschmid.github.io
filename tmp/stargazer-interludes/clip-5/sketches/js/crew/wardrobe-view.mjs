// Some singles see only a cuff or the edge of a shoulder from another seat.
// Use a conservative bound for each moving part before doing full skinning.
import * as T from '/three/three.module.js';

const tolerance=.0001;
const padding=.006;

function bounds(mesh,row,bytes){
  const ids=new Uint16Array(bytes,...row.index);
  const rest=new Float32Array(bytes,...row.rest);
  const joints=new Uint8Array(bytes,...row.joints);
  const weights=new Float32Array(bytes,...row.weights);
  const offsets=new Uint32Array(bytes,...row.offsets);
  const positions=mesh.geometry.attributes.position;
  const moved=new Uint8Array(positions.count);
  const point=new T.Vector3(),boxes=new Map(),fixed=new T.Box3();
  for(let i=0;i<ids.length;i++){
    moved[ids[i]]=1;
    point.fromArray(rest,i*3);
    let total=0;
    for(let j=offsets[i];j<offsets[i+1];j++){
      if(!(weights[j]>=0))return null;
      total+=weights[j];
      const bone=joints[j];
      if(!boxes.has(bone))boxes.set(bone,new T.Box3());
      boxes.get(bone).expandByPoint(point);
    }
    if(Math.abs(total-1)>tolerance)return null;
  }
  for(let i=0;i<positions.count;i++){
    if(!moved[i])fixed.expandByPoint(point.fromBufferAttribute(positions,i));
  }
  // Collar displacements are signed 16-bit micrometres applied in bind
  // coordinates before skinning. Include both extremes of every correction.
  if(mesh.userData.fold)for(const box of boxes.values())box.expandByScalar(.032768);
  return {fixed,boxes};
}

function reveal(item){
  if(!item.hidden)return;
  item.mesh.visible=true;
  item.hidden=false;
}

export function wardrobeView(actor,camera,rows,bytes,pieces){
  const items=rows.map((row,i)=>{
    const mesh=actor.clothes.getObjectByName(row.name);
    return {mesh,piece:pieces[i],region:bounds(mesh,row,bytes),dirty:true,hidden:false};
  });
  const view=new T.Matrix4(),local=new T.Matrix4(),joint=new T.Matrix4();
  const frustum=new T.Frustum(),envelope=new T.Box3(),part=new T.Box3();

  function outside({mesh,region},palette){
    if(!region||mesh.castShadow)return false;
    mesh.updateWorldMatrix(true,false);
    frustum.setFromProjectionMatrix(local.multiplyMatrices(view,mesh.matrixWorld));
    envelope.copy(region.fixed);
    for(const [bone,box] of region.boxes){
      const k=12*bone;
      if(k+11>=palette.length)return false;
      joint.set(
        palette[k],palette[k+1],palette[k+2],palette[k+3],
        palette[k+4],palette[k+5],palette[k+6],palette[k+7],
        palette[k+8],palette[k+9],palette[k+10],palette[k+11],
        0,0,0,1
      );
      envelope.union(part.copy(box).applyMatrix4(joint));
    }
    // A skinned point lies inside the convex hull of its joint transforms.
    // Include weight rounding and a little room at the edge of the lens.
    const size=Math.max(envelope.min.length(),envelope.max.length());
    envelope.expandByScalar(padding+size*tolerance);
    return !frustum.intersectsBox(envelope);
  }

  return {
    update(palette,changed){
      // Visible heads can receive shadows from hands outside the image.
      // Only consider wearers whose whole head pass is already disabled.
      const check=actor.skull?.visible===false;
      if(check)view.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
      for(const item of items){
        item.dirty ||= changed;
        if(check&&(item.mesh.visible||item.hidden)&&outside(item,palette)){
          item.hidden=true;
          item.mesh.visible=false;
          continue;
        }
        reveal(item);
        if(!item.dirty)continue;
        item.piece.deform(palette);
        item.dirty=false;
      }
    },
    // The standing take replaces these same meshes. Release visibility
    // before the hand-off, even if the last seated sample was a hold.
    restore(){
      for(const item of items){
        reveal(item);
        item.dirty=true;
      }
    }
  };
}
