// Skull-space radial fit. The sampling origin sits inside the cranium.
// Smooth over the small gaps in polar sampling, excluding the ear helix.
// Longitude zero faces the nose, colatitude zero points up.
const tau=2*Math.PI, width=128, height=64;
const cache=new WeakMap();
export function scalpRadius(points) {
  if (cache.has(points)) return cache.get(points);
  const radius=new Float32Array(width*height);
  const mass=new Float32Array(radius.length);
  for (let i=0; i<points.length; i+=3) {
    const x=points[i],y=points[i+1]+35,z=points[i+2]+19;
    if (y>98 || y>6 && z>44 || y>5 && Math.abs(x)>69 && z>-33 && z<30) continue;
    const r=Math.hypot(x,y,z);
    if (r<51 || r>128) continue;
    const u=Math.atan2(x,z)*width/tau, v=Math.acos(-y/r)*width/tau;
    // Wider support at the pole, where meridians converge.
    const span=Math.min(60,4*r/Math.max(1,Math.hypot(x,z)));
    for (let j=Math.max(0,Math.ceil(v-4));j<Math.min(height,v+4);j++) {
      for (let k=Math.ceil(u-span);k<u+span;k++) {
        const distance=((k-u)/span)**2+((j-v)/4)**2;
        if (distance>=1) continue;
        const w=(1-distance)**3, cell=j*width+(k & (width-1));
        radius[cell]+=r*w;
        mass[cell]+=w;
      }
    }
  }
  for (let i=0;i<radius.length;i++) radius[i]=mass[i]?radius[i]/mass[i]:90;
  const sample=(a,p)=>{
    const x=a*width/tau,y=p*width/tau,i=Math.floor(x),j=Math.floor(y);
    const l=i&(width-1),r=(i+1)&(width-1);
    const top=j*width,bottom=top+width, f=x-i,g=y-j;
    return (1-g)*((1-f)*radius[top+l]+f*radius[top+r])+g*((1-f)*radius[bottom+l]+f*radius[bottom+r]);
  };
  cache.set(points,sample);
  return sample;
}
