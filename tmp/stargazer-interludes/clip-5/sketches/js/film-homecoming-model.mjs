// One set of coordinates in metres for Blender, the live lens and master.
import * as T from '/three/three.module.js';
function mergeGeometries(parts){
  const total=parts.reduce((n,p)=>n+p.attributes.position.count,0);
  const position=new Float32Array(total*3),normal=new Int8Array(total*3);
  const faces=new Uint32Array(parts.reduce((n,p)=>n+p.index.count,0));
  let base=0,j=0;
  for(const source of parts){
    position.set(source.attributes.position.array,base*3);
    normal.set(source.attributes.normal.array,base*3);
    for(const index of source.index.array)faces[j++]=index+base;
    base+=source.attributes.position.count;
  }
  const shape=new T.BufferGeometry();
  shape.setAttribute('position',new T.BufferAttribute(position,3));
  shape.setAttribute('normal',new T.BufferAttribute(normal,3,true));
  shape.setIndex(new T.BufferAttribute(faces,1));
  return shape;
}

export const base='/assets/clip5/homecoming/';

async function get(name){
  const reply=await fetch(base+name);
  if(!reply.ok)throw Error(name+' unavailable, status '+reply.status);
  return reply;
}

async function read(name,compressed){
  const [about,answer]=await Promise.all([get(name+'.json').then(r=>r.json()),get(name+'.bin')]);
  const data=compressed?new Response(answer.body.pipeThrough(new DecompressionStream('gzip'))):answer;
  return {about,data:await data.arrayBuffer()};
}

export async function vessel(name){
  const {about,data}=await read(name,true);
  const meshes=about.meshes.map(part=>{
    const geometry=new T.BufferGeometry();
    const values=new Float32Array(data,...part.points);
    const record=new T.InterleavedBuffer(values,about.stride);
    function bind(title,count,offset){
      geometry.setAttribute(title,new T.InterleavedBufferAttribute(record,count,offset));
    }
    bind('position',3,0);
    bind('normal',3,3);
    bind('uv',2,6);
    bind('work',2,8);
    geometry.setIndex(new T.BufferAttribute(new Uint32Array(data,...part.faces),1));
    geometry.computeBoundingSphere();
    return {...part,geometry};
  });
  return {about,meshes};
}

// Hundreds of separate, editable bevels and collars in Blender need only
// one draw per coating in a bay. Keep their precise corner normals.
export async function cradle(asset='cradle'){
  const {about,data}=await read(asset,false);
  const coats={},types={int8:Int8Array,float32:Float32Array,uint16:Uint16Array,uint32:Uint32Array};
  for(const section of Object.values(about.groups))Object.assign(coats,section);
  const stock=new Map();
  for(const piece of about.meshes){
    const name=coats[piece.name],mesh=new T.BufferGeometry();
    const get=spec=>new types[spec.type](data,spec.offset,spec.count*(spec.size??1));
    const {position,normal}=piece.attributes;
    mesh.setAttribute('position',new T.BufferAttribute(get(position),3));
    const raw=get(normal),vectors=new Int8Array(3*normal.count);
    for(let i=0;i<normal.count;i++)vectors.set(raw.subarray(i*4,i*4+3),i*3);
    mesh.setAttribute('normal',new T.BufferAttribute(vectors,3,true));
    mesh.setIndex(new T.BufferAttribute(get(piece.index),1));
    if(!stock.has(name))stock.set(name,[]);
    stock.get(name).push(mesh);
  }
  return {about,parts:[...stock].map(([name,parts])=>({
    name,geometry:mergeGeometries(parts),...about.finishes[name]
  }))};
}
