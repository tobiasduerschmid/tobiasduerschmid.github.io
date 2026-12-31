// Keep exact source corners, including their high-precision foil normals, in the player mesh.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { MeshoptSimplifier } from '../../../../borrowed/clip-4/node_modules/three/examples/jsm/libs/meshopt_simplifier.module.js';

const folder=process.argv[2];
const source=readFileSync(join(folder,'crossing.bin'));
const manifest=JSON.parse(readFileSync(join(folder,'crossing.json')));
const types={float32:Float32Array,uint32:Uint32Array,uint16:Uint16Array,int8:Int8Array,uint8:Uint8Array};
const read=({type,offset,count,size=1})=>new types[type](source.buffer,source.byteOffset+offset,count*size);
const output=[];
let length=0;

function append(values) {
  const offset=length;
  const bytes=Buffer.from(values.buffer,values.byteOffset,values.byteLength);
  const padding=(4-bytes.length%4)%4;
  output.push(bytes,Buffer.alloc(padding));
  length+=bytes.length+padding;
  return offset;
}

// Error in metres. The traveller approaches the right hem to within about 80 m.
function tolerance(name,group) {
  if(group.squadron)return 4.5;
  if(name==='Four lenticular booms')return 0;
  if(['window1','root1','bay1'].includes(name))return .042;
  if(name==='far1')return .025;
  // A few metres off the glass, even the fruit and lamp cages are distinct.
  if(group.material==='Life aboard')return .006;
  if(['Deposited aluminium','Splice foil','Reinforcement tape'].includes(group.material))return .045;
  return .028;
}

function decimate(mesh,group) {
  const {position,normal}=mesh.attributes;
  const points=read(position), narrow=read(normal);
  const normals=Float32Array.from({length:position.count*3},(_,i)=>narrow[4*Math.floor(i/3)+i%3]/127);
  const original=new Uint32Array(read(mesh.index));
  const error=tolerance(mesh.name,group);
  if(!error)return original;
  const [kept]=MeshoptSimplifier.simplifyWithAttributes(
    original,points,3,normals,3,[.004,.004,.004],new Uint8Array(position.count),
    0,error,['ErrorAbsolute','Prune']);
  return kept.length ? kept : original;
}

function reindex(indices) {
  const [newIndex,count]=MeshoptSimplifier.compactMesh(indices);
  const oldIndex=new Uint32Array(count);
  newIndex.forEach((slot,sourceIndex)=>{if(slot!==0xffffffff)oldIndex[slot]=sourceIndex;});
  return oldIndex;
}

function compact(mesh,id) {
  const indices=decimate(mesh,manifest.layout[mesh.name]);
  const oldIndex=reindex(indices);
  writeFileSync(join(folder,'vertices-'+id+'.bin'),Buffer.from(oldIndex.buffer));
  for (const part of Object.values(mesh.attributes)) {
    const values=read(part), pixels=new types[part.type](oldIndex.length*part.size);
    for(let i=0;i<oldIndex.length;i++) {
      const from=oldIndex[i]*part.size;
      for(let j=0;j<part.size;j++)pixels[i*part.size+j]=values[from+j];
    }
    part.count=oldIndex.length;
    part.offset=append(pixels);
  }
  const kind=oldIndex.length<65536?'uint16':'uint32';
  mesh.vertices=oldIndex.length;
  mesh.triangles=indices.length/3;
  mesh.index={type:kind,offset:append(new types[kind](indices)),count:indices.length};
}

await MeshoptSimplifier.ready;
manifest.meshes.forEach(compact);
writeFileSync(join(folder,'crossing-live.bin'),Buffer.concat(output));
writeFileSync(join(folder,'crossing-live.json'),JSON.stringify(manifest));
