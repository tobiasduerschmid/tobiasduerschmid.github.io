// Resolve the same three.js and set modules the studio serves under /three
// and /js. Keep this URL adapter inside the offline production commands.
import {registerHooks} from 'node:module';
import {existsSync} from 'node:fs';
const roots={
  '/three/':['../../../../borrowed/clip-4/node_modules/three/build/'],
  '/js/':['../../../js/','../../../../borrowed/clip-4/js/','../../../../../../../js/']
};
registerHooks({resolve(path,context,next){
  for(const [prefix,dirs] of Object.entries(roots)){
    if(!path.startsWith(prefix))continue;
    for(const directory of dirs){
      const url=new URL(directory+path.slice(prefix.length),import.meta.url);
      if(existsSync(url))return {url:url.href,shortCircuit:true};
    }
  }
  return next(path,context);
}});
