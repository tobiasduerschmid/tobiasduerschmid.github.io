// One uninterrupted visit to the sill. Positions are in the frame of the
// round window, with +Z into the sea. All three answer the same object,
// first a little hanging light, then each other's gestures.
import * as T from '/three/three.module.js';
import {facing,stands} from './draft-kit.mjs';
import {fade,pulse,track,between} from './film-architect-camera.mjs';
import {greeting,identify,illuminate,trio} from './film-window-actors.mjs';
import {lampGrip} from './film-lamp.mjs';
import {being} from './pair-builder.mjs';
import {vec} from './film-forms.mjs';
import {swimCourse} from './film-swim-course.mjs';
import {courses,looks} from './film-window-places.mjs';
import {eyesOn,feelings,feltAt,sharp} from './film-window-feelings.mjs';
import {crown,gazeOf} from './film-glances.mjs';
import {faceFocus} from './film-face-focus.mjs';

// The same spread of blue lamps remains until the instant a friend chooses.
// Increasing span changes neither who owns a light nor where it is attached.
function growUp(one,id,strength){
  const shape=trio[id], small=one.self.young;
  const build=one.self.build.clone(), grown=new T.Vector4(...shape.build);
  const colour=one.self.body.clone(), mature=being(shape.number);
  identify(one,{...shape,strength});
  return (age,chosen,breath)=>{
    one.skin.moving.child.value=small*(1-age);
    one.limbs.grow(age);
    one.self.build.copy(build).lerp(grown,age);
    one.self.body.copy(colour).lerp(mature.body,chosen);
    one.self.nicks.copy(mature.nicks);
    one.self.nicks.y*=age;
    one.self.nicks.w*=age;
    one.coat.value=1-chosen;
    one.shine({strength:between(3.75,.58,chosen),screen:1080});
    one.choose(chosen,breath);
  };
}

// The maker keeps the two middle fingers through the loop. Only the wrist
// leads. The lower end of the lamp trails the upstroke and settles in water.
// POINT lifts it over their heads to make a point. KNOCK: how far a tap has set it swinging.
function offer(one,lamp,seconds,{age,raise,show,point,knock}){
  const swing=.023*Math.sin(.93*seconds)+.12*raise*Math.sin(2.87*seconds)-.052*show+knock;
  lamp.rotation.set(.02*Math.sin(.72*seconds),-.245+.04*Math.sin(.45*seconds),swing,'ZXY');
  const grip=lampGrip(lamp,one.root,'child',0,age);
  // The two middle pads take the weight against the inside of the ring.
  // Leave the outside fingers either side of its rolled edge throughout
  // the change of span. The skin has to clear the wire, including the web.
  const edge=.0045+.143*(1-fade(.044,.246,age));
  // Let the two small thumbs straddle the handle before the hand grows.
  for(const digit of [0,5])grip.fingers[digit][0]+=.17*(1-age);
  grip.fingers[1][0]-=edge;
  grip.fingers[4][0]+=edge;
  const seat=.000464*age+.001*age*(1-age);
  grip.offset.add(vec(0,-seat,0).applyQuaternion(lamp.quaternion));
  grip.wrist=vec(.49-.052*raise-.29*point,-.22+.10*show,-.755-.125*raise-.025*show-.21*point);
  grip.out=[1,-.47,-.06];
  one.root.updateMatrix();
  lamp.position.copy(grip.wrist).applyMatrix4(one.root.matrix).sub(grip.offset);
  return grip;
}

// A fish comes up beside the open hand, brakes and turns in the water.
// Its nose follows a half-stroke ahead of its tail.
const visit=track([
  [-12,4.8,-1.6,8.2],[-6,3.8,.83,8.47],[-2.1,2.4,1.68,8.63],
  [-.85,1.65,1.92,8.82],[.18,1.18,1.85,8.94],[.84,1.09,1.67,8.68],
  [1.52,1.55,1.55,8.34],[3.08,2.79,1.02,8.38],[6.3,5.93,.9,7.92]
]);
function helloFish(fish,t){
  fish.root.visible=t>-12&&t<6.3;
  if(!fish.root.visible)return;
  const at=visit(t),next=visit(t+.065);
  const wag=.015*Math.sin(11*t)*pulse(-6,-2,2,6,t);
  const direction=next.map((value,i)=>value-at[i]);
  direction[2]+=wag;
  const brake=pulse(-.82,-.14,.39,1.19,t);
  const pose=facing(at,direction,[0,1,.16*Math.cos(3.2*t)+.28*brake],.598);
  pose.decompose(fish.root.position,fish.root.quaternion,fish.root.scale);
  fish.swim(t*11.34-2.31*fade(-.74,.41,t)+2.86*fade(.41,1.67,t),brake);
}

// They argued every single night. Each gesture answers the last one: the
// lamp goes up, two arms fly open, a palm knocks twice at the light.
// And then nobody has anything more to say. Seconds of the film.
const quarrel=t=>({
  point:pulse(89.72,90.42,91.2,92.45,t),
  objection:pulse(90.55,91.2,91.95,92.95,t),
  // The palm comes up under the lamp, and stays when the quarrel is over.
  support:fade(91.05,91.75,t),
  tilt:pulse(91.1,91.7,92.35,93.3,t),
  taps:pulse(91.72,91.86,91.86,92.02,t)+pulse(92.1,92.24,92.24,92.42,t),
  knock:[91.93,92.32].reduce((sum,at)=>sum+(t<at?0:.085*Math.sin(5.6*(t-at))*Math.exp(-1.25*(t-at))),0),
  peace:fade(92.2,93.7,t)
});

// The little one first tests the base, then holds the same lamp with
// its maker as an adult. The back of the left hand faces downward.
// Work in the maker's frame, then mirror the left arm for the solver.
// TAP: from 0 to 1 the hand draws back from the lamp and the fingers fold for a knock.
function steady(one,lamp,{support,age,seconds,tap}){
  const {root}=one;
  const target=vec(0,-.19,0).applyQuaternion(lamp.quaternion).add(lamp.position);
  const along=vec(-1,0,-.28).normalize(),back=vec(0,-1,0);
  const frame=new T.Matrix4().makeBasis(back.clone().cross(along),back,along);
  const inv=root.quaternion.clone().invert();
  const turn=inv.clone().multiply(lamp.quaternion).multiply(new T.Quaternion().setFromRotationMatrix(frame));
  const wrist=target.sub(root.position).applyQuaternion(inv).divide(root.scale);
  wrist.x*=-1;
  turn.y*=-1;
  turn.z*=-1;
  // The child's broad wrist is slightly shorter along the fingers.
  const pad=vec(0,-.03648+.01762*age,(.181+.042*age)*(.92+.08*age));
  wrist.sub(pad.applyQuaternion(turn));
  // Fold the thumb pair under the edge and open the longer digits first.
  const fold=1-support;
  const fingers=[[-.32,.104],[-.115,.083],[.104,.084],[.335,.098]]
    .map(([fan,curl])=>[fan,curl+.23*fold,.065+.065*age+.34*fold,.11+.1*age+.4*fold]);
  const thumb=[1.179+(.296-.38*age)*support,.093+.16*age,.62,.087+.23*fold,.126+.28*fold];
  const rest=vec(.392,-.47+.025*Math.sin(seconds),-.16);
  const loose=new T.Quaternion().setFromEuler(new T.Euler(1.71,.73,.62,'YXZ'));
  const reach=rest.lerp(wrist,support);
  const below=vec(0,-.34*support*fold-.085*tap,0).applyQuaternion(inv);
  below.x*=-1;
  reach.add(below);
  // The young arm sweeps clear of the wing on its way under the lamp.
  const swing=(1-age)*support*fold;
  reach.y-=.9*swing;
  reach.x+=.38*swing;
  // Drift forward the last few centimetres rather than pulling the arm
  // past full extension as the lamp swings. Keep a little elbow bend.
  const offset=reach.clone().sub(one.limbs.shoulder);
  const extra=offset.length()-.941*one.limbs.reach;
  if(extra>0){
    offset.setLength(extra);
    reach.sub(offset);
    offset.x*=-1;
    root.position.add(offset.multiply(root.scale).applyQuaternion(root.quaternion));
  }
  return {wrist:reach,turn:loose.slerp(turn,support),
    out:[1,-.84,.43],fingers:[thumb,...fingers,thumb]};
}

const folded=vec(.375,-.395,-.127);
/** The gesture of its greeting. WIDE throws the arm open to the side, for somebody who will not have it. */
function thrown(t,up,wide){
  const hand=greeting(t,up,false);
  hand.wrist.x+=.10*wide;
  hand.wrist.z+=.15*wide;
  return hand;
}
/** The other arm lies folded under the breast until it is needed. It first
 * drops away from there and only then rises: straight across, its elbow would snap over. */
function unfolded(t,up,wide){
  const hand=thrown(t,up,wide);
  hand.wrist.lerp(folded,1-fade(0,.42,up));
  return hand;
}

/** CAMERA has to stand where it will be drawn from before each call. The faces turn a little towards it. */
export function conversation({maker,listener,skeptic,lamp,fish,camera}){
  const grow=[growUp(maker,'maker',1.32),growUp(listener,'listener',1.18),growUp(skeptic,'skeptic',1.4)];
  const course=Object.fromEntries(Object.entries({maker,listener,skeptic})
    .map(([name,one])=>[name,swimCourse({swimmer:one,size:one.half,stations:courses[name]})]));
  const childhood={maker:.765,listener:.804,skeptic:.602};
  return ({time:t,cues})=>{
    const child=cues.lamp!==undefined;
    const lit=t-(child?cues.lamp:40.03), hello=t-(child?cues.hello:45.64);
    const first=t-(child?57.976:cues.first);
    const age=fade(52.97,57.94,t);
    const chosen=child?[0,0,0]:[cues.architect,cues.listener,cues.skeptic].map(at=>fade(-.55,2.32,t-at));
    const {point,objection,support:palmUnder,tilt,taps,knock,peace}=quarrel(t);
    const build=pulse(-1.69,.34,3.9,6.51,first);
    const greet=pulse(-1.11,.04,1.14,2.36,hello)+pulse(9.16,11.72,13.16,15.25,first);
    const inspect=pulse(6.95,8.66,9.48,11.61,lit)+pulse(17.31,19.79,22.1,25.5,first);
    const show=pulse(-2.12,2.91,3.71,5.24,lit)+pulse(6.32,8.52,9.16,12.01,lit)+build+.5*point;
    helloFish(fish,hello);
    for(let i=0;i<3;i++)grow[i](age,chosen[i],.97+.14*Math.sin(.96*t+i*2));

    // The strokes bring them from place to place.
    const now={};
    for(const [name,one] of Object.entries({maker,listener,skeptic})){
      const {place,nose,back,swim}=course[name](t);
      stands(one,place,nose,back,between(childhood[name],one.half,age));
      // Come alongside the light to question it. The supporting hand stays in
      // lamp space, leaving the face clear when the other two turn to listen.
      if(name==='skeptic') one.root.position.addScaledVector(vec(.445,.185,.245),pulse(89.52,91.43,92.55,93.71,t));
      // Bank up into the clear water before turning to greet the fish.
      if(name==='listener') one.root.position.addScaledVector(vec(.225,.473,-.255),pulse(43.32,44.26,44.47,45.73,t));
      now[name]=swim;
    }
    const reach=pulse(-1.23,2.7,3.9,5.6,lit)+build;
    const hold=offer(maker,lamp,lit,{age,raise:reach,show,point,knock});
    const power=.029+.32*pulse(.47,.84,.96,1.47,lit)
      +fade(2.43,3.13,lit)*(1.31+.041*Math.sin(4.72*t)+.7*age);
    illuminate(lamp,power);
    const places={maker:crown(maker),listener:crown(listener),skeptic:crown(skeptic),lamp:lamp.position,
      fish:fish.root.position,glass:vec(0,.4,6.6),sea:vec(1.4,2.6,14)};
    const poses=(one,name,{gaze:[aside=0,lift=0]=[],cradle:{left=0,right=0}={},...pose})=>{
      const swim=now[name], looking=gazeOf(one,looks[name],t,places);
      return {...swim,...pose,energy:swim.energy+(pose.energy??0),bank:swim.bank+(pose.bank??0),
        gaze:[swim.gaze[0]+looking[0]+aside,swim.gaze[1]+looking[1]+lift],
        cradle:{left:swim.cradle.left+left,right:swim.cradle.right+right}};
    };

    maker.swim(now.maker.seconds,poses(maker,'maker',{left:.22+.218*build+.22*point,right:.8,
      held:{right:hold},gaze:[0,.05*show+.07*point],cradle:{right:.16*show-.10*peace,left:-.067*reach},
      spread:.69+.24*show,look:.46+.34*show+.36*peace,point:.54*build}));
    // The youngster's elbow sinks as the outer rays grow. A hard switch
    // between wrist poses would show up halfway through the pull-back.
    const beat=between(hello-.32,first-12.5,age);
    const hand=thrown(beat,Math.max(greet,objection),objection);
    if(age<1){
      const little=greeting(beat,greet,true);
      hand.wrist.lerp(little.wrist,1-age);
      hand.turn.slerp(little.turn,1-age);
    }
    const response=pulse(3.15,4.31,5,7.83,first)+pulse(21,23,24,25.9,first);
    // The right palm follows the path around the outer rib. Keep the
    // other hand below the fan and let the wing carry the last reply.
    listener.swim(now.listener.seconds,poses(listener,'listener',{held:{right:hand,left:unfolded(beat+.7,Math.max(.3*response,objection),objection)},
      gaze:[0,.06*greet+.10*objection],cradle:{right:.32*greet+.12*objection-.10*peace,left:-.12*show*(1-peace)+.08*response+.12*objection-.10*peace},
      spread:.75+.24*greet,palm:.33+.66*greet,
      look:.33+.42*greet+.24*objection+.30*peace}),Math.min(1,greet+.7*objection));
    const question=pulse(7.57,8.88,9.8,11.14,lit)+pulse(19.75,21.26,22.51,24.21,first);
    const asks=child?t-cues.asks:20;
    const support=pulse(-1.02,.84,2.22,3.47,asks)+palmUnder;
    const palm=steady(skeptic,lamp,{support,age,seconds:t,tap:taps});
    skeptic.swim(now.skeptic.seconds,poses(skeptic,'skeptic',{energy:.10*inspect,held:{left:palm},
      right:.14+.31*question,spread:.87,palm:.52*question,
      gaze:[-.10*inspect-.20*tilt,.08*greet-.12*question+.06*tilt],cradle:{left:-.175*inspect-.10*peace,right:.094*greet-.10*peace},
      bank:.32*inspect-.25*tilt,look:.56+.30*inspect+.30*peace}));
    for(const [name,one] of Object.entries({maker,listener,skeptic})){
      const feeling=feltAt(feelings[name],t);
      if(name==='listener'){
        // As the body banks to greet the fish or turn back to the Maker, let the eyes lead.
        const bank=pulse(43.6,43.97,44.32,44.69,t)+pulse(88.31,88.68,89.03,89.40,t);
        feeling.show*=1-.83*bank;
      }
      const sight=eyesOn(looks[name],t,places,one.root.parent);
      if(name==='maker'){
        // Hold the first light for a breath. Blink as the eyes leave the bright glass.
        const share=pulse(41.76,42.54,43.27,44.36,t);
        feeling.show*=1-.18*share;
        feeling.tilt=(feeling.tilt??0)-.31*share;
        feeling.still=pulse(42.02,42.27,43.06,43.36,t);
        sight.blink=Math.max(sight.blink,pulse(42.96,43.047,43.075,43.21,t));
      }
      one.face({...feeling,...sight,toward:camera});
    }
    camera.userData.focus=faceFocus(camera,sharp,t,{maker,listener,skeptic});
  };
}
