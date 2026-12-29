// The distant families share a stroke. Neighbours borrow one another's timing,
// then lift their heads one at a time when the three new lights appear.
import * as T from '/three/three.module.js';
import { facing, stands } from './draft-kit.mjs';
import { vec } from './film-forms.mjs';
import { ease,steady } from './film-garden-camera.mjs';
import { atSupper } from './film-garden-company.mjs';

const {sin,cos}=Math;

function school(cluster){
  const stroke=cluster.geometry.attributes.swimOf;
  const poses=cluster.instanceMatrix.array.slice(), phase=stroke.array.slice();
  const matrix=new T.Matrix4(),rest=new T.Matrix4(),tilt=new T.Matrix4();
  return (t,turn)=>{
    for(let i=0;i<cluster.count;i++){
      const u=phase[i*4], beat=t*.65+u;
      stroke.setX(i,u+t*.83);
      rest.fromArray(poses,16*i);
      tilt.makeRotationX(.91*(1.-turn)+.097*cos(beat));
      matrix.multiplyMatrices(rest,tilt);
      matrix.elements[12]+=.32*sin(.64*beat);
      matrix.elements[13]+=.139*cos(beat)+turn*.24;
      matrix.elements[14]+=.31*sin(beat);
      cluster.setMatrixAt(i,matrix);
    }
    stroke.needsUpdate=true;
    cluster.instanceMatrix.needsUpdate=true;
  };
}

const work=new Map([
  [0,[-7.8,1.98,-1.4]],[2,[-6.4,2.39,-5.1]],[4,[-3.3,2.18,-3.3]],
  [7,[2.56,3.05,-8.21]],[9,[6.12,2.2,-2.46]],[10,[7.28,2.57,-3.4]],
  [11,[8.35,3.82,-7.12]],[13,[8.04,2.23,-7.42]],[18,[4.25,1.81,-1.6]]
]);

function tending(one,index,t){
  const site=work.get(index);
  one.root.visible=!!site;
  if(!site)return;
  const a=.83*t+index*2.4;
  const at=[site[0]+.32*cos(a*.74),site[1]+.156*sin(a),site[2]+.37*sin(a*.52)];
  stands(one,at,[.56*sin(index+1.7)+.11*cos(a),-.84+.12*sin(a),.81],[.14*sin(a),.84,.6],
    index===13||index===18?.68:1.065);
  one.swim(t*.89+index,{energy:.32,bank:.18*cos(a),left:.65+.22*sin(a),right:.63-.29*cos(a),
    palm:.23,look:.51,spread:.66,lean:-.14});
}

function together(one,index){
  const resting=steady(one.root);
  const turn=new T.Quaternion().setFromRotationMatrix(facing([0,0,0],
    [index%2?.85:-.79,.077+.37*sin(index),.31],[.05,.76,.86]));
  return frame=>{
    const {time,seconds:t,cues}=frame;
    const delta=.24*resting.position.x+.65*(index%3)-.48;
    const join=ease(cues.turns+delta-.91,cues.turns+delta+1.83,time);
    const wave=.92*t+index*2.399;
    const lift=.15*sin(wave)+.53*join;
    one.root.visible=true;
    one.root.position.copy(resting.position).add(vec(.31*cos(wave*.58),lift,.29*sin(wave*.517)));
    one.root.scale.copy(resting.scale);
    one.root.quaternion.slerpQuaternions(turn,resting.orientation,join);
    one.root.rotateZ(.105*sin(wave*.57)+.027*cos(2*wave));
    one.swim(.95*t+index*2.13,{energy:.42+.073*cos(wave),bank:.19*sin(wave),
      left:.32+join*.42+.183*cos(wave*.79),right:.28+join*.47+.179*sin(wave*.95),
      palm:.16+.41*join,look:.42+.42*join,spread:.74+.24*join});
  };
}

function host(one,frame){
  const {time,seconds:t,cues}=frame;
  const see=ease(cues.lights-.12,cues.turns+1.34,time);
  const leave=ease(cues.back-.88,cues.up+2.24,time);
  const climb=ease(cues.up+2.06,cues.leaves+6.52,time);
  const reach=.62*Math.sin(1.11*t+.6);
  const x=-.467+.094*Math.sin(.51*t)+.63*leave+.83*climb;
  const y=2.25+.144*cos(.92*t)+.14*see+1.24*leave+9.41*climb;
  const z=-3.31+.136*cos(.729*t)-.64*leave-3.21*climb;
  const bearing=[-.74+.67*see+.115*Math.sin(.72*t),.19+.86*see,-.28-.31*see+.24*leave];
  stands(one,[x,y,z],bearing,[.13,.84,1.],1.17);
  one.root.rotateZ(.064*Math.sin(.68*t)+.29*Math.sin(leave*Math.PI));
  one.swim(3.82+.92*t+.36*leave,{energy:.33+.24*leave+.06*reach,bank:-.14+.28*Math.sin(.72*t),
    left:.43+.49*see-.39*climb+.09*reach,right:.38-.25*see+.37*leave,
    spread:.85+.14*see,palm:.72*see,look:.46+.34*see,lean:.084*reach});
  one.shine({strength:1.24+.32*see,screen:1080,ripple:time>cues.up ? time-cues.up : -1});
}

export async function guests(parent,live){
  const cast=await atSupper(parent);
  // In preview only the foreground guests intercept the three moving beams.
  if(live)for(const cluster of cast.distant)cluster.castShadow=false;
  const turns=cast.guestsAtTable.map(together), families=cast.distant.map(school);
  return frame=>{
    const celebration=frame.number===44;
    cast.guests.visible=celebration||frame.number===35;
    if(!cast.guests.visible)return;
    cast.friend.root.visible=celebration;
    for(const cluster of cast.distant)cluster.visible=celebration;
    if(!celebration){
      cast.guestsAtTable.forEach((one,i)=>tending(one,i,frame.seconds));
      return;
    }
    const turn=ease(frame.cues.turns,frame.cues.turns+3.23,frame.time);
    for(const group of families)group(frame.seconds,turn);
    for(const shift of turns)shift(frame);
    host(cast.friend,frame);
  };
}
