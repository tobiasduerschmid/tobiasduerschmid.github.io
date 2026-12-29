// Nacre lamps set into the bronzework. Their hoods face a swimmer's back,
// so the transmitted light reveals the translucent edge of a moving wing.
import * as T from '/three/three.module.js';
import { bronze } from '/js/materials.mjs';
import { beam } from './film-light.mjs';
import { grow, hoop, oval, put, scatter, pose, tau, turn, vec } from './film-forms.mjs';

const gold = new T.Color(1,.56,.17);

function cowl() {
  const shell = new T.Group();
  const body = bronze({scale:.34,wear:.81,silt:.13,roughness:.72});
  const lip = bronze({scale:.17,wear:1.21,silt:.047,roughness:.37});
  turn(shell,body,[[0,-.252],[.087,-.211],[.134,-.185],[.163,-.104],[.217,-.065],
    [.227,-.032],[.212,-.006],[.199,-.052],[.135,-.092],[.074,-.15],[0,-.174]],32);
  for(const [y,r] of [[-.197,.115],[-.105,.169],[-.027,.22]]) {
    hoop(shell,lip,{radius:r,at:[0,y,0],gauge:.012,segments:40,sides:6}).rotation.x=Math.PI/2;
  }
  const struts=[];
  for(let i=0;i<6;i++) {
    const a=tau*i/6;
    struts.push(pose([.146*Math.sin(a),.036,.146*Math.cos(a)],[-.69,a,0,'YXZ']));
  }
  scatter(shell,new T.SphereGeometry(1,10,6).scale(.012,.138,.016),lip,struts);
  hoop(shell,lip,{radius:.073,at:[0,.135,0],gauge:.011,segments:28,sides:6}).rotation.x=Math.PI/2;
  return shell;
}

/** A list of [lamp centre, illuminated point, optical power, beam width, throw].
 * Returns the actual light sources so lowering them also dims the nacre. */
export function footlights(scene, lamps, strength=1, size=1) {
  const family=put(scene,new T.Group());
  family.name='Recessed amber lamps';
  const housing=cowl(), sources=[];
  const glow=new T.MeshBasicMaterial({color:new T.Color(2.42,1.10,.227)});
  const gem=oval(housing,glow,[0,.022,0],[.136,.138,.136],28);
  gem.name='Nacre lens';
  const stem=bronze({scale:.37,silt:.32,wear:.74,roughness:.68});
  for(const [at,aim,power,wide,far,base] of lamps) {
    const fixture=put(family,housing.clone(),at);
    fixture.scale.setScalar(size);
    const axis=vec(...aim).sub(vec(...at)).normalize();
    fixture.quaternion.setFromUnitVectors(vec(0,1,0),axis);
    const rear=vec(...at).addScaledVector(axis,-.206*size);
    const foot=base??[rear.x,.8,rear.z];
    grow(family,stem,[foot,vec(...foot).lerp(rear,.63).addScaledVector(axis,-.184*size).toArray(),
      rear.clone().addScaledVector(axis,-.123*size).toArray(),rear.toArray()],t=>size*(.031+.043*(2*t-1)**4),{steps:20,sides:8});
    const from=vec(...at).addScaledVector(axis,.184*size).toArray();
    const lamp=beam(family,{from,to:aim,tint:gold,power,wide,edge:.78,far});
    lamp.userData.size=.167*size;
    lamp.userData.noHaze=true;
    lamp.name='Amber return';
    sources.push([lamp,power]);
  }
  function illuminate(value) {
    glow.color.setRGB(2.42*value,1.10*value,.227*value);
    for(const [lamp,power] of sources)lamp.intensity=power*value;
  }
  illuminate(strength);
  return { family,illuminate };
}

/** Broad return from a submerged source. The beam is aimed into the water
 * above a pool, so illuminance falls away towards the next row of workers. */
export function waterBounce(scene,source,focus,power,reach,tint=0x96d5ff) {
  const light=beam(scene,{from:source,to:focus,tint,power,wide:1.29,edge:.83,far:reach});
  light.userData.size=.69;
  light.userData.noHaze=true;
  light.name='Light from the water';
  return light;
}

/** Three separated pools of light across the far and side banks. */
export function hallGlow(scene,{strength=1}={}) {
  const fixtures=footlights(scene,[
    [[9.74,2.48,-10.99],[8.73,3.37,-8.06],48,1.08,7.5],
    [[-4.61,2.68,-11.84],[-6.38,3.07,-8.87],57,1.07,8],
    [[-14.13,2.78,-3.15],[-11.86,3.06,-1.39],26,.92,6.7],
    [[13.32,2.53,3.46],[10.61,3.55,3.04],19,1.01,7.5]
  ],strength);
  const bounce=[
    waterBounce(scene,[8.3,1.1,.65],[11.69,3.13,1.03],136,10,0x88bdff),
    waterBounce(scene,[2.7,1.24,-7.01],[3.44,3.23,-10.47],128,10,0x84acff),
    waterBounce(scene,[-7.63,1.14,-2.51],[-11.1,2.84,-3.47],44,10,0xfeb574)
  ].map(light=>[light,light.intensity]);
  function illuminate(value) {
    fixtures.illuminate(value);
    for(const [lamp,power] of bounce)lamp.intensity=power*value;
  }
  illuminate(strength);
  return {family:fixtures.family,illuminate};
}
