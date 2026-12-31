// Everybody else at the table: they talk, look up one after another, and then cannot hold still for joy.
// Every change of place is a stroke of film-swim-course.mjs. Seconds of the film.
import * as T from '/three/three.module.js';
import {facing} from './draft-kit.mjs';
import {fade,pulse} from './film-architect-camera.mjs';
import {vec} from './film-forms.mjs';
import {steady} from './film-garden-camera.mjs';
import {crown} from './film-glances.mjs';
import {actor} from './film-garden-acting.mjs';
import {dances,stations} from './film-garden-places.mjs';
import {swimCourse} from './film-swim-course.mjs';

const {sin,cos}=Math;
const lot=number=>n=>{const x=sin(number*37.71+n*61.93)*9173.37;return x-Math.floor(x);};
const plus=(place,...way)=>place.map((v,i)=>v+way[i]);

// Seat neighbours face one another before the lights arrive.
const neighbours=[1,0,3,2,5,4,15,8,11,8,9,13,13,12,15,14,15,18,17,14];
/** How much higher somebody rises when the light comes, in metres: over the hanging light, or over the way of those who race along the table. */
const overLamp=new Map([[2,.42],[4,1.15],[6,1.9],[9,1.7],[11,1.8]]);

/** When somebody has seen the light. The children need a little longer to tear themselves away. */
const notices=(index,x,child)=>Math.max(489.65+.21*(.5+.5*cos(1.83*index))+.12*(index%3),490.44+.122*x+.29*sin(2.7*index)+(child?.35:0));

const lens=vec(4.1,3.7,3.6);           // where they are seen from
/** The one evening on which nobody worries: light-hearted at the table (5 of 10), a start and wonder when the light
 * comes at FIRST, and then the joy grows for two or three seconds and stays at 9. OWN, 0 to 1: nobody bursts out laughing at the same time. */
export function happy(t,first,own=.5){
  const starts=pulse(first-.1,first+.05,first+.3,first+.9,t), sees=pulse(first,first+.5,492.8+.8*own,494.4+.8*own,t), knows=fade(492.2+.8*own,494.8+.8*own,t);
  const bursts=knows*Math.max(0,sin(1.7*t+6*own))**2;
  return {joy:.5*(1-fade(first,first+.4,t))+.78*knows+.12*bursts,wonder:.8*sees,fear:.25*starts,excite:.35*sees+.9*bursts,lens,show:.7};
}

function guest(one,index,party){
  const {position,orientation,scale}=steady(one.root), size=scale.x, child=size<.74, own=lot(index), here=position.toArray();
  const neighbour=party[neighbours[index]], to=neighbour.root.position.clone().sub(position).normalize(), side=to.x>0?1:-1;
  const nose=vec(0,0,-1).applyQuaternion(orientation).toArray(),back=vec(0,1,0).applyQuaternion(orientation).toArray();
  const talk=[.48*side+.55*to.x,.16+.58*to.y,.22+.41*to.z],talkBack=[.05,.76,.86];
  const first=notices(index,here[0],child), up=here.map((v,i)=>v+(i===1?.32+(overLamp.get(index)??0):0));
  // Joy: short hops, now up, now towards the neighbour. No two of them hop together.
  const hops=[...dances[index]??[]].map(({leave,at,place,nose,back,strokes})=>[leave,at,place,nose,back,strokes]);
  let t=492.7+1.2*own(1), high=.2;
  for(let k=0;!dances[index]&&t<499.4;k++){
    // Up, over to the neighbour, round to us: never twice the same, and never at rest.
    const what=(k+index)%3, across=.95*(own(30+k)-.5)+(what===1?.75*side:-.2*side);
    high=(what===0?1.25:what===1?.65:.35)*(child?1.35:1)*(.75+.5*own(20+k));
    const every=1.15+.3*own(10+k);
    hops.push([t,t+every+.9,plus(up,across,high,.9*(own(40+k)-.4)),
      ...[[[.5*(own(50+k)-.5),1,-.2],[.2*side,.42,1]],[[.85*side,.6,.2],[-.45*side,.7,.5]],[[.55,.42,.72],[-.2,1,-.25]]][what],1]);
    t+=every;
  }
  const end=501.2+1.6*own(3);
  // The runner rounds the far end of the table at the fourth mark.
  const corner=index===15?dances[index][3].at:null;
  const move=actor(one,{size,
    looks:[[470,first,'neighbour'],[first,493.4+own(4),'light'],[493.4+own(4),496+own(4),'neighbour'],[496+own(4),498+own(4),'child'],[498+own(4),500.7,'light'],[500.7+.8*own(5),530,'skeptic']],
    stations:stations([
      [,470,here,talk,talkBack],
      [476+3*own(6),479.4+3*own(6),plus(here,.18*to.x,.10,.16*to.z),talk,talkBack],
      [483.8+1.3*own(7),486.6+1.3*own(7),plus(here,-.06*to.x,-.04,-.05*to.z),[talk[0]*.8,talk[1]+.2,talk[2]],talkBack],
      [first,first+(child?1.9:2.3),up,nose,back,1],
      ...hops,
      [end,end+3.1,dances[index]?plus(dances[index].at(-1).place,0,.35,-.2):plus(up,0,.9,-.3),[nose[0]*.5,1,-.3],[0,.45,1]]
    ])});
  const places={neighbour:vec()};
  return {
    place(t){
      move.place(t);
      // As the neighbours level out, let the right dancer drift a little
      // farther out until its tail has swung past the other's open wing.
      if(index===5){
        one.root.position.x+=.27*pulse(503.18,504.08,504.44,505.47,t);
        one.root.updateMatrix();
      }
    },
    act(t,{light,skeptic,child}){
      places.neighbour.copy(crown(neighbour));
      const sees=fade(first,first+1.2,t),joy=fade(492.8,494.6,t)*(1-fade(505,508.5,t)),waves=fade(501,502.6,t);
      const rate=(child?3.6:2.9)+.6*own(8),swing=k=>.5+.5*sin(rate*t+6.3*own(9)+k);
      // Talking hands before; afterwards both open, and never at the same height.
      const talking=(1-sees)*.34*swing(0);
      const delight=happy(t,first,own(2));
      // Carry the crown with the bank instead of fighting to face the lens.
      if(corner!==null)delight.show*=1-.52*pulse(corner-.82,corner-.08,corner+.50,corner+1.35,t);
      move.act(t,{...places,light,skeptic,child},{look:.16*(1-joy),spread:.74+.2*sees,energy:.40*joy,
        left:.24+talking+sees*(.20+.42*joy*swing(1)+.24*waves*swing(3)),
        right:.22+.6*talking+sees*(.16+.42*joy*swing(2.6)+.40*waves*swing(4.4)),palm:.3*sees},delight);
    }
  };
}

/** GUESTS at the table without those whom another scene moves. */
export function joy(guests,busy){
  const others=guests.map((one,i)=>busy.has(i)?null:guest(one,i,guests)).filter(Boolean);
  return {place(t){for(const one of others)one.place(t);},act(t,places){for(const one of others)one.act(t,places);}};
}

/** The families behind the table are drawn in one go. Each member still has its own strokes. */
export function families(cluster,seed){
  const {swimOf}=cluster.geometry.attributes, rest=new T.Matrix4(),place=vec(),turn=new T.Quaternion(),scale=vec(),out=new T.Matrix4();
  const members=Array.from({length:cluster.count},(_,i)=>{
    cluster.getMatrixAt(i,rest);
    rest.decompose(place,turn,scale);
    const own=lot(seed+i),here=place.toArray(),size=scale.x,axis=(x,y,z)=>vec(x,y,z).applyQuaternion(turn).toArray();
    const nose=axis(0,0,-1),back=axis(0,1,0),first=491.2+2.4*own(1),leaps=Math.max(493,first+1.5)+.6*own(7),low=[nose[0]+own(2)-.5,.12,nose[2]+.9*own(3)];
    const course=swimCourse({number:seed+i,size,stations:stations([
      [,470,here,low,[0,1,.35]],
      [476+3*own(4),480+3*own(4),plus(here,.5*own(5),.2*own(6),.3),low,[.1,1,.35]],
      [first,first+2.6,plus(here,0,.45,0),nose,back,1],
      [leaps,leaps+2.1,plus(here,1.6*own(8)-.8,1.7,.5),[own(9)-.5,1,-.3],back,1],
      [leaps+1.6,leaps+3.7,plus(here,1.8*own(18)-.9,.7,.8),[own(12)-.5,.5,.6],[0,1,-.1],1],
      [leaps+3.3,leaps+5.4,plus(here,1.6*own(11)-.8,2.1,-.1),[own(12)-.5,.7,-.3],back,1],
      [503+2*own(13),506+2*own(13),plus(here,0,1.8,-.3),[.4*own(14)-.2,1,-.4],back]
    ])});
    return {course,size};
  });
  return t=>{
    for(const [i,{course,size}] of members.entries()){
      const {place,nose,back,own,swim}=course(t);
      cluster.setMatrixAt(i,facing(place,nose,back,size,out));
      swimOf.setXYZW(i,own,swim.energy+.10*fade(494,496,t)*(1-fade(504,507,t)),swim.bank,.16);
    }
    swimOf.needsUpdate=cluster.instanceMatrix.needsUpdate=true;
  };
}
