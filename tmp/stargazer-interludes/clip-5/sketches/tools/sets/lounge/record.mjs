// Emit deterministic film-time tracks for Blender, using the same world
// positions, acting, convergence, shot sizes and lenses as a production frame.
// Run from this directory with: node --import ./modules.mjs record.mjs OUTPUT
import {writeFileSync,mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve,join} from 'node:path';
import * as T from '/three/three.module.js';
import {stationAt} from '/js/film-dialogue.mjs';
import {chairSlide} from '/js/film-seat-rail.mjs';
import {readingLight} from '/js/ember/reading.mjs';
import {readingHour} from '/js/film-cabin-light.mjs';
import {blocking,readingEdit,frames} from './blocking.mjs';

function illumination(){
  const light={};
  readingHour(light);
  return light;
}

function stageData(frame,cast){
  const {camera,lamp,loop}=cast;
  const levels=frame.scene.startsWith('ember-')?readingLight(frame):null;
  const star=frame.number===75?loop.mark[16]:1;
  const slide=frame.number===75?chairSlide(frame.seconds):[0,0,0];
  return {lens:[...camera.position,...camera.quaternion,camera.getEffectiveFOV(),
                camera.userData.aperture,camera.userData.focus],
    lamp:[...lamp.position,...lamp.quaternion],slide,
    lampGain:levels?.lampGain??1,blueGain:star*(levels?.blueGain??1),ambientGain:levels?.ambientGain??1};
}

function actorData(actor){
  const {pose,station,root}=actor;
  const mark=root.getWorldPosition(new T.Vector3());
  const origin=[...mark,station.rotation.y];
  const scalar=Object.entries(pose).filter(([,v])=>typeof v==='number');
  return {origin,station:station.position.toArray(),...Object.fromEntries(scalar)};
}

function table(columns,rows){
  const fields=new Map();
  for(const row of rows)for(const [name,v] of Object.entries(row)){
    const width=Array.isArray(v)?v.length:1;
    if(fields.has(name)&&fields.get(name)!==width)throw Error('Variable width in '+name);
    fields.set(name,width);
  }
  const offset=columns.bytes;
  const width=[...fields.values()].reduce((a,b)=>a+b,0);
  const data=new Float32Array(width*rows.length);
  let i=0;
  for(const row of rows){
    for(const [name,n] of fields){
      const v=row[name];
      if(Array.isArray(v))data.set(v,i);
      else data[i]=v??0;
      i+=n;
    }
  }
  if(!data.every(Number.isFinite))throw Error('Invalid sample in '+[...fields.keys()].join(','));
  columns.chunks.push(Buffer.from(data.buffer));
  columns.bytes+=data.byteLength;
  return {offset,width,fields:[...fields.entries()]};
}

export function record(directory,edit=readingEdit(),fps=24){
  const {scenes,scriptName,sound}=edit;
  const cast=blocking(),guest=new T.Group();
  stationAt(guest,'guest');
  const roles=Object.keys(cast.actors);
  const tracks=Object.fromEntries(['stage',...roles].map(key=>[key,[]]));
  const shots=[];
  let clip,prior=-1;
  for(const {shot,f,time} of frames(scenes,fps)){
    if(f<=prior)throw Error('Duplicate or reversed film frame '+f);
    prior=f;
    const frame=cast.pose(shot,time);
    if(clip?.number!==shot.number){
      const {number,from,duration,view,person,later}=shot;
      clip={number,from,duration,view,person,later:!!later,first:f,start:tracks.stage.length};
      shots.push(clip);
    }
    clip.last=f;
    tracks.stage.push({frame:f,...stageData(frame,cast)});
    for(const key of roles)tracks[key].push(actorData(cast.actors[key]));
  }
  const columns={bytes:0,chunks:[]};
  const tables=Object.fromEntries(Object.entries(tracks).map(([k,v])=>[k,table(columns,v)]));
  const result={fps,scriptName,sound,count:tracks.stage.length,shots,roles,guest:[...guest.position,guest.rotation.y],
    lamps:illumination(),tables};
  mkdirSync(directory,{recursive:true});
  writeFileSync(join(directory,'movement.bin'),Buffer.concat(columns.chunks));
  writeFileSync(join(directory,'movement.json'),JSON.stringify(result));
  return result;
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  if(!process.argv[2])throw Error('Supply a working directory for the Blender animation tracks');
  const {count,roles,shots}=record(resolve(process.argv[2]),readingEdit(process.argv[3]));
  console.log(roles.length,'actors',count,'frames',shots.length,'lenses');
}
