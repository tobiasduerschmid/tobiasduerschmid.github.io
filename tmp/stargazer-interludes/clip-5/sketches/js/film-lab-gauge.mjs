// A counterweighted pointer suspended below the lower winding. One hand
// grips the amber stop. The opposite hand is free to switch the next beam.
import * as T from '/three/three.module.js';
import { grow, hoop, oval, pose, put, scatter, turn } from './film-forms.mjs';

const polar=(a,r,z=0)=>[r*Math.sin(a),-r*Math.cos(a),z];
const arc=(r,z,max)=>Array.from({length:41},(_,i)=>polar((i/20-1)*max,r,z));

function index(gauge,mat) {
  const teeth=[],beads=[];
  for(let i=-24;i<=24;i++) {
    const large=i%4===0,angle=i*.047;
    const reach=large?.083:i%2?.029:.048;
    teeth.push(pose(polar(angle,.481-reach/2,.016),[0,0,angle],[.0048,reach/2,.008]));
    if(large)beads.push(pose(polar(angle,.522,.016),[0,0,angle]));
  }
  scatter(gauge,new T.CylinderGeometry(1,1,2,7),mat.gold,teeth).name='Angular scale';
  scatter(gauge,new T.IcosahedronGeometry(.011,2),mat.amber,beads).name='Nacre pins';
  for(const [r,z,thick] of [[.52,0,.021],[.49,.008,.009],[.386,0,.012],[.312,-.007,.008]]){
    grow(gauge,thick===.021?mat.dark:mat.gold,arc(r,z,1.21),thick,{steps:86,sides:9});
  }
  for(const sign of [-1,1]){
    const angle=sign*1.21;
    const foot=polar(angle,.51);
    grow(gauge,mat.dark,[[0,0,0],polar(angle,.166),polar(angle,.38),foot],t=>.011+.012*t*t);
    for(const offset of [-.031,.031]){
      grow(gauge,mat.gold,[[0,0,offset*.4],polar(angle,.18,offset),polar(angle,.34,offset),foot],.0046);
    }
    oval(gauge,mat.gold,foot,[.036,.036,.042],20);
    for(const arm of [.312,.386]) {
      const hook=polar(angle,arm);
      const hinge=[.526*sign,.359,-.132];
      grow(gauge,mat.dark,[hook,[.47*sign,-.024,-.025],[.503*sign,.155,-.053],hinge],
        t=>.009+.012*(2*t-1)**4);
      oval(gauge,mat.gold,hinge,[.038,.053,.041],24);
    }
  }
}

function bearing(gauge,mat) {
  const housing=turn(gauge,mat.dark,[[0,-.076],[.078,-.071],[.114,-.046],[.12,.016],
    [.102,.048],[.086,.058],[.068,.064],[.058,.047],[0,.047]],48);
  housing.rotation.x=Math.PI/2;
  for(const [r,z] of [[.114,-.03],[.116,.031],[.079,.066]]){
    hoop(gauge,mat.gold,{radius:r,at:[0,0,z],gauge:.008,segments:48,sides:8});
  }
  oval(gauge,mat.glass,[0,0,.065],[.078,.078,.022]);
  oval(gauge,mat.amber,[0,0,.056],[.047,.047,.018]);
  for(const sign of [-1,1]){
    const arc=[[.045*sign,.076,-.04],[.09*sign,.172,-.058],[.114*sign,.249,-.072],[.086*sign,.361,-.042]];
    grow(gauge,mat.dark,arc,t=>.018+.016*(2*t-1)**4);
    grow(gauge,mat.gold,arc.map(([x,y,z])=>[x+.019*sign,y,z+.013]),.007);
    oval(gauge,mat.gold,arc.at(-1),[.043,.038,.04],20);
  }
}

export function gauge(parent,mat) {
  const dial=put(parent,new T.Group(),[0,-1.475,1.47]);
  dial.name='Pulse meter';
  dial.rotation.x=-.142;
  index(dial,mat);
  bearing(dial,mat);
  const arm=put(dial,new T.Group(),[0,0,.037]);
  arm.name='Needle and counterweight';
  grow(arm,mat.gold,[[0,.214,0],[0,0,0],[0,-.226,0],[0,-.484,0]],t=>.013-.008*t);
  oval(arm,mat.dark,[0,.212,0],[.033,.050,.027],24);
  oval(arm,mat.amber,[0,.219,.024],[.019,.032,.009],18);
  oval(arm,mat.amber,[0,-.453,.007],[.011,.037,.008],20);
  arm.rotation.z=.431;
  put(dial,new T.PointLight(0xff9147,.73,1.32),[-.17,-.06,.23]).userData.size=.061;
  // Keep the moving pointer inboard of the operator's free hand.
  // The opposing hand makes contact with the ignition lens.
  const at=[-.343,-.19,1.24], joint=[-.45,-1.115,1.373];
  const lever=put(parent,new T.Group(),joint);
  lever.name='Left trigger';
  const grip=at.map((v,i)=>v-joint[i]);
  const path=[[0,0,0],[.031,.089,0],[.082,.375,-.032],[.119,.672,-.087],grip];
  grow(lever,mat.dark,path,t=>.009+.013*(1-t)**4);
  grow(lever,mat.gold,path.map(([x,y,z],i)=>[x+.021*Math.sin(Math.PI*i/4),y,z]),.0045);
  oval(lever,mat.gold,[0,0,0],[.053,.061,.051],25);
  oval(lever,mat.glass,grip,[.071,.072,.071],40);
  oval(lever,mat.amber,grip,[.034,.034,.034],24);
  hoop(lever,mat.gold,{radius:.071,gauge:.005,at:grip,segments:40,sides:8}).rotation.x=-1.19;
  return {arm,lever};
}
