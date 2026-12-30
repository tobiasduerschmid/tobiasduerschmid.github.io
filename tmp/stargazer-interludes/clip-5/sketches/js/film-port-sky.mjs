// The existing star is the only one directed by the cut. Behind the
// actual pinprick meshes a faint band of starlight crosses the top left
// of the pressure window. All structure is evaluated in angular space.
import * as T from '/three/three.module.js';
import {noiseShader} from '/js/voidbound/night-noise.mjs';

export const windowSky=`
  ${noiseShader}
  float cloud(float t){return exp(-t*t);}
  float pointField(vec2 p,float rate,float limit){
    vec2 grid=p*rate;
    vec2 sampleAt=chance(ivec2(floor(grid)));
    vec2 q=fract(grid)-.17-.66*sampleAt;
    float power=chance(ivec2(floor(grid))+287).x;
    float radius=.021+.018*power;
    float area=radius*radius;
    float footprint=max(area,dot(fwidth(grid),fwidth(grid))*.15);
    return smoothstep(limit,1.,power)*exp(-dot(q,q)/footprint)*area/footprint;
  }
  vec3 starlight(vec3 ray){
    vec2 p=vec2(atan(ray.x,-ray.z),asin(clamp(ray.y,-1.,1.)));
    vec2 b=mat2(.894,-.448,.448,.894)*(p-vec2(-.19,.033));
    vec2 bend=vec2(cloudy(11.*b+1.2,5),cloudy(16.*b+35.,4));
    vec2 trail=b+.019*bend;
    float light=cloudy(trail*vec2(12.,24.)+12.,6);
    float soot=cloudy(trail*vec2(16.,76.)+45.,6);
    float longAxis=cloud(trail.x/.289);
    float band=cloud(trail.y/.065);
    float matter=longAxis*band*exp(1.82*light);
    float ledge=trail.y-.009*sin(22.*b.x)+.016*bend.x;
    float depth=cloud(ledge/.012)*(.47+3.8*smoothstep(-.41,.48,soot));
    depth+=1.7*smoothstep(.012,.37,soot)*band;
    vec3 transmittance=exp(-depth*vec3(.72,.98,1.18));
    vec3 tint=mix(vec3(.008,.017,.047),vec3(.093,.039,.031),
      cloud((trail.x+.017)/.099)*cloud((trail.y+.011)/.035));
    vec3 halo=vec3(.0017,.0031,.0093)*cloud(trail.y/.151)*(.81+.51*light);
    vec3 radiance=vec3(.00026,.00046,.0018)+halo+matter*tint*transmittance;
    float field=.76*pointField(p,67.,.37)+.4*pointField(p,141.,.61);
    radiance+=mix(vec3(.49,.668,1.),vec3(1.,.77,.56),.5+.76*light)*field
             *(.29+.5*band*longAxis*transmittance.g);
    return radiance;
  }
`;

const dust=windowSky+`
  varying vec3 direction;
  void main(){
    gl_FragColor=vec4(starlight(normalize(direction)),1.);
  }
`;

export function distantArm(scene){
  const night=scene.getObjectByName('09 • Outside');
  if(!night||night.getObjectByName('Outer arm'))return;
  const sky=new T.ShaderMaterial({
    depthWrite:false,vertexShader:`
      varying vec3 direction;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        direction=p.xyz-cameraPosition;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,fragmentShader:dust
  });
  const arm=new T.Mesh(new T.PlaneGeometry(132,72),sky);
  arm.name='Outer arm';
  arm.position.set(0,1.5,-44);
  // Draw after the set and its nearer stars to shade only the visible opening.
  arm.renderOrder=24;
  night.add(arm);
}
