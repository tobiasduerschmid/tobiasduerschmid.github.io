// An interpolating surface for sparse facial contours. Preserve every
// original vertex number for speech, contacts, lash roots and beard skinning.
// Edge splits are chosen once in rest space, including their neighbours.
// The posed endpoints and their tangent planes then describe a cubic arc.
// See Vlachos et al., Curved PN Triangles, 2001.
import * as T from '/three/three.module.js';

// Distances are measured in the rest face. A turn cannot change
// tessellation. Master views carry an extra tier of cheek and lip detail
// up to a 0.3 mm edge. Keep the invisible back of the scalp economical.
function refinement(rest,i,j,pole,pitch){
  if(pitch===0)return .018;
  const a=3*i,b=3*j;
  const x=Math.abs(rest[a]+rest[b]-2*rest[pole])*.5;
  const y=(rest[a+1]+rest[b+1])*.5-rest[pole+1];
  const z=(rest[a+2]+rest[b+2])*.5-rest[pole+2];
  if(y<-.103||y>.196||z<-.138)return .019;
  if(z<-.086||y>.164||y<-.031)return pitch*2.32;
  if(y<.002||z<-.052)return pitch*1.34;
  if(x<.024&&y<.091)return pitch*.72;
  if(y<.129&&x<.061)return pitch;
  return pitch*1.28;
}

// The adjoining torso uses the same coarse, moving neckline. Keep that
// open ring linear at every level. Splitting just the head side produces
// slivers between the two contours during a turn.
function freeBorder(geometry){
  const base=geometry.attributes.position.count,edges=new Set();
  const index=geometry.index.array;
  const key=(a,b)=>a<b?a*base+b:b*base+a;
  function visit(a,b){
    const pair=key(a,b);
    if(!edges.delete(pair))edges.add(pair);
  }
  for(const {start,count,materialIndex} of geometry.groups){
    if(materialIndex!==0)continue;
    for(let i=start;i<start+count;i+=3){
      const a=index[i],b=index[i+1],c=index[i+2];
      visit(a,b);visit(b,c);visit(c,a);
    }
  }
  return (a,b)=>a<base&&b<base&&edges.has(key(a,b));
}

function arcs(geometry,threshold,pitch,border){
  const count=geometry.attributes.position.count;
  const {rest,bindNormal,lidRegion,features}=geometry.attributes;
  const p=rest.array,n=bindNormal.array;
  const memo=new Map(),pairs=[],order=[];
  function split(a,b){
    const key=a<b?a*count+b:b*count+a;
    const hit=memo.get(key);
    if(hit!==undefined)return hit;
    const i=3*a,j=3*b;
    const x=p[j]-p[i],y=p[j+1]-p[i+1],z=p[j+2]-p[i+2];
    const chord=x*x+y*y+z*z;
    // A completely sealed mouth or eye takes priority over smoothness.
    const open=Math.min(features.getW(a),features.getW(b))>-.01&&
      Math.max(lidRegion.getX(a),lidRegion.getX(b))<.69;
    const sag=Math.abs(x*(n[i]-n[j])+y*(n[i+1]-n[j+1])+z*(n[i+2]-n[j+2]))*.125;
    const step=refinement(p,a,b,3*16958,pitch);
    const fine=chord>step*step||sag>threshold&&chord>(pitch?.00000017:.000001);
    const id=open&&fine&&chord<.000324&&!border(a,b)?count+pairs.length/2:-1;
    memo.set(key,id);
    if(id>=0)pairs.push(a,b);
    return id;
  }
  // One edge for both incident faces. Use the shorter diagonal where
  // two new vertices leave a quadrilateral on the unsplit side.
  function two(a,b,c,u,v){
    order.push(u,b,v);
    function diagonal(first,second,other){
      let distance=0;
      for(let k=0;k<3;k++){
        const d=(p[3*first+k]+p[3*second+k])*.5-p[3*other+k];
        distance+=d*d;
      }
      return distance;
    }
    if(diagonal(a,b,c)<diagonal(b,c,a))order.push(a,u,c,u,v,c);
    else order.push(a,u,v,a,v,c);
  }
  const index=geometry.index.array;
  const groups=[];
  for(const {start,count:length,materialIndex} of geometry.groups){
    const begin=order.length;
    for(let k=start;k<start+length;k+=3){
      const a=index[k],b=index[k+1],c=index[k+2];
      if(materialIndex!==0){order.push(a,b,c);continue;}
      const u=split(a,b),v=split(b,c),w=split(c,a);
      if(u>=0&&v>=0&&w>=0)order.push(a,u,w,u,b,v,w,v,c,u,v,w);
      else if(u>=0&&v>=0)two(a,b,c,u,v);
      else if(v>=0&&w>=0)two(b,c,a,v,w);
      else if(w>=0&&u>=0)two(c,a,b,w,u);
      else if(u>=0)order.push(a,u,c,u,b,c);
      else if(v>=0)order.push(a,b,v,a,v,c);
      else if(w>=0)order.push(a,b,w,b,c,w);
      else order.push(a,b,c);
    }
    groups.push({start:begin,count:order.length-begin,materialIndex});
  }
  return {pairs:new Uint32Array(pairs),order,groups,count};
}

function average(array,width,{pairs,count}){
  let k=count*width;
  for(let i=0;i<pairs.length;i+=2){
    const a=width*pairs[i],b=width*pairs[i+1];
    for(let j=0;j<width;j++)array[k++]=(array[a+j]+array[b+j])*.5;
  }
}

// Evaluate the cubic at its midpoint. Preserve sharp creases where the
// two tangent planes disagree strongly. This also protects compressed lips.
function curve(p,n,{pairs,count}){
  for(let edge=0,k=count*3;edge<pairs.length;edge+=2,k+=3){
    const i=3*pairs[edge],j=3*pairs[edge+1];
    const x=p[j]-p[i],y=p[j+1]-p[i+1],z=p[j+2]-p[i+2];
    const a=x*n[i]+y*n[i+1]+z*n[i+2],b=x*n[j]+y*n[j+1]+z*n[j+2];
    const align=n[i]*n[j]+n[i+1]*n[j+1]+n[i+2]*n[j+2];
    const weight=.125*Math.min(1,Math.max(0,2.5*(align-.3)));
    for(let d=0;d<3;d++){
      p[k+d]=.5*(p[i+d]+p[j+d])+weight*(n[j+d]*b-n[i+d]*a);
    }
    const scale=1/Math.max(.000001,Math.sqrt(2+2*Math.max(-1,align)));
    for(let d=0;d<3;d++)n[k+d]=(n[i+d]+n[j+d])*scale;
  }
}

function refine(original,tolerance,pitch,border){
  const plan=arcs(original,tolerance,pitch,border);
  const elevated=new T.BufferGeometry(),{pairs,count}=plan;
  for(const [name,source] of Object.entries(original.attributes)){
    const width=source.itemSize;
    const array=new Float32Array((count+pairs.length/2)*width);
    const field=new T.BufferAttribute(array,width).setUsage(source.usage);
    if(!['position','normal','skinSpan'].includes(name)){
      array.set(source.array);
      average(array,width,plan);
    }
    elevated.setAttribute(name,field);
  }
  const {rest,bindNormal}=elevated.attributes;
  curve(rest.array,bindNormal.array,plan);
  elevated.setIndex(plan.order);
  for(const {start,count,materialIndex} of plan.groups)elevated.addGroup(start,count,materialIndex);
  // Subsequent evaluation needs only edge pairs, not the intermediate meshes.
  return {elevated,step:{pairs,count}};
}

export function contour(mesh,master,portrait=false){
  const original=mesh.geometry;
  let current=original;
  const steps=[],border=freeBorder(original);
  // The jaw and ear contours are curved even in the light player. Only
  // the full camera samples sub-millimetre relief on the actual geometry.
  const pitch=portrait?.00038:.00061;
  const levels=master?[.000012,.000009,.000007]:[.000084];
  for(const tolerance of levels){
    const {elevated,step}=refine(current,tolerance,master?pitch:0,border);
    current=elevated;
    steps.push(step);
  }
  const {position,normal,skinSpan}=current.attributes;
  if(master)current.userData.shadowIndex=original.index;
  mesh.geometry=current;
  function update(){
    position.array.set(original.attributes.position.array);
    normal.array.set(original.attributes.normal.array);
    skinSpan.array.set(original.attributes.skinSpan.array);
    for(const step of steps){
      curve(position.array,normal.array,step);
      average(skinSpan.array,3,step);
    }
    position.needsUpdate=normal.needsUpdate=skinSpan.needsUpdate=true;
  }
  update();
  return update;
}
