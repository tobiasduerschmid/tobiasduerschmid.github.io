// The council at the observatory, shot 'crowd' in the reef. Hundreds have come. Many hang around the lantern with both wings spread towards
// it, which is how builders look at something; the others circle outside. They talk through their skin. Then the ring opens, and three schools
// of thought leave in three directions, each with its own pattern. tools/models/gathering.py has worked out where everybody is.
import { fileRoot } from './file-root.mjs';
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import {calm,play} from './builder-acting.mjs';
import {createSwimmer} from './swimmer.mjs';
import {ease,sequence} from './sea.mjs';
import {view} from './set.mjs';
import {water} from './water.mjs';
import {lanternShafts,balconyLights} from './gathering-light.mjs';
import {nightCity} from './gathering-city.mjs';

const crew=12, near=11, mostNear=2;
// The three schools of thought in the order of cast.school, and the way in which each leaves (tools/models/gathering.py):
// to the left into the open sea, to the right into the city, up to the surface.
const kinds=['architect','skeptic','listener'], leaves=[[-.86,.30,.40],[.80,.16,.58],[.30,.80,-.50]].map(way=>new T.Vector3(...way));
const lamp=new T.Vector3(0,0,0), ahead=new T.Vector3();
/** Listeners are known by their ears. */
const earsOf=school=>Number(kinds[school]==='listener');

async function minutes(){
  const [about,bytes]=await Promise.all(['json','bin'].map(async kind=>{
    const answer=await fetch((fileRoot + 'models/gathering.')+kind);
    if(!answer.ok) throw Error('gathering.'+kind+' answered '+answer.status);
    return kind==='json'?answer.json():answer.arrayBuffer();
  }));
  const {many,moments}=about, places=new Int16Array(bytes,0,many*moments*3);
  return {...about,places,turns:new Int8Array(bytes,bytes.byteLength-many*moments*4)};
}

/** One whose head would hang right behind another's in the picture floats a little to the side. */
const aside=new Map([[84,new T.Vector3(1.05,.55,0)]]);

/** Where builder number I is and how it lies, SECONDS after the shot has begun. */
function followed({many,moments,rate,places,turns}){
  const at=new T.Vector3(), turn=new T.Quaternion();
  return (i,seconds)=>{
    const time=T.MathUtils.clamp(seconds*rate,0,moments-1.001), k=Math.floor(time), f=time-k;
    const b=k*many+i, a=k?b-many:b, c=b+many, d=k+2<moments?c+many:c;
    const position=axis=>{
      const w=places[a*3+axis],x=places[b*3+axis],y=places[c*3+axis],z=places[d*3+axis];
      return (2*x+(y-w)*f+(2*w-5*x+4*y-z)*f*f+(3*x-w-3*y+z)*f**3)/200;
    };
    // The recorded quaternions keep a consistent sign. A cubic B-spline
    // smooths their 8-bit steps without a change in speed at every tenth
    // of a second. Normalisation removes the common weight and scale.
    const wa=(1-f)**3, wb=4-6*f*f+3*f**3, wd=f**3, wc=6-wa-wb-wd;
    const angle=q=>wa*turns[a*4+q]+wb*turns[b*4+q]+wc*turns[c*4+q]+wd*turns[d*4+q];
    turn.set(angle(0),angle(1),angle(2),angle(3)).normalize();
    at.set(position(0),position(1),position(2));
    if(aside.has(i)) at.add(aside.get(i));
    return {at,turn};
  };
}

// The archived paths avoid a round lantern. In the close-up the two
// projecting bronze caps are wider than the glass. Start turning away
// before a wing brushes the rim, easing back as the school clears it.
function aroundLantern(at,size){
  const height=Math.abs(at.y), distance=Math.hypot(at.x,at.z);
  const cap=Math.exp(-.38*(height-4.08)**2);
  const clearance=7.35+1.8*cap+1.3*size-distance;
  if(clearance<=-1) return;
  const shift=clearance>=1?clearance:(1+clearance)**2*.25;
  at.x+=at.x*shift/distance;
  at.z+=at.z*shift/distance;
}

/** The numbers of all that the lens sees at some moment of the shot. Nobody has to draw the others. */
function seen(cast,where,duration){
  const camera=new T.PerspectiveCamera(39,16/9,.1,47), cone=new T.Frustum(), matrix=new T.Matrix4(), body=new T.Sphere(new T.Vector3(),2.6), found=new Set();
  for(let k=0;k<=12;k++){
    gathering({camera,progress:k/12});
    camera.updateMatrixWorld();
    cone.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    for(let i=0;i<cast.many;i++){
      body.center.copy(where(i,k/12*duration).at);
      if(cone.intersectsSphere(body)) found.add(i);
    }
  }
  return [...found].sort((a,b)=>a-b);
}

const eye=p=>[7.5-4*p,-3.2+2*p,37-2.4*p], aim=p=>[2.4-1.4*p,2.2+.7*p,0];

export function audience(scene){
  let update, evening=false;
  // The whole lantern shines on them, not only the lamps in it: that much light passes through a wing.
  const glow=new T.PointLight(new T.Color(1.105,.565,.151),0,0,2);
  glow.userData.noHaze=glow.userData.noMirror=true;
  scene.add(glow);
  // Two neighbouring balconies light the edges of the meeting. Keep the
  // sources out of the frame and let the lamp itself own the middle.
  const banks=balconyLights();
  const {group:skyline,ready:cityReady,move:moveTrains}=nightCity(banks);
  scene.add(skyline);
  scene.add(banks);
  // The blue hour: the last light above is violet and teal, and the water takes so little from the lantern that its gold arrives as gold.
  const sink=scene.onBeforeRender;
  scene.onBeforeRender=function(...drawing){
    sink.apply(this,drawing);
    if(!evening) return;
    water.clear.set(.037,.034,.036);
    water.veil.setRGB(.0011,.017,.071);
    water.halo.multiplyScalar(.3);
    water.down.set(.034,.022,.017);
    water.toSun.set(-.52,.67,-.53);
  };
  async function gather(){
    const cast=await minutes(), where=followed(cast), random=sequence(5), pose=new T.Object3D(), still=new T.Matrix4();
    const lens=new T.Vector3(...eye(.5)), all=seen(cast,where,4.3);
    const far=i=>where(i,2.1).at.distanceTo(lens);
    // The few that swim close to the lens are drawn in full. The others share their shape in crews that beat their wings together, scattered over the whole crowd.
    const close=all.filter(i=>far(i)<near).sort((a,b)=>far(a)-far(b)).slice(0,mostNear), rest=all.filter(i=>!close.includes(i));
    // Small computers draw even the near ones from the light model.
    const single=close.flatMap(i=>[0,1].map(light=>({i,light,swimmer:createSwimmer({seed:40+i,schoolSize:light,listener:earsOf(cast.school[i])})})));
    const groups=[];
    for(const school of [0,1,2]) for(const looks of [0,1]){
      const some=rest.filter(i=>cast.school[i]===school&&cast.looks[i]===looks).map(i=>[far(i)+14*random(),i]).sort((a,b)=>a[0]-b[0]).map(([,i])=>i);
      // The first crew of each kind is the nearest one, and the only one in which one can make out a head.
      let rank=0;
      while(some.length){
        const members=some.splice(0,crew), swimmer=createSwimmer({schoolSize:members.length,seed:60+groups.length,coarser:rank?2:1,listener:earsOf(school)});
        // They do not all speak at once: some hold the word, others only answer.
        members.forEach((_,k)=>swimmer.say(k,.64+1.22*random()**1.5,school));
        swimmer.mesh.frustumCulled=false;
        groups.push({members,school,looks,swimmer,rank:rank++});
      }
    }
    const shafts=lanternShafts(scene,all.length,banks);
    const company=[...single,...groups];
    for(const {swimmer} of company){
      swimmer.mesh.renderOrder=902;
      swimmer.mesh.material.defines.COUNCIL=1;
      swimmer.mesh.castShadow=false;
    }
    scene.add(...single.map(one=>one.swimmer.root),...groups.map(group=>group.swimmer.root));
    // Three answers propagate out from the lamp as the crowd parts.
    const manner=(school,looks,s,rank=0)=>({
      energy:looks?.22+.6*ease(1.6,4,s):.85,look:looks?1-ease(1.4,3.6,s):0,
      speak:1.2,tone:school,phraseTime:Math.max(0,s-.39*school-.23*rank),
    });
    let density;
    update=({time,seconds:s,fineness=2},here)=>{
      // A slower frame may lower the detail of a body. Keep everybody
      // who arrived in the shot until they have actually swum out of it.
      shafts.mesh.visible=here;
      if(!here){
        for(const {swimmer} of company) swimmer.root.visible=false;
        density=undefined;
        return;
      }
      density??=fineness;
      shafts.refine(fineness);
      let count=0;
      const place=i=>{
        const pose=where(i,s);
        aroundLantern(pose.at,cast.size[i]);
        shafts.place(count++,pose.at,pose.turn,cast.size[i]);
        return pose;
      };
      for(const {i,light,swimmer} of single){
        const {root,mesh,swim,say}=swimmer, school=cast.school[i];
        root.visible=light===+(density<2);
        if(!root.visible) continue;
        if(light){mesh.setMatrixAt(0,still);mesh.instanceMatrix.needsUpdate=true;say(0,1.2,cast.school[i]);}
        const {at,turn}=place(i);
        root.position.copy(at);root.quaternion.copy(turn);root.scale.setScalar(cast.size[i]);
        swim(time,manner(school,cast.looks[i],s));
        play('crowd',kinds[school],swimmer,s,{lantern:lamp,away:ahead.copy(leaves[school]).multiplyScalar(12).add(at)});
      }
      for(const {members,school,looks,rank,swimmer:{root,mesh,swim,face}} of groups){
        root.visible=rank<=density;
        if(!root.visible) continue;
        mesh.count=Math.min(members.length,[6,8,crew][density]);
        for(let k=0;k<mesh.count;k++){
          const i=members[k], {at,turn}=place(i);
          pose.position.copy(at);pose.quaternion.copy(turn);pose.scale.setScalar(cast.size[i]);
          pose.updateMatrix();
          mesh.setMatrixAt(k,pose.matrix);
        }
        mesh.instanceMatrix.needsUpdate=true;
        swim(time,manner(school,looks,s,rank));
        // They hang there to see something: everybody's eyes are on the lantern until its school leaves.
        face({...calm,lookAt:lamp,weight:1-ease(2.2,3.2,s)});
      }
      shafts.placed(count);
    };
  }
  const ready=Promise.all([gather(),cityReady]);
  return Object.assign(frame=>{
    const here=evening=frame.name==='crowd';
    glow.intensity=here?1310:0;
    banks.visible=skyline.visible=here;
    if(here) moveTrains(frame.seconds);
    update?.(frame,here);
  },{ready});
}

export function gathering({camera,progress:p}){
  if(camera.fov!==39){camera.fov=39;camera.updateProjectionMatrix();}
  view(camera,eye(p),aim(p),-.03+.05*p);
  camera.userData.aperture=.55;
}
