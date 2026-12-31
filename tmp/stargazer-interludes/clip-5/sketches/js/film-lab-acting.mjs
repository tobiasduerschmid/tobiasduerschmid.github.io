// What the five Architects of the laboratory feel and do, shots 11 and 12, in seconds of the film.
// Three times they brace themselves, flinch and are disappointed, each time for a shorter while. The fourth time
// they brace themselves again, and nothing bursts. The left one is the last to believe it.
import * as T from '/three/three.module.js';
import {fade,pulse} from './film-architect-camera.mjs';
import {crown} from './film-glances.mjs';
import {faceFocus} from './film-face-focus.mjs';
import {feltAt,shake,show} from './film-feelings.mjs';
import {touchControl} from './film-swimmers.mjs';
import {greeting} from './film-window-actors.mjs';
import {vec} from './film-forms.mjs';

/** The seconds at which the three failures burst. js/ember/lab.mjs sets the flashes to the same moments. */
const bursts=[106.03,109.74,113.318];

/** Who looks at what. 'light' is the point where the beams meet, 'other' the one across the frame, 'away' the side turned from the flash,
 * 'joy' a little on this side of the friend, so that we have a part in it. */
const looks={
  left:[[96,102.95,'light'],[102.95,104.6,'other'],[104.6,106.03,'light'],[106.03,106.6,'away'],[106.6,107.35,'light'],[107.35,108.3,'other'],
    [108.3,109.74,'light'],[109.74,110.2,'away'],[110.2,110.75,'light'],[110.75,111.35,'other'],[111.35,113.32,'light'],[113.32,113.7,'away'],
    [113.7,117.15,'light'],[117.15,121,'joy']],
  right:[[96,102.6,'light'],[102.6,104.35,'other'],[104.35,106.03,'light'],[106.03,106.5,'away'],[106.5,107.6,'light'],[107.6,108.5,'other'],
    [108.5,109.74,'light'],[109.74,110.1,'away'],[110.1,113.32,'light'],[113.32,113.6,'away'],
    [113.6,116.55,'light'],[116.55,121,'joy']],
  // The three behind see only the light.
  behind:[[96,121,'light']]
};

const absorbed={open:-.2,smile:.12,show:.75}, braced={fear:.35,open:-.35,show:.85};
const flinch={fear:.7,blink:1,show:.8}, dismay={sorrow:.55,show:1}, stubborn={doubt:.5,open:-.2,show:.95};
const feelings={
  left:[
    [96,102.9,absorbed], [102.9,104.7,{joy:.4,smile:.15,show:1}],
    [104.8,105.98,braced], [105.98,106.5,flinch,.12], [106.5,107,{wonder:.6,show:.9},.25], [107,108.55,dismay], [108.55,109.68,braced],
    [109.68,110.1,flinch,.12], [110.1,111.05,dismay,.3], [111.05,112.3,stubborn], [112.3,113.26,braced],
    [113.26,113.62,flinch,.12], [113.62,114.35,stubborn,.25],
    // The light swells once more. It shuts its eyes and waits for the blow. Then it looks out with one eye.
    [114.35,115.75,{fear:.6,blink:1,show:.9},.35], [115.75,116.3,{doubt:.7,wonder:.3,show:1},.3],
    [116.3,117.2,{wonder:.75,gape:.3,show:1},.3], [117.2,121,{joy:.7,wonder:.15,excite:.35,tilt:-.18,show:1},.4]
  ],
  right:[
    [96,102.6,absorbed], [102.6,104.7,{joy:.4,smile:.15,show:1}],
    [104.95,105.98,braced], [105.98,106.4,flinch,.12], [106.4,107.1,{wonder:.6,show:.9},.25], [107.1,108.7,{sorrow:.55,show:1}], [108.7,109.68,braced],
    [109.68,110.05,flinch,.12], [110.05,110.8,{sorrow:.5,show:1},.3], [110.8,112.4,stubborn], [112.4,113.26,braced],
    [113.26,113.55,flinch,.12], [113.55,114.4,stubborn,.25],
    [114.4,115.35,{fear:.6,open:-.5,show:.9},.35], [115.35,116.45,{wonder:.75,gape:.3,show:1},.3],
    // It has seen it first, and has to tell the other one.
    [116.45,121,{joy:.7,wonder:.15,excite:.35,show:1},.35]
  ],
  behind:[
    [96,104.7,{open:-.2,smile:.2,show:.7}], [104.8,105.98,braced], [105.98,106.5,flinch,.12], [106.5,108.4,dismay,.4], [108.4,109.68,braced],
    [109.68,110.15,flinch,.12], [110.15,111.2,dismay,.4], [111.2,113.26,braced], [113.26,113.65,flinch,.12], [113.65,114.4,{sorrow:.4,show:.9}],
    [114.4,115.6,braced,.35], [115.6,116.7,{wonder:.7,gape:.3,show:1}], [116.7,121,{joy:.65,excite:.35,show:1}]
  ]
};
const roles=['left','right','behind','behind','behind'];
/** The feeling reaches the three behind a little later, one after the other. */
const late=i=>i<2?0:.13*(i-1);

/** How far the water has thrown them back: a shove that is over at once, a slow glide, and one stroke back to the bench. */
function thrown(t,delay){
  return bursts.reduce((sum,at,i)=>{
    const d=t-at-delay;
    return sum+[.8,1,.72][i]*fade(0,.26,d)*(1-fade(.62,[2.2,1.75,1.35][i],d));
  },0);
}
const strokesBack=(t,delay)=>bursts.reduce((sum,at,i)=>sum+pulse(.45,.8,1.1,[2.2,1.8,1.4][i],t-at-delay),0);

/** "A real one, this time." The right one lets go of its work and turns round to the other, a moment later the other does,
 *  too. It nods, the other nods, and both take the instrument in both hands. */
const agreement=(role,t)=>role==='right'?pulse(102.45,103.25,104.15,104.8,t):role==='left'?pulse(102.8,103.55,104.3,104.95,t):0;
const nods=(role,t)=>role==='right'?pulse(103.4,103.62,103.66,103.95,t):role==='left'?pulse(103.85,104.05,104.09,104.36,t):0;
/** From 0 to 1: bent over the instrument with the hands on it. Its hands go from there to the first charge without a pause. */
const atWork=(role,t)=>role==='right'?1-pulse(102.35,102.8,104.2,104.7,t)-fade(105.3,105.9,t):role==='left'?1-pulse(102.7,103.1,104.3,104.8,t)-fade(105.3,105.9,t):1-fade(102,105,t);

/** The arm that is free just now: it comes up before the face against the flash, and is held out to the other one when it has worked. */
function freeArm(t,guard,cheer){
  const hand=greeting(1.7*(t-117.6),Math.max(guard,cheer));
  hand.wrist.add(vec(-.20*guard,.05*guard,-.12*guard)).lerp(vec(.74,-.56,-.86),cheer);
  return hand;
}

/** The lever of the pulse meter, for the right hand of the left one: from which side the fingertip meets its glass. */
function leverHold(body,lever,upright){
  const grip=lever.localToWorld(vec(.107,.925,-.133)), aim=vec(-.06,.125,-.985).normalize();
  const palm=new T.Quaternion().setFromUnitVectors(vec(0,0,-1),aim).multiply(new T.Quaternion(0,1,0,0)).premultiply(upright);
  // The hand keeps its hold while the body turns round it.
  return [grip.addScaledVector(aim.applyQuaternion(upright),-.082-.007*body.root.scale.x),palm];
}

/** Lets the body follow a hand that holds on to something, when the arm would be too short. HOLD of the right arm. */
function follow({root,limbs},hold,much){
  const offset=hold.wrist.clone().sub(limbs.shoulder), extra=offset.length()-.93*limbs.reach;
  if(extra<=0)return;
  offset.setLength(extra*much);
  hold.wrist.sub(offset);
  root.position.add(offset.multiply(root.scale).applyQuaternion(root.quaternion));
  root.updateMatrix();
}

/** CAST as film-lab.mjs makes it, ANCHOR the point of the light. What this returns places all five for one picture. */
export function architects({cast,anchor,meter},camera){
  const turning=new T.Quaternion(), up=vec(0,1,0), across=vec(1,0,0);
  const upright=cast.map(({body})=>body.root.quaternion.clone());
  return (time,{reach,blast})=>{
    const places={light:anchor};
    for(const [i,{body,at,control}] of cast.entries()){
      const fore=!!control, role=roles[i], t=time-late(i), side=Math.sign(at.x)||1;
      const phase=8.72+7*i+(time-113.3)*(fore?.55:.86);
      const sorrow=(feltAt(feelings[role],t).sorrow??0)/.55;
      const blow=thrown(time,fore?.02:.06+.03*(i-2)), back=strokesBack(time,0);
      const brace=bursts.concat(115.3).reduce((sum,b)=>sum+pulse(b-1.15,b-.35,b-.05,b+.3,t),0);
      const cheer=fade(role==='right'?116.45:117.1,role==='right'?117.25:117.9,t), turned=agreement(role,t), working=atWork(role,t), nod=nods(role,t);
      // The front two come round to us and to each other whenever they have something to say.
      const round=fore?side*(.14+(role==='right'?1.0:.8)*turned+(role==='left'?.39:.62)*cheer+.24*sorrow):0;
      const root=body.root, away=at.clone().sub(anchor).normalize();
      root.quaternion.copy(upright[i]).premultiply(turning.setFromAxisAngle(up,round))
        .multiply(turning.setFromAxisAngle(across,-.24*sorrow-.40*turned-.34*nod+.16*brace+({left:-.085,right:-.62}[role]??.10)*cheer+.20*blow));
      root.position.copy(at).addScaledVector(away,(fore?.30:.46)*blow+.07*brace-(fore?.10:.04)*working);
      root.position.y+=(fore?.019:.082)*Math.sin(phase)-.085*sorrow+(fore?.20:.26)*cheer+.018*cheer*Math.sin(5.3*t+2*i);
      // The right one is drawn to its friend, past the edge of the frame.
      if(role==='right')root.position.addScaledVector(vec(-.34,0,.16),cheer);
      // Rise just enough to see the other worker over the arm. follow() keeps the hand on the lever.
      if(role==='left')root.position.addScaledVector(vec(-.16,.085,.10),cheer);
      root.updateMatrix();

      const held={}, attend=Math.max(Math.min(1,reach),working)*(1-.9*Math.min(1,1.6*blow));
      if(control){
        if(role==='left'){
          // It lets go of the lever only when the blow tears it away, and then the hand is before its face.
          const guard=Math.max(...bursts.map(b=>pulse(b+.01,b+.16,b+.4,b+1.1,t)));
          // After the third failure it takes the lever at once, before the light swells.
          const holds=Math.max(attend,fade(114,114.75,t));
          const lever=touchControl(body,1,...leverHold(body,meter.lever,upright[i]),holds), free=freeArm(t,guard,0);
          lever.wrist.lerp(free.wrist,1-holds);
          lever.wrist.z+=.31*Math.sin(Math.PI*holds);
          lever.turn.slerp(free.turn,1-holds);
          lever.fingers=lever.fingers.map((joints,k)=>joints.map((angle,j)=>angle+(free.fingers[k][j]-angle)*(1-holds)));
          follow(body,lever,holds);
          held.right=lever;
        }else{
          const guard=Math.max(...bursts.map(b=>pulse(b-.45,b+.02,b+.4,b+1.1,t)),.8*pulse(114.6,115.1,115.3,115.9,t));
          held.left=freeArm(t,guard,cheer);
        }
        const {arm,pad,palm}=control;
        control.reflection.intensity=.083+.174*attend+.112*blast;
        const hold=touchControl(body,arm,pad,palm,attend);
        // Flare the elbow to keep the back of the wrist clear as the pad presses.
        hold.out=[1,-.237,.625];
        hold.wrist.lerp(vec(.54,-.372,-.28),1-attend);
        hold.wrist.z+=.20*Math.sin(Math.PI*attend);
        held[arm>0?'right':'left']=hold;
      }
      const no=shake(role==='right'?110.8:111.1,t,.62)+(role==='left'?shake(113.75,t,.35):0);
      body.swim(phase,{faceSeconds:time,held,energy:.24+.55*back+.62*cheer+(fore?.5*pulse(102.4,102.75,103.1,103.6,t):0),left:.67,right:.69,
        gaze:[no+.08*cheer*Math.sin(4.1*t+1.7*i),-.05*blow],cradle:{left:-.24*brace-.30*blow+.14*cheer,right:-.24*brace-.30*blow+.14*cheer},
        point:0,spread:.72+.19*blast,look:.39+.25*attend-.23*Math.min(1,blow),bank:.061*Math.sin(phase)});
    }
    // Place both partners first, so each looks at the other in this same frame on a seek.
    for(const [i,{body,at,control}] of cast.entries()){
      const role=roles[i],t=time-late(i),away=at.clone().sub(anchor).normalize();
      places.other=control?crown(cast[1-i].body):anchor;
      places.joy=places.other.clone().lerp(camera.position,.5).add(vec(0,-.35,0));
      places.away=at.clone().addScaledVector(away,2).add(vec(0,-.8,.9));
      show(body,{looks:looks[role],feelings:feelings[role]},t,places,camera.position);
    }
  };
}

/** What is sharp: the faces when they have something to say, the light whenever everybody waits for it. */
const both=['left','right'];
const focus=[[96,null],[102.3,both],[104.85,null],[106.75,both],[108.75,null],[110.2,both],[111.75,null],[113.7,both],[114.45,null],[116.85,both]];

/** Only the distance of the focus. Call it when the camera has moved and the bodies and faces are in their places. */
export function focusOnWorkers({cast},camera,t){
  camera.userData.focus=faceFocus(camera,focus,t,{left:cast[0].body,right:cast[1].body});
}
