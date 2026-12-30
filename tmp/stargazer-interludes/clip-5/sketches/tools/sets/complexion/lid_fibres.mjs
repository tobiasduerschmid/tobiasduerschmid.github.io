// Materialise the same curves the player grows on these specific eyelids.
import {readFileSync} from 'node:fs';
import {follicles,strandShape} from '../../../js/crew/cilia.mjs';

const {key,rings,points}=JSON.parse(readFileSync(0,'utf8'));
const result=follicles(key,rings,points,true).map(strand=>{
  const {a,b,t,thickness,hinge}=strand;
  const arc=strandShape(strand,6).map(({x,y,z})=>[x,-z,y]);
  return {a,b,t,thickness,hinge,arc};
});
process.stdout.write(JSON.stringify(result));
