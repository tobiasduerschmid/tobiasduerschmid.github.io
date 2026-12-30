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

// The same spread of blue lamps remains until the instant a friend chooses.
// Increasing span changes neither who owns a light nor where it is attached.
function growUp(one,id,strength){
  const shape=trio[id], small=one.self.young;
  const build=one.self.build.clone(), grown=new T.Vector4(...shape.build);
  const colour=one.self.body.clone(), mature=being(shape.number);
  identify(one,{...shape,strength,fold:.84});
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
function offer(one,lamp,seconds,age,raise,show){
  const swing=.023*Math.sin(.93*seconds)+.12*raise*Math.sin(2.87*seconds)-.052*show;
  lamp.rotation.set(.02*Math.sin(.72*seconds),-.245+.04*Math.sin(.45*seconds),swing,'ZXY');
  const grip=lampGrip(lamp,one.root,'child',0,age);
  // The two middle pads take the weight against the inside of the ring.
  // Leave the outside fingers either side of its rolled edge throughout
  // the change of span. The skin has to clear the wire, including the web.
  const edge=.0045+.143*(1-fade(.044,.246,age));
  grip.fingers[1][0]-=edge;
  grip.fingers[4][0]+=edge;
  const seat=.000464*age+.001*age*(1-age);
  grip.offset.add(vec(0,-seat,0).applyQuaternion(lamp.quaternion));
  grip.wrist=vec(.49-.052*raise,-.22+.10*show,-.755-.125*raise-.025*show);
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

// Times relative to the maker testing its first lamp. A small low triangle
// opens to give the visitor room. The youngest comes underneath the wick.
const makerPath=track([
  [-14,-1.29,.08,8.85,.88],[-9,-1.19,.24,8.93,1.33],[-4,-1.28,.15,8.82,.82],
  [-1,-1.12,.22,8.81,.61],[.55,-1.14,.18,8.86,.77],[2.94,-1.02,.41,8.83,1.12],
  [5.7,-1.13,.29,8.81,1.01],[8.23,-1,.244,8.87,1.51],[10.91,-1.07,.24,8.83,1.15],
  [13.13,-1.20,.18,8.83,.95]
]);
// The listener swims in an arc above the others, bending to look at the
// lamp, turning out to the visitor, then looking down at the little one.
// The last column is the heading in radians from the top of the window.
const listenerPath=track([
  [-14,.15,1.06,8.20,-1.82],[-9,.29,1.24,8.28,-2.31],[-5,.39,1.32,8.19,-1.93],
  [.34,.34,1.28,8.17,-2.30],[2.53,.27,1.2,8.27,-1.91],[3.74,.31,1.25,8.13,-.806],[4.89,.08,.97,8.39,.46],
  [6.57,.17,.99,8.51,.69],[8.96,.26,1.35,8.19,2.79],[10.7,.16,1.49,8.14,3.18],
  [12.39,.07,1.35,8.19,3.41],[13.1,.09,1.29,8.15,3.43]
]);
const skepticPath=track([
  [-14,1.15,-.06,8.92,-.75],[-10,1.26,-.24,9.02,-1.32],[-6,1.11,-.23,9.01,-.86],
  [-1,1.18,-.13,8.94,-1.1],[2.8,.79,-.33,9.07,-1.42],[5.7,1.02,-.27,9.06,-.39],
  [7.3,.88,-.33,9.06,-1.15],[9.25,.428,-.396,8.58,-.28],[10.56,.5,-.31,8.62,-.44],
  [12.97,1.12,-.10,8.93,-.92]
]);

// Measured from the first conviction. Attention arrives before the arm,
// then passes across the group. Arms come down between replies.
const makerTurns=track([[-2,.95],[1,.51],[3,.18],[6,.31],[10,1.08],[14,1.42],
  [18,.77],[22,1.28],[28,.87],[31,.56],[33,1.52],[36,1.21]]);
const listenerTurns=track([[-2,3.43],[1,3.91],[5,3.78],[8,4.02],[11.5,5.98],[13,6.48],
  [16,6.86],[19,8.11],[23,8.4],[27,8.13],[30,9.13],[32,9.87],[34,9.35],[36,9.42]]);
const skepticTurns=track([[-2,-.92],[2,-1.26],[8,-.69],[12,-1.19],[16,-.65],
  [19,-.26],[23,-.19],[27,-.49],[30,-1.45],[33,-.72],[36,-1.2]]);

// The little one first tests the base, then holds the same lamp with
// its maker as an adult. The back of the left hand faces downward.
// Work in the maker's frame, then mirror the left arm for the solver.
function steady(one,lamp,support,age,seconds){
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
  const below=vec(0,-.34*support*fold,0).applyQuaternion(inv);
  below.x*=-1;
  reach.add(below);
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

export function conversation({maker,listener,skeptic,lamp,fish}){
  const grow=[growUp(maker,'maker',1.32),growUp(listener,'listener',1.18),growUp(skeptic,'skeptic',1.4)];
  return ({time:t,cues})=>{
    const child=cues.lamp!==undefined;
    const lit=t-(child?cues.lamp:40.03), hello=t-(child?cues.hello:45.64);
    const first=t-(child?57.976:cues.first);
    const age=fade(52.97,57.94,t);
    const chosen=child?[0,0,0]:[cues.architect,cues.listener,cues.skeptic].map(at=>fade(-.55,2.32,t-at));
    const chat=child?0:t-cues.friends;
    // Pass the argument from the Skeptic to the Architect. The Listener
    // answers last. By the cut to the three scratches their hands are still.
    const questioner=child?0:pulse(-2.24,-.83,-.28,1.29,chat);
    const rebuttal=child?0:pulse(-.79,.55,.98,2.67,chat);
    const answer=child?0:pulse(.05,1.32,1.83,2.94,chat);
    const meet=child?0:fade(.29,3.04,chat);
    const build=pulse(-1.69,.34,3.9,6.51,first);
    const greet=pulse(-1.11,.04,1.14,2.36,hello)+pulse(9.16,11.72,13.16,15.25,first);
    const inspect=pulse(6.95,8.66,9.48,11.61,lit)+pulse(17.31,19.79,22.1,25.5,first);
    const show=pulse(-2.12,2.91,3.71,5.24,lit)+pulse(6.32,8.52,9.16,12.01,lit)+build+meet;
    helloFish(fish,hello);
    for(let i=0;i<3;i++)grow[i](age,chosen[i],.97+.14*Math.sin(.96*t+i*2));

    const place=(one,path,adult,turn,size,phase,tilt)=>{
      const young=path(lit),[lean]=turn(first);
      const x=between(young[0],adult[0],age)+.047*Math.sin(.77*t+phase);
      const y=between(young[1],adult[1],age)+.058*Math.sin(.9*t+phase);
      const z=between(young[2],adult[2],age)+.063*Math.cos(.67*t+phase);
      const toward=between(young[3],lean,age);
      const heading=one===listener?toward:Math.atan(toward);
      const across=Math.sin(heading),up=Math.cos(heading);
      stands(one,[x,y,z],[across,up,tilt],[-.29*across,.08,1],between(size,one.half,age));
    };
    place(maker,makerPath,[-1.95+.42*meet,.14+.13*build,8.92],makerTurns,.765,0,-.24+.13*build);
    const listen=pulse(14.49,19,25.21,28.71,first);
    // Make room for both hands between the grown body and the curved
    // pane. Swim around the raised lamp before turning to the open sea.
    const arc=pulse(9.1,10.4,11.39,12.31,first)+1.59*pulse(15.4,16.84,17.83,19.65,first);
    // The Listener rises on the return stroke over the maker's left
    // wing, and leaves room for the Skeptic to swim up for the reply.
    const circle=pulse(11.26,11.81,12.92,13.94,first);
    // As he looks down at the others, lean his nose towards the glass
    // and let the long tail pass seaward of the overhanging brass cap.
    const dive=.84*pulse(-4.96,-2.7,7.15,9.8,first)+fade(27.98,29.36,first);
    const rise=.135*pulse(8.02,8.65,9.09,9.68,first)+.32*circle
      +.51*pulse(17.88,19.76,25.42,27.5,first);
    place(listener,listenerPath,[.25-.25*meet-.87*listen+.276*arc+.243*circle+.17*pulse(26,28.32,28.73,30.68,first),
      1.48+.58*meet-.59*greet+.23*arc+rise,8.354+.132*greet+.084*circle],listenerTurns,.804,2,.24+.18*greet-.66*dive);
    listener.root.position.z+=.49*dive;
    place(skeptic,skepticPath,[1.95-.97*meet,-.05+.3*inspect-.29*meet,8.99-.13*meet+.548*pulse(11.42,12.07,13.23,14.45,first)],skepticTurns,.602,4,-.21+.13*inspect);
    const sway=t-37;
    const reach=pulse(-1.23,2.7,3.9,5.6,lit)+build;
    const hold=offer(maker,lamp,lit,age,reach,show);
    const power=.029+.32*pulse(.47,.84,.96,1.47,lit)
      +fade(2.43,3.13,lit)*(1.31+.041*Math.sin(4.72*t)+.7*age);
    illuminate(lamp,power);
    maker.swim(1+.78*sway,{energy:.24+.12*reach,left:.22+.218*build+.33*rebuttal,right:.8,
      held:{right:hold},gaze:[.126+.131*show-.16*rebuttal,-.13+.15*greet+.21*answer],cradle:{right:.16*show,left:-.067*reach},
      spread:.69+.24*show,look:.46+.34*show,bank:.13*Math.sin(.75*t),point:.54*build});
    // The youngster's elbow sinks as the outer rays grow. A hard switch
    // between wrist poses would show up halfway through the pull-back.
    const beat=between(hello-.32,first-12.5,age);
    const hand=greeting(beat,greet,false);
    if(age<1){
      const little=greeting(beat,greet,true);
      hand.wrist.lerp(little.wrist,1-age);
      hand.turn.slerp(little.turn,1-age);
    }
    const response=pulse(3.15,4.31,5,7.83,first)+pulse(21,23,24,25.9,first);
    // The right palm follows the path around the outer rib. Keep the
    // other hand below the fan and let the wing carry the last reply.
    listener.swim(5.4+sway,{energy:.24+.19*greet+.17*answer,held:{right:hand},
      gaze:[.24*greet-.176*show+.195*inspect+.061*answer,.13*greet+.07*response-.13*rebuttal],cradle:{right:.32*greet-.066*answer,left:-.12*show+.08*response},
      left:.19+.107*response+.083*answer,spread:.75+.24*greet,palm:.33+.66*greet,
      bank:-.14*Math.sin(.54*t)+.18*greet-.17*answer,look:.33+.42*greet},greet);
    const question=pulse(7.57,8.88,9.8,11.14,lit)+pulse(19.75,21.26,22.51,24.21,first);
    const asks=child?t-cues.asks:20;
    const support=pulse(-1.02,.84,2.22,3.47,asks)+meet;
    const palm=steady(skeptic,lamp,support,age,t);
    skeptic.swim(3.8+sway,{energy:.27+.207*inspect,held:{left:palm},
      right:.14+.31*question+.44*questioner,spread:.87,palm:.52*question,
      gaze:[-.127-.122*inspect+.09*questioner,.14*greet-.19*question+.106*answer],cradle:{left:-.175*inspect,right:.094*greet},
      bank:-.26+.52*inspect+.087*Math.sin(t*1.1),look:.56+.37*inspect});
  };
}
