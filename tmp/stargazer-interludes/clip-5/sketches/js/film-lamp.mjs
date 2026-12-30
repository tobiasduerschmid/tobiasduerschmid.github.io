// The little lamp. The sides have grown to different lengths and the lid never sat square.
import * as T from '/three/three.module.js';
import { bronze, glass, nacre } from '/js/materials.mjs';
import { grow, hoop, oval, put, tau, turn, scatter, vec } from './film-forms.mjs';
import { halo } from './draft-kit.mjs';

function cap(parent,metal,rim) {
  turn(parent,metal,[[0,-.025],[.062,-.023],[.081,-.015],[.106,-.013],[.108,-.009],[.104,.002],[.091,.006],[.085,.012],[.069,.016],[0,.016]]);
  for(const [radius,y] of [[.107,-.008],[.094,.005],[.078,.012]]) {
    hoop(parent,rim,{radius,at:[0,y,0],gauge:.0024}).rotation.x=Math.PI/2;
  }
}

// The loop and the wrist use the same frame. The two middle fingertips
// pass through the 66 mm loop, the outside fingers stay clear of its sides.
// The sill needs the upper half of the loop for its hook, so the last
// visitor takes the near side between a thumb and one long finger instead.
// Offsets are measured on the posed recording-swimmer skin in metres.
// Wrist space is +Y out of the back of the hand, +Z towards the fingertips.
const loop=[.052,.212,.01], cant=-.15;
const grips={
  child:{
    radius:.112, depth:.131,
    fingers:[[.72,.47,.91,.70,.54],[.21,.117,1.02,.86],[.22,.24,1.41,1.33],
      [-.17,.19,1.39,1.32],[-.21,.117,1.02,.86],[.75,.482,.91,.70,.54]]
  },
  rail:{
    radius:.17405, depth:.24985, offset:-.00028,
    fingers:[[.72,.47,.91,.70,.54],[.426,.21,1.14,1.05],[.22,.24,1.41,1.33],
      [-.20,.18,1.39,1.32],[-.377,.22,1.12,1.03],[.75,.46,.91,.70,.54]]
  },
  sill:{
    radius:.1655, depth:.21, offset:-.024, roll:1.50,
    fingers:[[.81,.26,.79,.49,.36],[.28,.18,.88,.85],[.17,.133,1.11,1.01],
      [-.18,.28,1.42,1.32],[-.55,-.246,.811,.67],[.09,.166,.94,.62,.51]]
  }
};
const relaxed=[[.85,.27,.78,.24,.17],[.34,.15,.48,.31],[.16,.1,.37,.26],
  [-.13,.11,.42,.27],[-.35,.17,.55,.35],[.88,.32,.79,.23,.16]];
const aroundLid=[...relaxed.slice(0,4),[-.46,-.155,.56,.43],[.58,-.05,.81,.25,.17]];

/** Give the arm solver the wrist rotation and the six sets of joint
 * angles. The returned offset locates the wrist from the lamp's origin,
 * in their common parent space. Either the lamp or the swimmer can lead. */
export function lampGrip(lamp,body,kind,loose=0,age=0) {
  const grip=grips[kind], open=kind==='sill'?aroundLid:relaxed;
  // As the wrist broadens it settles onto the inside of the hoop.
  // Open the outer pair early enough to clear the little rolled rim.
  const widening=4*age*(1-age);
  // A grown hand in the window shot has a different span from the
  // bearer at the rail. Its fitted contact stays on its own dimensions.
  const radius=T.MathUtils.lerp(grip.radius,.17302,age)-.00261*widening;
  const depth=T.MathUtils.lerp(grip.depth,.25,age);
  const turn=new T.Quaternion().setFromEuler(new T.Euler(0,cant,grip.roll??0,'YXZ'));
  turn.multiply(new T.Quaternion(0,1,0,0));
  const lift=T.MathUtils.smoothstep(loose,.18,1);
  const offset=new T.Vector3(grip.offset??0,radius+.078*lift*lift,-depth-.04*lift)
    .applyQuaternion(turn).add(new T.Vector3(...loop)).applyQuaternion(lamp.quaternion);
  turn.premultiply(lamp.quaternion).premultiply(body.quaternion.clone().invert());
  const fingers=grip.fingers.map((row,i)=>{
    // Thumbs open first, the pair bearing the weight last.
    const delay=[0,.04,.09,.11,.03,.01][i];
    const amount=T.MathUtils.smoothstep(loose,delay,.91+.8*delay);
    const angles=row.map((a,j)=>T.MathUtils.lerp(T.MathUtils.lerp(a,grips.rail.fingers[i][j],age),open[i][j],amount));
    if(i===1||i===4)angles[0]+=(i===1?-1:1)*(.052+.38*(1-age)**3)*widening;
    return angles;
  });
  return {offset,turn,fingers};
}

// The two loose ends of each strut are wired down by hand, on the same
// crooked axes as their collars. A single draw covers all twelve lashings.
function binding(root,wire,pairs){
  const points=Array.from({length:85},(_,i)=>{
    const t=i/84,a=3.26*t*tau;
    return vec(.0096*Math.cos(a),.019*t,.0096*Math.sin(a));
  });
  const turns=new T.TubeGeometry(new T.CatmullRomCurve3(points),84,.00167,7);
  const fastenings=pairs.map(([start,toward],i)=>{
    const p=vec(...start),axis=vec(...toward).sub(p).normalize();
    const q=new T.Quaternion().setFromUnitVectors(vec(0,1,0),axis);
    const s=1+.08*Math.sin(i*41);
    return new T.Matrix4().compose(p.addScaledVector(axis,.014),q,vec(s,1.08+.11*Math.cos(i*16),s));
  });
  scatter(root,turns,wire,fastenings).name='Copper wire at each end of the six ribs';
}

// Preserve a warm outline to the seed at full burn. Its mantle carries
// faint growth bands like the shell of the room behind it.
function pearl(power){
  const seed=nacre({glow:power*2.1,scale:.089});
  const prepare=seed.onBeforeCompile;
  seed.customProgramCacheKey=()=>'First pearl';
  seed.onBeforeCompile=shader=>{
    prepare(shader);
    shader.vertexShader='varying vec3 seedPoint;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nseedPoint=position;');
    shader.fragmentShader='varying vec3 seedPoint;\n'+shader.fragmentShader
      .replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        float nearEdge=1.-smoothstep(.09,.88,abs(dot(normal,normalize(vViewPosition))));
        float shell=sin(15.*seedPoint.y+1.4*sin(seedPoint.x*8.)+seedPoint.z);
        vec3 honey=mix(vec3(1.,.894,.63),vec3(.61,.21,.063),nearEdge);
        totalEmissiveRadiance*=honey*(.88+.074*shell-.16*seedPoint.y);
      `);
  };
  return seed;
}

export function crookedLamp(parent, at, power=2.8, worn=false) {
  const root=put(parent,new T.Group(),at);
  const metal=bronze({silt:worn?.74:0,wear:worn?.291:.78,scale:.23,roughness:worn?.98:.85});
  const rim=bronze({silt:worn?.68:0,scale:.15,wear:worn?.57:1.2,roughness:worn?.83:.54});
  const base=put(root,new T.Group(),[0,-.165,0]), lid=put(root,new T.Group(),[.048,.132,.013]);
  lid.rotation.z=-.245;
  lid.rotateX(Math.PI);
  lid.updateMatrix();
  cap(base,metal,rim);
  cap(lid,metal,rim);
  const pairs=[];
  for(let i=0; i<6; i++){
    const a=tau*(i+.29)/6, x=.095*Math.cos(a), z=.095*Math.sin(a);
    const top=new T.Vector3(x,0,-z).applyMatrix4(lid.matrix).toArray();
    const rib=[[x,-.165,z],[1.09*x+.018,-.06,1.1*z],[x*1.11+.035,.064,z*1.09],top];
    grow(root,metal,rib,t=>.0045+.007*(2*t-1)**6);
    pairs.push([rib[0],rib[1]],[top,rib[2]]);
    oval(root,rim,top,[.012,.015,.012]);
  }
  binding(root,rim,pairs);
  const hook=hoop(root,metal,{radius:.066,gauge:.006,at:loop});
  hook.rotation.y=cant;
  const pane=glass({thick:worn?1.39:.94,roughness:worn?.246:.045,side:T.DoubleSide});
  oval(root,pane,[.018,-.025,0],[.093,.153,.094],64).rotation.z=-.15;
  oval(root,pearl(power),[.018,-.04,0],[.054,.113,.054],48).rotation.z=-.125;
  const light=put(root,new T.PointLight(0xffa041,power,12),[.018,-.026,.022]);
  light.userData.size=.083;
  const glow=put(root,halo(new T.Color(.90,.33,.042),1.05),[.018,-.024,.096]);
  glow.material.opacity=.28;
  glow.renderOrder=18;
  return root;
}
