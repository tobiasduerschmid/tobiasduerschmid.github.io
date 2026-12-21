import { surfaces, width, height } from './receiver-surfaces.mjs';

// A photograph supplies colour only where a surface was visible in the
// rest pose. Build a small displacement field into its visible border so
// revealing a few pixels at a joint never exposes a second painted limb.
// All tables are computed at load, independent of the playback frame rate.
function borders(pixels, covered, width, height) {
  const size = width*height;
  // Two chamfer sweeps propagate the nearest visible material along the
  // surface. Store a relative coordinate so subpixel motion stays smooth.
  const cost = new Uint8Array(size);
  const limit = 3*32;
  const step = (i,j,distance) => {
    const next = cost[j]+distance;
    if (next >= cost[i]) return;
    cost[i] = next;
    const dy = Math.round((j-i)/width);
    pixels[i*4+2] = pixels[j*4+2]+j-i-dy*width;
    pixels[i*4+3] = pixels[j*4+3]+dy;
  };
  for (let i=0; i<size; ++i) {
    const at = i*4;
    pixels[at+1] = covered[i];
    pixels[at+2] = pixels[at+3] = 128;
    if (!covered[i] && pixels[at] === 255) continue;
    cost[i] = limit;
    const x = i%width;
    if (x) step(i,i-1,3);
    if (i < width) continue;
    step(i,i-width,3);
    if (x) step(i,i-width-1,4);
    if (x+1<width) step(i,i-width+1,4);
  }
  for (let i=size-1; i>=0; --i) {
    if (!cost[i]) continue;
    const x = i%width;
    if (x+1<width) step(i,i+1,3);
    if (i+width>=size) continue;
    step(i,i+width,3);
    if (x) step(i,i+width-1,4);
    if (x+1<width) step(i,i+width+1,4);
  }
}

// Back to front in bind order. R is coverage, G is occlusion by nearer
// objects, BA is the offset to visible material on this same object.
export function surfacePixels(scene, canvas) {
  const {head,arm,microphone} = surfaces(scene);
  const outlines = [null,head,arm];
  if (microphone) outlines.push(microphone);
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d',{ willReadFrequently:true });
  const covered = new Uint8Array(width*height);
  const stride = width*height*4;
  const pixels = new Uint8Array(stride*outlines.length);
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
    if (!path) continue;
    // The painted rim light extends beyond a limb's silhouette.
    // Keep this fringe out of the donor pool for the next surface,
    // including when the arm exposes a previously hidden seam.
    ctx.lineJoin = 'round';
    ctx.lineWidth = 5;
    ctx.stroke(path);
    const exclusion = ctx.getImageData(0,0,width,height).data;
    for (let i=0; i<covered.length; ++i) covered[i]=Math.max(covered[i],exclusion[i*4+3]);
  }
  return pixels;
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
