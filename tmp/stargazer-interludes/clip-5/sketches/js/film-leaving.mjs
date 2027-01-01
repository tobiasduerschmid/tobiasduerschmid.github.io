// One camera and one landing, on the two sides of the Architect's departure.
import * as T from '/three/three.module.js';
import { bronze, glass } from '/js/materials.mjs';
import { facing, lots, look } from './draft-kit.mjs';
import { stage, beam, still } from './film-light.mjs';
import { put, grow, turn, hoop, oval, vec, tau, moteField } from './film-forms.mjs';
import { basin, liquid, reflection, shore, surface } from './film-pond.mjs';
import { galleries } from './film-galleries.mjs';
import { swimmer, hand, mark } from './film-swimmers.mjs';
import { createPair } from './pair.mjs';
import { company } from './film-school.mjs';
import { crookedLamp } from './film-lamp.mjs';
import { hallGlow } from './film-sconces.mjs';
import { sea } from './film-sea.mjs';
import { station, place } from './film-blocking.mjs';
import { fromGallery } from './film-goodbye-places.mjs';
import { gladness, goodbyes } from './film-goodbyes.mjs';
import { watchers } from './film-gallery-watchers.mjs';

const frame={eye:[1.44,6.35,16.48],aim:[-.46,3.27,5.7],lens:{fov:43,aperture:.085,focus:7.41}};
const at=-Math.PI/2-.179;
const peg=shore(at,.42,1.08);

// Polished by hands, the low double handrail follows the bank, wet almost
// up to the small brass lip that kept the flame above the spring tide.
function landing(scene){
  const rail=put(scene,new T.Group());
  rail.name='The landing';
  const plate=bronze({scale:.32,silt:.04,metalness:.81,roughness:.52,wear:1.22});
  const ribs=bronze({scale:.6,silt:.24,metalness:.68,roughness:.81});
  const lens=glass({thick:1.68,color:0x997956,side:T.DoubleSide});
  const pos=(a,h,r=.42)=>shore(a,r,h);
  for(const [h,w,d] of [[.91,.066,.42],[.84,.017,.42],[.51,.028,.44],[.45,.013,.44]]){
    const path=Array.from({length:55},(_,j)=>pos(at-.684+1.664*j/54,h-.93*(Math.abs(j-27)/27)**10,d));
    grow(rail,h>.6?plate:ribs,path,w,{steps:180,sides:14});
  }
  for(let j=-5;j<8;j++){
    const a=at+.122*j;
    const stem=put(rail,new T.Group(),pos(a,.45));
    const profile=[[.13,-.62],[.112,-.44],[.07,-.25],[.036,-.13],[.031,.28],[.053,.347],[.061,.402],[.042,.46]];
    turn(stem,ribs,profile,26);
    for(const h of [-.375,.033,.107,.36]){
      hoop(stem,plate,{radius:h<0?.1:.051,gauge:.008,at:[0,h,0],sides:8,segments:24}).rotation.x=Math.PI/2;
    }
    for(const s of [-1,1]){
      grow(rail,ribs,[pos(a,.084),pos(a+s*.013,.28,.54),pos(a+s*.023,.63,.56),pos(a+s*.057,.87)],t=>.019+.034*t*t);
    }
  }
  const sill=put(rail,new T.Group(),peg);
  turn(sill,ribs,[[0,-.27],[.108,-.21],[.133,-.118],[.256,-.104],[.268,-.069],[.288,-.022],[.252,.013],[.197,-.025],[0,-.025]],80);
  for(const [r,y,t] of [[.269,-.057,.009],[.248,.011,.012],[.192,-.022,.007],[.175,-.022,.004]]){
    hoop(sill,plate,{radius:r,at:[0,y,0],gauge:t,segments:100}).rotation.x=Math.PI/2;
  }
  for(let i=0;i<12;i++){
    const a=tau*i/12;
    oval(sill,lens,[.235*Math.cos(a),-.006,.235*Math.sin(a)],[.024,.019,.024],20);
  }
  const lamp=crookedLamp(rail,[peg[0],peg[1]+.171,peg[2]],2.16);
  lamp.name='Crooked lamp';
  lamp.rotation.y=.314;
  return lamp;
}

async function nearFamily(scene,renderer) {
  const group=put(scene,new T.Group(),[3.90,3.26,4.73]);
  group.name='A hand in a hand';
  group.rotateY(-.4).rotateX(1.7).rotateY(Math.PI);
  const pair=await createPair({renderer,atPane:false});
  // Golden eyes belong to the three friends alone.
  pair.big.skin.look.irisGold.value=0;
  group.add(pair.root);
  pair.draw(1);
  pair.pose(2.75,{lamps:.48});
  for(const swimmer of [pair.big,pair.little]) {
    mark(swimmer.mesh.material,'architects',swimmer===pair.big?.77:.93,.59);
    swimmer.mesh.name=swimmer===pair.big?'Parent':'Child';
  }
  return {pair,group};
}

function families(scene){
  const crowd=put(scene,new T.Group());
  crowd.name='Families on the strand';
  const lanes=Array.from({length:7},()=>[]), random=lots(622);
  for(let j=0; j<6; j++){
    for(let i=0;i<42+6*j;i++){
      const near=j===0;
      const family=Math.floor(i/3);
      const gaps=near?.44*random():.54*Math.sin(7*family+.42*j)+.44*random()-.18*(i%3);
      const arc=tau*(i+.129*j+gaps)/(42+6*j);
      if(Math.sin(arc)<-.57||random()<.116)continue;
      // Leave the near pair their own lane to the pool. Spread the
      // returning arc around the back, where it clears the brass gallery.
      const azimuth=arc>Math.PI*1.5?arc-tau:arc;
      const a=azimuth+.56*(1-T.MathUtils.smoothstep(azimuth,-.61,1.72));
      const small=(j>0&&random()<.26)||(near&&i%5===3);
      const step=1.93-.76*Math.cos(a)**4;
      const d=(near?-.60:-.73+step*j)+.8*(random()-.5);
      const size=(small?.64:1.)*(.82+.31*random());
      const level=near?1.94+.38*Math.sin(5.9*i)+.26*Math.cos(i*2.3):1.86+j*.92+.67*Math.sin(9*family+3.57*j);
      const point=shore(a,d,level+(small?-.53:.14)+(near?.45:1.06)*(random()-.5));
      const glance=a+(random()-.5)*(near?.86:1.21);
      const incline=.45+random()*1.4;
      const bank=(near?1.07:1.26)*(random()-.5);
      const normal=[bank*Math.sin(a),1,bank*Math.cos(a)];
      const f=facing(point,[-Math.cos(glance),-incline,Math.sin(glance)],normal,size);
      lanes[(i+3*j)%7].push(f);
    }
  }
  for(let i=0;i<7;i++){
    company(crowd,'architects',lanes[i],{level:i%2,seed:18+20*i,ordered:false,energy:.28+.04*i,phase:i*1.2,
      spread:.1+i*.129,strength:1.09+.19*i,left:.31+.07*i,right:.9-i*.08,look:.62});
  }
  return crowd;
}

export function reaching() {
  // In a moment the Skeptic will lift the lamp. Start curling the four long
  // fingers towards the hoop and leave both opposing thumbs open.
  return {
    wrist:vec(.611,-.227,-.83),
    turn:new T.Quaternion().setFromEuler(new T.Euler(Math.PI-.145,.17,-.04,'YXZ')),
    out:[.52,-.73,.26],
    fingers:[
      [.78,.52,.68,.60,.33],[.17,.16,.64,.46],[.062,.23,.77,.57],
      [-.076,.20,.81,.62],[-.245,.24,.71,.57],[.91,.48,.69,.48,.28]
    ]
  };
}

async function lastLook(scene,empty,motion=false) {
  const point=vec(peg[0],peg[1]+.381,peg[2]);
  const figure=await swimmer(scene,{
    number:empty?14:3,kind:empty?'skeptics':'architects',nose:empty?[-.74,-.64,-.33]:[-.65,-.74,-.36],
    back:empty?[.19,.37,1.28]:[.2,.36,1.31],
    size:1.26,at:[-.43,3.52,10.33],strength:empty?1.25:1.42,phase:empty?3.5:3.79,
    build:empty?[1.06,.94,1.03,1]:[1.07,1.04,.92,1],
    posture:empty?{look:.75,energy:.23,spread:.67,right:.89,left:.28,held:{right:reaching()}}
      :{look:.82,energy:.20,spread:.66,right:.87,left:.45,palm:.23,point:.28,...motion&&{held:{right:reaching()}}},transmission:.64
  });
  const side=hand(figure).distanceTo(point)<=hand(figure,-1).distanceTo(point)?1:-1;
  const offset=point.clone().sub(hand(figure,side));
  // Leave a sliver of space above the handle before the other hand closes round it.
  figure.root.position.add(offset).add(vec(empty?.425:.12,empty?.91:.35,empty?.01:-.065));
  figure.root.updateMatrixWorld(true);
  const cast={figure,side,friends:[]};
  if(empty)return cast;
  for(const [number,a,h,size,lean] of [[25,-.53,.93,.68,.5],
    [65,-.363,.89,1.11,.16]]){
    cast.friends.push(await swimmer(scene,{number,kind:'architects',at:shore(a,-.29,h),nose:[-Math.cos(a)+lean,-.32,-.93],
      size,back:[.19,1,.72],phase:23*.18+number,strength:.89,level:1,
      posture:{left:.13,right:.46,look:.63,energy:.04,spread:.1}}));
  }
  return cast;
}

/** The pond is a live refracting boundary. Its second camera looks out into
 * the same actual ocean used in 17. Its eye moves with the one in the hall. */
async function farShore(tools,seat){
  const {renderer,capture}=tools;
  const eye=seat.eye, dx=eye[0]-frame.eye[0], dy=eye[1]-frame.eye[1], dz=eye[2]-frame.eye[2];
  const inside=await sea(tools,{eye:[.11+dx*.41,.76+dy*.11,1.28+dz*.5],
    aim:[.04+dx*.12,1.64,-9.29],lens:{fov:54,focus:42}});
  const window=new T.PerspectiveCamera(seat.lens.fov*1.13,16/9,.06,220);
  look(window,seat.eye,seat.aim,{...seat.lens,fov:seat.lens.fov*1.13});
  const tilt=new T.Matrix4().multiplyMatrices(window.projectionMatrix,window.matrixWorldInverse);
  const width=tools.motion?Math.min(capture?.width??(capture?1584:896),3488):capture?3488:1512;
  const target=new T.WebGLRenderTarget(width,width*9/16,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});
  function draw(camera,t){
    if(camera){
      window.copy(camera);
      window.fov=camera.fov*1.13;
      window.updateProjectionMatrix();
      tilt.multiplyMatrices(window.projectionMatrix,window.matrixWorldInverse);
      inside.update({time:193+(t-240)*.79});
      inside.camera.position.x+=(camera.position.x-eye[0])*.245;
      inside.camera.position.z+=(camera.position.z-eye[2])*.294;
      inside.camera.updateMatrixWorld();
    }
    const before=renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(inside.scene,inside.camera);
    }finally{renderer.setRenderTarget(before);}
  }
  draw();
  return {tilt,draw,texture:target.texture,dispose(){
    inside.dispose();
    inside.scene.traverse(part=>{part.geometry?.dispose();part.material?.dispose();});
    target.dispose();
  }};
}

function practicals(scene,empty){
  put(scene,new T.HemisphereLight(0x8d94ff,0x33163f,empty?.29:.63));
  const blue=empty?.34:1.38;
  const points=[
    [[-2.27,6.73,8.3],0x6684ff,34*blue,11],// In the full hall they swim where this one hangs in the empty one, so it hangs above them.
    empty?[[.33,4.5,11.9],0x6c8aff,11*blue,8]:[[.5,7.1,12.6],0x6c8aff,24*blue,11],
    [[6.,2.94,3.1],0x3c55ff,114*blue,18],[[-6.,2.6,-3.6],0x4359ff,74*blue,14],
    [[1.27,1.92,-1.04],0x6ea7ff,131*blue,26],
    [[-5,2.1,-6.98],0x8596ff,148*blue,29],[[6,2.44,-5.54],0x6276e9,107*blue,24],
    [[1.44,10.63,-15.95],0x555cbd,137*blue,18],[[peg[0],peg[1]+.27,peg[2]+.36],0xff8031,empty?3.82:2.18,4]
  ];
  let glow;
  for(const [p,rgb,power,d] of points){
    const source=put(scene,new T.PointLight(rgb,power,d),p);
    source.userData.noHaze=true;
    source.userData.size=.23;
    if(rgb===0xff8031)glow=source;
  }
  if(!empty) {
    // Return two narrow pools of sidelight through the nearest membranes.
    // The first grazes the hands, the other picks out the keeper of the lamp.
    for(const [from,to,power,wide] of [
      [[9.35,4.64,1.45],[3.66,3.17,4.71],92,.38],
      [[-5.13,5.35,8.56],[-1.07,3.21,10.48],44,.46]
    ]){
      const edge=beam(scene,{from,to,tint:new T.Color(1,.58,.197),power,wide,edge:.85,far:11});
      edge.userData.noHaze=true;
    }
    put(scene,new T.PointLight(0x86b8ff,9.6,6.3),[3.61,2.15,5.98]).userData.noHaze=true;
  }
  scene.userData.sun=beam(scene,{from:[-8.6,12,-5],to:[1,1,8],tint:0xa9cbff,power:empty?147:567,wide:.53,shadow:2048});
  return glow;
}

// The lens, our Architect with the lamp, and the four at the right need their water for themselves.
const onTheLanding=[[1.4,6.3,16.4,3.4],[1.7,6.3,13,3],[1,5.3,9,2.8],[-.5,4.2,5.2,2.8],[-1.6,3,2.4,2.4],[-1.3,4.1,10.5,2.8],[-.4,4.3,8,2.6],
  [-5.5,4.3,10.6,3.4],[-7.6,3.7,8,3.3],[-1.2,4,5.5,2.4],[3.9,3.3,4.7,3.4],[10.3,2.6,5,2.4],[9.6,2.6,3,2],[8.4,3,6.8,3],[6.2,3.2,9,3],[3,3.6,9.4,3]].map(([x,y,z,radius])=>({at:vec(x,y,z),radius}));

export async function leaving(tools,empty) {
  const {renderer,marks,capture}=tools;
  const set=stage({density:.033,fog:0x060625,grade:{exposure:1.21,haze:.00032,lampHaze:.14,bloom:.96,clarity:.73}});
  const {scene}=set, seat=marks?station(marks.view):frame;
  // The film has people who act. The held study keeps its still crowd.
  galleries(scene,{pool:true,low:true,spectators:empty||tools.motion?0:.38,illumination:empty?.067:.132});
  const glow=practicals(scene,empty);
  const fleet=tools.motion&&!empty?put(scene,new T.Group()):scene;
  const company=empty?{}:{family:await nearFamily(fleet,renderer)};
  if(!empty&&tools.motion){
    company.fleet=fleet;
    company.people=goodbyes(fleet,{keep:onTheLanding});
    company.above=watchers(fleet,{strength:.95,feel:gladness,departure:fromGallery,keepClear:a=>Math.cos(a)>.55});
  }else if(!empty)families(scene);
  const lamp=landing(scene);
  const cast=await lastLook(scene,empty,tools.motion);
  for(const friend of cast.friends)fleet.add(friend.root);
  const sconces=hallGlow(scene,{strength:empty?.014:.92});
  const width=tools.motion?Math.min(capture?.width??(capture?1472:864),2272):capture?2272:1024;
  const mirror=reflection(renderer,scene,seat,width);
  const rim=await basin(scene,{quality:capture?'close':'stage'});
  const world=empty&&!tools.motion?null:await farShore(tools,seat);
  await liquid(scene,mirror,{source:peg,light:empty?0:.23,world,reflectionGain:empty?.8:.69,remnant:empty?1:0});
  moteField({parent:scene,centre:[-.5,2.78,7.92],extent:[18,6,15],count:11800,grain:.00374,
    light:(x,y,z)=>{
      const f=.46/(.18+(x-peg[0])**2+(y-peg[1])**2+(z-peg[2])**2);
      return [f+.023,f*.51+.038,.107+.098*f];
    }});
  place(scene,marks);
  const lens=still(set,renderer,{...seat,reflections:.37,probe:[-.33,3.6,9.52],release(){
    mirror.target.dispose();world?.dispose();
  }});
  const pool=scene.getObjectByName(world?'Open water':'Still water');
  lens.bank={seat,lamp,peg,glow,cast,mirror,rim,pool,world,sconces,...company};
  return lens;
}
