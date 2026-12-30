// The heads' correction in depth, found from the painted side views (tools/sets/likeness/fit_form.py).
// A layer over the head's files: one move in metres for every point of the rest shape, the eye centres and
// neck joints that go with it, and the cameras of the side paintings beside those of the front and turned one.
// `&form=0` in the address leaves the head as its own files have it, for comparison.

export function wantsForm(){
  return new URLSearchParams(globalThis.location?.search??'').get('form')!=='0';
}

/**
 * Adds the layer to a head that has just been loaded, before anything reads it: `buf`'s rest positions
 * are moved in place and `meta` gets the corrected eyes, joints and view cameras. Without a layer nothing changes.
 */
export async function reform(key,meta,buf,assets){
  if(!wantsForm())return false;
  const listed=await fetch(assets.face(key+'-form.json'));
  if(!listed.ok)return false;
  const layer=await listed.json();
  const moves=new Float32Array(await (await fetch(assets.face(layer.offsets))).arrayBuffer());
  const rest=new Float32Array(buf,...meta.position);
  if(moves.length!==rest.length)throw Error('The form layer of '+key+' does not fit its head');
  for(let i=0;i<rest.length;i++)rest[i]+=moves[i];
  meta.eyes=layer.eyes;
  meta.joints=layer.joints;
  meta.samples={...meta.samples,...layer.samples};
  return true;
}
