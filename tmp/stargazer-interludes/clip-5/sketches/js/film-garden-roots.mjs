// Fit the open rim of each stalk below the sculpted sand and tint just the
// sand it covers. The plants, their shape keys and the shared floor stay intact.
import * as T from '/three/three.module.js';

const grids=new WeakMap(), collars=new WeakMap(), beds=new WeakMap();

function interval(axis,x){
  let lo=0,hi=axis.length-1;
  while(hi-lo>1){
    const mid=(lo+hi)>>1;
    if(axis[mid]<=x)lo=mid;
    else hi=mid;
  }
  return lo;
}

// Blender's grid is finer on the path. Reconstruct its two uneven axes
// from the actual vertices once, preserving the diagonal of every quad.
function sandGrid({attributes:{position},index}){
  const xValues=new Set(),zValues=new Set();
  for(let i=0;i<position.count;i++){
    xValues.add(position.getX(i));
    zValues.add(position.getZ(i));
  }
  const x=[...xValues].sort((a,b)=>a-b),z=[...zValues].sort((a,b)=>a-b);
  const u=new Map(x.map((p,i)=>[p,i])),v=new Map(z.map((p,i)=>[p,i]));
  const row=z.length,offset=new Uint32Array(position.count);
  const vertex=new Uint32Array(position.count),diagonal=new Uint8Array(position.count);
  for(let i=0;i<position.count;i++){
    const cell=u.get(position.getX(i))*row+v.get(position.getZ(i));
    vertex[cell]=i;
    offset[i]=cell;
  }
  for(let i=0;i<index.count;i+=3){
    const a=offset[index.getX(i)],b=offset[index.getX(i+1)],c=offset[index.getX(i+2)];
    const low=Math.min(a,b,c);
    if(Math.max(a,b,c)-low===row+1)diagonal[low]=1;
  }
  const height=k=>position.getY(vertex[k]);
  function surface(px,pz){
    const i=interval(x,px),j=interval(z,pz),k=i*row+j;
    const a=(px-x[i])/(x[i+1]-x[i]),b=(pz-z[j])/(z[j+1]-z[j]);
    const sw=height(k),se=height(k+row),nw=height(k+1),ne=height(k+row+1);
    if(diagonal[k])return b<a ? (1-a)*sw+(a-b)*se+b*ne : (1-b)*sw+(b-a)*nw+a*ne;
    return a+b<1 ? (1-a-b)*sw+a*se+b*nw : (1-b)*se+(1-a)*nw+(a+b-1)*ne;
  }
  function shade(wash,px,pz,radius,amount){
    const x0=interval(x,px-radius),z0=interval(z,pz-radius);
    for(let i=x0;i<x.length&&x[i]<=px+radius;i++){
      const dx=(x[i]-px)/radius;
      for(let j=z0;j<row&&z[j]<=pz+radius;j++){
        const dz=(z[j]-pz)/radius, falloff=1-dx*dx-dz*dz;
        if(falloff<=0)continue;
        const k=vertex[i*row+j];
        wash[k]=Math.max(wash[k],amount*falloff*falloff);
      }
    }
  }
  return {surface,shade};
}

function collar({attributes:{position,uv,tissue}}){
  const rim=[],samples=[];
  for(let i=0;i<position.count;i++){
    if(position.getY(i)<0&&uv.getX(i)===0&&tissue.getY(i)>.95)rim.push(i);
  }
  rim.sort((a,b)=>uv.getY(a)-uv.getY(b));
  // Far plants have as few as four sides. The middle of a long edge can
  // bridge a sand ripple even when both corners are already submerged.
  for(const [i,n] of rim.entries()){
    const a=new T.Vector3().fromBufferAttribute(position,n);
    const b=new T.Vector3().fromBufferAttribute(position,rim[(i+1)%rim.length]);
    const count=Math.ceil(a.distanceTo(b)/.014);
    for(let j=0;j<count;j++)samples.push(a.clone().lerp(b,j/count));
  }
  return samples;
}

function eachPose(mesh,apply){
  if(!mesh.isInstancedMesh){
    mesh.updateMatrix();
    apply(mesh.matrix,0);
    return;
  }
  const pose=new T.Matrix4();
  for(let i=0;i<mesh.count;i++){
    mesh.getMatrixAt(i,pose);
    apply(pose,i);
  }
}

const contacts={
  'Moon silk':[.344,.37],
  'Ribbon wrack':[.166,.23],
  'Spiral shell':[1.04,.24]
};

// Broken shade from the canopy falls across the camera side of the bed.
// Bake the penumbra into this layout's cached sand colours in plant space.
const openings=new Map([
  [35,{centre:3.5,strength:.72}],
  [36,{centre:0,strength:.9}],
  [38,{centre:0,strength:1}],
  [44,{centre:-.38,strength:.67}],
  [66,{centre:-1,strength:.38}]
]);

function canopyShade(layout,position,colours,stride){
  const opening=openings.get(layout);
  if(!opening)return;
  const {centre,strength}=opening;
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),z=position.getZ(i);
    const edge=z-centre+.22*Math.sin(1.8*x+.34*z)+.085*Math.sin(4.9*x-2.7*z);
    const shade=strength*(.97*T.MathUtils.smootherstep(edge,.08,1.84)+
      .73*(1-T.MathUtils.smootherstep(edge,-3,-.65)));
    const k=i*stride;
    colours[k]=Math.round(colours[k]*(1-.92*shade));
    colours[k+1]=Math.round(colours[k+1]*(1-.12*strength-.65*shade));
    colours[k+2]=Math.round(colours[k+2]*(1-.44*shade));
  }
}

function planting(root,sand){
  const original=sand.geometry;
  if(!grids.has(original))grids.set(original,sandGrid(original));
  const grid=grids.get(original),probe=new T.Vector3();
  // Only the colour buffer belongs to this layout. All other attributes
  // continue to use the Blender package shared by the three visits.
  const shape=new T.BufferGeometry().setIndex(original.index);
  shape.name=original.name;
  shape.userData={...original.userData};
  for(const [key,buffer] of Object.entries(original.attributes)){
    shape.setAttribute(key,key==='color'?buffer.clone():buffer);
  }
  sand.geometry=shape;
  const swatches=new Map();
  let current;

  function settle(geometry,pose,{moving=false}={}){
    if(!collars.has(geometry))collars.set(geometry,collar(geometry));
    // A tilting flare of radius 14 cm needs another centimetre at full scale.
    const margin=.0022+(moving?.011*pose.getMaxScaleOnAxis():0);
    let depth=0;
    for(const sample of collars.get(geometry)){
      probe.copy(sample).applyMatrix4(pose).sub(sand.position);
      depth=Math.max(depth,probe.y+margin-grid.surface(probe.x,probe.z));
    }
    pose.elements[13]-=depth;
  }

  function plant(mesh,options){
    eachPose(mesh,(pose,i)=>{
      settle(mesh.geometry,pose,options);
      if(mesh.isInstancedMesh)mesh.setMatrixAt(i,pose);
      else mesh.position.setFromMatrixPosition(pose);
    });
    if(mesh.isInstancedMesh)mesh.instanceMatrix.needsUpdate=true;
  }

  function colourBed(layout){
    const source=original.attributes.color;
    const wash=new Float32Array(source.count);
    root.traverseVisible(mesh=>{
      const profile=contacts[mesh.material?.name];
      if(!profile)return;
      eachPose(mesh,pose=>{
        probe.setFromMatrixPosition(pose).sub(sand.position);
        const size=Math.round(pose.getMaxScaleOnAxis()*1000)/1000;
        grid.shade(wash,probe.x,probe.z,profile[0]*size,profile[1]);
      });
    });
    const colours=source.array.slice();
    for(let i=0;i<wash.length;i++)if(wash[i]>0){
      const k=i*source.itemSize;
      for(let c=0;c<3;c++)colours[k+c]=Math.round(colours[k+c]*(1-wash[i]));
    }
    canopyShade(layout,shape.attributes.position,colours,source.itemSize);
    return colours;
  }

  function show(layout){
    if(current===layout)return;
    if(!swatches.has(layout))swatches.set(layout,colourBed(layout));
    shape.attributes.color.array.set(swatches.get(layout));
    shape.attributes.color.needsUpdate=true;
    current=layout;
  }
  /** Height of the sand at a place of the world. */
  const height=(x,z)=>grid.surface(x-sand.position.x,z-sand.position.z)+sand.position.y;
  return {settle,plant,show,height};
}

export function gardenBed(group){
  for(let root=group;root;root=root.parent){
    if(beds.has(root))return beds.get(root);
    const sand=root.children.find(part=>part.name==='Garden | Sand');
    if(!sand)continue;
    const bed=planting(root,sand);
    beds.set(root,bed);
    return bed;
  }
  throw Error('The garden plants need their sand mesh');
}
