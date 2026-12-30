// A short diffusion walk in millimetres along the mesh. The cached stencil
// uses the rest metric while the field it transports follows the moving skin.
// An incident cosine is linear in the surface normal away from the terminator.
// Keeping the mean length gives a measure of the curve across the footprint.
import * as T from '/three/three.module.js';

function neighbours(count,tri){
  const rings=Array.from({length:count},()=>new Set());
  for(let i=0;i<tri.length;i+=3){
    const a=tri[i],b=tri[i+1],c=tri[i+2];
    rings[a].add(c).add(b);
    rings[b].add(a).add(c);
    rings[c].add(a).add(b);
  }
  return rings;
}

function stencil(rest,count,triangles){
  const rings=neighbours(count,triangles);
  const length=rings.reduce((sum,ring)=>sum+ring.size+1,0);
  const offset=new Uint32Array(count+1),index=new Uint32Array(length);
  const weight=new Float32Array(length);
  let tap=0;
  for(let i=0;i<count;i++){
    const a=3*i;
    let total=0,r2=0;
    for(const j of rings[i]){
      const b=3*j;
      const x=rest[b]-rest[a],y=rest[b+1]-rest[a+1],z=rest[b+2]-rest[a+2];
      const d2=1e6*(x*x+y*y+z*z);
      const g=Math.exp(-.076*d2);
      index[tap]=b;
      weight[tap++]=g;
      total+=g;
      r2+=g*d2;
    }
    // Limit the radius at sparse triangles on the cheeks and neck. At
    // densely sampled lips a pass crosses at most a single edge.
    const alpha=Math.min(.84,2.9*total/Math.max(.00001,r2));
    if(total>0)for(let j=offset[i];j<tap;j++)weight[j]*=alpha/total;
    index[tap]=a;
    weight[tap++]=1-alpha;
    offset[i+1]=tap;
  }
  return function pass(source,dest){
    let k=0;
    for(let i=0;i<count;i++){
      const end=offset[i+1];
      let x=0,y=0,z=0;
      for(let j=offset[i];j<end;j++){
        const p=index[j],w=weight[j];
        x+=w*source[p];y+=w*source[p+1];z+=w*source[p+2];
      }
      dest[k++]=x;dest[k++]=y;dest[k++]=z;
    }
  };
}

export function scattering(geometry,skin,firstTooth){
  const {rest,normal}=geometry.attributes;
  const move=stencil(rest.array,firstTooth,skin);
  const layer=new T.BufferAttribute(new Float32Array(rest.array.length),3);
  geometry.setAttribute('skinSpan',layer.setUsage(T.DynamicDrawUsage));
  const temp=new Float32Array(3*firstTooth);
  return ()=>{
    move(normal.array,temp);
    move(temp,layer.array);
    move(layer.array,temp);
    move(temp,layer.array);
    layer.needsUpdate=true;
  };
}
