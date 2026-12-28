// Morning sun that falls through the open fan and hangs in the water: every ray of the fan throws a long shadow into the depth.
// The fan is flat, so that each point of the water can ask directly which part of it stands before the sun.
import { formatOf, opticsSize } from './light-fineness.mjs';
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import {medium} from './listeners-sea.mjs';

const fragmentShader=`
  ${medium}
  varying vec2 at;
  uniform vec4 lensOf;
  uniform mat4 toWorld;
  uniform vec3 hub, eye;
  uniform float spread;       // half the angle of the fan
  // Waves gather the light into strands that all run along the sun's way.
  float beam(vec3 p){return .065+1.83*max(0.,sunNet(p,.16)-.74);}
  float open(vec3 p){
    float far=-p.z/water.toSun.z;
    if(far<0.) return 1.;
    vec2 q=p.xy+water.toSun.xy*far-hub.xy;
    float r=length(q), angle=atan(q.x,q.y), soft=.03+.011*far;
    float lane=abs(fract(angle/(2.*spread)*25.)-.5)*2.*spread/25.*r;
    float share=angle/spread, longest=1.36+11.*(.735+.265*pow(max(0.,cos(1.5708*clamp(share,-1.,1.))),.8));
    float within=(1.-smoothstep(longest-.4-soft,longest-.4+soft,r))*(1.-smoothstep(spread-.02,spread+.02+soft/max(r,1.),abs(angle)));
    float ray=1.-smoothstep(0.,soft+.10,lane);
    float disc=1.-smoothstep(1.45-soft,1.45+soft,r);
    return (1.-disc)*mix(1.,.50*(1.-.88*ray*(.20/(.20+soft*.35))),within);
  }
  void main(){
    vec3 way=normalize(mat3(toWorld)*vec3((at*2.-1.)*lensOf.xy,-1.));
    float end=34.;
    if(way.y>0.) end=min(end,-eye.y/way.y);
    float step_=end/float(STEPS), t=step_*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    float towards=max(dot(way,water.toSun),0.), near=smoothstep(.55,.96,towards);
    vec3 sum=vec3(0.);
    for(int i=0;i<STEPS;i++){
      vec3 p=eye+way*t;
      // Warm light through the membrane, blue shafts below the shadow of the hub.
      vec3 colour=mix(vec3(.000046,.00037,.00116),vec3(.0018,.00091,.00019),near*(1.-smoothstep(3.,24.,-p.y)));
      sum+=colour*beam(p)*open(p)*exp(-t*water.clear)*sunLeft(p);
      t+=step_;
    }
    gl_FragColor=vec4(sum*step_*sunlight*(.18+6.5*pow(towards,5.)),1.);
  }`;

export function createShafts({state,fan}){
  const target=new T.WebGLRenderTarget(640,360,{type:T.HalfFloatType,depthBuffer:false}), camera=new T.OrthographicCamera(-1,1,1,-1,0,1);
  const uniforms={...state,lensOf:{value:new T.Vector4()},toWorld:{value:new T.Matrix4()},hub:fan.uniforms.hub,eye:{value:new T.Vector3()},
    spread:{value:1}};
  const whole='varying vec2 at; void main(){at=uv; gl_Position=vec4(position.xy,0.,1.);}', plane=new T.PlaneGeometry(2,2);
  const march=new T.Mesh(plane,new T.ShaderMaterial({defines:{STEPS:30},uniforms,vertexShader:whole,fragmentShader,depthTest:false,depthWrite:false}));
  march.frustumCulled=false;
  const mesh=new T.Mesh(plane,new T.ShaderMaterial({
    uniforms:{...state,light:{value:target.texture}},vertexShader:whole,depthTest:false,depthWrite:false,transparent:true,blending:T.AdditiveBlending,
    fragmentShader:`${medium} varying vec2 at; uniform sampler2D light;
      void main(){
        // Four neighbours smooth out the grain of the march, whatever the size of the small picture is.
        vec2 o=1.25/vec2(textureSize(light,0));
        vec3 c=texture2D(light,at+o*vec2(.5,1.)).rgb+texture2D(light,at+o*vec2(-1.,.5)).rgb+texture2D(light,at+o*vec2(-.5,-1.)).rgb+texture2D(light,at+o*vec2(1.,-.5)).rgb;
        // The illuminated column shrinks as the lens approaches the surface.
        float column=smoothstep(.3,2.8,-cameraPosition.y);
        gl_FragColor=vec4(underWater()?c*(.25*column):vec3(0.),1.);
      }`,
  }));
  mesh.frustumCulled=false;
  mesh.renderOrder=20;
  mesh.onBeforeRender=(renderer,_,view)=>{
    // Sun rays depend on the eye and focal length, both fixed for this exposure.
    if(formatOf(renderer).capture?.repeat) return;
    const before=renderer.getRenderTarget(), lens=view.projectionMatrix.elements;
    uniforms.lensOf.value.set(1/lens[0],1/lens[5],0,0);
    uniforms.toWorld.value.copy(view.matrixWorld);
    uniforms.eye.value.copy(view.position);
    renderer.setRenderTarget(target);
    renderer.render(march,camera);
    renderer.setRenderTarget(before);
  };
  return {mesh,
    update({half,visible,fineness=2}){
      const steps=[9,18,opticsSize(30,72)][fineness];
      if(march.material.defines.STEPS!==steps){
        march.material.defines.STEPS=steps;march.material.needsUpdate=true;
        const width=[320,480,opticsSize(640,1920)][fineness];
        target.setSize(width,width*9/16);
      }
      uniforms.spread.value=half;mesh.visible=visible;},
    dispose(){target.dispose();plane.dispose();}};
}
