// A GPU transfer can have the right dimensions and no WebGL error yet
// contain a different view for one frame. Compare broad areas, so moving
// type, glints and individual dust grains don't trigger a new exposure.
const columns = 32, rows = 18, taps = 4;

function thumbnail(rgba, width, height) {
  const result = new Uint8Array(columns*rows*3);
  let k = 0;
  for (let row=0;row<rows;row++) {
    for (let column=0;column<columns;column++) {
      let r=0,g=0,b=0;
      for (let j=0;j<taps;j++) {
        const y = Math.floor((row+(j+.5)/taps)*height/rows);
        for (let i=0;i<taps;i++) {
          const x = Math.floor((column+(i+.5)/taps)*width/columns);
          const p = (y*width+x)*4;
          r+=rgba[p]; g+=rgba[p+1]; b+=rgba[p+2];
        }
      }
      result[k++]=r/(taps*taps);
      result[k++]=g/(taps*taps);
      result[k++]=b/(taps*taps);
    }
  }
  return result;
}

function difference(a,b) {
  let sum=0;
  for (let i=0;i<a.length;i++) sum+=Math.abs(a[i]-b[i]);
  return sum/a.length;
}

/** Confirm large changes with a second draw at the *same* time. A cut
 * or real change of light will reproduce. Only a disagreement needs a
 * third draw. Retain just thumbnails because readbacks reuse the same
 * full-size array. Never blend frames or borrow a neighbour's picture. */
export function readbackCheck(width,height) {
  let lastIndex, lastView;
  return async (index,pixels,redraw) => {
    const first = thumbnail(pixels,width,height);
    let accepted = first;
    // Compare on the 8-bit RGB scale. Allow a little rounding between
    // repeated draws, well below the change that asks for verification.
    if (lastIndex!==index-1 || difference(first,lastView)>12) {
      pixels = await redraw();
      accepted = thumbnail(pixels,width,height);
      if (difference(first,accepted)>2) {
        const second = accepted;
        pixels = await redraw();
        accepted = thumbnail(pixels,width,height);
        if (Math.min(difference(first,accepted),difference(second,accepted))>2) {
          throw Error('Inconsistent GPU captures at frame '+index);
        }
      }
    }
    lastView = accepted;
    lastIndex = index;
    return pixels;
  };
}
