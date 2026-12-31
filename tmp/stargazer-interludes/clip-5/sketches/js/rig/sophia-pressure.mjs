import {enamelPressure} from './sophia-arch.mjs';
// Contact of the two vermilion surfaces, evaluated in the skull frame
// before the lip normals, rim measurements, shadows and subdivision.
// Distances in the local calculation are millimetres.
const radius=53,step=.625,bins=2*radius+1;
const turns=[0,.125,-.125,.36,-.36];
const count=turns.length;
const ramp=(a,b,x)=>{
  const u=Math.min(1,Math.max(0,(x-a)/(b-a)));
  return u*u*(3-2*u);
};

// A strip ending just inside each commissure has two connected sheets.
// Grow from the actual upper and lower markers, so depth never picks a lip.
function sheets(meta,rest,triangles){
  const adjacent=new Map(),chin=16958;
  for(let i=0;i<meta.teeth[0];i++){
    const x=1e3*(rest.getX(i)-rest.getX(chin));
    const y=1e3*(rest.getY(i)-rest.getY(chin));
    const z=1e3*(rest.getZ(i)-rest.getZ(chin));
    if(Math.abs(x)<20&&Math.abs(y-29.7)<10&&z> -14)adjacent.set(i,new Set());
  }
  for(let k=0;k<triangles.length;k+=3){
    const a=triangles[k],b=triangles[k+1],c=triangles[k+2];
    if(!adjacent.has(a)||!adjacent.has(b)||!adjacent.has(c))continue;
    adjacent.get(a).add(b).add(c);
    adjacent.get(b).add(c).add(a);
    adjacent.get(c).add(a).add(b);
  }
  return meta.aperture.map((rim,k)=>{
    const start=rim[rim.length>>1],points=[start],index=new Map([[start,0]]);
    for(const i of points){
      for(const j of adjacent.get(i)){
        if(index.has(j))continue;
        index.set(j,points.length);
        points.push(j);
      }
    }
    if(!rim.every(i=>index.has(i))||index.has(meta.aperture[1-k][3]))throw Error('Unexpected lip boundary');
    const cells=[],weights=new Float32Array(points.length);
    points.forEach((i,u)=>{
      const x=Math.abs(1e3*(rest.getX(i)-rest.getX(chin)));
      const y=1e3*(rest.getY(i)-rest.getY(chin));
      const z=1e3*(rest.getZ(i)-rest.getZ(chin));
      weights[u]=ramp(20,17,x)*ramp(10,3,Math.abs(y-29.7))*ramp(-14,-10,z);
      for(const j of adjacent.get(i))if(j>i)cells.push(u,index.get(j));
    });
    return {points:Uint16Array.from(points),weights,edges:Uint16Array.from(cells),sign:k?-1:1,
      x:new Float32Array(points.length),y:new Float32Array(points.length),z:new Float32Array(points.length),rim:new Float32Array(count*bins)};
  });
}

// The edge crossing each vertical section that lies nearest the opposite lip.
function project(lip,p,c,basis,angles=turns){
  const {points,x,y,z,edges,rim,sign}=lip;
  for(let k=0;k<points.length;k++){
    const i=3*points[k],dx=p[i]-p[c],dy=p[i+1]-p[c+1],dz=p[i+2]-p[c+2];
    x[k]=radius+(1e3/step)*(dx*basis[0]+dy*basis[1]+dz*basis[2]);
    z[k]=sign*1e3*(dx*basis[8]+dy*basis[9]+dz*basis[10]);
    y[k]=sign*1e3*(dx*basis[4]+dy*basis[5]+dz*basis[6]);
  }
  rim.fill(1e3);
  for(let k=0;k<edges.length;k+=2){
    const i=edges[k],j=edges[k+1];
    const a=Math.max(0,Math.ceil(Math.min(x[i],x[j]))),b=Math.min(bins-1,Math.floor(Math.max(x[i],x[j])));
    if(a>b||x[i]===x[j])continue;
    const dy=(y[j]-y[i])/(x[j]-x[i]),dz=(z[j]-z[i])/(x[j]-x[i]);
    for(let s=a;s<=b;s++){
      const height=y[i]+(s-x[i])*dy,depth=z[i]+(s-x[i])*dz;
      for(let k=0,at=s;k<count;k++,at+=bins)
        rim[at]=Math.min(rim[at],height+angles[k]*depth);
    }
  }
}
function sample(f,x){
  const j=Math.max(0,Math.min(bins-2,Math.floor(x)));
  if(f[j]>=999)return f[j+1];
  if(f[j+1]>=999)return f[j];
  return f[j]+(f[j+1]-f[j])*Math.max(0,Math.min(1,x-j));
}

// The biting surface stays rigid in the skull. Project the lower
// lip against the front crowns along its inward roll for F and V.
function incisorEdge(meta,buf,rest,lower){
  const triangles=new Uint16Array(buf,...meta.components[1]);
  const channels=new Float32Array(buf,...meta.tint);
  const chin=16958,points=[],edges=[],indices=new Map();
  const keep=i=>channels[4*i]>.96&&rest.getZ(i)>rest.getZ(chin)-.016&&Math.abs(rest.getX(i))<.022;
  const index=i=>{
    if(!indices.has(i)){
      indices.set(i,points.length);
      points.push(i);
    }
    return indices.get(i);
  };
  for(let j=0;j<triangles.length;j+=3){
    const i=triangles[j],k=triangles[j+1],l=triangles[j+2];
    if(keep(i)&&keep(k)&&keep(l))edges.push(index(i),index(k),index(k),index(l),index(l),index(i));
  }
  const anchor=3*points.reduce((a,b)=>Math.abs(rest.getX(a))<Math.abs(rest.getX(b))?a:b);
  const array=()=>new Float32Array(points.length);
  const crowns={points,edges,sign:1,x:array(),y:array(),z:array(),rim:new Float32Array(count*bins)};
  const turn=new Float32Array(12),force=new Float32Array(bins),smoothed=new Float32Array(bins);
  const depths=Float32Array.from(lower.points,i=>ramp(19.7,26.5,(rest.getY(i)-rest.getY(chin))*1e3)*ramp(20,14.5,Math.abs(rest.getX(i))*1e3));
  const directions=[-.36,-.03,.27,.60,1.1];
  return (p,b,level)=>{
    const up=.565,back=-Math.sqrt(1.-up*up);
    for(let i=0;i<3;i++){
      turn[i]=b[i];
      turn[i+4]=up*b[i+4]+back*b[i+8];
      turn[i+8]=up*b[i+8]-back*b[i+4];
    }
    for(const lip of [crowns,lower])project(lip,p,anchor,turn,directions);
    for(let i=0;i<bins;i++){
      let gap=-1e3;
      for(let j=i;j<bins*count;j+=bins)gap=Math.max(gap,crowns.rim[j]+lower.rim[j]);
      const across=Math.abs(i-radius)*step;
      const follow=ramp(15.5,8.2,across);
      const space=.089+(1.-follow)*.1;
      force[i]=gap>20?0:Math.min(3.88*follow,gap-space);
    }
    // The pad bridges the narrow space between two incisors.
    for(let i=5;i<bins-5;i++){
      let fill=0,low=force[i];
      for(let j=-5;j<=5;j++){
        fill+=(6-Math.abs(j))*force[i+j];
        low=Math.min(low,force[i+j]+.094*j*j);
      }
      smoothed[i]=Math.min(low+.02,fill/36);
    }
    const share=Math.pow(level,1.55);
    for(let k=0;k<lower.points.length;k++){
      const i=3*lower.points[k],x=lower.x[k];
      const d=.001*depths[k]*share*sample(smoothed,x);
      p[i]+=turn[4]*d;
      p[i+1]+=turn[5]*d;
      p[i+2]+=turn[6]*d;
    }
  };
}

export function lipPressure(meta,buf,{rest,position}){
  if(meta.name!=='SophiaKo'||!meta.sinceHair)return null;
  const pair=sheets(meta,rest,new Uint16Array(buf,...meta.components[0]));
  const [upper,lower]=pair,c=3*meta.aperture[0][3];
  const force=new Float32Array(bins),soft=new Float32Array(bins);
  const avoid=enamelPressure(meta,buf,{position,rest});
  const bite=incisorEdge(meta,buf,rest,lower);
  return (pose,skull,amount)=>{
    const p=position.array,b=skull.elements;
    if(pose.lipBite>0)bite(p,b,pose.lipBite);
    const seal=Math.max(0,Math.min(1,pose.lipSeal??0));
    // The recorded closure is linear between samples. Relax pressure
    // early and let the leading lip peel away with the following vowel.
    const pull=Math.pow(seal,4.2)*(1.+2.07*(1.-seal));
    const limit=1.57*ramp(.20,1,seal);
    const squeeze=ramp(.6,.998,seal);
    for(const lip of pair)project(lip,p,c,b);
    // The small residual contact prevents light leaks on a plosive.
    for(let i=0;i<bins;i++){
      // Support lines on the two facing surfaces. At a side-on angle,
      // overlapping projections can still have air between them.
      let gap=-1e3;
      for(let k=i;k<bins*count;k+=bins)gap=Math.max(gap,upper.rim[k]+lower.rim[k]);
      const across=Math.abs(i-radius)*step;
      const band=ramp(18.75,12.5,across);
      const reach=squeeze*band;
      const border=ramp(13.,17.,across);
      const keep=.016+.046*reach-.07*border;
      const part=gap+keep;
      // Attraction fades as the lips part. Positive compression is
      // released wherever the two surfaces already coincide.
      force[i]=gap>20?0:Math.max(-limit*band,part>0?-part*pull:-part);
    }
    for(let i=2;i<bins-2;i++){
      const smoothing=(force[i-2]+4*force[i-1]+6*force[i]+4*force[i+1]+force[i+2])/16;
      soft[i]=Math.max(force[i]-0.008,smoothing);
    }
    for(const {points,x,y,rim,sign,weights} of pair){
      for(let k=0;k<points.length;k++){
        const offset=sample(soft,x[k]);
        if(Math.abs(offset)<.0001)continue;
        const d=y[k]-sample(rim,x[k]);
        const w=weights[k]*ramp(6.45,0.9,d);
        const move=sign*(sign>0?0.655:0.345)*.001*offset*w*amount;
        const i=3*points[k];
        p[i]+=b[4]*move;
        p[i+1]+=b[5]*move;
        p[i+2]+=b[6]*move;
      }
    }
    avoid(b,amount,pose.lipBite??0);
  };
}
