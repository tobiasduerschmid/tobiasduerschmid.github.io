// A photograph supplies colour only where a surface was visible in the
// rest pose. Build a small displacement field into its visible border so
// revealing a few pixels at a joint never exposes a second painted limb.
// All tables are computed at load, independent of the playback frame rate.
export function borders(pixels, covered, width, height) {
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

// GLSL. Every hidden texel names its own donor, so a shader reads the four
// texels around a point one by one and blends their colours by share. A
// blend of the four offsets can point back into what hides them.
export const texelsAround = `
struct TexelsAround { ivec2 cell[4]; float share[4]; };
TexelsAround texelsAround(vec2 point,ivec2 size) {
  vec2 part=fract(point-.5);
  ivec2 corner=ivec2(floor(point-.5));
  TexelsAround near;
  for (int k=0;k<4;k++) {
    ivec2 side=ivec2(k&1,k>>1);
    vec2 share=mix(1.-part,part,vec2(side));
    near.cell[k]=clamp(corner+side,ivec2(0),size-1);
    near.share[k]=share.x*share.y;
  }
  return near;
}
`;

// Extend the visible throat up from below the jaw, never sideways from
// the hair, hand or face. Offsets live in the same signed byte interval
// as borders(). When no donor is in reach, mark it explicitly as hidden.
export function underJaw(pixels,covered,width,height,left=0,right=width) {
  for (let x=left;x<right;x++) {
    let lower=height;
    for (let y=height-1;y>=0;y--) {
      const i=y*width+x, k=i*4;
      if (!covered[i]) lower=pixels[k]===255 ? y : height;
      else if (pixels[k]) {
        pixels[k+2]=128;
        pixels[k+3]=lower<height && lower-y<=127 ? 128+lower-y : 128;
      }
    }
  }
  borrowAcross(pixels,covered,width,height,left,right);
}

// At a slanted edge the column below a hidden point can lie outside the
// neck. Such a point shares the donor of its neighbour in the same row.
function borrowAcross(pixels,covered,width,height,left,right) {
  const reach=24;
  const hasDonor=k=>pixels[k+2]!==128 || pixels[k+3]!==128;
  function share(i,step) {
    const k=4*i, near=k+4*step;
    if (!covered[i] || !pixels[k] || hasDonor(k)) return;
    if (!pixels[near] || !hasDonor(near)) return;
    const across=pixels[near+2]+step;
    if (Math.abs(across-128)>reach) return;
    pixels[k+2]=across;
    pixels[k+3]=pixels[near+3];
  }
  for (let row=0;row<height*width;row+=width) {
    for (let x=left+1;x<right;x++) share(row+x,-1);
    for (let x=right-2;x>=left;x--) share(row+x,1);
  }
}
