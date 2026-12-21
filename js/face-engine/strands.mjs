// Thin, closed triangular cross sections transported along an interpolated
// guide. These fibres have physical width from every viewing direction.
// Thicker curls and the supporting locks use the round bundle sweep.
export function fibre(patch,points,radius,bend) {
  let x=1, y=0, z=0, vx,vy,vz,center;
  const last=points.length-1;
  patch(3,last,(u,t)=>{
    if (u===0) {
      const i=Math.round(t*last);
      center=points[i];
      const a=points[Math.max(0,i-1)],b=points[Math.min(i+1,last)];
      const dx=b[0]-a[0], dy=b[1]-a[1],dz=b[2]-a[2];
      vx=dy*z-dz*y; vy=dz*x-dx*z; vz=dx*y-dy*x;
      if (vx*vx+vy*vy+vz*vz<1e-9) { vx=-dy; vy=dx; vz=0; }
      const n=Math.hypot(vx,vy,vz)||1;
      vx/=n;vy/=n;vz/=n;
      const d=Math.hypot(dx,dy,dz)||1;
      x=(vy*dz-vz*dy)/d;y=(vz*dx-vx*dz)/d;z=(vx*dy-vy*dx)/d;
    }
    const r=radius*Math.max(.0001,t===0?0:1-t**2.2);
    const a=u?-.5*r:r, b=u===0?0:u<.5?.866*r:-.866*r;
    return [center[0]+a*x+b*vx,center[1]+a*y+b*vy,center[2]+a*z+b*vz];
  },true,t=>bend*t*t,true);
}

// Grow from a staggered band of follicles along the measured hairline.
// Vary the root depth, comb angle and lift. Each path stays attached
// to the same follicle in both cameras and both levels of detail.
export function hairlineStrands(patch,surface,comb,style,compact) {
  const {short,curl,part=0}=style;
  const steps=compact?8:13;
  for (let i=0;i<1380;i+=compact?5:1) {
    const a=(i*.618033989%1-.5)*3.64, s=Math.sin(45*i), h=Math.cos(31*i), f=Math.sin(i*7.52);
    const root=1.006+.052*s+.021*h;
    const fly=i%13===0;
    const path=[];
    for (let j=0;j<=steps;j++) {
      const t=j/steps, arc=Math.sin(t*Math.PI);
      const v=root-t*(short?.15:.34+.15*h);
      const theta=comb(a,Math.min(v,1))+.062*f*t+.012*curl*Math.sin(8*t+7*s)*arc;
      const lift=(fly?7:2.5)*arc+1.8*f*arc+2.6*Math.sin(t*Math.PI*1.65)-1.8*(1-t)**4;
      path.push(surface(theta,v,lift));
    }
    fibre(patch,path,(compact?.48:.27)+.13*h,0);
  }
  // Loose hair falls away from the part in small families. The tips
  // diverge under gravity while the long, swept roots stay aligned.
  for (const lock of style.loose??[]) {
    const {from,to,drop,spread,depth,count}=lock;
    for (let i=0;i<count;i+=compact?4:1) {
      const f=i/count-.5, s=Math.sin(45*i), h=Math.cos(92*i);
      const angle=from+spread*f+.053*s;
      const root=surface(angle,.79+.04*s,-2);
      const end=surface(to+spread*f+.06*h,1,1);
      const path=[];
      for(let j=0;j<=steps;j++) {
        const t=j/steps,arc=Math.sin(Math.PI*t), sweep=t*t*(2-t);
        const radius=depth+3*h+5*f;
        const outward=to<part?-1:1;
        const x=root[0]+(end[0]-root[0])*sweep+outward*arc*(4*f+2*s-6+4*Math.sin(t*4))
          +arc*2*Math.sin(t*5+h);
        const y=root[1]+(end[1]+drop-root[1]+9*h+5*f)*t+2*s*arc;
        const z=root[2]+(end[2]-root[2])*sweep+radius*arc+(7+3*s)*t;
        path.push([x,y,z]);
      }
      fibre(patch,path,(compact?.32:.175)+.10*s,.57);
    }
  }
}
