import { borders, underJaw } from '../face-engine/borders.mjs';
import { surfaces, width, height } from './receiver-surfaces.mjs';

// Back to front in bind order. R is coverage, G is occlusion by nearer
// objects, BA is the offset to visible material on this same object. In the
// foremost layer G is what stands before the whole figure.
// Hair follows in the same format, because it continues behind the headset. It
// needs no coverage of its own, so R holds the depth of shadow on the torso.
// The last layer tells which material owns a point of the head.
export function surfacePixels(scene, canvas) {
  const {body,head,arm,microphone,receiver,hair,strays,throat,shaded,front} = surfaces(scene);
  const outlines = [body,head,arm];
  if (microphone) outlines.push(microphone);
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d',{ willReadFrequently:true });
  // The painted rim light extends beyond a limb's silhouette.
  ctx.lineJoin = 'round';
  const covered = new Uint8Array(width*height);
  const stride = width*height*4;
  const pixels = new Uint8Array(stride*(outlines.length+2));
  for (let layer=outlines.length-1; layer>=0; --layer) {
    const bytes = pixels.subarray(layer*stride, (layer+1)*stride);
    fill(ctx,outlines[layer]);
    copy(ctx,bytes,0);
    if (front && layer===0) {
      before(ctx,front);
      copy(ctx,pixels.subarray((outlines.length-1)*stride,outlines.length*stride),1);
      before(ctx,front,7);
      occlude(covered,ctx);
    }
    if (layer+1<outlines.length) borders(bytes,covered,width,height);
    if (layer===0) {
      underJaw(bytes,covered,width,height,...throat);
      continue;
    }
    // Keep this fringe out of the donor pool for the next surface,
    // including when the arm exposes a previously hidden seam.
    // Each filtered jaw sample spans several texels at the oblique
    // edge. Keep the whole footprint on clean throat, including at
    // the reduced resolution used during a heavy scene.
    stroke(ctx,outlines[layer],layer===1 ? 14 : 5);
    // The fringe overhangs the face. It must also be excluded from
    // the torso even when a curl lies outside the skin silhouette.
    if (layer===1) for (const locks of [hair,strays]) {
      add(ctx,locks);
      stroke(ctx,locks,5);
    }
    occlude(covered,ctx);
  }
  const behind = pixels.subarray(stride*outlines.length,stride*(outlines.length+1));
  hairBehind(behind,ctx,hair,[receiver,arm,microphone].filter(Boolean));
  fill(ctx,shaded);
  fade(ctx,shaded);
  copy(ctx,behind,0);
  owners(pixels.subarray(stride*(outlines.length+1)),ctx,surfaces(scene));
  return pixels;
}

// Keep hair, radio and skin mutually exclusive. The arm and microphone still
// occlude each of these skull-bound materials. R is where hair shades the skin,
// G the headset, B where hair can be and A where it is solid.
function owners(bytes, ctx, { body,head,arm,receiver,hair,hairline,strays,cheek }) {
  // Hair behind the far cheek throws no shadow on it and hides none of it.
  const clearCheek = () => { if (cheek) ctx.clearRect(0,cheek[1],cheek[0]-2,height); };
  fill(ctx,strays);
  add(ctx,hair);
  // The shadow begins a little behind the hairline. In front of it the skin
  // keeps the painted roots, or a dark line would open as hair and brow move.
  stroke(ctx,hairline,10,'destination-out');
  clearCheek();
  copy(ctx,bytes,0);
  fill(ctx,receiver);
  copy(ctx,bytes,1);
  // Single strands can be anywhere around the dense hair, except on the face
  // and its lit rim, and on a part that covers them. Only the dense hair knows
  // how it goes on behind the headset and the hand.
  fill(ctx,hair);
  stroke(ctx,hair,32);
  cut(ctx,head,9);
  add(ctx,strays);
  cut(ctx,receiver,7);
  cut(ctx,arm,7);
  add(ctx,hair);
  cut(ctx,body,3);
  copy(ctx,bytes,2);
  // Towards the room the hair thins out. On the person it stays solid.
  fill(ctx,hair);
  fade(ctx,hair,'destination-out');
  ctx.save();
  ctx.clip(new Path2D(hair));
  stroke(ctx,hairline,22);
  ctx.restore();
  clearCheek();
  copy(ctx,bytes,3);
}

// Fill the layer of the hair, which borrows its colour where one of the
// nearer outlines hides it.
function hairBehind(bytes, ctx, hair, nearer) {
  fill(ctx,hair);
  copy(ctx,bytes,0);
  ctx.clearRect(0,0,width,height);
  for (const outline of nearer) {
    add(ctx,outline);
    // Keep the light that a covering part throws on its edge out of the hair.
    stroke(ctx,outline,11);
  }
  const cover = read(ctx);
  borders(bytes,Uint8Array.from({ length:width*height },(_,i) => cover[4*i+3]),width,height);
}

// What stands before a figure, up to a line on its right. RIM is the width of
// the stroke along its edge, where its light shines on the figure.
function before(ctx, { outline, left, right }, rim = 0) {
  ctx.clearRect(0,0,width,height);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0,0,right,height);
  ctx.clip();
  ctx.translate(-left,0);
  ctx.fill(new Path2D(outline));
  if (rim) stroke(ctx,outline,rim);
  ctx.restore();
}

// Drawing with outlines. All of them work on one canvas.
const read = ctx => ctx.getImageData(0,0,width,height).data;
function copy(ctx, bytes, channel) {
  const drawn = read(ctx);
  for (let i=0; i<bytes.length; i+=4) bytes[i+channel]=drawn[i+3];
}
function occlude(covered, ctx) {
  const drawn = read(ctx);
  for (let i=0; i<covered.length; ++i) covered[i]=Math.max(covered[i],drawn[i*4+3]);
}
const add = (ctx,outline) => ctx.fill(new Path2D(outline),'evenodd');
function fill(ctx, outline) {
  ctx.clearRect(0,0,width,height);
  add(ctx,outline);
}
function stroke(ctx, outline, lineWidth, mode='source-over') {
  ctx.globalCompositeOperation=mode;
  ctx.lineWidth=lineWidth;
  ctx.stroke(new Path2D(outline));
  ctx.globalCompositeOperation='source-over';
}
// Takes an outline and a margin around it out of what has been drawn.
function cut(ctx, outline, margin) {
  ctx.globalCompositeOperation='destination-out';
  add(ctx,outline);
  stroke(ctx,outline,margin,'destination-out');
}
// Lets the edge of an outline fade out over ten pixels, or in with the mode
// destination-out.
function fade(ctx, outline, mode) {
  ctx.globalAlpha=.16;
  for (let reach=20; reach>0; reach-=2) stroke(ctx,outline,reach,mode);
  ctx.globalAlpha=1;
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
