// The probe's lamp sweeps with its own lens. It finds the table first,
// overshoots the garden, then reverses and opens out in the silent field.
import { moteField } from './film-forms.mjs';
import { world,travel,interpolate } from './film-garden-camera.mjs';
import { scatterLight } from './film-garden-lanterns.mjs';
import { gardenBed } from './film-garden-roots.mjs';

function throughDust(root,lamp){
  const mote=moteField({parent:root,centre:world([-2,6.04,-13.1]),extent:[31,17,41],
    count:49200,grain:.0052,seed:871,light:()=>[.79,.89,1.03]});
  scatterLight(mote,[lamp]);
}

// The lamp marks run in the same metre grid and clock as the camera marks.
// Position, point of interest, half angle, intensity.
function search(lamp,t,keys){
  const values=interpolate(keys,t);
  lamp.position.fromArray(world(values.slice(0,3)));
  lamp.target.position.fromArray(world(values.slice(3,6)));
  lamp.angle=values[6];
  lamp.intensity=values[7];
  lamp.shadow.needsUpdate=true;
}

function houses(camera,lamp,{seconds:t,duration:end}){
  travel(camera,t,[
    [0,[-17.73,16.81,-11.63],[-22.22,16.17,-30.3],47.6,.29,-.015],
    [2.6,[-13.78,15.14,-15.91],[-20.67,14.42,-29.74],44.2,.28,-.009],
    [end,[-11.97,13.03,-20.73],[-19.64,12.12,-29.88],42.9,.25,.011]
  ],[2.44,.85,-1.47]);
  search(lamp,t,[
    [0,-18.74,17.87,-12.46,-23.46,17.72,-30.1,.51,2938],
    [1.4,-16.41,16.74,-14.82,-21.33,17.14,-28.7,.51,2842],
    [3.41,-14.67,15.63,-17.99,-20.95,13.12,-29.1,.506,1936],
    [end,-13.14,14.49,-21.47,-18.96,11.79,-29.59,.49,1184]
  ]);
}

function table(camera,lamp,{seconds:t,duration:end}){
  // The inlaid arcs lead from the nearest place to the empty scallop.
  // Let the lens settle on the silt as “dishes” is spoken.
  travel(camera,t,[
    [0,[5.85,3.21,-8.94],[1.76,.85,-12.6],39.8,.35,-.017],
    [1.35,[4.63,2.83,-9.69],[1.02,.83,-12.46],37.9,.39,-.015],
    [2.47,[3.63,2.49,-10.21],[.32,.76,-12.36],35.4,.42,-.011,4.047],
    [end,[1.14,2.14,-10.48],[-1.85,.78,-12.61],37.9,.38,-.005]
  ],[1.71,.83,-.286]);
  search(lamp,t,[
    [0,5.95,4.32,-9.81,1.82,.76,-12.59,.352,118],
    [1.35,4.72,4.04,-10.34,1.03,.74,-12.51,.342,99],
    [2.47,3.68,3.84,-10.73,.24,.72,-12.47,.351,83],
    [end,1.28,3.64,-10.9,-2.28,.76,-12.65,.418,60]
  ]);
}

function returnToFlowers(camera,lamp,frame){
  const {seconds:t,duration:end}=frame;
  const turn=frame.cues.back-frame.from;
  travel(camera,t,[
    [0,[-6.21,2.37,3.85],[-.32,1.51,-5.91],44.23,.29,.023],
    [turn,[-.65,2.14,3.89],[5.2,1.42,-5.6],44.83,.29,.018],
    [turn+1.22,[1.25,2.08,3.78],[3.47,.61,-4.89],45.1,.27,-.016],
    [turn+2.6,[1.79,2.36,3.34],[.66,.21,-3.44],45.79,.24,-.02],
    [9.241,[2.08,3.6,3.29],[-.05,0,-3.98],48.4,.226,0,5.47],
    [end,[1.19,4.41,3.13],[-.62,.023,-5.4],49.5,.232,.004,7.11]
  ],[-4.92,-.89,.31]);
  search(lamp,t,[
    [0,-5.61,3.32,4.14,3.5,.31,-11.76,.26,279],
    [turn,.12,3.18,4.26,9.76,.46,-9.14,.226,204],
    [turn+.83,.98,3.35,4.19,8.16,.48,-9.38,.26,167],
    [turn+2.95,-.85,3.66,4.32,1.19,.44,-5.92,.468,147],
    [9.241,-1.7,4.7,4.64,1.3,.7,-6.8,.628,292],
    [end,-2.31,5.63,4.5,1.68,.53,-9.31,.675,364]
  ]);
}

export function probe(set,field=returnToFlowers){
  const ground=gardenBed(set.root);
  for(const part of set.root.children)if(part.material?.name==='Moon silk')ground.plant(part);
  const takes={63:houses,64:table,66:field};
  const [lamp]=set.lamps;
  lamp.shadow.radius=3.23;
  lamp.shadow.intensity=.79;
  lamp.distance=86;
  lamp.shadow.camera.far=86;
  // The glass is cold. What remains is a trace of ochre in the tarnish.
  set.root.getObjectByName('Garden | Dark').material.color.setRGB(.17,.28,.49);
  throughDust(set.root,lamp);
  return (frame,camera)=>{
    ground.show(66);
    takes[frame.number](camera,lamp,frame,search);
  };
}
