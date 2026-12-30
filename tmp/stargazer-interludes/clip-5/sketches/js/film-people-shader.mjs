// What film-people.mjs changes in the skin of a school, so that everybody in it
// has a head, two wings and a pair of arms of its own.

/** Text of a shader with FROM replaced. If the skin is rewritten, this has to be looked at again. */
export function replaced(text,from,to) {
  if(!text.includes(from))throw Error('The skin of the builders has changed. A crowd looks for: '+from);
  return text.replaceAll(from,to);
}
export const seams={
  cradle:'const vec4 cradle = vec4(0.);',
  child:'const float child = 0.;',
  breath:'#ifndef USE_INSTANCING',
  bones:'uniform mat4 bonesOf[50];',
  limb:'mat4 m = bonesOf[b.x]*held.x + bonesOf[b.y]*held.y + bonesOf[b.z]*held.z + bonesOf[b.w]*held.w;',
  attributes:'attribute float wake; attribute vec4 ownOf, scarOf, bodyOf;',
  scar:'vScar = scarOf;',
  notches:'attribute vec4 swimOf, buildOf, nicksOf;',
  notched:'#define nicks nicksOf',
  tips:'const float LIFTED = 0.;'
};
/** Finds the place where the skin gives a school a face without feelings and a single one its uniforms: { whole, single }. */
export function faceOf(text) {
  const from=text.search(/#ifdef USE_INSTANCING\s+const vec4 faceGaze/);
  if(from<0)throw Error('The skin of the builders has changed. A crowd looks for the uniforms of the face.');
  // Other conditions may stand inside. Count them, to find the #else and the #endif that belong to this one.
  let depth=0, single;
  for(const {0:word,index} of text.slice(from).matchAll(/#(?:ifdef|ifndef|if|else|endif)\b/g)){
    if(word==='#endif'){if(!--depth)return {whole:text.slice(from,from+index+word.length),single:text.slice(single,from+index)};}
    else if(word==='#else'){if(depth===1)single=from+index+word.length;}
    else depth++;
  }
  throw Error('The skin of the builders has changed. The uniforms of the face have no end.');
}
// What grows and fades with a feeling. All other uniforms of a face are the same for everybody in a batch.
const felt=['faceLids','faceMore','faceMood','faceMouth'];
/** A batch shares one feeling. How strongly each one has it by now, and where its head is, are its own: feelOf = turn, lift, tilt, strength. */
function feeling(text) {
  const {whole,single}=faceOf(text);
  const lines=[...single.matchAll(/uniform (\w+) ([^;]+);/g)].flatMap(([,type,names])=>names.split(',').map(name=>[type,name.trim()]));
  return text.replace(whole,'attribute vec4 feelOf;\n'+lines.map(([type,name])=>
    name==='faceHead'?'#define faceHead feelOf.xyz':name==='faceGaze'?'#define faceGaze vec4(0.)'
      :felt.includes(name)?`uniform ${type} crowd_${name};\n#define ${name} (crowd_${name}*feelOf.w)`:`uniform ${type} ${name};`).join('\n')+'\n');
}
export function individual(vertex,{young,skin}) {
  let text=replaced(vertex,seams.cradle,'attribute vec4 mindOf;\n  #define cradle mindOf');
  text=feeling(text);
  // The room of two old notches in the wings goes to the head and its feeling. There are only sixteen attributes.
  text=replaced(text,seams.notches,'attribute vec4 swimOf, buildOf;');
  text=replaced(text,seams.notched,'const vec4 nicks = vec4(0.);');
  text=replaced(text,seams.tips,'#define LIFTED faceMood.w');
  if(young)text=replaced(text,seams.child,'const float child = 1.;');
  text=replaced(text,seams.breath,'#if 1');
  text=replaced(text,seams.bones,seams.bones+'\nuniform mat4 gestureOf[50]; attribute float gestureShare;');
  text=replaced(text,seams.limb,seams.limb+`
      if(gestureShare>0.)m=m*(1.-gestureShare)+gestureShare*(gestureOf[b.x]*held.x+gestureOf[b.y]*held.y+gestureOf[b.z]*held.z+gestureOf[b.w]*held.w);`);
  if(!skin)return text;
  // The place of an old scar comes from the number of its owner instead.
  text=replaced(text,seams.attributes,'const float wake = -1.; attribute vec4 ownOf, bodyOf;');
  return replaced(text,seams.scar,`{
          vec3 lot = fract(sin(bodyOf.w*vec3(12.99,41.37,7.31))*vec3(4375.8,2917.3,6151.7));
          vScar = vec4((lot.x < .5 ? -1. : 1.)*(.31+.28*lot.y), -.12+.28*lot.z, cos(6.28*lot.x), sin(6.28*lot.x));
        }`);
}
