// Two small scenes at the table before the light comes: a grown one feeds a child
// from a bowl, and two friends circle with their wing tips together.
import * as T from '/three/three.module.js';
import {facing} from './draft-kit.mjs';
import {fade,pulse} from './film-architect-camera.mjs';
import {put,vec} from './film-forms.mjs';
import {crown} from './film-glances.mjs';
import {happy} from './film-garden-joy.mjs';
import {actor} from './film-garden-acting.mjs';
import {between,comeCloser,fromWrist,handOn,heldIn,idle} from './film-garden-hands.mjs';
import {circle,chase,eveningLooks,stations,supper,whirl} from './film-garden-places.mjs';
import {gardenBed} from './film-garden-roots.mjs';
import {world} from './film-garden-camera.mjs';
import {swimCourse} from './film-swim-course.mjs';

const {sin,cos,PI}=Math;

// The lens stands at the right of the table. In its picture ACROSS runs to the right and NEAR towards it.
const across=vec(.92,0,-.39),near=vec(.39,0,.92),up=vec(0,1,0);
const seen=(r,h,c)=>across.clone().multiplyScalar(r).addScaledVector(up,h).addScaledVector(near,c);
const from=(place,...way)=>vec(...place).add(seen(...way)).toArray();

/** A bowl from the table with its fruit, and one bite of the same fruit. */
function crockery(parent,garden){
  const find=name=>garden.children.find(part=>part.name.endsWith(name));
  const [shell,fruit]=[find('Scallop'),find('Taste 1')], bowl=put(parent,new T.Group());
  bowl.name='The bowl that goes round';
  for(const part of [shell,fruit]){
    const one=new T.Mesh(part.geometry,part.material);
    one.castShadow=one.receiveShadow=true;
    bowl.add(one);
  }
  bowl.scale.setScalar(.58);
  const bite=put(parent,new T.Mesh(new T.IcosahedronGeometry(.055,4),new T.MeshPhysicalMaterial({
    color:0xe8782e,roughness:.34,clearcoat:.5,emissive:0x8a2c08,emissiveIntensity:.35})));
  bite.scale.set(1,.84,1.12);
  bite.castShadow=true;
  return {bowl,bite};
}

/** Stations written as rows among others that are stations already. */
const mixed=rows=>rows.map(row=>Array.isArray(row)?stations([row])[0]:row);

export function feeding(parent,garden,guests){
  const {place,bites,forgets,parent:big,child:small}=supper, grown=guests[big.guest],child=guests[small.guest];
  const {bowl,bite}=crockery(parent,garden);
  // The child lies in the water before her breast and lifts its chin.
  const meal=from(place,1.34,.20,.12), chin=seen(-.80,.52,.14).toArray(), belly=seen(.30,.62,-.60).toArray();
  const towards=seen(.36,.93,0).toArray(), herBack=seen(-.42,.16,.88).toArray();
  const mother=actor(grown,{size:big.size,looks:eveningLooks.parent,stations:mixed([
    [,470,from(place,-.10,-.06,0),towards,herBack],
    [480.5,483.6,place,towards,herBack],
    [491.55,493.7,from(place,-.05,.30,0),seen(-.10,1,-.38).toArray(),seen(-.16,.34,.92).toArray(),1],
    // After the child!
    ...chase.parent,
    [499.4,502.2,from(place,1.24,.74,-.84),seen(-.30,.92,-.35).toArray(),seen(0,.34,.95).toArray()],
    [504.5,508,from(place,1.88,1.0,-.95),seen(-.12,.96,-.40).toArray(),seen(0,.38,.95).toArray()]
  ])});
  const little=actor(child,{size:small.size,looks:eveningLooks.child,stations:mixed([
    [,470,from(meal,.30,-.12,0),chin,belly],
    [485.9,487.6,meal,chin,belly,1],
    [491.25,493,from(meal,.12,.16,0),seen(-.20,1,-.30).toArray(),seen(-.1,.40,.9).toArray(),1],
    // It cannot hold still any longer.
    ...chase.child,
    [500.3,502.8,from(meal,.15,2.5,-1.0),seen(.1,1,-.2).toArray(),seen(0,.3,.95).toArray()],
    [504.2,507.4,from(meal,-.16,3.0,-1.36),seen(-.1,1,-.3).toArray(),seen(0,.3,.95).toArray(),2]
  ])});
  const mouth=()=>vec(0,-.10,-1.02).multiply(child.root.scale).applyQuaternion(child.root.quaternion).add(child.root.position);
  const trayAt=t=>from(place,.24+.012*sin(.9*t),.06+.014*sin(1.2*t+1)-.08*fade(491.2,493,t),-.64);
  const rim=vec(0,.355,.048), dropped=vec(...trayAt(forgets));
  const [x,,z]=world(dropped.toArray()), falls=dropped.y-gardenBed(garden).height(x,z)+world([0,0,0])[1]-.03;
  const lip=()=>mouth().addScaledVector(seen(-.8,.35,.1),.14);
  // How far the feeding hand is on its way from the bowl to the child.
  const gives=t=>bites.reduce((most,{takes,offers,gone})=>Math.max(most,pulse(takes+.15,offers,gone,gone+.8,t)),0);
  return {show(visible){bowl.visible=visible;bite.visible&&=visible;},
    places:{bowl:bowl.position,bite:bite.position,child:vec(),parent:vec()},
    place(t){
      mother.place(t);
      little.place(t);
      this.places.child.copy(crown(child));
      this.places.parent.copy(crown(grown));
    },
    act(t,places){
      const works=1-fade(491.3,492.3,t), carries=1-fade(forgets-.1,forgets+.35,t);
      const tray=trayAt(t);
      const holds=()=>handOn(grown,-1,'bowl',{at:vec(...tray).addScaledVector(up,-.072).toArray(),along:seen(.75,.10,-.40).toArray(),back:[0,-1,0]});
      const hers=between(holds(),idle(t),1-carries);
      // Drop the supporting palm first, then withdraw it as the bowl sinks.
      const withdrawal=seen(-.17,-.30,0).multiplyScalar(pulse(forgets-.12,forgets+.05,forgets+.32,forgets+.46,t));
      withdrawal.applyQuaternion(grown.root.quaternion.clone().invert()).divide(grown.root.scale);
      withdrawal.x*=-1;
      hers.wrist.add(withdrawal);
      // The bite travels in an arc over the rim.
      const share=gives(t),target=lip(),way=vec(...tray).add(rim).lerp(target,share);
      way.y+=.10*sin(PI*share);
      const reach=()=>handOn(grown,1,'bite',{at:way.toArray(),along:seen(.86,.36-.5*(1-share),-.20).toArray(),back:seen(-.18,.62,.62).toArray()});
      if(works>0)comeCloser(grown,1,reach());
      const feeds=between(idle(t),reach(),works);
      const joy=fade(493.4,494.6,t)*(1-fade(507,509,t));
      mother.act(t,places,{look:.08+.10*works,spread:.86,energy:.35*joy,
        held:t<forgets+.4?{left:hers,right:feeds}:{},left:.30+.34*joy*(1+sin(3.1*t))/2+.40*fade(501,503,t),right:.34+.38*joy*(1+sin(3.1*t+2.1))/2},
        {...happy(t,491.6),love:.4*works});
      const sinks=Math.max(0,t-forgets);
      const rocks=sinks*Math.exp(-.16*sinks)*(1-fade(5.5,7,sinks));
      if(sinks)bowl.position.copy(dropped).add(vec(.06*sin(1.6*sinks)*Math.min(1,rocks),-falls*fade(0,7,sinks),.05*sin(2.1*sinks)*Math.min(1,rocks)));
      else bowl.position.copy(heldIn(grown,-1,'bowl',holds())).addScaledVector(up,.072);
      bowl.rotation.set(.05*sin(.9*t)+.13*rocks*sin(1.9*sinks),.5,.05*sin(1.1*t)+.09*rocks*sin(1.4*sinks));
      const now=bites.findLast(({takes})=>t>=takes-.05);
      bite.visible=!!now&&t<now.gone;
      // Between bites the child follows the returning fingertips. A hidden
      // morsel must never leave the gaze at the last frame that was played.
      bite.position.copy(fromWrist(grown,1,feeds,[0,-.155,.313]));
      if(bite.visible){
        const size=.64*(1-fade(now.gone-.22,now.gone,t));
        bite.scale.set(size,.84*size,1.12*size);
      }
      // It reaches for the bite with both hands, and claps its wings when it has got it.
      const wants=bites.reduce((sum,{offers,gone})=>sum+pulse(offers-1,offers-.1,gone-.1,gone+.6,t),0);
      const glad=bites.reduce((sum,{gone})=>sum+pulse(gone,gone+.25,gone+.6,gone+1.2,t),0)+fade(492.8,493.4,t)*(1-fade(507,509,t));
      little.act(t,places,{look:.05,spread:.9,energy:.12+.35*glad,left:.42+.20*wants+.22*glad*sin(5.2*t),right:.38+.24*wants+.22*glad*sin(5.2*t+1.4)},{...happy(t,491.3),gape:bites.reduce((most,{offers,gone})=>Math.max(most,pulse(offers-.45,offers-.05,gone-.1,gone+.12,t)),0),joy:Math.min(.9,.5+.4*glad),excite:Math.min(1,glad)});
    }
  };
}

// The tip of a wing that is held out and hardly beats, in the axes of the body: found with the slope() of pair-stroke.mjs.
const held=.20;
function tip(side,{x:turn}={x:0}){
  const slope=s=>held*(.25*s+1.1*s*s)+Math.min(1,Math.max(0,(s-.03)/.19))*(.10-.16*s+.2*turn*(1-.4*s));
  let x=.05,y=0;
  for(let i=0;i<40;i++){
    const s=.05+.95*(i+.5)/40;
    x+=.95/40*cos(slope(s));
    y+=.95/40*sin(slope(s));
  }
  return vec(side*x,y,.87+.06*slope(1));
}

export function circling(guests){
  const {round,axis,from:begins,turns,size,parts}=circle, two=circle.guests.map(i=>guests[i]);
  const spin=vec(...axis).normalize(),start=up.clone().cross(spin).normalize(),centre=vec(...round);
  // Both push, now the one and now the other. The way round the middle is what they swim together.
  const way=2*PI*1.45*size*turns;
  const push=two.map((one,k)=>swimCourse({swimmer:one,size,stations:[{at:begins-1,place:[0,0,0]},{leave:begins,at:parts[k]+.8,place:[0,0,-way]}]}));
  const angle=t=>push.reduce((sum,course)=>sum-course(t).place[2],0)/(2*1.45*size);
  const inner=-1,wing=tip(inner).multiplyScalar(size),pose=new T.Matrix4();
  const at=(t,k)=>{
    const out=start.clone().applyAxisAngle(spin,angle(t)+k*PI),nose=spin.clone().cross(out);
    // They lean back a little, so that each sees the other's face over the shoulder.
    const back=spin.clone().addScaledVector(out,.16);
    facing([0,0,0],nose.toArray(),back.toArray(),1,pose);
    const turn=new T.Quaternion().setFromRotationMatrix(pose);
    const meet=centre.clone().addScaledVector(up,.10*sin(.7*t)+.05*(t-486)).addScaledVector(spin,.03*k);
    // Lift together as the outside hand passes above the seated child.
    meet.y+=.19*(fade(481.16,481.82,t)-fade(482.01,482.72,t));
    meet.addScaledVector(out,.57*fade(parts[0]-.44,parts[0]+.54,t));
    return {turn,place:meet.sub(wing.clone().applyQuaternion(turn)),nose,back};
  };
  // Afterwards each one swims for itself, from where the circle has left it. Its strokes are one course from the
  // first to the last second: the way round the circle, laid out straight, comes before the other stations.
  // Who hangs on the left goes to the left of the whirl. After two and a half turns they have changed sides.
  const left=at(parts[0]+.4,0).place.x<at(parts[1]+.4,1).place.x?0:1, sideOf=k=>k===left?-1:1;
  const own=two.map((one,k)=>{
    const {place,nose,back}=at(parts[k]+.4,k),here=place.toArray(),side=here[0]>round[0]?1:-1;
    return actor(one,{size,looks:eveningLooks[k?'other':'one'],stations:stations([
      [,begins-1,place.clone().addScaledVector(nose,-way).toArray(),nose.toArray(),back.toArray()],
      [begins,parts[k]+.8,here,nose.toArray(),back.toArray()],
      [parts[k],parts[k]+2.3,[here[0]+.2*side,here[1]+.35,here[2]],[-.16*side,1,-.45],[.1*side,.42,1],1],
      // To the friend. While they spin, whirling() says where they are, and these strokes keep them going.
      ...Array.from({length:5},(_,i)=>[492.7+1.25*i,494.75+1.25*i,vec(...whirl.round).add(vec(1.6*sideOf(k)*(i<3?1:-1),.12*i,.1)).toArray(),[0,1,0],[.1*side,.1,1],1]),
      // Then they let go and stay on either side of the place, looking up.
      [499.6+.3*k,501.8+.3*k,vec(...whirl.round).add(vec(-1.9*sideOf(k),1.2+.1*k,-.7)).toArray(),[-.3*sideOf(k),.95,-.2],[0,.4,1]],
      [502+.8*k,505.2+.8*k,vec(...whirl.round).add(vec(-2.1*sideOf(k),1.7+.1*k,-1)).toArray(),[-.1*sideOf(k),.95,-.35],[0,.42,1]]
    ])});
  });
  // Face to face and palm to palm. The spin throws their tails outward.
  const grip=[.30,-.34,-.78], hold=vec(...whirl.round), spun=t=>whirl.speed*(Math.max(0,t-whirl.from)-.5*fade(whirl.from,whirl.from+1.4,t));
  const together=t=>fade(whirl.from,whirl.from+.9,t)*(1-fade(whirl.until,whirl.until+1.1,t));
  const whirling=(t,k)=>{
    const out=vec(1,0,0).applyAxisAngle(up,-spun(t)-(sideOf(k)<0?PI:0)),nose=up.clone().addScaledVector(out,-.20),back=out.clone().addScaledVector(up,.20);
    const turn=new T.Quaternion().setFromRotationMatrix(facing([0,0,0],nose.toArray(),back.toArray(),1,pose));
    const middle=hold.clone().addScaledVector(up,whirl.rises*(t-whirl.from));
    return {turn,out,middle:middle.clone(),place:middle.sub(vec(0,grip[1],grip[2]).multiplyScalar(size).applyQuaternion(turn))};
  };
  return {places:{one:vec(),other:vec()},
    place(t){
      for(const [k,{one,place}] of own.entries()){
        place(t);
        const alone=fade(parts[k],parts[k]+1,t);
        if(alone<1){
          const joined=at(t,k);
          one.root.position.lerpVectors(joined.place,one.root.position,alone);
          one.root.quaternion.slerp(joined.turn,1-alone);
          one.root.updateMatrix();
        }
        // Let the turn lead the approach. The palms still join on the
        // original beat and release at the same point on the far side.
        const share=together(t);
        const face=fade(whirl.from-.32,whirl.from+.56,t)*(1-fade(whirl.until,whirl.until+1.1,t));
        if(face){
          const {place:there,turn}=whirling(t,k);
          one.root.position.lerp(there,share);
          // Face the partner before reaching, while there is space for the elbows.
          one.root.quaternion.slerp(turn,face);
          one.root.updateMatrix();
        }
        this.places[k?'other':'one'].copy(crown(one));
      }
    },
    act(t,places){
      for(const [k,{act}] of own.entries()){
        const alone=fade(parts[k],parts[k]+1,t),joined=1-alone;
        const joy=fade(499.6,501,t)*(1-fade(506,509,t)),wave=.5+.5*sin(2.1*t+1.9*k), share=together(t);
        const arms={left:.24+.30*alone*(1-fade(492.3,493.3,t)*(1-fade(500,501,t)))+.36*joy*wave,right:.24+.34*alone*(1-fade(492.3,493.3,t)*(1-fade(500,501,t)))+.32*joy*(1-wave)};
        // Each palm lies against the palm opposite: they touch in the plane between the two.
        const {one}=own[k],seizes=side=>{
          const {out,middle}=whirling(t,k),across=vec(1,0,0).applyQuaternion(one.root.quaternion);
          return {...handOn(one,side,'flat',{at:middle.clone().addScaledVector(across,side*grip[0]*size).addScaledVector(out,.054+.42*(1-fade(.87,1,share))).toArray(),
            along:up.clone().addScaledVector(out,.12).toArray(),back:out.toArray()}),out:[1,-.8,.2]};
        };
        // They take hold late, and let go only when their bodies are already drifting apart.
        const holds=t<496?fade(.58,1,share):fade(.15,.7,share);
        if(share)arms.held={left:between(idle(t),seizes(-1),holds),right:between(idle(t+1),seizes(1),holds)};
        // The wing that touches is held out; the outer one goes on beating.
        // Keep watching each other as the lens passes behind. Looking out
        // towards the camera would swing the head through each half-turn.
        const delight=happy(t,parts[k]);
        delight.show*=1-.85*pulse(whirl.from-.6,whirl.from+.1,whirl.until+.45,whirl.until+1.25,t);
        delight.weight=1-.74*pulse(whirl.from-.58,whirl.from-.1,whirl.from+.55,whirl.from+.99,t);
        act(t,places,{look:.06*alone,spread:.86,...arms,energy:.12*joy+.45*share,bank:.30*joined,cradle:{left:held*joined}},delight);
      }
    }
  };
}
