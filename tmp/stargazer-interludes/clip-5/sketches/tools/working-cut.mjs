// Assemble a complete screening copy without changing a frame of the locked edit.
// Keep the production performances where they're ready and use the animatic elsewhere.
import {readFileSync,writeFileSync} from 'node:fs';
import {timelineOf} from '../js/clip5-script.mjs';

const file=name=>new URL('../assets/clip5/'+name+'.json',import.meta.url);
const load=name=>JSON.parse(readFileSync(file(name)));
const production=load('film-2');
const studies=load('film-1');
const rough=load('draft-4e');
const assembled=new Set([1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61,62,63,64,65,66,67,68,69,70,71,72,73,74,75,76]);
const rehearsals=new Set([]);
const script={...production,title:'The Last Plate · Working cut',
  about:'This screening combines the new 3D scenes, camera rehearsals and the remaining rough shots. The full dialogue and score play throughout.',
  cover:'three children',
  shots:production.shots.map((shot,i)=>{
    if(assembled.has(shot.number))return shot;
    if(rehearsals.has(shot.number))return {...shot,scene:'review-'+studies.shots[i].scene};
    return {...rough.shots[i],number:shot.number};
  })
};
const board=load('draft-4e-board');
const locked=timelineOf(production,board), actual=timelineOf(script,board);
if(actual.problems.length||actual.scenes.length!==76||actual.length!==locked.length||!actual.recorded
  ||actual.scenes.some((s,i)=>s.from!==locked.scenes[i].from||s.duration!==locked.scenes[i].duration))
  throw Error('Working edit differs from the locked film '+JSON.stringify(actual.problems));
writeFileSync(file('working'),JSON.stringify(script,null,2)+'\n');
console.log(actual.scenes.length,actual.length,actual.recorded,actual.sound);
