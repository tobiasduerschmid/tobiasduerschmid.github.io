// Two visits to the same garden and a look straight up at the counting star.
import * as T from '/three/three.module.js';
import { put } from './film-forms.mjs';
import { guests } from './film-garden-guests.mjs';
import { lanterns } from './film-garden-lanterns.mjs';
import { orchard } from './film-garden-bloom.mjs';
import { daySetting,dayBed,feastBed,portraits } from './film-garden-season.mjs';
import { intervalMarks } from './film-garden-count.mjs';
import { travel, ease } from './film-garden-camera.mjs';

function arrival(camera,frame){
  const {seconds:t,duration:end,cues,from}=frame;
  // Focus begins on the gardener who lifts the stem and ends on the anthers on the near face of the two blossoms.
  const seven=cues.seven-from, eleven=cues.eleven-from;
  travel(camera,t,[
    [0,[-8.72,5.51,9.42],[-1.4,2.42,-5.26],43.6,.23,-.035,10.6],
    // Near enough to read the worry in the face over the bent stem.
    [4.9,[-3.35,2.62,6.95],[-1.18,1.02,1.62],38.,.28,-.012,5.1],
    [6.7,[-2.75,2.55,6.75],[-.92,1.0,1.9],38.6,.29,-.009,5.],
    [9.21,[-1.73,2.56,6.45],[-.25,.96,2.85],40.3,.32,-.006],
    [seven-.26,[-.58,1.59,5.68],[-.372,.986,3.423],36.7,.47,.004,2.279],
    [seven+1.92,[-.21,1.56,5.41],[-.421,.938,3.45],34.4,.53,.009,1.951],
    [eleven+.29,[.29,1.55,5.38],[.297,.977,3.342],34.2,.51,.001,2.099],
    [end,[.97,1.72,5.67],[.065,.955,3.34],37.1,.446,-.004,2.484]
  ],[-.55,.29,.33]);
}

function heavens(camera,frame){
  // Begin with the same bloom, then one even move up past the towers to the place where the star breaks through the waves.
  travel(camera,frame.seconds,[
    [0,[-.44,1.07,4.77],[-.49,.956,3.41],35.21,.28,-.015,1.245],
    [.55,[-.40,1.19,4.62],[-.50,1.12,3.27],36.2,.26,-.018,1.12],
    [1.15,[-.21,1.72,4.24],[-.92,3.05,1.36],39.4,.14,-.022,8.],
    [1.75,[.02,2.86,3.86],[-3.0,8.1,-4.4],43.2,.08,-.022,40.],
    [2.45,[.18,4.21,3.55],[-6.05,15.3,-11.9],46.4,.045,-.016,75.],
    [frame.duration,[.262,5.33,3.34],[-7.04,20.4,-15.5],47.2,.038,-.010,85.]
  ],[.457,.19,.111]);
}

function lastMeal(camera,frame){
  const {seconds:t,cues:c,from:a}=frame;
  travel(camera,t,[
    [0,[3.19,1.57,3.65],[.38,.47,-2.09],42.1,.31,-.012],
    [4.11,[4.04,2.54,3.41],[.63,.65,-3.77],43.1,.36,-.013],
    [c.lights-a,[4.817,3.41,3.55],[.49,1.74,-5.61],43.6,.28,-.007],
    [11.8,[4.74,4.11,3.70],[.48,2.31,-7.04],44.4,.31,0.,10.14],
    [c.back-a,[3.64,3.91,2.93],[.12,2.714,-5.52],43.1,.33,.007],
    [c.up-a,[1.89,3.28,1.12],[.34,3.37,-4.29],40.5,.34,.009],
    [27.32,[1.08,2.84,.62],[.82,4.68,-5.94],42.3,.29,.012],
    [c.leaves-a,[.55,2.19,.24],[.78,5.14,-7.12],44.5,.21,.018],
    [c.stops-a,[.089,2.37,-.37],[.26,3.72,-8.35],44.7,.25,.023]
  ],[-2.57,-.719,.71]);
}

// Both versions of the meal lead into the same tracking shot. As he swims
// clear of the garden, measure the eye and aim from his moving shoulders.
function follow(approach){
  const previous=new T.PerspectiveCamera();
  return (camera,frame,shoulders)=>{
    const {time,cues:{up,leaves,stops}}=frame;
    const lock=ease(up+1.31,up+5.91,time);
    if(!lock)return approach(camera,frame);
    const offset=point=>point.map((x,i)=>x+shoulders.getComponent(i));
    const marks=[
      [up+1.31,[1.28,-.81,4.82],[.19,.13,-.21],41.3,.32,.01],
      [up+5.91,[.26,-1.78,4.64],[.17,.13,-.12],42.6,.26,.016],
      [leaves,[-1.17,-1.42,4.15],[.28,.324,-.23],42.8,.25,-.009],
      [leaves+3.18,[-2.19,-.87,3.47],[.34,.438,-.33],41.3,.27,-.021],
      [stops,[-1.94,-.65,2.71],[.278,.503,-.35],39.2,.25,-.018]
    ].map(([at,eye,aim,fov,iris,roll])=>
      [at,offset(eye),offset(aim),fov,iris,roll,Math.hypot(...eye)-.065]);
    travel(camera,time,marks,[-.91,.22,-.69]);
    if(lock===1)return;
    approach(previous,frame);
    camera.position.lerp(previous.position,1-lock);
    camera.quaternion.slerp(previous.quaternion,1-lock);
    camera.fov=T.MathUtils.lerp(previous.fov,camera.fov,lock);
    for(const key of ['aperture','focus']){
      camera.userData[key]=T.MathUtils.lerp(previous.userData[key],camera.userData[key],lock);
    }
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  };
}

export async function crescent(set,library,live,meal=follow(lastMeal)){
  const face=await guests(set.root,live,library), paint=lanterns(set), beds=orchard(set.root,library,live,{coral:daySetting==='wave'});
  const pair=put(set.root,new T.Group());
  pair.name='Garden | Two plants';
  const early=library.specimen(pair,35,'White seven');
  const late=library.specimen(pair,35,'Copper eleven');
  const intervals=intervalMarks(pair,early,late);
  return (frame,camera)=>{
    const {seconds:t,number}=frame;
    const evening=number===44;
    pair.visible=!evening;
    const host=face(frame);
    paint(frame);
    beds(t,evening ? feastBed(frame.opening ?? {elapsed:t-.23,duration:4.95}) : dayBed(frame));
    if(evening){
      meal(camera,frame,host);
      face.focus(camera,frame);
      return;
    }
    const {seven,eleven}=portraits(frame);
    early.pose(t,seven,seven.amount*.16);
    late.pose(t,eleven,eleven.amount*.046);
    if(number===39)heavens(camera,frame);
    else arrival(camera,frame);
    face.focus(camera,frame);
    intervals(frame,camera);
  };
}
