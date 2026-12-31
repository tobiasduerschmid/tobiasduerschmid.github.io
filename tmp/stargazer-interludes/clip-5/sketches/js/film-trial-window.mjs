// A second taking lens looks into the actual set of 17. Its view is refracted
// through the foreground pool until the incoming camera clears the meniscus.
import * as T from '/three/three.module.js';
import { oceanWorlds } from './film-ocean-worlds.mjs';
import { brine, wetEdge } from './film-trial-brine.mjs';
import { put } from './film-forms.mjs';
import { fade, between } from './film-architect-camera.mjs';

export async function newUniverse(set,tools) {
  const {renderer,capture}=tools;
  const {scene}=set;
  const sky=await oceanWorlds(tools);
  // Overscan above and below the 16:9 gate. The circular pool can see more
  // sky at its poles. Never repeat pixels outside the edge of the window.
  const wide=sky.camera.clone();
  wide.aspect=1;
  const width=capture?Math.min(3840,Math.max(1280,capture.width??1920)):1152;
  const lens=new T.WebGLRenderTarget(width,width,{
    type:T.HalfFloatType,minFilter:T.LinearMipmapLinearFilter,generateMipmaps:true
  });
  const source={...scene.userData.look};
  const grade=sky.scene.userData.look;
  const uniforms={otherSide:{value:lens.texture},arrival:{value:0},enter:{value:0},brineTime:set.desk.clock.brineTime};
  const membrane=new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    vertexShader:`varying vec3 here; varying vec2 pool; varying vec4 screen;
      void main(){
        pool=position.xy;
        vec4 p=modelMatrix*vec4(position,1.);
        here=p.xyz;
        screen=projectionMatrix*viewMatrix*p;
        gl_Position=screen;
      }`,
    fragmentShader:brine+`
      uniform sampler2D otherSide;
      uniform float enter,arrival;
      varying vec3 here; varying vec2 pool; varying vec4 screen;
      void main(){
        float r=length(pool);
        vec3 edge=currents(here.xz);
        vec2 plane=.5+pool*.485;
        vec2 frame=.5+vec2(.5,.28125)*screen.xy/screen.w;
        vec2 uv=mix(plane,frame,enter)+.53*edge.yz*(1.-enter);
        vec3 pearl=vec3(.072,.291,.57)*(.38+.64*pow(1.-r,2.));
        vec3 light=texture2D(otherSide,clamp(uv,.001,.999)).rgb;
        vec3 colour=light+pearl*(.27+.13*r)*(1.-enter);
        colour+=vec3(.47,.77,1.32)*exp(-92.*abs(r-.976-.9*edge.x))*(1.-enter);
        float film=1.-smoothstep(.974,1.,r);
        gl_FragColor=vec4(colour,arrival*mix(film,1.,enter));
      }`
  });
  const doorway=put(scene,new T.Mesh(wetEdge(),membrane),[0,.027,0]);
  doorway.name='Through the trial';
  doorway.scale.set(1.569,1.569,1);
  doorway.rotation.x=-Math.PI/2;
  doorway.renderOrder=37;
  const pearl=put(scene,new T.PointLight(0x8edcfe,0,5),[.39,.24,-.21]);
  pearl.userData.size=.7;
  pearl.userData.noHaze=true;
  function update(frame,arrival) {
    const {time,cues,from,duration}=frame;
    const enter=cues.perfect===undefined?fade(169.84,171.82,time):
      fade(cues.perfect+.07,from+duration-.23,time);
    uniforms.enter.value=enter;
    uniforms.arrival.value=arrival;
    pearl.intensity=17.5*arrival;
    doorway.visible=arrival>.00001;
    if(doorway.visible)sky.update(frame);
    for(const [key,start] of Object.entries(source)) {
      if(typeof start==='number'&&typeof grade[key]==='number')
        scene.userData.look[key]=between(start,grade[key],enter);
    }
    if(!doorway.visible)return false;
    if(enter===1)return true;
    // Match the moving planet lens while it is still seen through
    // the pool. Keep the extra sky above and below the film gate.
    wide.position.copy(sky.camera.position);
    wide.quaternion.copy(sky.camera.quaternion);
    wide.fov=360/Math.PI*Math.atan(16/9*Math.tan(sky.camera.fov*Math.PI/360));
    wide.updateProjectionMatrix();
    const before=renderer.getRenderTarget();
    try{
      renderer.setRenderTarget(lens);
      renderer.clear();
      renderer.render(sky.scene,wide);
    } finally {renderer.setRenderTarget(before);}
    return false;
  }
  function release() {
    lens.dispose();
    sky.scene.traverse(part=>{part.geometry?.dispose();part.material?.dispose();});
    sky.dispose();
  }
  return {sky,update,release};
}
