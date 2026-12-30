// A production can supply one folder for everything, or point a new
// dialogue bank at a common wardrobe and groom collection. Values are URLs.
export function library(base,{faces='faces/',groom='groom/',costumes='costumes/'}={}){
  const directory=(path,parent)=>new URL(String(path).replace(/\/?$/,'/'),parent);
  const root=directory(base,import.meta.url);
  const heads=directory(faces,root);
  const hair=directory(groom,root);
  const dress=directory(costumes,root);
  return Object.freeze({
    face:file=>new URL(file,heads).href,
    groom:(key,master)=>new URL(key+(master?'':'-live'),hair).href,
    costume:(key,seated)=>new URL((seated?'seated/':'')+key,dress).href,
    motion:name=>new URL('seated/'+name,dress).href,
    fabric:new URL('twill.png',dress).href
  });
}

export const defaultLibrary=library('../../assets/clip5/');
