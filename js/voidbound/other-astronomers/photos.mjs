// Reuse exposures between the film strip on the ship and the astronomer's three plates.
import { fileRoot } from './file-root.mjs';
import { bitmap } from './assets.mjs';
const archive=new Map();
async function expose(name){
  const texture=await bitmap((fileRoot + 'photos/')+name+'.jpg',{color:true});
  texture.anisotropy=4;
  return texture;
}
export function album(...names){
  return Promise.all(names.map(name=>{
    if(!archive.has(name)) archive.set(name,expose(name));
    return archive.get(name);
  }));
}
