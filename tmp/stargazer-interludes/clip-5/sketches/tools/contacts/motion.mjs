import {union} from './surface.mjs';
import {examine} from './contacts.mjs';

// An exact touch on an output frame needs both the arriving and
// departing velocities. Keep two unlinked poses, with a hard boundary
// at a cut, a change of topology or a gap in visibility.
function link(now,then,earlier){
  if (!then || now.shape!==then.shape) return {...now,entered:true};
  const before=earlier?.shape===then.shape?earlier.xyz:null;
  if(now.xyz===then.xyz&&before===then.xyz)return now;
  if(now.xyz.length!==then.xyz.length||before&&before.length!==then.xyz.length)throw Error('Topology changed during a sweep');
  return {...now,id:Symbol(),before,previous:then.xyz,previousBox:then.box,extent:union(now.box,then.box)};
}

function alongPath(item,previous,earlier){
  if(!previous) return item.resolve ?
    {key:item.key,extent:item.extent,resolve:()=>link(item.resolve(),null)}:link(item,null);
  if(!item.resolve) return link(item,previous,earlier);
  if(item.fixed&&item.fixed===previous.fixed&&item.fixed===earlier?.fixed)return item;
  // Delay allocating transformed vertices until a swept limb can reach.
  let record;
  return {
    key:item.key,extent:union(item.extent,previous.extent),
    resolve:()=>record??=link(item.resolve(),previous.resolve(),earlier?.resolve())
  };
}

// A second lens can still see the departing cast through water or a
// window. Track each world separately, even when both cameras share
// a draw, and forget any world absent from a frame.
export function exposedScenes(swept=true){
  const visible=new Set();
  let previous=new Map();
  return {
    render(scene){if(scene?.isScene)visible.add(scene);},
    frame(primary){
      visible.add(primary);
      const current=new Map();
      for(const scene of visible)
        current.set(scene,swept?(previous.get(scene)??motion()):null);
      visible.clear();
      previous=current;
      return current;
    }
  };
}

export function motion(){
  let last=new Map(),before=new Map();
  return {
    reset(){last.clear();before.clear();},
    includes(keys){return keys.every(key=>last.has(key));},
    sample(skins,obstacles){
      const next=new Map();
      function track(item) {
        const key=item.key??item.label;
        if(key==null||next.has(key))throw Error('Missing or duplicate contact identity '+key);
        next.set(key,item);
        return alongPath(item,last.get(key),before.get(key));
      }
      const result=examine(skins.map(track),obstacles.map(track));
      before=last;
      last=next;
      return result;
    }
  };
}
