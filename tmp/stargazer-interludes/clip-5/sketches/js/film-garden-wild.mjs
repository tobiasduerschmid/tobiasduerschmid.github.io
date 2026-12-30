// Seven years without a gardener. The white flowers are open again and have left their bed: under the table, over the path
// and up the legs of the table. The coral ones of the last evening stand where they stood, seven years older and still
// shut, because theirs are eleven. Between them old stems, seedlings and fallen petals.
import * as T from '/three/three.module.js';
import {lots} from './draft-kit.mjs';
import {grow,pose,put,scatter,vec} from './film-forms.mjs';
import {gardenMaterial} from './film-garden-skin.mjs';
import {gardenBed} from './film-garden-roots.mjs';
import {bed,world} from './film-garden-camera.mjs';

const silk={name:'Moon silk',roughness:.41,metalness:0};
// The table is a piece of a ring round this middle, in metres from the planting bed. Its legs stand under the lamps.
const ring={z:2.6,radius:14.9}, legs=[[-8.7,-9.5],[-5.8,-11.05],[-2.9,-11.99],[0,-12.3],[2.9,-11.99],[5.8,-11.05],[8.7,-9.5]];
// How thick a leg is at some heights over the bed: slim in the middle, open like a calyx under the table.
const waist=[[-.95,.37],[-.55,.34],[-.27,.37],[.01,.485],[.29,.65],[.45,.75]];
// The probe holds its lens on one flower here. Nothing new grows into that view.
const closeUp=[1.56,-.65], clearance=.85;

const between=(random,a,b)=>a+(b-a)*random();
const near=(x,z,[cx,cz],far)=>Math.hypot(x-cx,z-cz)<far;
const legAt=height=>{
  const i=Math.min(waist.length-2,Math.max(0,waist.findLastIndex(([h])=>h<=height)));
  const [[h,r],[top,wide]]=[waist[i],waist[i+1]];
  return T.MathUtils.lerp(r,wide,(height-h)/(top-h));
};
/** A plant on the sand, leaning AWAY from upright in the direction DRIFT. It starts a little too high: the bed settles it. */
function rooted(ground,x,z,size,away,drift,turn){
  const [wx,,wz]=world([x,0,z]);
  return pose([wx,ground.height(wx,wz)+.03,wz],[0,0,0]).multiply(new T.Matrix4().compose(vec(),
    new T.Quaternion().setFromAxisAngle(vec(Math.cos(drift),0,Math.sin(drift)),away)
      .multiply(new T.Quaternion().setFromAxisAngle(vec(0,1,0),turn)),vec(size,size,size)));
}
function sown(root,shapes,material,poses,name){
  const piles=shapes.map(()=>[]);
  poses.forEach((one,i)=>piles[i%shapes.length].push(one));
  piles.forEach((pile,i)=>{if(pile.length)scatter(root,shapes[i],material,pile).name='Garden | Wild | '+name+' '+i;});
}

// Nobody has tied them up. Each stem of the old bed leans a little its own way, whole patches of them together.
function loosen(root){
  const random=lots(913),plant=new T.Matrix4(),lean=new T.Matrix4(),foot=vec(),axis=vec();
  for(const mesh of root.children){
    if(!mesh.isInstancedMesh||mesh.material?.name!=='Moon silk')continue;
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,plant);
      foot.setFromMatrixPosition(plant);
      const x=foot.x-bed[0],z=foot.z-bed[2],away=.05+.24*random()**2,own=1.3*random();
      if(near(x,z,closeUp,clearance))continue;
      const way=2.4*Math.sin(.41*x+.3*z)+1.7*Math.cos(.33*z-.52*x)+own;
      axis.set(Math.cos(way),0,Math.sin(way));
      plant.premultiply(lean.makeRotationAxis(axis,away)).setPosition(foot);
      mesh.setMatrixAt(i,plant);
    }
    mesh.instanceMatrix.needsUpdate=true;
  }
}

function overThePath(root,ground,shapes){
  const random=lots(377),plants=[];
  while(plants.length<230){
    const turn=between(random,-.72,.72),off=between(random,-1.35,2.15);
    const x=(ring.radius-off)*Math.sin(turn),z=ring.z-(ring.radius-off)*Math.cos(turn);
    // They come in patches, as seeds fall.
    if(Math.sin(1.9*x+.6)*Math.cos(1.3*z+.8*x)<between(random,-.85,.75))continue;
    if(legs.some(leg=>near(x,z,leg,.42)))continue;
    const under=Math.abs(off)<.8;
    // In the shade of the table they grow small and reach out towards the open water.
    plants.push(rooted(ground,x,z,under?between(random,.36,.62):between(random,.44,.92),
      under?between(random,.15,.42):.24*random(),under?.35*(random()-.5):6.28*random(),6.28*random()));
  }
  sown(root,shapes,gardenMaterial(silk),plants,'over the path');
}

// Two or three runners wind up each leg, on the side of the open water first, and put out a flower wherever silt has gathered between the ribs.
function upTheLegs(root,shapes){
  const random=lots(641),climbing=put(root,new T.Group()),flowers=[];
  climbing.name='Garden | Wild | up the legs';
  const bark=new T.MeshStandardMaterial({color:0x24482f,roughness:.8});
  for(const [i,[x,z]] of legs.entries()){
    for(let k=0;k<2+i%2;k++){
      const way=k%2 ? -1 : 1,winds=way*between(random,.9,1.9),start=Math.PI/2-way*between(random,.3,1.1)+(k===2?Math.PI:0);
      const top=between(random,.2,.43);
      const along=u=>{
        const h=T.MathUtils.lerp(-1.02,top,u),r=legAt(h)+.012+.012*Math.sin(17*u+k),a=start+winds*u;
        return [x+r*Math.cos(a),h,z+r*Math.sin(a)];
      };
      grow(climbing,bark,Array.from({length:12},(_,n)=>world(along(n/11))),u=>.017*(1-.6*u),{steps:44,sides:7});
      for(let n=0;n<4;n++){
        const u=(n+.5+.6*(random()-.5))/4+.08,at=along(Math.min(1,u)),out=vec(at[0]-x,0,at[2]-z).normalize();
        const up=out.multiplyScalar(between(random,.75,1.5)).add(vec(0,1,0)).normalize();
        // The bloom stays under the table. Where no room is left for it, none grows.
        const size=Math.min(between(random,.4,.78),(.34-at[1])/(.8*up.y));
        if(size<.24)continue;
        flowers.push(new T.Matrix4().compose(vec(...world(at)),
          new T.Quaternion().setFromUnitVectors(vec(0,1,0),up).multiply(new T.Quaternion().setFromAxisAngle(vec(0,1,0),6.28*random())),
          vec(size,size,size)));
      }
    }
  }
  sown(climbing,shapes,gardenMaterial(silk),flowers,'climbers');
}

/** The coral buds of the last evening in their own places, and a few that have seeded themselves since. */
function stillShut(root,ground,buds,places){
  const random=lots(205),older=1.34,plants=[];
  const stand=(x,z,size)=>{
    // One or two may stand behind the flower of the close-up, but none right over it.
    if(near(x,z,[1.38,-1.25],.72))return;
    plants.push(rooted(ground,x,z,size,.04+.16*random(),6.28*random(),6.28*random()));
  };
  for(const row of places)stand(row[12]-bed[0],row[14]-bed[2],older*Math.hypot(row[0],row[1],row[2]));
  for(let i=0;i<46;i++)stand(between(random,-11,10),between(random,-10.4,3.4),between(random,.5,.95));
  sown(root,buds,gardenMaterial(silk),plants,'eleven years');
}

function whatIsOver(root,ground,{stems,seedling}){
  const random=lots(58),old=[],young=[];
  const anywhere=()=>{
    for(;;){
      const x=between(random,-12,11),z=between(random,-10.6,3.6);
      if(!near(x,z,closeUp,clearance))return [x,z];
    }
  };
  for(let i=0;i<130;i++)old.push(rooted(ground,...anywhere(),between(random,.8,1.35),.12+.95*random()**1.6,6.28*random(),6.28*random()));
  for(let i=0;i<90;i++)young.push(rooted(ground,...anywhere(),between(random,.22,.5),.2*random(),6.28*random(),6.28*random()));
  const dead=gardenMaterial(silk);
  dead.color.setRGB(.86,.62,.42);
  sown(root,stems,dead,old,'old stems');
  sown(root,[seedling],gardenMaterial(silk),young,'seedlings');
}

// One petal of a real flower: the connected piece of its mesh that reaches the farthest from the middle.
function petalOf(flower){
  const {index,attributes:{tissue,position}}=flower,parent=Array.from({length:position.count},(_,i)=>i);
  const find=i=>{while(parent[i]!==i)i=parent[i]=parent[parent[i]];return i;};
  for(let i=0;i<index.count;i+=3){
    const [a,b,c]=[0,1,2].map(k=>find(index.getX(i+k)));
    parent[b]=a;parent[find(c)]=a;
  }
  const pieces=new Map();
  for(let i=0;i<position.count;i++)if(tissue.getX(i)>.5){
    const key=find(i);
    if(!pieces.has(key))pieces.set(key,{key,reach:0,box:new T.Box3()});
    const one=pieces.get(key),at=vec().fromBufferAttribute(position,i);
    one.reach=Math.max(one.reach,Math.hypot(at.x,at.z));
    one.box.expandByPoint(at);
  }
  const {key,box}=[...pieces.values()].sort((a,b)=>b.reach-a.reach)[0],kept=[];
  for(let i=0;i<index.count;i+=3)if(find(index.getX(i))===key)kept.push(index.getX(i),index.getX(i+1),index.getX(i+2));
  const petal=new T.BufferGeometry(),middle=box.getCenter(vec());
  for(const [name,values] of Object.entries(flower.attributes))petal.setAttribute(name,values);
  petal.setAttribute('position',position.clone().applyMatrix4(new T.Matrix4().makeTranslation(-middle.x,-box.min.y,-middle.z)));
  petal.setIndex(kept);
  petal.computeBoundingSphere();
  return petal;
}

function fallen(root,ground,flower){
  const random=lots(77),petals=[];
  for(let i=0;i<120;i++){
    const [x,,z]=world([between(random,-11,10),0,between(random,-10.8,3.4)]);
    petals.push(pose([x,ground.height(x,z)+.012,z],
      [.5*(random()-.5),6.28*random(),.5*(random()-.5)+(random()<.35?Math.PI:0)],Array(3).fill(between(random,.55,.95))));
  }
  // Not a plant, so it lies in a group of its own and the bed does not dig it in.
  const drift=put(root,new T.Group());
  drift.name='Garden | Wild | fallen petals';
  scatter(drift,petalOf(flower),gardenMaterial(silk),petals).castShadow=true;
}

/** Lets the garden of the last picture grow wild. AFTER and EVENING are the furnished gardens, FLORA the library of flowers.
 *  Call it before the probe settles all roots in the sand. */
export function overgrown(after,evening,flora,live){
  const {root,shapes}=after,ground=gardenBed(root);
  const open=[0,1,2].map(i=>shapes['Field '+i]);
  const buds=(live?[1]:[1,0]).map(i=>evening.shapes['Coral '+i]);
  const corals=[...evening.placed['Coral 0'],...evening.placed['Coral 1']];
  loosen(root);
  overThePath(root,ground,open);
  upTheLegs(root,open);
  stillShut(root,ground,buds,corals);
  whatIsOver(root,ground,flora);
  fallen(root,ground,open[0]);
}
