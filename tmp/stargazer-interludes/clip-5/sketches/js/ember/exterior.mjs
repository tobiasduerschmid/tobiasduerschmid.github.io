// Pull away from the lamp Sophia has just set down. Distances are keyed
// in stops so its apparent size changes smoothly across three orders of scale.
import * as T from '/three/three.module.js';
import {flight} from '../film-homecoming-ship.mjs';
import {look} from '../draft-kit.mjs';
import {track,fade} from '../film-architect-camera.mjs';
import {throughWindow} from './port.mjs';
import {leaveLounge} from './leave-lounge.mjs';

const path=track([
  // time, distance in metres, horizontal bearing, elevation, lens, roll
  [1.22,1.62,-.317,.495,33.8,-.011],
  [2.12,4.94,-.324,.462,32.12,-.013],
  [2.86,14.01,-.343,.388,32.75,-.016],
  [4.16,123.4,-.427,.168,35.13,-.037],
  [5.33,855.3,-.581,.088,38.6,-.067],
  [6.28,1943,-.638,.043,39.72,-.081],
  [7.21,2276,-.644,.036,40.3,-.078],
  [8.91,2474,-.648,.032,40.66,-.074]
].map(([time,range,...marks])=>[time,Math.log(range),...marks]));

function withdraw(camera,t,alternate,{anchor}) {
  const [logRange,bearing,elevation,fov,roll]=path(t);
  const range=Math.exp(logRange);
  const arc=bearing+(alternate?.116:0);
  const direction=new T.Vector3(arc,elevation,Math.sqrt(1-arc*arc-elevation*elevation));
  const at=anchor.clone().addScaledVector(direction,range);
  const u=fade(2.39,6.87,t);
  const to=anchor.clone().add(new T.Vector3(-.268*u,-.018*u,-.029*u).multiplyScalar(range));
  to.addScaledVector(new T.Vector3(.138,-.172,.087),1-fade(2.14,3.99,t));
  look(camera,at.toArray(),to.toArray(),{roll,fov,aperture:.044,focus:range});
}

export async function exterior(tools) {
  const entry=tools.previous;
  const passage=entry&&leaveLounge(entry);
  const set=await flight(tools,(camera,t,alternate,port)=>{
    withdraw(camera,t,alternate,port);
    passage?.align(camera,t,port);
  });
  const {scene,update,dispose}=set;
  const cabin=await throughWindow(scene,set.port,tools.renderer);
  const grade={...scene.userData.look};
  passage?.install(scene);
  // The view just through the glass and the distant ship use different
  // materials. Prepare both while the player is still loading the shot.
  if(passage)set.warmAt=[.43,4.52];
  set.dispose=()=>{cabin.dispose();dispose();};
  const ship=scene.getObjectByName('Stargazer');
  const paint=ship.children.find(m=>m.material.uniforms?.portCentre).material;
  const glint=scene.getObjectByName('Light in the port').material;
  glint.vertexShader=glint.vertexShader.replace('smoothstep(72.,450.,-p.z)','smoothstep(17.,94.,-p.z)');
  // Grazing light reveals the relief of the plating. The lamp remains
  // the single bright source on the night side even in a distant view.
  paint.uniforms.sunLight.value.setRGB(13.8,6.63,1.98);
  paint.uniforms.skyLight.value.setRGB(.094,.151,.308);
  paint.fragmentShader=paint.fragmentShader
    .replace('vec3(.61,.21,.036)*max','vec3(.27,.084,.021)*max')
    .replace('float peak=max(light.r',`
    float limb=pow(1.-abs(clamp(dot(eye,s.normal),-1.,1.)),3.);
    float sunward=smoothstep(-.31,.74,dot(s.normal,sunWay));
    float rear=max(dot(s.normal,normalize(vec3(-.91,.213,-.42))),0.);
    float rake=pow(rear,2.4)*(.19+.81*limb);
    light+=s.open*limb*sunward*vec3(.264,.123,.047);
    light+=s.open*rake*vec3(.105,.047,.031)*(.71+.62*s.colour);
    float peak=max(light.r`);
  set.update=frame=>{
    const occupied=passage?.pose(frame);
    cabin.show(frame.seconds,occupied);
    update(frame);
    const near=1-fade(2.14,5.86,frame.seconds);
    Object.assign(scene.userData.look,grade,{warmth:.29+.25*near,bloom:.894+.113*near,
      clarity:.78-.09*near,vignette:.601+.073*near});
    passage?.expose(frame,scene.userData.look);
  };
  return set;
}
