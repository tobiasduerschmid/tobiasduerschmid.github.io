// A crowd moving into the depth, then one swimmer stopping to look back.
// The last pool in the sky is a view into the empty set on the far side.
import * as T from '/three/three.module.js';
import {mirrors} from '/js/light-mirrors.mjs';
import {stage,beam} from './film-light.mjs';
import {lots,facing} from './draft-kit.mjs';
import {vec,put} from './film-forms.mjs';
import {swept} from './film-lamp-passage.mjs';
import {followDive,intoSea,ring} from './film-ring-flight.mjs';
import {withCurrent} from './film-tail-current.mjs';
import {company} from './film-school.mjs';
import {arranged} from './film-company-motion.mjs';
import {openNight,lookingBack} from './film-strange-tide.mjs';
import {dolly,fade,pulse} from './film-architect-camera.mjs';
import {faceFocus} from './film-face-focus.mjs';
import {sharp} from './film-hall-focus.mjs';
import {blended,handAt} from './film-attitude.mjs';

function waitingForThem(scene){
  const random=lots(60553);
  const group=put(scene,new T.Group());
  group.name='The first night together';
  // Bands separate into small parties, parents emerge before their young.
  const lanes=Array.from({length:8},()=>[]);
  for(let family=0;family<105;family++){
    const a=(random()-.5)*2.55;
    const distance=9+32*random()**.72;
    const altitude=-8.4+9.9*random();
    const centre=vec(Math.sin(a)*distance,altitude,2.-Math.cos(a)*distance);
    for(let j=0,count=1+Math.floor(5*random());j<count;j++){
      const p=centre.clone().add(vec(4.3*(random()-.5),1.41*(random()-.5),4.3*(random()-.5)));
      // A clear channel for the camera and the returning gaze.
      if(p.length()<8||p.y>1.73||Math.abs(p.x)<3.2&&p.z>-19)continue;
      const drift=a+.36*(random()-.5);
      const up=(random()-.44)*.63;
      const nose=[Math.sin(drift),up,-Math.cos(drift)];
      const back=[.38*(random()-.5),1,.63*(random()-.5)];
      lanes[(3*family+j)%lanes.length].push(facing(p.toArray(),nose,back,(j===2?.72:1.)*(.73+.43*random())));
    }
  }
  lanes.forEach((places,i)=>company(group,'architects',places,{
    seed:333+33*i,phase:i*1.37,level:i%3===1?1:0,look:.7,spread:.68+.06*i,energy:.43+.054*i,
    strength:1.64+.09*i,left:.52-.04*i,right:.271+.034*i
  }));
  const move=arranged(group,{start:-.5,end:18.5,swim({pos,phase,radius},elapsed,at){
    const dist=(elapsed-5)*(1.14+.26*Math.cos(phase));
    const side=pos.x/(.01+radius);
    at.x+=dist*side+.16*Math.sin(phase+elapsed*.73);
    at.z+=dist*pos.z/(.01+radius);
    at.y+=.46*Math.sin(.66*elapsed+phase)+.21*Math.cos(.47*elapsed+side);
    return 1;
  }});
  return withCurrent(group,elapsed=>{
    // The first wave had a head start. Keep it out in the current, clear
    // of the new arrivals' descent, and carry that lead through the turn.
    // During the first entries the near school is the real hall cast.
    // Their distant continuation comes up into view from below the cone.
    const rise=fade(-9.6,-.5,elapsed);
    group.visible=rise>0;
    group.position.y=-14*(1-rise);
    group.position.z=-16.8-1.33*elapsed;
    // Keep posing just below the edge of view. The first visible tails
    // need their own approach history even on a direct seek.
    // Ease into the first key of the distant school's paths. Its clock
    // still runs while the group rises into view.
    const travel=elapsed>=.15?elapsed:-.5+Math.max(0,elapsed+1.15)**2/2.6;
    move(travel,1.12,({phase},at,q,dims,motion,j)=>{
      motion[j]+=1.12*(elapsed-travel);
      motion[j+2]+=.18*Math.sin(.44*elapsed+phase);
      motion[j+3]+=.18*Math.cos(.61*elapsed+phase);
    });
  });
}

// Our Architect in the new sea. It swims out with long strokes. Then it looks
// back: the head and one wing first, then the body half round, so far that one
// still sees its face. It waves to the lamp, and turns to its new world, which is
// where we are. Its head is in the picture, and sharp, to the last one.
const swims={left:swept,right:swept};
// Come forward outside the flank. A straight reach from the trail pose
// swung the fingers through the chest.
const carried=handAt([.80,-.30,.06],[.78,-.12,.45],[.10,.98,.04],[.56,-.66,.22],.08);
const beside=handAt([.76,-.28,-.62],[.55,-.10,-.72],[.08,.98,.04],[.65,-.48,.17],.08);
const longs=handAt([.72,-.18,-.84],[.16,-.02,-1],[.06,.98,.10],[1,-.22,.20],.08);
// A wave goes to and fro beside the head, outside the wing and clear of the skull.
const waves=[-.28,.36].map(aside=>handAt([1.02,.08-.02*Math.abs(aside),-.46-.08*aside],[.12,.85,-.25*aside],[0,.25,1],[.82,-.33,.19],.04));
export async function crossingHome(tools,empty,full){
  const {scene,camera}=stage({near:.035,far:228,grade:{exposure:1.16,
    clarity:.76,haze:.68,bloom:.94,reach:.68,grain:.63,warmth:.52,vibrance:.4}});
  const night=await openNight(scene,tools);
  const crowd=waitingForThem(scene);
  const returnLight=await lookingBack(tools,empty);
  scene.add(returnLight.opening);
  const {fleet,cast:{figure:actor}}=full.bank;
  const channel=put(scene,new T.Group());
  intoSea(channel);
  const lamp=vec();
  const rim=beam(scene,{from:[5.84,2.16,-3.71],to:[0,0,0],power:83,tint:0xffab73,far:12,wide:.52,edge:.83});
  const blue=put(scene,new T.PointLight(0x6bbaff,9.87,7.27));
  const forward=dolly(camera,[
    [253.13,[-.52,-.96,6.66],[-1.26,-.87,1.59],66,-3.35,.01,4.5],
    [255.05,[-.53,-1.72,4.76],[-.9,.21,-2.71],62.73,-2.91,.07,5.22],
    [257.6,[1.75,-2.72,-1.13],[-1.14,.93,-5.01],58.13,3.1,.102,5.91],
    [259.72,[1.03,1.87,-4.82],[-.27,-.54,-11.41],51.21,4.87,.101,5.72],
    [261.18,[-1.21,2.53,-7.43],[-.25,-1.09,-13.35],49.11,3.3,.104,5.21]
  ]);
  const backward=dolly(camera,[
    [261.156,[-2.72,1.71,-16.72],[.05,.08,-10.29],47.4,-2.1,.109,6.06],
    // Leave room at both edges for the raised hand and the trailing fingers.
    [264.57,[-2.57,1.59,-18.04],[.32,-.42,-12.33],51.3,-1.07,.102,4.78],
    [266.98,[-2.69,1.45,-18.43],[.07,-.03,-12.63],46.8,-.61,.086,5.61],
    [268.43,[-3.73,.94,-18.8],[-1.12,.21,-12.06],41.96,.72,.064,14.8],
    [270.75,[-4.32,.54,-19.41],[-2.15,.67,-10.43],43.42,1.32,.053,30.37]
  ]);
  const probe=mirrors(tools.renderer);
  function lightsAt(lead){
    rim.position.copy(lead).add(vec(4.63,2.9,2.12));
    rim.target.position.copy(lead);
    blue.position.copy(lead).add(vec(-1.12,1.47,-1.09));
  }
  function seaAt(t){
    night.update(t-ring.beat);
    returnLight.update(t-260);
    crowd(t-253.13);
  }
  // While the fleet is still parented to the hall, look through the gate
  // at just the distant arrivals. The near swimmers are already refracted
  // in the hall and must not be drawn a second time.
  const preview={scene,camera:camera.clone()};
  function throughGate(eye,t){
    seaAt(t);
    preview.camera.position.copy(eye.position);
    preview.camera.quaternion.copy(eye.quaternion);
    preview.camera.fov=eye.fov;
    preview.camera.updateProjectionMatrix();
    intoSea(preview.camera);
    // The swimmer is still in hall coordinates for this exposure.
    lightsAt(actor.root.position.clone().applyMatrix4(channel.matrix));
    return preview;
  }
  const set={scene,camera,actor,throughGate,update({time:t,view}){
    // The cut owns the change of direction. A retimed swimming stroke
    // must never put a second angle into the first exposure.
    if(view==='beyond'&&!reverseMask)reverseMask=planReverse();
    (view==='beyond'?backward:forward)(t);
    seaAt(t);
    full.contact.inSea(t,channel);
    if(actor.root.parent!==scene)scene.add(actor.root);
    if(fleet.parent!==channel)channel.add(fleet);
    // During the overlap the hall has already posed every joint this frame.
    if(t>=ring.clear){
      full.companyAt(t);
      const {place,turn,swim}=full.course(t);
      actor.root.position.fromArray(place);
      actor.root.quaternion.copy(turn);
      intoSea(actor.root);
      swimOn(t,swim);
    }else intoSea(actor.root);
    if(view!=='beyond')followDive(camera,actor.root.position,t,true);
    else reverseMask();
    full.equipment();
    camera.userData.focus=faceFocus(camera,sharp.beyond,t,{maker:actor});
    lightsAt(actor.root.position);
  },dispose(){night.dispose();returnLight.dispose();probe.dispose();}};
  // Choose the background cast once, at fixed marks in the reverse shot.
  // Testing the distance afresh every frame popped whole swimmers into
  // view as the camera backed away from the wave.
  let reverseMask;
  function planReverse(){
    if(fleet.parent!==channel)channel.add(fleet);
    const hidden=new Map(), solos=new Set(), lead=new T.Object3D();
    const matrix=new T.Matrix4(), world=new T.Vector3();
    for(const mark of [261.18,263.6,266.3,269.7]){
      backward(mark);
      full.companyAt(mark);
      fleet.updateWorldMatrix(true,true);
      lead.position.fromArray(full.course(mark).place);
      intoSea(lead);
      const reach=camera.position.distanceTo(lead.position);
      const blocks=p=>p.distanceTo(camera.position)<reach-.35||p.distanceTo(lead.position)<3.4;
      fleet.traverse(mesh=>{
        if(!mesh.isInstancedMesh||mesh.userData.instrument)return;
        if(!hidden.has(mesh))hidden.set(mesh,new Set());
        for(let i=0;i<mesh.count;i++){
          mesh.getMatrixAt(i,matrix);
          if(matrix.getMaxScaleOnAxis()<.001)continue;
          world.setFromMatrixPosition(matrix).applyMatrix4(mesh.matrixWorld);
          if(blocks(world))hidden.get(mesh).add(i);
        }
      });
      for(const child of fleet.children){
        if(child.name.startsWith('architects')&&blocks(child.getWorldPosition(world)))solos.add(child);
      }
    }
    const absent=new T.Matrix4().makeScale(0,0,0);
    return ()=>{
      for(const [mesh,indices] of hidden){
        for(const i of indices)mesh.setMatrixAt(i,absent);
        mesh.instanceMatrix.needsUpdate=true;
      }
      for(const child of solos)child.visible=false;
    };
  }
  function swimOn(t,swim){
    // The one wing opens to the light before the body turns, and folds first when it is time to go.
    const looks=fade(261.7,262.8,t)*(1-fade(267.1,267.9,t)), opens=pulse(261.9,263.2,266.9,267.7,t), reaches=fade(263.9,264.8,t);
    const waving=pulse(264.45,265.35,266.85,267.55,t), sways=.5+.5*Math.sin(6.2*(t-264.9)), misses=pulse(263.6,264.2,264.5,265.1,t), joy=.42+.18*fade(264.6,265.6,t)-.18*misses;
    returnLight.opening.getWorldPosition(lamp);
    const last=[swims.left,fade(267.3,268.3,t)];
    const release=fade(ring.clear,254.34,t);
    actor.swim(swim.seconds,{...swim,look:swim.look-.03*release+.42*opens,spread:.71+.11*release,energy:swim.energy+.16-.10*release,
      gaze:[swim.gaze[0]*(1-looks),swim.gaze[1]*(1-looks)],
      cradle:{left:swim.cradle.left+.26*opens,right:swim.cradle.right+.14*opens*fade(264,265.2,t)},
      held:{left:blended(swept,[[swims.left,release],[carried,fade(262.45,263.05,t)],[beside,fade(263.05,263.75,t)],[longs,.30*reaches],last]),
        right:blended(swept,[[swims.right,release],[carried,fade(262.45,263.05,t)],[beside,fade(263.05,263.75,t)],[waves[0],waving],[waves[1],waving*sways],last])}});
    // Happy; and for one moment it misses those who are not here. The lamp lies behind it at first: the head
    // begins to turn, and only when the body has come half way round do the eyes find the light.
    const finds=fade(263.9,264.9,t)*(1-fade(267.1,267.9,t)), begins=pulse(262.1,263.1,263.9,264.9,t), faces=fade(262,263.4,t);
    actor.face({joy,wonder:.45*(1-looks)*(1-fade(267,268,t))+.1,love:.40*looks,sorrow:.30*misses,excite:.25*waving,
      lookAt:lamp,weight:.6*finds,turn:-.35*begins,posture:.4,
      // It does not hold still like a picture while it waves.
      tilt:finds*(.10*Math.sin(2.1*(t-264.6))+.04*Math.sin(3.7*t)),lift:.05*finds*Math.sin(1.6*(t-264.3)),toward:camera,show:.62*faces*(1-fade(267.1,267.9,t))+.35*fade(267.4,268.4,t)});
  }
  probe.prepare(set,{time:255,name:'Beyond',seconds:0});
  scene.userData.ownMirrors=true;
  return set;
}
