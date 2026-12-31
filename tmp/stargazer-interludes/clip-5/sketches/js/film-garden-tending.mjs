// The Skeptics who stayed at home and looked after the garden. Three have work in their
// hands: a stem that the current laid down, a ripple in the sand, a lamp for the table.
import {vec} from './film-forms.mjs';
import {crookedLamp,lampGrip} from './film-lamp.mjs';
import {fade,pulse} from './film-architect-camera.mjs';
import {crown} from './film-glances.mjs';
import {actor} from './film-garden-acting.mjs';
import {between,comeCloser,handOn,idle} from './film-garden-hands.mjs';
import {bearer,dayLooks,follower,nurslingAt,passing,rippleAt,stations} from './film-garden-places.mjs';
import {nursling} from './film-garden-nursling.mjs';
import {ripple} from './film-garden-ripple.mjs';
import {strokeAt} from './film-garden-pressure.mjs';

const {sin,exp}=Math;

/** Where a body has to be so that its hand, HAND in its own axes, is at POINT. */
function over(point,hand,nose,back,size){
  const z=vec(...nose).normalize().negate(),x=vec(...back).cross(z).normalize(),y=z.clone().cross(x);
  return vec(...point).addScaledVector(x,-hand[0]*size).addScaledVector(y,-hand[1]*size).addScaledVector(z,-hand[2]*size).toArray();
}

// It lifts in two goes, because the first one slips. When the hand lets go, the stem nods and comes to rest.
const lies=1.30, stands=.10, lets=412.7;
const leans=t=>lies-(lies-.62)*fade(406.7,408.7,t)+.20*pulse(408.8,409.05,409.5,410.4,t)-(.62-stands)*fade(409.7,411.5,t)
  +(t<lets?0:.13*exp(-1.1*(t-lets))*sin(4.3*(t-lets))+.05*(1-exp(-1.1*(t-lets))));

const lens=vec(-5.2,4.1,8.7);          // where they are seen from, while they are near
/** The face of careful people: 3 of 10 on the scale of worry, 4 when it frets, and 2 of gladness when something is well again. SIDE: which eye narrows. HARD: something has gone wrong or has to be checked. RIGHT: it is well again. */
const frets=(t,side,hard=0,right=0)=>({worry:(.32+.1*hard)*(1-.8*right),doubt:side*(.15+.2*hard)*(1-right),sorrow:.12*hard*(1-right),
  joy:.2*right,love:.2*right,tilt:side*(.10+.12*hard),lens,show:.7});

function lifter(one,plant){
  const size=1.08, nose=[-.32,.05,.95], back=[-.05,1,-.05], grip=.402;
  const {place}=plant.stem(grip,stands+.25);
  const here=over(place.toArray(),[-.33,-.40,-.80],nose,back,size);
  const move=actor(one,{size,looks:dayLooks.lifter,stations:stations([
    [,400,here.map((v,i)=>v-[.02,.16,.02][i]),nose,back],
    [406.7,410.6,here,nose,back],
    [412.4,415.3,[here[0]-2.1,here[1]+1.65,here[2]-1.5],[-.85,.10,-.45],[.1,1,.1]],
    [415.2,418.6,[-6.4,2.8,-3.3],undefined,undefined,2]
  ])});
  return {
    place(t){
      plant.lean(leans(t),1-fade(412.63,413.44,t));
      move.place(t);
    },
    act(t,places){
      const level=grip+.031*fade(.35,1.12,leans(t));
      const {place,under,runs}=plant.stem(level,leans(t));
      const across=under.clone().cross(runs);
      if(across.z<0)across.negate();
      const at=place.clone().addScaledVector(under,.105+.38*fade(412.5,413.08,t)).addScaledVector(across,-.29*fade(412.49,413,t));
      // The other palm stays beside the bud, ready to catch it, and touches it once it stands.
      const bud=plant.stem(.60,leans(t)), near=.13-.030*pulse(411.5,411.9,412.2,412.6,t);
      const guard=bud.place.clone().addScaledVector(bud.under,-near);
      const holds=()=>handOn(one,-1,'flat',{at:at.toArray(),along:across.clone().lerp(runs,.558).toArray(),back:under.toArray()});
      const presses=()=>handOn(one,1,'bowl',{at:guard.toArray(),along:across.clone().addScaledVector(under,.25).toArray(),back:bud.under.clone().negate().toArray()});
      const works=1-fade(412.75,413.6,t);
      if(works){
        // Let the shoulder ease back once the palm slides off the stem.
        const home=one.root.position.clone();
        comeCloser(one,-1,holds());
        one.root.position.lerp(home,1-works);
      }
      one.root.position.y+=.82*pulse(412.55,413.27,414.25,415.6,t);
      one.root.updateMatrix();
      const release=between(holds(),idle(t),fade(413.04,413.88,t));
      const retreat=vec(0,.10,-.36).multiplyScalar(pulse(412.61,413.01,413.68,414,t));
      retreat.applyQuaternion(one.root.quaternion.clone().invert()).divide(one.root.scale);
      retreat.x*=-1;
      release.wrist.add(retreat);
      move.act(t,places,{look:.10,spread:.8,
        held:{left:release,right:between(presses(),idle(t+2),fade(412.5,413.3,t))}},
        frets(t,1,pulse(408.75,409,410.6,411.4,t),pulse(411.7,412.3,413.6,414.4,t)));
    }
  };
}

function smoother(one,sand){
  const size=1.08, nose=[-.64,-.12,.74], back=[0,1,.08], [[first]]=rippleAt.strokes;
  const here=over(sand.at(0,first),[-.30,-.55,-.68],nose,back,size), [ax,az]=rippleAt.along;
  const move=actor(one,{size,looks:dayLooks.smoother,stations:stations([
    [,400,here,nose,back],
    [413.4,416.6,[here[0]+1.7,here[1]+1.95,here[2]-1.6],[.55,.22,-.8],[-.1,1,.3]],
    [416.6,421.5,[here[0]+3.4,here[1]+2.15,here[2]-6.5],undefined,undefined,2]
  ])});
  const palm=vec();
  // The other hand stands on the sand beside it.
  const [rx,ry,rz]=sand.support;
  // Expect contact on the three working strokes, never on the return.
  one.mesh.userData.pressing=t=>rippleAt.strokes.some(([from,to])=>from<=t&&t<=to)?sand.surface:null;
  let on;
  function sweep(t){
    // From -1 to 1 with pressure, and back a hand's breadth above the sand.
    const motion=strokeAt(rippleAt.strokes,t);
    on=motion.on;
    const [x,y,z]=sand.at(on,t);
    return palm.set(x,y+.0169+motion.lift+.09*fade(413,413.6,t),z);
  }
  return {palm,
    place(t){
      move.place(t);
      sweep(t);
      sand.smooth(t);
      // The whole body leans into the stroke of the palm and comes back with it.
      const lean=.11*(on+.4)*(1-fade(413.1,415,t));
      one.root.position.add(vec(ax*lean,.02*on,az*lean));
      one.root.updateMatrix();
    },
    act(t,places){
      const strokes=()=>handOn(one,-1,'flat',{at:palm.toArray(),along:[-.45,0,.8],back:[0,1,0]});
      const props=()=>handOn(one,1,'flat',{at:[rx,ry+.0164+.36*fade(413.03,413.49,t),rz],along:[-.75,0,.35],back:[0,1,0]});
      const gone=fade(413.1,414,t);
      if(gone<1){
        const home=one.root.position.clone();
        comeCloser(one,-1,strokes());
        one.root.position.lerp(home,gone);
      }
      one.root.position.y+=.67*pulse(413.05,413.98,415,416.75,t);
      one.root.updateMatrix();
      // The long outer digit turns down when the wrist rolls. Lift the
      // wrist through the roll before letting the free hand trail.
      const raised=between(props(),idle(t+3),fade(413.3,414.1,t));
      const lift=.16*pulse(413.31,413.55,413.8,414.16,t);
      raised.wrist.add(vec(0,lift,0).applyQuaternion(one.root.quaternion.clone().invert()).divide(one.root.scale));
      move.act(t,places,{look:.10,spread:.84,held:{left:between(strokes(),idle(t),gone),right:raised}},
        frets(t,-1,pulse(410,410.2,410.9,411.5,t),pulse(412.9,413.3,413.9,414.5,t)));
    }
  };
}

function lampBearer(one,parent){
  const lamp=crookedLamp(parent,[0,0,0],2.2), move=actor(one,{size:1.24,stations:bearer,looks:dayLooks.bearer});
  return {lamp,
    place(t){
      const {push}=move.place(t);
      // It hangs from the hand and trails behind every stroke.
      lamp.rotation.set(.05*sin(1.1*t)-.16*push,-.24+.07*sin(.7*t),.07*sin(1.7*t+.6),'ZXY');
    },
    act(t,places){
      const grip=lampGrip(lamp,one.root,'child',0,1);
      grip.offset.add(vec(0,-.000464,0).applyQuaternion(lamp.quaternion));
      grip.wrist=vec(.40,-.40+.015*sin(1.3*t),-.80);
      grip.out=[1,-.47,-.06];
      lamp.position.copy(grip.wrist).applyMatrix4(one.root.matrix).sub(grip.offset);
      move.act(t,places,{look:.08,spread:.8,left:.16+.10*sin(.8*t),held:{right:grip}},frets(t,-1));
    }
  };
}

/** Who does the work: numbers of the guests at the table. */
export const gardeners={lifter:2,smoother:9,bearer:15,follower:16};

/** GUESTS: the people of the evening, by their number at the table. LIBRARY: the flowers of the bed. */
export function tending(parent,garden,guests,library){
  const silk=garden.children.find(part=>part.name.startsWith('Garden | First ripple '));
  const plant=nursling(garden,library.shapes['First ripple 1'],silk.material,nurslingAt), sand=ripple(garden,rippleAt);
  const people={lifter:lifter(guests[gardeners.lifter],plant),smoother:smoother(guests[gardeners.smoother],sand),
    bearer:lampBearer(guests[gardeners.bearer],parent),
    follower:actor(guests[gardeners.follower],{size:.68,stations:follower,looks:dayLooks.follower})};
  const others=passing.map(({guest,size,way})=>actor(guests[guest],{size,stations:way}));
  const busy=new Set([...Object.values(gardeners),...passing.map(({guest})=>guest)]), {lamp}=people.bearer;
  const places={lamp:lamp.position,palm:people.smoother.palm,bud:vec(),surface:vec(-1,26,14),start:vec(...sand.at(-1,0)),edge:vec(...sand.at(1,0)),table:vec(-1.3,.9,-11.8),lifter:vec(),smoother:vec()};
  return (visible,t)=>{
    plant.mesh.visible=lamp.visible=sand.silt.visible=visible;
    // What the palm has smoothed stays smooth in the evening.
    if(!visible)return sand.smooth(t);
    guests.forEach((one,i)=>{one.root.visible=busy.has(i);});
    for(const one of Object.values(people))one.place(t);
    places.bud.copy(plant.stem(.6,leans(t)).place);
    places.lifter.copy(crown(guests[gardeners.lifter]));
    places.smoother.copy(crown(guests[gardeners.smoother]));
    // The lamp has to hang in its hand before the others look at it.
    people.bearer.act(t,places);
    people.lifter.act(t,places);
    people.smoother.act(t,places);
    people.follower.act(t,places,{look:.08,left:.30+.22*sin(1.3*t),right:.28+.2*sin(1.1*t+1)},frets(t,1));
    for(const [i,one] of others.entries()){
      one.place(t);
      one.act(t,places,{look:.08,left:.12+.05*sin(t+i),right:.10},frets(t+i,i%2?1:-1));
    }
  };
}
