// Portrait marks are angular offsets from each listener's chair, in metres and degrees.
import * as T from '/three/three.module.js';
import {vec,look,openingFor} from './film-optics.mjs';
import {casting,seats} from './film-dialogue.mjs';
import {fade,between} from './film-architect-camera.mjs';

export const glassFrame=[.2475,.44];
export function handTime(time){
  return .55+.009*(1-Math.exp(-.28*time))+.125*fade(5.21,10.11,time);
}
export function pullback(camera,front,back){
  const fov=between(34,41.75,back);
  const start=glassFrame[0]*.4995/Math.tan(17*Math.PI/180);
  const lens=front.clone();
  lens.z+=start+.0047;
  lens.lerp(vec(.691,1.758,2.453),back);
  lens.x+=.025*Math.sin(back*Math.PI);
  const aim=front.clone().lerp(vec(.684,1.328,.178),back);
  look(camera,lens.toArray(),aim.toArray(),{fov,aperture:.054*back,
    focus:lens.distanceTo(front)+.161*back});
}

// The long conversation modulates the scale of the four established views.
// Keep the same side of each eyeline as the listener leans in to answer.
const coverageMarks={
  2:[11,.981,-.073,27.1,.018], 3:[-14,.852,-.044,28.85,.014],
  4:[6,.875,-.105,28,-.047], 6:[17,.88,-.048,28,.043],
  18:[5,.924,-.104,28,-.061],
  47:[2,1.045,-.04,30,-.041], 48:[-9,.941,.016,28,.055],
  50:[17,1.034,.026,29,-.054], 52:[-9,.97,.041,26,-.063],
  57:[14,.95,-.067,29,-.038],
  58:[-18,1.54,-.022,20.4,.042], 59:[14,.91,-.08,27,-.055], 60:[1,1.059,-.098,30,.057],
  61:[-4,1.016,-.036,29,-.067], 62:[11,.97,.021,27,-.064],
  65:[7,1.027,.048,32,-.031], 67:[-21,.85,.039,28,.049],
  70:[-13,1.226,-.081,34,-.101], 71:[-4,1.134,-.03,31,-.053],
  72:[9,1.17,.017,32,-.058], 74:[-12,1.015,-.015,29,.014]
};

// Stay close to each speaker for the four replies. The eyes
// cross the lens as the speaker changes listeners. Leave some space to
// turn into the next question and stay outside the portable lamp.
const replies={
  53:[14,4,.893,.966,-.063,-.039,26.94,.016],
  54:[-12,14,.854,.921,-.061,.031,25.46,-.017],
  55:[8,17,.873,.929,-.018,.023,24.85,.029],
  56:[10,-9,.871,.959,-.056,.003,24.81,.009]
};

function replyCamera(camera,frame,eyes,who,side,aim,lens){
  const mark=replies[frame.number];
  if(!mark)return false;
  const [start,end,from,to,low,high,fov,lead]=mark;
  const p=frame.seconds/frame.duration;
  const t=p*.34+.66*fade(-.058,1.072,p);
  const yaw=T.MathUtils.degToRad(seats[who]+between(start,end,t));
  side.set(Math.cos(yaw),0,-Math.sin(yaw));
  const distance=between(from,to,t)-.025*Math.sin(p*Math.PI);
  const y=between(low,high,t)-.014*Math.sin(p*Math.PI);
  lens.set(Math.sin(yaw)*distance,y,Math.cos(yaw)*distance).add(eyes);
  aim.copy(eyes).addScaledVector(side,lead);
  aim.y-=frame.number===53?.012:.032;
  look(camera,lens.toArray(),aim.toArray(),{fov,aperture:.206,focus:lens.distanceTo(eyes)-.008});
  return true;
}

// The marks above were made with a short lens a metre from the face. A portrait is taken from farther away with a longer lens: the camera
// goes back along the line on which it sees the eyes, so whoever looked into the lens still does. The angle narrows by as much, and the
// camera turns by the degree or two that keep the eyes at their place: everything as far away as they are stays as large as it was.
// Noses, cheeks and the room behind get the proportions of a portrait. Metres and degrees; `glass` is the radius of the
// opening, one for all: the smaller the piece of the world in the picture, the larger the discs behind it.
const portrait={angle:15.5,nearest:1.7,farthest:2.4,glass:.02,head:.25},near=.015;
// The three signs in the window behind Sophia are what she asks about. They stay readable.
const glasses={58:.002};
// How far before the eyes the view begins. Elsewhere it begins where the short lens stood, so nothing new comes before the face; here
// the table lamp or the tips of the light flowers would still stand in a corner, which the short lens left out.
const clearance={3:.36,48:.36,56:.36,67:.36,71:.5,72:.5,74:.61};
const halfAngle=degrees=>Math.tan(T.MathUtils.degToRad(degrees/2));
/** How many times farther away than its mark the camera of shot NUMBER stands. */
function retreat(number){
  const [metres,fov]=replies[number]?[(replies[number][2]+replies[number][3])/2,replies[number][6]]:[coverageMarks[number][1],coverageMarks[number][3]];
  return T.MathUtils.clamp(metres*halfAngle(fov)/halfAngle(portrait.angle),portrait.nearest,portrait.farthest)/metres;
}
// Trial, only with &frame=tight in the address: Sophia nearer in two shots, her face 48 % of the height of the picture as in clip 2.
// Each row: size of the piece of the world against the usual frame, then where her eyes lie (0 the middle, 1 right or upper edge).
// In "Then where are they?" the lamp is out of the picture at first; the frame opens onto it while she turns to it.
const near48=new URLSearchParams(globalThis.location?.search??'').get('frame')==='tight';
const closer={
  3:()=>[.81,-.05,.15],
  74:t=>{const open=fade(682.05,684.2,t);return [between(.68,.95,open),between(-.24,.15,open),between(.15,.1,open)];}
};
const ahead=vec(),kept=vec(),turn=new T.Quaternion();
function fromAfar(camera,eyes,number,time){
  const times=retreat(number),seen=ahead.copy(eyes).applyMatrix4(camera.matrixWorldInverse.copy(camera.matrixWorld).invert());
  const before=-seen.z,after=before*times,clear=clearance[number];
  const [scale,x,y]=near48&&closer[number]?.(time)||[1],half=before*halfAngle(camera.fov)*scale;
  camera.position.sub(eyes).multiplyScalar(times).add(eyes);
  // Where the eyes have to lie before the longer lens to be at the same place in the picture, and the turn from there to where they are.
  if(x===undefined)kept.set(seen.x/times,seen.y/times,seen.z).normalize();
  else kept.set(x*half*camera.aspect,y*half,-after).normalize();
  camera.quaternion.multiply(turn.setFromUnitVectors(kept,seen.normalize()));
  camera.updateMatrixWorld();
  camera.fov=T.MathUtils.radToDeg(2*Math.atan(half/after));
  camera.near=near+after-(clear??before);
  camera.updateProjectionMatrix();
  camera.userData.focus=after;
  camera.userData.aperture=openingFor((glasses[number]??portrait.glass)/(2*half),after);
  camera.userData.head=portrait.head;
}

export function coverage(camera,targets){
  const marked=onMarks(camera,targets);
  return frame=>{
    camera.near=near;
    camera.userData.head=0;
    marked(frame);
    if(frame.view==='single')fromAfar(camera,targets[casting[frame.person]],frame.number,frame.time);
  };
}
function onMarks(camera,targets){
  const side=vec(),aim=vec(),lens=vec();
  return frame=>{
    const {time:t,number,seconds,duration,view,person}=frame;
    const s=(seconds/duration-.5)*(frame.later?.4:1);
    if(view==='single'){
      const subject=casting[person];
      if(replyCamera(camera,frame,targets[subject],subject,side,aim,lens))return;
      const [turn,r,y,fov,offset]=coverageMarks[number];
      const yaw=T.MathUtils.degToRad(seats[subject]+turn+s*3);
      const eyes=targets[subject],near=r-.042*s;
      lens.set(Math.sin(yaw)*near,y+.01*s,Math.cos(yaw)*near).add(eyes);
      side.set(Math.cos(yaw),0,-Math.sin(yaw));
      aim.copy(eyes).addScaledVector(side,offset+.01*s);
      aim.y-=number===2?.075:frame.later?.079:.049;
      if(number===58){
        const audience=fade(579.27,581.15,t);
        lens.copy(targets.us);
        aim.y+=.021*audience;
        aim.addScaledVector(side,.061*audience);
        look(camera,lens.toArray(),aim.toArray(),{fov:20.4-4.2*audience,aperture:.107,focus:lens.distanceTo(eyes)});
      }else look(camera,lens.toArray(),aim.toArray(),{fov,aperture:number===2?.3:.23,focus:lens.distanceTo(eyes)});
      return;
    }
    if(view==='table'){
      if(number===73){
        look(camera,[.779+.064*s,1.316,.932-.057*s],[.678,1.145,.156],
          {fov:25.5,aperture:.17,focus:.787});
        return;
      }
      const yaw=number===49?-.448+.151*s:.83-.193*s;
      const height=number===49?.268+.151*s:.258;
      const radius=number===49?.522-.104*s:.407;
      lens.copy(targets.kite).add(vec(radius*Math.sin(yaw),height,radius*Math.cos(yaw)));
      aim.copy(targets.kite);
      aim.y-=.025;
      look(camera,lens.toArray(),aim.toArray(),{fov:24,aperture:.34,focus:lens.distanceTo(targets.kite)});
      return;
    }
    if(number===46){
      look(camera,[.515+.085*s,1.879-.048*s,2.427],[.693,1.265,.156],{fov:41,aperture:.053});
      return;
    }
    if(number===5){
      // Push between the two foreground listeners as the chair slides in.
      // Keep the Captain and Sophia above the projection in the same focus.
      const reach=.55*s+.225*Math.sin(s*2.13);
      lens.set(.544+.083*reach,1.646-.062*reach,1.605-.402*reach);
      aim.set(.692+.072*reach,1.352+.048*reach,-.31);
      look(camera,lens.toArray(),aim.toArray(),{fov:25.8-2.55*reach,
        aperture:.2,focus:lens.distanceTo(targets.captain)});
      return;
    }
    look(camera,[.678+.095*s,1.766,2.453-.136*s],[.687,1.311,.143],{fov:41.5,aperture:.061});
  };
}
