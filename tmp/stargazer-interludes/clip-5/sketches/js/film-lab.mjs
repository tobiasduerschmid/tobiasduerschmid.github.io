// The laboratory. The rods are grown from the same twelve jewel settings as
// the tide pools. A lens at each tip sends its ray towards the centre.
import * as T from '/three/three.module.js';
import { bronze, glass, nacre } from '/js/materials.mjs';
import { lots } from './draft-kit.mjs';
import { stage, still } from './film-light.mjs';
import { onMarks, place, station } from './film-blocking.mjs';
import { put, form, oval, grow, turn, hoop, scatter, pose, vec, tau, moteField } from './film-forms.mjs';
import { aperture } from './film-ring.mjs';
import { cells } from './film-galleries.mjs';
import { swimmer, hand } from './film-swimmers.mjs';
import { eruption, shaft } from './film-flash.mjs';
import { collectors, receiver } from './film-lab-optics.mjs';
import { gauge } from './film-lab-gauge.mjs';
import { footlights, waterBounce } from './film-sconces.mjs';

const centre=[0,2.75,-2.6];
const eye=[-.45,1.02,2.85];
const here=(a,r,h)=>[r*Math.cos(a),h,r*Math.sin(a)];
const radial=(a,b)=>vec(...here(a,Math.cos(b),Math.sin(b)));
const up=vec(0,1,0), anchor=vec(...centre);

function quartz(parent,material,a,b,k) {
  const axis=radial(a,b);
  const rod=put(parent,new T.Group());
  rod.quaternion.setFromUnitVectors(up,axis);
  turn(rod,material.glass,[[.001,.45],[.021,.49],[.026,.52],[.025,.7],[.055,1.42],
    [.071,1.56],[.071,1.71],[.043,1.745],[0,1.75]],6);
  // The inner silver thread shows which way the crystal runs.
  const core=form(rod,new T.CylinderGeometry(.014,.003,1.17,10),material.thread,[0,1.076,0]);
  core.castShadow=false;
  const sleeve=turn(rod,material.dark,[[0,1.54],[.064,1.54],[.078,1.55],[.085,1.57],[.076,1.62],
    [.103,1.65],[.111,1.75],[.07,1.82],[.056,1.90],[0,1.93]],24);
  sleeve.receiveShadow=true;
  for(const [y,r] of [[1.556,.081],[1.67,.105],[1.74,.112],[1.84,.069]]) {
    hoop(rod,material.gold,{radius:r,gauge:.006,at:[0,y,0],segments:32,sides:8}).rotation.x=Math.PI/2;
  }
  for(let i=0;i<3;i++){
    const f=(i+.41)*tau/3;
    grow(rod,material.gold,[here(f,.102,1.68),here(f+.32,.092,1.53),here(f+.86,.052,1.37)],
      t=>.011-.007*t,{steps:16,sides:7});
  }
  oval(rod,material.thread,[0,.49,0],[.019,.027,.019]);
  shaft(parent,axis.clone().multiplyScalar(.49).toArray(),[0,0,0],
    {width:.036,brightness:4.1,colour:[.54,.77,1],seed:3.27*k});
}

function braces(root,mat) {
  for(let i=0;i<6;i++) {
    const a=tau*(i+.02)/6+[-.15,-.239,.225,.158,-.21,.239][i];
    const low=here(a,1.44,-1.11), high=here(a+.065,1.54,.967);
    const middle=here(a+.029,1.68,-.12);
    const path=[low,here(a-.04,1.58,-.74),middle,here(a+.09,1.68,.59),high];
    grow(root,mat.dark,path,t=>.020+.036*(2*t-1)**4+.016*Math.sin(t*3.14)**10);
    grow(root,mat.gold,path.map(([x,y,z])=>[x*.981,y,z*.981]),t=>.006+.009*(2*t-1)**4);
    for(const p of [low,high])oval(root,mat.dark,p,[.082,.087,.068]);
    for(const s of [-1,1]) {
      grow(root,mat.dark,[middle,here(a+.11*s,1.57,-.75),here(a+.14*s,1.42,-1.08),
        here(a+.12*s,1.54,-1.49),here(a+.08*s,1.91,-2.95)],t=>.011+.041*t*t);
    }
  }
}

async function instrument(scene,mat,capture) {
  const root=put(scene,new T.Group(),centre);
  const hoopSeed=await aperture({quality:capture?'stage':'distant',glow:.089,threads:false,
    lights:[anchor,vec(-.72,5,.7)]});
  for(const b of [.56,-.66]) {
    const circlet=put(root,b<0?hoopSeed.clone():hoopSeed,[0,1.82*Math.sin(b),0]);
    circlet.scale.setScalar(1.82*Math.cos(b)/11.4);
    circlet.rotation.set(-Math.PI/2,b<0?-.26:-.26-Math.PI/6,0,'YXZ');
  }
  for(let k=0;k<12;k++)quartz(root,mat,k*tau/12+.26,k%2?.56:-.66,k);
  braces(root,mat);
  for(const sign of [-1,1]) {
    const tip=receiver(sign);
    shaft(root,[0,0,0],tip,{width:.066,brightness:1.72,colour:[.34,.52,1],seed:sign*.38});
  }
  return root;
}

function controls(scene,mat,body,side) {
  const a=hand(body,side), b=hand(body,-side);
  const contact=a.distanceTo(anchor)<b.distanceTo(anchor)?a:b;
  const at=contact.clone().lerp(anchor,.067);
  const sphere=oval(scene,mat.glass,at.toArray(),[.079,.079,.079]);
  sphere.name='Ignition control';
  const reflection=put(sphere,new T.PointLight(0xffbc67,.026,1.24));
  reflection.userData.noHaze=true;
  reflection.userData.size=.044;
  const ring=hoop(scene,mat.gold,{at:at.toArray(),radius:.098,gauge:.009,segments:40});
  ring.name='Ignition bezel';
  ring.lookAt(...eye);
  oval(scene,mat.amber,sphere.position.toArray(),[.035,.035,.035]);
  const p=at.clone().sub(anchor), angle=Math.atan2(p.z,p.x);
  // Route the stem to the back of the lens. Leave the near side open
  // along the whole path of the hand, including its recoil.
  const arm=contact===a?side:-side;
  const aim=vec(-.06*arm,.125,-.985).normalize();
  const axis=aim.clone().applyQuaternion(body.root.quaternion);
  const q=anchor.clone().add(vec(...here(angle,1.02,-.86)));
  const socket=at.clone().addScaledVector(axis,.195);
  const shoulder=q.clone().lerp(socket,.37).add(vec(-side*.058,.042,-.061));
  grow(scene,mat.dark,[q.toArray(),shoulder.toArray(),socket.toArray(),at.toArray()],
    t=>.012+.018*(2*t-1)**4).name='Ignition support';
  const palm=new T.Quaternion().setFromUnitVectors(vec(0,0,-1),aim)
    .multiply(new T.Quaternion(0,1,0,0)).premultiply(body.root.quaternion);
  const pad=at.clone().addScaledVector(aim.applyQuaternion(body.root.quaternion),-.079-.007*body.root.scale.x);
  return {arm,pad,palm,reflection};
}

async function hands(scene,mat) {
  const cast=[];
  const workers=[[-1.645,1.665,-.69,1.01],[1.55,1.52,-.72,1.02],[-3.26,4.21,-3.48,.79],
    [3.38,3.82,-3.45,.9],[-.82,5.96,-5.3,.72]];
  for(const [i,[x,y,z,size]] of workers.entries()) {
    const fore=i<2;
    // Sit in front of the support rods. Both controls grow from the
    // new reach, so the same fingers still land on their lenses.
    const pos=vec(x,y,z+(fore?.56:0)), way=anchor.clone().sub(pos).normalize();
    // Number 15 has light eyes. Number 14 would have dark ones, and at the breakthrough we look into them.
    const body=await swimmer(scene,{number:i===1?15:3+11*i,kind:'architects',at:pos.addScaledVector(way,.28).toArray(),
      nose:way.clone().multiplyScalar(fore?.75:.85).add(vec(0,fore?.32:.45,0)).toArray(),
      back:way.clone().multiplyScalar(fore?-.8:-1).add(vec(0,fore?.55:.35,0)).toArray(),
      size,phase:8.72+7*i,level:fore?2:1,strength:fore?1.1:.86,transmission:fore?.135:.22,scattered:.04,
      posture:{held:fore?{}:undefined,energy:.46,left:i?.67:.88,right:.69,point:i?0:.52,spread:.8,look:.3}});
    const control=fore?controls(scene,mat,body,i===0?-1:1):null;
    cast.push({body,at:body.root.position.clone(),control});
  }
  return cast;
}

function froth(scene) {
  const rnd=lots(771), globes=[];
  for(let i=0;i<681;i++) {
    const a=rnd()*tau, b=Math.asin(2*rnd()-1);
    const edge=i<364;
    const radius=edge?2.254+.68*rnd()**3:1.44+3.27*rnd();
    const at=anchor.clone().addScaledVector(radial(a,b),radius);
    if(at.z>1.81||at.y<.85)continue;
    const size=.003+(edge?.051:.024)*rnd()**4;
    globes.push(pose(at.toArray(),[0,0,.2*rnd()],[size,size*(.83+.25*rnd()),size]));
  }
  const dots=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`varying vec3 eye,norm,towards;
    void main(){
      vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.);
      vec3 middle=(viewMatrix*vec4(0.,2.75,-2.6,1.)).xyz;
      eye=-p.xyz;
      norm=normalMatrix*mat3(instanceMatrix)*normal;
      towards=middle-p.xyz;
      gl_Position=projectionMatrix*p;
    }`,
    fragmentShader:`varying vec3 eye,norm,towards;
    void main(){
      vec3 n=normalize(norm), v=normalize(eye), l=normalize(towards);
      float edge=1.-clamp(dot(n,v),0.,1.);
      float k=pow(max(0.,dot(normalize(v+l),n)),24.);
      float rim=pow(edge,2.)*(.21+.78*abs(dot(l,n)));
      vec3 c=mix(vec3(.31,.42,.86),vec3(1.,.77,.42),smoothstep(-.4,.2,dot(l,n)));
      gl_FragColor=vec4((.074+1.17*rim+2.4*k)*c/(.52+.14*dot(towards,towards)),1.);
    }`
  });
  const bubbles=scatter(scene,new T.SphereGeometry(1,14,10),dots,globes);
  bubbles.renderOrder=29;
  // A fine shell of compressed water refracts the glass cells and the swimmers behind it.
  const wall=glass({refracts:true,transparent:true,depthWrite:false,opacity:.085,thick:3.4,ior:1.18,roughness:.013,color:0xfffbf3,
    attenuationColor:0xfff6ee,attenuationDistance:1.2,iridescence:.24});
  const shock=form(scene,new T.SphereGeometry(2.24,152,96),wall,centre);
  shock.name='Pressure wave in water';
  shock.userData.solid=false;
  shock.castShadow=false;
  shock.renderOrder=14;
  wall.customProgramCacheKey=()=>'pressure-front';
  wall.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',
      'diffuseColor.a*=smoothstep(.15,.97,1.-abs(dot(normal,normalize(vViewPosition))));\n#include <opaque_fragment>');
  };
  return {bubbles,shock};
}

export const burst=tools=>onMarks('12',make,tools);

async function make({renderer,capture,marks}) {
  const view=marks?station(marks.view):{
    eye,aim:[0,2.545,-2.6],lens:{fov:43.5,aperture:.41,focus:4.45}
  };
  const set=stage({density:.065,fog:0x120b22,grade:{exposure:1.15,clarity:.64,bloom:1.24,lampHaze:.069}});
  const {scene}=set;
  const mat={
    dark:bronze({scale:.36,silt:.18,roughness:.74,metalness:.83}),
    gold:bronze({scale:.17,silt:.08,wear:1.21,roughness:.47}),
    glass:glass({refracts:true,thick:1.36,roughness:.074,color:0xfffaff,attenuationColor:0xd3cefe}),
    thread:new T.MeshBasicMaterial({color:new T.Color(.97,.93,1.12)}),
    amber:nacre({glow:.89,scale:.24})
  };
  cells(scene,{radius:8.75,bays:27,layers:7,base:.5,lit:.11,thickness:.033});
  const facets=scene.children.slice();
  const cage=await instrument(scene,mat,capture);
  const cast=await hands(scene,mat);
  const flash=eruption(scene,centre,view.eye);
  const sun=put(scene,new T.PointLight(0xffdeb4,54,24),centre);
  sun.userData.size=.124;
  put(scene,new T.PointLight(0x8070ff,38,16),[-1.3,5.6,-6]);
  put(scene,new T.HemisphereLight(0xb197ff,0x241457,.18));
  put(scene,new T.PointLight(0x6f72f5,12,7),[.01,4.95,-.13]).userData.noHaze=true;
  const pressure=froth(scene);
  moteField({parent:scene,centre:[0,2.7,-2.8],extent:[12,8,10],count:13500,grain:.0052,light:(x,y,z)=>{
    const d2=x*x+(y-2.75)**2+(z+2.6)**2;
    const f=2.7/(.14+d2);
    return [f+.024,.67*f+.03,.38*f+.094];
  }});
  const tools=put(scene,new T.Group(),centre);
  tools.name='Measurement instruments';
  collectors(tools,mat);
  const meter=gauge(tools,mat);
  footlights(scene,[
    [[-3.82,4.28,-5.37],[-3.114,4.09,-3.419],9.7,.84,4.8,[-5.35,4.54,-6.916]],
    [[3.91,3.99,-5.23],[3.12,3.79,-3.428],10.2,.91,4.8,[5.40,3.79,-6.88]]
  ]);
  for(const sign of [-1,1]) {
    waterBounce(scene,[sign*.76,1.41,.33],[sign*1.34,2.04,-.85],8.43,4.4,0xa4bfff);
    // The amber receiver on either side catches the rear of the web.
    waterBounce(scene,[sign*2.51,2.62,-2.16],[sign*1.43,1.76,-.92],9.6,3.92,0xffbf72);
  }
  place(scene,marks);
  return {...still(set,renderer,{...view,probe:[0,3.12,-1.79],reflections:.18}),
    apparatus:{cast,cage,flash,sun,facets,pressure,meter,anchor,tools,mat}};
}
