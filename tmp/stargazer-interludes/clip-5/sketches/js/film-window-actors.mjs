// The same individual, build and badge in the house and out at sea. Back is
// +Y on the resting animal. Forward is −Z. Dimensions here are half-spans.
import * as T from '/three/three.module.js';
import {ease,stands,way,facing} from './draft-kit.mjs';
import {vec} from './film-forms.mjs';
import {attire} from './film-window-wear.mjs';
import {grasp} from './film-friends.mjs';
import {hand,mark,swimmer} from './film-swimmers.mjs';

export const trio={
  maker:{number:3,kind:'architects',size:1.24,build:[1.09,1.04,.918,1]},
  listener:{number:8,kind:'listeners',size:1.29,build:[.99,.94,1.054,1]},
  skeptic:{number:14,kind:'skeptics',size:1.06,build:[1.06,.75,1.045,1]}
};

/** The cells grow from the middle, the rays from the nape, the waves out
 * towards the trailing edge. Their own scattered organs remain throughout. */
function livingSign(one,kind) {
  const material=one.mesh.material,base=material.onBeforeCompile;
  const grown={value:1.2},pulse={value:1};
  material.customProgramCacheKey=()=>kind+'-growing';
  material.onBeforeCompile=shader=>{
    base(shader);
    Object.assign(shader.uniforms,{grown,pulse});
    const travel={
      architects:'length(vRest.xz-vec2(0.,-.05))*.89',
      listeners:'length(vRest.xz-vec2(0.,-.64))*.60',
      skeptics:'max(0.,.62*(vRest.z+.65)-.05*abs(vRest.x))'
    }[kind];
    shader.fragmentShader='uniform float grown,pulse;\n'+shader.fragmentShader.replace(
      'float glowLine=spots.r*2.75+spots.g*.72;',`
      float travel=${travel};
      float reached=1.-smoothstep(grown-.07,grown+.08,travel);
      float bloom=exp(-pow(abs(travel-grown+.04)*16.,2.));
      float glowLine=(spots.r*2.75+spots.g*.72)*reached*(pulse+.78*bloom);
      membrane*=reached;
      `).replace('vec3 transmitted=skin.through;',`
      vec3 transmitted=skin.through;
      // Early wings have the cool-green cast of a child. Only the growing
      // nerve colour, ripple pigment or cell wall changes that light.
      vec3 veil=max(transmitted.bgr,transmitted.rrr*vec3(.07,.31,.38));
      vec3 organColour=normalize(organTint+.005)*vec3(.83,1.16,.83);
      float turn=smoothstep(.154,.51,abs(vRest.x))*step(vSkin.x,.634);
      vec3 clearTint=1.07*transmitted.r*organColour;
      vec3 colour=mix(veil,mix(.21*transmitted,clearTint,.82),smoothstep(.0,.48,grown));
      transmitted=mix(transmitted,colour,turn);
      `);
  };
  const insignia=one.root.children.slice(2);
  const scales=insignia.map(p=>p.scale.clone());
  return (fraction,breath=1)=>{
    grown.value=-.13+1.31*fraction;
    pulse.value=breath;
    for(const [i,part] of insignia.entries()){
      const k=ease(.4,.97,fraction);
      part.visible=k>.004;
      if(!part.visible)continue;
      part.scale.copy(scales[i]).multiplyScalar(Math.max(.001,k));
    }
  };
}

export async function adult(parent,id,settings={}) {
  const shape={...trio[id],...settings};
  const one=await swimmer(parent,{...shape,kind:undefined});
  one.root.name=shape.kind+' · '+shape.number;
  mark(one.mesh.material,shape.kind,shape.strength??1,shape.transmission??1);
  const trim=attire(one,shape);
  const choose=livingSign(one,shape.kind);
  const swim=one.swim;
  one.swim=(t,pose,signal=0)=>{
    swim(t,pose);
    trim.animate(t,signal);
  };
  return Object.assign(one,{choose,trim,half:shape.size});
}

function illuminate(root,power) {
  for(const child of root.children) {
    if(child.isPointLight)child.intensity=power;
    if(child.material?.emissive?.r>.9)child.material.emissiveIntensity=2.1*power;
    if(child.isSprite)child.material.opacity=.27*Math.min(1,power);
  }
}

/** A child leans over a lamp, the fish circles a greeting, the smallest
 * slips underneath to look at the light from the other side. */
export function youngCompany({maker,listener,skeptic,lamp,fish}) {
  const grip=grasp();
  const offset=lamp.position.clone().sub(hand(maker));
  const base=lamp.quaternion.clone();
  const orbit=way([-9,1.9,-.78,7.9],[-3,3.2,.76,8.56],[-1.4,2.84,1.45,8.92],
    [0,2.59,1.55,9.12],[.82,2.38,1.44,9.25],[1.38,2.37,1.55,9.02],
    [2.3,2.82,1.48,8.77],[4.09,3.47,.66,8.29],[7.43,4.14,.2,7.76]);
  return ({time,cues})=>{
    const lit=time-cues.lamp, hello=time-cues.hello, asks=time-cues.asks;
    const t=time-37;
    const wobble=.055*Math.sin(.96*t)+.012*Math.sin(2.77*t);
    const tend=ease(-2.5,.9,lit)*(1.-ease(4.,6.,lit));
    const examine=ease(-1.,1.45,asks);
    const wave=ease(-1.16,.03,hello)*(1.-ease(1.62,3.21,hello));
    const beat=.5+.5*Math.sin(hello*5.13);
    stands(maker,[-1.22+.08*tend,.29+wobble,8.44+.066*Math.sin(.48*t)],
      [.42+.09*tend,1,-.11],[-.32,.2,1],.765);
    maker.swim(1+.78*t,{energy:.17,left:.21+.28*tend,right:.81,held:{right:grip},
      spread:.51+.4*tend,look:.24+.46*tend});
    maker.root.updateMatrix();
    const swing=.079*Math.sin(.91*t)+.13*tend*Math.sin(3.14*lit);
    const turn=new T.Quaternion().setFromAxisAngle(vec(0,0,1),swing);
    lamp.position.copy(offset).applyQuaternion(turn).add(hand(maker));
    lamp.quaternion.copy(turn).multiply(base);
    const light=ease(2.16,2.95,lit);
    const effort=.22*ease(.19,.55,lit)*(1-ease(.55,1.02,lit));
    illuminate(lamp,.045+effort+light*(1.1+.045*Math.sin(5.14*lit)));
    stands(listener,[1.4+.078*wave,.43+.06*Math.sin(.89*t),8.74+.13*Math.sin(.57*t)],
      [.18+.19*wave,1,.16],[-.04,.1,1],.804);
    listener.swim(5.4+t,{energy:.29+.22*wave,right:.53+wave*(.23+.228*beat),
      left:.19+.07*beat,spread:.7+wave*.29,palm:.31+.65*wave,look:.31+wave*.43});
    const here=orbit(hello),there=orbit(hello+.09);
    const delta=there.map((v,i)=>v-here[i]);
    delta[2]+=.018*Math.sin(t*4.65);
    fish.setMatrixAt(0,facing(here,delta,[0,1,.12],.55));
    fish.instanceMatrix.needsUpdate=true;
    fish.boundingSphere=null;
    const tilt=examine*(1.-ease(2.86,5.87,asks));
    stands(skeptic,[-.056-.12*examine,-.024-.19*tilt+.048*Math.sin(.66*t),8.87+.11*tilt],
      [-.43-.57*tilt,1,-.28], [.58-.6*tilt,.27,1],.602);
    skeptic.swim(3.8+t,{energy:.33,left:.15+.25*tilt,right:.12+.14*tilt,
      bank:-.35+.47*tilt,look:.65+.33*tilt});
  };
}

export async function grownCompany(root,tools) {
  const maker=await adult(root,'maker',{at:[-2,.09,8.4],strength:1.32});
  await tools.rest();
  const listener=await adult(root,'listener',{at:[0,.18,8.8],strength:1.18,fold:.84});
  await tools.rest();
  const skeptic=await adult(root,'skeptic',{at:[2,.1,8.39],strength:1.4});
  const friends=[maker,listener,skeptic];
  return ({time,cues})=>{
    const t=time-cues.first,chat=ease(cues.friends-2.14,cues.friends+1.,time);
    const marks=[cues.architect,cues.listener,cues.skeptic];
    for(const [i,one] of friends.entries()){
      const dt=time-marks[i],chosen=ease(-.62,2.4,dt);
      const discuss=chat*(.5+.5*Math.sin(2.87*t+1.96*i));
      const gesture=ease(-1.43,.36,dt)*(1.-ease(2.54,5.24,dt));
      const x=[-2.26,.061,2.34][i];
      const attention=gesture*(.83+.17*Math.sin((i===0?4.2:1.9)*t));
      const h=[.38,.042,.264][i]+.087*Math.sin(.69*t+3.*i);
      const toward=(1-i)*(.14+.31*chat)+.13*Math.sin(t*.41+i)-(i===2?.23*gesture:0);
      const z=[8.66,9.02,8.38][i]+.10*Math.sin(t*.41+3.*i);
      stands(one,[x*(1-.115*chat),h+.1*gesture,z],[toward,1,-.13],
        [-toward*.57,.15*chat+(i===2?.127*gesture:0),1],one.half);
      one.choose(chosen,.9+.15*Math.sin(.96*t+i));
      const left=[.28+.12*Math.sin(t*3.7),.035,.29][i]*attention;
      const right=[.19,.42,.041][i]*attention;
      one.swim(t+i*4.1,{energy:.18+.079*gesture+.17*discuss,
        left:.176+left+.31*(chat-discuss),right:.21+right+.37*discuss,
        spread:.68+.27*gesture,palm:.38+[.08,.51,.23][i]*gesture,
        point:i===0?.64*attention:0,look:.46+.22*gesture+.22*chat,
        bank:.13*Math.sin(.57*t+i)+(i===2?-.26*gesture:0),lean:i===2?.12:0});
    }
  };
}

/** Follow the physical inside of the loop until the hanging spur has
 * taken its weight. Then the thumbs let go and the hand drifts away. */
export async function homecoming(root,lamp,past) {
  const one=await adult(root,'skeptic',{at:[0,0,0],posture:{held:{right:grasp()}},strength:1.42});
  const seat=lamp.position.clone();
  // Match the grip to the childhood lamp in its own coordinates. The
  // grown palm is longer, and sits a little farther out along the curve.
  const local=past.lamp.quaternion.clone().invert();
  const hook=hand(past.maker).sub(past.lamp.position).applyQuaternion(local);
  hook.x-=.013;
  hook.y+=.018;
  const base=local.multiply(past.maker.root.quaternion).multiply(grasp().turn);
  const path=way([-.56,-2.8,-2.4,9.6,.23],[2.56,-.57,-1.5,8.72,.1],
    [4.14,.61,-1.033,7.89,-.09],[4.69,.77,-1.148,7.44,-.016],
    [5.01,...seat,0],[5.96,...seat,.032],[8.75,...seat,0]);
  const fromHand=grasp();
  return frame=>{
    const t=frame.seconds;
    const [x,y,z,tilt]=path(t);
    const release=ease(5.03,5.97,t),depart=ease(5.77,9.24,t);
    lamp.position.set(x,y,z);
    lamp.rotation.set(.056*(1-release),.29,tilt);
    stands(one,[0,0,0],[.55+.17*depart,1,-.48],[.03,.17,1],one.half);
    const pressure=grasp();
    pressure.out=[-.6,-1,.32];
    pressure.turn.copy(one.root.quaternion).invert().multiply(lamp.quaternion).multiply(base);
    pressure.fingers=fromHand.fingers.map(f=>f.map((a,i)=>a*(1-release*(i===0?.25:.81))));
    pressure.wrist.x+=.059+.095*release;
    pressure.wrist.z+=.12*release;
    one.swim(t+3.8,{energy:.31-.12*release,bank:-.13,left:.32-.12*release,
      held:{right:pressure},look:.44+.36*release});
    one.root.updateMatrix();
    const held=hook.clone().applyQuaternion(lamp.quaternion).add(lamp.position);
    one.root.position.copy(held.sub(hand(one))).add(vec(-.26*release-.57*depart,.03*release+.77*depart,.26*release+.77*depart));
    one.choose(1,.97+.09*Math.sin(.87*t));
    illuminate(lamp,2.76+.08*Math.sin(1.86*t));
  };
}
