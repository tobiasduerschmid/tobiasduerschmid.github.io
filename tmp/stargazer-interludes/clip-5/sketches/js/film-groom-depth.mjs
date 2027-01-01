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
const FINE=.002;       // and of the field that each lamp's way is followed through

// How many hairs lie between a point of the groom and each lamp: the opacity a deep opacity map keeps per lamp (Yuksel & Keyser 2008), read here
// from one field for all lamps, as Unreal reads its voxels. The field is hair area per volume at 2 mm, so a sum along the way to the lamp is a
// number of hairs. Steps grow with the distance and read coarser levels: near the point single locks count, farther off only the mass.
// It runs per point of a strand, not per point of the picture.
const STEPS=[.003,.0045,.0065,.009,.012,.016,.021,.028,.037,.05,.085,.13];      // ends of the steps, metres; the first is what the hair's own lock hides from itself
export const hairsOnTheWay=`
  uniform mediump sampler3D hairField;
  uniform vec3 fieldLower,fieldPerMetre;
  float hairsOnTheWay(vec3 from,vec3 way){
    float hairs=0.;
    ${STEPS.slice(1).map((end,k)=>{
      const begin=STEPS[k],length=end-begin,level=Math.max(0,Math.log2(length/FINE)-2);
      return `hairs+=${length.toFixed(5)}*textureLod(hairField,(from+way*${(.5*(begin+end)).toFixed(5)}-fieldLower)*fieldPerMetre,${level.toFixed(2)}).r;`;
    }).join('\n    ')}
    return hairs*.785;       // a way crosses hairs of every direction: the mean sine of the angle between them is pi/4
  }`;

/** Hair area per volume (1/m) on a grid of 2 mm, with its coarser levels. */
export function hairField(meshes){
  const box=new T.Box3();
  for(const mesh of meshes){mesh.geometry.computeBoundingBox();box.union(mesh.geometry.boundingBox);}
  box.expandByScalar(8*FINE);
  const extent=box.getSize(new T.Vector3()),[nx,ny,nz]=[extent.x,extent.y,extent.z].map(e=>8*Math.ceil(e/FINE/8)),sum=new Float32Array(nx*ny*nz);
  const {x:x0,y:y0,z:z0}=box.min,each=2/32767*RADIUS_SCALE/FINE**3;
  for(const mesh of meshes){
    const p=mesh.geometry.getAttribute('position').array,r=mesh.geometry.getAttribute('signedRadius').array,m=mesh.userData.samples,count=p.length/6;
    for(let k=0;k<count;k++){
      if(k%m===m-1)continue;
      const a=6*k,x=.5*(p[a]+p[a+3]),y=.5*(p[a+1]+p[a+4]),z=.5*(p[a+2]+p[a+5]);
      const u=.5*(p[a+6]+p[a+9])-x,v=.5*(p[a+7]+p[a+10])-y,w=.5*(p[a+8]+p[a+11])-z,length=Math.sqrt(u*u+v*v+w*w);
      const pieces=Math.ceil(length/FINE),part=Math.abs(r[2*k])*each*length/pieces;
      for(let q=0;q<pieces;q++){
        const t=(q+.5)/pieces;
        sum[((x+u*t-x0)/FINE|0)+nx*(((y+v*t-y0)/FINE|0)+ny*((z+w*t-z0)/FINE|0))]+=part;
      }
    }
  }
  const half=new Uint16Array(sum.length);
  for(let c=0;c<sum.length;c++)if(sum[c])half[c]=T.DataUtils.toHalfFloat(Math.min(6e4,sum[c]));
  const texture=new T.Data3DTexture(half,nx,ny,nz);
  texture.format=T.RedFormat;
  texture.type=T.HalfFloatType;
  texture.minFilter=T.LinearMipmapLinearFilter;
  texture.magFilter=T.LinearFilter;
  texture.wrapS=texture.wrapT=texture.wrapR=T.ClampToEdgeWrapping;
  texture.generateMipmaps=true;
  texture.needsUpdate=true;
  // Head: the skin of the face at rest (crew/surface.mjs). Its inside is filled, so a lamp behind the head has the head to cross and not
  // only hair. Each row of cells from ear to ear is full between its outermost skin points, a little inside them. The ears
  // stand off the head: only their own cells are filled.
  function fillHead(head,lowest){
    const {rest,pinna}=head.geometry.attributes,index=head.geometry.index.array,left=new Float32Array(ny*nz).fill(1e3),right=new Float32Array(ny*nz).fill(-1e3);
    const skin=i=>i<24049&&rest.getY(i)>lowest,ear=i=>pinna&&pinna.getX(i)>.05,full=T.DataUtils.toHalfFloat(4000);
    for(let t=0;t<index.length;t+=3){
      const a=index[t],b=index[t+1],c=index[t+2];
      if(!skin(a)||!skin(b)||!skin(c))continue;
      const pinnate=ear(a)&&ear(b)&&ear(c);
      if(!pinnate&&(ear(a)||ear(b)||ear(c)))continue;
      const at=(axis,i)=>rest.array[3*i+axis],size=Math.max(...[1,2].map(k=>Math.max(at(k,a),at(k,b),at(k,c))-Math.min(at(k,a),at(k,b),at(k,c)))),n=Math.ceil(1.5*size/FINE)+1;
      for(let i=0;i<=n;i++)for(let j=0;j<=n-i;j++){
        const u=i/n,v=j/n,w=1-u-v,mix=axis=>u*at(axis,a)+v*at(axis,b)+w*at(axis,c);
        const row=Math.floor((mix(1)-y0)/FINE),layer=Math.floor((mix(2)-z0)/FINE);
        if(row<0||row>=ny||layer<0||layer>=nz)continue;
        const cell=row+ny*layer,x=mix(0);
        if(pinnate){half[Math.floor((x-x0)/FINE)+nx*cell]=full;continue;}
        left[cell]=Math.min(left[cell],x);right[cell]=Math.max(right[cell],x);
      }
    }
    for(let l=0;l<nz;l++)for(let r=0;r<ny;r++){
      const cell=r+ny*l,from=Math.ceil((left[cell]+.003-x0)/FINE),to=Math.floor((right[cell]-.003-x0)/FINE);
      for(let i=Math.max(0,from);i<Math.min(nx,to);i++)half[i+nx*(r+ny*l)]=full;
    }
    texture.needsUpdate=true;
  }
  return {texture,fillHead,lower:box.min.clone(),perMetre:new T.Vector3(1/(nx*FINE),1/(ny*FINE),1/(nz*FINE))};
}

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
