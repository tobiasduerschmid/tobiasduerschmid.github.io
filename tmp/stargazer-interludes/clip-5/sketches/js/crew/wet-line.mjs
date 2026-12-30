// The lash roots and the contact between lid and globe are distinct.
// Sample both ocular shells in their own moving frames. Each channel holds
// radius in millimetres. The two eyes need not have the same curvature.
import * as T from '/three/three.module.js';

const side=128;
const origin=10;
const precision=32;

function measure(points,indices,centre,channel,grid){
  // Stereographic projection puts the anterior hemisphere in a unit disk.
  // The posterior cap cannot touch the wet line.
  const cache=new Map();
  function project(index){
    if(cache.has(index))return cache.get(index);
    const i=3*index;
    const x=points[i]-centre[0],y=points[i+1]-centre[1],z=points[i+2]-centre[2];
    const r=Math.hypot(x,y,z);
    const scale=.5*side/Math.max(.0001,r+z);
    const p={u:.5*(side-1)+scale*x,v:.5*(side-1)+scale*y,r:r*1000,z:z/r};
    cache.set(index,p);
    return p;
  }
  for(let i=0;i<indices.length;i+=3){
    const a=project(indices[i]),b=project(indices[i+1]),c=project(indices[i+2]);
    if(Math.min(a.z,b.z,c.z)<-.37)continue;
    const x0=Math.max(0,Math.ceil(Math.min(a.u,b.u,c.u)));
    const x1=Math.min(side-1,Math.floor(Math.max(a.u,b.u,c.u)));
    const y0=Math.max(0,Math.ceil(Math.min(a.v,b.v,c.v)));
    const y1=Math.min(side-1,Math.floor(Math.max(a.v,b.v,c.v)));
    const dx=b.u-a.u,dy=b.v-a.v,ex=c.u-a.u,ey=c.v-a.v;
    const det=dx*ey-dy*ex;
    if(Math.abs(det)<1.e-8)continue;
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
      const s=((x-a.u)*ey-(y-a.v)*ex)/det;
      const t=((y-a.v)*dx-(x-a.u)*dy)/det;
      if(s<-.00001||t<-.00001||s+t>1.00001)continue;
      const radius=a.r+(b.r-a.r)*s+(c.r-a.r)*t;
      grid[2*(y*side+x)+channel]=Math.max(0,Math.min(255,Math.round((radius-origin)*precision)));
    }
  }
}

export function tearContact(meta,rest){
  const data=new Uint8Array(side*side*2);
  const inverse=[new T.Matrix4(),new T.Matrix4()];
  const centre=meta.eyes.map((p,i)=>{
    measure(rest,new Uint16Array(rest.buffer,...meta.components[4-i]),p,i,data);
    return new T.Matrix4().makeTranslation(-p[0],-p[1],-p[2]);
  });
  const globe=new T.DataTexture(data,side,side,T.RGFormat);
  globe.name='Tear film • fitted ocular radii';
  globe.magFilter=globe.minFilter=T.LinearFilter;
  globe.needsUpdate=true;
  return {
    fields:{globe,intoEye:inverse},
    pose(frames){
      inverse.forEach((m,i)=>m.copy(frames[4+i]).invert().premultiply(centre[i]));
    },
    dispose(){globe.dispose();}
  };
}

export const wetlineVertex=`
  uniform sampler2D globe;
  uniform mat4 intoEye[2];
  varying float wetDistance;
  float separation(vec3 p){
    if(lidRegion.x<-.52)return 9.;
    bool right=rest.x>0.;
    vec3 q=((right?intoEye[1]:intoEye[0])*vec4(p,1.)).xyz*1000.;
    float r=length(q);
    vec2 uv=.5+.5*q.xy/max(.01,r+q.z);
    vec2 fit=textureLod(globe,uv,0.).rg;
    float radius=${origin}.+(right?fit.y:fit.x)*(255./${precision}.);
    return r-radius;
  }
`;
