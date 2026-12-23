import {withArtworkTimeout} from '../scene-image.mjs';

const ANSWER_BUDGET = 6000;        // milliseconds until the server must have answered

/**
 * Load an image for the graphics card, decoded away from the main thread so the shot on screen keeps moving.
 * Its colours arrive multiplied by their opacity, so that blending two pixels at an edge ignores the colour of a fully
 * transparent one, which Safari turns black. `pureColor` in shaders.mjs divides again.
 */
export async function loadBitmap(url) {
  const response = await withArtworkTimeout(fetch(url), ANSWER_BUDGET);
  if (!response?.ok) throw new Error(`${url} did not load.`);
  return createImageBitmap(await response.blob(), {premultiplyAlpha: 'premultiply'});
}

/** Load a file of a scene's own that is not an image, such as a sculpted figure. It is stored packed. */
export async function loadData(url) {
  const response = await withArtworkTimeout(fetch(url), ANSWER_BUDGET);
  if (!response?.ok) throw new Error(`${url} did not load.`);
  const packed = new Blob([await response.arrayBuffer()]);
  return new Response(packed.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
