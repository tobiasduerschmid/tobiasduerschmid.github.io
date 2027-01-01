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
  // Round 2: lids, folds, lips and jaw as painted (film/crew-check/form2/sculpt.py). `lids` takes the moves of the rims
  // and folds back while the eye shuts, so that both rims still meet on the seam they were solved for.
  // `new` is the part of the correction made after the hair was grown: hair on the face goes along with it.
  if(layer.lids){
    const [at,back]=await Promise.all(layer.lids.map(async file=>(await fetch(assets.face(file))).arrayBuffer()));
    meta.shapes['blink.restLids']=[new Uint16Array(at),new Int16Array(back)];
  }
  // The red of the lips reaches the border that was traced, corners included (third number of `tint`).
  if(layer.lips){
    const red=new Float32Array(await (await fetch(assets.face(layer.lips))).arrayBuffer()),tint=new Float32Array(buf,...meta.tint);
    for(let i=0;i<red.length;i++)tint[4*i+2]=red[i];
  }
  if(layer.new)meta.sinceHair=new Float32Array(await (await fetch(assets.face(layer.new))).arrayBuffer());
  // `hair` is the part made after the latest hair (round 3): hair may lie on the shape before it, before `new`, or on the shape as it is.
  if(layer.hair)meta.sinceStrands=new Float32Array(await (await fetch(assets.face(layer.hair))).arrayBuffer());
  meta.eyes=layer.eyes;
  meta.joints=layer.joints;
  meta.samples={...meta.samples,...layer.samples};
  return true;
}
