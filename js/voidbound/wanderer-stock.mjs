import { decodeBitmap } from './bitmaps.mjs';
import { filmDetailLevel } from './film-detail.mjs';
import { uploadShip } from './wanderer.mjs';
import { prepareHull } from './model-ahead.mjs';
import { fileRoot } from './other-astronomers/file-root.mjs';

// All three finishes are the same size. One array lets the hull keep the
// plate, machinery and bronze UVs across a single draw in every camera.
const coats = ['plates','works','bronze'].flatMap(part =>
  ['colour','form','finish'].map(kind => part+'-'+kind));

async function picture(name, signal, width) {
  const url = fileRoot+'textures/ship-'+name+'.webp';
  const response = await fetch(url,{ signal });
  if (!response.ok) throw new Error('Missing ship texture '+name);
  const size = width && width < 2048 ? { resizeWidth:width, resizeHeight:width, resizeQuality:'high' } : {};
  return decodeBitmap(await response.blob(),{ imageOrientation:'flipY', colorSpaceConversion:'none', ...size });
}

function paintStock(gl, width, signal) {
  const stack = gl.TEXTURE_2D_ARRAY;
  let paint;

  async function coat(name, layer) {
    const tile = await picture(name,signal,width);
    try {
      if (signal.aborted || gl.isContextLost()) return;
      if (tile.width !== width || tile.height !== width) throw new Error('Wrong finish size');
      gl.activeTexture(gl.TEXTURE7);
      if (!paint) {
        paint = gl.createTexture();
        gl.bindTexture(stack,paint);
        gl.texStorage3D(stack,1+Math.log2(width),gl.RGBA8,width,width,coats.length);
        gl.texParameteri(stack,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      } else gl.bindTexture(stack,paint);
      gl.texSubImage3D(stack,0,0,0,layer,width,width,1,gl.RGBA,gl.UNSIGNED_BYTE,tile);
    } finally { tile.close(); }
  }

  return {
    async load() {
      await Promise.all(coats.map(coat));
      if (!paint || signal.aborted || gl.isContextLost()) return;
      gl.activeTexture(gl.TEXTURE7);
      gl.bindTexture(stack,paint);
      gl.generateMipmap(stack);
      return paint;
    },
    release() {
      if (paint) gl.deleteTexture(paint);
      paint = undefined;
    },
  };
}

// The camera can serve several views of the same ship. Keep one mesh
// and one set of maps on each card, even during a dissolve.
const onCard = new WeakMap();

function loadHull(gl, level) {
  const job = new AbortController();
  let result, hull, maps, failure, pending = true;

  async function read() {
    const fine = filmDetailLevel(gl,level);
    if (fine && globalThis.DecompressionStream && globalThis.createImageBitmap) {
      const extra = new AbortController();
      const stop = () => extra.abort();
      job.signal.addEventListener('abort',stop,{once:true});
      const limit = fine === 2 ? undefined : setTimeout(stop,8000);
      try {
        maps = paintStock(gl,fine === 2 ? 2048 : 1024,extra.signal);
        const [shape,skin] = await Promise.all([prepareHull(extra.signal,true),maps.load()]);
        if (shape && skin && !extra.signal.aborted) {
          result = { ...shape, skin };
          return;
        }
      } catch {
        // Missing optional maps or a slow connection still leave the
        // smaller version of the same ship available.
        stop();
      } finally {
        clearTimeout(limit);
        job.signal.removeEventListener('abort',stop);
      }
      maps.release();
    }
    if (!job.signal.aborted) result = await prepareHull(job.signal);
  }

  const ready = read().catch(error => { failure = error; }).finally(() => { pending = false; });
  return {
    ready,
    users:0,
    get pending() { return pending; },
    get() {
      if (failure) throw failure;
      if (!hull && result) {
        hull = uploadShip(gl,result);
        result = undefined;
      }
      return hull;
    },
    release() {
      job.abort();
      maps?.release();
      hull?.release();
      result = hull = undefined;
    },
  };
}

/** One choice of hull before the first frame. A new angle can share
 * another camera's pending request and its uploaded buffers. */
export function flightStock(gl, level) {
  if (!onCard.has(gl)) onCard.set(gl,loadHull(gl,level));
  const stock = onCard.get(gl);
  stock.users++;
  let released;
  return {
    ready:stock.ready,
    get pending() { return stock.pending; },
    get:stock.get,
    cancel() {
      if (released) return;
      released = true;
      if (!--stock.users) {
        onCard.delete(gl);
        stock.release();
      }
    },
  };
}
