import { createFaceRenderer } from '../face-engine/renderer.mjs';
import { faces } from './crew-geometry.mjs';
import { crewMasks, soloMask } from './crew-silhouettes.mjs';
import { detailURL, features, prepareCharacterMaps } from './character-material.mjs';
import { constrainedDevice } from './render-budget.mjs';

// The calibration lens is still useful to the artist for measuring a
// landmark in the source portrait. The release lens includes the whole
// swept crown, with space for the most forward lean and raised chin.
export function createRig(gl, image, _legacyDepth, isolate=false, compact=false, headroom=0) {
  const masks = image.naturalWidth===image.naturalHeight ? soloMask : crewMasks;
  return createFaceRenderer(gl,image,{compact,detailURL,features,headroom,masks:isolate ? masks : null});
}

export function portraitCamera(gl,image,isolate=false,compact=false) {
  return createRig(gl,image,null,isolate,compact,48);
}

export function createActor(host, onReady) {
  const compact = constrainedDevice();
  const canvas = document.createElement('canvas');
  canvas.className = 'crew-actor';
  canvas.hidden = true;
  canvas.setAttribute('aria-hidden','true');
  host.append(canvas);
  let gl, draw, unavailable, previous, lastFace, image, decoded=false;
  canvas.addEventListener('webglcontextlost',event => {
    if (!unavailable) event.preventDefault();
    canvas.hidden = true;
    draw = previous = undefined;
  });
  // A paused stage has no animation loop to notice a restored context
  // or the first complete set of portrait assets.
  function refresh() {
    if (!unavailable && decoded) onReady?.();
  }
  canvas.addEventListener('webglcontextrestored',refresh);

  function render(person,pose) {
    const face = faces[person];
    if (!face || !pose || unavailable || gl?.isContextLost()) {
      canvas.hidden = true;
      return;
    }
    const size = Math.min(compact ? 1024 : 2048,Math.ceil(host.clientWidth*devicePixelRatio));
    if (!size) return;
    if (!image) {
      void prepareCharacterMaps(compact);
      image = new Image();
      image.src = new URL('../../assets/voidbound/crew.webp',import.meta.url).href;
      // naturalWidth can be known from the header before the plate
      // is ready to upload. Never cache a half-decoded GL texture.
      image.decode().then(()=>{ decoded=true; refresh(); },()=>{ unavailable=true; });
    }
    if (!decoded) return;
    if (previous === pose && lastFace === face && canvas.width === size && !canvas.hidden) return;
    if (!draw) {
      gl ??= canvas.getContext('webgl2',{alpha:false,depth:true,antialias:true});
      draw = gl && portraitCamera(gl,image,false,compact);
      if (!draw) { unavailable = true; return; }
      const current=draw;
      current.loaded.then(()=>{
        if (current!==draw || unavailable) return;
        previous=undefined;
        refresh();
      });
    }
    if (canvas.width !== size || canvas.height !== size) canvas.width = canvas.height = size;
    draw(face,pose);
    previous = pose;
    lastFace = face;
    canvas.hidden = false;
  }

  // Interviews create a fresh iframe on every visit. Release its private
  // context now rather than evicting the bridge when many rooms are opened.
  render.dispose = () => {
    unavailable = true;
    if (gl && !gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext();
    canvas.remove();
  };
  return render;
}
