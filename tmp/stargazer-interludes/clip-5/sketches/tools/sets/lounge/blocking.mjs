// Sample the actual stage for Blender and for off-camera articulation checks.
// Use node --import ./modules.mjs blocking.mjs from this directory.
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import * as T from '/three/three.module.js';
import {timelineOf} from '/js/clip5-script.mjs';
import {casting,resetSeats,stationAt,direction} from '/js/film-dialogue.mjs';
import {torsoSampler} from '/js/film-spine.mjs';
import {serviceLoop} from '/js/film-service-loop.mjs';
import {coverage,pullback} from '/js/film-lounge-camera.mjs';
import {fade,clamp} from '/js/film-architect-camera.mjs';
import {readingZoom} from '/js/ember/reading.mjs';

const root=new URL('../../../assets/clip5/',import.meta.url);
const read=path=>JSON.parse(readFileSync(new URL(path,root),'utf8'));
const seats='costumes/seated/';
function motion(key){
  const path=seats+key;
  const bytes=readFileSync(new URL(path+'.bin',root));
  return [read(path+'.json'),bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)];
}

export function readingEdit(scriptName='film-ember-dialogue-v3'){
  const script=read(scriptName+'.json');
  const board=read(script.lines.replace('/assets/clip5/',''));
  const {scenes,problems}=timelineOf(script,board);
  if(problems.length)throw Error(problems.join('\n'));
  const room=scenes.filter(s=>/^(?:ember-)?film-(?:saloon|opening)$/.test(s.scene));
  if(!room.length)throw Error('No reading room in '+scriptName);
  if(!/^\/assets\/clip5\/[\w.-]+\.m4a$/.test(script.sound))throw Error('Missing film mix');
  return {scenes:room,sound:script.sound,scriptName};
}

export function conversations(scriptName){
  return readingEdit(scriptName).scenes;
}

function proxy(key){
  const anatomy=read('faces/'+key+'.json');
  const {seating}=read(seats+key+'.json');
  const root=new T.Group(),station=new T.Group();
  root.position.fromArray(seating.origin);
  station.add(root);
  stationAt(station,key);
  const eyeCenter=new T.Vector3(...anatomy.eyes[0]).lerp(new T.Vector3(...anatomy.eyes[1]),.5);
  const torso=torsoSampler(...motion(key+'-hands'));
  return {root,station,anatomy,eyeCenter,seating,clothes:{userData:{torso}},
    update(pose){this.pose=pose;}};
}

export function blocking(){
  const lamp=new T.Group(),bulb=new T.Group(),at=new T.Vector3(.186,1.227,.195);
  lamp.add(bulb);
  bulb.position.set(0,.244,0);
  const camera=new T.PerspectiveCamera(40,16/9,.015,85);
  const actors=Object.fromEntries(Object.values(casting).map(key=>[key,proxy(key)]));
  const loop=serviceLoop(...motion('carry'),actors.sophia.root);
  const {act,targets}=direction(actors,read('faces/dialogue.json'),at,loop);
  const frameLens=coverage(camera,targets),front=new T.Vector3(.689,1.326,.246);
  return {actors,targets,camera,loop,lamp,at,pose(shot,time){
    const seconds=time-shot.from;
    const frame={...shot,time,seconds,progress:clamp(seconds/shot.duration)};
    resetSeats(actors,time);
    lamp.position.set(.186,.983,.195);
    lamp.quaternion.identity();
    if(shot.number===75)loop.place(frame.seconds,lamp);
    else loop.reset();
    bulb.getWorldPosition(at);
    act(time);
    if(shot.number===1)pullback(camera,front,fade(shot.cues.back,9.98,time));
    else frameLens(frame);
    if(shot.number===75)loop.camera(camera);
    camera.zoom=shot.scene.startsWith('ember-')?readingZoom(frame):1;
    camera.updateProjectionMatrix();
    return frame;
  }};
}

export function* frames(shots,fps=24){
  for(const shot of shots){
    for(let f=Math.ceil(shot.from*fps);f<(shot.from+shot.duration)*fps;f++){
      yield {shot,f,time:f/fps};
    }
  }
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  const stage=blocking(),clips=conversations();
  const keys=Object.keys(stage.actors);
  const lines=[['shot','time','key','yaw','nod','lean','eyeYaw','eyeNod','blink','convergence']];
  for(const {shot,time} of frames(clips)){
    stage.pose(shot,time);
    for(const key of keys){
      const {pose}=stage.actors[key];
      lines.push([shot.number,time.toFixed(8),key,...lines[0].slice(3).map(k=>pose[k].toFixed(6))]);
    }
  }
  const out=process.argv[2]??fileURLToPath(new URL('../../../../study/keylight/contact/poses.csv',import.meta.url));
  writeFileSync(out,lines.map(row=>row.join(',')).join('\n')+'\n');
  console.log(clips.length,'shots',keys.length,'cast',(lines.length-1)/keys.length,'frames in',out);
}
