import { borders, underJaw } from '../face-engine/borders.mjs';
import { surfaces, width, height } from './receiver-surfaces.mjs';

// Back to front in bind order. R is coverage, G is occlusion by nearer
// objects, BA is the offset to visible material on this same object.
// Hair follows in the same format, because it continues behind the headset.
// The last layer tells which material owns a point of the head.
export function surfacePixels(scene, canvas) {
  const {head,arm,microphone,receiver,hair,strays,throat} = surfaces(scene);
  const outlines = [null,head,arm];
  if (microphone) outlines.push(microphone);
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d',{ willReadFrequently:true });
  const covered = new Uint8Array(width*height);
  const stride = width*height*4;
  const pixels = new Uint8Array(stride*(outlines.length+2));
  for (let layer=outlines.length-1; layer>=0; --layer) {
    const bytes = pixels.subarray(layer*stride, (layer+1)*stride);
    const path = outlines[layer] && new Path2D(outlines[layer]);
    if (path) {
      ctx.clearRect(0,0,width,height);
      ctx.fill(path,'evenodd');
      const mask = ctx.getImageData(0,0,width,height).data;
      for (let i=0; i<bytes.length; i+=4) bytes[i]=mask[i+3];
    } else bytes.fill(255);
    if (layer+1<outlines.length) borders(bytes,covered,width,height);
    if (!path) {
      underJaw(bytes,covered,width,height,...throat);
      continue;
    }
    // The painted rim light extends beyond a limb's silhouette.
    // Keep this fringe out of the donor pool for the next surface,
    // including when the arm exposes a previously hidden seam.
    ctx.lineJoin = 'round';
    // Each filtered jaw sample spans several texels at the oblique
    // edge. Keep the whole footprint on clean throat, including at
    // the reduced resolution used during a heavy scene.
    ctx.lineWidth = layer===1 ? 14 : 5;
    ctx.stroke(path);
    // The fringe overhangs the face. It must also be excluded from
    // the torso even when a curl lies outside the skin silhouette.
    if (layer===1) {
      const locks=new Path2D(hair);
      ctx.fill(locks);
      ctx.stroke(locks);
      if (strays) {
        // Thin strands throw no light around them. A narrow margin keeps
        // more of the real background.
        const loose=new Path2D(strays);
        ctx.lineWidth=5;
        ctx.fill(loose);
        ctx.stroke(loose);
      }
    }
    const exclusion = ctx.getImageData(0,0,width,height).data;
    for (let i=0; i<covered.length; ++i) covered[i]=Math.max(covered[i],exclusion[i*4+3]);
  }
  hairBehind(pixels.subarray(stride*outlines.length,stride*(outlines.length+1)),
    ctx,hair,[receiver,arm,microphone].filter(Boolean));
  // Keep hair, radio and skin mutually exclusive. The arm and
  // microphone still occlude each of these skull-bound materials.
  const owners=pixels.subarray(stride*(outlines.length+1));
  for (const [channel,path] of [hair,receiver].entries()) {
    ctx.clearRect(0,0,width,height);
    const contour=new Path2D(path);
    ctx.fill(contour);
    if (path===hair) {
      // Derive all three masks from the same line. Retain a small
      // underlap of untextured scalp to absorb parallax at the roots.
      const core=ctx.getImageData(0,0,width,height).data;
      for (let i=0;i<stride;i+=4) owners[i]=core[i+3];
      ctx.globalCompositeOperation='destination-out';
      ctx.lineWidth=12;
      ctx.stroke(contour);
      ctx.globalCompositeOperation='source-over';
      const interior=ctx.getImageData(0,0,width,height).data;
      for (let i=0;i<stride;i+=4) owners[i+3]=interior[i+3];
      ctx.fill(contour);
      ctx.globalAlpha=.19;
      for(let i=1;i<=7;i++) {
        ctx.lineWidth=2*i;
        ctx.stroke(contour);
      }
      ctx.globalAlpha=1;
    }
    const matte=ctx.getImageData(0,0,width,height).data;
    for (let i=0;i<stride;i+=4) owners[i+(channel===0?2:1)]=matte[i+3];
  }
  return pixels;
}

// Fill the layer of the hair, which borrows its colour where one of the
// nearer outlines hides it.
function hairBehind(bytes, ctx, hair, nearer) {
  ctx.clearRect(0,0,width,height);
  ctx.fill(new Path2D(hair));
  const mask = ctx.getImageData(0,0,width,height).data;
  for (let i=0; i<bytes.length; i+=4) bytes[i]=mask[i+3];
  ctx.clearRect(0,0,width,height);
  // Keep the light that a covering part throws on its edge out of the hair.
  ctx.lineWidth = 7;
  for (const outline of nearer) {
    const path = new Path2D(outline);
    ctx.fill(path,'evenodd');
    ctx.stroke(path);
  }
  const cover = ctx.getImageData(0,0,width,height).data;
  borders(bytes,Uint8Array.from({ length:width*height },(_,i) => cover[4*i+3]),width,height);
}

export function surfaceAtlas(gl, pixels) {
  const layers = pixels.length / (width*height*4);
  const texture = gl.createTexture();
  const target = gl.TEXTURE_2D_ARRAY;
  gl.bindTexture(target,texture);
  gl.texStorage3D(target,1,gl.RGBA8,width,height,layers);
  gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(target,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(target,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  // Unlike image uploads this is raw top-to-bottom vertex binding data.
  const flip = gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
  try {
    gl.texSubImage3D(target,0,0,0,0,width,height,layers,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
  } finally {
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,flip);
    gl.bindTexture(target,null);
  }
  return texture;
}
