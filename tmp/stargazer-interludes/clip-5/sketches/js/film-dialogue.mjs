// Directions in the seated character's axes. Look with the eyes, then let
// the neck follow. The mouth is a separate performance derived from the voice.
import * as T from '/three/three.module.js';
import {readPose} from './film-actor.mjs';
import {fade,pulse} from './film-architect-camera.mjs';
import {vec} from './film-forms.mjs';

export const casting={hana:'sophia',engineer:'mara',pilot:'malik',captain:'captain'};
export const seats={sophia:34,mara:105,captain:-34,malik:-105,guest:180};
export const tabletop=vec(.689,.983,.298);
export function stationAt(group,key){
  const angle=T.MathUtils.degToRad(seats[key]);
  group.rotation.set(0,angle,0);
  group.position.set(tabletop.x-.849*Math.sin(angle),0,tabletop.z-.849*Math.cos(angle));
  group.visible=true;
  group.updateMatrixWorld(true);
}

// A new speaker attracts attention after the beginning of the word. The
// person addressing someone is usually already looking at them by then.
const focus=[
  [0,'page'],[10.27,'mara','sophia'],[12.54,'sophia','mara'],[13.65,'sophia','malik'],
  [16.67,'malik','sophia'],[18.87,'captain','sophia'],[21,'sophia','captain'],[23.03,'sophia','page'],
  [196,'malik','page'],[200.51,'malik','sophia'],
  [505,'page'],[528.63,'malik','sophia'],[530.9,'sophia','malik'],[532.24,'sophia','page'],
  [533.98,'kite'],[542.67,'captain','kite'],[544.77,'kite'],[547.97,'malik','captain'],
  [549.37,'malik','page'],[551.54,'mara','malik'],[554.03,'mara','sophia'],
  [557.29,'malik','mara'],[560.62,'malik','sophia'],[563.88,'captain','malik'],
  [566.51,'captain','mara'],[569.92,'sophia','captain'],[571.46,'sophia','malik'],
  [573.34,'sophia','mara'],[575.68,'mara','sophia'],[577.96,'sophia','mara'],
  [579.14,'sophia','kite'],[580.07,'sophia','us'],[582.7,'us'],[586.67,'captain','page'],
  [588.29,'captain','mara'],[591.76,'captain','malik'],[594.09,'mara','captain'],
  [597.57,'mara','kite'],[598.66,'mara','captain'],[601.04,'malik','captain'],
  [605.32,'captain','malik'],[606.94,'captain','page'],
  [611.77,'malik','page'],[615.57,'mara','page'],[620.6,'captain','page'],
  [623.8,'sophia','page'],[628.71,'mara','page'],[631.74,'sophia','page'],
  [635.44,'captain','page'],[638.12,'sophia','page'],[641.04,'sophia','stars'],
  [643.1,'sophia','page'],[648.26,'page'],[657.48,'mara','page'],[662.18,'mara','captain'],
  [665.64,'mara','page'],[668.63,'malik','mara'],[669.93,'malik','page'],
  [671.53,'captain','kite'],[675.89,'kite'],[681.72,'sophia','page'],[682.59,'sophia','lamp'],
  [684.44,'window'],[686.8,'lamp'],[688.32,'window']
];
const reaction={
  2:[.082,.09,2.5],3:[.19,.12,-1.7],4:[.02,.015,1.6],5:[.061,.11,1.1],6:[.18,.03,-2.41],
  22:[.03,.01,2.48],49:[.011,.12,1.16],50:[.0,.009,-1.6],52:[.02,.12,.53],
  54:[.0,.12,2.18],55:[.065,.0,-1.41],56:[.041,.07,2.23],57:[.0,.16,.91],
  58:[.13,.144,-1.74],59:[.158,.047,2.47],60:[.12,.043,-2.61],61:[.026,.08,-.6],
  62:[.112,.08,.8],63:[.06,.11,-.54],64:[.015,.13,.87],67:[.0,.07,-.46],
  72:[.0,.054,1.21],75:[.0,.09,-1.55],76:[.0,.086,.93],77:[.0,.14,-.7],79:[.0,.045,1.36]
};
const degrees=T.MathUtils.radToDeg;
const clamp=T.MathUtils.clamp;

function character(key,actor,targets,dialogue,index){
  const lines=dialogue.filter(l=>l.speaker.toLowerCase()===key);
  const cues=[];
  for(const [at,speaker,reply] of focus){
    const lead=speaker===key,target=lead?reply:speaker;
    if(!target||cues.at(-1)?.target===target)continue;
    cues.push({at:at+(lead?-.237:.17+.04*index),target});
  }
  const v=vec();
  function direction(subject){
    actor.station.worldToLocal(v.copy(targets[subject]));
    v.sub(actor.eyeCenter).sub(actor.root.position);
    return [clamp(degrees(Math.atan2(v.x,v.z)),-56,56),
      clamp(-degrees(Math.atan2(v.y,Math.hypot(v.x,v.z))),-13,29)];
  }
  const eyes=(t,head)=>{
    let i=0;
    while(i<cues.length-1&&cues[i+1].at<t)i++;
    const {at,target}=cues[i];
    const next=direction(target);
    const settle=head?fade(at+.08,at+.66,t):fade(at-.03,at+.136,t);
    if(i===0||settle>=1)return next;
    const old=direction(cues[i-1].target);
    return next.map((x,j)=>old[j]+(x-old[j])*settle);
  };
  return t=>{
    const n=t+index*3.421,head=eyes(t,true),gaze=eyes(t,false);
    if(key==='sophia'&&t>684.5){
      // She looks at the loop first. Once on her feet her shoulders
      // take over the turn and the gaze stays just ahead of her hand.
      const turn=fade(687.46,688.43,t);
      const lift=fade(688.56,690.06,t);
      const hand=direction('lamp');
      hand[1]=6.2;
      const following=[hand[0]*(1-turn),hand[1]+turn*(14-3.8*lift)];
      for(const [v,w] of [[head,fade(684.99,685.53,t)],[gaze,fade(684.91,685.16,t)]]){
        for(let i=0;i<2;i++)v[i]+=(following[i]-v[i])*w;
      }
    }
    const line=lines.find(l=>t>=l.start&&t<=l.until);
    const p=line?readPose(line,t):{};
    const [smile=0,squint=0,tilt=0]=reaction[line?.n]??[];
    const speak=line?pulse(line.start,line.start+.44,line.until-.58,line.until,t):0;
    const pace=(t-(line?.start??0))*(1.43+index*.1);
    const listen=pulse(579.83,580.69,586.31,586.91,t);
    const address=key==='sophia'?listen:0;
    const accent=(speak*(.34+.66*Math.abs(Math.sin(pace*1.56)))+.25)*(1-.83*address);
    let yaw=head[0]*.72+accent*1.69*Math.sin(2.06*n);
    let nod=head[1]*.76+accent*1.84*Math.sin(2.97*pace);
    if(line?.n===3)nod+=3.31*pulse(14.63,14.81,14.94,15.19,t);
    if(line?.n===64)yaw+=3.66*Math.sin(11*(t-605.28))*pulse(605.24,605.4,605.79,606.21,t);
    if(line?.n===22)nod-=2.27;
    const period=4.09+index*.27;
    const blinkTime=((n+.15+.47*Math.cos(n*.36))%period)-period/2;
    const blink=pulse(-.071,.005,.021,.154,blinkTime);
    p.blink=Math.max(p.blink??0,blink*(1-address));
    p.body=0;
    p.breath=.00027*Math.sin(n*1.86);
    p.yaw=yaw;p.nod=nod;p.lean=tilt*speak+1.22*Math.sin(.78*n)-1.33*address;
    p.eyeYaw=clamp(gaze[0]-yaw+.24*Math.sin(n*6.19),-17.6,17.6);
    p.eyeNod=clamp(gaze[1]-nod+.22*Math.sin(5.19*n),-12.3,12.3);
    const expression=smile*speak+.071*address+.09*(1-speak)*pulse(11,13,23.4,26,t);
    p.smileL=(p.smileL??0)+expression*.91;p.smileR=(p.smileR??0)+expression*1.06;
    p.squint=(p.squint??0)+squint*speak;
    p.wide=(p.wide??0)+.068*pulse(199.4,199.94,201.4,202.41,t);
    p.wide*=1-p.blink;
    actor.update(p);
  };
}
export function direction(actors,dialogue,lamp){
  const targets={lamp,page:vec(.71,1.38,.26),kite:vec(.824,1.098,.12),
    us:vec(.689,1.445,1.146),stars:vec(1.11,1.89,2.77),window:vec(.611,1.372,-1.595)};
  for(const [key,actor] of Object.entries(actors)){
    targets[key]=actor.station.localToWorld(actor.root.position.clone().add(actor.eyeCenter));
  }
  const tracks=Object.entries(actors).map(([key,actor],i)=>character(key,actor,targets,dialogue,i));
  return {targets,act(t){for(const play of tracks)play(t);}};
}
