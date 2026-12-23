import { blank, fetchSheet, sheetSize } from './earth-layers.mjs';
import { uploadRows } from './gentle-upload.mjs';
import { earthViews } from './earth-views.mjs';

/** How many times finer than the other layers the lamps are, as in scripts/bake_voidbound_earth.py. */
export const lampsFiner = 2;
const fadeIn = 900;
const rows = 256;

/**
 * The city lights of an orbit view in twice the detail. The file is large, so
 * it is asked for only when the shot already runs, and goes to the graphics
 * card one band a frame. The lamps of the detail layer serve until then and
 * fade into the fine ones. A device that cannot hold them keeps the first.
 */
export function createFineLamps(gl, { limit, card, constrained }, refresh) {
  const views = new Map();

  function fits(name) {
    const [width, height] = sheetSize(earthViews[name], 4096);
    return !constrained && limit >= 4096 && lampsFiner * Math.max(width, height) <= card;
  }

  async function load(name, view) {
    view.picture = await fetchSheet(`earth/${earthViews[name].sheets}-lamps`);
    view.top = 0;
    if (views.get(name) !== view) discard(view);
    refresh();
  }

  function discard(view) {
    view.picture?.close?.();
    if (view.image) gl.deleteTexture(view.image);
  }

  return {
    /** Ask for the lamps of a view. */
    want(name) {
      if (views.has(name) || !fits(name) || !window.createImageBitmap) return;
      const view = {};
      views.set(name, view);
      view.loading = load(name, view).catch(() => { view.failed = true; });
    },
    /** Bring the next band to the graphics card. True once nothing is left to do. */
    advance(name) {
      const view = views.get(name);
      if (!view || view.failed || view.since) return true;
      if (!view.picture) return false;
      const { width, height } = view.picture;
      view.image ??= blank(gl, width, height, 1 + Math.floor(Math.log2(Math.max(width, height))), gl.R8);
      gl.bindTexture(gl.TEXTURE_2D, view.image);
      uploadRows(gl, view.picture, view.top, rows, gl.RED);
      view.top += rows;
      if (view.top < height) return false;
      view.picture.close?.();
      view.picture = undefined;
      gl.generateMipmap(gl.TEXTURE_2D);
      view.since = performance.now();
      return true;
    },
    loading: name => views.get(name)?.loading,
    /** The finished picture and how far it has faded in, or nothing. */
    seen(name) {
      const view = views.get(name);
      return view?.since && { image: view.image, share: Math.min(1, (performance.now() - view.since) / fadeIn) };
    },
    /** Whether another picture is due without anything else moving. */
    unfinished(name) {
      const view = views.get(name);
      return !!view?.picture || !!view?.since && performance.now() - view.since < fadeIn;
    },
    keep(names) {
      for (const [name, view] of views) if (!names.includes(name)) {
        views.delete(name);
        discard(view);
      }
    },
  };
}
