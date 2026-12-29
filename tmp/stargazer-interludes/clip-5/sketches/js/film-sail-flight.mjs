// Metres, with Blender's +Z leading away from the star. The glass ship is
// our reference frame. The other vessels advance along their own star radii.
import * as T from '/three/three.module.js';
import { launch as sendFleet } from './film-sail-launch.mjs';
import { dolly, fade } from './film-architect-camera.mjs';

const web=([x,y,z])=>[x,z,-y];
const lane=(camera,keys)=>dolly(camera,keys.map(([at,eye,aim,...lens])=>[
  at,web(eye),web(aim),...lens
]),[0,0,1]);

function cameras(camera,sun) {
  const star=new T.Vector3(...sun.slice(0,3));
  function centered(at,x,y,z,fov) {
    const portion=(z-164)/(z-star.y);
    return [at,[x,y,z],[x*(1-portion),y*(1-portion)-star.z*portion,164],fov,-7,.08];
  }
  const away=lane(camera,[
    centered(325.32,20700,-740,10530,61),
    centered(327.83,19840,-695,9660,65),
    centered(330.42,17050,-590,9420,71),
    centered(332.12,10460,-588,9130,70),
    [333.19,[6930,-542,7067],[5172,-598,164],62,-9.3,.08],
    [334.31,[3950,-390,3580],[2100,-365,125],54,-11,.08],
    [335.48,[3270,-386,2170],[1810,-249,142],61,-16,.085],
    [336.42,[2700,-169,795],[1235,-87,154],65,-20,.09],
    [336.91,[2416,-80,278],[1030,-28,154],64,-23,.094],
    [337.06,[2383,-56,164],[988,-17,153],64,-24,.095],
    [337.52,[2442,4,-303],[731,-21,151],65,-26,.098],
    [338.14,[2610,49,-1430],[374,-41,156],64,-27,.10],
    [338.92,[2697,46,-3145],[82,-75,164],59,-27,.105],
    [339.52,[2640,41,-3500],[20,-75,164],57,-26,.105],
    [340.16,[2489,0,-3190],[0,-50,164],56,-25,.105],
    [342.18,[1390,-51,-934],[634,0,164],51,-18,.115],
    [343.51,[569,-65,-252],[115,-1,154],45,-9,.115],
    [344.49,[237,-58,-103],[12,0,103],38,11,.12],
    [345.60,[139,-48,-75],[0,0,76],32,29,.12],
    [346.43,[78,-27,-31],[0,0,43],35,24,.12],
    [347.37,[44,-17,-7],[0,0,22],36,13,.11],
    [348.39,[17,-5,3.1],[0,0,4.04],41,3,.07],
    [349.17,[11.4,-2.78,3.16],[0,0,3.7],42,-3,.055]
  ]);
  const turn=new T.Quaternion();
  return frame=>{
    away(frame.time);
    // Keep the sun centred until the fleet has fully opened, then gently
    // release the lock. There is no change of lens or camera at a cut mark.
    const head=fade(332.12,332.47,frame.time);
    if(head<1){
      turn.copy(camera.quaternion);
      camera.lookAt(star);
      camera.rotateZ(-7*Math.PI/180);
      camera.quaternion.slerp(turn,head);
      camera.updateMatrixWorld();
    }
  };
}

function neighbours(scene,main,materials){
  const lines=[
    [1693,-3040,-4830,2020,.84,.48],[1359,3460,-6280,2240,.45,.46],
    [-2740,2928,-4960,1970,1.15,.42],[1016,-4610,-11800,2100,.24,.39],
    [4660,5340,-2185,2130,.78,.42],[7112,-5585,-1612,1830,.32,.5],
    [3397,4447,-10110,1910,1.2,.34],[-2890,-4260,-7021,2020,1.05,.39],
    [29660,-3980,3180,3670,.51,.62],[33200,3740,245,2670,.24,.54],
    [27410,6580,-3511,3800,1.13,.47],[25086,-8440,-573,1780,.83,.33]
  ];
  const formation=[];
  for(const row of lines) {
    const ship=new T.Group();
    for(const part of ['Sail   100%','Hull   100%']) {
      const mesh=new T.Mesh(main[part],materials[main.about.layout[part].material]);
      mesh.name='Escort '+part;
      ship.add(mesh);
    }
    ship.name='Travellers';
    scene.add(ship);
    formation.push([ship,row]);
  }
  return (time,launch)=>{
    for(const [ship,[x,y,z,v,roll,r]] of formation) {
      const t=time-332.12;
      const extension=.017+.983*fade(launch-.82+roll*.51,launch+.89+roll,time);
      const apart=1+.21*(Math.max(0,t-1.6)**1.24);
      ship.position.set(...web([x+.012*v*t,y*apart-.004*v*t,z+v*t]));
      ship.scale.set(r*extension,r,r*extension);
      ship.rotation.set(.009+.018*roll,roll+.004*t,.064*roll-.025,'YXZ');
    }
  };
}

export function sailFlight(scene,camera,main,materials) {
  const watch=cameras(camera,main.about.sun);
  const send=sendFleet(scene,main);
  const foil=['Deposited aluminium','Splice foil'].map(name=>materials[name].uniforms);
  const motion=[];
  for(const [name,spec] of Object.entries(main.about.layout)) {
    const body=scene.getObjectByName(name);
    if(spec.squadron)continue;
    if(name.startsWith('Quadrant')||name==='Edge tapes and joined strips'||
      name==='Crimped borders'||name==='Cold-welded repairs'||name==='Four lenticular booms'||
      name==='Flanges and bearings'||name==='Post, pivots and corner cleats'||name==='Telltales'){
      motion.push((time,launch)=>{
        const span=.038+.962*fade(launch-.1,launch+3.25,time);
        body.scale.x=span;
        body.scale.z=span;
      });
    }
  }
  const passing=neighbours(scene,main,materials);
  return frame=>{
    const launch=frame.cues.launch??327.83;
    const elapsed=frame.time-launch;
    for(const uniforms of foil){
      uniforms.leaving.value=1-fade(336.68,337.44,frame.time);
      uniforms.catchLight.value=Math.exp(-30*elapsed*elapsed);
    }
    materials['Carbon composite'].userData.hem.value=fade(336.53,337.015,frame.time)*(1-fade(337.14,337.57,frame.time));
    send(elapsed);
    for(const move of motion)move(frame.time,launch);
    passing(frame.time,launch);
    watch(frame);
  };
}
