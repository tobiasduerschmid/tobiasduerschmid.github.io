// The whole interval under the stars is one lens move across four lines.
// Neither the clock nor the rise and fall of the water restarts at a cut.
import * as T from '/three/three.module.js';
import {ease,look,lots,stands,way} from './draft-kit.mjs';
import {put,vec} from './film-forms.mjs';
import {hand} from './film-swimmers.mjs';
import {adult} from './film-window-actors.mjs';
import {nightWater} from './film-window-water.mjs';

const centre=-2.1;
const posts=[
  [0,centre,0],[-3.57,-4.66,1.42],[3.1,-6.24,-.61],[-4.3,.11,-.47],[4.05,-.51,.67],
  [-.38,-8.55,-1.57],[6.24,-5.14,1.89],[-7.63,-6.11,-.26],[-6.67,-1.98,2.1],[7.96,-1.92,-1.9],
  [-8.64,-12.42,-1.73],[-4.45,-10.81,2.41],[2.34,-11.42,-.45],[7.4,-12.69,.83],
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

function travelling(camera,t,one,alternate){
  const [x,y,z,ax,ay,az,fov,roll]=boom(t);
  const focus=vec(ax,ay,az);
  const handUp=ease(11.11,13.77,t)*(1-ease(16.31,17.68,t));
  const palm=hand(one);
  focus.lerp(palm.add(vec(.013,.142,.004)),handUp*.922);
  const off=alternate?-.49:0;
  look(camera,[x+off,y-.32*off,z+.17*off],focus.toArray(),
    {fov,roll,aperture:.031+.047*handUp});
}

// The wrist finds the light first and rolls outward. Both thumbs move clear
// of the other four fingers before the small answering wave.
function greeting(t,up){
  const bend=1-up;
  const wave=up*Math.sin(4.6*t+.47);
  const wrist=vec(.49+.028*up+.101*wave,-.58+.61*up,-.372-.667*up);
  const turn=new T.Quaternion().setFromEuler(new T.Euler(Math.PI-.29+.86*up,.054-.268*wave,.125,'YXZ'));
  const finger=(fan,i)=>{
    const curl=bend*(.386+.085*i)+.096+.056*Math.sin(t*3.21+i*1.34);
    return [fan*(.61+.39*up),curl*.64,curl*.86,curl*.46];
  };
  return {wrist,turn,out:[1,-.36,.14],fingers:[
    [1.271-.52*bend,.073+.19*bend,.56,.061+.47*bend,.049+.19*bend],
    finger(-.311,0),finger(-.087,1),finger(.098,2),finger(.312,3),
    [1.336-.55*bend,.074+.19*bend,.53,.124+.51*bend,.06+.23*bend]
  ]};
}

// Same timing on every body. The counts emerge as small groups of organic
// pulses, with one beat of rest between each group.
const pulses=[.61,1.16,2.26,2.81,3.36,4.46,5.01,5.56,6.11,6.66];
function prime(time){
  return pulses.reduce((base,t)=>base+ease(t-.147,t,time)*(1-ease(t+.071,t+.317,time)),0);
}

async function school(tools,water){
  const swimmers=[],random=lots(832);
  const group=put(water.scene,new T.Group());
  group.name='Listening at the surface';
  for(const [i,[x,z,heading]] of posts.entries()){
    const broad=.91+.21*random();
    const one=await adult(group,'listener',{
      at:[x,0,z],number:i?i*17+41:8,level:i?i<7?1:0:2,size:i?.91+.39*random():1.29,
      fold:i?.65+.29*random():.84,scattered:i?.66:.78,build:i?[broad,.938,1.037,1]:[.99,.94,1.054,1],
      posture:i?{}:{held:{right:greeting(0,0)}},strength:i?1.31:1.42,transmission:1.12
    });
    one.rest={x,z,heading,offset:random()*7.1};
    swimmers.push(one);
    if(i%4===0)await tools.rest();
  }
  return swimmers;
}

function illumination(scene){
  const edge=put(scene,new T.DirectionalLight(0xffa262,2.8),[-.58,.32,-.91]);
  edge.name='Afterglow';
  const secondary=put(scene,new T.DirectionalLight(0x99ccff,1.37),[.48,1,.37]);
  secondary.name='Star silver';
  put(scene,new T.HemisphereLight(0xa6bdf6,0x2e4f80,.89));
  const pool=put(scene,new T.PointLight(0xffa84d,5.76,6),[-.42,1.26,-4.1]);
  const through=put(scene,new T.PointLight(0x5adaff,3.62,4),[.74,.46,-.55]);
  pool.userData.noHaze=through.userData.noHaze=true;
  return (p,surge)=>{
    pool.position.copy(p).add(vec(-.32,.11,-1.98));
    through.position.copy(p).add(vec(.74,.66,1.61));
    pool.intensity=5.48+2.91*surge;
  };
}

function listen(swimmers,offset,frame,t){
  const {time,cues}=frame;
  const lift=ease(4.94,9.77,t)*(1-ease(10.74,13.86,t));
  const salute=ease(cues.hello-1.46,cues.hello+1.61,time)*(1-ease(cues.same-.31,cues.same+1.62,time));
  const uncertainty=ease(cues.which-2.43,cues.which+.92,time);
  const signal=prime(time-cues.same);
  const independent=1-ease(-1.84,.1,time-cues.same);
  for(const [i,one] of swimmers.entries()){
    const {x,z,heading,offset:phase}=one.rest;
    const breath=Math.sin(t*.84+phase);
    const [dx,dy,dz]=offset(x,z,.1,t);
    const sway=.052*Math.sin(.525*t+phase);
    const turn=heading+sway+uncertainty*.32*Math.sin(t*.76+phase);
    const pitch=i?.72+.19*breath:.91+.35*salute-.19*lift;
    const nose=[Math.sin(turn),pitch,-Math.cos(turn)];
    const back=[-.37*(i?.3*breath:lift),1,.17];
    stands(one,[x+dx+sway,.184+.034*(i===0)+dy+.043*breath,z+dz],nose,back,one.half);
    const closeLift=i?0:lift;
    const u=phase+.85*t;
    one.swim(u,{energy:.31+.14*breath,bank:.23*breath+.54*closeLift,glide:.31,
      left:.18+.08*breath+.21*uncertainty,right:.21+.09*breath,
      spread:.72+.15*breath,palm:.47,look:.64+.18*breath,
      held:i?undefined:{right:greeting(time-cues.hello-2.1,salute)}},signal);
    one.lit=.584+.31*breath*independent+3.31*signal;
    one.choose(1,one.lit);
    one.root.updateMatrix();
  }
  return signal;
}

export async function listening(tools){
  const water=await nightWater(tools);
  const {scene,camera}=water;
  const swimmers=await school(tools,water);
  const brighten=illumination(scene);
  const alternate=new URLSearchParams(location.search).get('angle')==='B';
  Object.assign(scene.userData.look,{warmth:.21,exposure:1.076,bloom:.82,clarity:.86,vibrance:.29});
  return {scene,camera,dispose:water.dispose,update(frame){
    const t=frame.time-299.52;
    const surge=listen(swimmers,water.offset,frame,t);
    travelling(camera,t,swimmers[0],alternate);
    brighten(swimmers[0].root.position,surge);
    if(!frame.studio)water.update(t,swimmers);
  }};
}
