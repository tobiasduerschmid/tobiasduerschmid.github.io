// The reference mesh stored a foreshortened horizon on a 920 m stage.
// Restore a planet-scale curvature for the travelling camera. Leave the
// authored swell near the glider intact, stretching the distant rings only.
// At the world's gravity of 7.25 m/s², this assumes Earth-like mean density.
export const radius=4700000;
export const waterIndex=1.34;

export function transmitted(air,wet){
  wet.copy(air).multiplyScalar(1/waterIndex);
  wet.y=(air.y>=0?1:-1)*Math.sqrt(Math.max(0,1-wet.x*wet.x-wet.z*wet.z));
  return wet;
}

export function baySurface(baked){
  // The planetary catalogue is also used by the other lenses, including
  // the still view. Never mutate its shared buffer.
  const points=baked.slice();
  for(let i=0;i<points.length;i+=3){
    const x=points[i],z=points[i+2],r2=x*x+z*z;
    const height=points[i+1]+r2/84000;
    let distance2=r2;
    if(r2>440*440){
      const r=Math.sqrt(r2);
      const v=(r-440)/480;
      const extended=r+3200*v*v;
      const scale=extended/r;
      points[i]=x*scale;
      points[i+2]=z*scale;
      distance2=extended*extended;
    }
    // The six wave trains disperse before the skyline. Keep the same
    // falloff on the baked crests as on the live orbital displacement.
    const gain=r2===distance2?1:Math.exp((r2-distance2)*(.039/15)**2);
    points[i+1]=gain*height-distance2/(2*radius);
  }
  return points;
}
