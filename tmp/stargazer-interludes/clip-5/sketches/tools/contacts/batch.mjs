// A renderer can pack any number of distinct instrument parts into
// the same vertex and index buffers. Reserved space is not geometry.
export function unpack(positions,indices,{vertexStart,vertexCount,indexStart,indexCount}){
  const end=vertexStart+vertexCount;
  if(vertexStart<0||end*3>positions.length)throw Error('Invalid part in vertex buffer');
  const xyz=positions.slice(3*vertexStart,3*end);
  if(!indices)return {xyz};
  if(indexStart<0||indexStart+indexCount>indices.length)throw Error('Invalid part in index buffer');
  const faces=new Uint32Array(indexCount);
  for(let i=0;i<indexCount;i++){
    const id=indices[indexStart+i];
    if(id<vertexStart||id>=end)throw Error('Triangle outside its batch member');
    faces[i]=id-vertexStart;
  }
  return {xyz,faces};
}

// A visible prop may first become reachable on its second frame. Keep
// the first frame even for static buffer usage and version zero, since
// the artist can update that same buffer on the following frame. All
// instances sharing a geometry need only one copy per buffer version.
const frames=new WeakMap();
export function snapshot(attribute,read){
  const version=attribute.data?.version??attribute.version;
  const saved=frames.get(attribute);
  if(saved&&saved.version===version&&saved.source===attribute.array)return saved.values;
  const data=read?read(attribute):attribute.array;
  const values=data.buffer===attribute.array.buffer?data.slice():data;
  frames.set(attribute,{source:attribute.array,version,values});
  return values;
}

// A draw slot is only an identity when it isn't being reused for
// another object. Keep static anchors in parent coordinates so a moving
// ship can still carry its ribs across the room.
export function identity(mesh,slot){
  const tag=mesh.userData.instanceKeys?.[slot]??mesh.userData.instanceKey?.(slot);
  if(tag!=null)return tag;
  if(!mesh.userData.fixedInstances)return slot;
  return 'anchor '+mesh.instanceMatrix.array.subarray(16*slot,16*slot+16).join(',');
}

// instanceCount is the number of active instances. Their IDs can have
// holes after deleteInstance(). Three rejects queries for a retired ID.
export function* instances(mesh){
  if(!mesh.isBatchedMesh){
    const count=mesh.isInstancedMesh?mesh.count:1;
    for(let i=0;i<count;i++)yield i;
    return;
  }
  let remaining=mesh.instanceCount;
  for(let i=0;remaining&&i<mesh.maxInstanceCount;i++){
    let visible;
    try{visible=mesh.getVisibleAt(i);}
    catch(error){
      if(!error.message.includes('Invalid instanceId'))throw error;
      continue;
    }
    remaining--;
    if(visible)yield i;
  }
  if(remaining)throw Error('Missing batch members');
}
