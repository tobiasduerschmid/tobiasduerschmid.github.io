import { mapPieces } from './earth-views.mjs';
import { decodeBitmap } from './bitmaps.mjs';
import { decodeImage, download, textureSize } from './picture-files.mjs';

// Cut the part of a map that a view needs out of the whole Earth.
async function decodeMap(blob, map, limit) {
  const { resizeWidth, resizeHeight } = textureSize(limit, map);
  const { pieces, y, height } = mapPieces(map.region, map.texelsPerDegree);
  const [piece, acrossDateLine] = pieces;
  if (window.createImageBitmap && !acrossDateLine) {
    try {
      const pixels = await decodeBitmap(blob, piece.x, y, piece.width, height,
        { imageOrientation:'flipY', resizeWidth, resizeHeight, resizeQuality:'high' });
      if (pixels.width === resizeWidth && pixels.height === resizeHeight) return pixels;
      pixels.close();
    } catch { /* Some browsers support images but not cropping or resizing them. */ }
  }
  // A part across the date line comes from both ends of the file.
  const cut = async ({ x, width }) => {
    try { return { picture: await decodeBitmap(blob, x, y, width, height), left: 0, top: 0 }; }
    catch { return { picture: await decodeImage(blob), left: x, top: y }; }
  };
  const canvas = document.createElement('canvas');
  canvas.width = resizeWidth;
  canvas.height = resizeHeight;
  const ctx = canvas.getContext('2d');
  const scale = resizeWidth / pieces.reduce((sum, { width }) => sum + width, 0);
  let left = 0;
  for (const part of pieces) {
    const source = await cut(part);
    ctx.drawImage(source.picture, source.left, source.top, part.width, height, left, 0, part.width*scale, resizeHeight);
    source.picture.close?.();
    left += part.width*scale;
  }
  return canvas;
}

/** The part of a map of the whole Earth that a view needs. */
export async function fetchMap(map, limit) {
  return decodeMap(await download(map.file), map, limit);
}
