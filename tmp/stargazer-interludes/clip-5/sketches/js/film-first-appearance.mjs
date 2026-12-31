// Enter behind the lower tiers, rise over a shoulder and look down into the
// brine. The incoming ray and the three groups of knots have separate cues.
import * as T from '/three/three.module.js';
import { makeFirst } from './film-hall.mjs';
import { markFor } from './film-blocking.mjs';
import { surface, shore } from './film-pond.mjs';
import { spring } from './film-pond-waves.mjs';
import { bronze } from '/js/materials.mjs';
import { shaft } from './film-flash.mjs';
import { vec, put, grow, oval } from './film-forms.mjs';
import { dolly, fade, pulse } from './film-architect-camera.mjs';
import {faceFocus} from './film-face-focus.mjs';
import {sharp} from './film-hall-focus.mjs';
import { moods, witnesses } from './film-witnesses.mjs';
import { watchers } from './film-gallery-watchers.mjs';

/** Places along the way of a lens, for SECONDS. Whoever makes room for it needs them. */
export function lensPath(camera,move,seconds,from=0,radius=1.9){
  return Array.from({length:12},(_,i)=>{
    move(from+seconds*i/11);
    return {at:camera.position.clone(),radius};
  });
}

export function reflectedView(renderer,set,pool) {
  const {camera,scene,bank:{mirror,light,silt}}=set;
  const reflected=new T.PerspectiveCamera(45,16/9,.08,140);
  const aim=vec(),up=vec();
  const absent=[pool,scene.getObjectByName('The old strand'),light.root,silt];
  // The reflection pass sees the actual posed swimmers above the fluid.
  return ()=>{
    reflected.position.copy(camera.position);
    reflected.position.y=2*surface-camera.position.y;
    reflected.fov=camera.fov;
    reflected.updateProjectionMatrix();
    camera.getWorldDirection(aim);
    aim.y*=-1;
    reflected.up.copy(up.set(0,1,0).applyQuaternion(camera.quaternion));
    reflected.up.y*=-1;
    reflected.lookAt(aim.add(reflected.position));
    reflected.updateMatrixWorld();
    mirror.matrix.multiplyMatrices(reflected.projectionMatrix,reflected.matrixWorldInverse);
    const before=renderer.getRenderTarget();
    const shown=absent.map(body=>body.visible);
    try{
      for(const body of absent)body.visible=false;
      renderer.setRenderTarget(mirror.target);
      renderer.clear();
      renderer.render(scene,reflected);
    }finally{
      renderer.setRenderTarget(before);
      absent.forEach((body,i)=>body.visible=shown[i]);
    }
  };
}

function illumination(set,pool){
  const {scene,bank:{seed,light,lamps,silt}}=set;
  const floor=pool.material.uniforms;
  const lights=scene.children.filter(part=>part.isLight)
    .map(lamp=>[lamp,lamp.intensity,Math.min(1,Math.hypot(lamp.position.x+9.13,lamp.position.z)/20)]);
  const rod=[-10.87,4.43,.58];
  const emitter=bronze({scale:.32,wear:1.29,silt:.09,roughness:.41});
  for(const sign of [-1,1]){
    const foot=shore(Math.PI+.056*sign,.23,.17);
    grow(scene,emitter,[foot,[-12.61,3.1,.51*sign],[-11.88,4.52,.55+.27*sign],rod],
      t=>.025+.061*(1-t)**2);
  }
  oval(scene,emitter,rod,[.17,.17,.17],18);
  const input=shaft(scene,rod,spring,{brightness:0,width:.062});
  const upper=[
    [[-3.71,4.42,11.67],0xffba66,63,17],
    [[5.87,3.74,12.18],0x839fea,94,18],
    [[-9.21,8.41,-16.34],0xffae57,238,21],
    [[7.51,8.58,-16.05],0x97acff,271,20],
    [[.34,9.12,.33],0xa791fa,295,31]
  ].map(([p,tint,power,far])=>{
    const key=put(scene,new T.PointLight(tint,power,far),p);
    key.userData.noHaze=true;
    key.userData.size=.71;
    return [key,power];
  });
  const origin=put(scene,new T.PointLight(0xfff1cd,0,4.2),spring);
  origin.userData.noHaze=true;
  const glimmer=put(scene,new T.PointLight(0x9a58ff,0,6),[3.3,5.21,7.37]);
  glimmer.userData.noHaze=true;
  const glints=input.material.uniforms.illumination.value;
  const dust=silt.material;
  dust.uniforms.strength={value:1};
  dust.fragmentShader='uniform float strength;\n'+dust.fragmentShader.replace('vec4(lit*','vec4(strength*lit*');
  return frame=>{
    const {time,cues,number}=frame, hall=number===13;
    const gallery=hall?1-fade(cues.dark-.4,cues.dark+.17,time):0;
    const falling=hall?pulse(cues.ray-.17,cues.ray+.28,cues.ray+1.04,cues.ray+1.39,time):0;
    const start=hall?cues.light:frame.from;
    // The light leaves the pool completely for Sophia's whispered sentence.
    const repeat=hall?Infinity:cues.again-.83;
    const coming=time>=repeat;
    const age=time-(coming?repeat:start),stands=coming?20:1.38;
    const counted=hall?[0,0,0]:[cues.one,cues.four,cues.nine].map(at=>2.24*fade(at-.09,at+.24,time));
    const focus=hall?0:pulse(cues.one-.38,cues.one+.03,cues.squares+1.1,cues.squares+2.45,time);
    light.show(age,{stands,number:focus,counted});
    const strength=pulse(0,.27,stands+.31,stands+.69,age);
    const fixtures=gallery*(.36+.38*fade(2.22,4.31,frame.seconds))+.97*strength;
    lamps.illuminate(fixtures);
    for(const [lamp,nominal,late] of lights){
      const wave=pulse(.38*late,.31+.48*late,stands+.39*late,stands+.27+.47*late,age);
      const standby=lamp.isHemisphereLight?.32:lamp.position.y>10?.071:0;
      lamp.intensity=nominal*(standby+(1-standby)*Math.max(wave,.27*gallery));
    }
    for(const [key,power] of upper)key.intensity=power*gallery;
    origin.intensity=9.56*falling;
    glimmer.intensity=2.46*(1-strength);
    glints.set(9.2,8.8,8.2).multiplyScalar(falling);
    const born=pulse(0,.12,stands,stands+.22,age);
    seed.hot.color.setRGB(1,.83,.51).multiplyScalar(36*born+2.46*falling);
    if(seed.flare)seed.flare.visible=born>.05;
    dust.uniforms.strength.value=.055+.33*gallery+.92*strength;
    silt.position.set(.022*(time-130),.049*Math.cos(time),.067*Math.sin(.47*time));
    floor.brineTime.value=time-131;
    floor.flux.value=Math.max(.035*gallery,.034*falling,strength);
    floor.sheen.value=.54+.31*gallery+.46*strength;
    return strength;
  };
}

export async function firstAppearance(tools){
  const marks=await markFor('14');
  const set=await makeFirst({...tools,marks,whisper:false,peopled:true});
  const {scene,camera,bank:{guide}}=set;
  const pool=scene.getObjectByName('Still water');
  const reflection=reflectedView(tools.renderer,set,pool);
  const light=illumination(set,pool);
  const place=guide.root.position.clone(), facing=guide.root.quaternion.clone(), nod=new T.Quaternion();
  const ahead=vec(0,0,-1).applyQuaternion(facing).setY(0).normalize();
  const reveal=dolly(camera,[
    [0,[1.74,5.49,19.57],[-.11,5.45,-7.62],52,-2,.13],
    [3.7,[.61,6.76,16.54],[-3.97,4.43,-6.07],54,-1,.16],
    [6.7,[1.22,10.16,15.28],[-4.29,2.15,-2.87],52,1,.17],
    [8.96,[2.42,13.65,16.14],[-1.05,1.56,.31],46,1,.16],
    [10.396,[2.85,15.03,16.78],[-.22,1.58,.95],44.41,.46,.13]
  ]);
  const answer=dolly(camera,[
    [0,[2.85,15.03,16.78],[-.22,1.58,.95],44.41,.46,.13],
    [1.17,[2.95,15.57,16.91],[0,1.58,1.15],44,0,.13],
    [2.32,[2.82,15.69,16.85],[.14,1.63,1.26],43.64,-.42,.15],
    [5.76,[2.16,15.28,16.12],[.51,1.71,1.38],43.03,-1.1,.18],
    [9.03,[1.52,14.72,15.31],[.62,1.77,1.48],42.85,-.87,.18],
    [13.59,[1.17,14.21,14.4],[.62,1.77,1.48],43.28,.32,.16],
    [16.08,[1.32,14.02,14.19],[.75,1.91,1.44],43.52,.91,.16],
    [18.84,[2.17,13.43,13.11],[1.04,1.91,1.74],43.26,1.37,.17]
  ]);
  // Nobody hangs where the lens passes, nor behind our Architect.
  const keep=[...lensPath(camera,reveal,10.4),...lensPath(camera,answer,18.9),
    {at:place,radius:2.3},{at:place.clone().add(vec(1.3,1.2,1.7)),radius:1.5}];
  const source=vec(...spring), heart=vec(1.5,1.4,.6);
  const gathered=witnesses(scene,'light',{keep});
  const above=watchers(scene,{strength:1,feel:moods.light,keepClear:a=>Math.cos(a)>.9,
    lights:[{at:129.63,dark:131.35},{at:137.56}]});
  return {...set,update(frame){
    (frame.number===13?reveal:answer)(frame.seconds);
    const strength=light(frame);
    const t=frame.time-130.8;
    gathered(frame.time,camera);
    above(frame.time);
    const lift=fade(126.31,129.7,frame.time);
    const awe=pulse(129.53,130.39,133.3,137.54,frame.time);
    const consider=pulse(136.38,138.39,140.14,142.82,frame.time);
    const beat=13.48+.48*t;
    guide.swim(beat,{glide:.66,energy:.38,left:.25+.48*lift,right:.36+.54*lift,
      gaze:[-.16*consider,.186*awe-.108*consider],cradle:{left:.34*awe,right:.27*awe-.11*consider},
      spread:.81+.08*lift,look:.53+.21*strength,bank:-.25+.046*Math.sin(.51*t)});
    guide.root.position.copy(place);
    guide.root.position.y+=.07*Math.sin(beat)+.56*(lift-1);
    guide.root.position.x+=.084*Math.cos(.87*beat);
    // The light takes it like a wave: back and up first, then nearer than before.
    const shock=pulse(129.86,130.32,130.75,132.6,frame.time), drawn=fade(131.2,133.4,frame.time);
    guide.root.quaternion.copy(facing).multiply(nod.setFromEuler(new T.Euler(.30*shock-.05*drawn,0,-.10*shock)));
    guide.root.position.addScaledVector(ahead,.42*drawn-.46*shock);
    // It has waited for years. Awe, then joy; in the dark it does not dare to breathe; and then it counts, and it is true.
    const now=frame.time, awed=pulse(129.7,130,130.8,132,now), first=pulse(130.4,131,131.5,133,now), dark=pulse(131.5,132.4,137.4,137.7,now), sure=fade(138,139.4,now);
    guide.face({wonder:Math.max(.75*awed,.3+.15*dark,.25*sure),worry:.25*fade(119,120,now)*(1-fade(129.6,129.8,now))+.28*dark,joy:Math.max(.5*first,.54*sure+.18*fade(140.4,144.4,now)),excite:.35*sure,
      lookAt:source.clone().lerp(heart,fade(135.85,136.15,now)),toward:camera,show:.35*first+.5*sure});
    camera.userData.focus=faceFocus(camera,sharp.light,now,{maker:guide});
    reflection();
  }};
}
