// Long-wave and short-wave collectors sit on opposite sides of the focus.
// All dimensions are in metres. The incoming axis is local +X in each cradle.
import * as T from '/three/three.module.js';
import { form, grow, hoop, oval, pose, put, scatter, tau, turn, vec } from './film-forms.mjs';
import { shaft } from './film-flash.mjs';

const steel = (parent,mat,points,gauge) => grow(parent,mat,points,
  t=>gauge*(1+.67*Math.pow(2*t-1,4)),{steps:24,sides:8});
const light = (r,g,b)=>new T.MeshBasicMaterial({color:new T.Color(r,g,b)});
const far = 2.17;

export const receiver = side => [side*far,far*2.17/7.5,-far*.1/7.5];

function collimator(parent,mat) {
  const throat=turn(parent,mat.dark,[
    [.142,-.31],[.158,-.32],[.187,-.312],[.187,-.28],[.171,-.264],[.167,-.228],
    [.135,-.162],[.117,-.05],[.141,.016],[.122,.064],[.103,.086],[.084,.078],[.142,-.31]
  ],64);
  throat.rotation.z=-Math.PI/2;
  for(const [x,r] of [[-.309,.184],[-.266,.177],[-.188,.157],[-.056,.12],[.008,.145],[.082,.105]]) {
    const trim=hoop(parent,mat.gold,{at:[x,0,0],radius:r,gauge:.010,segments:48,sides:9});
    trim.rotation.y=Math.PI/2;
  }
  const teeth=[];
  for(let i=0;i<36;i++){
    const t=i*tau/36;
    teeth.push(pose([-.115,.133*Math.cos(t),.133*Math.sin(t)],[t,0,-.26],[.04,.007,.006]));
  }
  scatter(parent,new T.SphereGeometry(1,10,6),mat.gold,teeth);
  oval(parent,mat.glass,[-.294,0,0],[.057,.16,.16]);
  oval(parent,mat.blue,[-.312,0,0],[.013,.121,.121]);
  for(const z of [-1,1]) {
    steel(parent,mat.dark,[[-.26,0,.172*z],[-.12,-.104,.223*z],[.028,-.06,.19*z],
      [.07,0,.091*z]],.014);
    oval(parent,mat.gold,[-.114,-.1,.224*z],[.051,.047,.031]);
  }
}

function refraction(parent,mat) {
  const point=[.294,0,0];
  const prism=form(parent,new T.CylinderGeometry(.186,.186,.294,3),mat.glass,point);
  prism.rotation.set(Math.PI/2,-.14,.12);
  for(const z of [-.153,.153]){
    const cap=form(parent,new T.CylinderGeometry(.203,.203,.024,3),mat.gold,[.294,0,z]);
    cap.rotation.copy(prism.rotation);
    oval(parent,mat.night,[.294,-.02,z*1.06],[.042,.042,.024]);
    steel(parent,mat.gold,[[.014,.026,z],[.12,.086,z*1.12],[.188,.039,z],[.294,-.02,z]],.009);
  }
  shaft(parent,[.09,0,0],point,{colour:[.86,.85,1],width:.049,brightness:4});
  const bars=[[.28,.054,.49],[.12,.23,.62],[.087,.53,.79],[.09,.58,.43],[.87,.52,.15],[.96,.21,.054]];
  const at=(a,extra=0)=>[point[0]+(.981+extra)*Math.cos(a),(.981+extra)*Math.sin(a),.01];
  const arc=(radius,z)=>Array.from({length:28},(_,i)=>{
    const p=at(-1.29+.983*i/27,radius); p[2]=z; return p;
  });
  steel(parent,mat.dark,arc(.058,0),.038);
  for(const z of [-.066,.066])steel(parent,mat.gold,arc(.047,z),.009);
  bars.forEach((tint,i)=>{
    const a=-.39-i*.163, p=at(a);
    const glowing=light(...tint.map(c=>c*3.55));
    // Thin bright cores with a small radius of scattered light in the water.
    shaft(parent,point,p,{colour:tint,width:.037,brightness:2.7,seed:i*4.12});
    grow(parent,glowing,[point,p],.0037,{steps:2,sides:6});
    const cup=put(parent,new T.Group(),p);
    cup.rotation.z=a-Math.PI/2;
    turn(cup,mat.dark,[[.002,-.045],[.047,-.047],[.056,-.038],[.044,.045],[.032,.075],[0,.077]],24);
    hoop(cup,mat.gold,{radius:.055,gauge:.008,at:[0,-.039,0],segments:32,sides:7}).rotation.x=Math.PI/2;
    oval(cup,glowing,[0,-.048,0],[.037,.024,.037],22);
    oval(cup,mat.glass,[0,.018,.05],[.034,.039,.021],22);
    oval(cup,glowing,[0,.018,.047],[.024,.023,.019],18);
    const tail=at(a,.088);
    grow(parent,mat.gold,[tail,[tail[0]+.09,tail[1]-.12,-.06],[.84,-1.22,-.09],
      [.31,-1.42,-.04]],.0058,{steps:28,sides:6});
  });
  steel(parent,mat.dark,[[.012,-.11,0],[.116,-.47,-.03],[.64,-.72,-.095],at(-1.29,.07)],.023);
  steel(parent,mat.gold,[[.005,.09,-.04],[.54,.178,-.075],[1.23,.056,-.04],at(-.307,.062)],.015);
  oval(parent,mat.gold,[.31,-1.42,-.04],[.066,.063,.064]);
  steel(parent,mat.dark,[[.31,-1.42,-.04],[.11,-1.43,0],[-.33,-1.06,.12],
                         [-.82,-1.08,.15],[-1.189,-1.47,.039]],.021);
}

function samplingBank(parent,mat) {
  // Split the sample between capillaries of unequal length. The glass ends
  // are real rounded walls, with the captured beads suspended inside.
  const rack=put(parent,new T.Group(),[.281,-.053,0]);
  rack.rotation.z=-.53;
  rack.scale.setScalar(.965);
  const head=(i,y,z=0)=>[i*.17,y-.037*i*i,z];
  const curve=y=>Array.from({length:19},(_,i)=>head(i/3-.5,y));
  steel(rack,mat.dark,curve(.013),.040);
  steel(rack,mat.gold,curve(-.091),.014);
  steel(rack,mat.gold,curve(-.50),.021);
  for(let i=0;i<6;i++){
    const tube=put(rack,new T.Group(),head(i,0));
    const h=.45+.24*Math.sin(.57*i+.21);
    tube.rotation.z=-.086*i;
    turn(tube,mat.glass,[[0,-h-.058],[.043,-h-.038],[.060,-h],[.060,-.106],
      [.05,-.09],[.049,-.018],[.040,.018],[.04,-.101],[.053,-.11],[.053,-h],[.03,-h-.036],[0,-h-.048]],32);
    const dye=i===0 || i===4?mat.blue:mat.honey;
    oval(tube,dye,[0,-h+.015,0],[.040,.047,.040],24);
    const length=[.17,.26,.4,.285,.106,.146][i];
    turn(tube,dye,[[.009,-h+.03],[.012,-h+length],[.021,-h+length+.018],[0,-h+length+.031]],12);
    turn(tube,mat.dark,[[0,-.06],[.067,-.055],[.068,.024],[.05,.076],[0,.084]],24);
    for(const at of [-.048,-.12,-h,-h+.04]){
      hoop(tube,mat.gold,{radius:.062,gauge:.0065,at:[0,at,0],segments:28,sides:6}).rotation.x=Math.PI/2;
    }
    for(const z of [-1,1]) {
      grow(tube,mat.gold,[[0,-.087,z*.055],[.044,-.24,z*.051],[.018,-h,z*.06],
        [0,-h-.062,0]],.0047,{steps:28,sides:5});
    }
    const p=tube.position;
    grow(rack,mat.gold,[[p.x,p.y+.067,0],[p.x-.048,p.y+.15,.01],
      [.16,.238,.045],[-.227,-.037,.02]],.007,{steps:30,sides:7});
  }
  steel(parent,mat.dark,[[.054,.014,0],[.193,.014,0],[.329,-.067,.011]],.056);
  steel(parent,mat.dark,[[.09,-.012,-.107],[.22,-.51,-.16],[.12,-1,-.08],[-.26,-1.22,0],
                       [-.80,-1.36,.154],[-1.189,-1.47,.039]],.028);
}

export function collectors(parent,finishes) {
  const mat={...finishes,blue:light(.21,1.17,2.9),honey:light(2.66,.67,.11),
    night:new T.MeshStandardMaterial({color:0x10192e,metalness:.46,roughness:.24})};
  for(const side of [-1,1]) {
    const socket=put(parent,new T.Group(),receiver(side));
    socket.name=side<0?'Dispersion prism':'Capillary sampler';
    socket.rotation.z=side*Math.atan(2.17/7.5);
    socket.scale.x=side;
    collimator(socket,mat);
    if(side<0)refraction(socket,mat);
    else samplingBank(socket,mat);
    oval(socket,mat.gold,[-1.189,-1.47,.039],[.061,.053,.058],22);
    const tip=receiver(side);
    const base=[side*1.431,.967,-.532];
    const at=(x,y,z)=>[tip[0]+x*side,tip[1]+y,tip[2]+z];
    const axis=at(-.124,-.1,.2);
    for(const z of [-.044,.044]) {
      steel(parent,z<0?mat.dark:mat.gold,[base,at(-.48,.48,-.21+z),at(-.27,.39,.013+z),axis],
        z<0?.032:.017);
    }
    for(const point of [base,axis,at(-.48,.48,-.21)]) {
      oval(parent,mat.dark,point,[.09,.083,.08],22);
      hoop(parent,mat.gold,{at:point,radius:.084,gauge:.008,segments:30,sides:8});
    }
    const corner=[.387,-.233,.32];
    put(socket,new T.PointLight(side<0?0x57aaff:0xffa559,.97,1.91),corner).userData.size=.10;
  }
}
