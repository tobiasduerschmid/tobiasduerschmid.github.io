// Distances in scene units, times in seconds. Monotone Hermite tangents
// avoid overshooting a hand, the glass or the water on a fast dolly.
export const clamp=x=>Math.min(1,Math.max(0,x));
export const fade=(a,b,t)=>{const x=clamp((t-a)/(b-a));return x*x*(3-2*x);};
export const between=(a,b,t)=>a+(b-a)*t;
export const pulse=(a,b,c,d,t)=>fade(a,b,t)*(1-fade(c,d,t));

function slope(a,b,h0,h1) {
  if(a*b<=0)return 0;
  return 3*(h0+h1)/((h0+2*h1)/a+(2*h0+h1)/b);
}

export function track(keys) {
  const times=keys.map(point=>point[0]), values=keys.map(point=>point.slice(1).flat());
  const span=times.slice(1).map((time,i)=>time-times[i]);
  const speed=span.map((dt,i)=>values[i].map((x,k)=>(values[i+1][k]-x)/dt));
  const slopes=values.map((point,i)=>point.map((x,k)=>{
    if(!i)return speed[0][k];
    if(i===speed.length)return speed.at(-1)[k];
    return slope(speed[i-1][k],speed[i][k],span[i-1],span[i]);
  }));
  return t=>{
    let i=0;
    while(i<times.length-2&&t>times[i+1])i++;
    const h=span[i],u=clamp((t-times[i])/h);
    return values[i].map((x,k)=>between(x,values[i+1][k],u*u*(3-2*u))+
      u*(1-u)*h*((1-u)*slopes[i][k]-u*slopes[i+1][k]));
  };
}

// Uniform cubic B-spline through samples of a continuous take. The step
// sets how long the lens eases into a change. Anchor a knot at a spoken
// cue with origin. Sampling by film time also works on a reverse seek.
export function glide(sample,step,origin=0) {
  const mark=i=>sample(origin+i*step);
  return time=>{
    const t=(time-origin)/step,i=Math.floor(t),u=t-i,v=1-u;
    const a=mark(i-1),b=mark(i),c=mark(i+1),d=mark(i+2);
    return b.map((centre,k)=>(v**3*a[k]+(4-6*u*u+3*u**3)*centre+
      (4-6*v*v+3*v**3)*c[k]+u**3*d[k])/6);
  };
}

// Keys are [time,eye,look at,vertical field in degrees,roll in degrees,
// aperture,optional focus distance]. The hull and the pond use different up axes.
export function dolly(camera,keys,up=[0,1,0],curve=track) {
  const sample=curve(keys);
  return t=>{
    const [x,y,z,a,b,c,fov,roll=0,aperture=0,focus]=sample(t);
    camera.position.set(x,y,z);
    camera.up.set(...up);
    camera.lookAt(a,b,c);
    camera.rotateZ(roll*Math.PI/180);
    camera.fov=fov;
    camera.userData.aperture=aperture;
    camera.userData.focus=focus??Math.hypot(x-a,y-b,z-c);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
  };
}
