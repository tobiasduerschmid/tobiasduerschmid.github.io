// The full hall and the deserted one use the same engraved landing and lens.
// The two camera paths share an exact mark, seven seconds into the reprise.
import {dolly,fade,track} from './film-architect-camera.mjs';
import {swimAway} from './film-company-motion.mjs';
import {bearer} from './film-lamp-passage.mjs';
import {leaving} from './film-leaving.mjs';
import {markFor} from './film-blocking.mjs';

function familyJourney({crowd,family:{group,pair},cast:{friends}}){
  const school=swimAway(crowd);
  const original=group.quaternion.clone();
  const start=friends.map(v=>v.root.position.clone());
  const move=track([
    [229.25,4.24,3.02,5.15],[235.12,4.03,3.38,4.84],[240,3.90,3.26,4.73],
    [243.47,3.84,3.13,4.46],[246.33,3.09,3.35,3.68],[248.21,2.42,2.43,2.72],
    [250.48,1.34,.67,1.95],[252,.93,-1.03,1.26]
  ]);
  return time=>{
    school(time);
    const away=fade(243.77,247.58,time);
    pair.pose(2.75+.45*(time-240),{lamps:.48});
    group.position.set(...move(time));
    group.quaternion.copy(original);
    group.rotateZ(.067*Math.sin(time-240)+.57*away);
    group.rotateX(.067*Math.sin(.9*(time-240))-.52*away);
    group.visible=time<251.87;
    friends.forEach((child,i)=>{
      const depart=fade(241.17+i*.54,247.39+i*.33,time);
      // The smaller swimmer cups both wings toward the destination.
      // This keeps the inner trailing edge clear on the last downstroke.
      const look=.63+(i?0:.08*fade(242.08,245.11,time));
      child.swim(23*.18+25+40*i+.61*(time-240),{left:.13,right:.46,look,
        energy:.19+.37*depart,spread:.19+.26*depart});
      const p=child.root.position.copy(start[i]);
      // As the current narrows, let the larger swimmer lead. The child
      // holds back a little, clear of the trailing edge of the wing.
      p.x*=1-.53*depart;
      p.z-=(i?3.74:3.28)*depart;
      p.y+=.12*Math.sin(.87*time+i)-3.21*depart;
      child.root.visible=depart<1;
    });
  };
}
function sharedMark(seat,t) {
  const {eye,aim,lens}=seat;
  return [t,eye,aim,lens.fov,0,lens.aperture,lens.focus];
}
function parting(camera,seat){
  return dolly(camera,[
    sharedMark(seat,229.25),
    [231.38,[1.06,6.04,16.2],[-.43,3.31,6.41],42.68,-.41,.094,7.16],
    [234.77,[-1.13,4.78,13.71],[-1.64,3.45,9.38],40.72,-1.21,.131,4.06],
    [236.56,[-2.06,4.27,13.02],[-1.69,3.38,9.89],38.53,-.63,.10,3.27],
    [238.23,[-1.71,4.38,13.18],[-1.42,3.61,9.83],39.61,-.45,.115,3.38],
    sharedMark(seat,241.81),
    [244.43,[1.77,6.53,15.79],[.04,3.11,5.48],44,.72,.105,8.96],
    [247.11,[1.59,6.28,12.14],[-.84,2.74,4.12],46.25,1.51,.095,7.18],
    [249.48,[.96,5.32,8.79],[-1.6,2.72,3.59],48.15,1.38,.081,5.23],
    [251.55,[-.44,4.26,5.26],[-2.46,1.84,1.18],53.41,-.83,.048,4.12],
    [252.88,[-1.14,3.02,2.77],[-2.8,1.32,.12],59.72,-2.6,.039,3.1],
    [254.22,[-1.87,1.644,.68],[-2.3,.24,-1.73],65.9,-3.1,0,2.52]
  ]);
}
function collect(camera,seat){
  return dolly(camera,[
    [270.75,[-4.57,10.24,12.58],[.98,1.91,-.34],48,1.2,.085,12.9],
    [274.21,[-2.43,8.3,13.74],[.56,2.16,1.32],47.42,.77,.085,11.66],
    [276.81,[.21,6.91,15.73],[-.28,2.9,4.69],44.28,.2,.088,8.41],
    sharedMark(seat,278),sharedMark(seat,285),
    [287.41,[-.41,5.78,15.36],[-1.13,3.46,8.62],41.18,-.32,.118,6.26],
    [289.87,[-2.43,4.14,13.75],[-1.56,3.34,9.85],37.86,-.42,.113,3.91],
    [290.91,[-2.36,3.97,13.71],[-1.56,3.58,9.92],38.64,-.28,.105,3.82],
    [292.74,[-.38,4.47,15.21],[-1.51,3.96,9.75],42.42,-.19,.131,4.96],
    [295.82,[.86,5.56,15.42],[1.11,3.62,7.01],44.37,.43,.1,7.02],
    [297.62,[1.19,5.91,16.29],[1.53,3.37,6.06],45.12,.27,.085,8.07],
    [299.52,[1.26,6.04,16.62],[1.26,3.08,5.74],45.63,.16,.075,8.8]
  ]);
}

/** Each entry pushes the heavy layer aside. No foam and no air bubbles. */
function memories(pool,empty){
  const u=pool.material.uniforms;
  const contacts=empty?[[.1,.7,276.36,.056],[-3.47,.81,274.91,.041]]:
    [[-2.87,1.24,252.33,.137],[1.83,2.32,249.21,.081],[6.4,.57,244.71,.076],
     [-7.1,-.31,245.02,.054],[-5.21,-4.16,247.73,.088],[4.88,-6.07,248.16,.076]];
  const offset=empty?285:240;
  for(const [i,[x,z,at,size]] of contacts.entries())u.crossings.value.set([x,z,at-offset,size],i*4);
  return (time,open)=>{
    u.opening.value=open;
    u.brineTime.value=time-offset;
    u.flux.value=open*(.23+.082*Math.sin(.46*(time-240))**2);
    u.remnant.value=empty?fade(279.77,284.8,time)*(1-fade(292.82,297.62,time)):0;
    u.sheen.value=.8-.11*open;
  };
}

export async function shoreScene(tools,empty){
  const marks=await markFor(empty?'26':'22');
  const set=await leaving({...tools,marks,motion:true},empty);
  const {camera,bank,scene}=set;
  const {pool,rim,mirror,world,seat,sconces,glow,cast}=bank;
  const wave=memories(pool,empty);
  const crowd=empty?null:familyJourney(bank);
  const lamp=bearer(bank,empty);
  const path=(empty?collect:parting)(camera,seat);
  const relight=scene.children.filter(o=>o.isLight&&o!==glow).map(o=>[o,o.intensity]);
  return {...set,update({time}){
    path(time);
    const open=empty?1-fade(273.24,276.36,time):1;
    lamp(time);crowd?.(time);
    if(empty){
      cast.figure.root.visible=time>=278&&time<298.52;
      for(const [light,power] of relight)light.intensity=power*(1+open*2.76);
      sconces.illuminate(.014+.13*open);
    }
    wave(time,open);
    if(open>0)world.draw(camera,time);
    mirror.draw(camera,[pool,rim]);
  }};
}
