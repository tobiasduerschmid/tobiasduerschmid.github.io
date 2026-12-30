// Continuous contact of two linearly moving triangles. A vertex can pass
// through a face, or two edges can pass across each other. Both require
// four points to become coplanar. Their signed volume is cubic in time.
const difference=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const volume=(a,b,c)=>dot(a,cross(b,c));
const at=({p,v},t)=>[p[0]+v[0]*t,p[1]+v[1]*t,p[2]+v[2]*t];

function path({xyz,previous,before},index){
  const from=previous??xyz;
  const p=[from[index],from[index+1],from[index+2]];
  const q=[xyz[index],xyz[index+1],xyz[index+2]];
  const prior=previous?before:xyz;
  const earlier=prior&&[prior[index],prior[index+1],prior[index+2]];
  return {p,v:difference(q,p),earlier};
}

// Split at extrema before looking for sign changes. The endpoints can
// be clear even when the triangle turns through a fingertip twice.
// A repeated root without a change of side is a touch.
function roots(a,b,c,d,visit){
  const f=t=>((a*t+b)*t+c)*t+d;
  const breaks=[0,1], disc=b*b-3*a*c;
  const include=t=>{if(t>0&&t<1)breaks.push(t);};
  if(disc>0){
    const q=-b-(b<0?-1:1)*Math.sqrt(disc);
    if(a)include(q/(3*a));
    if(q)include(c/q);
    breaks.sort((x,y)=>x-y);
  }
  for(let interval=1;interval<breaks.length;interval++){
    let lo=breaks[interval-1],hi=breaks[interval];
    const left=f(lo);
    if(left*f(hi)>=0)continue;
    for(let j=0;j<36;j++){
      const mid=.5*(lo+hi);
      if(left*f(mid)>0)lo=mid;
      else hi=mid;
    }
    const result=visit(.5*(lo+hi));
    if(result)return result;
  }
}

function passes(p,q,r,s,edge) {
  const a=difference(q.p,p.p),b=difference(r.p,p.p),c=difference(s.p,p.p);
  const u=difference(q.v,p.v),v=difference(r.v,p.v),w=difference(s.v,p.v);
  const A=volume(u,v,w);
  const B=volume(u,v,c)+volume(a,v,w)+volume(u,b,w);
  const C=volume(u,b,c)+volume(a,v,c)+volume(a,b,w);
  const D=volume(a,b,c);
  function witness(t){
    const origin=at(p,t),e=difference(at(q,t),origin),f=difference(at(r,t),origin);
    const g=difference(at(s,t),edge?at(r,t):origin);
    const n=cross(e,edge?g:f),area=dot(n,n);
    if(area<1e-28||Math.abs(3*A*t*t+2*B*t+C)<1e-7*Math.sqrt(area))return;
    const x=dot(n,cross(edge?f:g,edge?g:f))/area;
    const y=dot(n,cross(e,edge?f:g))/area;
    if(edge){
      // e*x = f + g*(-y)
      if(x<=0||x>=1||y>=0||y<=-1)return;
      return {point:origin.map((o,i)=>o+x*e[i]),fraction:t};
    }
    if(x<0||y<0||x+y>1)return;
    return {point:at(s,t),fraction:t};
  }
  // An endpoint alone cannot distinguish a crossing from a bounce.
  // At a shared sample, compare the two one-sided volume derivatives.
  // Both surfaces must have a history, and both velocities must carry
  // the point through the plane in the same direction.
  if(C&&Math.abs(D)<=Math.abs(C)*1e-7&&p.earlier&&q.earlier&&r.earlier&&s.earlier){
    const n=cross(a,edge?difference(c,b):b);
    const area=Math.sqrt(dot(n,n));
    const incoming=3*D-volume(difference(q.earlier,p.earlier),b,c)
      -volume(a,difference(r.earlier,p.earlier),c)-volume(a,b,difference(s.earlier,p.earlier));
    if(Math.abs(D)<=area*1e-10&&incoming*C>0&&Math.abs(incoming)>area*1e-7){
      const event=witness(0);
      if(event)return event;
    }
  }
  // Same sign of all four Bernstein coefficients rules out a crossing
  // strictly between samples.
  const start=3*D+C, end=3*D+2*C+B, final=A+B+C+D;
  if(Math.min(D,start,end,final)>=0||Math.max(D,start,end,final)<=0)return;
  return roots(A,B,C,D,witness);
}

// A pair of oblique surfaces can be close along all three world axes,
// especially at a cuff. Project each endpoint onto the *same* axis.
// With linearly interpolated vertices, strict separation in the same
// direction at both ends proves separation at every intervening instant.
function project(p,i,x,y,z){
  return p[i]*x+p[i+1]*y+p[i+2]*z;
}

function sideOf(p,i,j,k,q,l,m,n,x,y,z,pad){
  const a=project(p,i,x,y,z),b=project(p,j,x,y,z),c=project(p,k,x,y,z);
  const d=project(q,l,x,y,z),e=project(q,m,x,y,z),f=project(q,n,x,y,z);
  if(Math.max(a,b,c)+pad<Math.min(d,e,f))return 1;
  if(Math.max(d,e,f)+pad<Math.min(a,b,c))return -1;
  return 0;
}

function separates(p,i,j,k,q,l,m,n,r,s,x,y,z){
  const pad=1e-7*(Math.abs(x)+Math.abs(y)+Math.abs(z));
  const side=sideOf(p,i,j,k,q,l,m,n,x,y,z,pad);
  return side!==0&&side===sideOf(r,i,j,k,s,l,m,n,x,y,z,pad);
}

function faceSeparates(p,i,j,k,q,l,m,n,r,s){
  const ax=p[j]-p[i],ay=p[j+1]-p[i+1],az=p[j+2]-p[i+2];
  const bx=p[k]-p[i],by=p[k+1]-p[i+1],bz=p[k+2]-p[i+2];
  return separates(p,i,j,k,q,l,m,n,r,s,ay*bz-az*by,az*bx-ax*bz,ax*by-ay*bx);
}

function edgeSeparates(p,i,j,k,q,l,m,n,r,s){
  const ax=p[j]-p[i],ay=p[j+1]-p[i+1],az=p[j+2]-p[i+2];
  for(let u=0;u<3;u++){
    const bx=q[m]-q[l],by=q[m+1]-q[l+1],bz=q[m+2]-q[l+2];
    if(separates(p,i,j,k,q,l,m,n,r,s,ay*bz-az*by,az*bx-ax*bz,ax*by-ay*bx))return true;
    const first=l; l=m;m=n;n=first;
  }
  return false;
}

export function sweptContact(a,i,j,k,b,x,y,z){
  const l=a.xyz,m=b.xyz,r=a.previous??l,s=b.previous??m;
  if(faceSeparates(l,i,j,k,m,x,y,z,r,s)||faceSeparates(m,x,y,z,l,i,j,k,s,r)
    ||edgeSeparates(l,i,j,k,m,x,y,z,r,s)||edgeSeparates(l,j,k,i,m,x,y,z,r,s)
    ||edgeSeparates(l,k,i,j,m,x,y,z,r,s))return;
  const p=[path(a,i),path(a,j),path(a,k)], q=[path(b,x),path(b,y),path(b,z)];
  let first;
  const record=event=>{if(event&&(!first||event.fraction<first.fraction))first=event;};
  for(let u=0;u<3;u++){
    record(passes(p[0],p[1],p[2],q[u],false));
    record(passes(q[0],q[1],q[2],p[u],false));
    for(let v=0;v<3;v++)record(passes(p[u],p[(u+1)%3],q[v],q[(v+1)%3],true));
  }
  return first;
}
