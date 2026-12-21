// A guide is a sequence of [x,y,z,radius] stations in skull space.
// Transport a radial frame along the guide. Each bundle has a closed
// circumference, a rooted end buried in the groom, and a tapered tip.
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const unit=a=>a.map(v=>v/Math.hypot(...a));
export function station(path,u) {
  const p=u*(path.length-1), i=Math.min(Math.floor(p),path.length-2);
  const t=p-i, a=path[Math.max(0,i-1)], b=path[i], c=path[i+1], d=path[Math.min(i+2,path.length-1)];
  return b.map((v,j)=>{
    const m=(c[j]-a[j])*.5, n=(d[j]-b[j])*.5;
    return v+(c[j]-v)*t*t*(3-2*t)+t*(1-t)*(m*(1-t)-n*t);
  });
}

export function bundle(patch,path,compact,mobility=0) {
  const sections=(compact?4:9)*(path.length-1);
  const sides=compact?10:24;
  let normal=[1,0,0], center, across;
  patch(sides,sections,(u,t)=>{
    if (u===0) {
      center=station(path,t);
      const a=station(path,Math.max(0,t-.001)), b=station(path,Math.min(1,t+.001));
      const axis=unit([b[0]-a[0],b[1]-a[1],b[2]-a[2]]);
      if (Math.abs(dot(axis,normal))>.999) normal=[0,0,1];
      const along=dot(axis,normal);
      normal=unit(normal.map((x,i)=>x-along*axis[i]));
      across=axis.map((_,i)=>axis[(i+1)%3]*normal[(i+2)%3]-axis[(i+2)%3]*normal[(i+1)%3]);
    }
    const a=u*2*Math.PI;
    const r=t===0||t===1?0:Math.max(0,center[3])*(1+.047*Math.sin(a*7+12*t));
    const x=r*Math.cos(a),y=r*Math.sin(a);
    return normal.map((n,i)=>center[i]+n*x+across[i]*y);
  },true,t=>mobility*t*t);
}
