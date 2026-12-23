// A large picture handed over in one piece keeps the card and the page busy for
// up to a third of a second. These bands go between two pictures of the film.
const texelsAtOnce = 1e6;

/** Whether a decoded picture is worth more than one piece. */
export const isLarge = picture => !!window.ImageBitmap && picture instanceof ImageBitmap
  && picture.width*picture.height > 1.5*texelsAtOnce;

/**
 * Copies some rows of a decoded picture to the same place of the bound texture.
 * Do not cut the picture up instead: Firefox would then upload all of it with
 * the first piece and refuse the others.
 */
export function uploadRows(gl, picture, top, rows, format = gl.RGBA) {
  gl.pixelStorei(gl.UNPACK_SKIP_ROWS, top);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, top, picture.width, Math.min(rows, picture.height-top), format, gl.UNSIGNED_BYTE, picture);
  gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
}

/**
 * Fills `texture`, which has room for all of `picture`, band by band. `next`
 * waits for the time of a band and answers whether to go on. Answers whether
 * the picture is complete.
 */
export async function uploadInBands(gl, texture, picture, next) {
  const { width, height } = picture;
  const rows = Math.max(16, Math.floor(texelsAtOnce/width));
  for (let top = 0; top < height; top += rows) {
    // The shot itself may have taken the picture meanwhile.
    if (!await next() || !picture.width) return false;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    uploadRows(gl, picture, top, rows);
  }
  return true;
}
