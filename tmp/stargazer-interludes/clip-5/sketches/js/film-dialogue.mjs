// Directions in the seated character's axes. Look with the eyes, then let
// the neck follow. The mouth is a separate performance derived from the voice.
import * as T from '/three/three.module.js';
import {loungeActing} from './film-lounge-acting.mjs';
import {ensemble} from './crew/direction.mjs';
import {presence} from './crew/presence.mjs';
import {stress} from './film-lounge-stress.mjs';
import {fade} from './film-architect-camera.mjs';
import {vec} from './film-optics.mjs';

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

// [second, who speaks or acts, whom they turn to, how much slower than usual,
//  how many seconds earlier they set out]. A neck needs a second and a half from one
// neighbour to the other, so it starts in the rest or the shot before.
// A new speaker attracts attention after the beginning of the word. The
// person addressing someone is usually already looking at them by then.
const focus=[
  [0,'page'],[10.27,'mara','sophia',1.3,1.3],[12.54,'sophia','mara'],[13.65,'sophia','malik',1.05,.35],
  [16.67,'malik','sophia'],[18.87,'captain','sophia',1,1.15],[21,'sophia','captain'],[23.78,'sophia','page',1,.35],
  [196,'malik','page'],[200.51,'malik','sophia'],
  [505,'page'],[528.63,'malik','sophia'],[530.9,'sophia','malik'],[532.24,'sophia','page'],
  [533.98,'kite'],[542.2,'captain','page',1,.8],[544.77,'kite'],[547.45,'malik','captain',1,1],
  [549.37,'malik','page',1.35,.1],[551.54,'mara','malik'],[554.03,'mara','sophia',1.2,.35],
  [557.29,'malik','mara'],[560.62,'malik','sophia'],[563.88,'captain','malik'],
  [566.51,'captain','mara',1,.6],[569.92,'sophia','captain'],[571.46,'sophia','malik'],
  [573.34,'sophia','mara',1,.25],[575.68,'mara','sophia'],[577.96,'sophia','mara'],
  [579.5,'sophia','us',1.38,.253],[582.7,'us'],[586.67,'captain','page'],
  // He works out 'they'd have packed' over the plate, then turns on the
  // breath before her name. The entire request for the probe is to Mara.
  [590.22,'captain','mara'],[594.09,'mara','captain'],
  [597.57,'mara','kite'],[598.66,'mara','captain'],[601.04,'malik','captain',1,1.2],
  [605.32,'captain','malik'],[606.94,'captain','page',1,.35],
  [611.77,'malik','page'],[615.57,'mara','page'],[620.6,'captain','page'],
  [623.8,'sophia','page'],[628.71,'mara','page'],[631.74,'sophia','page'],
  [635.44,'captain','page'],[638.12,'sophia','page',1,1.2],[641.04,'sophia','stars'],
  [643.1,'sophia','page'],[648.26,'page'],[657.48,'mara','page'],[662.18,'mara','captain'],
  [665.64,'mara','page'],[668.63,'malik','mara'],[669.93,'malik','page'],
  [671.53,'captain','page',1,1],[675.89,'kite'],[681.2,'sophia','page'],[683.78,'sophia','lamp'],
];
// The Captain asks Kite twice (542.67, 671.53) with his eyes on the plate over
// the table. Kite's light lies on the tabletop, 37 degrees under his eyes.
// A whole line spoken down to it shows the lens only his lids.
// Sophia asks where they are to the room and finds the lamp after the line.
// After the star fades, the listeners see Sophia reach forward and then
// track the moving light. Sophia fixes the top of the handle, leads her
// turn with a glance at the sill and checks the light as it lands.
function pickup(cues,index,carrying){
  if(carrying){
    cues.push({at:684.592,target:'grip',tempo:.6},{at:687.05,target:'window',tempo:.72},
      {at:689.355,target:'lamp'});
  }else{
    cues.push({at:684.574+.041*index,target:'window',tempo:1},
      {at:685.82+.061*index,target:'lamp',tempo:.92});
  }
}

// How each of them moves the head: the time a turn takes, the weight of a
// nod on a stressed word in degrees, and how restless the posture is.
const bearing={
  sophia:{tempo:1,beat:2.1,ease:1.1},mara:{tempo:.86,beat:2.5,ease:1.05},
  malik:{tempo:.96,beat:2.4,ease:1.2},captain:{tempo:1.12,beat:2.3,ease:1.25}
};

function character(key,dialogue,index,loop){
  const lines=dialogue.filter(l=>l.speaker.toLowerCase()===key),{tempo,...manner}=bearing[key];
  const act=loungeActing(key,lines),alive=presence({takes:lines,stress,seed:index+3,...manner});
  const speak=time=>{
    const pose=act(time),head=alive(time);
    for(const axis in head)pose[axis]+=head[axis];
    return pose;
  };
  const cues=[];
  for(const [at,speaker,reply,slow=1,early=0] of focus){
    const lead=speaker===key,target=lead?reply:speaker;
    if(!target||cues.at(-1)?.target===target)continue;
    cues.push({at:at+(lead?-.213-early:.134+.041*index),target,tempo:tempo*(lead?slow:1)});
  }
  const carrying=key==='sophia'&&loop;
  if(loop)pickup(cues,index,carrying);
  return {
    poseAt:speak,attention:cues,mount:carrying?.carrier,
    steadiness:look=>look.target==='us'?.8:look.target==='page'?1.6:look.target in seats?1.4:.84
  };
}
export function resetSeats(actors,time){
  for(const [key,actor] of Object.entries(actors)){
    stationAt(actor.station,key);
    actor.root.visible=true;
    if(key==='captain')actor.station.translateZ(-.061*(1-fade(18.85,19.7,time)));
  }
}

export function direction(actors,dialogue,lamp,loop){
  const targets={lamp,page:vec(.677,1.342,.246),kite:vec(.824,1.098,.12),
    us:vec(.601,1.445,1.146),stars:vec(1.11,1.7,2.77),window:vec(.611,1.372,-1.595)};
  if(loop)targets.grip=loop.grip;
  const tracks=Object.fromEntries(Object.keys(actors).map((key,i)=>[key,character(key,dialogue,i,loop)]));
  return ensemble(actors,tracks,targets);
}
