// The council at the observatory, shot 'crowd' in the reef. Hundreds have come. Many hang around the lantern with both wings spread towards
// it, which is how builders look at something; the others circle outside. They talk through their skin. Then the ring opens, and three schools
// of thought leave in three directions, each with its own pattern. tools/models/gathering.py has worked out where everybody is.
import { fileRoot } from './file-root.mjs';
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import {createSwimmer} from './swimmer.mjs';
import {ease,sequence} from './sea.mjs';
import {view} from './set.mjs';
import {water} from './water.mjs';
import {lanternShafts} from './gathering-light.mjs';

const crew=12, near=11, mostNear=2;

async function minutes(){
  const [about,bytes]=await Promise.all(['json','bin'].map(async kind=>{
    const answer=await fetch((fileRoot + 'models/gathering.')+kind);
    if(!answer.ok) throw Error('gathering.'+kind+' answered '+answer.status);
    return kind==='json'?answer.json():answer.arrayBuffer();
  }));
  const {many,moments}=about, places=new Int16Array(bytes,0,many*moments*3);
  return {...about,places,turns:new Int8Array(bytes,bytes.byteLength-many*moments*4)};
}

/** Where builder number I is and how it lies, SECONDS after the shot has begun. */
function followed({many,moments,rate,places,turns}){
  const at=new T.Vector3(), turn=new T.Quaternion(), next=new T.Quaternion();
  return (i,seconds)=>{
    const time=T.MathUtils.clamp(seconds*rate,0,moments-1.001), k=Math.floor(time), f=time-k;
    const place=(m,axis)=>places[(T.MathUtils.clamp(m,0,moments-1)*many+i)*3+axis]/100;
    const smooth=axis=>{
      const [a,b,c,d]=[-1,0,1,2].map(step=>place(k+step,axis));
      return .5*(2*b+(c-a)*f+(2*a-5*b+4*c-d)*f*f+(3*b-a-3*c+d)*f**3);
    };
    turn.fromArray(turns,(k*many+i)*4).normalize();
    next.fromArray(turns,((k+1)*many+i)*4).normalize();
    return {at:at.set(smooth(0),smooth(1),smooth(2)),turn:turn.slerp(next,f)};
  };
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
  const glow=new T.PointLight(new T.Color(1,.59,.225),0,0,2);
  glow.userData.noHaze=glow.userData.noMirror=true;
  scene.add(glow);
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
    const single=close.flatMap(i=>[0,1].map(light=>({i,light,swimmer:createSwimmer({seed:40+i,schoolSize:light})})));
    const groups=[];
    for(const school of [0,1,2]) for(const looks of [0,1]){
      const some=rest.filter(i=>cast.school[i]===school&&cast.looks[i]===looks).map(i=>[far(i)+14*random(),i]).sort((a,b)=>a[0]-b[0]).map(([,i])=>i);
      let rank=0;
      while(some.length){
        const members=some.splice(0,crew), swimmer=createSwimmer({schoolSize:members.length,seed:60+groups.length,coarser:1});
        // They do not all speak at once: some hold the word, others only answer.
        members.forEach((_,k)=>swimmer.say(k,.64+1.22*random()**1.5,school));
        swimmer.mesh.frustumCulled=false;
        groups.push({members,school,looks,swimmer,rank:rank++});
      }
    }
    const shafts=lanternShafts(scene,all.length), order=new Map(all.map((i,k)=>[i,k]));
    for(const {swimmer} of [...single,...groups]) swimmer.mesh.renderOrder=902;
    scene.add(...single.map(one=>one.swimmer.root),...groups.map(group=>group.swimmer.root));
    // Three answers propagate out from the lamp as the crowd parts.
    const manner=(school,looks,s,rank=0)=>({
      energy:looks?.22+.6*ease(1.6,4,s):.85,look:looks?1-ease(1.4,3.6,s):0,
      speak:1.2,tone:school,phraseTime:Math.max(0,s-.39*school-.23*rank),
    });
    update=({time,seconds:s,fineness=2},here)=>{
      // The sun is down: nobody throws a shadow that one could see.
      for(const {swimmer:{root,mesh}} of [...single,...groups]){root.visible=here;mesh.castShadow=false;}
      for(const {light,swimmer} of single) swimmer.root.visible=here&&light===+(fineness<2);
      for(const {members,rank,swimmer:{root,mesh}} of groups){
        root.visible=here&&rank<[1,2,3][fineness];
        mesh.count=Math.min(members.length,[6,8,crew][fineness]);
      }
      shafts.mesh.visible=here;
      if(!here) return;
      shafts.refine(fineness);
      for(const {i,light,swimmer:{root,mesh,swim,say}} of single){
        if(light){mesh.setMatrixAt(0,still);mesh.instanceMatrix.needsUpdate=true;say(0,1.2,cast.school[i]);}
        const {at,turn}=where(i,s);
        shafts.place(order.get(i),at,turn,cast.size[i]);
        root.position.copy(at);root.quaternion.copy(turn);root.scale.setScalar(cast.size[i]);
        swim(time,manner(cast.school[i],cast.looks[i],s));
      }
      for(const {members,school,looks,rank,swimmer:{mesh,swim}} of groups){
        members.forEach((i,k)=>{
          const {at,turn}=where(i,s);
          shafts.place(order.get(i),at,turn,cast.size[i]);
          pose.position.copy(at);pose.quaternion.copy(turn);pose.scale.setScalar(cast.size[i]);
          pose.updateMatrix();
          mesh.setMatrixAt(k,pose.matrix);
        });
        mesh.instanceMatrix.needsUpdate=true;
        swim(time,manner(school,looks,s,rank));
      }
      shafts.placed();
    };
  }
  const ready=gather();
  return Object.assign(frame=>{
    const here=evening=frame.name==='crowd';
    glow.intensity=here?1310:0;
    update?.(frame,here);
  },{ready});
}

export function gathering({camera,progress:p}){
  view(camera,eye(p),aim(p),-.03+.05*p);
  camera.userData.aperture=.55;
}
