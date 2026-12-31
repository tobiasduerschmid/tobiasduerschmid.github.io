// The whole interval under the stars is one lens move across four lines.
// Neither the clock nor the rise and fall of the water restarts at a cut.
import * as T from '/three/three.module.js';
import {ease,facing,look,lots,stands,way} from './draft-kit.mjs';
import {put,vec} from './film-forms.mjs';
import {hand} from './film-swimmers.mjs';
import {adult,greeting} from './film-window-actors.mjs';
import {listeners} from './film-window-water.mjs';
import {company,unsure} from './film-night-acting.mjs';
import {sea} from './film-sea.mjs';

const centre=-2.1;
// Most of the far ones lie so that we see their faces, not their backs.
const posts=[
  [0,centre,.26],[-3.57,-4.66,1.9],[3.97,-6.1,-2.35],[-4.3,.11,.9],[4.05,-.51,-.95],
  // Leave a channel of open water behind the raised hand as the lens retreats.
  [2.12,-9.04,2.75],[6.63,-4.89,-2.05],[-7.63,-6.11,2.2],[-6.67,-1.98,2.1],[7.96,-1.92,-1.9],
  // Stagger the far pair so their fins clear the pair underneath as the camera lowers.
  [-9.21,-12.65,1.9],[-4.45,-10.81,2.41],[5.69,-12.55,-2.6],[8.73,-13.34,-1.9],
  [1.17,-18.6,.63],[-6.08,-17.4,-1.4],[13.08,-15.33,-1.1]
];

const boom=way(
  [-1.2,-3.91,1.48,10.8, .78,2.39,-5.34, 54.1,-.014],
  [1.74,-2.4,1.38,6.7, .74,1.89,-5., 51.5,-.026],
  [4.63,.46,1.38,2.54, .52,.9,-2.72, 47.2,-.048],
  [7.01,1.49,1.25,.43, .49,.79,-2.11, 44.3,-.056],
  [9.47,1.23,.807,-.25, .576,.743,-2.06, 40.7,-.066],
  [11.34,1.1,.83,-.65, .55,.77,-2.16, 39.6,-.053],
  [13.44,1.01,.965,-1.13, .76,1.55,-2.86, 34.2,-.046],
  [15.27,1.028,.89,-1.40, .8,1.71,-2.8, 33.6,-.006],
  [16.29,1.14,.94,-1.37, .72,1.68,-2.8, 34.5,.01],
  [17.18,1.43,1.47,-.3, .53,1.39,-2.82, 41.4,.016],
  [19.3,2.49,3.32,4.91, .1,.854,-3.41, 50.6,.006],
  [22.1,3.43,4.47,7.43, -.07,.62,-4.4, 51.6,-.021],
  [27.43,4.94,5.32,9.84, -.73,.16,-4.78, 49.7,-.043]
);

// They do not know the way. For that the lens stays with the two nearest ones, face to face, before it goes on to the wide view.
const beforeTheTwo=way([17,1.75,1.3,2.55, 2.12,.3,-1.55, 42,.006],[22.4,2.15,1.5,2.95, 2.12,.26,-1.5, 42,-.008],[26,2.5,1.8,3.4, 2.05,.26,-1.5, 42,-.02]);

function travelling(camera,t,one,alternate){
  const wide=boom(t), stays=ease(17.05,19.35,t)*(1-ease(22.15,25.55,t)), near=beforeTheTwo(t);
  const [x,y,z,ax,ay,az,fov,roll]=wide.map((value,i)=>value+stays*(near[i]-value));
  const focus=vec(ax,ay,az);
  const handUp=ease(11.11,13.77,t)*(1-ease(16.31,17.68,t));
  const palm=hand(one);
  focus.lerp(palm.add(vec(.013,.142,.004)),handUp*.922);
  const off=alternate?-.49:0;
  look(camera,[x+off,y-.32*off,z+.17*off],focus.toArray(),
    {fov,roll,aperture:.031+.047*handUp});
}

/** How far ours moves away from the lens while its hand is up, and then a little to the side: so the whole face stays beside the hand. */
const beside=time=>vec(-.03-.09*ease(313,314.4,time),.09,-.38);

// The school answers in groups of two, three and five. The last run
// follows the four string strokes after “go”, then resolves before launch.
const pulses=[
  1.37,1.77,
  3.36,3.77,4.18,
  5.79,6.20,6.62,7.02,7.43
];
function prime(time){
  return pulses.reduce((sum,t)=>sum+ease(t-.139,t,time)*(1-ease(t+.056,t+.254,time)),0);
}

async function school(tools,group){
  const swimmers=[],random=lots(832);
  group.name='Listening at the surface';
  for(const [i,[x,z,heading]] of posts.entries()){
    const broad=.91+.21*random();
    const one=await adult(group,'listener',{
      at:[x,0,z],number:i?i*17+41:8,level:i?i<7?1:0:2,size:i?.91+.39*random():1.29,
      fold:i?.65+.29*random():.84,scattered:i?.66:.78,build:i?[broad,.938,1.037,1]:[.99,.94,1.054,1],
      posture:i?{}:{held:{right:greeting(0,0)}},strength:i?1.9:1.75,
      // Light goes through the hand that ours holds up into the last of the dusk. The others' wings stay dark.
      transmission:i?.16:1.12
    });
    one.rest={x,z,heading,offset:random()*7.1};
    swimmers.push(one);
    if(i%4===0)await tools.rest();
  }
  return swimmers;
}

// It is night. The wings are nearly dark, silvered from above by the stars and tinted by the curtains of light, and
// warm only close to their own organs. So the answer in primes is the brightest thing on the water.
function illumination(scene){
  const edge=put(scene,new T.DirectionalLight(0xffb679,.42),[-.58,.32,-.91]);
  edge.name='Afterglow';
  const secondary=put(scene,new T.DirectionalLight(0x99ccff,2.05),[.48,1,.37]);
  secondary.name='Star silver';
  const curtains=put(scene,new T.DirectionalLight(0x4fe0b8,.5),[.1,.62,-1]);
  curtains.name='From the aurora';
  put(scene,new T.HemisphereLight(0x9db9f6,0x1c3a66,.62));
  const pool=put(scene,new T.PointLight(0xffa84d,1.2,6),[-.42,1.26,-4.1]);
  const through=put(scene,new T.PointLight(0x5adaff,2.4,4),[.74,.46,-.55]);
  through.distance=6;
  pool.userData.noHaze=through.userData.noHaze=true;
  return (p,surge,salute,asking)=>{
    // The shine of the water on the faces of the two who ask each other.
    through.intensity=2.4+7*asking;
    // The raised hand reaches into the last light of the dusk: its rim is gold and its fingers glow through.
    edge.intensity=.42+1.9*salute;
    pool.position.copy(p).add(vec(-.32,.11,-1.98));
    through.position.copy(p).add(vec(.74+.9*asking,.66,1.61+.5*asking));
    pool.intensity=1.1+8*surge;
  };
}

/** Where the greeting puts the hand of ours, in the world: before the sky in the middle of the picture. It is fixed to
 * the way ours first lay there, so the body can come nearer to its hand and keep the face in the picture. */
function raised(one,at,pitch,sway,t,up){
  const hand=greeting(t,up), lying=facing(at,[Math.sin(sway),pitch,-Math.cos(sway)],[0,1,.17],one.half);
  const [place,turn,size]=[vec(),new T.Quaternion(),vec()];
  lying.decompose(place,turn,size);
  const back=one.root.quaternion.clone().invert();
  const wrist=hand.wrist.clone().applyMatrix4(lying).sub(one.root.position).applyQuaternion(back).divide(size);
  return {hand,wrist,turn:back.multiply(turn).multiply(hand.turn)};
}

function listen(swimmers,acting,offset,frame,t){
  const {time,cues}=frame;
  const lift=ease(4.94,9.77,t)*(1-ease(10.74,13.86,t));
  const salute=ease(cues.hello-1.46,cues.hello+1.61,time)*(1-ease(cues.same-.31,cues.same+1.62,time));
  const uncertainty=unsure(time), risen=acting.risen(time);
  const signal=prime(time-cues.same);
  const independent=1-ease(-1.84,.1,time-cues.same);
  for(const [i,now] of acting.now(time).entries()){
    const one=swimmers[i], {offset:phase}=one.rest;
    const [x,,z]=now.place;
    const breath=Math.sin(t*.84+phase);
    const [dx,dy,dz]=offset(x,z,.1,t);
    const sway=.052*Math.sin(.525*t+phase);
    // Each rises and sinks with the swell at its own time. Only ours comes up out of the water.
    const up=i?.06*breath:.64*risen+.35*salute-.19*lift;
    const nose=[now.nose[0]+sway,now.nose[1]+up,now.nose[2]];
    const back=[now.back[0]-(i?.12*breath:.37*lift),now.back[1],now.back[2]+(i?0:.17*risen)];
    const at=[x+dx+sway,.085+(i?0:.133*risen)+dy+.043*breath,z+dz];
    stands(one,at,nose,back,one.half);
    let greets;
    if(!i){
      const near=acting.near(time);
      one.root.position.addScaledVector(beside(time),near);
      const {hand,wrist,turn}=raised(one,at,nose[1],sway,time-cues.hello-2.1,salute);
      const held=ease(.12,.55,salute);
      greets={...hand,wrist:hand.wrist.clone().lerp(wrist,held),turn:hand.turn.clone().slerp(turn,held)};
    }
    const closeLift=i?0:lift;
    const alert=ease(cues.hello-2.04,cues.hello-.21,time)*(1-ease(cues.same,cues.same+1.56,time));
    const {swim}=now, wings=acting.wings(i,time);
    one.swim(swim.seconds,{faceSeconds:time,energy:swim.energy+.06*breath+(i?0:.5*acting.moves(time)),bank:swim.bank+.12*breath+.54*closeLift,glide:.12,
      gaze:[swim.gaze[0]+(i?0:.076*alert),swim.gaze[1]+.14*alert+.041*breath],
      cradle:{left:swim.cradle.left-.094*alert+wings.left,right:swim.cradle.right+.162*alert+wings.right},
      // Let the open arm drift out below the fan as they turn to listen.
      left:.18+.064*breath+.12*uncertainty,right:.21+.075*breath,
      spread:.72+.15*breath,palm:.47,look:(.64+.18*breath)*(1-.6*ease(cues.which,cues.which+.9,time)),
      held:i?undefined:{right:greets}},signal);
    one.lit=.36+.16*breath*independent+6.4*signal;
    one.choose(1,one.lit);
    // The scattered lamps of the whole body count, too: so one sees it from below and from the side.
    one.shine({strength:(i?.66:.78)*(1+7*signal),screen:1080});
    one.root.updateMatrix();
  }
  return signal;
}

export async function listening(tools){
  const group=new T.Group();
  const swimmers=await school(tools,group);
  const marks={eye:[.12,1.15,1.73],aim:[.48,1.86,-9.12],lens:{fov:57,focus:80}};
  const water=await sea(tools,marks,{visitor:listeners(group,swimmers)});
  const {scene,camera}=water;
  const brighten=illumination(scene), acting=company(swimmers);
  const alternate=new URLSearchParams(location.search).get('angle')==='B';
  Object.assign(scene.userData.look,{warmth:.21,exposure:1.076,bloom:.82,clarity:.86,vibrance:.29});
  return {scene,camera,dispose:water.dispose,update(frame){
    const t=frame.time-299.52;
    const surge=listen(swimmers,acting,water.offset,frame,t);
    travelling(camera,t,swimmers[0],alternate);
    acting.faces(frame.time,camera,hand(swimmers[0]),surge);
    acting.focus(frame.time,camera);
    brighten(swimmers[0].root.position,surge,acting.greets(frame.time),acting.asking(frame.time));
    if(!frame.studio)water.updateWater(t);
  }};
}
