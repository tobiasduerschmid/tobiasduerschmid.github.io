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
      const u=phase[i*4], pace=1.+.083*cos(2.47*u), beat=t*.65*pace+u;
      stroke.setX(i,u+t*.83*pace);
      rest.fromArray(poses,16*i);
      const hear=ease(.16+.15*cos(u),.82+.16*sin(u),turn);
      tilt.makeRotationX(.91*(1.-hear)+.097*cos(beat));
      matrix.multiplyMatrices(rest,tilt);
      matrix.elements[12]+=.23*sin(.64*beat);
      matrix.elements[13]+=.139*cos(beat)+hear*.24;
      matrix.elements[14]+=.31*sin(beat);
      cluster.setMatrixAt(i,matrix);
    }
    stroke.needsUpdate=true;
    cluster.instanceMatrix.needsUpdate=true;
  };
}

const work=new Map([
  [0,[-7.8,2.38,-1.55]],[2,[-6.4,2.39,-5.1]],[4,[-3.3,2.18,-3.3]],
  [7,[2.56,3.05,-8.21]],[9,[6.13,2.53,-2.27]],[10,[7.57,2.86,-3.93]],
  [11,[8.35,3.82,-7.12]],[13,[8.04,2.23,-7.42]],[18,[3.89,1.69,-1.47]]
]);

function tending(one,index,t){
  const site=work.get(index);
  one.root.visible=!!site;
  if(!site)return;
  const a=.83*t+index*2.4;
  // Gaze settles on the bud ahead of the hand. A neighbouring gardener
  // reaches on the other side of the bed, on a different half-stroke.
  const side=index%2?1:-1;
  const child=index===13||index===18;
  const watch=.5+.5*sin(a*.86+.63);
  const inspect=(.5+.5*sin(a*.86))**2;
  const at=[site[0]+.26*cos(a*.74)+side*.096*inspect,
    site[1]+.12*sin(a)-.185*inspect,site[2]+.32*sin(a*.52)+.095*inspect];
  stands(one,at,[.56*sin(index+1.7)+.11*cos(a),-.84+.12*sin(a)-.148*watch,.81],[.14*sin(a),.84,.6],
    child?.68:1.065);
  // Young gardeners keep both wings high above their reaching elbows.
  const bank=(child?.12:.18)*cos(a)+side*(child?.062:.104)*inspect;
  one.swim(t*.89+index,{energy:.34-.096*inspect,bank,
    left:.58+.18*sin(a)+(side<0?.22:.07)*inspect,
    right:.57-.23*cos(a)+(side>0?.22:.07)*inspect,
    gaze:[.14*sin(a-.76)+side*.071*watch,-.097*cos(a*.74)-.078*watch],
    cradle:{left:side*.11*inspect,right:-side*.11*inspect},
    palm:.19+.37*inspect,look:.54+.213*watch,spread:.69+.085*inspect,lean:-.14+.081*inspect});
}

// Seat neighbours face one another before the lights arrive. Children
// 8, 13, 14, 16 and 18 have a taller companion close enough to answer.
const neighbours=[1,0,3,2,5,4,16,8,7,10,9,13,13,12,15,14,6,18,17,18];

function together(one,index,party){
  const neighbour=party[neighbours[index]];
  const resting=steady(one.root);
  const across=neighbour.root.position.clone().sub(resting.position).normalize();
  const side=across.x>0?1:-1;
  const child=resting.scale.x<.74;
  const turn=new T.Quaternion().setFromRotationMatrix(facing([0,0,0],
    [.48*side+.55*across.x,.08+.58*across.y,.32+.41*across.z],[.05,.76,.86]));
  const drift=vec();
  const delay=.122*resting.position.x+.29*sin(2.7*index)-(child?.35:0);
  const response=.07+.21*(.5+.5*cos(1.83*index))+.093*(index%3);
  return frame=>{
    const {time,seconds:t,cues}=frame;
    // First a glance, then a stroke. Even the earliest child has to wait
    // until the shaft is visible. Their parents finish a little later.
    let notice=0,join=0,follow=0,rise=0;
    if(frame.number===44){
      const first=Math.max(cues.lights+response,cues.turns+delay-.85);
      notice=ease(first,first+(child?.61:.85),time);
      // Push off early enough that the trailing tip clears the table
      // as the head turns. Settle slowly after the stroke has finished.
      rise=one.risingRoom*ease(first,first+1.36,time)*(1-ease(first+1.54,first+3.85,time));
      join=ease(first+.29,first+(child?1.91:2.58),time);
      follow=ease(cues.up+delay-1.1,cues.up+delay+.84,time);
    }
    const liftWing=notice*(1-follow);
    const wave=(.92+.077*cos(4.71*index)+(child?.12:0))*t+index*2.399;
    const offer=(1-notice)*(.5+.5*sin(1.28*t+.79*index));
    const catchUp=notice*(1-join);
    const lift=.15*sin(wave)+.53*join-.094*catchUp+.062*offer*across.y+rise;
    one.root.visible=true;
    drift.set(.266*cos(wave*.58)+.09*offer*across.x,lift,.257*sin(wave*.517)+.09*offer*across.z);
    one.root.position.copy(resting.position).add(drift);
    one.root.scale.copy(resting.scale);
    one.root.quaternion.slerpQuaternions(turn,resting.orientation,join);
    one.root.rotateZ(.105*sin(wave*.57)+.027*cos(2*wave)-side*(.13*catchUp+.068*offer));
    one.swim(.95*t+index*2.13,{energy:.42+.073*cos(wave),bank:.19*sin(wave),
      gaze:[side*(.064*offer-.199*catchUp),.146*notice+.083*follow+.121*across.y*offer],
      cradle:{left:(side>0?.175:.09)*liftWing+.112*offer,
        right:(side>0?.09:.175)*liftWing-.07*offer},
      left:.32+join*(child?.296:.42)+(child?.096:.183)*cos(wave*.79)+(side>0?.16:.048)*offer,
      right:.28+join*.47+.179*sin(wave*.95)+(side<0?.16:.048)*offer,
      palm:.16+.41*join+.19*offer,look:.42+.42*join,spread:.74+.24*join});
  };
}

// The preceding sky shot sees the same people below, still conversing.
// Continue the stroke phase across the cut without anticipating the light.
function responseToSky({number,time,cues}){
  if(number===43)return {see:0,catchLight:0,glance:0,rise:0,leave:0,climb:0,trust:0,
    open:0,welcome:0,gather:0,extend:0,glide:0};
  const see=ease(cues.lights-.12,cues.turns+1.34,time);
  const catchLight=ease(cues.lights-.41,cues.lights+.63,time);
  const glance=ease(cues.back-.94,cues.back+.23,time)*(1-ease(cues.back+1.3,cues.up,time));
  const rise=ease(cues.up-.68,cues.up+.78,time);
  const leave=ease(cues.back-.88,cues.up+2.24,time);
  const climb=ease(cues.up+2.06,cues.leaves+6.52,time);
  // His left hand is already raised. The other opens in answer to the
  // lights on “This time”. Let the last stroke carry him into the pause.
  const trust=ease(cues.leaves-3.67,cues.leaves-.14,time);
  const open=ease(cues.leaves-2.34,cues.leaves+.87,time);
  const welcome=ease(cues.leaves+.21,cues.leaves+2.31,time);
  const gather=welcome*(1-ease(cues.stops-4.15,cues.stops-1.24,time));
  const extend=ease(cues.stops-2.46,cues.stops+1.28,time);
  const glide=Math.max(0,(time-cues.leaves)/(cues.stops-cues.leaves))**2;
  return {see,catchLight,glance,rise,leave,climb,trust,open,welcome,gather,extend,glide};
}

function host(one,frame){
  const {time,seconds:t,cues}=frame;
  const {see,catchLight,glance,rise,leave,climb,trust,open,welcome,gather,extend,glide}=responseToSky(frame);
  const reach=.62*sin(1.11*t+.6);
  const x=-.467+.094*sin(.51*t)+.63*leave+.83*climb+1.47*glide;
  // Buoyancy lifts his tail over the tips as he turns into the beam.
  const y=2.25+.144*cos(.92*t)+.14*see+.60*see*(1-leave)+1.24*leave+9.41*climb+1.19*glide;
  const z=-3.31+.136*cos(.729*t)-.64*leave-3.21*climb-2.66*glide;
  const bearing=[-.74+.67*see+.115*sin(.72*t)+.41*trust,.19+.86*see,
    -.28-.31*see+.24*leave-.33*trust];
  stands(one,[x,y,z],bearing,[.13,.84,1.],1.17);
  one.root.rotateZ(.064*sin(.68*t)+.29*sin(leave*Math.PI)+.21*trust+.112*gather-.36*extend);
  const beat=sin(.72*t);
  const left=.43+.49*see-.39*climb+.09*reach;
  const right=.38-.25*see+.37*leave+.091*see*(1-leave);
  one.swim(3.82+.92*t+.36*leave,{energy:.33+.24*leave+.06*reach-.19*welcome+.21*gather,
    bank:-.14+.28*beat+.17*trust-.26*gather,
    gaze:[.213*(catchLight-see)-.217*glance+.18*trust-.23*gather-.24*extend,.167*catchLight-.198*glance+.082*rise-.076*trust],
    cradle:{left:.18*(catchLight-rise)-.17*glance+.21*open-.34*gather-.31*extend,
      right:.14*(see-rise)+.09*glance-.17*open+.36*gather+.32*extend},
    left:T.MathUtils.lerp(left,.825+.15*extend-.13*gather+.039*beat,trust),
    right:T.MathUtils.lerp(right,.965-.225*welcome+.262*extend+.106*gather,open),
    spread:.85+.14*see,palm:.72*see+.22*open-.19*gather,look:.46+.34*see-.14*open-.18*gather,lean:.084*reach});
  one.shine({strength:1.24+.32*see+.46*open,screen:1080,ripple:time>cues.up ? time-cues.up : -1});
}

export async function guests(parent,live){
  const cast=await atSupper(parent);
  // In preview only the foreground guests intercept the three moving beams.
  if(live)for(const cluster of cast.distant)cluster.castShadow=false;
  const turns=cast.guestsAtTable.map(together), families=cast.distant.map(school);
  return frame=>{
    const celebration=frame.number===43||frame.number===44;
    cast.guests.visible=celebration||frame.number===35;
    if(!cast.guests.visible)return;
    cast.friend.root.visible=celebration;
    for(const cluster of cast.distant)cluster.visible=celebration;
    if(!celebration){
      cast.guestsAtTable.forEach((one,i)=>tending(one,i,frame.seconds));
      return;
    }
    const turn=frame.number===43?0:ease(frame.cues.turns,frame.cues.turns+3.23,frame.time);
    for(const group of families)group(frame.seconds,turn);
    for(const shift of turns)shift(frame);
    host(cast.friend,frame);
    return cast.friend.root.position;
  };
}
