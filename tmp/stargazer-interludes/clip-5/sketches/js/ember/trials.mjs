// Dust in the two failed trials. It is submerged under the same refracting
// layer as the rest of the lab. Each grain carries its radius, phase and
// inclination so a seek reproduces the same spiral through the well.
import * as T from '/three/three.module.js';
import {brine} from '../film-trial-brine.mjs';
import {lots} from '../draft-kit.mjs';
import {pulse,fade} from '../film-architect-camera.mjs';
import {orbit} from './orbit.mjs';
import {scatter} from './scatter.mjs';
import {calibratedWells} from './trial-calibration.mjs';

function matter(scene,clock) {
  const random=lots(560),n=15984;
  const places=new Float32Array(3*n),speck=new Float32Array(3*n);
  const cloudCount=3844;
  for(let i=0;i<n;i++){
    const dust=i<cloudCount;
    const r=.036+1.29*random()**.781;
    const axis=i%3*2.094+2.39*Math.log(r);
    const wobble=(random()+random()-1)*(.41+random()**3*.91);
    places.set([r,axis+wobble,.111*(random()+random()-1)],i*3);
    speck.set([random()**4,random(),dust?1:0],i*3);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(places,3));
  geometry.setAttribute('speck',new T.BufferAttribute(speck,3));
  const material=new T.ShaderMaterial({
    depthWrite:false,transparent:true,blending:T.AdditiveBlending,
    uniforms:{collapse:clock.collapse,night:clock.night,brineTime:clock.brineTime,density:{value:1},height:{value:1080}},
    vertexShader:brine+`
      uniform float collapse,night,density,height;
      attribute vec3 speck;
      varying vec3 lit;
      void main(){
        bool empty=speck.z>.5;
        float radius=position.x;
        float phase=position.y;
        float fall=smoothstep(.0,.996,collapse*(1.3-.208*radius));
        float stepIn=empty?.0:fall;
        float r=radius*(1.-stepIn);
        float a=phase+stepIn*(2.8+3.4/(.55+radius))+.05*brineTime;
        vec2 centre=empty?vec2(-4.34,.0):vec2(-2.17,-3.81);
        vec2 offset=vec2(cos(a),.91*sin(a))*r;
        vec3 at=vec3(centre.x+offset.x,-.236+position.z*(1.-stepIn)+offset.x*.042,centre.y+offset.y);
        vec4 view=viewMatrix*vec4(apparentPosition(at),1.);
        float size=height*projectionMatrix[1][1]*(.004+.008*speck.x)/max(1.,-view.z);
        gl_PointSize=clamp(size,1.94,11.);
        vec3 ember=mix(vec3(1.,.189,.051),vec3(1.,.714,.278),speck.y);
        vec3 dusty=vec3(.054,.108,.182)*(1.-.67*night);
        float ignition=.013+.16*speck.x+.27*fall*fall;
        float dust=1.-smoothstep(.81,.997,stepIn);
        lit=density*(empty?dusty*.188:ember*ignition*dust)*min(1.,size/gl_PointSize);
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader:`
      varying vec3 lit;
      void main(){
        vec2 p=2.*gl_PointCoord-1.;
        float r=dot(p,p);
        gl_FragColor=vec4(lit*(.83*exp(-8.3*r)+.16*exp(-3.5*r)),1.);
      }`
  });
  const clouds=new T.Points(geometry,material),viewport=new T.Vector4();
  clouds.frustumCulled=false;
  clouds.name='Gravity and cold dust';
  clouds.onBeforeRender=renderer=>{material.uniforms.height.value=renderer.getCurrentViewport(viewport).w;};
  scene.add(clouds);
  return clouds;
}

export function trials(set) {
  const {scene,update}=set;
  calibratedWells(scene);
  set.orbit.update=orbit(set.orbit);
  const seeds=scene.children.find(o=>o.isPoints&&o.geometry.attributes.trial);
  const clock=seeds.material.uniforms;
  const clouds=matter(scene,clock);
  const halo=scatter(scene,1,'A point left in the fluid');
  const well=new T.Vector3(-2.17,-.156,-3.81);
  const amber=new T.Color(1,.37,.064);
  const banks=scene.children.filter(o=>o.name==='Amber from the gallery').map(o=>[o,o.intensity]);
  const lamps=scene.getObjectByName('Recessed amber lamps').children.filter(o=>o.isSpotLight);
  const atBench=scatter(scene,lamps.length,'Pools of work light');
  // Even at the first glimpse the second pond is cold gas, without an
  // initial handful of bright stars that would contradict the narration.
  seeds.material.vertexShader=seeds.material.vertexShader.replace(
    'hue=mix(vec3(.41,.47,.86),hue,night);','hue=vec3(.056,.115,.186)*(.24-.19*night);');
  set.update=frame=>{
    const {time:t,number}=frame;
    update(frame);
    const falling=number===16;
    // These wells are already in view while the Architect sets the controls.
    // Leave their dust suspended across the cut and let the cold one recede.
    const density=1-fade(166.62,167.55,t);
    clouds.material.uniforms.density.value=density;
    clouds.visible=density>0;
    const dark=pulse(162.1,164.17,165.06,166.66,t);
    const light=falling?pulse(160.19,161.62,161.73,162.68,t):0;
    const power=1-.46*dark;
    if(falling){
      clock.collapse.value=fade(160.134,161.644,t);
      clock.night.value=fade(163.16,164.71,t);
    }
    halo.set(0,well,.68,amber,1.97*light*light);
    halo.show(light>0);
    for(const [lamp,original] of banks)lamp.intensity=original*(1.495+.23*light)*power;
    for(const [i,lamp] of lamps.entries())atBench.set(i,lamp.position,.63,amber,.566*power);
    atBench.show();
  };
  return set;
}
