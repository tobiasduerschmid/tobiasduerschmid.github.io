// The same individual, build and badge in the house and out at sea. Back is
// +Y on the resting animal. Forward is −Z. Dimensions here are half-spans.
import * as T from '/three/three.module.js';
import {ease,stands,way} from './draft-kit.mjs';
import {vec} from './film-forms.mjs';
import {attire} from './film-window-wear.mjs';
import {lampGrip} from './film-lamp.mjs';
import {mark,swimmer} from './film-swimmers.mjs';
import {growEars} from './film-listener-sign.mjs';
import {eyesOn,feltAt,waiting,waitingLooks} from './film-window-feelings.mjs';
import {faceFocus} from './film-face-focus.mjs';

export const trio={
  maker:{number:3,kind:'architects',size:1.24,build:[1.09,1.04,.918,1]},
  listener:{number:8,kind:'listeners',size:1.29,build:[.99,.94,1.054,1]},
  skeptic:{number:14,kind:'skeptics',size:1.06,build:[1.06,.75,1.045,1]}
};

/** The cells grow from the middle, the rays from the nape, the waves out
 * towards the trailing edge. Their own scattered organs remain throughout. */
function livingSign(one,kind,mount) {
  const material=one.mesh.material,base=material.onBeforeCompile;
  const grown={value:1.2},pulse={value:1};
  material.customProgramCacheKey=()=>kind+(one.coat?'-coming-of-age':'-growing');
  material.onBeforeCompile=shader=>{
    base(shader);
    Object.assign(shader.uniforms,{grown,pulse});
    const travel={
      architects:'length(vRest.xz-vec2(0.,-.05))*.89',
      listeners:'length(vRest.xz-vec2(0.,-.64))*.60',
      skeptics:'max(0.,.62*(vRest.z+.65)-.05*abs(vRest.x))'
    }[kind];
    shader.fragmentShader='uniform float grown,pulse;\n'+shader.fragmentShader.replace(
      'diffuseColor.rgb*=1.-spots.b*.86;\n      float glowLine=spots.r*2.75+spots.g*.72;',`
      float travel=${travel};
      float reached=1.-smoothstep(grown-.07,grown+.08,travel);
      float bloom=exp(-pow(abs(travel-grown+.04)*16.,2.));
      float glowLine=(spots.r*2.75+spots.g*.72)*reached*(pulse+.78*bloom);
      diffuseColor.rgb*=1.-spots.b*.86*reached;
      membrane*=reached;
      `).replace('vec3 transmitted=skin.through;',`
      vec3 transmitted=skin.through;
      // Early wings have the cool-green cast of a child. Only the growing
      // nerve colour, ripple pigment or cell wall changes that light.
      vec3 organColour=normalize(organTint+.005)*vec3(.83,1.16,.83);
      float turn=smoothstep(.154,.51,abs(vRest.x))*step(vSkin.x,.634)*reached;
      vec3 clearTint=1.07*transmitted.r*organColour;
      vec3 colour=mix(transmitted,mix(.21*transmitted,clearTint,.82),smoothstep(.0,.48,grown));
      transmitted=mix(transmitted,colour,turn);
      `);
  };
  const size=mount.scale.clone();
  return (fraction,breath=1)=>{
    grown.value=-.13+1.31*fraction;
    pulse.value=breath;
    // The ears turn with the lights, from the first of them to the last.
    if(kind==='listeners')growEars(one,ease(.10,.92,fraction));
    const k=ease(.4,.97,fraction);
    mount.visible=k>.004;
    mount.scale.copy(size).multiplyScalar(Math.max(.001,k));
  };
}

export async function adult(parent,id,settings={}) {
  const shape={...trio[id],...settings};
  const one=await swimmer(parent,{...shape,kind:undefined});
  return identify(one,shape);
}

/** Keep a child's actual pattern of lights and armature under its new sign. */
export function identify(one,shape){
  one.root.name=shape.kind+' · '+shape.number;
  mark(one.mesh.material,shape.kind,shape.strength??1,shape.transmission??1);
  const trim=attire(one,shape);
  const choose=livingSign(one,shape.kind,trim.mount);
  const swim=one.swim;
  one.swim=(t,pose,signal=0)=>{
    swim(t,pose);
    trim.animate(t,signal,pose.gaze??[0,0]);
  };
  return Object.assign(one,{choose,trim,half:shape.size});
}

export function illuminate(root,power) {
  for(const child of root.children) {
    if(child.isPointLight)child.intensity=power;
    if(child.material?.emissive?.r>.9)child.material.emissiveIntensity=2.1*power;
    if(child.isSprite)child.material.opacity=.27*Math.min(1,power);
  }
}

// The same gesture to a fish as a child, then to the stars as an adult.
// Lead with the wrist, let the web open and leave the last small wave
// unfinished. The elbow stays below the light-sensitive wing.
export function greeting(t,up,young=false){
  const open=up*up*(3-2*up),bend=1-open;
  const stroke=(at,duration)=>ease(at,at+duration,t);
  const wave=up*(stroke(-1.12,.54)-1.86*stroke(-.59,.58)+1.4*stroke(-.01,.57)-.54*stroke(.63,.8));
  // Lift around the outermost illuminated rib. The leading thumb clears
  // it before the palm turns back over the crown, on both strokes.
  const around=young?0:.235*Math.sin(Math.PI*up**1.64);
  const sink=young?0:1-ease(0,.56,up);
  const wrist=vec(.47+.085*up+around+.061*wave,-.615+.54*up-.066*sink,-.24-(young?.657:.665)*up+.019*wave+.14*sink);
  // At rest the fingertips trail down in the water. Start uncurling
  // beneath the surface so wrist and web break the meniscus together.
  const turn=new T.Quaternion().setFromEuler(new T.Euler(Math.PI-.68+1.18*open-.56*sink,.05-.246*wave,.13+.09*wave,'YXZ'));
  // At rest the fingers are spread already. More than a few degrees
  // beyond that tears the skin between their knuckles.
  const finger=(fan,i)=>{
    const curl=bend*(.386+.085*i)+.096+.056*Math.sin(t*3.21+i*1.34);
    return [.35*fan*(.61+.39*open),curl*.64,curl*.86,curl*.46];
  };
  return {wrist,turn,out:[1,-.85,.06],fingers:[
    [1.26-.30*bend,.073+.19*bend,.56,.061+.47*bend,.049+.19*bend],
    finger(-.268,0),finger(-.075,1),finger(.082,2),finger(.255,3),
    [1.30-.29*bend,.074+.19*bend,.53,.124+.51*bend,.06+.23*bend]
  ]};
}

/** Follow the physical inside of the loop until the hanging spur has
 * taken its weight. Then the thumbs let go and the hand drifts away. */
export async function homecoming(root,lamp,camera) {
  const one=await adult(root,'skeptic',{at:[0,0,0],posture:{held:{}},strength:1.42});
  const seat=lamp.position.clone();
  const path=way([-.56,-2.8,-2.4,9.6,.23],[2.56,-.57,-1.5,8.72,.1],
    [4.14,.61,-1.033,7.89,-.09],[4.69,.77,-1.148,7.44,-.016],
    [5.01,...seat,0],[5.96,...seat,.032],[8.75,...seat,0]);
  return frame=>{
    const t=frame.seconds;
    const [x,y,z,tilt]=path(t);
    const release=ease(5.03,5.97,t),depart=ease(5.77,9.24,t);
    // Feed the loop down over the spur before withdrawing the fingers.
    const clear=ease(4.36,4.75,t)*(1-ease(4.75,5.01,t));
    lamp.position.set(x-.022*clear,y+.03*clear,z);
    lamp.rotation.set(.056*(1-release),.29,tilt);
    stands(one,[0,0,0],[.55+.17*depart,1,-.48],[.03,.17,1],one.half);
    const hold=lampGrip(lamp,one.root,'sill',release);
    const away=ease(5.64,6.57,t);
    hold.wrist=vec(.487+.046*release,-.317+.092*release,-.856+.16*release);
    hold.out=[1,-.42,-.06];
    // Keep the free hand close to the breast, clear of the fins in profile.
    one.swim(t+3.8,{energy:.31-.12*release,bank:-.13,left:.177+.023*release,
      gaze:[.183*release,-.164*away+.084*depart],cradle:{right:-.12*away,left:.08*depart},
      held:{right:hold},look:.44+.36*release});
    const wrist=hold.wrist.clone().multiplyScalar(one.half).applyQuaternion(one.root.quaternion);
    one.root.position.copy(lamp.position).add(hold.offset).sub(wrist)
      // It only drifts back a little and stays, looking out: whoever waits is in no hurry to leave.
      .add(vec(-.20*away-.10*depart,-.13*away-.12*depart,.26*away+.30*depart));
    one.face({...feltAt(waiting,t),...eyesOn(waitingLooks,t,{lamp:lamp.position,sea:vec(-3.5,1.6,15)},root),toward:camera});
    // The hand and the lamp while it hangs it, then its eyes.
    camera.userData.focus=faceFocus(camera,[[-9,'face'],[3.2,null],[5.7,'face']],t,{face:one});
    one.choose(1,.97+.09*Math.sin(.87*t));
    illuminate(lamp,2.76+.08*Math.sin(1.86*t));
  };
}
