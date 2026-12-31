// Reuse exposures between the film strip on the ship and the astronomer's three plates.
import { fileRoot } from './file-root.mjs';
import { bitmap, masterPicture } from './assets.mjs';
const archive=new Map();
async function expose(name){
  // The wall's layout belongs to the edit. Older master caches hold a different contact sheet.
  const master=name==='small' ? undefined : masterPicture(name);
  const texture=await bitmap(master ?? (fileRoot + 'photos/')+name+'.jpg',{color:true});
  texture.anisotropy=master ? 16 : 4;
  return texture;
}
export function album(...names){
  return Promise.all(names.map(requested=>{
    // The recorder never cuts to either of the lighter versions of the reef.
    const name=masterPicture(requested) && ['reef-0','reef-1'].includes(requested) ? 'reef' : requested;
    if(!archive.has(name)) archive.set(name,expose(name));
    return archive.get(name);
  }));
}
