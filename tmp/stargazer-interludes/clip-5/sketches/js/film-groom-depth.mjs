// How much hair lies between a point of the groom and the far distance, in
// each of the six directions of the head's own axes. The fibre shader reads
// it to dim a lamp by the hair its light has to cross on the way in, so a
// fixture behind a knot of hair reaches the outer fibres and nothing inside.
//
// The baked opening of the packets (the `window` word) sees 18 mm around a
// point: locks and curls. This field sees the whole groom, at 4 mm.
import * as T from '/three/three.module.js';
import {DEPTH_SCALE,RADIUS_SCALE} from './film-groom-light.mjs';

const PITCH=.004;      // metres per cell

// Hair area per volume (1/m): the optical depth of a metre of this hair for
// light that crosses the fibres. Each sample of a strand stands for the
// piece of ribbon up to the next sample.
function density(meshes,lower,size){
  const [nx,ny,nz]=size;
  const grid=new Float32Array(nx*ny*nz);
  const volume=PITCH**3;
  for(const mesh of meshes){
    const p=mesh.geometry.getAttribute('position').array;
    const r=mesh.geometry.getAttribute('signedRadius').array;
    const m=mesh.userData.samples;
    const count=p.length/6;
    for(let k=0;k<count;k++){
      const a=6*k;
      const x=.5*(p[a]+p[a+3]),y=.5*(p[a+1]+p[a+4]),z=.5*(p[a+2]+p[a+5]);
      let length=0;
      if(k%m!==m-1){
        const b=a+6;
        length=Math.hypot(.5*(p[b]+p[b+3])-x,.5*(p[b+1]+p[b+4])-y,.5*(p[b+2]+p[b+5])-z);
      }
      const width=2*Math.abs(r[2*k])/32767*RADIUS_SCALE;
      const i=Math.floor((x-lower.x)/PITCH),j=Math.floor((y-lower.y)/PITCH),l=Math.floor((z-lower.z)/PITCH);
      if(i<0||j<0||l<0||i>=nx||j>=ny||l>=nz)continue;
      grid[i+nx*(j+ny*l)]+=length*width/volume;
    }
  }
  return grid;
}

// One pass of a 1-2-1 filter along each axis: a strand is not known to a
// cell's exactness, and the shader reads between cells anyway.
function soften(grid,[nx,ny,nz]){
  const steps=[1,nx,nx*ny],counts=[nx,ny,nz];
  const out=new Float32Array(grid.length);
  let from=grid,to=out;
  for(let axis=0;axis<3;axis++){
    const step=steps[axis],n=counts[axis];
    for(let c=0;c<from.length;c++){
      const along=Math.floor(c/step)%n;
      const before=along?from[c-step]:from[c],after=along<n-1?from[c+step]:from[c];
      to[c]=.25*before+.5*from[c]+.25*after;
    }
    [from,to]=[to,from];
  }
  return from;
}

// Depth of hair from each cell to the far distance along one axis, without
// the cell itself.
function sweep(grid,[nx,ny,nz],axis,forward){
  const step=[1,nx,nx*ny][axis],n=[nx,ny,nz][axis];
  const depth=new Float32Array(grid.length);
  const position=c=>Math.floor(c/step)%n;
  if(forward){
    for(let c=grid.length-1;c>=0;c--)if(position(c)<n-1)depth[c]=depth[c+step]+grid[c+step]*PITCH;
  }else{
    for(let c=0;c<grid.length;c++)if(position(c)>0)depth[c]=depth[c-step]+grid[c-step]*PITCH;
  }
  return depth;
}

// Six depths say little about a slanting ray: along a layer of hair the
// depth is huge although the layer's open side is a hair's breadth away.
// So keep what the six have in common. Near a point the groom is a slab:
// `out` is the direction to its open side, `above` the depth of hair over
// the point that way, `below` the depth through the body the other way.
// A ray at an angle to `out` crosses above/cos of hair.
export function hairDepth(meshes){
  const box=new T.Box3();
  for(const mesh of meshes){
    mesh.geometry.computeBoundingBox();
    box.union(mesh.geometry.boundingBox);
  }
  box.expandByScalar(3*PITCH);
  const extent=box.getSize(new T.Vector3());
  const size=[extent.x,extent.y,extent.z].map(e=>Math.min(128,Math.ceil(e/PITCH)));
  const grid=soften(density(meshes,box.min,size),size);
  const plus=[0,1,2].map(axis=>sweep(grid,size,axis,true));
  const minus=[0,1,2].map(axis=>sweep(grid,size,axis,false));
  const slab=new Uint8Array(4*grid.length),body=new Uint8Array(4*grid.length);
  const out=[0,0,0];
  for(let c=0;c<grid.length;c++){
    for(let a=0;a<3;a++)out[a]=Math.exp(-plus[a][c])-Math.exp(-minus[a][c]);
    const length=Math.hypot(...out);
    let above=0,below=0;
    if(length>1e-4){
      for(let a=0;a<3;a++){
        const n=out[a]/length,w=n*n;
        above+=w*Math.exp(-(n>0?plus:minus)[a][c]);
        below+=w*Math.exp(-(n>0?minus:plus)[a][c]);
        slab[4*c+a]=Math.round(127.5+127.5*n);
      }
    }else{
      // Open or shut alike on every side: no slab, one mean depth.
      for(let a=0;a<3;a++){
        above+=(Math.exp(-plus[a][c])+Math.exp(-minus[a][c]))/6;
        slab[4*c+a]=128;
      }
      below=above;
    }
    // A byte is exp(-depth/DEPTH_SCALE); above and below are transmittances.
    slab[4*c+3]=Math.round(255*Math.pow(above,1/DEPTH_SCALE));
    body[4*c]=body[4*c+1]=body[4*c+2]=body[4*c+3]=Math.round(255*Math.pow(Math.max(below,1e-9),1/DEPTH_SCALE));
  }
  const fields=[slab,body].map(bytes=>{
    const texture=new T.Data3DTexture(bytes,...size);
    texture.format=T.RGBAFormat;
    texture.minFilter=texture.magFilter=T.LinearFilter;
    texture.wrapS=texture.wrapT=texture.wrapR=T.ClampToEdgeWrapping;
    texture.unpackAlignment=1;
    texture.needsUpdate=true;
    return texture;
  });
  return {slab:fields[0],body:fields[1],lower:box.min.clone(),
    perMetre:new T.Vector3(1/(size[0]*PITCH),1/(size[1]*PITCH),1/(size[2]*PITCH))};
}
