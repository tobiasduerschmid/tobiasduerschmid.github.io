/** Each train is [wavelength in metres, heading and phase in radians, amplitude in metres].
 *  The clock is elapsed seconds since the mesh's reference pose. Interleaved uniforms
 *  keep the same shader usable in both the film renderer and the animation studio.
 *  A sculpted surface already contains the waves at time zero. Procedural
 *  surfaces start at mean sea level and need the full orbit instead.
 *  falloff is the wavelength relative to distance at which amplitude drops to 1/e.
 *  offsetAt(x,z,depth,seconds) returns displacement [dx,dy,dz] in metres,
 *  with depth measured positively below the surface.
 */
export function swell({ waves, gravity, falloff=.039, baked=true }) {
  const trains=[],rates=[];
  for(const [length,angle,phase,height] of waves) {
    const k=2*Math.PI/length, omega=Math.sqrt(gravity*k+.000074*k*k*k);
    trains.push(k*Math.cos(angle),k*Math.sin(angle),height,phase);
    rates.push(omega,(falloff/length)**2,k);
  }
  const wave=new Float32Array(trains), speed=new Float32Array(rates);
  const defines={TRAINS:waves.length};
  if(!baked) defines.MEAN_SEA_LEVEL=1;
  // Floating props and the lens sample the same packed spectrum as the GPU.
  // The input is a rest position, so seeking never integrates prior frames.
  function offsetAt(x,z,depth,seconds) {
    let dx=0,dy=0,dz=0;
    for(let i=0;i<wave.length;i+=4) {
      const j=i/4*3, k=speed[j+2], space=x*wave[i]+z*wave[i+1]+wave[i+3];
      const origin=space+.21*Math.sin(.84*space+.2*z), now=origin-seconds*speed[j];
      const height=wave[i+2]*Math.exp(-(x*x+z*z)*speed[j+1]-depth*k);
      const run=-.66*height*(Math.cos(now)-(baked?Math.cos(origin):0))/k;
      dx+=run*wave[i];
      dy+=height*(Math.sin(now)-(baked?Math.sin(origin):0));
      dz+=run*wave[i+1];
    }
    return [dx,dy,dz];
  }
  return {defines,offsetAt,uniforms:{
    wave:{value:wave}, speed:{value:speed}, tideTime:{value:0}
  }};
}

export const seaMotion=`
  uniform vec4 wave[TRAINS];
  uniform vec3 speed[TRAINS];
  uniform float tideTime;
  // Orbits diminish with depth. For a sculpted sea only the change since
  // the reference pose belongs in the displacement and tangent correction.
  vec3 orbitAt(vec3 point,float depth,float seconds,out vec2 gradient,out float crest) {
    vec3 shift=vec3(0.);
    gradient=vec2(0.);
    crest=0.;
    for(int i=0;i<TRAINS;i++) {
      vec4 train=wave[i];
      vec3 rate=speed[i];
      float space=dot(point.xz,train.xy)+train.w;
      float bend=space*.84+.2*point.z;
      float origin=space+.21*sin(bend);
      float now=origin-rate.x*seconds;
      float height=train.z*exp(-dot(point.xz,point.xz)*rate.y-depth*rate.z);
      #ifdef MEAN_SEA_LEVEL
        float lift=height*sin(now);
        float run=height*cos(now);
      #else
        float lift=height*(sin(now)-sin(origin));
        float run=height*(cos(now)-cos(origin));
      #endif
      vec2 slope=train.xy+.21*cos(bend)*(.84*train.xy+vec2(0.,.2));
      gradient+=slope*run-2.*rate.y*point.xz*lift;
      shift.y+=lift;
      shift.xz-=.66*run*train.xy/rate.z;
      crest+=rate.z*height*sin(now);
    }
    return point+shift;
  }
  vec3 orbit(vec3 point,float depth,out vec2 gradient,out float crest) {
    return orbitAt(point,depth,tideTime,gradient,crest);
  }
`;

export const waveSurface=`
  varying vec3 here,along;
  varying float swell;
  ${seaMotion}
  void main() {
    vec2 change;
    here=orbit(position,0.,change,swell);
    along=normalize(normal-vec3(change.x,0.,change.y)*normal.y);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(here,1.);
  }
`;
