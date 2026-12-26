import { createFaceRenderer } from '../face-engine/renderer.mjs';
import { preparePrograms } from '../face-engine/portrait-pass.mjs';
import { actorKey, cast } from './crew-cast.mjs';
import { faces } from './crew-geometry.mjs';
import { crewMasks, soloMask } from './crew-silhouettes.mjs';
import { detailURL, features, prepareCharacterMaps } from './character-material.mjs';
import { constrainedDevice } from './render-budget.mjs';

// The calibration lens is still useful to the artist for measuring a
// landmark in the source portrait. The release lens includes the whole
// swept crown, with space for the most forward lean and raised chin.
// `lifelike` draws the finer face, see createFaceRenderer.
export function createRig(gl, image, isolate=false, compact=false, headroom=0, lifelike=undefined) {
  const { naturalWidth:width=image.width, naturalHeight:height=image.height } = image;
  const masks = width===height ? soloMask : crewMasks;
  return createFaceRenderer(gl,image,{compact,detailURL,features,headroom,lifelike,masks:isolate ? masks : null});
}

export function portraitCamera(gl,image,isolate=false,compact=false,lifelike=undefined) {
  return createRig(gl,image,isolate,compact,48,lifelike);
}

export function createActor(host, onReady) {
  const compact = constrainedDevice();
  const canvas = document.createElement('canvas');
  canvas.className = 'crew-actor';
  canvas.hidden = true;
  canvas.setAttribute('aria-hidden','true');
  host.append(canvas);
  const sheets = new Map();
  const context = {alpha:false,depth:true,antialias:true};
  let gl, unavailable, previous, lastFace;
  canvas.addEventListener('webglcontextlost',event => {
    if (!unavailable) event.preventDefault();
    canvas.hidden = true;
    previous = undefined;
    for (const sheet of sheets.values()) sheet.draw = undefined;
  });
  // A paused stage has no animation loop to notice a restored context
  // or the first complete set of portrait assets.
  function refresh() {
    if (!unavailable) onReady?.();
  }
  canvas.addEventListener('webglcontextrestored',refresh);

  // A portrait sheet owns its own texture, masks and vertex buffers.
  // Keep both on the same context so a late decode cannot replace the
  // face on screen or make us bind the engineer's pixels to Sophia.
  function sheetFor(person) {
    const name = cast[person].sheet ?? 'crew';
    if (!sheets.has(name)) {
      void prepareCharacterMaps(compact);
      const image = new Image();
      const sheet = { image, decoded:false };
      sheets.set(name,sheet);
      image.src = new URL('../../assets/voidbound/'+name+'.webp',import.meta.url).href;
      image.decode().then(()=>{ sheet.decoded=true; refresh(); },()=>{ /* Keep this sheet's still. */ });
    }
    return sheets.get(name);
  }

  function cameraFor(sheet) {
    if (sheet.draw) return sheet.draw;
    gl ??= canvas.getContext('webgl2',context);
    const draw = gl && portraitCamera(gl,sheet.image,false,compact);
    if (!draw) {
      unavailable = true;
      return;
    }
    sheet.draw = draw;
    draw.loaded.then(()=>{
      if (sheet.draw!==draw || unavailable) return;
      previous=undefined;
      refresh();
    });
    return draw;
  }

  function render(personId,pose) {
    const person = actorKey(personId);
    const face = faces[person];
    if (!face || !pose || unavailable || gl?.isContextLost()) {
      canvas.hidden = true;
      return;
    }
    const size = Math.min(compact ? 1024 : 2048,Math.ceil(host.clientWidth*devicePixelRatio));
    if (!size) return;
    const sheet = sheetFor(person);
    if (!sheet.decoded) {
      canvas.hidden = true;
      return;
    }
    if (previous === pose && lastFace === face && canvas.width === size && !canvas.hidden) return;
    if (!cameraFor(sheet)) {
      canvas.hidden = true;
      return;
    }
    if (canvas.width !== size || canvas.height !== size) canvas.width = canvas.height = size;
    sheet.draw(face,pose);
    previous = pose;
    lastFace = face;
    canvas.hidden = false;
  }

  /** Gets ready to show somebody without holding up what is on screen. `pause` waits between the pieces. */
  render.prepare = async (personId,pose,pause) => {
    const person = actorKey(personId), sheet = faces[person] && sheetFor(person);
    if (!sheet || unavailable) return;
    await sheet.image.decode();
    await pause();
    gl ??= canvas.getContext('webgl2',context);
    if (!gl) return;
    await preparePrograms(gl,pause);
    const draw = !gl?.isContextLost() && cameraFor(sheet);
    if (!draw) return;
    for (const _ of draw.prepare(faces[person])) await pause();
    // The first picture also finishes the programs. Nobody sees this one.
    if (canvas.hidden) draw(faces[person],pose);
  };

  // Interviews create a fresh iframe on every visit. Release its private
  // context now rather than evicting the bridge when many rooms are opened.
  render.dispose = () => {
    unavailable = true;
    sheets.clear();
    if (gl && !gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext();
    canvas.remove();
  };
  return render;
}
